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

/** Devuelve { query(sql, params), close() }. Postgres si hay DATABASE_URL; si no, PGlite local. */
export async function openDb({ url = databaseUrl(), dataDir = '.data/pg' } = {}) {
  const schema = await readFile(schemaUrl, 'utf8');
  if (url) {
    const { default: pg } = await import('pg');
    const pool = new pg.Pool(connectionOptions(url));
    await pool.query(`SELECT pg_advisory_xact_lock(727001);\n${schema}`);
    return { query: async (sql, params) => (await pool.query(sql, params)).rows, close: () => pool.end() };
  }
  if (process.env.VERCEL) throw new Error('Falta DATABASE_URL');
  const { PGlite } = await import('@electric-sql/pglite');
  if (dataDir) await mkdir(dataDir, { recursive: true });
  const lite = new PGlite(dataDir || undefined);
  await lite.exec(schema);
  return { query: async (sql, params) => (await lite.query(sql, params)).rows, close: () => lite.close() };
}
