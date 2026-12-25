import { test } from 'node:test';
import assert from 'node:assert/strict';
import { connectionOptions, connectionProblem } from '../server/db.js';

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
