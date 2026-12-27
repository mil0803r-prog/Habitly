import { h } from '../dom.js';
import { state } from '../store.js';
import { editGoal, editProject, editHabit } from '../editors.js';
import { openProject, projectPct, habitPill } from './links.js';
import { header, empty, progress, catDot } from '../ui.js';
import { prettyDate } from '../dates.js';
import { goalPct } from './today.js';

export function goalsView() {
  const block = (kind, title) => {
    const goals = state.goals.filter((g) => g.kind === kind);
    return goals.length > 0 && [h('h2.section', {}, title), h('div.cards', {}, goals.map((g) => {
      const pct = goalPct(g);
      const projects = state.projects.filter((p) => p.goal_id === g.id);
      const habits = state.habits.filter((x) => x.goal_id === g.id);
      const link = { goal_id: g.id, category: g.category };
      return h(`div.card${g.status === 'done' ? '.won' : ''}`, {},
        h('h2', {}, catDot(g.category), h('button.link.goal-title', { onclick: () => editGoal(g) }, g.title), g.status === 'done' && ' 🏆'),
        g.why && h('p', {}, g.why),
        progress(pct, g.category),
        h('small', {}, `${pct}%${g.target_date ? ` · para ${prettyDate(g.target_date)}` : ''}`),
        h('div.linked', {},
          h('b', {}, 'Proyectos'),
          h('div.pills', {},
            projects.map((p) => h(`button.pill.cat-${p.category}`, { type: 'button', onclick: () => openProject(p.id) }, `${p.name} · ${projectPct(p)}%`)),
            h('button.pill.add', { type: 'button', onclick: () => editProject(link) }, '+ Proyecto'))),
        h('div.linked', {},
          h('b', {}, 'Hábitos'),
          h('div.pills', {}, habits.map(habitPill),
            h('button.pill.add', { type: 'button', onclick: () => editHabit(link) }, '+ Hábito'))));
    }))];
  };
  return h('section', {},
    header('Metas y propósitos', h('button.btn', { onclick: () => editGoal() }, '+ Nueva')),
    state.goals.length ? [block('meta', 'Metas'), block('proposito', 'Propósitos')]
      : empty('target', 'Define hacia dónde vas', 'Conecta proyectos, hábitos y tareas a una meta y el avance se calcula solo.'));
}
