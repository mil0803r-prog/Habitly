import { api } from './api.js';
import { isLocal } from './local.js';
import { state } from './store.js';
import { toast } from './ui.js';

const supported = () => 'serviceWorker' in navigator && 'PushManager' in window && 'Notification' in window;
let subscribed = false;

const decodeKey = (s) => Uint8Array.from(atob(s.replace(/-/g, '+').replace(/_/g, '/')), (c) => c.charCodeAt(0));
const registration = async () => { await navigator.serviceWorker.register('/sw.js'); return navigator.serviceWorker.ready; };

export async function syncPush() {
  if (isLocal() || !supported() || Notification.permission !== 'granted') return;
  const sub = await (await registration()).pushManager.getSubscription();
  if (sub) { await api('POST', '/push', sub.toJSON()); subscribed = true; }
}

export async function enablePush() {
  if (isLocal()) throw new Error('Sin cuenta solo hay avisos con la app abierta. Las notificaciones con la app cerrada necesitan la base de datos.');
  if (!supported()) throw new Error('Este navegador no admite notificaciones. En iPhone, primero añade la app a la pantalla de inicio.');
  if ((await Notification.requestPermission()) !== 'granted') throw new Error('Permiso de notificaciones denegado en el navegador');
  const reg = await registration();
  const sub = (await reg.pushManager.getSubscription())
    || (await reg.pushManager.subscribe({ userVisibleOnly: true, applicationServerKey: decodeKey(state.vapidPublicKey) }));
  await api('POST', '/push', sub.toJSON());
  subscribed = true;
  await api('POST', '/push/test');
}

export async function disablePush() {
  subscribed = false;
  if (!supported()) return;
  const sub = await (await navigator.serviceWorker.getRegistration())?.pushManager.getSubscription();
  if (!sub) return;
  await api('DELETE', '/push', { endpoint: sub.endpoint });
  await sub.unsubscribe();
}

// Respaldo mientras la app está abierta y no hay push activado: aviso dentro de la app
const shown = new Set();
setInterval(() => {
  if (!state.user || subscribed) return;
  const now = Date.now();
  for (const t of state.tasks) {
    if (t.status === 'done' || t.reminder_min === null || !t.start_at) continue;
    const start = new Date(t.start_at).getTime();
    const key = `${t.id}:${t.start_at}`;
    if (!shown.has(key) && now >= start - t.reminder_min * 60000 && now < start + 60000) {
      shown.add(key);
      toast(`⏰ ${t.title}`);
    }
  }
}, 15000);
