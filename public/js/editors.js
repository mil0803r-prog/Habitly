import { h } from './dom.js';
import { state, createItem, updateItem, removeItem } from './store.js';
import { formDialog, options, CATEGORIES, confetti } from './ui.js';
import { ymd, hhmm } from './dates.js';

const refOptions = (list, label, none) => [['', none], ...list.map((x) => [x.id, x[label]])];
const category = (value) => ({ name: 'category', label: 'Área', type: 'select', options: options(CATEGORIES), value, half: true });

function subtaskEditor(initial) {
  const items = initial.map((s) => ({ ...s }));
  const list = h('div.subtasks');
  const input = h('input', { type: 'text', placeholder: 'Añadir paso y pulsar Enter', maxLength: 200 });
  const add = () => { if (input.value.trim()) { items.push({ title: input.value.trim(), done: false }); input.value = ''; draw(); } };
  input.addEventListener('keydown', (e) => { if (e.key === 'Enter') { e.preventDefault(); add(); } });
  const draw = () => list.replaceChildren(...items.map((s, i) => h('div.subtask', {},
    h('input', { type: 'checkbox', checked: s.done, onchange: (e) => { s.done = e.target.checked; } }),
    h('span', {}, s.title),
    h('button.icon', { type: 'button', 'aria-label': 'Quitar', onclick: () => { items.splice(i, 1); draw(); } }, '✕'))));
  draw();
  const box = h('div', {}, list, input);
  box.value = () => { add(); return items; };
  return box;
}

export async function setTaskDone(task, done, event) {
  if (done && event) confetti(event.clientX, event.clientY);
  await updateItem('tasks', task.id, { status: done ? 'done' : 'todo' });
}

export function editTask(task = {}, defaults = {}) {
  const t = { category: 'personal', priority: 'media', status: 'todo', duration_min: 60, reminder_min: 10, repeat: 'none', subtasks: [], ...defaults, ...task };
  const start = t.start_at ? new Date(t.start_at) : null;
  formDialog({
    title: task.id ? 'Editar tarea' : 'Nueva tarea',
    fields: [
      { name: 'title', label: 'Título', value: t.title, required: true, maxLength: 200 },
      { name: 'date', label: 'Fecha', type: 'date', value: start ? ymd(start) : t.due_date, half: true },
      { name: 'time', label: 'Hora (opcional)', type: 'time', value: start ? hhmm(start) : '', half: true },
      { name: 'duration_min', label: 'Duración (minutos)', type: 'number', min: 15, max: 1440, step: 5, value: t.duration_min, half: true },
      { name: 'reminder_min', label: 'Recordatorio', type: 'select', half: true, value: t.reminder_min ?? '',
        options: [['', 'Sin recordatorio'], [0, 'A la hora'], [5, '5 min antes'], [10, '10 min antes'], [30, '30 min antes'], [60, '1 hora antes'], [1440, '1 día antes']] },
      { name: 'priority', label: 'Prioridad', type: 'select', options: options(['alta', 'media', 'baja']), value: t.priority, half: true },
      category(t.category),
      { name: 'status', label: 'Estado', type: 'select', options: [['todo', 'Por hacer'], ['doing', 'En curso'], ['done', 'Hecha']], value: t.status, half: true },
      { name: 'repeat', label: 'Repetir', type: 'select', options: [['none', 'No se repite'], ['daily', 'Cada día'], ['weekly', 'Cada semana'], ['monthly', 'Cada mes']], value: t.repeat, half: true },
      { name: 'project_id', label: 'Proyecto', type: 'select', options: refOptions(state.projects, 'name', 'Ninguno'), value: t.project_id ?? '', half: true },
      { name: 'goal_id', label: 'Meta', type: 'select', options: refOptions(state.goals, 'title', 'Ninguna'), value: t.goal_id ?? '', half: true },
      { name: 'subtasks', label: 'Pasos', node: subtaskEditor(t.subtasks) },
      { name: 'notes', label: 'Detalles', type: 'textarea', value: t.notes },
    ],
    onSave: async ({ date, time, ...data }) => {
      if (time && !date) throw new Error('Elige también la fecha');
      data.start_at = time ? new Date(`${date}T${time}`).toISOString() : null;
      data.due_date = date || null;
      if (task.id) await updateItem('tasks', task.id, data);
      else await createItem('tasks', data);
    },
    onDelete: task.id && (() => removeItem('tasks', task.id)),
  });
}

const simpleEditor = (res, name, fields, item, extra = {}) => formDialog({
  title: item.id ? `Editar ${name}` : `Crear ${name}`,
  fields,
  onSave: (data) => (item.id ? updateItem(res, item.id, data) : createItem(res, { ...extra, ...data })),
  onDelete: item.id && (() => removeItem(res, item.id)),
});

export const editProject = (p = {}) => simpleEditor('projects', 'proyecto', [
  { name: 'name', label: 'Nombre', value: p.name, required: true, maxLength: 120 },
  { name: 'description', label: 'Descripción', type: 'textarea', value: p.description },
  category(p.category || 'trabajo'),
  { name: 'due_date', label: 'Fecha límite', type: 'date', value: p.due_date, half: true },
  { name: 'goal_id', label: 'Aporta a la meta', type: 'select', options: refOptions(state.goals, 'title', 'Ninguna'), value: p.goal_id ?? '' },
], p);

export const editGoal = (g = {}) => simpleEditor('goals', 'meta o propósito', [
  { name: 'title', label: '¿Qué quieres lograr?', value: g.title, required: true, maxLength: 160 },
  { name: 'kind', label: 'Tipo', type: 'select', options: [['meta', 'Meta (con fecha)'], ['proposito', 'Propósito (de vida o del año)']], value: g.kind || 'meta', half: true },
  category(g.category || 'personal'),
  { name: 'why', label: '¿Por qué es importante?', type: 'textarea', value: g.why },
  { name: 'target_date', label: 'Fecha objetivo', type: 'date', value: g.target_date, half: true },
  { name: 'progress', label: 'Avance manual % (si no tiene tareas)', type: 'number', min: 0, max: 100, value: g.progress ?? 0, half: true },
  { name: 'status', label: 'Estado', type: 'select', options: [['active', 'En marcha'], ['done', 'Lograda']], value: g.status || 'active' },
], g);

const DAY_NAMES = ['D', 'L', 'M', 'X', 'J', 'V', 'S'];
function dayPicker(initial) {
  const chosen = new Set(initial);
  const box = h('div.days', {}, [1, 2, 3, 4, 5, 6, 0].map((d) => h('button', {
    type: 'button', class: chosen.has(d) ? 'on' : '',
    onclick: (e) => { chosen.has(d) ? chosen.delete(d) : chosen.add(d); e.target.classList.toggle('on'); },
  }, DAY_NAMES[d])));
  box.value = () => [...chosen];
  return box;
}

export const editHabit = (habit = {}) => simpleEditor('habits', 'hábito', [
  { name: 'name', label: 'Hábito', value: habit.name, required: true, maxLength: 120, placeholder: 'Leer 20 minutos' },
  { name: 'days', label: 'Días', node: dayPicker(habit.days || [0, 1, 2, 3, 4, 5, 6]) },
  category(habit.category || 'salud'),
  { name: 'reminder_time', label: 'Recordarme a las', type: 'time', value: habit.reminder_time, half: true },
], habit);

export const editTransaction = (tx = {}, type = 'ingreso') => simpleEditor('transactions', 'movimiento', [
  { name: 'type', label: 'Tipo', type: 'select', options: options(['ingreso', 'gasto']), value: tx.type || type, half: true },
  { name: 'amount', label: 'Monto', type: 'number', min: 0.01, step: 'any', value: tx.amount, required: true, half: true },
  { name: 'concept', label: 'Concepto', value: tx.concept, required: true, maxLength: 160 },
  category(tx.category || 'negocio'),
  { name: 'date', label: 'Fecha', type: 'date', value: tx.date || ymd(new Date()), required: true, half: true },
], tx);
