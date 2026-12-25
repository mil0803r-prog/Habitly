// Claves personales para la API y el MCP. Solo se guarda su huella: la clave se ve una vez.
import { randomBytes, createHash } from 'node:crypto';
import { HttpError } from './http.js';

const sha = (s) => createHash('sha256').update(s).digest('hex');
const MAX = 10;

export const bearer = (req) => /^Bearer (hab_[a-f0-9]{48})$/.exec(req.headers.authorization || '')?.[1];

export async function userByToken(db, token) {
  if (!/^hab_[a-f0-9]{48}$/.test(token || '')) return null;
  const [user] = await db.query(
    'UPDATE api_tokens t SET last_used_at = now() FROM users u WHERE t.token_hash = $1 AND u.id = t.user_id RETURNING u.*', [sha(token)]);
  return user || null;
}

export const listTokens = (db, userId) => db.query('SELECT id, name, created_at, last_used_at FROM api_tokens WHERE user_id = $1 ORDER BY id', [userId]);

export async function createToken(db, userId, name) {
  if ((await listTokens(db, userId)).length >= MAX) throw new HttpError(400, `Máximo ${MAX} claves. Borra alguna.`);
  const token = `hab_${randomBytes(24).toString('hex')}`;
  await db.query('INSERT INTO api_tokens (user_id, name, token_hash) VALUES ($1,$2,$3)', [userId, String(name || 'Mi clave').trim().slice(0, 60) || 'Mi clave', sha(token)]);
  return token;
}

export async function removeToken(db, userId, id) {
  const rows = await db.query('DELETE FROM api_tokens WHERE id = $1 AND user_id = $2 RETURNING id', [id, userId]);
  if (!rows.length) throw new HttpError(404, 'No encontrado');
}
