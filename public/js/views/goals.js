import { h } from '../dom.js';
import { state } from '../store.js';
import { editGoal, editProject, editHabit, addSavings, linkExisting } from '../editors.js';
import { openProject, projectPct, habitPill, money } from './links.js';
import { header, progress, catDot } from '../ui.js';
import { prettyDate } from '../dates.js';
import { goalPct } from './today.js';

const TERMS = [['', 'Todas'], ['corto', 'Corto'], ['mediano', 'Mediano'], ['largo', 'Largo']];
const TERM_TAGS = { corto: '⚡ Corto plazo', mediano: '🧭 Mediano plazo', largo: '🏔️ Largo plazo' };
let term = ''; // filtro elegido; se conserva al volver a la sección
// Un color propio por meta, repartido por orden de creación para que las vecinas no se repitan
const COLORS = ['#f59e0b', '#06b6d4', '#ec4899', '#22c55e', '#8b5cf6', '#ef4444', '#3b82f6', '#eab308'];
const colorOf = (goal) => COLORS[state.goals.filter((g) => g.id < goal.id).length % COLORS.length];

export function goalsView() {
  const root = h('section');
  // Lo nuevo nace en el plazo que se está mirando
  const create = (kind) => editGoal({ kind, term });
  const block = (kind, title, add) => {
    const goals = state.goals.filter((g) => g.kind === kind && (!term || g.term === term));
    if (!goals.length && !add) return false;
    return [h('h2.section', {}, title), h('div.cards', {}, !goals.length && h('button.card.new-goal', { type: 'button', onclick: () => create(kind) }, add), goals.map((g) => {
      const pct = goalPct(g);
      const projects = state.projects.filter((p) => p.goal_id === g.id);
      const habits = state.habits.filter((x) => x.goal_id === g.id);
      const link = { goal_id: g.id, category: g.category };
      // Solo se ofrece enlazar si queda algo fuera de esta meta
      const attach = (res, label) => state[res].some((x) => x.goal_id !== g.id)
        && h('button.pill.add', { type: 'button', onclick: () => linkExisting(res, g, label) }, '🔗 Enlazar');
      return h(`div.card.goal-card${g.status === 'done' ? '.won' : ''}`, { style: { '--goal': colorOf(g) } },
        h('div.goal-head', {},
          h('h2', {}, catDot(g.category), h('button.link.goal-title', { onclick: () => editGoal(g) }, g.title), g.status === 'done' && ' 🏆'),
          h('button.pill.goal-edit', { type: 'button', 'aria-label': `Editar ${g.title}`, onclick: () => editGoal(g) }, '✏️ Editar')),
        g.term && h('span.goal-tag', {}, TERM_TAGS[g.term]),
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
            h('button.pill.add', { type: 'button', onclick: () => editProject(link) }, '+ Proyecto'),
            attach('projects', 'proyecto'))),
        h('div.linked', {},
          h('b', {}, 'Hábitos'),
          h('div.pills', {}, habits.map(habitPill),
            h('button.pill.add', { type: 'button', onclick: () => editHabit(link) }, '+ Hábito'),
            attach('habits', 'hábito'))));
    }))];
  };
  const draw = () => root.replaceChildren(...[
    header('Metas y propósitos',
      h('button.btn', { onclick: () => create('financiera') }, '+ Financiera'),
      h('button.btn.ghost', { onclick: () => create('meta') }, '+ Personal')),
    h('div.segmented.terms', {}, TERMS.map(([value, label]) =>
      h('button', { class: term === value ? 'on' : '', 'aria-pressed': String(term === value), onclick: () => { term = value; draw(); } }, label))),
    block('financiera', '💰 Metas financieras', '+ Crear meta financiera'),
    block('meta', '🌱 Metas personales', '+ Crear meta personal'),
    block('proposito', '✨ Propósitos'),
  ].flat().filter(Boolean));
  draw();
  return root;
}
