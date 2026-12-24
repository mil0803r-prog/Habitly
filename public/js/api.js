import { isLocal, localApi } from './local.js';

export async function api(method, path, body) {
  if (isLocal()) return localApi(method, path, body);
  const res = await fetch(`/api${path}`, {
    method,
    headers: method === 'GET' ? {} : { 'Content-Type': 'application/json' },
    body: method === 'GET' ? undefined : JSON.stringify(body ?? {}),
  }).catch(() => { throw Object.assign(new Error('Sin conexión con el servidor'), { status: 0 }); });
  const data = await res.json().catch(() => null);
  if (!data) throw Object.assign(new Error(`El servidor de la app no está funcionando en esta dirección (error ${res.status}).`), { status: res.status });
  if (!res.ok) throw Object.assign(new Error(data.error || 'Algo salió mal'), { status: res.status });
  return data;
}
