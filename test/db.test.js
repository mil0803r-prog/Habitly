import { test } from 'node:test';
import assert from 'node:assert/strict';
import { connectionOptions, connectionProblem, poolerCandidates, firstThatConnects } from '../server/db.js';

test('conexión según el proveedor', () => {
  const supa = connectionOptions('postgres://u:p@aws-0-x.pooler.supabase.com:6543/postgres?sslmode=require', '');
  assert.deepEqual(supa.ssl, { rejectUnauthorized: false });
  assert.ok(!supa.connectionString.includes('sslmode'));
  assert.deepEqual(connectionOptions('postgres://u:p@ep-x.neon.tech/db', '').ssl, { rejectUnauthorized: true });
  assert.deepEqual(connectionOptions('postgres://u:p@x.supabase.com.malo.example/db', '').ssl, { rejectUnauthorized: true });
  assert.equal(connectionOptions('postgres://u@127.0.0.1/db', '').ssl, undefined);
});

test('la contraseña puede ir en DATABASE_PASSWORD', () => {
  const raw = 'postgresql://postgres.abc:[YOUR-PASSWORD]@aws-0-us-west-2.pooler.supabase.com:6543/postgres';
  const { connectionString } = connectionOptions(raw, '', ' Cl@ve#1:/%? ');
  assert.equal(decodeURIComponent(new URL(connectionString).password), 'Cl@ve#1:/%?');
  assert.equal(new URL(connectionString).hostname, 'aws-0-us-west-2.pooler.supabase.com');
});

test('explica el fallo de conexión sin revelar secretos', () => {
  const url = 'postgresql://postgres.x:secreta@aws-0-us-west-2.pooler.supabase.com:6543/postgres';
  assert.match(connectionProblem({ code: '28P01' }, url), /contraseña/);
  assert.match(connectionProblem({}, 'postgresql://postgres:secreta@db.abc.supabase.co:5432/postgres'), /Transaction pooler/);
  assert.match(connectionProblem({}, 'secreta'), /no es una dirección válida/);
  assert.match(connectionProblem({}, ''), /Falta configurar/);
  for (const e of [{ code: 'ENOTFOUND', message: url }, { message: url }]) assert.ok(!connectionProblem(e, url).includes('secreta'));
});

test('la dirección Direct de Supabase se convierte al pooler', async () => {
  const direct = 'postgresql://postgres:[YOUR-DATABASE-PASSWORD]@db.abc123.supabase.co:5432/postgres';
  const list = poolerCandidates(direct, 'us-west-2').map((u) => new URL(connectionOptions(u, '', 'clave').connectionString));
  assert.deepEqual(list.map((u) => u.host), ['aws-0-us-west-2.pooler.supabase.com:6543', 'aws-1-us-west-2.pooler.supabase.com:6543']);
  assert.ok(list.every((u) => u.username === 'postgres.abc123' && u.password === 'clave'));
  const other = 'postgres://u:p@ep-x.neon.tech/db';
  assert.deepEqual(poolerCandidates(other), [other]);

  const tried = [];
  const ok = await firstThatConnects(['a', 'b'], async (c) => { tried.push(c); if (c === 'a') throw new Error('Tenant or user not found'); return c; });
  assert.deepEqual([ok, tried], ['b', ['a', 'b']]);
  await assert.rejects(firstThatConnects(['a', 'b'], async (c) => { throw Object.assign(new Error(`mala ${c}`), { code: '28P01' }); }), /mala a/);
});
