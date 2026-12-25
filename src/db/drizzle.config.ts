import {defineConfig} from 'drizzle-kit';
import * as dotenv from 'dotenv';

dotenv.config();

const databaseUrl = process.env['DATABASE_URL']?.trim();
const sqlHost = process.env['SQL_HOST'] ?? process.env['PGHOST'];
const sqlDbName = process.env['SQL_DB_NAME'] ?? process.env['PGDATABASE'];
const user = process.env['SQL_ADMIN_USER'] ?? process.env['SQL_USER'] ?? process.env['PGUSER'];
const password =
  process.env['SQL_ADMIN_PASSWORD'] ?? process.env['SQL_PASSWORD'] ?? process.env['PGPASSWORD'];
const portRaw = process.env['SQL_PORT'] ?? process.env['PGPORT'];
const port = portRaw ? Number(portRaw) : 5432;
const ssl =
  process.env['SQL_SSL'] === 'true' || process.env['PGSSLMODE'] === 'require'
    ? {rejectUnauthorized: process.env['SQL_SSL_REJECT_UNAUTHORIZED'] !== 'false'}
    : false;

if (!databaseUrl) {
  if (!sqlHost) throw new Error('DATABASE_URL or SQL_HOST must be set in environment variables.');
  if (!sqlDbName) throw new Error('DATABASE_URL or SQL_DB_NAME must be set in environment variables.');
  if (!user) throw new Error('DATABASE_URL or SQL_ADMIN_USER / SQL_USER must be set in environment variables.');
  if (!password) {
    throw new Error('DATABASE_URL or SQL_ADMIN_PASSWORD / SQL_PASSWORD must be set in environment variables.');
  }
}

export default defineConfig({
  schema: './src/db/schema.ts',
  out: './drizzle',
  dialect: 'postgresql',
  schemaFilter: ['public'],
  dbCredentials: databaseUrl
    ? {
        url: databaseUrl,
      }
    : {
        host: sqlHost!,
        port: Number.isFinite(port) && port > 0 ? port : 5432,
        user: user!,
        password: password!,
        database: sqlDbName!,
        ssl,
      },
  verbose: true,
});
