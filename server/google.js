// Entrar con Google (OpenID Connect, flujo con código). Se activa con GOOGLE_CLIENT_ID y GOOGLE_CLIENT_SECRET.
import { randomBytes } from 'node:crypto';
import { createSession, validTimezone } from './auth.js';

export const googleEnabled = () => Boolean(process.env.GOOGLE_CLIENT_ID && process.env.GOOGLE_CLIENT_SECRET);

const isLocal = (host) => /^(localhost|127\.0\.0\.1)(:|$)/.test(host);
const redirectUri = (req) => `${isLocal(req.headers.host) ? 'http' : 'https'}://${req.headers.host}/api/auth/google/callback`;
const stateCookie = (req, value, maxAge) => `gstate=${value}; HttpOnly; SameSite=Lax; Path=/api/auth; Max-Age=${maxAge}${isLocal(req.headers.host) ? '' : '; Secure'}`;

function redirect(res, location, cookies = []) {
  res.writeHead(302, { Location: location, 'Cache-Control': 'no-store', 'Set-Cookie': cookies });
  res.end();
}

export function googleStart(req, res, url) {
  if (!googleEnabled()) return redirect(res, '/?auth_error=google');
  const state = randomBytes(24).toString('hex');
  const tz = url.searchParams.get('tz');
  const target = new URL('https://accounts.google.com/o/oauth2/v2/auth');
  target.search = new URLSearchParams({
    client_id: process.env.GOOGLE_CLIENT_ID, redirect_uri: redirectUri(req), response_type: 'code',
    scope: 'openid email profile', state, prompt: 'select_account',
  });
  redirect(res, target.href, [stateCookie(req, `${state}|${encodeURIComponent(validTimezone(tz) ? tz : 'UTC')}`, 600)]);
}

/** Cambia el código por los datos de la persona. El token llega directo de Google por HTTPS. */
async function fetchProfile(req, code) {
  const res = await fetch('https://oauth2.googleapis.com/token', {
    method: 'POST',
    body: new URLSearchParams({
      code, client_id: process.env.GOOGLE_CLIENT_ID, client_secret: process.env.GOOGLE_CLIENT_SECRET,
      redirect_uri: redirectUri(req), grant_type: 'authorization_code',
    }),
  });
  if (!res.ok) throw new Error(`Google respondió ${res.status}`);
  const { id_token: token } = await res.json();
  const p = JSON.parse(Buffer.from(token.split('.')[1], 'base64url'));
  if (!['https://accounts.google.com', 'accounts.google.com'].includes(p.iss) || p.aud !== process.env.GOOGLE_CLIENT_ID
    || !(p.exp * 1000 > Date.now()) || p.email_verified !== true || !p.sub || !p.email) throw new Error('Identidad de Google no válida');
  return p;
}

async function findOrCreate(db, p, timezone) {
  const [linked] = await db.query('SELECT * FROM users WHERE google_sub = $1', [p.sub]);
  if (linked) return linked;
  const email = p.email.toLowerCase();
  const [existing] = await db.query('SELECT * FROM users WHERE email = $1', [email]);
  if (existing) {
    // Solo se une a una cuenta existente si Google manda sobre ese correo (Gmail o empresa)
    if (existing.google_sub || !(email.endsWith('@gmail.com') || p.hd)) throw new Error('Ese correo ya tiene otra cuenta');
    // Se anulan la contraseña y las sesiones: quien creó la cuenta pudo no ser el dueño del correo
    await db.query('DELETE FROM sessions WHERE user_id = $1', [existing.id]);
    const [user] = await db.query("UPDATE users SET google_sub = $2, password_hash = '' WHERE id = $1 RETURNING *", [existing.id, p.sub]);
    return user;
  }
  const [user] = await db.query(
    "INSERT INTO users (email, name, password_hash, timezone, google_sub) VALUES ($1,$2,'',$3,$4) RETURNING *",
    [email, String(p.given_name || p.name || email.split('@')[0]).slice(0, 80), timezone, p.sub]);
  return user;
}

export async function googleCallback(db, req, res, url) {
  const [state, tz = 'UTC'] = (/(?:^|;\s*)gstate=([^;]+)/.exec(req.headers.cookie || '')?.[1] || '').split('|');
  const clear = stateCookie(req, '', 0);
  const code = url.searchParams.get('code');
  if (!googleEnabled() || !code || !state || url.searchParams.get('state') !== state) return redirect(res, '/?auth_error=google', [clear]);
  try {
    const zone = decodeURIComponent(tz);
    const user = await findOrCreate(db, await fetchProfile(req, code), validTimezone(zone) ? zone : 'UTC');
    redirect(res, '/', [clear, await createSession(db, user.id)]);
  } catch (e) {
    console.error(e.message);
    redirect(res, '/?auth_error=google', [clear]);
  }
}
