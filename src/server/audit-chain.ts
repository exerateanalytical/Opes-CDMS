import crypto from 'node:crypto';
import {asc, desc, eq, ne, sql} from 'drizzle-orm';
import {db} from '../db/index.ts';
import {auditEvents} from '../db/schema.ts';
import type {AuditChainVerification} from '../shared/types.ts';

const GENESIS_HASH = '0000000000000000000000000000000000000000000000000000000000000000';
const AUDIT_CHAIN_LOCK_ID = 7892341;

function stableSerialize(value: unknown): string {
  if (value === null || value === undefined) return 'null';
  if (typeof value !== 'object') return JSON.stringify(value);
  if (Array.isArray(value)) return `[${value.map((v) => (v === undefined ? 'null' : stableSerialize(v))).join(',')}]`;
  const rec = value as Record<string, unknown>;
  const keys = Object.keys(rec)
    .filter((k) => rec[k] !== undefined)
    .sort();
  return `{${keys.map((k) => `${JSON.stringify(k)}:${stableSerialize(rec[k])}`).join(',')}}`;
}

/**
 * Computes SHA-256 over immutable audit journal fields + previous entry hash.
 * Note: `documentId` is intentionally excluded from the hash preimage because
 * legitimate draft deletions trigger PostgreSQL ON DELETE SET NULL on the FK.
 */
export function computeAuditEntryHash(input: {
  prevHash: string;
  templateCode: string | null;
  action: string;
  actorName: string;
  actorEmail: string;
  details: Record<string, unknown>;
}): string {
  const payload = [
    input.prevHash || GENESIS_HASH,
    input.templateCode ?? '',
    input.action,
    input.actorName,
    input.actorEmail,
    stableSerialize(input.details ?? {}),
  ].join('|');
  return crypto.createHash('sha256').update(payload).digest('hex');
}

export async function appendChainedAuditEvent(input: {
  documentId?: number | null;
  templateCode?: string | null;
  action: string;
  actorName: string;
  actorEmail: string;
  details?: Record<string, unknown>;
}) {
  return db.transaction(async (tx) => {
    await tx.execute(sql`SELECT pg_advisory_xact_lock(${AUDIT_CHAIN_LOCK_ID})`);

    const latest = await tx
      .select({entryHash: auditEvents.entryHash})
      .from(auditEvents)
      .where(ne(auditEvents.entryHash, ''))
      .orderBy(desc(auditEvents.id))
      .limit(1);

    const prevHash = latest[0]?.entryHash || GENESIS_HASH;
    const details = input.details ?? {};
    const entryHash = computeAuditEntryHash({
      prevHash,
      templateCode: input.templateCode ?? null,
      action: input.action,
      actorName: input.actorName,
      actorEmail: input.actorEmail,
      details,
    });

    const [created] = await tx
      .insert(auditEvents)
      .values({
        documentId: input.documentId ?? null,
        templateCode: input.templateCode ?? null,
        action: input.action,
        actorName: input.actorName,
        actorEmail: input.actorEmail,
        details,
        prevHash,
        entryHash,
      })
      .returning();

    return created;
  });
}

export async function sealUnchainedAuditEvents(): Promise<{sealedCount: number; headHash: string}> {
  return db.transaction(async (tx) => {
    await tx.execute(sql`SELECT pg_advisory_xact_lock(${AUDIT_CHAIN_LOCK_ID})`);
    const rows = await tx.select().from(auditEvents).orderBy(asc(auditEvents.id));
    let prevHash = GENESIS_HASH;
    let sealedCount = 0;

    for (const row of rows) {
      const expected = computeAuditEntryHash({
        prevHash,
        templateCode: row.templateCode ?? null,
        action: row.action,
        actorName: row.actorName,
        actorEmail: row.actorEmail,
        details: (row.details as Record<string, unknown>) ?? {},
      });
      if (row.entryHash === expected && row.prevHash === prevHash) {
        prevHash = row.entryHash;
        continue;
      }
      await tx
        .update(auditEvents)
        .set({prevHash, entryHash: expected})
        .where(eq(auditEvents.id, row.id));
      prevHash = expected;
      sealedCount++;
    }

    return {sealedCount, headHash: prevHash};
  });
}

export async function verifyAuditHashChain(): Promise<AuditChainVerification> {
  const rows = await db.select().from(auditEvents).orderBy(asc(auditEvents.id));
  let expectedPrev = GENESIS_HASH;
  let chainedCount = 0;
  let unchainedLegacyCount = 0;
  let brokenAtEventId: number | null = null;
  let brokenReason: string | null = null;
  let headHash = GENESIS_HASH;

  for (const row of rows) {
    if (!row.entryHash) {
      unchainedLegacyCount++;
      continue;
    }
    chainedCount++;
    if (chainedCount > 1 && row.prevHash !== expectedPrev) {
      brokenAtEventId = row.id;
      brokenReason = `Chain discontinuity at event #${row.id}: previous hash pointer does not match prior entry.`;
      break;
    }
    const recomputed = computeAuditEntryHash({
      prevHash: row.prevHash || GENESIS_HASH,
      templateCode: row.templateCode ?? null,
      action: row.action,
      actorName: row.actorName,
      actorEmail: row.actorEmail,
      details: (row.details as Record<string, unknown>) ?? {},
    });
    if (recomputed !== row.entryHash) {
      brokenAtEventId = row.id;
      brokenReason = `Cryptographic hash mismatch at event #${row.id}: stored record fields were altered after logging.`;
      break;
    }
    expectedPrev = row.entryHash;
    headHash = row.entryHash;
  }

  return {
    valid: brokenAtEventId === null,
    totalChecked: rows.length,
    chainedCount,
    unchainedLegacyCount,
    brokenAtEventId,
    brokenReason,
    headHash,
    verifiedAt: new Date().toISOString(),
  };
}
