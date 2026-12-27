import { h } from '../dom.js';
import { state } from '../store.js';
import { editGoal, editProject, editHabit, addSavings } from '../editors.js';
import { openProject, projectPct, habitPill, money } from './links.js';
import { header, progress, catDot } from '../ui.js';
import { prettyDate } from '../dates.js';
import { goalPct } from './today.js';

export function goalsView() {
  const block = (kind, title, add) => {
    const goals = state.goals.filter((g) => g.kind === kind);
    if (!goals.length && !add) return false;
    return [h('h2.section', {}, title), h('div.cards', {}, !goals.length && h('button.card.new-goal', { type: 'button', onclick: () => editGoal({ kind }) }, add), goals.map((g) => {
      const pct = goalPct(g);
      const projects = state.projects.filter((p) => p.goal_id === g.id);
      const habits = state.habits.filter((x) => x.goal_id === g.id);
      const link = { goal_id: g.id, category: g.category };
      return h(`div.card${g.status === 'done' ? '.won' : ''}`, {},
        h('h2', {}, catDot(g.category), h('button.link.goal-title', { onclick: () => editGoal(g) }, g.title), g.status === 'done' && ' 🏆'),
        g.why && h('p', {}, g.why),
        progress(pct, g.category),
        h('small', {}, `${pct}%${g.target_date ? ` · para ${prettyDate(g.target_date)}` : ''}`),
        kind === 'financiera' && h('div.savings', {},
          h('span', {}, h('b', {}, money(g.saved_amount || 0)), ` de ${money(g.target_amount || 0)}`),
          h('button.pill.add', { type: 'button', onclick: () => addSavings(g) }, '+ Sumar')),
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
    header('Metas y propósitos',
      h('button.btn', { onclick: () => editGoal({ kind: 'financiera' }) }, '+ Financiera'),
      h('button.btn.ghost', { onclick: () => editGoal({ kind: 'meta' }) }, '+ Personal')),
    block('financiera', '💰 Metas financieras', '+ Crear meta financiera'),
    block('meta', '🌱 Metas personales', '+ Crear meta personal'),
    block('proposito', '✨ Propósitos'));
}
