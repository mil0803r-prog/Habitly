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
