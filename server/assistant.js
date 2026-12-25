// Asistente de IA dentro de la app: Claude con las mismas acciones del MCP (menos borrar)
import Anthropic from '@anthropic-ai/sdk';
import { HttpError } from './http.js';
import { TOOLS, callTool } from './mcp.js';

export const assistantEnabled = () => Boolean(process.env.ANTHROPIC_API_KEY);

// Cada mensaje cuesta dinero al dueño de la clave: hay tope por persona y tope total al día
const limit = (name, fallback) => Number(process.env[name]) || fallback;
const MAX_STEPS = 6;

const tools = TOOLS.filter((t) => t.name !== 'borrar_tarea')
  .map((t) => ({ name: t.name, description: t.description, input_schema: t.inputSchema }));

const system = (user) => `Eres el asistente de Habitly, una app de tareas, calendario, hábitos, metas, notas y finanzas.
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

async function count(db, id, day, max) {
  const rows = await db.query(`INSERT INTO assistant_usage (user_id, day, count) VALUES ($1,$2,1)
    ON CONFLICT (user_id, day) DO UPDATE SET count = assistant_usage.count + 1 WHERE assistant_usage.count < $3 RETURNING count`, [id, day, max]);
  return rows.length > 0;
}

export async function assistant(db, user, body, client) {
  if (!client && !assistantEnabled()) throw new HttpError(503, 'El asistente aún no está activado: falta la clave ANTHROPIC_API_KEY en Vercel.');
  const messages = history(body.messages);
  const day = new Date().toISOString().slice(0, 10);
  // El usuario 0 lleva la cuenta de todos
  if (!await count(db, user.id, day, limit('ASSISTANT_DAILY_LIMIT', 30))) throw new HttpError(429, 'Llegaste al límite de mensajes de hoy. Mañana seguimos.');
  if (!await count(db, 0, day, limit('ASSISTANT_DAILY_TOTAL', 200))) throw new HttpError(429, 'El asistente llegó a su límite de hoy. Mañana seguimos.');

  client ||= new Anthropic({ timeout: 60_000, maxRetries: 1 });
  let changed = false;
  for (let step = 0; step < MAX_STEPS; step++) {
    let response;
    try {
      response = await client.beta.messages.create({
        model: process.env.ASSISTANT_MODEL || 'claude-opus-5-6',
        max_tokens: 16000,
        output_config: { effort: 'low' },
        betas: ['server-side-fallback-2026-07-01'],
        fallbacks: 'default',
        system: system(user), tools, messages,
      });
    } catch (e) {
      console.error(e.status, e.message);
      if (e instanceof Anthropic.AuthenticationError) throw new HttpError(502, 'La clave ANTHROPIC_API_KEY no es válida.');
      if (e instanceof Anthropic.RateLimitError) throw new HttpError(429, 'El asistente está muy ocupado. Prueba en un minuto.');
      throw new HttpError(502, 'El asistente no respondió. Si acabas de poner la clave, revisa que la cuenta tenga saldo.');
    }
    if (response.stop_reason === 'refusal') return { reply: 'Con eso no puedo ayudarte.', changed };
    const calls = response.content.filter((b) => b.type === 'tool_use');
    if (response.stop_reason !== 'tool_use' || !calls.length) {
      const reply = response.content.filter((b) => b.type === 'text').map((b) => b.text).join('').trim();
      return { reply: reply || 'No pude completar la respuesta. Inténtalo de nuevo.', changed };
    }
    messages.push({ role: 'assistant', content: response.content });
    const results = [];
    for (const call of calls) {
      try {
        if (!tools.some((t) => t.name === call.name)) throw new HttpError(404, 'Herramienta desconocida');
        const out = await callTool(db, user, call.name, call.input);
        changed ||= !['resumen_de_hoy', 'listar_tareas', 'listar_proyectos_y_metas'].includes(call.name);
        results.push({ type: 'tool_result', tool_use_id: call.id, content: JSON.stringify(out) });
      } catch (e) {
        if (!(e instanceof HttpError)) console.error(e);
        results.push({ type: 'tool_result', tool_use_id: call.id, content: e instanceof HttpError ? e.message : 'Error del servidor', is_error: true });
      }
    }
    messages.push({ role: 'user', content: results });
  }
  return { reply: 'Hice una parte, pero era demasiado para un solo mensaje. Pídeme el resto.', changed };
}
