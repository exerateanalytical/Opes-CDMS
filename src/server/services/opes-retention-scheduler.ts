/**
 * @module server/services/opes-retention-scheduler
 *
 * Automated retention expiration scan and cold-archive disposition engine.
 * Strictly protects every document with `legalHold = true` — those records
 * are NEVER archived or purged. Stamps completed batches with an Ed25519 TSA
 * certificate and records summaries in `notification_outbox` + chained audit log.
 */
import crypto from 'node:crypto';
import {and, eq, isNull, lt, desc} from 'drizzle-orm';
import {db} from '../../db/index.ts';
import {auditEvents, documentInstances} from '../../db/schema.ts';
import {appendChainedAuditEvent} from '../audit-chain.ts';
import {dispatchNativeNotification} from './opes-dispatch-service.ts';
import {issueTimestampToken} from './opes-tsa-service.ts';

export interface RetentionScanCandidate {
  id: number;
  uid: string;
  title: string;
  departmentCode: string;
  patientMrn: string;
  retentionUntil: string;
  dispositionStatus: string;
}

export interface RetentionScanResult {
  dryRun: boolean;
  scannedAt: string;
  eligibleCount: number;
  archivedCount: number;
  protectedByLegalHoldCount: number;
  tsaSerialNumber: string | null;
  batchDigest: string | null;
  candidates: RetentionScanCandidate[];
}

export async function runRetentionColdArchiveScan(input: {
  dryRun: boolean;
  actorEmail?: string;
  actorName?: string;
}): Promise<RetentionScanResult> {
  const now = new Date();
  const actorEmail = input.actorEmail || 'system-retention@opeshealthsystems.org';
  const actorName = input.actorName || 'OPES Retention Scheduler';

  // Count documents whose retention expired but are protected by an active Legal Hold
  const heldExpired = await db
    .select({id: documentInstances.id})
    .from(documentInstances)
    .where(
      and(
        eq(documentInstances.legalHold, true),
        lt(documentInstances.retentionUntil, now),
      ),
    )
    .limit(500);

  // Eligible documents: retention expired, NOT on legal hold, not already archived
  const eligible = await db
    .select({
      id: documentInstances.id,
      uid: documentInstances.uid,
      title: documentInstances.title,
      departmentCode: documentInstances.departmentCode,
      patientMrn: documentInstances.patientMrn,
      retentionUntil: documentInstances.retentionUntil,
      dispositionStatus: documentInstances.dispositionStatus,
      contentHash: documentInstances.contentHash,
    })
    .from(documentInstances)
    .where(
      and(
        eq(documentInstances.legalHold, false),
        isNull(documentInstances.archivedAt),
        lt(documentInstances.retentionUntil, now),
      ),
    )
    .limit(200);

  const candidates: RetentionScanCandidate[] = eligible.map((d) => ({
    id: d.id,
    uid: d.uid,
    title: d.title,
    departmentCode: d.departmentCode,
    patientMrn: d.patientMrn,
    retentionUntil: d.retentionUntil ? d.retentionUntil.toISOString() : '',
    dispositionStatus: d.dispositionStatus,
  }));

  if (input.dryRun || eligible.length === 0) {
    return {
      dryRun: input.dryRun,
      scannedAt: now.toISOString(),
      eligibleCount: eligible.length,
      archivedCount: 0,
      protectedByLegalHoldCount: heldExpired.length,
      tsaSerialNumber: null,
      batchDigest: null,
      candidates,
    };
  }

  let archivedCount = 0;
  for (const row of eligible) {
    // Double-check legalHold=false in the UPDATE predicate itself for safety
    const updated = await db
      .update(documentInstances)
      .set({
        archivedAt: now,
        dispositionStatus: 'COLD_ARCHIVED',
        updatedAt: now,
      })
      .where(
        and(
          eq(documentInstances.id, row.id),
          eq(documentInstances.legalHold, false),
        ),
      )
      .returning({id: documentInstances.id});
    archivedCount += updated.length;
  }

  const batchDigest = crypto
    .createHash('sha256')
    .update(
      JSON.stringify({
        scannedAt: now.toISOString(),
        archivedUids: eligible.map((e) => ({uid: e.uid, hash: e.contentHash})),
        protectedByLegalHoldCount: heldExpired.length,
      }),
    )
    .digest('hex');

  const batchRef = `RET-${now.getUTCFullYear()}-${crypto.randomBytes(3).toString('hex').toUpperCase()}`;
  const tsa = await issueTimestampToken({
    subjectType: 'RETENTION_ARCHIVE',
    subjectRef: batchRef,
    digestHex: batchDigest,
    issuedByEmail: actorEmail,
  });

  await appendChainedAuditEvent({
    action: 'RETENTION_COLD_ARCHIVE_BATCH',
    actorName,
    actorEmail,
    details: {
      batchRef,
      archivedCount,
      protectedByLegalHoldCount: heldExpired.length,
      tsaSerialNumber: tsa.serialNumber,
      batchDigest,
    },
  });

  await dispatchNativeNotification({
    channel: 'IN_APP',
    category: 'RETENTION',
    recipient: 'records-officers@facility',
    subject: `Retention Cold-Archive Batch ${batchRef} Completed`,
    body: `${archivedCount} expired record(s) transitioned to COLD_ARCHIVED (TSA ${tsa.serialNumber}). ${heldExpired.length} expired record(s) skipped due to active Legal Hold.`,
    referenceCode: batchRef,
    metadata: {archivedCount, protectedByLegalHoldCount: heldExpired.length, tsaSerialNumber: tsa.serialNumber},
  });

  return {
    dryRun: false,
    scannedAt: now.toISOString(),
    eligibleCount: eligible.length,
    archivedCount,
    protectedByLegalHoldCount: heldExpired.length,
    tsaSerialNumber: tsa.serialNumber,
    batchDigest,
    candidates,
  };
}

export async function listRetentionBatchHistory(limit = 20) {
  const rows = await db
    .select()
    .from(auditEvents)
    .where(eq(auditEvents.action, 'RETENTION_COLD_ARCHIVE_BATCH'))
    .orderBy(desc(auditEvents.createdAt))
    .limit(limit);
  return rows.map((r) => ({
    id: r.id,
    actorName: r.actorName,
    actorEmail: r.actorEmail,
    details: r.details,
    entryHash: r.entryHash,
    createdAt: r.createdAt.toISOString(),
  }));
}
