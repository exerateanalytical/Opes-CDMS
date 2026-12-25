import {drizzle} from 'drizzle-orm/node-postgres';
import {Pool, type PoolConfig} from 'pg';
import * as schema from './schema.ts';

declare global {
  var _postgresPool: Pool | undefined;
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

  if (connectionString) {
    return {
      connectionString,
      ...(sslConfig ? {ssl: sslConfig} : {}),
      max: Number(process.env['SQL_POOL_MAX'] ?? 15) || 15,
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
    max: Number(process.env['SQL_POOL_MAX'] ?? 15) || 15,
    connectionTimeoutMillis: 15000,
  };
}

export const createPool = () => {
  if (!global._postgresPool) {
    global._postgresPool = new Pool(buildPoolConfig());

    global._postgresPool.on('error', (err) => {
      console.error('Unexpected error on idle SQL pool client:', err);
    });
  }
  return global._postgresPool;
};

export const pool = createPool();
export const db = drizzle(pool, {schema});
