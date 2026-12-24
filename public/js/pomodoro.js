// Temporizador global: sigue contando aunque cambies de sección o recargues
import { createItem } from './store.js';
import { run, toast, confetti } from './ui.js';
import { today, pad } from './dates.js';

const KEY = 'habitly.pomodoro';
export const MODES = { focus: ['Enfoque', 25], short: ['Descanso', 5], long: ['Descanso largo', 15] };
const fresh = () => ({ mode: 'focus', minutes: 25, endAt: null, left: 25 * 60, taskId: null, rounds: 0 });
export let timer = fresh();
try { timer = { ...fresh(), ...JSON.parse(localStorage.getItem(KEY)) }; } catch { /* estado nuevo */ }

const listeners = new Set();
const save = () => { localStorage.setItem(KEY, JSON.stringify(timer)); listeners.forEach((fn) => fn()); };
export const onTick = (fn) => { listeners.clear(); listeners.add(fn); };
export const remaining = () => (timer.endAt ? Math.max(0, Math.round((timer.endAt - Date.now()) / 1000)) : timer.left);
export const clock = () => `${pad(Math.floor(remaining() / 60))}:${pad(remaining() % 60)}`;

export function setMode(mode, minutes = MODES[mode][1]) { Object.assign(timer, { mode, minutes, left: minutes * 60, endAt: null }); save(); }
export function toggle() {
  if (timer.endAt) Object.assign(timer, { left: remaining(), endAt: null });
  else timer.endAt = Date.now() + timer.left * 1000;
  save();
}
export function reset() { setMode(timer.mode, timer.minutes); }
export function setTask(id) { timer.taskId = id || null; save(); }
export function clearTimer() { timer = fresh(); localStorage.removeItem(KEY); }

function beep() {
  try {
    const ctx = new AudioContext();
    [0, 0.25, 0.5].forEach((t) => {
      const o = ctx.createOscillator(), g = ctx.createGain();
      o.connect(g).connect(ctx.destination);
      o.frequency.value = 880; g.gain.value = 0.08;
      o.start(ctx.currentTime + t); o.stop(ctx.currentTime + t + 0.15);
    });
  } catch { /* sin audio */ }
}

async function finish() {
  const wasFocus = timer.mode === 'focus';
  const { minutes, taskId } = timer;
  if (wasFocus) timer.rounds++;
  setMode(wasFocus ? (timer.rounds % 4 === 0 ? 'long' : 'short') : 'focus');
  const message = wasFocus ? '¡Pomodoro completado! Toma un descanso.' : 'Descanso terminado. ¡A enfocarse!';
  beep();
  toast(message);
  if (window.Notification?.permission === 'granted') navigator.serviceWorker?.ready.then((r) => r.showNotification('Habitly', { body: message, icon: '/icon.svg' }));
  if (wasFocus) { confetti(); await run(() => createItem('pomodoros', { minutes, task_id: taskId, date: today() })); }
}

setInterval(() => {
  if (!timer.endAt) return;
  if (remaining() <= 0) finish();
  else listeners.forEach((fn) => fn());
}, 500);
