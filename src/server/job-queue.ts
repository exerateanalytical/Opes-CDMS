import crypto from 'node:crypto';
import {and, desc, eq, inArray} from 'drizzle-orm';
import {db, pool} from '../db/index.ts';
import {backgroundJobs} from '../db/schema.ts';
import {createBackupSnapshot, getCpanelOpsSettings} from './cpanel-ops-service.ts';
import {evaluateRoutingSlaAndRules, ingestFromWatchedFolder} from './enterprise-dms-repository.ts';
import {buildDhis2IdsrAggregate} from './clinical-cds-interop.ts';
import {ensureSeeded} from './seed.ts';

export type BackgroundJobType =
  | 'WATCHED_FOLDER_INGEST'
  | 'SLA_ESCALATION_SWEEP'
  | 'SCHEDULED_BACKUP'
  | 'DHIS2_SYNC';

export async function enqueueBackgroundJob(params: {
  jobType: BackgroundJobType;
  dedupKey?: string;
  payload?: Record<string, unknown>;
  delaySeconds?: number;
  maxAttempts?: number;
}) {
  const cleanDedup = (params.dedupKey || '').trim();
  if (cleanDedup) {
    const existing = await db
      .select({id: backgroundJobs.id, jobUid: backgroundJobs.jobUid, status: backgroundJobs.status})
      .from(backgroundJobs)
      .where(and(eq(backgroundJobs.dedupKey, cleanDedup), inArray(backgroundJobs.status, ['PENDING', 'RUNNING'])))
      .limit(1);
    if (existing.length > 0) {
      return {enqueued: false, existing: existing[0]};
    }
  }

  const jobUid = `JOB-${crypto.randomBytes(4).toString('hex').toUpperCase()}`;
  const runAt = new Date(Date.now() + Math.max(0, params.delaySeconds ?? 0) * 1000);
  const [created] = await db
    .insert(backgroundJobs)
    .values({
      jobUid,
      jobType: params.jobType,
      dedupKey: cleanDedup,
      payloadJson: params.payload ?? {},
      status: 'PENDING',
      maxAttempts: Math.max(1, params.maxAttempts ?? 5),
      runAt,
    })
    .returning();

  return {enqueued: true, job: created};
}

interface ClaimedJobRow {
  id: number;
  job_uid: string;
  job_type: string;
  payload_json: Record<string, unknown>;
  attempts: number;
  max_attempts: number;
}

export async function claimNextBackgroundJob(workerId: string): Promise<ClaimedJobRow | null> {
  const res = await pool.query<ClaimedJobRow>(
    `WITH next_job AS (
       SELECT id
       FROM background_jobs
       WHERE status = 'PENDING' AND run_at <= NOW()
       ORDER BY run_at ASC, id ASC
       FOR UPDATE SKIP LOCKED
       LIMIT 1
     )
     UPDATE background_jobs
     SET status = 'RUNNING',
         locked_by = $1,
         locked_at = NOW(),
         attempts = attempts + 1
     FROM next_job
     WHERE background_jobs.id = next_job.id
     RETURNING background_jobs.id, background_jobs.job_uid, background_jobs.job_type,
               background_jobs.payload_json, background_jobs.attempts, background_jobs.max_attempts`,
    [workerId],
  );
  return res.rows[0] ?? null;
}

export async function dispatchBackgroundJob(job: ClaimedJobRow): Promise<Record<string, unknown>> {
  await ensureSeeded();
  switch (job.job_type) {
    case 'WATCHED_FOLDER_INGEST': {
      const res = await ingestFromWatchedFolder({
        actorName: 'Durable Job Worker',
        actorEmail: 'worker@opeshealthsystems.org',
      });
      return {filesIngested: res.filesIngested};
    }
    case 'SLA_ESCALATION_SWEEP': {
      const res = await evaluateRoutingSlaAndRules({
        actorName: 'Durable Job Worker',
        actorEmail: 'worker@opeshealthsystems.org',
      });
      return {escalatedCount: res.escalatedCount};
    }
    case 'SCHEDULED_BACKUP': {
      const ops = await getCpanelOpsSettings();
      if (!ops.backupScheduleEnabled && job.payload_json?.['force'] !== true) {
        return {skipped: true, reason: 'backupScheduleEnabled=false'};
      }
      const snap = await createBackupSnapshot({
        triggerType: 'SCHEDULED',
        createdByEmail: 'worker@opeshealthsystems.org',
      });
      return {backupCode: snap.backupCode, sizeBytes: snap.sizeBytes};
    }
    case 'DHIS2_SYNC': {
      const payload = await buildDhis2IdsrAggregate();
      return {period: payload.period, dataValuesCount: payload.dataValues.length};
    }
    default:
      throw new Error(`Unsupported background job type: ${job.job_type}`);
  }
}

export async function processPendingJobBatch(workerId = `worker-${process.pid}`, maxBatch = 5) {
  let processed = 0;
  let succeeded = 0;
  let failed = 0;

  for (let i = 0; i < maxBatch; i++) {
    const job = await claimNextBackgroundJob(workerId);
    if (!job) break;
    processed++;
    try {
      const result = await dispatchBackgroundJob(job);
      await db
        .update(backgroundJobs)
        .set({
          status: 'COMPLETED',
          completedAt: new Date(),
          resultJson: result,
          lastError: '',
        })
        .where(eq(backgroundJobs.id, job.id));
      succeeded++;
    } catch (err) {
      const errMsg = err instanceof Error ? err.message : String(err);
      const shouldRetry = job.attempts < job.max_attempts;
      const backoffSec = Math.min(3600, Math.pow(2, job.attempts) * 15);
      await db
        .update(backgroundJobs)
        .set({
          status: shouldRetry ? 'PENDING' : 'FAILED',
          runAt: new Date(Date.now() + backoffSec * 1000),
          lastError: errMsg.slice(0, 500),
        })
        .where(eq(backgroundJobs.id, job.id));
      failed++;
    }
  }
  return {processed, succeeded, failed};
}

export async function listBackgroundJobs(limit = 50) {
  const rows = await db
    .select()
    .from(backgroundJobs)
    .orderBy(desc(backgroundJobs.createdAt))
    .limit(Math.min(Math.max(limit, 1), 200));

  return rows.map((r) => ({
    ...r,
    runAt: r.runAt.toISOString(),
    lockedAt: r.lockedAt?.toISOString() ?? null,
    completedAt: r.completedAt?.toISOString() ?? null,
    createdAt: r.createdAt.toISOString(),
  }));
}

export async function retryBackgroundJob(id: number) {
  const [updated] = await db
    .update(backgroundJobs)
    .set({status: 'PENDING', runAt: new Date(), lastError: '', attempts: 0})
    .where(eq(backgroundJobs.id, id))
    .returning();
  return updated ?? null;
}
