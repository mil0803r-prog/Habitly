// Modo sin cuenta: imita la API guardando todo en este dispositivo.
// Sirve mientras el servidor o la base de datos no estén disponibles.
const FLAG = 'habitly.local';
const KEY = 'habitly.data';
const TABLES = ['tasks', 'projects', 'goals', 'habits', 'notes', 'transactions', 'pomodoros', 'reviews'];
const NUMBERS = ['amount', 'target_amount', 'saved_amount', 'duration_min', 'reminder_min', 'project_id', 'goal_id', 'habit_id', 'task_id', 'progress', 'score', 'minutes'];
const NULLABLE = ['term', 'target_amount', 'reminder_min', 'project_id', 'goal_id', 'habit_id', 'task_id', 'due_date', 'start_at', 'target_date', 'reminder_time'];
const DEFAULTS = {
  tasks: { notes: '', category: 'personal', priority: 'media', status: 'todo', due_date: null, start_at: null, duration_min: 60, reminder_min: null, repeat: 'none', subtasks: [], project_id: null, goal_id: null, habit_id: null, completed_at: null },
  projects: { description: '', category: 'trabajo', due_date: null, goal_id: null },
  goals: { why: '', kind: 'meta', category: 'personal', target_date: null, progress: 0, status: 'active', target_amount: null, saved_amount: 0, term: null },
  habits: { category: 'salud', days: [0, 1, 2, 3, 4, 5, 6], reminder_time: null, goal_id: null },
  notes: { title: '', body: '', color: 'amarillo', pinned: false },
  transactions: { category: 'negocio' },
  pomodoros: { task_id: null },
  reviews: { wins: '', blockers: '', lessons: '', next_focus: '', score: 3 },
};

export const isLocal = () => localStorage.getItem(FLAG) === '1';
export const enterLocal = () => localStorage.setItem(FLAG, '1');
export const leaveLocal = () => localStorage.removeItem(FLAG); // los datos se conservan

function read() {
  let db = {};
  try { db = JSON.parse(localStorage.getItem(KEY)) || {}; } catch { /* vacío */ }
  for (const t of [...TABLES, 'habit_logs']) db[t] ||= [];
  db.user ||= { name: '', email: '', currency: 'COP', timezone: 'UTC' };
  db.seq ||= 0;
  return db;
}

function clean(data) {
  const out = { ...data };
  for (const [k, v] of Object.entries(out)) {
    if (v === '' && NULLABLE.includes(k)) out[k] = null;
    else if (v !== null && NUMBERS.includes(k)) out[k] = Number(v);
  }
  return out;
}

function insert(db, table, data) {
  const same = table === 'reviews' && db.reviews.find((r) => r.week_start === data.week_start);
  if (same) return Object.assign(same, data);
  const item = { ...structuredClone(DEFAULTS[table]), ...data, id: ++db.seq, created_at: new Date().toISOString() };
  db[table].push(item);
  return item;
}

function nextTask(task) {
  const step = (value) => {
    const d = new Date(value);
    if (task.repeat === 'daily') d.setDate(d.getDate() + 1);
    else if (task.repeat === 'weekly') d.setDate(d.getDate() + 7);
    else d.setMonth(d.getMonth() + 1);
    return d.toISOString();
  };
  const { id, created_at, completed_at, ...rest } = task;
  return {
    ...rest, status: 'todo',
    subtasks: task.subtasks.map((s) => ({ ...s, done: false })),
    start_at: task.start_at && step(task.start_at),
    due_date: task.due_date && step(`${task.due_date}T12:00:00`).slice(0, 10),
  };
}

function remove(db, table, id) {
  db[table] = db[table].filter((x) => x.id !== id);
  const ref = { projects: 'project_id', goals: 'goal_id', habits: 'habit_id', tasks: 'task_id' }[table];
  if (ref) for (const t of TABLES) db[t].forEach((x) => { if (x[ref] === id) x[ref] = null; });
  if (table === 'habits') db.habit_logs = db.habit_logs.filter((l) => l.habit_id !== id);
}

export async function localApi(method, path, body = {}) {
  const db = read();
  const [root, rawId, extra] = path.split('/').filter(Boolean);
  const id = Number(rawId);
  let result = {};
  if (root === 'bootstrap') result = structuredClone(db);
  else if (root === 'me') result = { user: Object.assign(db.user, body) };
  else if (root === 'habits' && extra === 'toggle') {
    const found = db.habit_logs.findIndex((l) => l.habit_id === id && l.date === body.date);
    if (found >= 0) db.habit_logs.splice(found, 1);
    else db.habit_logs.push({ habit_id: id, date: body.date });
    result = { done: found < 0 };
  } else if (TABLES.includes(root)) {
    if (method === 'POST') result = { item: insert(db, root, clean(body)) };
    else if (method === 'DELETE') remove(db, root, id);
    else if (method === 'PATCH') {
      const item = db[root].find((x) => x.id === id);
      if (!item) throw new Error('No encontrado');
      const data = clean(body);
      const completing = root === 'tasks' && data.status === 'done' && item.status !== 'done';
      if (root === 'tasks' && data.status && data.status !== item.status) data.completed_at = completing ? new Date().toISOString() : null;
      Object.assign(item, data);
      let created = null;
      if (completing && item.repeat !== 'none') { created = insert(db, 'tasks', nextTask(item)); item.repeat = 'none'; }
      result = { item: structuredClone(item), created };
    }
  }
  try { localStorage.setItem(KEY, JSON.stringify(db)); }
  catch { throw new Error('No hay espacio para guardar en este dispositivo'); }
  return result;
}
