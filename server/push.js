import * as webpush from 'web-push';
import { HttpError } from './http.js';

// Solo servicios push conocidos: evita que alguien use el servidor para llamar a direcciones arbitrarias
const PUSH_HOSTS = /(^|\.)(fcm\.googleapis\.com|push\.services\.mozilla\.com|push\.apple\.com|notify\.windows\.com)$/;

let keys;
export async function vapidKeys(db) {
  if (keys) return keys;
  if (process.env.VAPID_PUBLIC_KEY && process.env.VAPID_PRIVATE_KEY) {
    keys = { publicKey: process.env.VAPID_PUBLIC_KEY, privateKey: process.env.VAPID_PRIVATE_KEY };
  } else {
    const fresh = JSON.stringify(webpush.generateVAPIDKeys());
    await db.query("INSERT INTO app_config (key, value) VALUES ('vapid', $1) ON CONFLICT (key) DO NOTHING", [fresh]);
    const [row] = await db.query("SELECT value FROM app_config WHERE key = 'vapid'");
    keys = JSON.parse(row.value);
  }
  return keys;
}

export async function subscribe(db, userId, sub) {
  let url;
  try { url = new URL(sub?.endpoint); } catch { throw new HttpError(400, 'Suscripción no válida'); }
  const { p256dh, auth } = sub.keys || {};
  if (url.protocol !== 'https:' || url.port || !PUSH_HOSTS.test(url.hostname) || !p256dh || !auth) throw new HttpError(400, 'Suscripción no válida');
  await db.query(
    'INSERT INTO push_subscriptions (endpoint, user_id, keys) VALUES ($1,$2,$3) ON CONFLICT (endpoint) DO UPDATE SET user_id = $2, keys = $3',
    [url.href, userId, JSON.stringify({ p256dh: String(p256dh), auth: String(auth) })]);
}

export const unsubscribe = (db, userId, endpoint) =>
  db.query('DELETE FROM push_subscriptions WHERE endpoint = $1 AND user_id = $2', [String(endpoint || ''), userId]);

export async function sendToUser(db, userId, payload) {
  const { publicKey, privateKey } = await vapidKeys(db);
  const vapidDetails = { subject: process.env.VAPID_SUBJECT || 'mailto:admin@habitly.local', publicKey, privateKey };
  const subs = await db.query('SELECT * FROM push_subscriptions WHERE user_id = $1', [userId]);
  await Promise.all(subs.map(async (s) => {
    try { await webpush.sendNotification({ endpoint: s.endpoint, keys: s.keys }, JSON.stringify(payload), { vapidDetails, TTL: 3600, timeout: 8000 }); }
    catch (e) {
      if (e.statusCode === 404 || e.statusCode === 410) await db.query('DELETE FROM push_subscriptions WHERE endpoint = $1', [s.endpoint]);
      else console.error('push:', e.statusCode || e.message);
    }
  }));
}
