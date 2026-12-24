// Punto de entrada para Vercel (función serverless)
import { openDb, databaseUrl } from '../server/db.js';
import { createApi } from '../server/app.js';
import { send } from '../server/http.js';

let ready;
export default async function handler(req, res) {
  // La reescritura de vercel.json manda la ruta original en __path
  const url = new URL(req.url, 'http://localhost');
  const path = url.searchParams.get('__path');
  if (path !== null) {
    url.searchParams.delete('__path'); // se conservan los demás parámetros
    req.url = `/api/${path}${url.search}`;
  }
  try {
    ready ||= openDb().then(createApi).catch((e) => { ready = null; throw e; });
    return await (await ready)(req, res);
  } catch (e) {
    console.error(e);
    const error = databaseUrl()
      ? 'No se pudo conectar con la base de datos. Revisa DATABASE_URL.'
      : 'Falta configurar la base de datos (variable DATABASE_URL).';
    return send(res, 503, { error });
  }
}
