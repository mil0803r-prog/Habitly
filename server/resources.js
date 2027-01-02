import { HttpError } from './http.js';

export const CATEGORIES = ['trabajo', 'negocio', 'salud', 'personal', 'estudio'];

// ---------- validadores ----------
const text = (max, { required = false } = {}) => (v) => {
  const s = String(v ?? '').trim();
  if (required && !s) throw new HttpError(400, 'Falta un campo obligatorio');
  return s.slice(0, max);
};
const oneOf = (list) => (v) => { if (!list.includes(v)) throw new HttpError(400, `Valor no permitido: ${String(v).slice(0, 30)}`); return v; };
const int = (min, max) => (v) => {
  const n = Number(v);
  if (!Number.isInteger(n) || n < min || n > max) throw new HttpError(400, 'Número fuera de rango');
  return n;
};
const nullable = (fn) => (v) => (v === null || v === '' || v === undefined ? null : fn(v));
const date = (v) => {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(v) || Number.isNaN(Date.parse(v))) throw new HttpError(400, 'Fecha no válida');
  return v;
};
const datetime = (v) => { const d = new Date(v); if (Number.isNaN(d.getTime())) throw new HttpError(400, 'Fecha y hora no válidas'); return d.toISOString(); };
const time = (v) => { if (!/^([01]\d|2[0-3]):[0-5]\d$/.test(v)) throw new HttpError(400, 'Hora no válida'); return v; };
const amount = (v) => { const n = Number(v); if (!Number.isFinite(n) || n <= 0 || n > 1e13) throw new HttpError(400, 'Monto no válido'); return n; };
const balance = (v) => { const n = Number(v || 0); if (!Number.isFinite(n) || n < 0 || n > 1e13) throw new HttpError(400, 'Monto no válido'); return n; };
const weekdays = (v) => {
  if (!Array.isArray(v) || !v.length) throw new HttpError(400, 'Elige al menos un día');
  return JSON.stringify([...new Set(v.map(int(0, 6)))].sort());
};
const subtasks = (v) => {
  if (!Array.isArray(v)) throw new HttpError(400, 'Subtareas no válidas');
  return JSON.stringify(v.slice(0, 50).map((s) => ({ title: text(200)(s?.title), done: Boolean(s?.done) })).filter((s) => s.title));
};
const ref = (table) => Object.assign(nullable(int(1, 2 ** 31 - 1)), { table });

// ---------- recursos ----------
export const RESOURCES = {
  tasks: {
    title: text(200, { required: true }), notes: text(5000), category: oneOf(CATEGORIES),
    priority: oneOf(['alta', 'media', 'baja']), status: oneOf(['todo', 'doing', 'done']),
    due_date: nullable(date), start_at: nullable(datetime), duration_min: int(15, 1440),
    reminder_min: nullable(int(0, 10080)), repeat: oneOf(['none', 'daily', 'weekly', 'monthly']),
    subtasks, project_id: ref('projects'), goal_id: ref('goals'), habit_id: ref('habits'),
  },
  projects: { name: text(120, { required: true }), description: text(2000), category: oneOf(CATEGORIES), due_date: nullable(date), goal_id: ref('goals') },
  goals: {
    title: text(160, { required: true }), why: text(2000), kind: oneOf(['meta', 'financiera', 'proposito']), target_amount: nullable(amount), saved_amount: balance, term: nullable(oneOf(['corto', 'mediano', 'largo'])),
    category: oneOf(CATEGORIES), target_date: nullable(date), progress: int(0, 100), status: oneOf(['active', 'done']),
  },
  habits: { name: text(120, { required: true }), category: oneOf(CATEGORIES), days: weekdays, reminder_time: nullable(time), goal_id: ref('goals') },
  notes: { title: text(160), body: text(20000), color: oneOf(['amarillo', 'verde', 'azul', 'rosa', 'morado']), pinned: Boolean },
  transactions: { type: oneOf(['ingreso', 'gasto']), amount, concept: text(160, { required: true }), category: oneOf(CATEGORIES), date },
  pomodoros: { task_id: ref('tasks'), minutes: int(1, 180), date },
  reviews: { week_start: date, wins: text(5000), blockers: text(5000), lessons: text(5000), next_focus: text(5000), score: int(1, 5) },
};
const REQUIRED = {
  tasks: ['title'], projects: ['name'], goals: ['title'], habits: ['name'], notes: [],
  transactions: ['type', 'amount', 'concept', 'date'], pomodoros: ['minutes', 'date'], reviews: ['week_start'],
};

/** Valida el cuerpo. Solo pasan las columnas declaradas y las referencias deben ser del mismo usuario. */
async function clean(db, userId, name, body) {
  const out = {};
  for (const [field, validate] of Object.entries(RESOURCES[name])) {
    if (!Object.hasOwn(body, field)) continue;
    const value = validate(body[field]);
    if (validate.table && value !== null) {
      const [row] = await db.query(`SELECT 1 AS ok FROM ${validate.table} WHERE id = $1 AND user_id = $2`, [value, userId]);
      if (!row) throw new HttpError(400, 'Referencia no válida');
    }
    out[field] = value;
  }
  return out;
}

export async function list(db, userId, name) {
  return db.query(`SELECT * FROM ${name} WHERE user_id = $1 ORDER BY id`, [userId]);
}

export async function create(db, userId, name, body) {
  const data = await clean(db, userId, name, body);
  if (REQUIRED[name].some((f) => data[f] === undefined || data[f] === null)) throw new HttpError(400, 'Faltan campos obligatorios');
  const cols = ['user_id', ...Object.keys(data)];
  const values = [userId, ...Object.values(data)];
  const marks = cols.map((_, i) => `$${i + 1}`);
  // Una sola revisión por semana: guardar de nuevo la actualiza
  const upsert = name === 'reviews'
    ? ` ON CONFLICT (user_id, week_start) DO UPDATE SET ${cols.slice(1).map((c) => `${c} = EXCLUDED.${c}`).join(', ')}`
    : '';
  const [row] = await db.query(`INSERT INTO ${name} (${cols.join(',')}) VALUES (${marks.join(',')})${upsert} RETURNING *`, values);
  return row;
}

function nextOccurrence(task) {
  const step = (d) => {
    const n = new Date(d);
    if (task.repeat === 'daily') n.setUTCDate(n.getUTCDate() + 1);
    else if (task.repeat === 'weekly') n.setUTCDate(n.getUTCDate() + 7);
    else n.setUTCMonth(n.getUTCMonth() + 1);
    return n.toISOString();
  };
  return {
    title: task.title, notes: task.notes, category: task.category, priority: task.priority,
    project_id: task.project_id, goal_id: task.goal_id, habit_id: task.habit_id, duration_min: task.duration_min,
    reminder_min: task.reminder_min, repeat: task.repeat,
    subtasks: task.subtasks.map((s) => ({ ...s, done: false })),
    start_at: task.start_at ? step(task.start_at) : null,
    due_date: task.due_date ? step(`${task.due_date}T12:00:00Z`).slice(0, 10) : null,
  };
}

export async function update(db, userId, name, id, body) {
  const data = await clean(db, userId, name, body);
  const [before] = await db.query(`SELECT * FROM ${name} WHERE id = $1 AND user_id = $2`, [id, userId]);
  if (!before) throw new HttpError(404, 'No encontrado');
  if (name === 'tasks') {
    if (data.status && data.status !== before.status) data.completed_at = data.status === 'done' ? new Date().toISOString() : null;
    const moved = ['start_at', 'reminder_min'].some((f) => f in data && String(data[f] && new Date(data[f]).getTime()) !== String(before[f] && new Date(before[f]).getTime()));
    if (moved) data.notified_at = null;
  }
  if (name === 'habits' && 'reminder_time' in data) data.notified_on = null;
  const cols = Object.keys(data);
  if (!cols.length) return { item: before };
  const [item] = await db.query(
    `UPDATE ${name} SET ${cols.map((c, i) => `${c} = $${i + 3}`).join(', ')} WHERE id = $1 AND user_id = $2 RETURNING *`,
    [id, userId, ...Object.values(data)]);
  let created = null;
  if (name === 'tasks' && data.status === 'done' && before.status !== 'done' && before.repeat !== 'none') {
    created = await create(db, userId, 'tasks', nextOccurrence(item));
    // La repetición pasa a la nueva tarea para no duplicar si se desmarca y marca otra vez
    await db.query("UPDATE tasks SET repeat = 'none' WHERE id = $1 AND user_id = $2", [id, userId]);
    item.repeat = 'none';
  }
  return { item, created };
}

export async function remove(db, userId, name, id) {
  const rows = await db.query(`DELETE FROM ${name} WHERE id = $1 AND user_id = $2 RETURNING id`, [id, userId]);
  if (!rows.length) throw new HttpError(404, 'No encontrado');
}
