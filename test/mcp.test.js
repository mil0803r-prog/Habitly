import { test } from 'node:test';
import assert from 'node:assert/strict';
import http from 'node:http';
import { openDb } from '../server/db.js';
import { createApi } from '../server/app.js';
import { toUtc } from '../server/mcp.js';

test('hora local a UTC', () => {
  assert.equal(toUtc('2026-03-10', '15:00', 'America/Bogota'), '2026-03-10T20:00:00.000Z');
  assert.equal(toUtc('2026-07-10', '09:30', 'Europe/Madrid'), '2026-07-10T07:30:00.000Z');
  assert.equal(toUtc('2026-01-01', '23:30', 'UTC'), '2026-01-01T23:30:00.000Z');
});

test('API con clave y MCP', async (t) => {
  const db = await openDb({ url: process.env.TEST_DATABASE_URL || '', dataDir: '' });
  const server = http.createServer(createApi(db));
  await new Promise((r) => server.listen(0, r));
  t.after(() => server.close());
  const call = async (method, path, { body, cookie, token } = {}) => {
    const r = await fetch(`http://localhost:${server.address().port}/api${path}`, {
      method, body: body && JSON.stringify(body),
      headers: { ...(body ? { 'Content-Type': 'application/json' } : {}), ...(cookie ? { Cookie: cookie } : {}), ...(token ? { Authorization: `Bearer ${token}` } : {}) },
    });
    return { status: r.status, data: await r.json().catch(() => null), cookie: r.headers.getSetCookie()[0]?.split(';')[0] };
  };
  const signup = async (name) => (await call('POST', '/auth/register', { body: { email: `${name}${Date.now()}@t.co`, password: 'clave-segura-1', name, timezone: 'America/Bogota' } })).cookie;
  const ana = await signup('ana');
  const beto = await signup('beto');
  const { token } = (await call('POST', '/tokens', { cookie: ana, body: { name: 'Claude' } })).data;
  assert.match(token, /^hab_[a-f0-9]{48}$/);
  const other = (await call('POST', '/tokens', { cookie: beto, body: {} })).data.token;
  assert.ok(!JSON.stringify((await call('GET', '/tokens', { cookie: ana })).data).includes(token), 'la clave no se vuelve a mostrar');

  // API REST
  assert.equal((await call('POST', '/tasks', { token, body: { title: 'por API' } })).status, 201);
  assert.equal((await call('GET', '/bootstrap', { token })).data.tasks.length, 1);
  assert.equal((await call('POST', '/tokens', { token, body: {} })).status, 403, 'una clave no crea claves');
  assert.equal((await call('PATCH', '/me', { token, body: { name: 'x' } })).status, 403);
  assert.equal((await call('GET', '/bootstrap', { token: `hab_${'0'.repeat(48)}` })).status, 401);

  // MCP
  const rpc = (method, params, path = `/mcp/${token}`, opts = {}) => call('POST', path, { ...opts, body: { jsonrpc: '2.0', id: 1, method, params } });
  assert.equal((await rpc('initialize', { protocolVersion: '2025-06-18' })).data.result.protocolVersion, '2025-06-18');
  assert.equal((await rpc('tools/list', {}, '/mcp', { token })).data.result.tools.length, 9);
  assert.equal((await rpc('tools/list', {}, '/mcp')).status, 401);
  assert.equal((await call('POST', `/mcp/${token}`, { body: { jsonrpc: '2.0', method: 'notifications/initialized' } })).status, 202);
  assert.equal((await call('GET', `/mcp/${token}`)).status, 405);
  const tool = async (name, args, path) => {
    const { result } = (await rpc('tools/call', { name, arguments: args }, path)).data;
    return result.isError ? { error: result.content[0].text } : JSON.parse(result.content[0].text);
  };
  const made = await tool('crear_tarea', { titulo: 'Reunión', fecha: '2026-03-10', hora: '15:00', area: 'negocio' });
  assert.deepEqual([made.fecha, made.hora, made.area], ['2026-03-10', '15:00', 'negocio']);
  const moved = await tool('actualizar_tarea', { id: made.id, hora: '17:00', estado: 'hecha' });
  assert.deepEqual([moved.fecha, moved.hora, moved.estado], ['2026-03-10', '17:00', 'hecha']);
  assert.ok((await tool('crear_tarea', { titulo: 'x', area: 'otra' })).error);
  assert.ok((await tool('actualizar_tarea', { id: made.id, titulo: 'ajena' }, `/mcp/${other}`)).error, 'no toca tareas ajenas');
  assert.ok((await tool('borrar_tarea', { id: made.id }, `/mcp/${other}`)).error);
  assert.deepEqual(await tool('listar_tareas', {}, `/mcp/${other}`), []);
  assert.equal((await tool('registrar_movimiento', { tipo: 'gasto', monto: 5000, concepto: 'café' })).monto, 5000);
  assert.ok((await tool('resumen_de_hoy', {})).hoy);
  assert.deepEqual(await tool('borrar_tarea', { id: made.id }), { borrada: made.id });

  // anular la clave
  const [{ id }] = (await call('GET', '/tokens', { cookie: ana })).data.tokens;
  assert.equal((await call('DELETE', `/tokens/${id}`, { cookie: ana, body: {} })).status, 200);
  assert.equal((await rpc('ping')).status, 401);
});
