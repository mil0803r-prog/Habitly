import { test } from 'node:test';
import assert from 'node:assert/strict';
import http from 'node:http';
import { openDb } from '../server/db.js';
import { createApi } from '../server/app.js';

test('asistente: usa herramientas, cuenta el gasto, exige sesión y respeta los límites', async (t) => {
  const db = await openDb({ url: process.env.TEST_DATABASE_URL || '', dataDir: '' });
  await db.query('DELETE FROM assistant_usage');
  process.env.ASSISTANT_DAILY_LIMIT = '2';
  const seen = [];
  const usage = { input_tokens: 1_000_000, output_tokens: 0, input_tokens_details: { cached_tokens: 0 } };
  const client = { responses: { create: async (req) => {
    seen.push(structuredClone(req));
    if (req.input.at(-1).type === 'function_call_output') return { output: [], output_text: 'Listo, anotado.', usage };
    return { usage, output_text: '', output: [
      { type: 'function_call', call_id: 'c1', name: 'crear_tarea', arguments: '{"titulo":"Gimnasio"}' },
      { type: 'function_call', call_id: 'c2', name: 'borrar_tarea', arguments: '{"id":1}' }] };
  } } };
  const server = http.createServer(createApi(db, { assistantClient: client }));
  await new Promise((r) => server.listen(0, r));
  t.after(() => server.close());
  const call = async (method, path, body, cookie) => {
    const r = await fetch(`http://localhost:${server.address().port}/api${path}`, {
      method, body: body && JSON.stringify(body), headers: { 'Content-Type': 'application/json', ...(cookie ? { Cookie: cookie } : {}) },
    });
    return { status: r.status, data: await r.json(), cookie: r.headers.getSetCookie()[0]?.split(';')[0] };
  };
  const { cookie } = await call('POST', '/auth/register', { email: `ia${Date.now()}@t.co`, password: 'clave-segura-1', name: 'Ana' });
  const ask = (c) => call('POST', '/assistant', { messages: [{ role: 'user', text: 'agenda gimnasio' }] }, c);
  delete process.env.OPENAI_API_KEY;
  assert.equal((await ask(cookie)).status, 503, 'sin clave no responde');
  // La clave propia se guarda cifrada y no vuelve al navegador
  const key = `sk-proj-${'a'.repeat(40)}WXYZ`;
  assert.equal((await call('PUT', '/assistant', { key: 'hola' }, cookie)).status, 400);
  const saved = await call('PUT', '/assistant', { key }, cookie);
  assert.equal(saved.data.hint, 'WXYZ');
  assert.equal(saved.data.model, 'gpt-6-luna');
  assert.ok(!JSON.stringify(saved.data).includes(key));
  assert.ok(!(await db.query('SELECT key_enc FROM user_ai')).some((r) => r.key_enc?.includes('sk-')));
  assert.equal((await call('PUT', '/assistant', { removeKey: true }, cookie)).data.own, false);
  process.env.OPENAI_API_KEY = 'sk-compartida';

  assert.equal((await ask()).status, 401);
  assert.equal((await call('PUT', '/assistant', { model: 'otro' }, cookie)).status, 400);
  await call('PUT', '/assistant', { model: 'gpt-6.1-terra' }, cookie);
  const first = await ask(cookie);
  assert.equal(first.data.reply, 'Listo, anotado.');
  assert.equal(first.data.changed, true);
  assert.equal(first.data.usage.today, 1);
  assert.equal(first.data.usage.mine, 2); // dos llamadas de un millón de tokens a US$1
  assert.equal(seen[0].model, 'gpt-6.1-terra');
  assert.equal((await call('GET', '/bootstrap', null, cookie)).data.tasks[0].title, 'Gimnasio');
  assert.ok(!seen[0].tools.some((x) => x.name === 'borrar_tarea'));
  assert.match(seen[1].input.at(-1).output, /^Error/, 'borrar no está permitido');
  await call('PUT', '/assistant', { model: 'gpt-6-luna' }, cookie);
  assert.equal((await ask(cookie)).status, 200);
  assert.equal(seen.at(-1).model, 'gpt-6-luna');
  assert.equal((await ask(cookie)).status, 429);
  process.env.ASSISTANT_MONTHLY_USD = '1';
  assert.match((await ask(cookie)).data.error, /presupuesto/);
});
