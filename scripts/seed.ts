import 'dotenv/config';
import {pool} from '../src/db/index.ts';
import {ensureSeeded} from '../src/server/seed.ts';
import {ensurePlatformDefaultsSeeded} from '../src/server/admin-platform-service.ts';

async function main() {
  console.log('[OPES CDMS] Running idempotent database seed...');
  await ensureSeeded();
  await ensurePlatformDefaultsSeeded();
  console.log('[OPES CDMS] Seed completed cleanly (31 departments, 1,560 templates, branding, institutions, settings, starter blog posts).');
  await pool.end();
}

main().catch(async (err) => {
  console.error('[OPES CDMS] Seed failed:', err);
  await pool.end().catch(() => {});
  process.exit(1);
});
