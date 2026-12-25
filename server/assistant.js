// Asistente de IA dentro de la app: modelos de OpenAI con las mismas acciones del MCP (menos borrar)
import OpenAI from 'openai';
import { HttpError } from './http.js';
import { TOOLS, callTool } from './mcp.js';

// Precios en dólares por millón de tokens (developers.openai.com/api/docs/pricing, diciembre 2026)
export const MODELS = [
  { id: 'gpt-6-luna', name: 'GPT-6 Luna', note: 'el más barato', input: 0.1, cached: 0.01, output: 0.5 },
  { id: 'gpt-6.1-terra', name: 'GPT-6.1 Terra', note: 'rápido', input: 1, cached: 0.05, output: 5 },
  { id: 'gpt-6.2-sol', name: 'GPT-6.2 Sol', note: 'más listo', input: 2, cached: 0.1, output: 10 },
  { id: 'gpt-6.3-astra', name: 'GPT-6.3 Astra', note: 'el más potente y caro', input: 8, cached: 0.4, output: 40 },
];

const enabled = () => Boolean(process.env.OPENAI_API_KEY);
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

export async function assistantInfo(db, user) {
  const { daily, budget } = limits();
  const [row] = await db.query('SELECT count FROM assistant_usage WHERE user_id = $1 AND day = $2', [user.id, today()]);
  return {
    enabled: enabled(), models: MODELS, model: process.env.ASSISTANT_MODEL || MODELS[0].id,
    usage: { today: row?.count ?? 0, limit: daily, mine: await month(db, user.id), all: await month(db, 0), budget },
  };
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
  if (!client && !enabled()) throw new HttpError(503, 'El asistente aún no está activado: falta la clave OPENAI_API_KEY en Vercel.');
  const input = history(body.messages);
  const model = MODELS.find((m) => m.id === (body.model || process.env.ASSISTANT_MODEL || MODELS[0].id));
  if (!model) throw new HttpError(400, 'Modelo no disponible');
  const { daily, total, budget } = limits();
  if (await month(db, 0) >= budget) throw new HttpError(429, 'Se gastó el presupuesto del asistente de este mes.');
  if (!await count(db, user.id, daily)) throw new HttpError(429, 'Llegaste al límite de mensajes de hoy. Mañana seguimos.');
  if (!await count(db, 0, total)) throw new HttpError(429, 'El asistente llegó a su límite de hoy. Mañana seguimos.');

  client ||= new OpenAI({ timeout: 60_000, maxRetries: 1 });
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
      if (e instanceof OpenAI.AuthenticationError) throw new HttpError(502, 'La clave OPENAI_API_KEY no es válida.');
      if (e instanceof OpenAI.RateLimitError) throw new HttpError(429, 'OpenAI no aceptó la petición: revisa que la cuenta tenga saldo, o prueba en un minuto.');
      throw new HttpError(502, 'El asistente no respondió. Prueba otra vez o elige otro modelo.');
    }
    const spent = cost(model, response.usage);
    await db.query('UPDATE assistant_usage SET cost = cost + $1 WHERE user_id IN ($2, 0) AND day = $3', [spent, user.id, today()]);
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
