import { h } from '../dom.js';
import { state } from '../store.js';
import { editGoal } from '../editors.js';
import { header, empty, progress, catDot } from '../ui.js';
import { prettyDate } from '../dates.js';
import { goalPct } from './today.js';

export function goalsView() {
  const block = (kind, title) => {
    const goals = state.goals.filter((g) => g.kind === kind);
    return goals.length > 0 && [h('h2.section', {}, title), h('div.cards', {}, goals.map((g) => {
      const pct = goalPct(g);
      return h(`button.card.click${g.status === 'done' ? '.won' : ''}`, { onclick: () => editGoal(g) },
        h('h2', {}, catDot(g.category), g.title, g.status === 'done' && ' 🏆'),
        g.why && h('p', {}, g.why),
        progress(pct, g.category),
        h('small', {}, `${pct}%${g.target_date ? ` · para ${prettyDate(g.target_date)}` : ''}`));
    }))];
  };
  return h('section', {},
    header('Metas y propósitos', h('button.btn', { onclick: () => editGoal() }, '+ Nueva')),
    state.goals.length ? [block('meta', 'Metas'), block('proposito', 'Propósitos')]
      : empty('target', 'Define hacia dónde vas', 'Conecta proyectos y tareas a una meta y el avance se calcula solo.'));
}
