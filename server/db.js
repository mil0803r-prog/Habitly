import { readFile, mkdir } from 'node:fs/promises';

const schemaUrl = new URL('./schema.sql', import.meta.url);

/** Devuelve { query(sql, params), close() }. Postgres si hay DATABASE_URL; si no, PGlite local. */
export async function openDb({ url = process.env.DATABASE_URL, dataDir = '.data/pg' } = {}) {
  const schema = await readFile(schemaUrl, 'utf8');
  if (url) {
    const { default: pg } = await import('pg');
    const pool = new pg.Pool({ connectionString: url, max: 5 });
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
