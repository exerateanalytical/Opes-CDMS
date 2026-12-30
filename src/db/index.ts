import {drizzle} from 'drizzle-orm/node-postgres';
import {Pool, type PoolConfig} from 'pg';
import * as schema from './schema.ts';

declare global {
  var _postgresPool: Pool | undefined;
}

const EXPECTED_IDLE_DISCONNECT_CODES = new Set([
  'ECONNRESET',
  'ECONNREFUSED',
  'EPIPE',
  'ETIMEDOUT',
  'ENOTFOUND',
  'EAI_AGAIN',
  '57P01', // admin_shutdown (e.g. Cloud SQL scale-to-zero)
  '57P02', // crash_shutdown
  '57P03', // cannot_connect_now
  '08000', // connection_exception
  '08001', // sqlclient_unable_to_establish_sqlconnection
  '08003', // connection_does_not_exist
  '08004', // sqlserver_rejected_establishment_of_sqlconnection
  '08006', // connection_failure
  '53300', // too_many_connections
]);

function unwrapErrorChain(err: unknown): Array<{code?: string; message?: string}> {
  const chain: Array<{code?: string; message?: string}> = [];
  let current: unknown = err;
  for (let depth = 0; depth < 4 && current && typeof current === 'object'; depth += 1) {
    const rec = current as {code?: unknown; message?: unknown; cause?: unknown};
    chain.push({
      code: typeof rec.code === 'string' ? rec.code : undefined,
      message: typeof rec.message === 'string' ? rec.message : undefined,
    });
    current = rec.cause;
  }
  return chain;
}

export function isTransientDbError(err: unknown): boolean {
  const chain = unwrapErrorChain(err);
  for (const item of chain) {
    if (item.code && EXPECTED_IDLE_DISCONNECT_CODES.has(item.code)) return true;
    const msg = item.message ?? '';
    if (
      msg.includes('Connection terminated unexpectedly') ||
      msg.includes('Connection terminated') ||
      msg.includes('terminating connection due to administrator command') ||
      msg.includes('Client has encountered a connection error') ||
      msg.includes('timeout exceeded when trying to connect') ||
      msg.includes('the database system is starting up') ||
      msg.includes('the database system is shutting down') ||
      msg.includes('sorry, too many clients already') ||
      msg.includes('ECONNRESET') ||
      msg.includes('EPIPE') ||
      msg.includes('ETIMEDOUT')
    ) {
      return true;
    }
  }
  return false;
}

function isExpectedIdleDisconnect(err: unknown): boolean {
  return isTransientDbError(err);
}

export function formatDbError(err: unknown): string {
  const chain = unwrapErrorChain(err);
  if (chain.length === 0) return String(err);
  const root = chain[chain.length - 1];
  const top = chain[0];
  const rootMsg = root?.message || '';
  const codePart = root?.code ? `[${root.code}] ` : '';
  if (chain.length > 1 && rootMsg && rootMsg !== top?.message) {
    return `${codePart}${rootMsg} (via ${top?.message || 'query error'})`;
  }
  return `${codePart}${top?.message || String(err)}`;
}

export async function withDbRetry<T>(
  operation: () => Promise<T>,
  options: {retries?: number; delayMs?: number} = {},
): Promise<T> {
  const maxRetries = options.retries ?? 3;
  const baseDelayMs = options.delayMs ?? 150;
  let lastError: unknown;
  for (let attempt = 0; attempt <= maxRetries; attempt += 1) {
    try {
      return await operation();
    } catch (err) {
      lastError = err;
      if (attempt >= maxRetries || !isTransientDbError(err)) {
        throw err;
      }
      const waitMs = Math.min(baseDelayMs * 2 ** attempt, 1200);
      await new Promise((resolve) => setTimeout(resolve, waitMs));
    }
  }
  throw lastError;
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
      keepAlive: true,
      keepAliveInitialDelayMillis: 10_000,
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
    keepAlive: true,
    keepAliveInitialDelayMillis: 10_000,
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
