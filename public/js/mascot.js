// La mascota de Habitly cambia de ánimo según lo que cumples
import { svg } from './dom.js';
import { state } from './store.js';
import { today, parseYmd, taskDay } from './dates.js';

export const MOODS = {
  celebrando: { colors: ['#ff9f1c', '#ff5d8f'], say: ['¡Todo listo! Eres imparable 🎉', '¡Día perfecto! Estoy feliz 🥳'] },
  contento: { colors: ['#6c47ff', '#ff6f91'], say: ['¡Vas muy bien! Sigue así 💪', '¡Una menos! Me encanta 😄'] },
  tranquilo: { colors: ['#6c47ff', '#b14bf4'], say: ['¿Empezamos? Yo te acompaño 🙂'] },
  triste: { colors: ['#5b5f97', '#8d86b8'], say: ['Tienes cosas pendientes… ¿las hacemos? 🥺'] },
  llorando: { colors: ['#2f4b8f', '#5b7fc7'], say: ['Me dejaste esperando… haz aunque sea una 😢'] },
};

/** Calcula el ánimo: atrasadas, horarios que ya pasaron y lo cumplido hoy */
export function currentMood(now = new Date()) {
  if (!state.tasks) return { mood: 'tranquilo', missed: 0 };
  const day = today();
  const missed = state.tasks.filter((t) => t.status !== 'done' && taskDay(t)
    && (taskDay(t) < day || (t.start_at && new Date(t.start_at).getTime() + t.duration_min * 60000 < now.getTime()))).length;
  const tasks = state.tasks.filter((t) => taskDay(t) === day);
  const habits = state.habits.filter((x) => x.days.includes(parseYmd(day).getDay()));
  const done = tasks.filter((t) => t.status === 'done').length
    + habits.filter((x) => state.habit_logs.some((l) => l.habit_id === x.id && l.date === day)).length;
  const total = tasks.length + habits.length;
  const left = total - done;
  const hour = now.getHours();
  let mood = 'tranquilo';
  if (total && !left && !missed) mood = 'celebrando';
  else if (missed >= 3 || (hour >= 20 && total && !done)) mood = 'llorando';
  else if (missed || (hour >= 18 && left)) mood = 'triste';
  else if (done) mood = 'contento';
  return { mood, missed };
}

const INK = '#2a1f5c';
const line = (d, extra = {}) => svg('path', { d, fill: 'none', stroke: INK, 'stroke-width': 3, 'stroke-linecap': 'round', 'stroke-linejoin': 'round', ...extra });
const dot = (cx, cy, r, fill = INK, extra = {}) => svg('circle', { cx, cy, r, fill, ...extra });
const tear = (x, delay) => svg('path', { d: `M${x} 34q-3.500 5 0 7q3.500-2 0-7z`, fill: '#4db5ff', class: 'tear', style: `animation-delay:${delay}s` });
const blush = () => [dot(17, 37, 3.5, '#ff8fab', { opacity: 0.7 }), dot(47, 37, 3.5, '#ff8fab', { opacity: 0.7 })];

const FACES = {
  celebrando: () => [line('M20 29q4-6 8 0M36 29q4-6 8 0'), svg('path', { d: 'M21 36h22q-2 13-11 13t-11-13z', fill: INK }), ...blush(),
    svg('path', { d: 'M55 7v8M51 11h8M9 10v6M6 13h6', stroke: '#fff3b0', 'stroke-width': 2.5, 'stroke-linecap': 'round', class: 'sparkle' })],
  contento: () => [dot(24, 29, 3.2), dot(40, 29, 3.2), line('M22 39q10 10 20 0'), ...blush()],
  tranquilo: () => [dot(24, 29, 3.2), dot(40, 29, 3.2), line('M24 40q8 6 16 0')],
  triste: () => [dot(24, 31, 3.2), dot(40, 31, 3.2), line('M18 24l9-3M46 24l-9-3'), line('M24 44q8-7 16 0')],
  llorando: () => [line('M19 30q5-5 10 0M35 30q5-5 10 0'), line('M18 23l9-3M46 23l-9-3'), svg('path', { d: 'M23 46q9-12 18 0q-9 4-18 0z', fill: INK }), tear(20, 0), tear(44, 0.6)],
};

let count = 0;
export function mascot(mood = 'contento', cls = 'logo') {
  const id = `m-g${++count}`;
  const [from, to] = MOODS[mood].colors;
  return svg('svg', { viewBox: '0 0 64 64', class: `${cls} mascot ${mood}`, role: 'img', 'aria-label': `Mascota: ${mood}` },
    svg('defs', {}, svg('linearGradient', { id, x1: 0, y1: 0, x2: 1, y2: 1 }, svg('stop', { offset: 0, 'stop-color': from }), svg('stop', { offset: 1, 'stop-color': to }))),
    svg('rect', { width: 64, height: 64, rx: 19, fill: `url(#${id})` }),
    dot(32, 34, 23, '#fff'),
    svg('g', { class: 'face' }, ...FACES[mood]()));
}

export const phrase = (mood) => MOODS[mood].say[new Date().getDate() % MOODS[mood].say.length];

/** El icono de la pestaña también cambia de ánimo */
export function setFavicon(mood) {
  const icon = mascot(mood);
  icon.setAttribute('xmlns', 'http://www.w3.org/2000/svg');
  const link = document.querySelector('link[rel="icon"]');
  if (link) link.href = `data:image/svg+xml,${encodeURIComponent(new XMLSerializer().serializeToString(icon))}`;
}
