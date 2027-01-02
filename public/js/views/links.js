// La meta une todo: proyectos y hábitos aportan a ella y se ven entre sí
import { h } from '../dom.js';
import { state, toggleHabit } from '../store.js';
import { run, confetti } from '../ui.js';
import { today, parseYmd } from '../dates.js';
import { editTask, setTaskDone, linkExisting, linkable } from '../editors.js';

export const money = (n) => new Intl.NumberFormat(state.user.currency === 'PEN' ? 'es-PE' : 'es-CO', { style: 'currency', currency: state.user.currency, currencyDisplay: 'narrowSymbol', maximumFractionDigits: ['COP', 'CLP'].includes(state.user.currency) ? 0 : 2 }).format(n);

let wanted = null;
/** Abre el tablero de un proyecto desde cualquier sección */
export const openProject = (id) => { wanted = id; location.hash = 'proyectos'; };
export const takeWanted = () => { const id = wanted; wanted = null; return id; };

export const projectPct = (p) => {
  const tasks = state.tasks.filter((t) => t.project_id === p.id);
  return tasks.length ? Math.round((tasks.filter((t) => t.status === 'done').length / tasks.length) * 100) : 0;
};

/** Hábito que se puede marcar como hecho hoy desde la meta o el proyecto */
export function habitPill(x) {
  const day = today();
  const done = state.habit_logs.some((l) => l.habit_id === x.id && l.date === day);
  const due = x.days.includes(parseYmd(day).getDay());
  return h(`button.pill.cat-${x.category}${done ? '.on' : ''}`, {
    type: 'button', 'aria-pressed': String(done), title: due || done ? 'Marcar hoy' : 'Hoy no toca',
    disabled: !due && !done,
    onclick: (e) => { const { clientX, clientY } = e; run(async () => { if (await toggleHabit(x.id, day)) confetti(clientX, clientY); }); },
  }, h('i', {}, done ? '✓' : ''), x.name);
}

export function goalTag(goalId) {
  const goal = state.goals.find((g) => g.id === goalId);
  return goal ? h('a.goal-tag', { href: '#metas', onclick: (e) => e.stopPropagation() }, `🎯 ${goal.title}`) : null;
}

export const linkButton = (res, field, targetId, label) => linkable(res, field, targetId).length > 0
  && h('button.pill.add', { type: 'button', onclick: () => linkExisting(res, field, targetId, label) }, '🔗 Enlazar');

/** Tarea enlazada: el círculo la marca y el nombre la abre */
function taskPill(t) {
  const done = t.status === 'done';
  return h(`span.pill.task-pill.cat-${t.category}${done ? '.on' : ''}`, {},
    h('button', { type: 'button', role: 'checkbox', 'aria-checked': String(done), 'aria-label': `Marcar ${t.title}`, onclick: (e) => run(() => setTaskDone(t, !done, e.detail ? e : null)) }, h('i', {}, done ? '✓' : '')),
    h('button', { type: 'button', onclick: () => editTask(t) }, t.title));
}

/** Bloque "Tareas" de una meta o un hábito, con crear y enlazar */
export function taskLinks(field, targetId, defaults = {}) {
  const tasks = state.tasks.filter((t) => t[field] === targetId).sort((a, b) => (a.status === 'done') - (b.status === 'done'));
  return h('div.linked', {},
    h('b', {}, 'Tareas'),
    h('div.pills', {},
      tasks.slice(0, 8).map(taskPill),
      tasks.length > 8 && h('a.pill', { href: '#tareas' }, `+${tasks.length - 8} más`),
      h('button.pill.add', { type: 'button', onclick: () => editTask({}, { [field]: targetId, ...defaults }) }, '+ Tarea'),
      linkButton('tasks', field, targetId, 'tarea')));
}
