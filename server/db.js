import { readFile, mkdir } from 'node:fs/promises';

const schemaUrl = new URL('./schema.sql', import.meta.url);

/** Ajusta la conexión según el proveedor. La integración de Supabase en Vercel entrega POSTGRES_URL. */
export function connectionOptions(value, ca = process.env.DATABASE_CA, password = process.env.DATABASE_PASSWORD) {
  const url = new URL(value.trim());
  // La contraseña puede ir aparte, así la dirección se pega tal cual la da el proveedor
  if (password) url.password = encodeURIComponent(password.trim());
  url.searchParams.delete('sslmode'); // el cifrado se decide aquí abajo
  let ssl;
  if (ca) ssl = { ca, rejectUnauthorized: true };
  // Supabase firma con su propia autoridad: sin DATABASE_CA se cifra, pero no se verifica el certificado
  else if (/\.supabase\.(co|com)$/.test(url.hostname)) ssl = { rejectUnauthorized: false };
  else if (!['localhost', '127.0.0.1'].includes(url.hostname)) ssl = { rejectUnauthorized: true };
  return { connectionString: url.href, ssl, max: 5 };
}

export const databaseUrl = () => process.env.DATABASE_URL || process.env.POSTGRES_URL;

/** La conexión "Direct" de Supabase no funciona en Vercel: devuelve las del Transaction pooler equivalentes */
export function poolerCandidates(value, region = process.env.SUPABASE_REGION || 'us-west-2') {
  let url;
  try { url = new URL(value.trim()); } catch { return [value]; }
  const ref = /^db\.([a-z0-9]+)\.supabase\.co$/.exec(url.hostname)?.[1];
  if (!ref) return [value];
  return ['aws-0', 'aws-1'].map((prefix) => {
    const pooled = new URL(url.href);
    pooled.hostname = `${prefix}-${region}.pooler.supabase.com`;
    pooled.port = '6543';
    pooled.username = `postgres.${ref}`;
    return pooled.href;
  });
}

/** Prueba cada dirección; solo pasa a la siguiente si ese servidor no conoce el proyecto */
export async function firstThatConnects(candidates, connect) {
  for (const [i, candidate] of candidates.entries()) {
    try { return await connect(candidate); }
    catch (e) {
      const unknownHere = e.code === 'ENOTFOUND' || /tenant.*not found|user not found/i.test(e.message);
      if (i === candidates.length - 1 || !unknownHere) throw e;
    }
  }
}

/** Explica por qué no se pudo conectar, sin mostrar la dirección ni la contraseña */
export function connectionProblem(e, url = databaseUrl()) {
  if (!url) return 'Falta configurar la base de datos (variable DATABASE_URL).';
  let host = '';
  try { host = new URL(url.trim()).hostname; } catch { return 'DATABASE_URL no es una dirección válida. Copia la de "Transaction pooler", que empieza por postgresql://'; }
  if (e?.code === '28P01' || /password authentication|SASL|SCRAM/i.test(e?.message)) return 'La contraseña de la base es incorrecta. Revisa DATABASE_PASSWORD.';
  if (/^db\..+\.supabase\.co$/.test(host)) return 'DATABASE_URL es la conexión "Direct", que no funciona en Vercel. Usa la de "Transaction pooler".';
  if (['ENOTFOUND', 'ENETUNREACH', 'ECONNREFUSED', 'ETIMEDOUT'].includes(e?.code)) return `No se encuentra el servidor de la base (${e.code}). Revisa DATABASE_URL.`;
  if (/tenant.*not found|user not found/i.test(e?.message)) return 'Supabase no reconoce el usuario. Vuelve a copiar la dirección de "Transaction pooler".';
  const code = /^[A-Z0-9_]{3,40}$/.test(e?.code) ? ` (código ${e.code})` : '';
  return `No se pudo conectar con la base de datos${code}. Revisa DATABASE_URL.`;
}

/** Devuelve { query(sql, params), close() }. Postgres si hay DATABASE_URL; si no, PGlite local. */
export async function openDb({ url = databaseUrl(), dataDir = '.data/pg' } = {}) {
  const schema = await readFile(schemaUrl, 'utf8');
  if (url) {
    const { default: pg } = await import('pg');
    const pool = await firstThatConnects(poolerCandidates(url), async (candidate) => {
      const next = new pg.Pool(connectionOptions(candidate));
      try { await next.query(`SELECT pg_advisory_xact_lock(727001);\n${schema}`); }
      catch (e) { await next.end(); throw e; }
      return next;
    });
    return { query: async (sql, params) => (await pool.query(sql, params)).rows, close: () => pool.end() };
  }
  if (process.env.VERCEL) throw new Error('Falta DATABASE_URL');
  const { PGlite } = await import('@electric-sql/pglite');
  if (dataDir) await mkdir(dataDir, { recursive: true });
  const lite = new PGlite(dataDir || undefined);
  await lite.exec(schema);
  return { query: async (sql, params) => (await lite.query(sql, params)).rows, close: () => lite.close() };
}
