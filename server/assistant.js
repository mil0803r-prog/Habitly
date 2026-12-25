// Asistente de IA dentro de la app: modelos de OpenAI con las mismas acciones del MCP (menos borrar)
import OpenAI from 'openai';
import { HttpError } from './http.js';
import { TOOLS, callTool } from './mcp.js';
import { seal, open } from './secret.js';

// Precios en dólares por millón de tokens (developers.openai.com/api/docs/pricing, diciembre 2026)
export const MODELS = [
  { id: 'gpt-6-luna', name: 'GPT-6 Luna', note: 'el más barato', input: 0.1, cached: 0.01, output: 0.5 },
  { id: 'gpt-6.1-terra', name: 'GPT-6.1 Terra', note: 'rápido', input: 1, cached: 0.05, output: 5 },
  { id: 'gpt-6.2-sol', name: 'GPT-6.2 Sol', note: 'más listo', input: 2, cached: 0.1, output: 10 },
  { id: 'gpt-6.3-astra', name: 'GPT-6.3 Astra', note: 'el más potente y caro', input: 8, cached: 0.4, output: 40 },
];

// Cada mensaje cuesta dinero al dueño de la clave: tope diario por persona y en total, y presupuesto al mes
const setting = (name, fallback) => Number(process.env[name]) || fallback;
const limits = () => ({ daily: setting('ASSISTANT_DAILY_LIMIT', 30), total: setting('ASSISTANT_DAILY_TOTAL', 200), budget: setting('ASSISTANT_MONTHLY_USD', 5) });
const today = () => new Date().toISOString().slice(0, 10);
const MAX_STEPS = 6;

const tools = TOOLS.filter((t) => t.name !== 'borrar_tarea')
  .map((t) => ({ type: 'function', name: t.name, description: t.description, parameters: t.inputSchema, strict: false }));

const instructions = (user) => `Eres el asistente de Habitly, una app de tareas, calendario, hábitos, metas, notas y finanzas.
Hablas en español, con frases cortas y sencillas, y en texto plano sin formato Markdown.
La persona se llama ${user.name}. Ahora es ${new Date().toLocaleString('es-CO', { timeZone: user.timezone, dateStyle: 'full', timeStyle: 'short' })} (${user.timezone}); su moneda es ${user.currency}.
Usa las herramientas para consultar y anotar sus cosas, y confirma en una frase lo que hiciste.
No puedes borrar nada: si te lo piden, explica que se borra desde la app.`;

/** Solo se acepta texto del navegador: las acciones se vuelven a ejecutar siempre en el servidor */
function history(input) {
  const list = Array.isArray(input) ? input.slice(-12) : [];
  const messages = list.filter((m) => m && ['user', 'assistant'].includes(m.role) && typeof m.text === 'string' && m.text.trim())
    .map((m) => ({ role: m.role, content: m.text.slice(0, 2000) }));
  while (messages[0]?.role === 'assistant') messages.shift();
  if (messages.at(-1)?.role !== 'user') throw new HttpError(400, 'Escribe un mensaje');
  return messages;
}

// El usuario 0 lleva la cuenta de todos
async function month(db, id) {
  const [row] = await db.query('SELECT COALESCE(SUM(cost), 0) AS cost FROM assistant_usage WHERE user_id = $1 AND day LIKE $2', [id, `${today().slice(0, 7)}%`]);
  return Number(row.cost);
}

// Cada persona puede poner su propia clave en Ajustes; si no, se usa la del servidor (OPENAI_API_KEY)
async function settings(db, user) {
  const [row] = await db.query('SELECT * FROM user_ai WHERE user_id = $1', [user.id]);
  const own = row?.key_enc ? open(row.key_enc, user.id) : null;
  const model = MODELS.find((m) => m.id === (row?.model || process.env.ASSISTANT_MODEL)) || MODELS[0];
  return { own, hint: own ? row.key_hint : null, apiKey: own || process.env.OPENAI_API_KEY || null, model };
}

export async function assistantInfo(db, user) {
  const { daily, budget } = limits();
  const { own, hint, apiKey, model } = await settings(db, user);
  const [row] = await db.query('SELECT count FROM assistant_usage WHERE user_id = $1 AND day = $2', [user.id, today()]);
  return {
    enabled: Boolean(apiKey), own: Boolean(own), hint, models: MODELS, model: model.id,
    usage: { today: row?.count ?? 0, limit: daily, mine: await month(db, user.id), ...(own ? {} : { all: await month(db, 0), budget }) },
  };
}

export async function saveAssistant(db, user, body, client) {
  const [row] = await db.query('SELECT * FROM user_ai WHERE user_id = $1', [user.id]);
  let keyEnc = row?.key_enc ?? null;
  let hint = row?.key_hint ?? null;
  if (body.removeKey) keyEnc = hint = null;
  else if (body.key) {
    const key = String(body.key).trim();
    if (!/^sk-[\w-]{20,300}$/.test(key)) throw new HttpError(400, 'Esa no parece una clave de OpenAI: empieza por sk-');
    try { await (client || new OpenAI({ apiKey: key, timeout: 15_000, maxRetries: 0 })).models?.list(); }
    catch (e) { if (e instanceof OpenAI.AuthenticationError) throw new HttpError(400, 'OpenAI no reconoce esa clave. Cópiala otra vez.'); }
    keyEnc = seal(key, user.id);
    hint = key.slice(-4);
  }
  const model = body.model ?? row?.model ?? null;
  if (model && !MODELS.some((m) => m.id === model)) throw new HttpError(400, 'Modelo no disponible');
  await db.query(`INSERT INTO user_ai (user_id, key_enc, key_hint, model) VALUES ($1,$2,$3,$4)
    ON CONFLICT (user_id) DO UPDATE SET key_enc = $2, key_hint = $3, model = $4`, [user.id, keyEnc, hint, model]);
  return assistantInfo(db, user);
}

async function count(db, id, max) {
  const rows = await db.query(`INSERT INTO assistant_usage (user_id, day, count) VALUES ($1,$2,1)
    ON CONFLICT (user_id, day) DO UPDATE SET count = assistant_usage.count + 1 WHERE assistant_usage.count < $3 RETURNING count`, [id, today(), max]);
  return rows.length > 0;
}

function cost(model, usage) {
  const cached = usage?.input_tokens_details?.cached_tokens || 0;
  return (((usage?.input_tokens || 0) - cached) * model.input + cached * model.cached + (usage?.output_tokens || 0) * model.output) / 1e6;
}

export async function assistant(db, user, body, client) {
  const { own, apiKey, model } = await settings(db, user);
  if (!apiKey) throw new HttpError(503, 'Falta la clave de OpenAI: ponla en Ajustes.');
  const input = history(body.messages);
  const { daily, total, budget } = limits();
  // El tope total y el presupuesto protegen la clave compartida; con clave propia no aplican
  if (!own && await month(db, 0) >= budget) throw new HttpError(429, 'Se gastó el presupuesto del asistente de este mes.');
  if (!await count(db, user.id, daily)) throw new HttpError(429, 'Llegaste al límite de mensajes de hoy. Mañana seguimos.');
  if (!own && !await count(db, 0, total)) throw new HttpError(429, 'El asistente llegó a su límite de hoy. Mañana seguimos.');

  client ||= new OpenAI({ apiKey, timeout: 60_000, maxRetries: 1 });
  let changed = false;
  const done = async (reply) => ({ reply, changed, ...(await assistantInfo(db, user)) });
  for (let step = 0; step < MAX_STEPS; step++) {
    let response;
    try {
      response = await client.responses.create({
        model: model.id, instructions: instructions(user), tools, input,
        reasoning: { effort: 'low' }, max_output_tokens: 4000,
        store: false, include: ['reasoning.encrypted_content'], // OpenAI no guarda la conversación
      });
    } catch (e) {
      console.error(e.status, e.message);
      if (e instanceof OpenAI.AuthenticationError) throw new HttpError(502, 'La clave de OpenAI no es válida. Cámbiala en Ajustes.');
      if (e instanceof OpenAI.RateLimitError) throw new HttpError(429, 'OpenAI no aceptó la petición: revisa que la cuenta tenga saldo, o prueba en un minuto.');
      throw new HttpError(502, 'El asistente no respondió. Prueba otra vez o elige otro modelo en Ajustes.');
    }
    const spent = cost(model, response.usage);
    await db.query('UPDATE assistant_usage SET cost = cost + $1 WHERE user_id IN ($2, $3) AND day = $4', [spent, user.id, own ? user.id : 0, today()]);
    const calls = response.output.filter((item) => item.type === 'function_call');
    if (!calls.length) return done(response.output_text?.trim() || 'No pude completar la respuesta. Inténtalo de nuevo.');
    input.push(...response.output);
    for (const call of calls) {
      let output;
      try {
        if (!tools.some((t) => t.name === call.name)) throw new HttpError(404, 'Herramienta desconocida');
        output = JSON.stringify(await callTool(db, user, call.name, JSON.parse(call.arguments || '{}')));
        changed ||= !['resumen_de_hoy', 'listar_tareas', 'listar_proyectos_y_metas'].includes(call.name);
      } catch (e) {
        if (!(e instanceof HttpError)) console.error(e);
        output = `Error: ${e instanceof HttpError ? e.message : 'no se pudo hacer'}`;
      }
      input.push({ type: 'function_call_output', call_id: call.call_id, output });
    }
  }
  return done('Hice una parte, pero era demasiado para un solo mensaje. Pídeme el resto.');
}
