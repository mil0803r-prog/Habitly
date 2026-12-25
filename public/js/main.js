import { h } from './dom.js';
import { api } from './api.js';
import { isLocal, enterLocal, leaveLocal } from './local.js';
import { state, load, onChange } from './store.js';
import { art, icon } from './art.js';
import { mascot, currentMood, setFavicon, phrase } from './mascot.js';
import { reveal, countUp, setupEffects } from './motion.js';
import { editTask } from './editors.js';
import { run, toast, formDialog, options } from './ui.js';
import { enablePush, disablePush, syncPush } from './notifications.js';
import { clearTimer } from './pomodoro.js';
import { connectDialog } from './connect.js';
import { setupSidebar } from './sidebar.js';
import { assistantButton, close as closeAssistant } from './assistant.js';
import { assistantSettings } from './assistant-settings.js';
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

// [nombre, vista, grupo del menú, visible en la barra del celular]
const ROUTES = {
  hoy: ['Hoy', todayView, 'Planear', true], calendario: ['Calendario', calendarView, 'Planear', true], tareas: ['Tareas', tasksView, 'Planear', true],
  proyectos: ['Proyectos', projectsView, 'Crecer', true], metas: ['Metas', goalsView, 'Crecer'], habitos: ['Hábitos', habitsView, 'Crecer'],
  pomodoro: ['Pomodoro', pomodoroView, 'Enfoque'], revision: ['Revisión', reviewView, 'Enfoque'],
  finanzas: ['Finanzas', financeView, 'Organizar'], notas: ['Notas', notesView, 'Organizar'],
};
const app = document.getElementById('app');
const route = () => (ROUTES[location.hash.slice(1)] ? location.hash.slice(1) : 'hoy');
let main, nav, pill, side, who, shown, face, lastMood;

// Actualiza la mascota del menú y de la pestaña solo cuando cambia el ánimo
function updateMood(announce = true) {
  const { mood } = currentMood();
  if (mood === lastMood) return false;
  const next = mascot(mood);
  face?.replaceWith(next);
  face = next;
  setFavicon(mood);
  if (announce && lastMood) toast(phrase(mood));
  lastMood = mood;
  return true;
}

const theme = (value) => { document.documentElement.dataset.theme = value; localStorage.setItem('habitly.theme', value); };
theme(localStorage.getItem('habitly.theme') || (matchMedia('(prefers-color-scheme: dark)').matches ? 'dark' : 'light'));

function render() {
  if (!state.user) return;
  const key = route();
  const scroll = shown === key ? scrollY : 0;
  const view = ROUTES[key][1]();
  const changed = shown !== key;
  if (changed) view.classList.add('enter'); // animar solo al cambiar de sección
  shown = key;
  main.replaceChildren(view);
  who.textContent = state.user.email || state.user.name || 'Sin cuenta';
  scrollTo({ top: scroll, behavior: 'instant' });
  if (changed) { reveal(view); countUp(view); }
  for (const a of nav.querySelectorAll('a')) a.classList.toggle('on', a.hash === `#${key}`);
  movePill();
  updateMood();
}

// El resaltado del menú se desliza hasta la sección activa
function movePill() {
  const active = nav.querySelector('a.on');
  if (!active) return;
  pill.style.height = `${active.offsetHeight}px`;
  pill.style.transform = `translateY(${active.offsetTop}px)`;
}

// Comparte la dirección de la app: cada persona crea su propia cuenta
async function invite() {
  const url = location.origin;
  try {
    if (navigator.share) return await navigator.share({ title: 'Habitly', text: 'Organiza tus tareas y hábitos conmigo en Habitly', url });
    await navigator.clipboard.writeText(url);
    toast('Enlace copiado. Envíaselo a tus amigos.');
  } catch (e) {
    if (e.name !== 'AbortError') toast(`Comparte este enlace: ${url}`);
  }
}

// En modo sin cuenta, avisa cuando el servidor ya permite crear cuentas
async function offerAccount() {
  const res = await fetch('/api/bootstrap').catch(() => null);
  if (res?.status !== 401) return;
  app.append(h('div.banner', {}, h('span', {}, 'Ya puedes crear tu cuenta. Lo que anotaste sin cuenta se queda en este dispositivo.'),
    h('button.btn', { onclick: () => { leaveLocal(); location.reload(); } }, 'Crear cuenta')));
}

function settings() {
  const ai = !isLocal() && assistantSettings();
  formDialog({
    title: 'Ajustes',
    fields: [
      { name: 'name', label: 'Tu nombre', value: state.user.name, maxLength: 80 },
      { name: 'currency', label: 'Moneda', type: 'select', options: ['COP', 'USD', 'EUR', 'MXN', 'PEN', 'CLP', 'ARS'].map((c) => [c, c]), value: state.user.currency },
      { name: 'push', label: 'Notificaciones en este dispositivo', type: 'select', options: [['', 'No cambiar'], ['on', 'Activar'], ['off', 'Desactivar']], value: '' },
      ai && { name: 'ai', label: 'Asistente de IA (OpenAI)', node: ai },
    ],
    onSave: async ({ push, ai: assistantData, ...data }) => {
      if (assistantData) await api('PUT', '/assistant', assistantData);
      Object.assign(state, await api('PATCH', '/me', data));
      render();
      if (push === 'on') await enablePush();
      if (push === 'off') await disablePush();
      toast('Ajustes guardados');
    },
  });
}

function shell() {
  pill = h('span.nav-pill');
  let group;
  nav = h('nav', {}, pill, Object.entries(ROUTES).map(([key, [label, , section, mobile]]) => {
    const title = group !== section && h('p.nav-group', {}, (group = section));
    return [title, h(`a${mobile ? '' : '.secondary'}`, { href: `#${key}` }, icon(key), h('span', {}, label))];
  }));
  main = h('main');
  side = h('aside.sidebar', {},
    h('div.brand', {}, (face = mascot('tranquilo')), h('div', {}, h('b.wordmark', {}, 'Habit', h('i', {}, 'ly')), h('small', {}, 'Tus metas en marcha'))),
    nav,
    h('div.side-foot', {},
      h('div.side-tools', {},
        h('button.icon', { onclick: () => theme(document.documentElement.dataset.theme === 'dark' ? 'light' : 'dark'), title: 'Modo claro u oscuro' }, icon('tema')),
        h('button.icon', { onclick: invite, title: 'Invitar amigos' }, icon('invitar')),
        !isLocal() && h('button.icon', { onclick: () => run(connectDialog), title: 'Conectar con Claude (API y MCP)' }, icon('conectar')),
        h('button.icon', { title: isLocal() ? 'Salir del modo sin cuenta' : 'Cerrar sesión', onclick: () => run(async () => {
          if (isLocal()) { leaveLocal(); clearTimer(); return location.reload(); } await disablePush().catch(() => {}); await api('POST', '/auth/logout'); clearTimer(); location.reload(); }) }, icon('salir'))),
      h('div.side-user', {}, (who = h('span')), h('button.icon', { onclick: settings, title: 'Ajustes y notificaciones' }, icon('ajustes')))));
  app.replaceChildren(h('div.layout', {}, side, main),
    h('button.fab', { title: 'Nueva tarea', 'aria-label': 'Nueva tarea', onclick: () => editTask() }, icon('crear')),
    assistantButton(settings));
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
  h('div.brand', {}, mascot('contento'), h('b.wordmark', {}, 'Habit', h('i', {}, 'ly'))),
  art.target(),
  h('h1', {}, register ? 'Crea tu cuenta' : 'Qué bueno verte'),
  h('p', {}, 'Tareas, proyectos, metas y hábitos en un solo lugar.'),
  register && field('name', 'Nombre', 'text', { maxLength: 80, autocomplete: 'name' }),
  field('email', 'Correo', 'email', { autocomplete: 'email' }),
  field('password', 'Contraseña (mínimo 8)', 'password', { minLength: 8, autocomplete: register ? 'new-password' : 'current-password' }),
  h('button.btn.lg', { type: 'submit' }, register ? 'Crear cuenta' : 'Entrar'),
  h('button.link', { type: 'button', onclick: () => loginScreen(register ? 'login' : 'register') }, register ? 'Ya tengo cuenta' : 'No tengo cuenta, quiero crearla'));
  closeAssistant();
  app.replaceChildren(h('div.auth.enter', {}, form));
  offerGoogle(form);
}

// El botón de Google solo aparece si el servidor lo tiene configurado
async function offerGoogle(form) {
  const res = await fetch('/api/auth/config').then((r) => r.json()).catch(() => null);
  if (!res?.google || !form.isConnected) return;
  const tz = encodeURIComponent(Intl.DateTimeFormat().resolvedOptions().timeZone);
  form.querySelector('p').after(h('a.btn.lg.google', { href: `/api/auth/google?tz=${tz}` }, h('b', {}, 'G'), 'Entrar con Google'), h('p.or', {}, 'o con tu correo'));
}

async function start() {
  shell();
  shown = null;
  lastMood = null;
  try {
    await load();
    // La zona horaria del dispositivo manda para los recordatorios de hábitos
    const timezone = Intl.DateTimeFormat().resolvedOptions().timeZone;
    if (timezone !== state.user.timezone) await api('PATCH', '/me', { timezone });
    syncPush().catch(() => {});
    if (isLocal()) offerAccount();
  } catch (e) {
    if (e.status === 401) return loginScreen();
    app.replaceChildren(h('div.auth', {}, h('div.auth-card', {}, h('h1', {}, 'No pudimos conectar'), h('p', {}, e.message), h('button.btn', { onclick: () => start() }, 'Reintentar'),
      h('button.btn.ghost', { onclick: () => { enterLocal(); start(); } }, 'Usar sin cuenta'),
      h('p.hint', {}, 'Sin cuenta, tus datos se guardan solo en este dispositivo y navegador.'))));
  }
}

setupEffects();
setupSidebar();
if (new URLSearchParams(location.search).has('auth_error')) {
  history.replaceState(null, '', location.pathname + location.hash);
  toast('No se pudo entrar con Google. Inténtalo de nuevo.');
}
addEventListener('resize', () => nav && movePill());
document.fonts?.ready.then(() => nav && movePill());
onChange(render);
// El ánimo también cambia con el paso de las horas
setInterval(() => { if (state.user && updateMood() && route() === 'hoy' && !document.querySelector('dialog')) render(); }, 60000);
addEventListener('hashchange', render);
// Refresca al volver a la pestaña (cambios hechos desde otro dispositivo)
document.addEventListener('visibilitychange', () => { if (!document.hidden && state.user && !document.querySelector('dialog')) load().catch(() => {}); });
start();
