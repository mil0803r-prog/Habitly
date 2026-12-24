import { h } from './dom.js';
import { api } from './api.js';
import { isLocal, enterLocal, leaveLocal } from './local.js';
import { state, load, onChange } from './store.js';
import { logo, art } from './art.js';
import { run, toast, formDialog, options } from './ui.js';
import { enablePush, disablePush, syncPush } from './notifications.js';
import { clearTimer } from './pomodoro.js';
import { todayView } from './views/today.js';
import { calendarView } from './views/calendar.js';
import { tasksView } from './views/tasks.js';
import { projectsView } from './views/projects.js';
import { goalsView } from './views/goals.js';
import { habitsView } from './views/habits.js';
import { pomodoroView } from './views/pomodoro.js';
import { reviewView } from './views/review.js';
import { financeView } from './views/finance.js';
import { notesView } from './views/notes.js';

const ROUTES = {
  hoy: ['☀️', 'Hoy', todayView], calendario: ['📅', 'Calendario', calendarView], tareas: ['✅', 'Tareas', tasksView],
  proyectos: ['📁', 'Proyectos', projectsView], metas: ['🎯', 'Metas', goalsView], habitos: ['🌱', 'Hábitos', habitsView],
  pomodoro: ['🍅', 'Pomodoro', pomodoroView], revision: ['🔍', 'Revisión', reviewView], finanzas: ['💰', 'Finanzas', financeView], notas: ['📝', 'Notas', notesView],
};
const app = document.getElementById('app');
const route = () => (ROUTES[location.hash.slice(1)] ? location.hash.slice(1) : 'hoy');
let main, nav, shown;

const theme = (value) => { document.documentElement.dataset.theme = value; localStorage.setItem('habitly.theme', value); };
theme(localStorage.getItem('habitly.theme') || (matchMedia('(prefers-color-scheme: dark)').matches ? 'dark' : 'light'));

function render() {
  if (!state.user) return;
  const key = route();
  const scroll = shown === key ? scrollY : 0;
  const view = ROUTES[key][2]();
  if (shown !== key) view.classList.add('enter'); // animar solo al cambiar de sección
  shown = key;
  main.replaceChildren(view);
  scrollTo(0, scroll);
  for (const a of nav.querySelectorAll('a')) a.classList.toggle('on', a.hash === `#${key}`);
}

function settings() {
  formDialog({
    title: 'Ajustes',
    fields: [
      { name: 'name', label: 'Tu nombre', value: state.user.name, maxLength: 80 },
      { name: 'currency', label: 'Moneda', type: 'select', options: ['COP', 'USD', 'EUR', 'MXN', 'PEN', 'CLP', 'ARS'].map((c) => [c, c]), value: state.user.currency },
      { name: 'push', label: 'Notificaciones en este dispositivo', type: 'select', options: [['', 'No cambiar'], ['on', 'Activar'], ['off', 'Desactivar']], value: '' },
    ],
    onSave: async ({ push, ...data }) => {
      Object.assign(state, await api('PATCH', '/me', data));
      render();
      if (push === 'on') await enablePush();
      if (push === 'off') await disablePush();
      toast('Ajustes guardados');
    },
  });
}

function shell() {
  nav = h('nav', {}, Object.entries(ROUTES).map(([key, [icon, label]]) => h('a', { href: `#${key}` }, h('span', {}, icon), label)));
  main = h('main');
  app.replaceChildren(h('div.layout', {},
    h('aside.sidebar', {},
      h('div.brand', {}, logo(), h('b', {}, 'Habitly')),
      nav,
      h('div.side-foot', {},
        h('button.icon', { onclick: () => theme(document.documentElement.dataset.theme === 'dark' ? 'light' : 'dark'), title: 'Modo claro u oscuro' }, '🌓'),
        h('button.icon', { onclick: settings, title: 'Ajustes y notificaciones' }, '⚙️'),
        h('button.icon', { title: isLocal() ? 'Salir del modo sin cuenta' : 'Cerrar sesión', onclick: () => run(async () => {
          if (isLocal()) { leaveLocal(); clearTimer(); return location.reload(); } await disablePush().catch(() => {}); await api('POST', '/auth/logout'); clearTimer(); location.reload(); }) }, '🚪'))),
    main));
}

function loginScreen(mode = 'login') {
  const register = mode === 'register';
  const field = (name, label, type, extra = {}) => h('label.field', {}, h('span', {}, label), h('input', { name, type, required: true, ...extra }));
  const form = h('form.auth-card', {
    onsubmit: (e) => {
      e.preventDefault();
      const data = { ...Object.fromEntries(new FormData(form)), timezone: Intl.DateTimeFormat().resolvedOptions().timeZone };
      run(async () => { await api('POST', `/auth/${mode}`, data); await start(); });
    },
  },
  h('div.brand', {}, logo(), h('b', {}, 'Habitly')),
  art.target(),
  h('h1', {}, register ? 'Crea tu cuenta' : 'Qué bueno verte'),
  h('p', {}, 'Tareas, proyectos, metas y hábitos en un solo lugar.'),
  register && field('name', 'Nombre', 'text', { maxLength: 80, autocomplete: 'name' }),
  field('email', 'Correo', 'email', { autocomplete: 'email' }),
  field('password', 'Contraseña (mínimo 8)', 'password', { minLength: 8, autocomplete: register ? 'new-password' : 'current-password' }),
  h('button.btn.lg', { type: 'submit' }, register ? 'Crear cuenta' : 'Entrar'),
  h('button.link', { type: 'button', onclick: () => loginScreen(register ? 'login' : 'register') }, register ? 'Ya tengo cuenta' : 'No tengo cuenta, quiero crearla'));
  app.replaceChildren(h('div.auth.enter', {}, form));
}

async function start() {
  shell();
  shown = null;
  try {
    await load();
    // La zona horaria del dispositivo manda para los recordatorios de hábitos
    const timezone = Intl.DateTimeFormat().resolvedOptions().timeZone;
    if (timezone !== state.user.timezone) await api('PATCH', '/me', { timezone });
    syncPush().catch(() => {});
  } catch (e) {
    if (e.status === 401) return loginScreen();
    app.replaceChildren(h('div.auth', {}, h('div.auth-card', {}, h('h1', {}, 'No pudimos conectar'), h('p', {}, e.message), h('button.btn', { onclick: () => start() }, 'Reintentar'),
      h('button.btn.ghost', { onclick: () => { enterLocal(); start(); } }, 'Usar sin cuenta'),
      h('p.hint', {}, 'Sin cuenta, tus datos se guardan solo en este dispositivo y navegador.'))));
  }
}

onChange(render);
addEventListener('hashchange', render);
// Refresca al volver a la pestaña (cambios hechos desde otro dispositivo)
document.addEventListener('visibilitychange', () => { if (!document.hidden && state.user && !document.querySelector('dialog')) load().catch(() => {}); });
start();
