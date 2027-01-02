// La meta une todo: proyectos y hábitos aportan a ella y se ven entre sí
import { h } from '../dom.js';
import { state, toggleHabit } from '../store.js';
import { run, confetti } from '../ui.js';
import { today, parseYmd } from '../dates.js';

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
