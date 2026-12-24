// Punto de entrada para Vercel (función serverless)
import { openDb } from '../server/db.js';
import { createApi } from '../server/app.js';

let ready;
export default async function handler(req, res) {
  ready ||= openDb().then(createApi).catch((e) => { ready = null; throw e; });
  return (await ready)(req, res);
}
