/**
 * @module server/services/distributed-lock
 *
 * PostgreSQL session-level advisory locks (`pg_try_advisory_lock`) ensuring
 * background daemons (SLA sweeps, watched-folder polling, retention cold-archive,
 * executive digests, and backups) execute on only ONE Node replica at a time
 * in multi-instance production deployments.
 */
import crypto from 'node:crypto';
import {pool} from '../../db/index.ts';

function lockNameToKey(lockName: string): string {
  // Signed 63-bit integer derived deterministically from SHA-256 of lockName
  const buf = crypto.createHash('sha256').update(`opes:${lockName}`).digest();
  const hi = buf.readInt32BE(0) & 0x7fffffff;
  const lo = buf.readUInt32BE(4);
  return ((BigInt(hi) << 32n) | BigInt(lo)).toString();
}

export async function withAdvisoryLock<T>(
  lockName: string,
  fn: () => Promise<T>,
): Promise<{acquired: boolean; result?: T}> {
  const key = lockNameToKey(lockName);
  const client = await pool.connect();
  let acquired = false;
  try {
    const res = await client.query<{locked: boolean}>(
      'SELECT pg_try_advisory_lock($1::bigint) AS locked',
      [key],
    );
    acquired = Boolean(res.rows[0]?.locked);
    if (!acquired) {
      return {acquired: false};
    }
    const result = await fn();
    return {acquired: true, result};
  } finally {
    if (acquired) {
      await client.query('SELECT pg_advisory_unlock($1::bigint)', [key]).catch(() => {});
    }
    client.release();
  }
}
