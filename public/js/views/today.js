import { h } from '../dom.js';
import { icon } from '../art.js';
import { mascot, currentMood, phrase } from '../mascot.js';
import { state, toggleHabit } from '../store.js';
import { editTask } from '../editors.js';
import { run, empty, progress, confetti } from '../ui.js';
import { today, fmt, hhmm, taskDay, parseYmd, ymd, addDays } from '../dates.js';
import { taskRow } from './tasks.js';

export function todayView() {
  const day = today();
  const due = state.tasks.filter((t) => taskDay(t) === day);
  const late = state.tasks.filter((t) => t.status !== 'done' && taskDay(t) && taskDay(t) < day);
  const habits = state.habits.filter((x) => x.days.includes(parseYmd(day).getDay()));
  const isDone = (x) => state.habit_logs.some((l) => l.habit_id === x.id && l.date === day);
  const total = due.length + habits.length;
  const done = due.filter((t) => t.status === 'done').length + habits.filter(isDone).length;
  const pct = total ? Math.round((done / total) * 100) : 0;
  const { mood, missed } = currentMood();
  const hour = new Date().getHours();
  const greeting = hour < 12 ? 'Buenos días' : hour < 19 ? 'Buenas tardes' : 'Buenas noches';
  const focus = state.pomodoros.filter((p) => p.date === day).reduce((s, p) => s + p.minutes, 0);
  const ordered = [...due].sort((a, b) => (a.status === 'done') - (b.status === 'done') || String(a.start_at || 'z').localeCompare(String(b.start_at || 'z')));

  return h('section', {},
    h('div.hero', {},
      h('div', {},
        h('p.eyebrow', {}, fmt(new Date(), { weekday: 'long', day: 'numeric', month: 'long' })),
        h('h1', {}, state.user.name ? `${greeting}, ${state.user.name.split(' ')[0]}` : greeting),
        h('p', {}, total ? `Llevas ${done} de ${total} cosas de hoy. ${pct === 100 ? '¡Día completo! 🏆' : ''}` : 'Tu día está libre. ¿Qué quieres lograr?'),
        h('p.bubble', {}, phrase(mood), missed > 0 && h('small', {}, ` (${missed} sin cumplir)`)),
        h('button.btn', { onclick: () => editTask({}, { due_date: day }) }, '+ Nueva tarea')),
      h('div.ring-box', {}, h('div.ring', { style: { '--p': pct } }), mascot(mood, 'buddy'), h('b', {}, `${pct}%`))),
    h('div.stats', {}, [
      ['tareas', 'trabajo', '#tareas', state.tasks.filter((t) => t.status !== 'done').length, 'tareas pendientes'],
      ['racha', 'negocio', '#habitos', habits.filter(isDone).length, `de ${habits.length} hábitos hoy`],
      ['pomodoro', 'estudio', '#pomodoro', focus, 'minutos de enfoque'],
      ['metas', 'salud', '#metas', state.goals.filter((g) => g.status === 'active').length, 'metas en marcha'],
    ].map(([name, cat, href, n, label]) => h(`a.stat.cat-${cat}`, { href }, icon(name), h('b', { 'data-count': n }, n), h('span', {}, label)))),
    h('div.columns', {},
      h('div.card', {},
        h('h2', {}, 'Tareas de hoy'),
        ordered.length ? ordered.map((t) => taskRow(t, t.start_at ? hhmm(new Date(t.start_at)) : '')) : empty('relax', 'Sin tareas para hoy', 'Disfruta o planea algo nuevo.'),
        late.length > 0 && [h('h2.late', {}, `Atrasadas (${late.length})`), late.map((t) => taskRow(t))]),
      h('div.card', {},
        h('h2', {}, 'Hábitos'),
        habits.length ? habits.map((x) => h(`button.habit-check${isDone(x) ? '.on' : ''}`, {
          onclick: (e) => run(async () => { const { clientX, clientY } = e; if (await toggleHabit(x.id, day)) confetti(clientX, clientY); }),
        }, h(`span.check.cat-${x.category}`, {}, '✓'), h('span', {}, x.name))) : empty('plant', 'Sin hábitos hoy', 'Créalos en la sección Hábitos.'),
        state.goals.some((g) => g.status === 'active') && [
          h('h2', {}, 'Tus metas'),
          state.goals.filter((g) => g.status === 'active').slice(0, 4).map((g) => h('a.goal-mini', { href: '#metas' }, h('span', {}, g.title), progress(goalPct(g), g.category))),
        ])));
}

/** Cumplimiento de los hábitos en los últimos 7 días; null si aún no toca ninguno */
function habitPct(habits) {
  let due = 0, done = 0;
  for (const x of habits) {
    const logs = new Set(state.habit_logs.filter((l) => l.habit_id === x.id).map((l) => l.date));
    const since = x.created_at ? ymd(new Date(x.created_at)) : '';
    for (let i = 0; i < 7; i++) {
      const d = addDays(new Date(), -i);
      const key = ymd(d);
      // Hoy solo cuenta si ya está hecho: todavía queda día
      if (!logs.has(key) && (i === 0 || key < since || !x.days.includes(d.getDay()))) continue;
      due++;
      if (logs.has(key)) done++;
    }
  }
  return due ? Math.round((done / due) * 100) : null;
}

/** Promedio entre las tareas (propias y de sus proyectos) y la constancia de sus hábitos */
export function goalPct(goal) {
  if (goal.status === 'done') return 100;
  if (goal.kind === 'financiera') return goal.target_amount ? Math.min(100, Math.round((goal.saved_amount / goal.target_amount) * 100)) : 0;
  const projects = state.projects.filter((p) => p.goal_id === goal.id).map((p) => p.id);
  const tasks = state.tasks.filter((t) => t.goal_id === goal.id || projects.includes(t.project_id));
  const parts = [
    tasks.length ? Math.round((tasks.filter((t) => t.status === 'done').length / tasks.length) * 100) : null,
    habitPct(state.habits.filter((x) => x.goal_id === goal.id)),
  ].filter((v) => v !== null);
  return parts.length ? Math.round(parts.reduce((a, b) => a + b, 0) / parts.length) : goal.progress;
}
