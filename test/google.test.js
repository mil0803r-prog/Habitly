import { test } from 'node:test';
import assert from 'node:assert/strict';
import http from 'node:http';
import { openDb } from '../server/db.js';
import { createApi } from '../server/app.js';

test('entrar con Google', async (t) => {
  process.env.GOOGLE_CLIENT_ID = 'id-prueba';
  process.env.GOOGLE_CLIENT_SECRET = 'secreto-prueba';
  const db = await openDb({ url: process.env.TEST_DATABASE_URL || '', dataDir: '' });
  const server = http.createServer(createApi(db));
  await new Promise((r) => server.listen(0, r));
  const base = `http://localhost:${server.address().port}/api`;
  const realFetch = globalThis.fetch;
  let claims;
  globalThis.fetch = (url, opts) => (String(url).startsWith('https://oauth2.googleapis.com/')
    ? Promise.resolve(Response.json({ id_token: `x.${Buffer.from(JSON.stringify(claims)).toString('base64url')}.x` }))
    : realFetch(url, opts));
  t.after(() => { globalThis.fetch = realFetch; server.close(); });

  const email = `ana${Date.now()}@gmail.com`;
  const post = (path, body) => fetch(`${base}${path}`, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(body) });
  const enter = async (extra = {}, badState = false) => {
    claims = { iss: 'https://accounts.google.com', aud: 'id-prueba', exp: Date.now() / 1000 + 60, sub: `s-${email}`, email, email_verified: true, given_name: 'Ana', ...extra };
    const start = await fetch(`${base}/auth/google?tz=America/Bogota`, { redirect: 'manual' });
    const state = new URL(start.headers.get('location')).searchParams.get('state');
    const res = await fetch(`${base}/auth/google/callback?code=c&state=${badState ? 'otro' : state}`, { redirect: 'manual', headers: { Cookie: start.headers.getSetCookie()[0].split(';')[0] } });
    const sid = res.headers.getSetCookie().find((c) => c.startsWith('sid='))?.split(';')[0];
    return { location: res.headers.get('location'), sid };
  };
  const me = async (sid) => (await fetch(`${base}/bootstrap`, { headers: { Cookie: sid } })).status;

  // una cuenta creada antes con contraseña
  const old = (await post('/auth/register', { email, password: 'clave-segura-1', name: 'Otra persona' })).headers.getSetCookie()[0].split(';')[0];

  for (const bad of [{ aud: 'otra-app' }, { email_verified: false }, { exp: 1 }]) assert.equal((await enter(bad)).sid, undefined);
  assert.equal((await enter({}, true)).sid, undefined);

  const ok = await enter();
  assert.equal(ok.location, '/');
  assert.equal(await me(ok.sid), 200);
  assert.equal(await me(old), 401, 'las sesiones anteriores se cierran');
  assert.equal((await post('/auth/login', { email, password: 'clave-segura-1' })).status, 401, 'la contraseña anterior deja de servir');
  assert.equal(await me((await enter()).sid), 200, 'volver a entrar usa la misma cuenta');
  assert.equal((await db.query('SELECT count(*)::int AS n FROM users WHERE email = $1', [email]))[0].n, 1);
});
