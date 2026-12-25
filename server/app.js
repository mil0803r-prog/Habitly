import { timingSafeEqual } from 'node:crypto';
import { HttpError, send, readJson } from './http.js';
import * as auth from './auth.js';
import { googleEnabled, googleStart, googleCallback } from './google.js';
import * as res_ from './resources.js';
import { vapidKeys, subscribe, unsubscribe, sendToUser } from './push.js';
import { runReminders } from './reminders.js';
import { bearer, userByToken, listTokens, createToken, removeToken } from './tokens.js';
import { mcp } from './mcp.js';
import { assistant, assistantInfo, saveAssistant } from './assistant.js';

const safeEqual = (a, b) => a.length === b.length && timingSafeEqual(Buffer.from(a), Buffer.from(b));

async function route(db, req, res, client) {
  const url = new URL(req.url, 'http://localhost');
  const parts = url.pathname.replace(/^\/api\/?/, '').split('/').filter(Boolean);
  const [root, id, extra] = parts;
  const method = req.method;

  if (root === 'cron') {
    const secret = process.env.CRON_SECRET;
    if (!secret || !safeEqual(req.headers.authorization || '', `Bearer ${secret}`)) throw new HttpError(401, 'No autorizado');
    return send(res, 200, { sent: await runReminders(db) });
  }

  // MCP: la clave va en la cabecera Authorization o al final de la dirección (para clientes sin cabeceras)
  if (root === 'mcp') {
    const owner = !extra && await userByToken(db, id || bearer(req));
    if (!owner) throw new HttpError(401, 'Clave no válida');
    return mcp(db, owner, req, res);
  }

  // Con clave no se usan cookies, así que no hace falta la protección CSRF
  const token = bearer(req);

  // Protección CSRF: las escrituras exigen JSON y mismo origen
  if (method !== 'GET' && !token) {
    if (!String(req.headers['content-type'] || '').startsWith('application/json')) throw new HttpError(415, 'Se esperaba JSON');
    const origin = req.headers.origin;
    if (origin && URL.parse(origin)?.host !== req.headers.host) throw new HttpError(403, 'Origen no permitido');
  }

  if (root === 'auth' && method === 'GET') {
    if (id === 'config') return send(res, 200, { google: googleEnabled() });
    if (id === 'google' && !extra) return googleStart(req, res, url);
    if (id === 'google' && extra === 'callback') return googleCallback(db, req, res, url);
  }

  if (root === 'auth' && method === 'POST') {
    const body = await readJson(req);
    if (id === 'logout') return send(res, 200, {}, { 'Set-Cookie': await auth.logout(db, req) });
    if (id === 'register' || id === 'login') {
      const { user, cookie } = await auth[id](db, req, body);
      return send(res, 200, { user: auth.publicUser(user) }, { 'Set-Cookie': cookie });
    }
  }

  const user = token ? await userByToken(db, token) : await auth.currentUser(db, req);
  if (!user) throw new HttpError(401, token ? 'Clave no válida' : 'Inicia sesión');
  // Una clave solo sirve para los datos: no cambia la cuenta ni crea otras claves
  if (token && !(root === 'bootstrap' || root === 'habits' || Object.hasOwn(res_.RESOURCES, root))) throw new HttpError(403, 'No disponible con clave');

  if (root === 'assistant' && !id && method === 'GET') return send(res, 200, await assistantInfo(db, user));
  if (root === 'assistant' && !id && method === 'PUT') return send(res, 200, await saveAssistant(db, user, await readJson(req), client));
  if (root === 'assistant' && !id && method === 'POST') return send(res, 200, await assistant(db, user, await readJson(req), client));

  if (root === 'tokens' && !extra) {
    if (method === 'GET' && !id) return send(res, 200, { tokens: await listTokens(db, user.id) });
    if (method === 'POST' && !id) return send(res, 201, { token: await createToken(db, user.id, (await readJson(req)).name) });
    if (method === 'DELETE' && /^\d{1,9}$/.test(id || '')) { await removeToken(db, user.id, Number(id)); return send(res, 200, {}); }
  }

  if (root === 'bootstrap' && method === 'GET') {
    const names = Object.keys(res_.RESOURCES);
    const lists = await Promise.all(names.map((n) => res_.list(db, user.id, n)));
    return send(res, 200, {
      user: auth.publicUser(user),
      ...Object.fromEntries(names.map((n, i) => [n, lists[i]])),
      habit_logs: await db.query('SELECT habit_id, date FROM habit_logs WHERE user_id = $1', [user.id]),
      vapidPublicKey: (await vapidKeys(db)).publicKey,
    });
  }

  if (root === 'me' && method === 'PATCH') {
    const body = await readJson(req);
    const name = String(body.name ?? user.name).trim().slice(0, 80) || user.name;
    const timezone = auth.validTimezone(body.timezone) ? body.timezone : user.timezone;
    const currency = ['COP', 'USD', 'EUR', 'MXN', 'PEN', 'CLP', 'ARS'].includes(body.currency) ? body.currency : user.currency;
    const [row] = await db.query('UPDATE users SET name=$2, timezone=$3, currency=$4 WHERE id=$1 RETURNING *', [user.id, name, timezone, currency]);
    return send(res, 200, { user: auth.publicUser(row) });
  }

  if (root === 'push') {
    const body = await readJson(req);
    if (id === 'test' && method === 'POST') await sendToUser(db, user.id, { title: 'Habitly', body: 'Las notificaciones funcionan 🎉', url: '/' });
    else if (method === 'POST') await subscribe(db, user.id, body);
    else if (method === 'DELETE') await unsubscribe(db, user.id, body.endpoint);
    return send(res, 200, {});
  }

  if (root === 'habits' && extra === 'toggle' && method === 'POST') {
    const habitId = Number(id);
    const { date } = await readJson(req);
    if (!/^\d{4}-\d{2}-\d{2}$/.test(date)) throw new HttpError(400, 'Fecha no válida');
    const [habit] = await db.query('SELECT id FROM habits WHERE id = $1 AND user_id = $2', [Number.isInteger(habitId) ? habitId : 0, user.id]);
    if (!habit) throw new HttpError(404, 'No encontrado');
    const removed = await db.query('DELETE FROM habit_logs WHERE habit_id = $1 AND date = $2 RETURNING habit_id', [habit.id, date]);
    if (!removed.length) await db.query('INSERT INTO habit_logs (habit_id, user_id, date) VALUES ($1,$2,$3) ON CONFLICT DO NOTHING', [habit.id, user.id, date]);
    return send(res, 200, { done: !removed.length });
  }

  if (Object.hasOwn(res_.RESOURCES, root) && !extra) {
    if (!id && method === 'POST') return send(res, 201, { item: await res_.create(db, user.id, root, await readJson(req)) });
    if (/^\d{1,9}$/.test(id || '')) {
      if (method === 'PATCH') return send(res, 200, await res_.update(db, user.id, root, Number(id), await readJson(req)));
      if (method === 'DELETE') { await res_.remove(db, user.id, root, Number(id)); return send(res, 200, {}); }
    }
  }
  throw new HttpError(404, 'Ruta no encontrada');
}

export function createApi(db, { assistantClient: client } = {}) {
  return async (req, res) => {
    try { await route(db, req, res, client); }
    catch (e) {
      const status = e instanceof HttpError ? e.status : 500;
      if (status === 500) console.error(e);
      send(res, status, { error: status === 500 ? 'Error del servidor' : e.message });
    }
  };
}
