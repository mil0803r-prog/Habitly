import { test } from 'node:test';
import assert from 'node:assert/strict';
import { connectionOptions } from '../server/db.js';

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
