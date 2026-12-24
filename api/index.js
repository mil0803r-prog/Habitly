// Punto de entrada para Vercel (función serverless)
import { openDb } from '../server/db.js';
import { createApi } from '../server/app.js';
import { send } from '../server/http.js';

let ready;
export default async function handler(req, res) {
  try {
    ready ||= openDb().then(createApi).catch((e) => { ready = null; throw e; });
    return await (await ready)(req, res);
  } catch (e) {
    console.error(e);
    const error = process.env.DATABASE_URL
      ? 'No se pudo conectar con la base de datos. Revisa DATABASE_URL.'
      : 'Falta configurar la base de datos (variable DATABASE_URL).';
    return send(res, 503, { error });
  }
}
