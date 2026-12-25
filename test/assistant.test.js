import { test } from 'node:test';
import assert from 'node:assert/strict';
import http from 'node:http';
import { openDb } from '../server/db.js';
import { createApi } from '../server/app.js';

test('asistente: usa herramientas, exige sesión y respeta el límite', async (t) => {
  const db = await openDb({ url: process.env.TEST_DATABASE_URL || '', dataDir: '' });
  await db.query('DELETE FROM assistant_usage');
  process.env.ASSISTANT_DAILY_LIMIT = '2';
  const seen = [];
  const client = { beta: { messages: { create: async (req) => {
    seen.push(structuredClone(req));
    const last = req.messages.at(-1);
    if (typeof last.content !== 'string') return { stop_reason: 'end_turn', content: [{ type: 'text', text: 'Listo, anotado.' }] };
    return { stop_reason: 'tool_use', content: [{ type: 'tool_use', id: 't1', name: 'crear_tarea', input: { titulo: 'Gimnasio' } }, { type: 'tool_use', id: 't2', name: 'borrar_tarea', input: { id: 1 } }] };
  } } } };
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

  assert.equal((await ask()).status, 401);
  const first = await ask(cookie);
  assert.deepEqual(first.data, { reply: 'Listo, anotado.', changed: true });
  assert.equal((await call('GET', '/bootstrap', null, cookie)).data.tasks[0].title, 'Gimnasio');
  assert.ok(!seen[0].tools.some((x) => x.name === 'borrar_tarea'));
  assert.ok(seen[1].messages.at(-1).content[1].is_error, 'borrar no está permitido');
  assert.equal((await ask(cookie)).status, 200);
  assert.equal((await ask(cookie)).status, 429);
});
