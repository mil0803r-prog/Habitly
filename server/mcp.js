// Servidor MCP (Streamable HTTP, sin sesiones) para usar Habitly desde Claude y otros asistentes
import * as data from './resources.js';
import { HttpError, send, readJson } from './http.js';

const PROTOCOLS = ['2025-06-18', '2025-03-26', '2024-11-05'];

// ---------- fechas en la zona horaria de la persona ----------
const parts = (date, timeZone) => Object.fromEntries(new Intl.DateTimeFormat('en-CA', {
  timeZone, year: 'numeric', month: '2-digit', day: '2-digit', hour: '2-digit', minute: '2-digit', hourCycle: 'h23',
}).formatToParts(date).map((p) => [p.type, p.value]));
const localDay = (date, tz) => { const p = parts(date, tz); return `${p.year}-${p.month}-${p.day}`; };
const localTime = (date, tz) => { const p = parts(date, tz); return `${p.hour}:${p.minute}`; };
export function toUtc(day, time, tz) {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(day) || !/^([01]\d|2[0-3]):[0-5]\d$/.test(time)) throw new HttpError(400, 'Usa fecha AAAA-MM-DD y hora HH:MM');
  const wanted = Date.parse(`${day}T${time}:00Z`);
  let guess = wanted;
  for (let i = 0; i < 2; i++) guess += wanted - Date.parse(`${localDay(new Date(guess), tz)}T${localTime(new Date(guess), tz)}:00Z`);
  return new Date(guess).toISOString();
}

const taskOut = (t, tz) => ({
  id: t.id, titulo: t.title, estado: { todo: 'pendiente', doing: 'en curso', done: 'hecha' }[t.status], area: t.category, prioridad: t.priority,
  fecha: t.start_at ? localDay(new Date(t.start_at), tz) : t.due_date, hora: t.start_at ? localTime(new Date(t.start_at), tz) : null,
  duracion_min: t.duration_min, notas: t.notes || undefined,
});
const STATUS = { pendiente: 'todo', 'en curso': 'doing', hecha: 'done' };

/** Traduce los nombres en español a las columnas; la validación la hace resources.js */
function taskBody(a, tz, before) {
  const body = {};
  if (a.titulo !== undefined) body.title = a.titulo;
  if (a.notas !== undefined) body.notes = a.notas;
  if (a.area !== undefined) body.category = a.area;
  if (a.prioridad !== undefined) body.priority = a.prioridad;
  if (a.estado !== undefined) body.status = STATUS[a.estado] || a.estado;
  if (a.duracion_min !== undefined) body.duration_min = a.duracion_min;
  if (a.proyecto_id !== undefined) body.project_id = a.proyecto_id;
  if (a.fecha !== undefined || a.hora !== undefined) {
    const day = a.fecha ?? (before?.start_at ? localDay(new Date(before.start_at), tz) : before?.due_date) ?? (a.hora ? localDay(new Date(), tz) : null);
    const time = a.hora ?? (before?.start_at ? localTime(new Date(before.start_at), tz) : '');
    body.due_date = day || null;
    body.start_at = day && time ? toUtc(day, time, tz) : null;
  }
  return body;
}

// ---------- herramientas ----------
const str = (description, extra = {}) => ({ type: 'string', description, ...extra });
const num = (description) => ({ type: 'integer', description });
const AREA = str('Área', { enum: data.CATEGORIES });
const DAY = str('Fecha AAAA-MM-DD');
const taskFields = {
  titulo: str('Qué hay que hacer'), fecha: DAY, hora: str('Hora HH:MM (24 h), en la zona horaria de la persona'), duracion_min: num('Duración en minutos, mínimo 15'),
  area: AREA, prioridad: str('Prioridad', { enum: ['alta', 'media', 'baja'] }), estado: str('Estado', { enum: Object.keys(STATUS) }),
  notas: str('Detalles'), proyecto_id: num('Id de un proyecto'),
};
const tool = (name, description, properties = {}, required = [], readOnly = false, destructive = false) => ({
  name, description, inputSchema: { type: 'object', properties, required, additionalProperties: false },
  annotations: { readOnlyHint: readOnly, destructiveHint: destructive },
});

export const TOOLS = [
  tool('resumen_de_hoy', 'Fecha actual de la persona, tareas de hoy, atrasadas y hábitos del día', {}, [], true),
  tool('listar_tareas', 'Lista las tareas. Por defecto solo las que no están hechas', { fecha: DAY, incluir_hechas: { type: 'boolean' } }, [], true),
  tool('crear_tarea', 'Crea una tarea. Sin fecha queda en la lista; con hora aparece en el calendario', taskFields, ['titulo']),
  tool('actualizar_tarea', 'Cambia una tarea: marcarla hecha, moverla de día u hora, etc.', { id: num('Id de la tarea'), ...taskFields }, ['id']),
  tool('borrar_tarea', 'Elimina una tarea para siempre', { id: num('Id de la tarea') }, ['id'], false, true),
  tool('listar_proyectos_y_metas', 'Lista proyectos y metas', {}, [], true),
  tool('marcar_habito', 'Marca o desmarca un hábito como cumplido en un día', { id: num('Id del hábito'), fecha: DAY }, ['id']),
  tool('crear_nota', 'Guarda una nota', { titulo: str('Título'), texto: str('Contenido') }, ['texto']),
  tool('registrar_movimiento', 'Anota un ingreso o un gasto', { tipo: str('Tipo', { enum: ['ingreso', 'gasto'] }), monto: { type: 'number', description: 'Monto positivo' }, concepto: str('Concepto'), area: AREA, fecha: DAY }, ['tipo', 'monto', 'concepto']),
];

export async function callTool(db, user, name, a = {}) {
  const tz = user.timezone;
  const today = localDay(new Date(), tz);
  const tasks = async () => (await data.list(db, user.id, 'tasks')).map((t) => taskOut(t, tz));
  switch (name) {
    case 'resumen_de_hoy': {
      const all = await tasks();
      const weekday = new Date(`${today}T12:00:00Z`).getUTCDay();
      const logs = await db.query('SELECT habit_id FROM habit_logs WHERE user_id = $1 AND date = $2', [user.id, today]);
      return {
        hoy: today, zona_horaria: tz,
        tareas_de_hoy: all.filter((t) => t.fecha === today),
        atrasadas: all.filter((t) => t.fecha && t.fecha < today && t.estado !== 'hecha'),
        habitos: (await data.list(db, user.id, 'habits')).filter((h) => h.days.includes(weekday))
          .map((h) => ({ id: h.id, nombre: h.name, cumplido: logs.some((l) => l.habit_id === h.id) })),
      };
    }
    case 'listar_tareas':
      return (await tasks()).filter((t) => (a.incluir_hechas || t.estado !== 'hecha') && (!a.fecha || t.fecha === a.fecha));
    case 'crear_tarea':
      return taskOut(await data.create(db, user.id, 'tasks', { reminder_min: 10, ...taskBody(a, tz) }), tz);
    case 'actualizar_tarea': {
      const before = (await data.list(db, user.id, 'tasks')).find((t) => t.id === a.id);
      if (!before) throw new HttpError(404, 'No existe esa tarea');
      return taskOut((await data.update(db, user.id, 'tasks', before.id, taskBody(a, tz, before))).item, tz);
    }
    case 'borrar_tarea':
      if (!Number.isInteger(a.id) || a.id < 1) throw new HttpError(400, 'Id no válido');
      await data.remove(db, user.id, 'tasks', a.id);
      return { borrada: a.id };
    case 'listar_proyectos_y_metas':
      return {
        proyectos: (await data.list(db, user.id, 'projects')).map((p) => ({ id: p.id, nombre: p.name, area: p.category, fecha_limite: p.due_date })),
        metas: (await data.list(db, user.id, 'goals')).map((g) => ({ id: g.id, titulo: g.title, tipo: g.kind, estado: g.status })),
      };
    case 'marcar_habito': {
      const habit = (await data.list(db, user.id, 'habits')).find((h) => h.id === a.id);
      if (!habit) throw new HttpError(404, 'No existe ese hábito');
      const day = a.fecha || today;
      if (!/^\d{4}-\d{2}-\d{2}$/.test(day)) throw new HttpError(400, 'Fecha no válida');
      const removed = await db.query('DELETE FROM habit_logs WHERE habit_id = $1 AND date = $2 RETURNING habit_id', [habit.id, day]);
      if (!removed.length) await db.query('INSERT INTO habit_logs (habit_id, user_id, date) VALUES ($1,$2,$3) ON CONFLICT DO NOTHING', [habit.id, user.id, day]);
      return { habito: habit.name, fecha: day, cumplido: !removed.length };
    }
    case 'crear_nota': {
      const note = await data.create(db, user.id, 'notes', { title: a.titulo ?? '', body: a.texto ?? '' });
      return { id: note.id, titulo: note.title };
    }
    case 'registrar_movimiento': {
      const row = await data.create(db, user.id, 'transactions', { type: a.tipo, amount: a.monto, concept: a.concepto, category: a.area || 'negocio', date: a.fecha || today });
      return { id: row.id, tipo: row.type, monto: row.amount, concepto: row.concept, fecha: row.date };
    }
    default: throw new HttpError(404, 'Herramienta desconocida');
  }
}

// ---------- protocolo ----------
export async function mcp(db, user, req, res) {
  if (req.method !== 'POST') return send(res, 405, { error: 'Usa POST' }, { Allow: 'POST' });
  const msg = await readJson(req);
  const reply = (body) => send(res, 200, { jsonrpc: '2.0', id: msg.id ?? null, ...body });
  if (msg?.jsonrpc !== '2.0' || typeof msg.method !== 'string') return reply({ error: { code: -32600, message: 'Petición no válida' } });
  if (msg.id === undefined) { res.writeHead(202); return res.end(); } // notificaciones

  if (msg.method === 'initialize') {
    const asked = msg.params?.protocolVersion;
    return reply({ result: {
      protocolVersion: PROTOCOLS.includes(asked) ? asked : PROTOCOLS[0],
      capabilities: { tools: {} }, serverInfo: { name: 'habitly', version: '1.0.0' },
      instructions: 'Tareas, calendario, hábitos, notas y finanzas de la persona. Empieza por resumen_de_hoy para saber la fecha actual.',
    } });
  }
  if (msg.method === 'ping') return reply({ result: {} });
  if (msg.method === 'tools/list') return reply({ result: { tools: TOOLS } });
  if (msg.method === 'tools/call') {
    const name = msg.params?.name;
    if (!TOOLS.some((t) => t.name === name)) return reply({ error: { code: -32602, message: 'Herramienta desconocida' } });
    try {
      const out = await callTool(db, user, name, msg.params.arguments || {});
      return reply({ result: { content: [{ type: 'text', text: JSON.stringify(out) }] } });
    } catch (e) {
      if (!(e instanceof HttpError)) console.error(e);
      return reply({ result: { isError: true, content: [{ type: 'text', text: e instanceof HttpError ? e.message : 'Error del servidor' }] } });
    }
  }
  return reply({ error: { code: -32601, message: 'Método no disponible' } });
}
