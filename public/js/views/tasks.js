import { h } from '../dom.js';
import { state, createItem } from '../store.js';
import { editTask, setTaskDone } from '../editors.js';
import { run, header, empty, options, CATEGORIES, catDot } from '../ui.js';
import { prettyDate, taskDay, today } from '../dates.js';

export function taskRow(t, when) {
  const late = t.status !== 'done' && taskDay(t) && taskDay(t) < today();
  const steps = t.subtasks.length ? `☑ ${t.subtasks.filter((s) => s.done).length}/${t.subtasks.length}` : '';
  const project = state.projects.find((p) => p.id === t.project_id);
  return h(`div.task${t.status === 'done' ? '.done' : ''}`, {},
    h('button.tick', { 'aria-label': t.status === 'done' ? 'Marcar pendiente' : 'Completar', onclick: (e) => run(() => setTaskDone(t, t.status !== 'done', { clientX: e.clientX, clientY: e.clientY })) }, '✓'),
    h('button.task-body', { onclick: () => editTask(t) },
      h('span.title', {}, t.title),
      h('span.meta', {}, catDot(t.category),
        h('span', { class: late ? 'late' : '' }, when ?? prettyDate(taskDay(t))),
        project && h('span', {}, `📁 ${project.name}`),
        steps && h('span', {}, steps),
        t.repeat !== 'none' && h('span', {}, '↻'),
        t.priority === 'alta' && h('span.badge', {}, 'Alta'))));
}

const filters = { status: 'open', category: '', search: '' };
const rank = { alta: 0, media: 1, baja: 2 };

export function tasksView() {
  const list = h('div.card');
  const draw = () => {
    const items = state.tasks
      .filter((t) => (filters.status === 'open' ? t.status !== 'done' : filters.status === 'done' ? t.status === 'done' : true))
      .filter((t) => !filters.category || t.category === filters.category)
      .filter((t) => t.title.toLowerCase().includes(filters.search.toLowerCase()))
      .sort((a, b) => String(taskDay(a) || '9').localeCompare(String(taskDay(b) || '9')) || rank[a.priority] - rank[b.priority]);
    list.replaceChildren(...(items.length ? items.map((t) => taskRow(t)) : [empty('relax', 'No hay tareas aquí', 'Escribe arriba y pulsa Enter para crear la primera.')]));
  };
  const select = (key, opts) => {
    const el = h('select', { 'aria-label': 'Filtro', onchange: (e) => { filters[key] = e.target.value; draw(); } }, opts.map(([v, l]) => h('option', { value: v }, l)));
    el.value = filters[key];
    return el;
  };
  const quick = h('input.quick', {
    placeholder: '+ Añadir una tarea rápida y pulsar Enter', maxLength: 200,
    onkeydown: (e) => {
      const title = quick.value.trim();
      if (e.key !== 'Enter' || !title) return;
      quick.value = '';
      run(() => createItem('tasks', { title, category: filters.category || 'personal' }));
    },
  });
  draw();
  return h('section', {},
    header('Tareas', h('button.btn', { onclick: () => editTask() }, '+ Nueva tarea')),
    quick,
    h('div.filters', {},
      select('status', [['open', 'Pendientes'], ['done', 'Hechas'], ['all', 'Todas']]),
      select('category', [['', 'Todas las áreas'], ...options(CATEGORIES)]),
      h('input', { type: 'search', placeholder: 'Buscar…', value: filters.search, oninput: (e) => { filters.search = e.target.value; draw(); } })),
    list);
}
