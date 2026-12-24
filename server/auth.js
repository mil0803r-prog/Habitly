import { randomBytes, scrypt, timingSafeEqual, createHash } from 'node:crypto';
import { promisify } from 'node:util';
import { HttpError } from './http.js';

const scryptAsync = promisify(scrypt);
const DAYS = 30;
const sha = (s) => createHash('sha256').update(s).digest('hex');

async function hashPassword(password, salt = randomBytes(16).toString('hex')) {
  return `${salt}:${(await scryptAsync(password, salt, 64)).toString('hex')}`;
}
async function verifyPassword(password, stored) {
  if (!stored) return false; // cuenta que entra solo con Google
  const [salt, hash] = stored.split(':');
  const candidate = (await hashPassword(password, salt)).split(':')[1];
  return timingSafeEqual(Buffer.from(hash, 'hex'), Buffer.from(candidate, 'hex'));
}

// Límite de intentos en memoria: 10 cada 15 min por IP + correo
const attempts = new Map();
function throttle(key) {
  const now = Date.now();
  if (attempts.size > 5000) attempts.clear();
  const list = (attempts.get(key) || []).filter((t) => now - t < 15 * 60_000);
  if (list.length >= 10) throw new HttpError(429, 'Demasiados intentos. Espera unos minutos.');
  list.push(now);
  attempts.set(key, list);
}

// Detrás de un proxy (Vercel o TRUST_PROXY=1) la IP real llega en la cabecera
const clientIp = (req) => ((process.env.VERCEL || process.env.TRUST_PROXY) && String(req.headers['x-forwarded-for'] || '').split(',').pop().trim()) || req.socket?.remoteAddress;

export const validTimezone = (tz) => {
  if (typeof tz !== 'string') return false;
  try { new Intl.DateTimeFormat('en', { timeZone: tz }); return true; } catch { return false; }
};

export const publicUser = (u) => ({ id: u.id, name: u.name, email: u.email, timezone: u.timezone, currency: u.currency });

function cookie(value, maxAge) {
  const secure = process.env.NODE_ENV === 'production' || process.env.VERCEL ? '; Secure' : '';
  return `sid=${value}; HttpOnly; SameSite=Lax; Path=/; Max-Age=${maxAge}${secure}`;
}
const readSid = (req) => /(?:^|;\s*)sid=([a-f0-9]{64})/.exec(req.headers.cookie || '')?.[1];

export async function createSession(db, userId) {
  const token = randomBytes(32).toString('hex');
  await db.query('DELETE FROM sessions WHERE expires_at < now()');
  await db.query(`INSERT INTO sessions (token_hash, user_id, expires_at) VALUES ($1, $2, now() + interval '${DAYS} days')`, [sha(token), userId]);
  return cookie(token, DAYS * 86400);
}

export async function currentUser(db, req) {
  const sid = readSid(req);
  if (!sid) return null;
  const [user] = await db.query(
    'SELECT u.* FROM sessions s JOIN users u ON u.id = s.user_id WHERE s.token_hash = $1 AND s.expires_at > now()', [sha(sid)]);
  return user || null;
}

function credentials(body) {
  const email = String(body.email || '').trim().toLowerCase();
  const password = String(body.password || '');
  if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email) || email.length > 200) throw new HttpError(400, 'Correo no válido');
  if (password.length < 8 || password.length > 200) throw new HttpError(400, 'La contraseña debe tener al menos 8 caracteres');
  return { email, password };
}

export async function register(db, req, body) {
  const { email, password } = credentials(body);
  throttle(`r:${clientIp(req)}`);
  const name = String(body.name || '').trim().slice(0, 80);
  if (!name) throw new HttpError(400, 'Escribe tu nombre');
  const timezone = validTimezone(body.timezone) ? body.timezone : 'UTC';
  const [user] = await db.query(
    'INSERT INTO users (email, name, password_hash, timezone) VALUES ($1,$2,$3,$4) ON CONFLICT (email) DO NOTHING RETURNING *',
    [email, name, await hashPassword(password), timezone]);
  if (!user) throw new HttpError(409, 'Ese correo ya tiene una cuenta');
  return { user, cookie: await createSession(db, user.id) };
}

export async function login(db, req, body) {
  const { email, password } = credentials(body);
  throttle(`l:${clientIp(req)}:${email}`);
  const [user] = await db.query('SELECT * FROM users WHERE email = $1', [email]);
  if (!user || !(await verifyPassword(password, user.password_hash))) throw new HttpError(401, 'Correo o contraseña incorrectos');
  return { user, cookie: await createSession(db, user.id) };
}

export async function logout(db, req) {
  const sid = readSid(req);
  if (sid) await db.query('DELETE FROM sessions WHERE token_hash = $1', [sha(sid)]);
  return cookie('', 0);
}
