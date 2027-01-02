import { h } from '../dom.js';
import { state, updateItem } from '../store.js';
import { editProject, editTask, editHabit } from '../editors.js';
import { run, header, empty, progress, catDot, confetti } from '../ui.js';
import { prettyDate } from '../dates.js';
import { takeWanted, goalTag, habitPill, linkButton } from './links.js';

let openId = null;
const COLUMNS = [['todo', 'Por hacer'], ['doing', 'En curso'], ['done', 'Hecho']];
const stats = (p) => {
  const tasks = state.tasks.filter((t) => t.project_id === p.id);
  const done = tasks.filter((t) => t.status === 'done').length;
  return { tasks, done, pct: tasks.length ? Math.round((done / tasks.length) * 100) : 0 };
};

export function projectsView() {
  const root = h('section');
  openId = takeWanted() ?? openId;
  const draw = () => {
    const project = state.projects.find((p) => p.id === openId);
    root.replaceChildren(...(project ? board(project) : grid()));
  };
  const grid = () => [
    header('Proyectos', h('button.btn', { onclick: () => editProject() }, '+ Nuevo proyecto')),
    state.projects.length ? h('div.cards', {}, state.projects.map((p) => {
      const s = stats(p);
      return h('button.card.click', { onclick: () => { openId = p.id; draw(); } },
        h('h2', {}, catDot(p.category), p.name),
        h('p', {}, p.description || 'Sin descripción'),
        state.goals.some((g) => g.id === p.goal_id) && h('span.goal-tag', {}, `🎯 ${state.goals.find((g) => g.id === p.goal_id).title}`),
        progress(s.pct, p.category),
        h('small', {}, `${s.done}/${s.tasks.length} tareas · ${s.pct}%${p.due_date ? ` · vence ${prettyDate(p.due_date)}` : ''}`));
    })) : empty('folder', 'Aún no tienes proyectos', 'Un proyecto agrupa las tareas que van hacia un mismo resultado.'),
  ];
  const board = (p) => [
    header(p.name,
      h('button.btn.ghost', { onclick: () => { openId = null; draw(); } }, '‹ Proyectos'),
      h('button.btn.ghost', { onclick: () => editProject(p) }, 'Editar'),
      h('button.btn', { onclick: () => editTask({}, { project_id: p.id, category: p.category }) }, '+ Tarea'),
      linkButton('tasks', 'project_id', p.id, 'tarea')),
    progress(stats(p).pct, p.category),
    h('div.card.linked', {},
      goalTag(p.goal_id) ?? h('button.pill.add', { type: 'button', onclick: () => editProject(p) }, '+ Conectar a una meta'),
      p.goal_id && h('div.pills', {},
        state.habits.filter((x) => x.goal_id === p.goal_id).map(habitPill),
        h('button.pill.add', { type: 'button', onclick: () => editHabit({ goal_id: p.goal_id, category: p.category }) }, '+ Hábito'))),
    h('div.board', {}, COLUMNS.map(([status, label], i) => {
      const tasks = stats(p).tasks.filter((t) => t.status === status);
      const move = (t, to, event) => run(async () => { if (to === 'done' && t.status !== 'done') confetti(event?.clientX, event?.clientY); await updateItem('tasks', t.id, { status: to }); });
      return h('div.column', {
        ondragover: (e) => e.preventDefault(),
        ondrop: (e) => {
          e.preventDefault();
          const t = state.tasks.find((x) => x.id === Number(e.dataTransfer.getData('text/task')));
          if (t && t.status !== status) move(t, status, { clientX: e.clientX, clientY: e.clientY });
        },
      },
      h('h3', {}, `${label} (${tasks.length})`),
      tasks.map((t) => h(`div.ticket.cat-${t.category}`, { draggable: true, ondragstart: (e) => e.dataTransfer.setData('text/task', String(t.id)) },
        h('button.link', { onclick: () => editTask(t) }, t.title),
        h('div.ticket-foot', {},
          h('small', {}, prettyDate(t.due_date)),
          i > 0 && h('button.icon', { 'aria-label': 'Mover atrás', onclick: () => move(t, COLUMNS[i - 1][0]) }, '‹'),
          i < 2 && h('button.icon', { 'aria-label': 'Mover adelante', onclick: (e) => move(t, COLUMNS[i + 1][0], { clientX: e.clientX, clientY: e.clientY }) }, '›')))));
    })),
  ];
  draw();
  return root;
}
