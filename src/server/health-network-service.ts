import crypto from 'node:crypto';
import {and, desc, eq, inArray, or, sql} from 'drizzle-orm';
import {db} from '../db/index.ts';
import {
  documentInstances,
  documentTemplates,
  healthNetworkConfigs,
  healthNetworkSyncQueue,
  patients,
} from '../db/schema.ts';
import type {DocumentInstance, DocumentTemplate} from '../shared/types.ts';
import {appendChainedAuditEvent} from './audit-chain.ts';
import {buildFhirBundle} from './interoperability.ts';
import {getHospitalBranding} from './repository.ts';

const CONFIG_SLUG = 'opes-health-network';
const DEFAULT_BASE_URL = 'https://opeshealthnetwork.com';
const DEFAULT_PUSH_PATH = '/api/v1/fhir/bundle';

export interface HealthNetworkConfigSummary {
  enabled: boolean;
  baseUrl: string;
  pushPath: string;
  hasApiKey: boolean;
  apiKeyLast4: string;
  autoPushOnFinalize: boolean;
  environment: 'SANDBOX' | 'PRODUCTION';
  facilityNetworkId: string;
  lastTestedAt: string | null;
  lastStatus: string;
  lastError: string;
  updatedByEmail: string;
  updatedAt: string | null;
}

export interface HealthNetworkActor {
  name: string;
  email: string;
  role?: string;
}

function isPrivateOrBlockedHost(hostname: string): boolean {
  const lower = hostname.trim().toLowerCase().replace(/^\[|\]$/g, '');
  if (!lower) return true;
  if (lower === 'localhost' || lower.endsWith('.localhost') || lower.endsWith('.local') || lower.endsWith('.internal')) return true;
  if (lower === '::1' || lower === '0:0:0:0:0:0:0:1' || lower.startsWith('fe80:') || lower.startsWith('fc') || lower.startsWith('fd')) {
    return true;
  }
  const normalized = lower.startsWith('::ffff:') ? lower.slice(7) : lower;
  const ipv4Match = /^(\d{1,3})\.(\d{1,3})\.(\d{1,3})\.(\d{1,3})$/.exec(normalized);
  if (ipv4Match) {
    const a = Number(ipv4Match[1]);
    const b = Number(ipv4Match[2]);
    if (a === 0 || a === 10 || a === 127) return true;
    if (a === 169 && b === 254) return true;
    if (a === 172 && b >= 16 && b <= 31) return true;
    if (a === 192 && b === 168) return true;
    if (a === 100 && b >= 64 && b <= 127) return true;
  }
  return false;
}

export function validateEndpointUrl(baseUrlRaw: string, pushPathRaw: string): {baseUrl: string; pushPath: string; fullUrl: string} {
  const trimmedBase = (baseUrlRaw || DEFAULT_BASE_URL).trim().replace(/\/+$/, '');
  let parsed: URL;
  try {
    parsed = new URL(trimmedBase);
  } catch {
    throw new Error('Base URL must be a valid HTTPS URL (e.g. https://opeshealthnetwork.com).');
  }
  if (parsed.protocol !== 'https:') {
    throw new Error('Only HTTPS endpoints are allowed for OPES Health Network clinical transfers.');
  }
  if (parsed.username || parsed.password) {
    throw new Error('Credentials must not be embedded in the endpoint URL.');
  }
  if (isPrivateOrBlockedHost(parsed.hostname)) {
    throw new Error('Private, loopback, or local metadata hostnames are not permitted.');
  }

  let cleanPath = (pushPathRaw || DEFAULT_PUSH_PATH).trim();
  if (!cleanPath.startsWith('/')) cleanPath = `/${cleanPath}`;
  if (cleanPath.includes('://') || cleanPath.includes('..') || /\s/.test(cleanPath)) {
    throw new Error('Push path must be a relative API path such as /api/v1/fhir/bundle.');
  }
  const normalizedBase = `${parsed.protocol}//${parsed.host}`;
  return {baseUrl: normalizedBase, pushPath: cleanPath, fullUrl: `${normalizedBase}${cleanPath}`};
}

function safeErrorText(err: unknown): string {
  const raw = err instanceof Error ? err.message : String(err ?? 'Unknown error');
  return raw.replace(/Bearer\s+[A-Za-z0-9._~+/=-]+/gi, 'Bearer [REDACTED]').slice(0, 320);
}

async function getRawConfig() {
  const [row] = await db
    .select()
    .from(healthNetworkConfigs)
    .where(eq(healthNetworkConfigs.slug, CONFIG_SLUG))
    .limit(1);
  return row ?? null;
}

export async function getHealthNetworkConfigSummary(): Promise<HealthNetworkConfigSummary> {
  const row = await getRawConfig();
  if (!row) {
    return {
      enabled: false,
      baseUrl: DEFAULT_BASE_URL,
      pushPath: DEFAULT_PUSH_PATH,
      hasApiKey: false,
      apiKeyLast4: '',
      autoPushOnFinalize: true,
      environment: 'SANDBOX',
      facilityNetworkId: '',
      lastTestedAt: null,
      lastStatus: 'UNCONFIGURED',
      lastError: '',
      updatedByEmail: '',
      updatedAt: null,
    };
  }
  return {
    enabled: row.enabled,
    baseUrl: row.baseUrl || DEFAULT_BASE_URL,
    pushPath: row.pushPath || DEFAULT_PUSH_PATH,
    hasApiKey: Boolean(row.apiKey && row.apiKey.trim().length > 0),
    apiKeyLast4: row.apiKeyLast4 || '',
    autoPushOnFinalize: row.autoPushOnFinalize,
    environment: row.environment === 'PRODUCTION' ? 'PRODUCTION' : 'SANDBOX',
    facilityNetworkId: row.facilityNetworkId || '',
    lastTestedAt: row.lastTestedAt ? row.lastTestedAt.toISOString() : null,
    lastStatus: row.lastStatus || 'UNCONFIGURED',
    lastError: row.lastError || '',
    updatedByEmail: row.updatedByEmail || '',
    updatedAt: row.updatedAt ? row.updatedAt.toISOString() : null,
  };
}

export async function saveHealthNetworkConfig(
  input: {
    enabled: boolean;
    baseUrl: string;
    pushPath: string;
    apiKey?: string;
    clearApiKey?: boolean;
    autoPushOnFinalize: boolean;
    environment: 'SANDBOX' | 'PRODUCTION';
    facilityNetworkId?: string;
  },
  actor: HealthNetworkActor,
): Promise<HealthNetworkConfigSummary> {
  const validated = validateEndpointUrl(input.baseUrl, input.pushPath);
  const existing = await getRawConfig();
  let nextApiKey = existing?.apiKey ?? '';
  let nextLast4 = existing?.apiKeyLast4 ?? '';

  if (input.clearApiKey) {
    nextApiKey = '';
    nextLast4 = '';
  } else if (typeof input.apiKey === 'string' && input.apiKey.trim().length > 0) {
    nextApiKey = input.apiKey.trim();
    nextLast4 = nextApiKey.slice(-4);
  }

  const nextStatus = !input.enabled
    ? 'DISABLED'
    : !nextApiKey
      ? 'AWAITING_API_KEY'
      : existing?.lastStatus === 'CONNECTED'
        ? 'CONNECTED'
        : 'CONFIGURED';

  await db
    .insert(healthNetworkConfigs)
    .values({
      slug: CONFIG_SLUG,
      enabled: input.enabled,
      baseUrl: validated.baseUrl,
      pushPath: validated.pushPath,
      apiKey: nextApiKey,
      apiKeyLast4: nextLast4,
      autoPushOnFinalize: input.autoPushOnFinalize,
      environment: input.environment,
      facilityNetworkId: (input.facilityNetworkId ?? '').trim().slice(0, 120),
      lastStatus: nextStatus,
      updatedByEmail: actor.email,
      updatedAt: new Date(),
    })
    .onConflictDoUpdate({
      target: healthNetworkConfigs.slug,
      set: {
        enabled: input.enabled,
        baseUrl: validated.baseUrl,
        pushPath: validated.pushPath,
        apiKey: nextApiKey,
        apiKeyLast4: nextLast4,
        autoPushOnFinalize: input.autoPushOnFinalize,
        environment: input.environment,
        facilityNetworkId: (input.facilityNetworkId ?? '').trim().slice(0, 120),
        lastStatus: nextStatus,
        updatedByEmail: actor.email,
        updatedAt: new Date(),
      },
    });

  await appendChainedAuditEvent({
    action: 'HEALTH_NETWORK_CONFIG_UPDATED',
    actorName: actor.name,
    actorEmail: actor.email,
    details: {
      enabled: input.enabled,
      baseUrl: validated.baseUrl,
      pushPath: validated.pushPath,
      environment: input.environment,
      autoPushOnFinalize: input.autoPushOnFinalize,
      hasApiKey: Boolean(nextApiKey),
    },
  }).catch(() => undefined);

  return getHealthNetworkConfigSummary();
}

export async function testHealthNetworkConnection(actor: HealthNetworkActor): Promise<{
  ok: boolean;
  status: string;
  httpStatus: number | null;
  message: string;
  testedAt: string;
}> {
  const cfg = await getRawConfig();
  const baseUrl = cfg?.baseUrl || DEFAULT_BASE_URL;
  const pushPath = cfg?.pushPath || DEFAULT_PUSH_PATH;
  const apiKey = cfg?.apiKey || '';
  const testedAt = new Date();

  let validated;
  try {
    validated = validateEndpointUrl(baseUrl, pushPath);
  } catch (err) {
    const message = safeErrorText(err);
    await db
      .update(healthNetworkConfigs)
      .set({lastTestedAt: testedAt, lastStatus: 'ERROR', lastError: message, updatedAt: testedAt})
      .where(eq(healthNetworkConfigs.slug, CONFIG_SLUG));
    return {ok: false, status: 'ERROR', httpStatus: null, message, testedAt: testedAt.toISOString()};
  }

  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), 8000);
  try {
    const headers: Record<string, string> = {
      Accept: 'application/json, application/fhir+json',
      'X-OPES-Ping': '1',
      'X-OPES-Environment': cfg?.environment || 'SANDBOX',
    };
    if (apiKey) headers['Authorization'] = `Bearer ${apiKey}`;
    if (cfg?.facilityNetworkId) headers['X-OPES-Facility-Id'] = cfg.facilityNetworkId;

    const response = await fetch(validated.fullUrl, {
      method: 'HEAD',
      redirect: 'error',
      headers,
      signal: controller.signal,
    });
    const reachable = response.status < 500;
    const statusLabel = response.ok
      ? 'CONNECTED'
      : response.status === 401 || response.status === 403
        ? 'AUTH_REQUIRED'
        : response.status === 404 || response.status === 405
          ? 'REACHABLE'
          : 'ERROR';
    const message = response.ok
      ? `Endpoint responded HTTP ${response.status} and is ready to receive FHIR R4 bundles.`
      : response.status === 401 || response.status === 403
        ? `Host reachable (HTTP ${response.status}), but API key authentication was rejected.`
        : response.status === 404 || response.status === 405
          ? `Host reachable (HTTP ${response.status}). Confirm the exact FHIR ingest path with opeshealthnetwork.com.`
          : `Endpoint returned HTTP ${response.status}.`;

    await db
      .insert(healthNetworkConfigs)
      .values({
        slug: CONFIG_SLUG,
        baseUrl: validated.baseUrl,
        pushPath: validated.pushPath,
        lastTestedAt: testedAt,
        lastStatus: statusLabel,
        lastError: response.ok ? '' : message,
        updatedByEmail: actor.email,
        updatedAt: testedAt,
      })
      .onConflictDoUpdate({
        target: healthNetworkConfigs.slug,
        set: {
          lastTestedAt: testedAt,
          lastStatus: statusLabel,
          lastError: response.ok ? '' : message,
          updatedAt: testedAt,
        },
      });

    await appendChainedAuditEvent({
      action: 'HEALTH_NETWORK_CONNECTION_TESTED',
      actorName: actor.name,
      actorEmail: actor.email,
      details: {url: validated.fullUrl, httpStatus: response.status, status: statusLabel},
    }).catch(() => undefined);

    return {
      ok: reachable && response.status !== 401 && response.status !== 403,
      status: statusLabel,
      httpStatus: response.status,
      message,
      testedAt: testedAt.toISOString(),
    };
  } catch (err) {
    const message = safeErrorText(err);
    await db
      .insert(healthNetworkConfigs)
      .values({
        slug: CONFIG_SLUG,
        baseUrl: validated.baseUrl,
        pushPath: validated.pushPath,
        lastTestedAt: testedAt,
        lastStatus: 'UNREACHABLE',
        lastError: message,
        updatedByEmail: actor.email,
        updatedAt: testedAt,
      })
      .onConflictDoUpdate({
        target: healthNetworkConfigs.slug,
        set: {
          lastTestedAt: testedAt,
          lastStatus: 'UNREACHABLE',
          lastError: message,
          updatedAt: testedAt,
        },
      });
    return {
      ok: false,
      status: 'UNREACHABLE',
      httpStatus: null,
      message: `Unable to reach ${validated.fullUrl}: ${message}`,
      testedAt: testedAt.toISOString(),
    };
  } finally {
    clearTimeout(timer);
  }
}

export async function dispatchSyncItem(syncId: number): Promise<{
  status: string;
  httpStatus: number | null;
  lastError: string;
  remoteRef: string;
}> {
  const [item] = await db
    .select()
    .from(healthNetworkSyncQueue)
    .where(eq(healthNetworkSyncQueue.id, syncId))
    .limit(1);
  if (!item) {
    throw new Error('Sync queue entry not found.');
  }
  const cfg = await getRawConfig();
  if (!cfg || !cfg.enabled) {
    await db
      .update(healthNetworkSyncQueue)
      .set({
        status: 'PENDING',
        lastError: 'Integration is currently paused. Enable OPES Health Network in Admin to send queued bundles.',
        updatedAt: new Date(),
      })
      .where(eq(healthNetworkSyncQueue.id, syncId));
    return {
      status: 'PENDING',
      httpStatus: null,
      lastError: 'Integration disabled — queued for later delivery.',
      remoteRef: '',
    };
  }
  if (!cfg.apiKey.trim()) {
    await db
      .update(healthNetworkSyncQueue)
      .set({
        status: 'PENDING',
        lastError: 'API key not configured yet. Add your opeshealthnetwork.com API key in Admin to flush.',
        updatedAt: new Date(),
      })
      .where(eq(healthNetworkSyncQueue.id, syncId));
    return {
      status: 'PENDING',
      httpStatus: null,
      lastError: 'API key not configured — queued safely.',
      remoteRef: '',
    };
  }

  let validated;
  try {
    validated = validateEndpointUrl(cfg.baseUrl, cfg.pushPath);
  } catch (err) {
    const message = safeErrorText(err);
    await db
      .update(healthNetworkSyncQueue)
      .set({
        status: 'FAILED',
        attempts: item.attempts + 1,
        lastError: message,
        updatedAt: new Date(),
      })
      .where(eq(healthNetworkSyncQueue.id, syncId));
    return {status: 'FAILED', httpStatus: null, lastError: message, remoteRef: ''};
  }

  const bodyStr = JSON.stringify(item.payloadJson);
  const signature = crypto
    .createHmac('sha256', cfg.apiKey)
    .update(bodyStr)
    .digest('hex');
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), 10000);
  try {
    const res = await fetch(validated.fullUrl, {
      method: 'POST',
      redirect: 'error',
      headers: {
        'Content-Type': 'application/fhir+json',
        Accept: 'application/json, application/fhir+json',
        Authorization: `Bearer ${cfg.apiKey}`,
        'X-OPES-Event': 'fhir.bundle.finalized',
        'X-OPES-Signature-256': `sha256=${signature}`,
        'X-OPES-Sync-UID': item.syncUid,
        'X-OPES-Health-ID': item.opesHealthId,
        'X-OPES-Environment': cfg.environment,
        ...(cfg.facilityNetworkId ? {'X-OPES-Facility-Id': cfg.facilityNetworkId} : {}),
      },
      body: bodyStr,
      signal: controller.signal,
    });
    const text = await res.text().catch(() => '');
    let remoteRef = '';
    try {
      const json = JSON.parse(text) as {id?: string; reference?: string; receiptId?: string};
      remoteRef = String(json.id || json.receiptId || json.reference || '').slice(0, 120);
    } catch {
      remoteRef = '';
    }
    if (res.ok) {
      await db
        .update(healthNetworkSyncQueue)
        .set({
          status: 'SENT',
          attempts: item.attempts + 1,
          httpStatus: res.status,
          lastError: '',
          remoteRef: remoteRef || item.syncUid,
          sentAt: new Date(),
          updatedAt: new Date(),
        })
        .where(eq(healthNetworkSyncQueue.id, syncId));
      return {status: 'SENT', httpStatus: res.status, lastError: '', remoteRef: remoteRef || item.syncUid};
    }
    const errText = `HTTP ${res.status}: ${text.slice(0, 200) || res.statusText}`;
    await db
      .update(healthNetworkSyncQueue)
      .set({
        status: 'FAILED',
        attempts: item.attempts + 1,
        httpStatus: res.status,
        lastError: errText,
        updatedAt: new Date(),
      })
      .where(eq(healthNetworkSyncQueue.id, syncId));
    return {status: 'FAILED', httpStatus: res.status, lastError: errText, remoteRef: ''};
  } catch (err) {
    const message = safeErrorText(err);
    await db
      .update(healthNetworkSyncQueue)
      .set({
        status: 'FAILED',
        attempts: item.attempts + 1,
        httpStatus: null,
        lastError: message,
        updatedAt: new Date(),
      })
      .where(eq(healthNetworkSyncQueue.id, syncId));
    return {status: 'FAILED', httpStatus: null, lastError: message, remoteRef: ''};
  } finally {
    clearTimeout(timer);
  }
}

export async function queueFhirPushForDocument(
  documentId: number,
  actor: HealthNetworkActor,
  options?: {manual?: boolean},
): Promise<{queued: boolean; reason?: string; syncItem?: typeof healthNetworkSyncQueue.$inferSelect}> {
  const cfg = await getRawConfig();
  if (!options?.manual && (!cfg || !cfg.enabled || !cfg.autoPushOnFinalize)) {
    return {queued: false, reason: 'auto_push_disabled'};
  }

  const [docRow] = await db
    .select()
    .from(documentInstances)
    .where(eq(documentInstances.id, documentId))
    .limit(1);
  if (!docRow) {
    return {queued: false, reason: 'document_not_found'};
  }
  if (docRow.status !== 'FINALIZED') {
    return {queued: false, reason: 'only_finalized_documents_pushed'};
  }
  const cleanMrn = (docRow.patientMrn || '').trim().toUpperCase();
  if (!cleanMrn) {
    return {queued: false, reason: 'missing_patient_mrn'};
  }

  const [patientRow] = await db
    .select()
    .from(patients)
    .where(eq(patients.mrn, cleanMrn))
    .limit(1);
  if (!patientRow || !patientRow.opesHealthId.trim()) {
    return {queued: false, reason: 'missing_opes_health_id'};
  }
  if (!patientRow.healthIdConsent) {
    return {queued: false, reason: 'patient_consent_required'};
  }

  const [tplRow] = await db
    .select()
    .from(documentTemplates)
    .where(eq(documentTemplates.id, docRow.templateId))
    .limit(1);
  if (!tplRow) {
    return {queued: false, reason: 'template_not_found'};
  }

  const branding = await getHospitalBranding();
  const docForFhir: DocumentInstance = {
    ...docRow,
    status: docRow.status as DocumentInstance['status'],
    documentType: docRow.documentType as DocumentInstance['documentType'],
    workflowStage: docRow.workflowStage as DocumentInstance['workflowStage'],
    approvalMeta: (docRow.approvalMeta ?? undefined) as DocumentInstance['approvalMeta'],
    tags: Array.isArray(docRow.tags) ? (docRow.tags as string[]) : undefined,
    formData: (docRow.formData ?? {}) as Record<string, unknown>,
    createdAt: docRow.createdAt.toISOString(),
    updatedAt: docRow.updatedAt.toISOString(),
    lockedAt: docRow.lockedAt ? docRow.lockedAt.toISOString() : null,
    cosignedAt: docRow.cosignedAt ? docRow.cosignedAt.toISOString() : null,
    voidedAt: docRow.voidedAt ? docRow.voidedAt.toISOString() : null,
    legalHoldAt: docRow.legalHoldAt ? docRow.legalHoldAt.toISOString() : null,
    retentionUntil: docRow.retentionUntil ? docRow.retentionUntil.toISOString() : null,
    archivedAt: docRow.archivedAt ? docRow.archivedAt.toISOString() : null,
    checkedOutAt: docRow.checkedOutAt ? docRow.checkedOutAt.toISOString() : null,
    lastPrintedAt: docRow.lastPrintedAt ? docRow.lastPrintedAt.toISOString() : null,
  };
  const tplForFhir: DocumentTemplate = {
    ...tplRow,
    documentType: tplRow.documentType as DocumentTemplate['documentType'],
    pageSize: tplRow.pageSize as DocumentTemplate['pageSize'],
    orientation: tplRow.orientation as DocumentTemplate['orientation'],
    schemaJson: tplRow.schemaJson as DocumentTemplate['schemaJson'],
    createdAt: tplRow.createdAt.toISOString(),
    updatedAt: tplRow.updatedAt.toISOString(),
  };

  const bundle = buildFhirBundle(docForFhir, tplForFhir, branding, patientRow.opesHealthId);
  const syncUid = `HNS-${crypto.randomBytes(6).toString('hex').toUpperCase()}`;

  const [inserted] = await db
    .insert(healthNetworkSyncQueue)
    .values({
      syncUid,
      tenantId: docRow.tenantId ?? null,
      documentId: docRow.id,
      documentUid: docRow.uid,
      patientMrn: cleanMrn,
      patientName: docRow.patientName || patientRow.fullName,
      opesHealthId: patientRow.opesHealthId.trim().toUpperCase(),
      resourceType: 'Bundle',
      payloadJson: bundle as unknown as Record<string, unknown>,
      status: 'PENDING',
      createdByEmail: actor.email,
    })
    .returning();

  await appendChainedAuditEvent({
    documentId: docRow.id,
    templateCode: docRow.templateCode,
    action: 'HEALTH_NETWORK_BUNDLE_QUEUED',
    actorName: actor.name,
    actorEmail: actor.email,
    details: {
      syncUid,
      opesHealthId: patientRow.opesHealthId.trim().toUpperCase(),
      manual: Boolean(options?.manual),
    },
  }).catch(() => undefined);

  if (cfg?.enabled && cfg.apiKey.trim()) {
    await dispatchSyncItem(inserted.id).catch(() => undefined);
  }
  const [fresh] = await db
    .select()
    .from(healthNetworkSyncQueue)
    .where(eq(healthNetworkSyncQueue.id, inserted.id))
    .limit(1);
  return {queued: true, syncItem: fresh ?? inserted};
}

export async function retryPendingOrFailedSyncs(
  limit = 25,
  actor?: HealthNetworkActor,
): Promise<{attempted: number; sent: number; failed: number; pending: number}> {
  const rows = await db
    .select({id: healthNetworkSyncQueue.id})
    .from(healthNetworkSyncQueue)
    .where(inArray(healthNetworkSyncQueue.status, ['PENDING', 'FAILED']))
    .orderBy(desc(healthNetworkSyncQueue.createdAt))
    .limit(Math.min(Math.max(limit, 1), 100));

  let sent = 0;
  let failed = 0;
  let pending = 0;
  for (const row of rows) {
    const out = await dispatchSyncItem(row.id);
    if (out.status === 'SENT') sent += 1;
    else if (out.status === 'FAILED') failed += 1;
    else pending += 1;
  }
  if (actor && rows.length > 0) {
    await appendChainedAuditEvent({
      action: 'HEALTH_NETWORK_QUEUE_RETRIED',
      actorName: actor.name,
      actorEmail: actor.email,
      details: {attempted: rows.length, sent, failed, pending},
    }).catch(() => undefined);
  }
  return {attempted: rows.length, sent, failed, pending};
}

export async function listSyncQueue(opts?: {status?: string; tenantId?: number | null; limit?: number}) {
  const conditions = [];
  if (opts?.status && opts.status !== 'ALL') {
    conditions.push(eq(healthNetworkSyncQueue.status, opts.status.toUpperCase()));
  }
  if (opts?.tenantId && opts.tenantId > 0) {
    conditions.push(or(eq(healthNetworkSyncQueue.tenantId, opts.tenantId), sql`${healthNetworkSyncQueue.tenantId} IS NULL`));
  }
  const rows = await db
    .select({
      id: healthNetworkSyncQueue.id,
      syncUid: healthNetworkSyncQueue.syncUid,
      documentId: healthNetworkSyncQueue.documentId,
      documentUid: healthNetworkSyncQueue.documentUid,
      patientMrn: healthNetworkSyncQueue.patientMrn,
      patientName: healthNetworkSyncQueue.patientName,
      opesHealthId: healthNetworkSyncQueue.opesHealthId,
      resourceType: healthNetworkSyncQueue.resourceType,
      status: healthNetworkSyncQueue.status,
      attempts: healthNetworkSyncQueue.attempts,
      httpStatus: healthNetworkSyncQueue.httpStatus,
      lastError: healthNetworkSyncQueue.lastError,
      remoteRef: healthNetworkSyncQueue.remoteRef,
      sentAt: healthNetworkSyncQueue.sentAt,
      createdByEmail: healthNetworkSyncQueue.createdByEmail,
      createdAt: healthNetworkSyncQueue.createdAt,
      updatedAt: healthNetworkSyncQueue.updatedAt,
    })
    .from(healthNetworkSyncQueue)
    .where(conditions.length > 0 ? and(...conditions) : undefined)
    .orderBy(desc(healthNetworkSyncQueue.createdAt))
    .limit(Math.min(Math.max(opts?.limit ?? 60, 1), 200));

  return rows.map((r) => ({
    ...r,
    sentAt: r.sentAt ? r.sentAt.toISOString() : null,
    createdAt: r.createdAt.toISOString(),
    updatedAt: r.updatedAt.toISOString(),
  }));
}

export async function getSyncQueuePayload(id: number) {
  const [row] = await db
    .select()
    .from(healthNetworkSyncQueue)
    .where(eq(healthNetworkSyncQueue.id, id))
    .limit(1);
  if (!row) return null;
  return {
    ...row,
    sentAt: row.sentAt ? row.sentAt.toISOString() : null,
    createdAt: row.createdAt.toISOString(),
    updatedAt: row.updatedAt.toISOString(),
  };
}

export async function updatePatientHealthId(
  mrn: string,
  input: {opesHealthId: string; healthIdConsent: boolean},
  actor: HealthNetworkActor,
) {
  const cleanMrn = mrn.trim().toUpperCase();
  const cleanHealthId = input.opesHealthId.trim().toUpperCase().slice(0, 80);
  const [updated] = await db
    .update(patients)
    .set({
      opesHealthId: cleanHealthId,
      healthIdConsent: Boolean(input.healthIdConsent && cleanHealthId),
      healthIdVerifiedAt: cleanHealthId ? new Date() : null,
      updatedAt: new Date(),
    })
    .where(eq(patients.mrn, cleanMrn))
    .returning();
  if (!updated) return null;

  await appendChainedAuditEvent({
    action: 'PATIENT_HEALTH_ID_UPDATED',
    actorName: actor.name,
    actorEmail: actor.email,
    details: {
      mrn: cleanMrn,
      hasHealthId: Boolean(cleanHealthId),
      healthIdConsent: Boolean(input.healthIdConsent && cleanHealthId),
    },
  }).catch(() => undefined);

  return updated;
}
