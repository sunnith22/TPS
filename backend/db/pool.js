import pg from 'pg';
import { getEnvConfig } from '../config/env.js';

const { Pool } = pg;

let poolInstance = null;

export function assertPostgresConfigured(cfg = getEnvConfig()) {
  if (!cfg.pgHost || !cfg.pgDb || !cfg.pgUser) {
    throw new Error(
      'PostgreSQL-only mode is active: configure POSTGRES_HOST, POSTGRES_PORT, POSTGRES_DB, POSTGRES_USER, and POSTGRES_PASSWORD in .env (SQLite fallback has been removed).'
    );
  }
}

export function getPool() {
  if (poolInstance) return poolInstance;
  const cfg = getEnvConfig();
  assertPostgresConfigured(cfg);

  poolInstance = new Pool({
    host: cfg.pgHost,
    port: cfg.pgPort,
    database: cfg.pgDb,
    user: cfg.pgUser,
    password: cfg.pgPassword,
    max: cfg.pgMaxPool,
    connectionTimeoutMillis: cfg.pgConnTimeoutMs,
    idleTimeoutMillis: 30000,
  });

  poolInstance.on('error', (err) => {
    console.error('[POSTGRES POOL ERROR]', err.message);
  });

  return poolInstance;
}

export async function query(text, params = []) {
  const pool = getPool();
  return pool.query(text, params);
}

export async function withTransaction(fn) {
  const client = await getPool().connect();
  try {
    await client.query('BEGIN');
    const res = await fn(client);
    await client.query('COMMIT');
    return res;
  } catch (err) {
    await client.query('ROLLBACK');
    throw err;
  } finally {
    client.release();
  }
}

export async function verifyPostgresConnection() {
  const cfg = getEnvConfig();
  assertPostgresConfigured(cfg);
  await query('SELECT 1');
  console.log(`[POSTGRES] Connected strictly to ${cfg.pgHost}:${cfg.pgPort}/${cfg.pgDb}`);
}

export async function closePool() {
  if (poolInstance) {
    await poolInstance.end();
    poolInstance = null;
  }
}
