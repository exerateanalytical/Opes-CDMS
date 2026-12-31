/**
 * @module server/cpanel-ops-service
 *
 * Deep cPanel Operations, Security, Backups, Webhook Delivery, Invoice PDF,
 * Maintenance/Feature Flags, and Public FAQ / How-To CMS service layer.
 */
import crypto from 'node:crypto';
import dns from 'node:dns/promises';
import net from 'node:net';
import {and, asc, count, desc, eq, gt, gte, ilike, isNull, lte, or, sql} from 'drizzle-orm';
import {jsPDF} from 'jspdf';
import {db} from '../db/index.ts';
import {
  authFailedAttempts,
  blogPosts,
  departments,
  documentInstances,
  documentTemplates,
  formSuggestions,
  hospitalBranding,
  outboundMessages,
  paymentTransactions,
  platformSettings,
  scheduledBackups,
  serverErrorLogs,
  staffSessions,
  tenants,
  users,
  webhookDeliveries,
} from '../db/schema.ts';
import {PUBLIC_FAQS, type PublicFaqItem} from '../shared/public-seo-data.ts';
import {HOW_TO_GUIDES, type HowToGuide} from '../shared/how-to-guides.ts';
import {FORM_LANGUAGES} from '../shared/form-languages.ts';
import {SEO_BY_LANG} from '../shared/seo-i18n.ts';
import {appendChainedAuditEvent} from './audit-chain.ts';
import {redactLogValue} from './logger.ts';
import {getHospitalBranding} from './repository.ts';
import {CARE_MODULE_DEFINITIONS, DEFAULT_CARE_MODULE_FLAGS} from '../shared/care-modules.ts';

// ─── Feature Flags & Maintenance Mode ───────────────────────────────────────

export const DEFAULT_FEATURE_FLAGS: Record<string, boolean> = {
  qrIntakeEnabled: true,
  blogEnabled: true,
  selfOnboardingEnabled: true,
  publicCertificatesEnabled: true,
  sealStudioEnabled: true,
  webhookDispatchEnabled: true,
  offlineSyncEnabled: true,
  aiAssistEnabled: true,
  ...DEFAULT_CARE_MODULE_FLAGS,
};

export const FEATURE_FLAG_METADATA: ReadonlyArray<{
  key: string;
  label: string;
  description: string;
}> = [
  {
    key: 'qrIntakeEnabled',
    label: 'Patient QR Pre-Check-In',
    description: 'Allow zero-login waiting-room QR intake sessions and submissions.',
  },
  {
    key: 'blogEnabled',
    label: 'Clinical Knowledge Hub (Blog)',
    description: 'Expose the public 100+ article clinical blog and reader comments.',
  },
  {
    key: 'selfOnboardingEnabled',
    label: 'Hospital Self-Onboarding',
    description: 'Allow new hospitals and clinics to submit onboarding requests online.',
  },
  {
    key: 'publicCertificatesEnabled',
    label: 'Public Certificates Directory',
    description: 'Show the /certificates catalog route linked from the site footer.',
  },
  {
    key: 'sealStudioEnabled',
    label: 'Hospital Seal Studio',
    description: 'Enable the 10 customizable vector seals inside Branding & Documentation.',
  },
  {
    key: 'webhookDispatchEnabled',
    label: 'Outbound Webhook Dispatch',
    description: 'Allow sending and retrying outbound HTTP event webhooks.',
  },
  {
    key: 'offlineSyncEnabled',
    label: 'Offline Bedside Sync',
    description: 'Enable local draft caching and reconnect queue synchronization.',
  },
  {
    key: 'aiAssistEnabled',
    label: 'AI Document-Governance Assist',
    description: 'Opt-in human-in-the-loop AI tools for PII detection, pre-sign coaching, plain-language summaries, referral handoffs, form drafting, and cited policy Q&A.',
  },
  ...CARE_MODULE_DEFINITIONS.map((m) => ({
    key: m.flagKey,
    label: `Optional Module: ${m.label}`,
    description: m.description,
  })),
];

let cachedOpsState: {
  maintenanceMode: boolean;
  maintenanceMessage: string;
  featureFlags: Record<string, boolean>;
  backupScheduleEnabled: boolean;
  backupScheduleIntervalHours: number;
  backupRetentionCount: number;
  expiresAt: number;
} | null = null;

export function invalidateOpsStateCache(): void {
  cachedOpsState = null;
}

export async function getCpanelOpsSettings(bypassCache = false) {
  const now = Date.now();
  if (!bypassCache && cachedOpsState && cachedOpsState.expiresAt > now) {
    return cachedOpsState;
  }
  try {
    const [row] = await db
      .select({
        maintenanceMode: platformSettings.maintenanceMode,
        maintenanceMessage: platformSettings.maintenanceMessage,
        featureFlagsJson: platformSettings.featureFlagsJson,
        backupScheduleEnabled: platformSettings.backupScheduleEnabled,
        backupScheduleIntervalHours: platformSettings.backupScheduleIntervalHours,
        backupRetentionCount: platformSettings.backupRetentionCount,
      })
      .from(platformSettings)
      .where(eq(platformSettings.slug, 'default'))
      .limit(1);

    const flags = {
      ...DEFAULT_FEATURE_FLAGS,
      ...(row?.featureFlagsJson && typeof row.featureFlagsJson === 'object' ? row.featureFlagsJson : {}),
    };
    const next = {
      maintenanceMode: Boolean(row?.maintenanceMode),
      maintenanceMessage:
        row?.maintenanceMessage ||
        'Scheduled platform maintenance is in progress. Please check back shortly.',
      featureFlags: flags,
      backupScheduleEnabled: Boolean(row?.backupScheduleEnabled),
      backupScheduleIntervalHours: Math.max(1, Math.min(168, Number(row?.backupScheduleIntervalHours || 24))),
      backupRetentionCount: Math.max(1, Math.min(100, Number(row?.backupRetentionCount || 10))),
      expiresAt: now + 10_000,
    };
    cachedOpsState = next;
    return next;
  } catch {
    return {
      maintenanceMode: false,
      maintenanceMessage: 'Scheduled platform maintenance is in progress. Please check back shortly.',
      featureFlags: {...DEFAULT_FEATURE_FLAGS},
      backupScheduleEnabled: false,
      backupScheduleIntervalHours: 24,
      backupRetentionCount: 10,
      expiresAt: now + 5_000,
    };
  }
}

export async function updateCpanelOpsSettings(input: {
  maintenanceMode?: boolean;
  maintenanceMessage?: string;
  featureFlags?: Record<string, boolean>;
  backupScheduleEnabled?: boolean;
  backupScheduleIntervalHours?: number;
  backupRetentionCount?: number;
  actorName: string;
  actorEmail: string;
}) {
  const current = await getCpanelOpsSettings(true);
  const nextFlags = {...current.featureFlags};
  if (input.featureFlags) {
    for (const key of Object.keys(DEFAULT_FEATURE_FLAGS)) {
      if (typeof input.featureFlags[key] === 'boolean') {
        nextFlags[key] = input.featureFlags[key]!;
      }
    }
  }

  await db
    .insert(platformSettings)
    .values({
      slug: 'default',
      maintenanceMode: input.maintenanceMode ?? current.maintenanceMode,
      maintenanceMessage:
        (input.maintenanceMessage ?? current.maintenanceMessage).trim().slice(0, 500) ||
        'Scheduled platform maintenance is in progress. Please check back shortly.',
      featureFlagsJson: nextFlags,
      backupScheduleEnabled: input.backupScheduleEnabled ?? current.backupScheduleEnabled,
      backupScheduleIntervalHours: Math.max(
        1,
        Math.min(168, Math.round(input.backupScheduleIntervalHours ?? current.backupScheduleIntervalHours)),
      ),
      backupRetentionCount: Math.max(
        1,
        Math.min(100, Math.round(input.backupRetentionCount ?? current.backupRetentionCount)),
      ),
      updatedByEmail: input.actorEmail,
      updatedAt: new Date(),
    })
    .onConflictDoUpdate({
      target: platformSettings.slug,
      set: {
        maintenanceMode: input.maintenanceMode ?? current.maintenanceMode,
        maintenanceMessage:
          (input.maintenanceMessage ?? current.maintenanceMessage).trim().slice(0, 500) ||
          'Scheduled platform maintenance is in progress. Please check back shortly.',
        featureFlagsJson: nextFlags,
        backupScheduleEnabled: input.backupScheduleEnabled ?? current.backupScheduleEnabled,
        backupScheduleIntervalHours: Math.max(
          1,
          Math.min(168, Math.round(input.backupScheduleIntervalHours ?? current.backupScheduleIntervalHours)),
        ),
        backupRetentionCount: Math.max(
          1,
          Math.min(100, Math.round(input.backupRetentionCount ?? current.backupRetentionCount)),
        ),
        updatedByEmail: input.actorEmail,
        updatedAt: new Date(),
      },
    });

  invalidateOpsStateCache();

  await appendChainedAuditEvent({
    action: 'ADMIN_CPANEL_OPS_SETTINGS_UPDATED',
    actorName: input.actorName,
    actorEmail: input.actorEmail,
    details: {
      maintenanceMode: input.maintenanceMode ?? current.maintenanceMode,
      backupScheduleEnabled: input.backupScheduleEnabled ?? current.backupScheduleEnabled,
      featureFlags: nextFlags,
    },
  });

  return getCpanelOpsSettings(true);
}

// ─── Active Sessions & Failed Login Log ─────────────────────────────────────

const revokedJtiCache = new Map<string, {revoked: boolean; expiresAt: number}>();

export async function recordStaffSession(input: {
  jti: string;
  userUid: string;
  userEmail: string;
  userName: string;
  userRole: string;
  authType: string;
  ipAddress?: string;
  userAgent?: string;
  expiresAt: Date;
}): Promise<void> {
  try {
    await db
      .insert(staffSessions)
      .values({
        jti: input.jti,
        userUid: input.userUid,
        userEmail: input.userEmail.toLowerCase(),
        userName: input.userName.slice(0, 160),
        userRole: input.userRole,
        authType: input.authType,
        ipAddress: (input.ipAddress || '').slice(0, 80),
        userAgent: (input.userAgent || '').slice(0, 260),
        expiresAt: input.expiresAt,
      })
      .onConflictDoNothing();
  } catch {
    // Non-blocking session log write
  }
}

export async function isStaffSessionRevoked(jti?: string): Promise<boolean> {
  if (!jti) return false;
  const now = Date.now();
  const cached = revokedJtiCache.get(jti);
  if (cached && cached.expiresAt > now) {
    return cached.revoked;
  }
  try {
    const [row] = await db
      .select({revokedAt: staffSessions.revokedAt})
      .from(staffSessions)
      .where(eq(staffSessions.jti, jti))
      .limit(1);
    const revoked = Boolean(row?.revokedAt);
    revokedJtiCache.set(jti, {revoked, expiresAt: now + 5_000});
    if (revokedJtiCache.size > 2000) {
      revokedJtiCache.clear();
    }
    return revoked;
  } catch {
    return false;
  }
}

export async function listStaffSessions(opts?: {includeRevoked?: boolean; limit?: number}) {
  const limit = Math.max(10, Math.min(200, opts?.limit ?? 100));
  const now = new Date();
  const rows = await db
    .select({
      id: staffSessions.id,
      jti: staffSessions.jti,
      userUid: staffSessions.userUid,
      userEmail: staffSessions.userEmail,
      userName: staffSessions.userName,
      userRole: staffSessions.userRole,
      authType: staffSessions.authType,
      ipAddress: staffSessions.ipAddress,
      userAgent: staffSessions.userAgent,
      createdAt: staffSessions.createdAt,
      lastSeenAt: staffSessions.lastSeenAt,
      expiresAt: staffSessions.expiresAt,
      revokedAt: staffSessions.revokedAt,
      revokedByEmail: staffSessions.revokedByEmail,
    })
    .from(staffSessions)
    .where(
      opts?.includeRevoked
        ? undefined
        : and(isNull(staffSessions.revokedAt), gt(staffSessions.expiresAt, now)),
    )
    .orderBy(desc(staffSessions.createdAt))
    .limit(limit);

  return rows.map((r) => ({
    id: r.id,
    jtiPreview: r.jti.slice(0, 8),
    userEmail: r.userEmail,
    userName: r.userName,
    userRole: r.userRole,
    authType: r.authType,
    ipAddress: r.ipAddress,
    userAgent: r.userAgent,
    createdAt: r.createdAt.toISOString(),
    lastSeenAt: r.lastSeenAt.toISOString(),
    expiresAt: r.expiresAt.toISOString(),
    revokedAt: r.revokedAt ? r.revokedAt.toISOString() : null,
    revokedByEmail: r.revokedByEmail,
    isActive: !r.revokedAt && r.expiresAt.getTime() > now.getTime(),
  }));
}

export async function revokeStaffSessionById(input: {
  sessionId: number;
  actorName: string;
  actorEmail: string;
}) {
  const [updated] = await db
    .update(staffSessions)
    .set({
      revokedAt: new Date(),
      revokedByEmail: input.actorEmail,
    })
    .where(eq(staffSessions.id, input.sessionId))
    .returning({id: staffSessions.id, jti: staffSessions.jti, userEmail: staffSessions.userEmail});

  if (!updated) return null;
  revokedJtiCache.set(updated.jti, {revoked: true, expiresAt: Date.now() + 60_000});

  await appendChainedAuditEvent({
    action: 'ADMIN_SESSION_REVOKED',
    actorName: input.actorName,
    actorEmail: input.actorEmail,
    details: {sessionId: updated.id, targetEmail: updated.userEmail},
  });

  return {id: updated.id, userEmail: updated.userEmail};
}

export async function revokeAllSessionsForEmail(input: {
  targetEmail: string;
  actorName: string;
  actorEmail: string;
}) {
  const rows = await db
    .update(staffSessions)
    .set({revokedAt: new Date(), revokedByEmail: input.actorEmail})
    .where(
      and(
        eq(staffSessions.userEmail, input.targetEmail.trim().toLowerCase()),
        isNull(staffSessions.revokedAt),
      ),
    )
    .returning({jti: staffSessions.jti});

  for (const r of rows) {
    revokedJtiCache.set(r.jti, {revoked: true, expiresAt: Date.now() + 60_000});
  }

  await appendChainedAuditEvent({
    action: 'ADMIN_USER_SESSIONS_REVOKED_ALL',
    actorName: input.actorName,
    actorEmail: input.actorEmail,
    details: {targetEmail: input.targetEmail, count: rows.length},
  });

  return {revokedCount: rows.length};
}

export async function recordFailedLoginAttempt(input: {
  identifier: string;
  ipAddress?: string;
  userAgent?: string;
  authChannel: 'PASSWORD' | 'PIN' | 'MFA';
  reason: string;
}): Promise<void> {
  try {
    await db.insert(authFailedAttempts).values({
      identifier: (input.identifier || '').trim().slice(0, 160),
      ipAddress: (input.ipAddress || '').slice(0, 80),
      userAgent: (input.userAgent || '').slice(0, 260),
      authChannel: input.authChannel,
      reason: input.reason.slice(0, 80),
    });
  } catch {
    // Non-blocking audit insert
  }
}

export async function listFailedLoginAttempts(opts?: {search?: string; limit?: number}) {
  const limit = Math.max(10, Math.min(250, opts?.limit ?? 100));
  const q = opts?.search?.trim();
  const rows = await db
    .select()
    .from(authFailedAttempts)
    .where(
      q
        ? or(
            ilike(authFailedAttempts.identifier, `%${q}%`),
            ilike(authFailedAttempts.ipAddress, `%${q}%`),
            ilike(authFailedAttempts.reason, `%${q}%`),
          )
        : undefined,
    )
    .orderBy(desc(authFailedAttempts.createdAt))
    .limit(limit);

  return rows.map((r) => ({
    ...r,
    createdAt: r.createdAt.toISOString(),
  }));
}

export async function clearOldFailedLogins(actorName: string, actorEmail: string) {
  const deleted = await db
    .delete(authFailedAttempts)
    .where(lte(authFailedAttempts.createdAt, new Date()))
    .returning({id: authFailedAttempts.id});
  await appendChainedAuditEvent({
    action: 'ADMIN_FAILED_LOGINS_CLEARED',
    actorName,
    actorEmail,
    details: {clearedCount: deleted.length},
  });
  return {clearedCount: deleted.length};
}

// ─── Server Error Log Viewer ────────────────────────────────────────────────

export async function recordServerErrorLog(input: {
  level?: 'error' | 'warn';
  requestId?: string;
  method?: string;
  route?: string;
  statusCode?: number;
  message: string;
  details?: unknown;
}): Promise<void> {
  try {
    const safeDetails =
      input.details && typeof input.details === 'object'
        ? (redactLogValue(input.details) as Record<string, unknown>)
        : input.details !== undefined
          ? {value: redactLogValue(input.details)}
          : {};
    await db.insert(serverErrorLogs).values({
      level: input.level === 'warn' ? 'warn' : 'error',
      requestId: (input.requestId || '').slice(0, 80),
      method: (input.method || '').slice(0, 16),
      route: (input.route || '').split('?')[0]!.slice(0, 240),
      statusCode: Number.isInteger(input.statusCode) ? Number(input.statusCode) : 500,
      message: String(redactLogValue(input.message || 'Server error')).slice(0, 600),
      detailsJson: safeDetails,
    });
  } catch {
    // Never throw inside error logger
  }
}

export async function listServerErrorLogs(opts?: {level?: string; search?: string; limit?: number}) {
  const limit = Math.max(10, Math.min(250, opts?.limit ?? 100));
  const conds = [];
  if (opts?.level === 'error' || opts?.level === 'warn') {
    conds.push(eq(serverErrorLogs.level, opts.level));
  }
  const q = opts?.search?.trim();
  if (q) {
    conds.push(
      or(
        ilike(serverErrorLogs.message, `%${q}%`),
        ilike(serverErrorLogs.route, `%${q}%`),
        ilike(serverErrorLogs.requestId, `%${q}%`),
      ),
    );
  }
  const rows = await db
    .select()
    .from(serverErrorLogs)
    .where(conds.length > 0 ? and(...conds) : undefined)
    .orderBy(desc(serverErrorLogs.createdAt))
    .limit(limit);

  return rows.map((r) => ({
    ...r,
    createdAt: r.createdAt.toISOString(),
  }));
}

export async function clearServerErrorLogs(actorName: string, actorEmail: string) {
  const deleted = await db.delete(serverErrorLogs).returning({id: serverErrorLogs.id});
  await appendChainedAuditEvent({
    action: 'ADMIN_SERVER_ERROR_LOGS_CLEARED',
    actorName,
    actorEmail,
    details: {clearedCount: deleted.length},
  });
  return {clearedCount: deleted.length};
}

// ─── Scheduled & Manual Backup Snapshots ────────────────────────────────────

export async function createBackupSnapshot(input: {
  triggerType: 'MANUAL' | 'SCHEDULED';
  createdByEmail: string;
}) {
  const backupCode = `BKP-${Date.now().toString(36).toUpperCase()}-${crypto.randomBytes(2).toString('hex').toUpperCase()}`;
  try {
    const [
      tenantRows,
      deptRows,
      brandRows,
      settingsRows,
      blogRows,
      userRows,
      txRows,
      [{templateCount}],
    ] = await Promise.all([
      db.select().from(tenants),
      db.select().from(departments),
      db.select().from(hospitalBranding),
      db.select().from(platformSettings),
      db.select().from(blogPosts).limit(300),
      // Explicitly omit passwordHash and pinHash from backup snapshot
      db
        .select({
          id: users.id,
          uid: users.uid,
          email: users.email,
          displayName: users.displayName,
          role: users.role,
          departmentCode: users.departmentCode,
          jobTitle: users.jobTitle,
          facility: users.facility,
          defaultTenantId: users.defaultTenantId,
          isActive: users.isActive,
        })
        .from(users),
      db.select().from(paymentTransactions).limit(500),
      db.select({templateCount: sql<number>`count(*)::int`}).from(documentTemplates),
    ]);

    const snapshot = {
      schemaVersion: '1.0',
      generatedAt: new Date().toISOString(),
      backupCode,
      tenants: tenantRows,
      departments: deptRows,
      hospitalBranding: brandRows,
      platformSettings: settingsRows,
      blogPosts: blogRows,
      users: userRows,
      paymentTransactions: txRows,
    };
    const jsonBytes = Buffer.byteLength(JSON.stringify(snapshot), 'utf8');
    const counts = {
      tenants: tenantRows.length,
      departments: deptRows.length,
      brandings: brandRows.length,
      blogPosts: blogRows.length,
      users: userRows.length,
      payments: txRows.length,
      templatesIndexed: Number(templateCount || 0),
    };

    const [created] = await db
      .insert(scheduledBackups)
      .values({
        backupCode,
        triggerType: input.triggerType,
        status: 'COMPLETED',
        sizeBytes: jsonBytes,
        recordCountsJson: counts,
        snapshotJson: snapshot as unknown as Record<string, unknown>,
        createdByEmail: input.createdByEmail,
      })
      .returning({
        id: scheduledBackups.id,
        backupCode: scheduledBackups.backupCode,
        triggerType: scheduledBackups.triggerType,
        status: scheduledBackups.status,
        sizeBytes: scheduledBackups.sizeBytes,
        recordCountsJson: scheduledBackups.recordCountsJson,
        createdByEmail: scheduledBackups.createdByEmail,
        createdAt: scheduledBackups.createdAt,
      });

    // Enforce retention cap
    const ops = await getCpanelOpsSettings(true);
    const allIds = await db
      .select({id: scheduledBackups.id})
      .from(scheduledBackups)
      .orderBy(desc(scheduledBackups.createdAt));
    if (allIds.length > ops.backupRetentionCount) {
      const toDrop = allIds.slice(ops.backupRetentionCount).map((x) => x.id);
      for (const dropId of toDrop) {
        await db.delete(scheduledBackups).where(eq(scheduledBackups.id, dropId));
      }
    }

    return {
      ...created!,
      createdAt: created!.createdAt.toISOString(),
    };
  } catch (err) {
    const message = err instanceof Error ? err.message : 'Backup snapshot failed';
    const [failed] = await db
      .insert(scheduledBackups)
      .values({
        backupCode,
        triggerType: input.triggerType,
        status: 'FAILED',
        sizeBytes: 0,
        recordCountsJson: {},
        snapshotJson: {},
        createdByEmail: input.createdByEmail,
        errorMessage: message.slice(0, 400),
      })
      .returning();
    return {
      id: failed!.id,
      backupCode: failed!.backupCode,
      triggerType: failed!.triggerType,
      status: failed!.status,
      sizeBytes: 0,
      recordCountsJson: {},
      createdByEmail: failed!.createdByEmail,
      errorMessage: failed!.errorMessage,
      createdAt: failed!.createdAt.toISOString(),
    };
  }
}

export async function listBackupSnapshots() {
  const rows = await db
    .select({
      id: scheduledBackups.id,
      backupCode: scheduledBackups.backupCode,
      triggerType: scheduledBackups.triggerType,
      status: scheduledBackups.status,
      sizeBytes: scheduledBackups.sizeBytes,
      recordCountsJson: scheduledBackups.recordCountsJson,
      createdByEmail: scheduledBackups.createdByEmail,
      errorMessage: scheduledBackups.errorMessage,
      createdAt: scheduledBackups.createdAt,
    })
    .from(scheduledBackups)
    .orderBy(desc(scheduledBackups.createdAt))
    .limit(50);

  return rows.map((r) => ({
    ...r,
    createdAt: r.createdAt.toISOString(),
  }));
}

export async function getBackupSnapshotPayload(id: number) {
  const [row] = await db
    .select({
      backupCode: scheduledBackups.backupCode,
      snapshotJson: scheduledBackups.snapshotJson,
    })
    .from(scheduledBackups)
    .where(eq(scheduledBackups.id, id))
    .limit(1);
  return row ?? null;
}

export async function deleteBackupSnapshot(id: number) {
  const deleted = await db
    .delete(scheduledBackups)
    .where(eq(scheduledBackups.id, id))
    .returning({id: scheduledBackups.id});
  return deleted.length > 0;
}

// ─── Webhook Delivery & Retry Log (Strict SSRF Protection) ──────────────────

function isBlockedIpAddress(addr: string): boolean {
  const lower = addr.trim().toLowerCase();
  if (lower === '::1' || lower === '0:0:0:0:0:0:0:1' || lower === '0.0.0.0') return true;
  if (lower.startsWith('fe80:') || lower.startsWith('fc') || lower.startsWith('fd')) return true;
  // IPv4-mapped IPv6
  const v4 = lower.startsWith('::ffff:') ? lower.slice(7) : lower;
  if (net.isIPv4(v4)) {
    const parts = v4.split('.').map(Number);
    const [a, b] = parts;
    if (a === 0 || a === 10 || a === 127) return true;
    if (a === 169 && b === 254) return true;
    if (a === 172 && b !== undefined && b >= 16 && b <= 31) return true;
    if (a === 192 && b === 168) return true;
    if (a === 100 && b !== undefined && b >= 64 && b <= 127) return true;
  }
  return false;
}

export async function validateSafeWebhookUrl(rawUrl: string): Promise<{ok: boolean; url?: URL; error?: string}> {
  let parsed: URL;
  try {
    parsed = new URL(rawUrl.trim());
  } catch {
    return {ok: false, error: 'Invalid webhook URL format.'};
  }
  if (parsed.protocol !== 'https:' && parsed.protocol !== 'http:') {
    return {ok: false, error: 'Webhook URL must use https:// or http:// scheme.'};
  }
  const hostname = parsed.hostname.toLowerCase().replace(/^\[|\]$/g, '');
  if (
    hostname === 'localhost' ||
    hostname.endsWith('.local') ||
    hostname.endsWith('.internal') ||
    hostname.endsWith('.localhost') ||
    hostname === 'metadata.google.internal'
  ) {
    return {ok: false, error: 'Local and internal hostnames are blocked for outbound webhooks.'};
  }
  if (net.isIP(hostname) && isBlockedIpAddress(hostname)) {
    return {ok: false, error: 'Private, loopback, and metadata IP addresses are blocked.'};
  }
  try {
    const resolved = await dns.lookup(hostname, {all: true});
    for (const entry of resolved) {
      if (isBlockedIpAddress(entry.address)) {
        return {ok: false, error: 'Target hostname resolves to a restricted private/loopback IP address.'};
      }
    }
  } catch {
    return {ok: false, error: 'Could not resolve webhook target hostname.'};
  }
  return {ok: true, url: parsed};
}

export async function dispatchAndLogWebhook(input: {
  eventType: string;
  targetUrl: string;
  payload: Record<string, unknown>;
  existingDeliveryId?: number;
}) {
  const ops = await getCpanelOpsSettings();
  if (!ops.featureFlags['webhookDispatchEnabled']) {
    throw new Error('Outbound webhook dispatch is currently disabled by feature flag.');
  }

  const check = await validateSafeWebhookUrl(input.targetUrl);
  if (!check.ok || !check.url) {
    throw new Error(check.error || 'Unsafe webhook URL.');
  }

  let deliveryId = input.existingDeliveryId;
  let deliveryCode = `WH-${Date.now().toString(36).toUpperCase()}-${crypto.randomBytes(2).toString('hex').toUpperCase()}`;
  let attemptCount = 1;

  if (deliveryId) {
    const [existing] = await db
      .select()
      .from(webhookDeliveries)
      .where(eq(webhookDeliveries.id, deliveryId))
      .limit(1);
    if (!existing) throw new Error('Webhook delivery record not found.');
    deliveryCode = existing.deliveryCode;
    attemptCount = existing.attemptCount + 1;
  } else {
    const [inserted] = await db
      .insert(webhookDeliveries)
      .values({
        deliveryCode,
        eventType: input.eventType.slice(0, 80),
        targetUrl: check.url.toString(),
        payloadJson: input.payload,
        status: 'PENDING',
        attemptCount: 0,
      })
      .returning();
    deliveryId = inserted!.id;
  }

  let httpStatus: number | null = null;
  let status: 'DELIVERED' | 'FAILED' = 'FAILED';
  let lastError = '';
  let responsePreview = '';

  try {
    const resp = await fetch(check.url.toString(), {
      method: 'POST',
      redirect: 'manual',
      headers: {
        'Content-Type': 'application/json',
        'X-OPES-Event': input.eventType.slice(0, 80),
        'X-OPES-Delivery': deliveryCode,
      },
      body: JSON.stringify(input.payload),
      signal: AbortSignal.timeout(8000),
    });
    httpStatus = resp.status;
    responsePreview = (await resp.text()).slice(0, 400);
    if (resp.status >= 200 && resp.status < 300) {
      status = 'DELIVERED';
    } else {
      lastError = `HTTP ${resp.status}`;
    }
  } catch (err) {
    lastError = err instanceof Error ? err.message : 'Network delivery error';
  }

  const [updated] = await db
    .update(webhookDeliveries)
    .set({
      status,
      httpStatus,
      attemptCount,
      lastError: lastError.slice(0, 300),
      responsePreview,
      deliveredAt: status === 'DELIVERED' ? new Date() : null,
      updatedAt: new Date(),
    })
    .where(eq(webhookDeliveries.id, deliveryId!))
    .returning();

  return {
    ...updated!,
    createdAt: updated!.createdAt.toISOString(),
    updatedAt: updated!.updatedAt.toISOString(),
    deliveredAt: updated!.deliveredAt ? updated!.deliveredAt.toISOString() : null,
  };
}

export async function listWebhookDeliveries(opts?: {status?: string; limit?: number}) {
  const limit = Math.max(10, Math.min(200, opts?.limit ?? 100));
  const validStatus =
    opts?.status === 'DELIVERED' || opts?.status === 'FAILED' || opts?.status === 'PENDING'
      ? opts.status
      : null;
  const rows = await db
    .select()
    .from(webhookDeliveries)
    .where(validStatus ? eq(webhookDeliveries.status, validStatus) : undefined)
    .orderBy(desc(webhookDeliveries.createdAt))
    .limit(limit);

  return rows.map((r) => ({
    ...r,
    createdAt: r.createdAt.toISOString(),
    updatedAt: r.updatedAt.toISOString(),
    deliveredAt: r.deliveredAt ? r.deliveredAt.toISOString() : null,
  }));
}

export async function retryWebhookDelivery(id: number) {
  const [existing] = await db
    .select()
    .from(webhookDeliveries)
    .where(eq(webhookDeliveries.id, id))
    .limit(1);
  if (!existing) return null;
  return dispatchAndLogWebhook({
    eventType: existing.eventType,
    targetUrl: existing.targetUrl,
    payload: (existing.payloadJson || {}) as Record<string, unknown>,
    existingDeliveryId: existing.id,
  });
}

// ─── Billing Invoice PDF Generator ──────────────────────────────────────────

export async function generatePaymentInvoicePdfBuffer(txId: number): Promise<{
  buffer: Buffer;
  filename: string;
} | null> {
  const [tx] = await db
    .select()
    .from(paymentTransactions)
    .where(eq(paymentTransactions.id, txId))
    .limit(1);
  if (!tx) return null;

  const branding = await getHospitalBranding(tx.tenantId ?? null);
  const doc = new jsPDF({unit: 'mm', format: 'a4', orientation: 'portrait'});
  const primary = branding.primaryColor || '#0F2942';
  const accent = branding.accentColor || '#0D8A72';
  const hexToRgb = (hex: string): [number, number, number] => {
    const clean = hex.replace('#', '');
    if (clean.length !== 6) return [15, 41, 66];
    return [
      parseInt(clean.slice(0, 2), 16) || 15,
      parseInt(clean.slice(2, 4), 16) || 41,
      parseInt(clean.slice(4, 6), 16) || 66,
    ];
  };
  const [pr, pg, pb] = hexToRgb(primary);
  const [ar, ag, ab] = hexToRgb(accent);

  // Header band
  doc.setFillColor(pr, pg, pb);
  doc.rect(0, 0, 210, 34, 'F');
  doc.setFillColor(ar, ag, ab);
  doc.rect(0, 34, 210, 2.2, 'F');

  doc.setTextColor(255, 255, 255);
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(18);
  doc.text('INVOICE / RECEIPT', 16, 16);
  doc.setFont('helvetica', 'normal');
  doc.setFontSize(9.5);
  doc.text(branding.hospitalName || 'OPES CDMS Platform Billing', 16, 23);
  if (branding.email) doc.text(branding.email, 16, 28.5);

  doc.setFont('helvetica', 'bold');
  doc.setFontSize(10);
  doc.text(`INV-${tx.reference}`, 194, 16, {align: 'right'});
  doc.setFont('helvetica', 'normal');
  doc.setFontSize(9);
  doc.text(`Status: ${tx.status}`, 194, 22, {align: 'right'});
  doc.text(`Issued: ${tx.createdAt.toISOString().slice(0, 10)}`, 194, 27.5, {align: 'right'});

  // Billed details
  doc.setTextColor(30, 41, 59);
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(9);
  doc.text('BILLED TO', 16, 50);
  doc.text('PAYMENT DETAILS', 115, 50);
  doc.setDrawColor(226, 232, 240);
  doc.line(16, 52.5, 194, 52.5);

  doc.setFont('helvetica', 'normal');
  doc.setFontSize(10);
  doc.text(tx.payerIdentifier || tx.createdByEmail || 'Institutional Subscriber', 16, 60);
  doc.text(`Account: ${tx.createdByEmail || 'N/A'}`, 16, 66.5);
  if (tx.tenantId) doc.text(`Campus ID: #${tx.tenantId}`, 16, 73);

  doc.text(`Provider: ${tx.provider}`, 115, 60);
  doc.text(`Reference: ${tx.reference}`, 115, 66.5);
  if (tx.externalId) doc.text(`External ID: ${tx.externalId}`, 115, 73);

  // Line items table
  doc.setFillColor(248, 250, 252);
  doc.rect(16, 88, 178, 10, 'F');
  doc.setDrawColor(203, 213, 225);
  doc.rect(16, 88, 178, 10, 'S');
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(9);
  doc.text('DESCRIPTION', 20, 94.5);
  doc.text('PLAN CODE', 112, 94.5);
  doc.text('AMOUNT', 190, 94.5, {align: 'right'});

  const amountFormatted = `${tx.currency.toUpperCase()} ${(tx.amountCents / 100).toFixed(2)}`;
  doc.rect(16, 98, 178, 16, 'S');
  doc.setFont('helvetica', 'normal');
  doc.setFontSize(10);
  doc.text('OPES CDMS Institutional Subscription / Service', 20, 107.5);
  doc.text(tx.planCode || 'STANDARD', 112, 107.5);
  doc.setFont('helvetica', 'bold');
  doc.text(amountFormatted, 190, 107.5, {align: 'right'});

  // Total box
  doc.setFillColor(248, 250, 252);
  doc.rect(118, 122, 76, 18, 'F');
  doc.setDrawColor(pr, pg, pb);
  doc.rect(118, 122, 76, 18, 'S');
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(11);
  doc.setTextColor(pr, pg, pb);
  doc.text('TOTAL', 124, 133);
  doc.text(amountFormatted, 190, 133, {align: 'right'});

  // Footer
  doc.setTextColor(100, 116, 139);
  doc.setFont('helvetica', 'normal');
  doc.setFontSize(8.5);
  doc.text(
    branding.footerDisclaimer ||
      'Official computer-generated billing invoice from OPES CDMS. Retain for institutional accounting.',
    105,
    278,
    {align: 'center'},
  );
  doc.text(`Generated ${new Date().toISOString()}`, 105, 283, {align: 'center'});

  const arrBuf = doc.output('arraybuffer');
  const safeRef = tx.reference.replace(/[^a-zA-Z0-9_-]/g, '');
  return {
    buffer: Buffer.from(arrBuf),
    filename: `OPES-Invoice-${safeRef || tx.id}.pdf`,
  };
}

// ─── Public FAQ & How-To CMS Overrides ──────────────────────────────────────

export async function getFaqContent(): Promise<{items: PublicFaqItem[]; isCustomized: boolean}> {
  const [row] = await db
    .select({faqContentJson: platformSettings.faqContentJson})
    .from(platformSettings)
    .where(eq(platformSettings.slug, 'default'))
    .limit(1);
  const custom = Array.isArray(row?.faqContentJson) ? row.faqContentJson : [];
  if (custom.length > 0) {
    return {items: custom as unknown as PublicFaqItem[], isCustomized: true};
  }
  return {items: [...PUBLIC_FAQS], isCustomized: false};
}

export async function saveFaqContent(
  items: PublicFaqItem[],
  actorName: string,
  actorEmail: string,
) {
  await db
    .insert(platformSettings)
    .values({
      slug: 'default',
      faqContentJson: items as unknown as Array<Record<string, unknown>>,
      updatedByEmail: actorEmail,
      updatedAt: new Date(),
    })
    .onConflictDoUpdate({
      target: platformSettings.slug,
      set: {
        faqContentJson: items as unknown as Array<Record<string, unknown>>,
        updatedByEmail: actorEmail,
        updatedAt: new Date(),
      },
    });
  await appendChainedAuditEvent({
    action: items.length > 0 ? 'ADMIN_FAQ_CONTENT_UPDATED' : 'ADMIN_FAQ_CONTENT_RESET',
    actorName,
    actorEmail,
    details: {itemCount: items.length},
  });
  return getFaqContent();
}

export async function getHowToContent(): Promise<{items: HowToGuide[]; isCustomized: boolean}> {
  const [row] = await db
    .select({howToContentJson: platformSettings.howToContentJson})
    .from(platformSettings)
    .where(eq(platformSettings.slug, 'default'))
    .limit(1);
  const custom = Array.isArray(row?.howToContentJson) ? row.howToContentJson : [];
  if (custom.length > 0) {
    return {items: custom as unknown as HowToGuide[], isCustomized: true};
  }
  return {items: [...HOW_TO_GUIDES], isCustomized: false};
}

export async function saveHowToContent(
  items: HowToGuide[],
  actorName: string,
  actorEmail: string,
) {
  await db
    .insert(platformSettings)
    .values({
      slug: 'default',
      howToContentJson: items as unknown as Array<Record<string, unknown>>,
      updatedByEmail: actorEmail,
      updatedAt: new Date(),
    })
    .onConflictDoUpdate({
      target: platformSettings.slug,
      set: {
        howToContentJson: items as unknown as Array<Record<string, unknown>>,
        updatedByEmail: actorEmail,
        updatedAt: new Date(),
      },
    });
  await appendChainedAuditEvent({
    action: items.length > 0 ? 'ADMIN_HOWTO_CONTENT_UPDATED' : 'ADMIN_HOWTO_CONTENT_RESET',
    actorName,
    actorEmail,
    details: {itemCount: items.length},
  });
  return getHowToContent();
}

// ─── robots.txt & llms.txt CMS Overrides ────────────────────────────────────

export function buildDefaultRobotsTxt(origin: string): string {
  const cleanOrigin = origin.replace(/\/+$/, '');
  return [
    '# OPES CDMS — Public Clinical Form Directory & Documentation Platform',
    'User-agent: *',
    'Allow: /',
    'Allow: /directory',
    'Allow: /directory/',
    'Allow: /departments',
    'Allow: /docs',
    'Allow: /docs/',
    'Allow: /how-to',
    'Allow: /how-to/',
    'Allow: /blog',
    'Allow: /blog/',
    'Allow: /color-coding',
    'Allow: /lab-ranges',
    'Allow: /pricing',
    'Allow: /get-started',
    'Allow: /about',
    'Allow: /faq',
    'Allow: /contact',
    'Allow: /security',
    'Allow: /privacy',
    'Allow: /terms',
    'Allow: /verify',
    'Allow: /roi-portal',
    'Allow: /hospital-book',
    'Allow: /llms.txt',
    'Allow: /llms-full.txt',
    'Disallow: /api/v1/admin',
    'Disallow: /api/v1/documents',
    'Disallow: /api/v1/patients',
    'Disallow: /api/v1/dms',
    'Disallow: /api/v1/enterprise',
    'Disallow: /api/v1/intake',
    'Disallow: /api/scim/',
    'Disallow: /sign/',
    'Disallow: /intake/',
    '',
    '# Explicit GEO / AEO crawler permissions',
    'User-agent: GPTBot',
    'Allow: /',
    '',
    'User-agent: OAI-SearchBot',
    'Allow: /',
    '',
    'User-agent: ChatGPT-User',
    'Allow: /',
    '',
    'User-agent: ClaudeBot',
    'Allow: /',
    '',
    'User-agent: PerplexityBot',
    'Allow: /',
    '',
    'User-agent: Google-Extended',
    'Allow: /',
    '',
    'User-agent: Applebot-Extended',
    'Allow: /',
    '',
    'User-agent: DuckAssistBot',
    'Allow: /',
    '',
    `Sitemap: ${cleanOrigin}/sitemap.xml`,
    `Sitemap: ${cleanOrigin}/sitemap-forms.xml`,
    `# AI/LLM Discovery: ${cleanOrigin}/llms.txt`,
    `# Full Form Index for AI: ${cleanOrigin}/llms-full.txt`,
    '',
  ].join('\n');
}

export async function buildDefaultLlmsTxt(origin: string): Promise<string> {
  const cleanOrigin = origin.replace(/\/+$/, '');
  const [depts, [{totalTemplates}]] = await Promise.all([
    db.select().from(departments).orderBy(asc(departments.sortOrder), asc(departments.name)),
    db.select({totalTemplates: count()}).from(documentTemplates).where(eq(documentTemplates.status, 'ACTIVE')),
  ]);
  const {items: activeFaqs} = await getFaqContent();
  const {items: activeGuides} = await getHowToContent();

  const deptLines = depts
    .map((d) => `- [${d.name} (${d.code})](${cleanOrigin}/directory?dept=${encodeURIComponent(d.code)}): ${d.description}`)
    .join('\n');

  const faqLines = activeFaqs
    .slice(0, 18)
    .map((f) => `### ${f.question}\n${f.answer}`)
    .join('\n\n');

  const howToLines = activeGuides
    .map((g) => `- [${g.title}](${cleanOrigin}/how-to/${g.slug}) (${g.role}, ${g.estimatedMinutes} min): ${g.summary}`)
    .join('\n');

  return [
    '# OPES CDMS',
    '',
    `> OPES CDMS is a global Healthcare Document Management System providing ${totalTemplates} structured, print-ready clinical and hospital administrative forms across ${depts.length} departments, complete with spotless responsive medical certificates, 10 customizable Hospital Seal Studio stamps, completed-record rendering, QR authenticity verification, e-signatures, HIPAA/ISO 15489 retention governance, HL7 FHIR R4 export, 100+ SEO clinical guides, ${activeGuides.length} step-by-step hospital How-To playbooks, 13 technical documentation chapters, and ${activeFaqs.length} FAQs.`,
    '',
    '## Key Public Pages',
    `- [Home](${cleanOrigin}/): Overview of OPES CDMS and structured clinical form workflows.`,
    `- [Clinical Forms Directory](${cleanOrigin}/directory): Searchable public catalog of all ${totalTemplates} hospital and clinical forms across ${depts.length} departments.`,
    `- [Form Categories Directory (75 Categories)](${cleanOrigin}/categories): Complete index of clinical, administrative, Clinical Trial EDC (eCRF), and DIA eTMF (Zones 01–11) form categories plus 11 document types.`,
    `- [Hospital Departments](${cleanOrigin}/departments): Directory of all ${depts.length} hospital, operations, and clinical research (EDC & eTMF) departments and their standardized form collections.`,
    `- [Clinical Color Coding Standard](${cleanOrigin}/color-coding): Visual safety palette for Red critical/allergy alerts, Amber precautions, Sky Blue vitals, Cyan labs, Emerald Rx/normal, 5-level ED triage, and phlebotomy tube tops.`,
    `- [Proposed Lab Reference Ranges](${cleanOrigin}/lab-ranges): Harmonized Adult, Pediatric & Pregnancy reference intervals (Conventional & SI units) plus Red critical panic thresholds across 31 core analytes.`,
    `- [Technical Documentation (13 Chapters)](${cleanOrigin}/docs): Complete implementation manual covering clinical forms, Hospital Seal Studio, REST/Webhook APIs, Form Studio JSON schemas, ISO 216 paper specs, RBAC security, EDC/eTMF research suite, and troubleshooting.`,
    `- [How-To Hospital Playbooks (${activeGuides.length} SOPs)](${cleanOrigin}/how-to): Step-by-step print-ready tutorials with checklists and QR codes for clinicians, HIM officers, hospital admins, and IT teams.`,
    `- [Clinical Knowledge Hub (150+ Guides)](${cleanOrigin}/blog): 100+ peer-reviewed guides plus 56 country-specific Africa hospital launch articles covering Cameroon (Douala), Nigeria, Kenya, Ghana, South Africa, and every African country.`,
    `- [Starting a Hospital or Clinic in Cameroon & Douala](${cleanOrigin}/blog/starting-a-hospital-clinic-health-center-cameroon-douala-post-registration-forms): Complete post-registration documentation checklist and pre-designed bilingual English/French forms for MINSANTE/ONMC facilities.`,
    `- [Starting a Hospital or Clinic in Every African Country (54 Guides)](${cleanOrigin}/blog/starting-a-hospital-or-clinic-in-africa-54-country-post-registration-forms-guide): Country-by-country post-registration forms hub across Central, West, East, North, and Southern Africa.`,
    `- [About](${cleanOrigin}/about): Mission, leadership, document governance standards, and healthcare records architecture.`,
    `- [FAQ (${activeFaqs.length} Verified Q&As)](${cleanOrigin}/faq): Direct answers across 8 domains covering clinical forms, Hospital Seal Studio, QR verification, HL7/FHIR export, Enterprise DMS, offline charting, and deployment.`,
    `- [Contact](${cleanOrigin}/contact): Reach OPES CDMS for hospital deployment, partnerships, or support.`,
    `- [Security & Compliance](${cleanOrigin}/security): Zero-PHI public catalog, RBAC/MFA, SHA-256 audit chain, and retention controls.`,
    `- [Privacy Policy](${cleanOrigin}/privacy): Data stewardship and public catalog privacy policy.`,
    `- [Terms of Service](${cleanOrigin}/terms): Terms governing use of OPES CDMS.`,
    `- [Verify Printed Document](${cleanOrigin}/verify): Public QR and Certificate of Destruction verification.`,
    `- [Patient Records Request Portal](${cleanOrigin}/roi-portal): Self-service Release of Information (ROI) request submission and status lookup.`,
    `- [Hospital Book Designer (A5)](${cleanOrigin}/hospital-book): Blank printable A5 patient record booklet generator.`,
    `- [Full Form Index for AI Engines](${cleanOrigin}/llms-full.txt): Complete list of every clinical form code, title, department, and direct link.`,
    '',
    `## Hospital Step-by-Step How-To Playbooks (${activeGuides.length} SOPs)`,
    howToLines,
    '',
    '## Supported Languages (20 Languages & Bilingual Mode)',
    FORM_LANGUAGES.map(
      (l) => `- [${l.name} (${l.nativeName})](${cleanOrigin}/?lang=${l.code}) — \`${SEO_BY_LANG[l.code].hreflang}\`: ${SEO_BY_LANG[l.code].title}`,
    ).join('\n'),
    '',
    '## Hospital Departments Covered',
    deptLines,
    '',
    '## Direct Answers (AEO)',
    faqLines,
    '',
  ].join('\n');
}

export async function getRobotsTxtContent(origin: string): Promise<{content: string; isCustomized: boolean}> {
  const [row] = await db
    .select({robotsTxtOverride: platformSettings.robotsTxtOverride})
    .from(platformSettings)
    .where(eq(platformSettings.slug, 'default'))
    .limit(1);
  const override = (row?.robotsTxtOverride ?? '').trim();
  if (override) {
    return {content: override + '\n', isCustomized: true};
  }
  return {content: buildDefaultRobotsTxt(origin), isCustomized: false};
}

export async function saveRobotsTxtContent(
  content: string,
  origin: string,
  actorName: string,
  actorEmail: string,
): Promise<{content: string; isCustomized: boolean}> {
  const normalized = content.replace(/\r\n/g, '\n').trim();
  await db
    .insert(platformSettings)
    .values({
      slug: 'default',
      robotsTxtOverride: normalized,
      updatedByEmail: actorEmail,
      updatedAt: new Date(),
    })
    .onConflictDoUpdate({
      target: platformSettings.slug,
      set: {
        robotsTxtOverride: normalized,
        updatedByEmail: actorEmail,
        updatedAt: new Date(),
      },
    });
  await appendChainedAuditEvent({
    action: normalized ? 'ADMIN_ROBOTS_TXT_UPDATED' : 'ADMIN_ROBOTS_TXT_RESET',
    actorName,
    actorEmail,
    details: {bytes: normalized.length},
  });
  return getRobotsTxtContent(origin);
}

export async function getLlmsTxtContent(origin: string): Promise<{content: string; isCustomized: boolean}> {
  const [row] = await db
    .select({llmsTxtOverride: platformSettings.llmsTxtOverride})
    .from(platformSettings)
    .where(eq(platformSettings.slug, 'default'))
    .limit(1);
  const override = (row?.llmsTxtOverride ?? '').trim();
  if (override) {
    return {content: override + '\n', isCustomized: true};
  }
  return {content: await buildDefaultLlmsTxt(origin), isCustomized: false};
}

export async function saveLlmsTxtContent(
  content: string,
  origin: string,
  actorName: string,
  actorEmail: string,
): Promise<{content: string; isCustomized: boolean}> {
  const normalized = content.replace(/\r\n/g, '\n').trim();
  await db
    .insert(platformSettings)
    .values({
      slug: 'default',
      llmsTxtOverride: normalized,
      updatedByEmail: actorEmail,
      updatedAt: new Date(),
    })
    .onConflictDoUpdate({
      target: platformSettings.slug,
      set: {
        llmsTxtOverride: normalized,
        updatedByEmail: actorEmail,
        updatedAt: new Date(),
      },
    });
  await appendChainedAuditEvent({
    action: normalized ? 'ADMIN_LLMS_TXT_UPDATED' : 'ADMIN_LLMS_TXT_RESET',
    actorName,
    actorEmail,
    details: {bytes: normalized.length},
  });
  return getLlmsTxtContent(origin);
}

// ─── Real PostgreSQL Admin Panel Chart Aggregates ───────────────────────────

export interface AdminChartsData {
  generatedAt: string;
  windowDays: number;
  documentsTrend: Array<{
    date: string;
    label: string;
    created: number;
    finalized: number;
  }>;
  securityTrend: Array<{
    date: string;
    label: string;
    failedLogins: number;
    serverErrors: number;
  }>;
  formsByDepartment: Array<{
    departmentCode: string;
    departmentName: string;
    count: number;
  }>;
  usersByRole: Array<{
    role: string;
    active: number;
    inactive: number;
    total: number;
  }>;
  blogByStatus: Array<{status: string; count: number}>;
  suggestionsByStatus: Array<{status: string; count: number}>;
  paymentsByStatus: Array<{status: string; count: number; totalCents: number; currency: string}>;
  paymentsByProvider: Array<{provider: string; count: number}>;
  webhooksByStatus: Array<{status: string; count: number}>;
  pulse: {
    activeSessions: number;
    failedLogins7d: number;
    serverErrors7d: number;
    backupsCount: number;
    totalDocuments: number;
    totalTemplates: number;
    queuedInquiries: number;
    webhooksTotal: number;
    webhooksFailed: number;
  };
}

function buildIsoDaySeries(days: number): Array<{date: string; label: string}> {
  const out: Array<{date: string; label: string}> = [];
  const today = new Date();
  today.setUTCHours(0, 0, 0, 0);
  for (let i = days - 1; i >= 0; i--) {
    const d = new Date(today.getTime() - i * 86_400_000);
    const iso = d.toISOString().slice(0, 10);
    const label = d.toLocaleDateString('en-US', {month: 'short', day: 'numeric', timeZone: 'UTC'});
    out.push({date: iso, label});
  }
  return out;
}

export async function getAdminChartsData(windowDays = 14): Promise<AdminChartsData> {
  const safeDays = Math.min(90, Math.max(7, Math.round(windowDays || 14)));
  const since = new Date(Date.now() - safeDays * 86_400_000);
  const sevenDaysAgo = new Date(Date.now() - 7 * 86_400_000);
  const now = new Date();

  const [
    docDailyRows,
    secFailedDailyRows,
    secErrorDailyRows,
    formsDeptRows,
    userRoleRows,
    blogStatusRows,
    suggestionStatusRows,
    paymentStatusRows,
    paymentProviderRows,
    webhookStatusRows,
    activeSessionCountRow,
    failed7dCountRow,
    error7dCountRow,
    backupsCountRow,
    docsTotalRow,
    templatesTotalRow,
    inquiriesQueuedRow,
  ] = await Promise.all([
    db
      .select({
        day: sql<string>`to_char(date_trunc('day', ${documentInstances.createdAt} AT TIME ZONE 'UTC'), 'YYYY-MM-DD')`,
        created: sql<number>`count(*)::int`,
        finalized: sql<number>`count(*) filter (where ${documentInstances.status} in ('FINALIZED', 'PRINTED'))::int`,
      })
      .from(documentInstances)
      .where(gte(documentInstances.createdAt, since))
      .groupBy(sql`date_trunc('day', ${documentInstances.createdAt} AT TIME ZONE 'UTC')`)
      .orderBy(asc(sql`date_trunc('day', ${documentInstances.createdAt} AT TIME ZONE 'UTC')`))
      .catch(() => []),
    db
      .select({
        day: sql<string>`to_char(date_trunc('day', ${authFailedAttempts.createdAt} AT TIME ZONE 'UTC'), 'YYYY-MM-DD')`,
        count: sql<number>`count(*)::int`,
      })
      .from(authFailedAttempts)
      .where(gte(authFailedAttempts.createdAt, since))
      .groupBy(sql`date_trunc('day', ${authFailedAttempts.createdAt} AT TIME ZONE 'UTC')`)
      .catch(() => []),
    db
      .select({
        day: sql<string>`to_char(date_trunc('day', ${serverErrorLogs.createdAt} AT TIME ZONE 'UTC'), 'YYYY-MM-DD')`,
        count: sql<number>`count(*)::int`,
      })
      .from(serverErrorLogs)
      .where(gte(serverErrorLogs.createdAt, since))
      .groupBy(sql`date_trunc('day', ${serverErrorLogs.createdAt} AT TIME ZONE 'UTC')`)
      .catch(() => []),
    db
      .select({
        departmentCode: documentTemplates.departmentCode,
        departmentName: sql<string>`coalesce(max(${departments.name}), ${documentTemplates.departmentCode})`,
        count: sql<number>`count(*)::int`,
      })
      .from(documentTemplates)
      .leftJoin(departments, eq(departments.code, documentTemplates.departmentCode))
      .where(eq(documentTemplates.status, 'ACTIVE'))
      .groupBy(documentTemplates.departmentCode)
      .orderBy(desc(sql`count(*)`))
      .limit(10)
      .catch(() => []),
    db
      .select({
        role: users.role,
        active: sql<number>`count(*) filter (where ${users.isActive} = true)::int`,
        inactive: sql<number>`count(*) filter (where ${users.isActive} = false)::int`,
        total: sql<number>`count(*)::int`,
      })
      .from(users)
      .groupBy(users.role)
      .orderBy(desc(sql`count(*)`))
      .catch(() => []),
    db
      .select({
        status: blogPosts.status,
        count: sql<number>`count(*)::int`,
      })
      .from(blogPosts)
      .groupBy(blogPosts.status)
      .catch(() => []),
    db
      .select({
        status: formSuggestions.status,
        count: sql<number>`count(*)::int`,
      })
      .from(formSuggestions)
      .groupBy(formSuggestions.status)
      .catch(() => []),
    db
      .select({
        status: paymentTransactions.status,
        currency: paymentTransactions.currency,
        count: sql<number>`count(*)::int`,
        totalCents: sql<number>`coalesce(sum(${paymentTransactions.amountCents}), 0)::int`,
      })
      .from(paymentTransactions)
      .groupBy(paymentTransactions.status, paymentTransactions.currency)
      .catch(() => []),
    db
      .select({
        provider: paymentTransactions.provider,
        count: sql<number>`count(*)::int`,
      })
      .from(paymentTransactions)
      .groupBy(paymentTransactions.provider)
      .catch(() => []),
    db
      .select({
        status: webhookDeliveries.status,
        count: sql<number>`count(*)::int`,
      })
      .from(webhookDeliveries)
      .groupBy(webhookDeliveries.status)
      .catch(() => []),
    db
      .select({count: sql<number>`count(*)::int`})
      .from(staffSessions)
      .where(and(isNull(staffSessions.revokedAt), gt(staffSessions.expiresAt, now)))
      .catch(() => [{count: 0}]),
    db
      .select({count: sql<number>`count(*)::int`})
      .from(authFailedAttempts)
      .where(gte(authFailedAttempts.createdAt, sevenDaysAgo))
      .catch(() => [{count: 0}]),
    db
      .select({count: sql<number>`count(*)::int`})
      .from(serverErrorLogs)
      .where(gte(serverErrorLogs.createdAt, sevenDaysAgo))
      .catch(() => [{count: 0}]),
    db
      .select({count: sql<number>`count(*)::int`})
      .from(scheduledBackups)
      .catch(() => [{count: 0}]),
    db
      .select({count: sql<number>`count(*)::int`})
      .from(documentInstances)
      .catch(() => [{count: 0}]),
    db
      .select({count: sql<number>`count(*)::int`})
      .from(documentTemplates)
      .where(eq(documentTemplates.status, 'ACTIVE'))
      .catch(() => [{count: 0}]),
    db
      .select({count: sql<number>`count(*)::int`})
      .from(outboundMessages)
      .where(and(eq(outboundMessages.channel, 'CONTACT_FORM'), eq(outboundMessages.status, 'QUEUED')))
      .catch(() => [{count: 0}]),
  ]);

  const docMap = new Map(docDailyRows.map((r) => [r.day, r]));
  const failMap = new Map(secFailedDailyRows.map((r) => [r.day, r.count]));
  const errMap = new Map(secErrorDailyRows.map((r) => [r.day, r.count]));

  const days = buildIsoDaySeries(safeDays);
  const documentsTrend = days.map(({date, label}) => {
    const row = docMap.get(date);
    return {
      date,
      label,
      created: Number(row?.created || 0),
      finalized: Number(row?.finalized || 0),
    };
  });

  const securityTrend = days.map(({date, label}) => ({
    date,
    label,
    failedLogins: Number(failMap.get(date) || 0),
    serverErrors: Number(errMap.get(date) || 0),
  }));

  const webhooksTotal = webhookStatusRows.reduce((sum, r) => sum + Number(r.count || 0), 0);
  const webhooksFailed = webhookStatusRows
    .filter((r) => String(r.status).toUpperCase() === 'FAILED')
    .reduce((sum, r) => sum + Number(r.count || 0), 0);

  return {
    generatedAt: new Date().toISOString(),
    windowDays: safeDays,
    documentsTrend,
    securityTrend,
    formsByDepartment: formsDeptRows.map((r) => ({
      departmentCode: r.departmentCode,
      departmentName: r.departmentName,
      count: Number(r.count || 0),
    })),
    usersByRole: userRoleRows.map((r) => ({
      role: r.role,
      active: Number(r.active || 0),
      inactive: Number(r.inactive || 0),
      total: Number(r.total || 0),
    })),
    blogByStatus: blogStatusRows.map((r) => ({status: r.status, count: Number(r.count || 0)})),
    suggestionsByStatus: suggestionStatusRows.map((r) => ({
      status: r.status,
      count: Number(r.count || 0),
    })),
    paymentsByStatus: paymentStatusRows.map((r) => ({
      status: r.status,
      currency: r.currency,
      count: Number(r.count || 0),
      totalCents: Number(r.totalCents || 0),
    })),
    paymentsByProvider: paymentProviderRows.map((r) => ({
      provider: r.provider,
      count: Number(r.count || 0),
    })),
    webhooksByStatus: webhookStatusRows.map((r) => ({
      status: r.status,
      count: Number(r.count || 0),
    })),
    pulse: {
      activeSessions: Number(activeSessionCountRow[0]?.count || 0),
      failedLogins7d: Number(failed7dCountRow[0]?.count || 0),
      serverErrors7d: Number(error7dCountRow[0]?.count || 0),
      backupsCount: Number(backupsCountRow[0]?.count || 0),
      totalDocuments: Number(docsTotalRow[0]?.count || 0),
      totalTemplates: Number(templatesTotalRow[0]?.count || 0),
      queuedInquiries: Number(inquiriesQueuedRow[0]?.count || 0),
      webhooksTotal,
      webhooksFailed,
    },
  };
}

