import {drizzle} from 'drizzle-orm/node-postgres';
import {Pool, type PoolConfig} from 'pg';
import * as schema from './schema.ts';

declare global {
  var _postgresPool: Pool | undefined;
}

const EXPECTED_IDLE_DISCONNECT_CODES = new Set([
  'ECONNRESET',
  'EPIPE',
  'ETIMEDOUT',
  '57P01', // admin_shutdown (e.g. Cloud SQL scale-to-zero)
  '57P02', // crash_shutdown
  '57P03', // cannot_connect_now
  '08000', // connection_exception
  '08003', // connection_does_not_exist
  '08006', // connection_failure
]);

function isExpectedIdleDisconnect(err: unknown): boolean {
  if (!err || typeof err !== 'object') return false;
  const pgErr = err as {code?: string; message?: string};
  if (pgErr.code && EXPECTED_IDLE_DISCONNECT_CODES.has(pgErr.code)) return true;
  const msg = pgErr.message ?? '';
  return (
    msg.includes('Connection terminated unexpectedly') ||
    msg.includes('Connection terminated') ||
    msg.includes('terminating connection due to administrator command')
  );
}

function buildPoolConfig(): PoolConfig {
  const connectionString = process.env['DATABASE_URL']?.trim();
  const sslEnabled =
    process.env['SQL_SSL'] === 'true' ||
    process.env['PGSSLMODE'] === 'require' ||
    Boolean(connectionString && /[?&]sslmode=require/i.test(connectionString));

  const sslConfig = sslEnabled
    ? {rejectUnauthorized: process.env['SQL_SSL_REJECT_UNAUTHORIZED'] !== 'false'}
    : undefined;

  const max = Number(process.env['SQL_POOL_MAX'] ?? 10) || 10;
  const idleTimeoutMillis = Number(process.env['SQL_IDLE_TIMEOUT_MS'] ?? 10_000) || 10_000;

  if (connectionString) {
    return {
      connectionString,
      ...(sslConfig ? {ssl: sslConfig} : {}),
      max,
      idleTimeoutMillis,
      allowExitOnIdle: true,
      connectionTimeoutMillis: 15000,
    };
  }

  const portRaw = process.env['SQL_PORT'] ?? process.env['PGPORT'];
  const port = portRaw ? Number(portRaw) : 5432;

  return {
    host: process.env['SQL_HOST'] ?? process.env['PGHOST'],
    port: Number.isFinite(port) && port > 0 ? port : 5432,
    user: process.env['SQL_USER'] ?? process.env['PGUSER'],
    password: process.env['SQL_PASSWORD'] ?? process.env['PGPASSWORD'],
    database: process.env['SQL_DB_NAME'] ?? process.env['PGDATABASE'],
    ...(sslConfig ? {ssl: sslConfig} : {}),
    max,
    idleTimeoutMillis,
    allowExitOnIdle: true,
    connectionTimeoutMillis: 15000,
  };
}

export const createPool = () => {
  if (!global._postgresPool) {
    global._postgresPool = new Pool(buildPoolConfig());

    global._postgresPool.on('error', (err) => {
      const code = (err as {code?: string})?.code;
      const message = err instanceof Error ? err.message : String(err);
      if (isExpectedIdleDisconnect(err)) {
        // Cloud SQL Developer Edition closes idle sockets when scaling to zero;
        // pg.Pool automatically evicts the stale client and opens a fresh one lazily.
        console.info(`[pg-pool] Idle client closed (${code ?? 'IDLE_RESET'}): ${message}`);
        return;
      }
      console.error(`[pg-pool] Idle client error (${code ?? 'UNKNOWN'}): ${message}`);
    });
  }
  return global._postgresPool;
};

export const pool = createPool();
export const db = drizzle(pool, {schema});
