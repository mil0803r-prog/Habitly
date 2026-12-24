import { test, before, after } from 'node:test';
import assert from 'node:assert/strict';
import { openDb } from '../server/db.js';
import { createServer } from '../server/index.js';
import { runReminders } from '../server/reminders.js';

let db, server, base;
before(async () => {
  db = await openDb({ url: process.env.TEST_DATABASE_URL || '', dataDir: '' }); // en memoria, o un Postgres real
  server = createServer(db);
  await new Promise((r) => server.listen(0, r));
  base = `http://localhost:${server.address().port}`;
});
after(async () => { server.close(); await db.close(); });

async function call(method, path, body, cookie, headers = {}) {
  const res = await fetch(`${base}/api${path}`, {
    method, headers: { ...(method === 'GET' ? {} : { 'Content-Type': 'application/json' }), ...(cookie ? { Cookie: cookie } : {}), ...headers },
    body: method === 'GET' ? undefined : JSON.stringify(body ?? {}),
  });
  return { status: res.status, data: await res.json(), cookie: res.headers.get('set-cookie')?.split(';')[0] };
}
const signUp = async (email) => (await call('POST', '/auth/register', { email, password: 'clave-segura-1', name: 'Ana', timezone: 'America/Bogota' })).cookie;

test('cada persona solo ve y modifica sus datos', async () => {
  const a = await signUp('a@test.co'), b = await signUp('b@test.co');
  const { data } = await call('POST', '/tasks', { title: 'privada' }, a);
  const id = data.item.id;
  assert.equal((await call('GET', '/bootstrap', null, b)).data.tasks.length, 0);
  assert.equal((await call('PATCH', `/tasks/${id}`, { title: 'robada' }, b)).status, 404);
  assert.equal((await call('DELETE', `/tasks/${id}`, {}, b)).status, 404);
  const project = (await call('POST', '/projects', { name: 'P' }, a)).data.item;
  assert.equal((await call('POST', '/tasks', { title: 'x', project_id: project.id }, b)).status, 400);
  const habit = (await call('POST', '/habits', { name: 'H' }, a)).data.item;
  assert.equal((await call('POST', `/habits/${habit.id}/toggle`, { date: '2026-01-01' }, b)).status, 404);
});

test('seguridad: sesión, origen, contenido y campos protegidos', async () => {
  const c = await signUp('c@test.co');
  assert.equal((await call('GET', '/bootstrap')).status, 401);
  assert.equal((await call('POST', '/tasks', { title: 'x' }, c, { Origin: 'https://malo.example' })).status, 403);
  assert.equal((await fetch(`${base}/api/tasks`, { method: 'POST', headers: { Cookie: c }, body: 'title=x' })).status, 415);
  const { data } = await call('POST', '/tasks', { title: 'x', user_id: 1 }, c);
  assert.equal((await call('GET', '/bootstrap', null, c)).data.tasks[0].id, data.item.id);
  assert.equal((await call('POST', '/push', { endpoint: 'https://127.0.0.1/x', keys: { p256dh: 'a', auth: 'b' } }, c)).status, 400);
  assert.equal((await fetch(`${base}/..%2fserver%2fapp.js`)).status, 404);
  assert.equal((await call('POST', '/auth/login', { email: 'c@test.co', password: 'incorrecta-123' })).status, 401);
  await call('POST', '/auth/logout', {}, c);
  assert.equal((await call('GET', '/bootstrap', null, c)).status, 401);
});

test('recordatorios una sola vez y tareas repetidas', async () => {
  const d = await signUp('d@test.co');
  const start = new Date(Date.now() + 5 * 60000).toISOString();
  const { data } = await call('POST', '/tasks', { title: 'reunión', start_at: start, reminder_min: 10, repeat: 'weekly' }, d);
  const sent = [];
  const notify = async (_db, _user, payload) => sent.push(payload);
  await runReminders(db, new Date(), notify);
  await runReminders(db, new Date(), notify);
  assert.equal(sent.filter((s) => s.title === 'reunión').length, 1);
  const done = await call('PATCH', `/tasks/${data.item.id}`, { status: 'done' }, d);
  assert.equal(new Date(done.data.created.start_at) - new Date(start), 7 * 86400000);
});

test('hábitos, revisión semanal y finanzas', async () => {
  const e = await signUp('e@test.co');
  const habit = (await call('POST', '/habits', { name: 'Leer', reminder_time: '00:00' }, e)).data.item;
  const sent = [];
  await runReminders(db, new Date(), async (_d, _u, p) => sent.push(p));
  assert.ok(sent.some((s) => s.title === 'Leer'));
  assert.equal((await call('POST', `/habits/${habit.id}/toggle`, { date: '2026-01-01' }, e)).data.done, true);
  assert.equal((await call('POST', `/habits/${habit.id}/toggle`, { date: '2026-01-01' }, e)).data.done, false);
  await call('POST', '/reviews', { week_start: '2026-01-05', wins: 'a' }, e);
  await call('POST', '/reviews', { week_start: '2026-01-05', wins: 'b' }, e);
  assert.equal((await call('POST', '/transactions', { type: 'gasto', amount: -1, concept: 'x', date: '2026-01-01' }, e)).status, 400);
  const { reviews } = (await call('GET', '/bootstrap', null, e)).data;
  assert.deepEqual(reviews.map((r) => r.wins), ['b']);
});

test('ajustes: se guardan sin enviar la zona horaria', async () => {
  const f = await signUp('f@test.co');
  const res = await call('PATCH', '/me', { name: 'Nuevo', currency: 'USD' }, f);
  assert.equal(res.status, 200);
  assert.deepEqual([res.data.user.name, res.data.user.currency, res.data.user.timezone], ['Nuevo', 'USD', 'America/Bogota']);
  assert.equal((await call('POST', '/auth/register', { email: 'g@test.co', password: 'clave-segura-1', name: 'G' })).status, 200);
});
