import { h } from './dom.js';
import { state, createItem, updateItem, removeItem } from './store.js';
import { formDialog, options, CATEGORIES, confetti, cap, catDot } from './ui.js';
import { ymd, hhmm, today, addDays } from './dates.js';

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

/** Botones de una sola elección, con un campo opcional para otro valor */
function chips(choices, initial, extra) {
  let value = initial;
  const buttons = choices.map(([v, label, mark]) => h('button', { type: 'button', onclick: () => set(v) }, mark, label));
  const set = (v) => {
    value = v;
    buttons.forEach((b, i) => { b.classList.toggle('on', choices[i][0] === v); b.setAttribute('aria-pressed', choices[i][0] === v); });
    if (extra) extra.value = v;
  };
  extra?.addEventListener('input', () => set(extra.value));
  const box = h('div.chips', {}, buttons, extra);
  set(initial);
  box.value = () => value;
  return box;
}

export function editTask(task = {}, defaults = {}) {
  const t = { category: 'personal', priority: 'media', status: 'todo', duration_min: 60, reminder_min: 10, repeat: 'none', subtasks: [], ...defaults, ...task };
  const start = t.start_at ? new Date(t.start_at) : null;
  const date = start ? ymd(start) : t.due_date || (task.id ? '' : today());
  formDialog({
    title: task.id ? 'Editar tarea' : 'Nueva tarea',
    saveLabel: task.id ? 'Guardar' : 'Crear tarea',
    moreHint: 'recordatorio, repetir, proyecto, pasos…',
    moreOpen: Boolean(t.notes || t.subtasks.length),
    fields: [
      { name: 'title', label: '¿Qué tienes que hacer?', placeholder: '¿Qué tienes que hacer?', value: t.title, required: true, maxLength: 200, big: true, autofocus: !task.id },
      { name: 'date', label: 'Cuándo', node: chips([[today(), 'Hoy'], [ymd(addDays(new Date(), 1)), 'Mañana'], ['', 'Sin fecha']], date,
        h('input', { type: 'date', name: 'date', 'aria-label': 'Otra fecha' })) },
      { name: 'time', label: 'Hora (opcional)', type: 'time', value: start ? hhmm(start) : '', half: true },
      { name: 'duration_min', label: 'Duración', type: 'select', half: true, value: t.duration_min,
        options: [...new Set([15, 30, 45, 60, 90, 120, 180, 240, t.duration_min])].sort((a, b) => a - b).map((m) => [m, m < 60 ? `${m} min` : `${Math.floor(m / 60)} h${m % 60 ? ` ${m % 60} min` : ''}`]) },
      { name: 'category', label: 'Área', value: t.category, node: chips(CATEGORIES.map((c) => [c, cap(c), catDot(c)]), t.category) },
      { name: 'reminder_min', label: 'Recordatorio', type: 'select', half: true, advanced: true, value: t.reminder_min ?? '',
        options: [['', 'Sin recordatorio'], [0, 'A la hora'], [5, '5 min antes'], [10, '10 min antes'], [30, '30 min antes'], [60, '1 hora antes'], [1440, '1 día antes']] },
      { name: 'repeat', label: 'Repetir', type: 'select', advanced: true, options: [['none', 'No se repite'], ['daily', 'Cada día'], ['weekly', 'Cada semana'], ['monthly', 'Cada mes']], value: t.repeat, half: true },
      { name: 'priority', label: 'Prioridad', type: 'select', advanced: true, options: options(['alta', 'media', 'baja']), value: t.priority, half: true },
      { name: 'status', label: 'Estado', type: 'select', advanced: true, options: [['todo', 'Por hacer'], ['doing', 'En curso'], ['done', 'Hecha']], value: t.status, half: true },
      { name: 'project_id', label: 'Proyecto', type: 'select', advanced: true, options: refOptions(state.projects, 'name', 'Ninguno'), value: t.project_id ?? '', half: true },
      { name: 'goal_id', label: 'Meta', type: 'select', advanced: true, options: refOptions(state.goals, 'title', 'Ninguna'), value: t.goal_id ?? '', half: true },
      { name: 'habit_id', label: 'Hábito', type: 'select', advanced: true, options: refOptions(state.habits, 'name', 'Ninguno'), value: t.habit_id ?? '', half: true },
      { name: 'subtasks', label: 'Pasos', advanced: true, node: subtaskEditor(t.subtasks) },
      { name: 'notes', label: 'Detalles', type: 'textarea', advanced: true, value: t.notes },
    ],
    onSave: async ({ date: day, time, ...data }) => {
      const when = day || (time ? today() : ''); // una hora sin fecha es para hoy
      data.start_at = time ? new Date(`${when}T${time}`).toISOString() : null;
      data.due_date = when || null;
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

// La meta financiera se mide en dinero; la personal y el propósito, en tareas y hábitos
export function editGoal(g = {}) {
  const money = g.kind === 'financiera';
  return simpleEditor('goals', money ? 'meta financiera' : g.kind === 'proposito' ? 'propósito' : 'meta personal', [
    { name: 'title', label: '¿Qué quieres lograr?', value: g.title, required: true, maxLength: 160, placeholder: money ? 'Ahorrar para mi local' : 'Correr 5 kilómetros' },
    money && { name: 'target_amount', label: '¿Cuánto quieres juntar?', type: 'number', min: 1, step: 'any', value: g.target_amount ?? '', required: true, half: true },
    money && { name: 'saved_amount', label: '¿Cuánto llevas?', type: 'number', min: 0, step: 'any', value: g.saved_amount ?? 0, half: true },
    !money && { name: 'kind', label: 'Tipo', type: 'select', options: [['meta', 'Meta personal'], ['proposito', 'Propósito (de vida o del año)']], value: g.kind || 'meta', half: true },
    { name: 'term', label: 'Plazo', type: 'select', options: [['', 'Sin plazo'], ['corto', 'Corto plazo (menos de 1 año)'], ['mediano', 'Mediano plazo (1 a 3 años)'], ['largo', 'Largo plazo (más de 3 años)']], value: g.term || '', half: true },
    category(g.category || (money ? 'negocio' : 'personal')),
    { name: 'why', label: '¿Por qué es importante?', type: 'textarea', value: g.why },
    { name: 'target_date', label: 'Fecha objetivo', type: 'date', value: g.target_date, half: true },
    !money && { name: 'progress', label: 'Avance manual % (si no tiene tareas ni hábitos)', type: 'number', min: 0, max: 100, value: g.progress ?? 0, half: true },
    { name: 'status', label: 'Estado', type: 'select', options: [['active', 'En marcha'], ['done', 'Lograda']], value: g.status || 'active' },
  ].filter(Boolean), g, money ? { kind: 'financiera' } : {});
}

/** Enlaza algo que ya existe: escribe en `field` de cada elemento el id del destino (meta, proyecto o hábito) */
export function linkExisting(res, field, targetId, label) {
  const source = { goal_id: ['goals', 'title'], project_id: ['projects', 'name'], habit_id: ['habits', 'name'] }[field];
  const text = (x) => {
    const where = state[source[0]].find((s) => s.id === x[field])?.[source[1]];
    return `${x.title ?? x.name}${where ? ` (ahora en: ${where})` : ''}`;
  };
  const free = linkable(res, field, targetId);
  formDialog({
    title: `Enlazar ${label}`,
    fields: [{ name: 'id', label: 'Elige cuál', type: 'select', options: free.map((x) => [x.id, text(x)]), value: free[0]?.id }],
    saveLabel: 'Enlazar',
    onSave: ({ id }) => updateItem(res, Number(id), { [field]: targetId }),
  });
}
/** Lo que todavía se puede enlazar; las tareas terminadas no se ofrecen */
export const linkable = (res, field, targetId) => state[res].filter((x) => x[field] !== targetId && x.status !== (res === 'tasks' ? 'done' : null));

/** Suma dinero a una meta financiera sin abrir todo el formulario */
export const addSavings = (g) => formDialog({
  title: `Sumar a “${g.title}”`,
  fields: [{ name: 'add', label: '¿Cuánto vas a sumar?', type: 'number', min: 0.01, step: 'any', required: true }],
  saveLabel: 'Sumar',
  onSave: ({ add }) => updateItem('goals', g.id, { saved_amount: (g.saved_amount || 0) + Number(add) }),
});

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
  { name: 'goal_id', label: 'Aporta a la meta', type: 'select', options: refOptions(state.goals, 'title', 'Ninguna'), value: habit.goal_id ?? '' },
  { name: 'reminder_time', label: 'Recordarme a las', type: 'time', value: habit.reminder_time, half: true },
], habit);

export const editTransaction = (tx = {}, type = 'ingreso') => simpleEditor('transactions', 'movimiento', [
  { name: 'type', label: 'Tipo', type: 'select', options: options(['ingreso', 'gasto']), value: tx.type || type, half: true },
  { name: 'amount', label: 'Monto', type: 'number', min: 0.01, step: 'any', value: tx.amount, required: true, half: true },
  { name: 'concept', label: 'Concepto', value: tx.concept, required: true, maxLength: 160 },
  category(tx.category || 'negocio'),
  { name: 'date', label: 'Fecha', type: 'date', value: tx.date || ymd(new Date()), required: true, half: true },
], tx);
