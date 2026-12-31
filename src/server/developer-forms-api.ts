import crypto from 'node:crypto';
import {and, desc, eq, gt, sql} from 'drizzle-orm';
import {db} from '../db/index.ts';
import {
  developerApiKeys,
  developerApiUsageLogs,
  developerEmbedSessions,
  documentInstances,
  documentTemplates,
  hospitalBranding,
} from '../db/schema.ts';
import {
  getSemanticFieldTone,
  getSemanticSectionTone,
  TONE_STYLES,
  type SemanticTone,
} from '../components/clinical-form-colors.ts';
import {evaluateFullClinicalCds} from '../shared/clinical-cds.ts';
import {
  getDeveloperApiPlan,
  type DeveloperPlanCode,
} from '../shared/developer-api-plans.ts';
import {
  formatFormLabel,
  isValidFormLanguage,
  translateClinicalText,
  type FormLanguageCode,
} from '../shared/form-languages.ts';
import {matchStandardCodingForField} from '../shared/terminology-seed.ts';
import {
  DEFAULT_BRANDING,
  PAPER_SIZE_SPECS,
  normalizePaperSize,
  type DocumentInstance,
  type DocumentTemplate,
  type HospitalBranding,
  type TemplateField,
} from '../shared/types.ts';
import {appendChainedAuditEvent} from './audit-chain.ts';
import {buildFhirBundle} from './interoperability.ts';
import {isSafeHttpUrl} from './sso-runtime.ts';

// ─── API Key Generation & Cryptographic Verification ─────────────────────────

export function hashDeveloperApiKey(rawKey: string): string {
  return crypto.createHash('sha256').update(rawKey.trim()).digest('hex');
}

export function generateRawDeveloperKey(environment: 'TEST' | 'LIVE' = 'LIVE'): {
  rawKey: string;
  keyPrefix: string;
  keyHash: string;
} {
  const envSlug = environment === 'TEST' ? 'test' : 'live';
  const pubId = crypto.randomBytes(4).toString('hex');
  const secretPart = crypto.randomBytes(20).toString('base64url');
  const keyPrefix = `opes_${envSlug}_${pubId}`;
  const rawKey = `${keyPrefix}_${secretPart}`;
  return {
    rawKey,
    keyPrefix,
    keyHash: hashDeveloperApiKey(rawKey),
  };
}

export interface VerifiedDeveloperApiKey {
  id: number;
  keyPrefix: string;
  organizationName: string;
  productName: string;
  contactEmail: string;
  planCode: DeveloperPlanCode;
  scopes: string[];
  allowedOrigins: string[];
  monthlyCallLimit: number;
  monthlyRenderLimit: number;
  callsThisMonth: number;
  rendersThisMonth: number;
  overagePricePer1kCents: number;
  whiteLabelEnabled: boolean;
  webhookUrl: string;
}

function isSafePublicWebhookUrl(rawUrl: string): boolean {
  if (!isSafeHttpUrl(rawUrl)) return false;
  try {
    const parsed = new URL(rawUrl);
    if (parsed.username || parsed.password) return false;
    const rawHost = parsed.hostname.toLowerCase().replace(/^\[|\]$/g, '');
    const host = rawHost.startsWith('::ffff:') ? rawHost.slice(7) : rawHost;
    if (
      host === 'localhost' ||
      host === '0.0.0.0' ||
      host === '::1' ||
      host === '0:0:0:0:0:0:0:1' ||
      host.endsWith('.local') ||
      host.endsWith('.internal') ||
      host.endsWith('.localhost') ||
      host.startsWith('fe80:') ||
      host.startsWith('fc') ||
      host.startsWith('fd') ||
      /^127\./.test(host) ||
      /^0\./.test(host) ||
      /^10\./.test(host) ||
      /^192\.168\./.test(host) ||
      /^169\.254\./.test(host) ||
      /^172\.(1[6-9]|2\d|3[0-1])\./.test(host) ||
      /^100\.(6[4-9]|[7-9]\d|1[01]\d|12[0-7])\./.test(host)
    ) {
      return false;
    }
    return true;
  } catch {
    return false;
  }
}

export async function createDeveloperApiKey(params: {
  organizationName: string;
  productName?: string;
  contactEmail: string;
  planCode: DeveloperPlanCode;
  environment?: 'TEST' | 'LIVE';
  allowedOrigins?: string[];
  webhookUrl?: string;
  whiteLabelEnabled?: boolean;
  createdByEmail: string;
  actorName: string;
  tenantId?: number | null;
}) {
  const plan = getDeveloperApiPlan(params.planCode);
  const envMode = params.environment === 'TEST' ? 'TEST' : 'LIVE';
  const {rawKey, keyPrefix, keyHash} = generateRawDeveloperKey(envMode);

  const cleanWebhook = (params.webhookUrl || '').trim();
  if (cleanWebhook && !isSafePublicWebhookUrl(cleanWebhook)) {
    throw new Error('Webhook URL must be a valid public HTTP/HTTPS URL.');
  }

  const webhookSecret = cleanWebhook ? `whsec_${crypto.randomBytes(18).toString('base64url')}` : '';
  const webhookSecretHash = webhookSecret ? hashDeveloperApiKey(webhookSecret) : '';

  const origins = (params.allowedOrigins ?? [])
    .map((o) => o.trim())
    .filter((o) => o.length > 0 && (o === '*' || isSafeHttpUrl(o)))
    .slice(0, 12);

  const [inserted] = await db
    .insert(developerApiKeys)
    .values({
      keyPrefix,
      keyHash,
      organizationName: params.organizationName.trim().slice(0, 140),
      productName: (params.productName || '').trim().slice(0, 140),
      contactEmail: params.contactEmail.trim().toLowerCase().slice(0, 160),
      planCode: plan.code,
      environment: envMode,
      scopesJson: ['templates:read', 'blueprints:read', 'embed:create', 'submissions:write', 'fhir:read'],
      allowedOriginsJson: origins,
      monthlyCallLimit: plan.monthlyCallLimit,
      monthlyRenderLimit: plan.monthlyRenderLimit,
      overagePricePer1kCents: plan.overagePer1kCallsCents,
      whiteLabelEnabled: params.whiteLabelEnabled ?? plan.whiteLabel,
      webhookUrl: cleanWebhook,
      webhookSecretHash,
      status: 'ACTIVE',
      tenantId: params.tenantId ?? null,
      createdByEmail: params.createdByEmail,
    })
    .returning();

  await appendChainedAuditEvent({
    action: 'DEVELOPER_API_KEY_CREATED',
    actorName: params.actorName,
    actorEmail: params.createdByEmail,
    details: {
      keyPrefix,
      organizationName: inserted!.organizationName,
      planCode: plan.code,
      environment: envMode,
    },
  });

  return {
    key: serializeApiKeyRow(inserted!),
    rawSecret: rawKey,
    webhookSecret: webhookSecret || undefined,
  };
}

export async function verifyDeveloperApiKey(rawKey: string): Promise<{
  ok: true;
  apiKey: VerifiedDeveloperApiKey;
} | {
  ok: false;
  status: number;
  error: string;
}> {
  const trimmed = rawKey.trim();
  if (!trimmed || !trimmed.startsWith('opes_')) {
    return {ok: false, status: 401, error: 'Missing or malformed OPES Developer API key (expected opes_live_... or opes_test_...).'};
  }

  const candidateHash = hashDeveloperApiKey(trimmed);
  const [row] = await db
    .select()
    .from(developerApiKeys)
    .where(eq(developerApiKeys.keyHash, candidateHash))
    .limit(1);

  if (!row) {
    return {ok: false, status: 401, error: 'Invalid OPES Developer API key.'};
  }
  const a = Buffer.from(row.keyHash, 'utf8');
  const b = Buffer.from(candidateHash, 'utf8');
  if (a.length !== b.length || !crypto.timingSafeEqual(a, b)) {
    return {ok: false, status: 401, error: 'Invalid OPES Developer API key.'};
  }
  if (row.status !== 'ACTIVE') {
    return {ok: false, status: 403, error: `API key is ${row.status}. Contact OPES Platform Administration.`};
  }

  // Enforce hard monthly ceiling for free SANDBOX; paid plans meter overage cleanly
  if (row.planCode === 'SANDBOX' && row.callsThisMonth >= row.monthlyCallLimit) {
    return {
      ok: false,
      status: 429,
      error: `Sandbox monthly quota reached (${row.monthlyCallLimit} calls). Upgrade to Starter or Growth for metered production access.`,
    };
  }

  return {
    ok: true,
    apiKey: {
      id: row.id,
      keyPrefix: row.keyPrefix,
      organizationName: row.organizationName,
      productName: row.productName,
      contactEmail: row.contactEmail,
      planCode: row.planCode as DeveloperPlanCode,
      scopes: Array.isArray(row.scopesJson) ? row.scopesJson : [],
      allowedOrigins: Array.isArray(row.allowedOriginsJson) ? row.allowedOriginsJson : [],
      monthlyCallLimit: row.monthlyCallLimit,
      monthlyRenderLimit: row.monthlyRenderLimit,
      callsThisMonth: row.callsThisMonth,
      rendersThisMonth: row.rendersThisMonth,
      overagePricePer1kCents: row.overagePricePer1kCents,
      whiteLabelEnabled: row.whiteLabelEnabled,
      webhookUrl: row.webhookUrl,
    },
  };
}

export async function recordDeveloperApiUsage(params: {
  apiKey: VerifiedDeveloperApiKey;
  endpoint: string;
  method: string;
  templateCode?: string;
  actionType: 'CATALOG_READ' | 'BLUEPRINT_FETCH' | 'HTML_RENDER' | 'EMBED_CREATE' | 'SUBMISSION_CREATE' | 'FHIR_EXPORT';
  statusCode: number;
  latencyMs: number;
  isRenderUnit?: boolean;
}) {
  const plan = getDeveloperApiPlan(params.apiKey.planCode);
  const isOverCalls = params.apiKey.callsThisMonth >= params.apiKey.monthlyCallLimit;
  const isOverRenders = Boolean(params.isRenderUnit) && params.apiKey.rendersThisMonth >= params.apiKey.monthlyRenderLimit;

  // Compute micro-USD billable cost (1 USD = 1,000,000 micro-USD)
  let estimatedCostMicroUsd = 0;
  if (isOverRenders && plan.overagePerRenderUsd > 0) {
    estimatedCostMicroUsd = Math.round(plan.overagePerRenderUsd * 1_000_000);
  } else if (isOverCalls && plan.overagePer1kCallsUsd > 0) {
    estimatedCostMicroUsd = Math.round((plan.overagePer1kCallsUsd / 1000) * 1_000_000);
  } else if (params.isRenderUnit) {
    // Internal blended unit cost attribution
    estimatedCostMicroUsd = plan.monthlyUsd > 0 ? Math.round((plan.monthlyUsd / Math.max(1, plan.monthlyRenderLimit)) * 1_000_000) : 0;
  }

  try {
    await db
      .update(developerApiKeys)
      .set({
        callsThisMonth: sql`${developerApiKeys.callsThisMonth} + 1`,
        ...(params.isRenderUnit ? {rendersThisMonth: sql`${developerApiKeys.rendersThisMonth} + 1`} : {}),
        lastUsedAt: new Date(),
      })
      .where(eq(developerApiKeys.id, params.apiKey.id));

    await db.insert(developerApiUsageLogs).values({
      apiKeyId: params.apiKey.id,
      keyPrefix: params.apiKey.keyPrefix,
      organizationName: params.apiKey.organizationName,
      endpoint: params.endpoint.slice(0, 180),
      method: params.method,
      templateCode: (params.templateCode || '').slice(0, 80),
      actionType: params.actionType,
      statusCode: params.statusCode,
      latencyMs: Math.max(0, Math.round(params.latencyMs)),
      billableUnits: params.isRenderUnit ? 5 : 1,
      estimatedCostMicroUsd,
    });
  } catch {
    // Non-blocking usage write
  }
}

function serializeApiKeyRow(row: typeof developerApiKeys.$inferSelect) {
  const plan = getDeveloperApiPlan(row.planCode);
  const overCalls = Math.max(0, row.callsThisMonth - row.monthlyCallLimit);
  const overRenders = Math.max(0, row.rendersThisMonth - row.monthlyRenderLimit);
  const estimatedOverageUsd =
    Number(
      (
        (overCalls / 1000) * plan.overagePer1kCallsUsd +
        overRenders * plan.overagePerRenderUsd
      ).toFixed(2),
    );

  return {
    id: row.id,
    keyPrefix: row.keyPrefix,
    organizationName: row.organizationName,
    productName: row.productName,
    contactEmail: row.contactEmail,
    planCode: row.planCode as DeveloperPlanCode,
    planName: plan.name,
    environment: row.environment,
    scopes: row.scopesJson,
    allowedOrigins: row.allowedOriginsJson,
    monthlyCallLimit: row.monthlyCallLimit,
    monthlyRenderLimit: row.monthlyRenderLimit,
    callsThisMonth: row.callsThisMonth,
    rendersThisMonth: row.rendersThisMonth,
    overagePricePer1kCents: row.overagePricePer1kCents,
    whiteLabelEnabled: row.whiteLabelEnabled,
    webhookUrl: row.webhookUrl,
    status: row.status,
    baseMonthlyUsd: plan.monthlyUsd,
    estimatedOverageUsd,
    estimatedTotalUsd: Number((plan.monthlyUsd + estimatedOverageUsd).toFixed(2)),
    lastUsedAt: row.lastUsedAt?.toISOString() ?? null,
    createdAt: row.createdAt.toISOString(),
  };
}

export async function updateDeveloperApiKey(params: {
  id: number;
  status?: 'ACTIVE' | 'SUSPENDED' | 'REVOKED';
  planCode?: DeveloperPlanCode;
  whiteLabelEnabled?: boolean;
  webhookUrl?: string;
  actorName: string;
  actorEmail: string;
}) {
  const [existing] = await db
    .select()
    .from(developerApiKeys)
    .where(eq(developerApiKeys.id, params.id))
    .limit(1);
  if (!existing) throw new Error('Developer API key not found.');

  const updates: Partial<typeof developerApiKeys.$inferInsert> = {};
  if (params.status) {
    updates.status = params.status;
    if (params.status === 'REVOKED') updates.revokedAt = new Date();
  }
  if (params.planCode) {
    const plan = getDeveloperApiPlan(params.planCode);
    updates.planCode = plan.code;
    updates.monthlyCallLimit = plan.monthlyCallLimit;
    updates.monthlyRenderLimit = plan.monthlyRenderLimit;
    updates.overagePricePer1kCents = plan.overagePer1kCallsCents;
    updates.whiteLabelEnabled = params.whiteLabelEnabled ?? plan.whiteLabel;
  } else if (typeof params.whiteLabelEnabled === 'boolean') {
    updates.whiteLabelEnabled = params.whiteLabelEnabled;
  }
  if (typeof params.webhookUrl === 'string') {
    const clean = params.webhookUrl.trim();
    if (clean && !isSafePublicWebhookUrl(clean)) {
      throw new Error('Webhook URL must be a valid public HTTP/HTTPS URL.');
    }
    updates.webhookUrl = clean;
  }

  const [updated] = await db
    .update(developerApiKeys)
    .set(updates)
    .where(eq(developerApiKeys.id, params.id))
    .returning();

  await appendChainedAuditEvent({
    action: 'DEVELOPER_API_KEY_UPDATED',
    actorName: params.actorName,
    actorEmail: params.actorEmail,
    details: {keyPrefix: existing.keyPrefix, updates: Object.keys(updates)},
  });

  return serializeApiKeyRow(updated!);
}

export async function getDeveloperApiOverview() {
  const keys = await db
    .select()
    .from(developerApiKeys)
    .orderBy(desc(developerApiKeys.createdAt))
    .limit(100);

  const recentLogs = await db
    .select()
    .from(developerApiUsageLogs)
    .orderBy(desc(developerApiUsageLogs.createdAt))
    .limit(40);

  const serializedKeys = keys.map(serializeApiKeyRow);
  const activeKeys = serializedKeys.filter((k) => k.status === 'ACTIVE');
  const totalCallsThisMonth = serializedKeys.reduce((acc, k) => acc + k.callsThisMonth, 0);
  const totalRendersThisMonth = serializedKeys.reduce((acc, k) => acc + k.rendersThisMonth, 0);
  const estimatedMrrUsd = Number(
    activeKeys.reduce((acc, k) => acc + k.baseMonthlyUsd + k.estimatedOverageUsd, 0).toFixed(2),
  );

  // Top imported templates from usage logs
  const tplCounts = new Map<string, number>();
  for (const log of recentLogs) {
    if (!log.templateCode) continue;
    tplCounts.set(log.templateCode, (tplCounts.get(log.templateCode) ?? 0) + 1);
  }
  const topTemplates = Array.from(tplCounts.entries())
    .sort((a, b) => b[1] - a[1])
    .slice(0, 8)
    .map(([templateCode, hits]) => ({templateCode, hits}));

  return {
    summary: {
      totalKeys: serializedKeys.length,
      activeKeys: activeKeys.length,
      totalCallsThisMonth,
      totalRendersThisMonth,
      estimatedMrrUsd,
      estimatedMrrXaf: Math.round(estimatedMrrUsd * 600),
    },
    keys: serializedKeys,
    topTemplates,
    recentLogs: recentLogs.map((l) => ({
      id: l.id,
      keyPrefix: l.keyPrefix,
      organizationName: l.organizationName,
      endpoint: l.endpoint,
      method: l.method,
      templateCode: l.templateCode,
      actionType: l.actionType,
      statusCode: l.statusCode,
      latencyMs: l.latencyMs,
      billableUnits: l.billableUnits,
      estimatedCostMicroUsd: l.estimatedCostMicroUsd,
      createdAt: l.createdAt.toISOString(),
    })),
  };
}

// ─── Complete Clinical Form Blueprint + Design Tokens + Standalone CSS ───────

export interface FormBlueprintThemeOverride {
  hospitalName?: string;
  primaryColor?: string;
  accentColor?: string;
  logoUrl?: string;
  hidePoweredBy?: boolean;
  borderRadiusPx?: number;
  fontFamily?: string;
}

const SEMANTIC_HEX_PALETTE: Record<
  SemanticTone,
  {
    label: string;
    accentHex: string;
    bgHex: string;
    borderHex: string;
    textHex: string;
    filledBgHex: string;
  }
> = {
  critical: {
    label: 'Critical / Allergy / Panic',
    accentHex: '#B91C1C',
    bgHex: '#FEF2F2',
    borderHex: '#FCA5A5',
    textHex: '#7F1D1D',
    filledBgHex: '#FEE2E2',
  },
  warning: {
    label: 'Precaution / Isolation / Safety',
    accentHex: '#B45309',
    bgHex: '#FFFBEB',
    borderHex: '#FCD34D',
    textHex: '#78350F',
    filledBgHex: '#FEF3C7',
  },
  vitals: {
    label: 'Vitals / Triage / Monitoring',
    accentHex: '#0369A1',
    bgHex: '#F0F9FF',
    borderHex: '#7DD3FC',
    textHex: '#0C4A6E',
    filledBgHex: '#E0F2FE',
  },
  lab: {
    label: 'Laboratory / Imaging / Diagnostics',
    accentHex: '#0E7490',
    bgHex: '#ECFEFF',
    borderHex: '#67E8F9',
    textHex: '#164E63',
    filledBgHex: '#CFFAFE',
  },
  medication: {
    label: 'Medications / Pharmacy / Therapy',
    accentHex: '#047857',
    bgHex: '#ECFDF5',
    borderHex: '#6EE7B7',
    textHex: '#064E3B',
    filledBgHex: '#D1FAE5',
  },
  consent: {
    label: 'Consent / Sign-Off / Attestation',
    accentHex: '#6D28D9',
    bgHex: '#F5F3FF',
    borderHex: '#C4B5FD',
    textHex: '#4C1D95',
    filledBgHex: '#EDE9FE',
  },
  neutral: {
    label: 'Standard Clinical Record',
    accentHex: '#0F2B46',
    bgHex: '#FFFFFF',
    borderHex: '#CBD5E1',
    textHex: '#0F172A',
    filledBgHex: '#F4F7FB',
  },
};

function sanitizeHexColor(raw: string | undefined, fallback: string): string {
  if (!raw) return fallback;
  const clean = raw.trim();
  return /^#[0-9a-f]{3,8}$/i.test(clean) ? clean : fallback;
}

export function buildFormBlueprintStylesheet(params: {
  primaryColor: string;
  accentColor: string;
  borderRadiusPx: number;
  fontFamily: string;
  pageWidthMm: number;
  pageHeightMm: number;
}): string {
  const r = Math.max(0, Math.min(16, Math.round(params.borderRadiusPx)));
  const font = params.fontFamily.replace(/[;{}<>]/g, '').trim() || "'Plus Jakarta Sans', system-ui, sans-serif";
  const toneRules = (Object.entries(SEMANTIC_HEX_PALETTE) as Array<[SemanticTone, (typeof SEMANTIC_HEX_PALETTE)[SemanticTone]]>)
    .map(
      ([tone, p]) =>
        `.opes-tone-${tone}{--opes-tone-accent:${p.accentHex};--opes-tone-bg:${p.bgHex};--opes-tone-border:${p.borderHex};--opes-tone-text:${p.textHex};--opes-tone-filled:${p.filledBgHex};}`,
    )
    .join('\n');

  return `:root{--opes-primary:${params.primaryColor};--opes-accent:${params.accentColor};--opes-radius:${r}px;--opes-font:${font};--opes-surface:#FFFFFF;--opes-border:#CBD5E1;--opes-text:#0F172A;--opes-muted:#475569;}
${toneRules}
.opes-form-sheet{font-family:var(--opes-font);background:var(--opes-surface);color:var(--opes-text);max-width:960px;margin:0 auto;border:1px solid var(--opes-border);border-radius:var(--opes-radius);padding:24px;box-sizing:border-box;}
.opes-form-header{display:flex;justify-content:space-between;align-items:flex-start;gap:16px;padding-bottom:14px;border-bottom:2px solid var(--opes-primary);margin-bottom:20px;}
.opes-form-title{margin:0;font-size:20px;font-weight:700;color:var(--opes-primary);}
.opes-form-meta{font-size:12px;color:var(--opes-muted);margin-top:4px;}
.opes-section{margin-bottom:18px;}
.opes-section-head{display:flex;align-items:center;justify-content:space-between;padding:7px 12px;border-radius:var(--opes-radius);background:var(--opes-tone-bg,#F8FAFC);border:1px solid var(--opes-tone-border,#CBD5E1);color:var(--opes-tone-text,var(--opes-primary));font-size:13px;font-weight:700;margin-bottom:12px;}
.opes-grid{display:grid;grid-template-columns:repeat(12,minmax(0,1fr));gap:12px;}
.opes-field{display:flex;flex-direction:column;gap:4px;}
.opes-field label{font-size:12px;font-weight:600;color:var(--opes-tone-text,#334155);}
.opes-field input,.opes-field textarea,.opes-field select{width:100%;box-sizing:border-box;padding:8px 10px;border:1px solid var(--opes-tone-border,#CBD5E1);border-radius:var(--opes-radius);background:var(--opes-tone-bg,#FFFFFF);color:#0F172A;font-size:13px;font-family:inherit;}
.opes-field input:focus,.opes-field textarea:focus,.opes-field select:focus{outline:2px solid var(--opes-tone-accent,var(--opes-primary));outline-offset:1px;}
.opes-table{width:100%;border-collapse:collapse;font-size:12px;}
.opes-table th,.opes-table td{border:1px solid var(--opes-tone-border,#CBD5E1);padding:6px 8px;text-align:left;}
.opes-table th{background:var(--opes-tone-bg,#F8FAFC);color:var(--opes-tone-text,#0F172A);font-weight:600;}
.opes-actions{display:flex;justify-content:flex-end;gap:10px;margin-top:20px;padding-top:14px;border-top:1px solid var(--opes-border);}
.opes-btn-primary{background:var(--opes-primary);color:#FFFFFF;border:none;border-radius:var(--opes-radius);padding:10px 18px;font-size:13px;font-weight:600;cursor:pointer;}
.opes-btn-secondary{background:#FFFFFF;color:var(--opes-primary);border:1px solid var(--opes-border);border-radius:var(--opes-radius);padding:10px 16px;font-size:13px;font-weight:600;cursor:pointer;}
@media print{@page{size:${params.pageWidthMm}mm ${params.pageHeightMm}mm;margin:10mm;}.opes-no-print{display:none!important;}.opes-form-sheet{border:none;padding:0;max-width:none;}}`;
}

function fieldToJsonSchemaProperty(field: TemplateField): Record<string, unknown> {
  if (field.type === 'number') {
    return {type: ['number', 'string'], title: field.label, ...(field.unit ? {description: `Unit: ${field.unit}`} : {})};
  }
  if (field.type === 'checkbox') {
    return {type: 'boolean', title: field.label};
  }
  if (field.type === 'checklist_row') {
    return {
      type: 'object',
      title: field.label,
      properties: {checked: {type: 'boolean'}, notes: {type: 'string'}},
    };
  }
  if (field.type === 'select' || field.type === 'radio') {
    return {
      type: 'string',
      title: field.label,
      ...(field.options?.length ? {enum: field.options} : {}),
    };
  }
  if (field.type === 'vitals_grid') {
    return {
      type: 'object',
      title: field.label,
      properties: {
        bp: {type: 'string', title: 'Blood Pressure (mmHg)'},
        hr: {type: 'string', title: 'Heart Rate (/min)'},
        rr: {type: 'string', title: 'Respiratory Rate (/min)'},
        temp: {type: 'string', title: 'Temperature (°C)'},
        spo2: {type: 'string', title: 'SpO2 (%)'},
        weight: {type: 'string', title: 'Weight (kg)'},
        height: {type: 'string', title: 'Height (cm)'},
        painScore: {type: 'string', title: 'Pain Score (0-10)'},
      },
    };
  }
  if (field.type === 'lab_grid') {
    return {
      type: 'array',
      title: field.label,
      items: {
        type: 'object',
        properties: {
          testName: {type: 'string'},
          result: {type: 'string'},
          unit: {type: 'string'},
          referenceRange: {type: 'string'},
          flag: {type: 'string'},
        },
      },
    };
  }
  if (field.type === 'medication_table') {
    return {
      type: 'array',
      title: field.label,
      items: {
        type: 'object',
        properties: {
          medication: {type: 'string'},
          dose: {type: 'string'},
          route: {type: 'string'},
          frequency: {type: 'string'},
          instructions: {type: 'string'},
        },
      },
    };
  }
  if (field.type === 'date') {
    return {type: 'string', format: 'date', title: field.label};
  }
  if (field.type === 'time') {
    return {type: 'string', format: 'time', title: field.label};
  }
  return {type: 'string', title: field.label};
}

export function buildFormBlueprintPayload(params: {
  template: DocumentTemplate;
  origin: string;
  primaryLang?: string;
  secondaryLang?: string;
  theme?: FormBlueprintThemeOverride;
  branding?: HospitalBranding;
  includeCss?: boolean;
  includeJsonSchema?: boolean;
}) {
  const {template, origin} = params;
  const primaryLang: FormLanguageCode =
    params.primaryLang && isValidFormLanguage(params.primaryLang)
      ? params.primaryLang
      : 'en';
  const secondaryLang: FormLanguageCode | null =
    params.secondaryLang && isValidFormLanguage(params.secondaryLang) && params.secondaryLang !== primaryLang
      ? params.secondaryLang
      : null;

  const branding = params.branding ?? DEFAULT_BRANDING;
  const primaryColor = sanitizeHexColor(params.theme?.primaryColor, branding.primaryColor || '#0F2942');
  const accentColor = sanitizeHexColor(params.theme?.accentColor, branding.accentColor || '#0F6B66');
  const borderRadiusPx = typeof params.theme?.borderRadiusPx === 'number' ? params.theme.borderRadiusPx : 6;
  const fontFamily = params.theme?.fontFamily || "'Plus Jakarta Sans', system-ui, sans-serif";

  const paperSize = normalizePaperSize(template.pageSize);
  const paperSpec = PAPER_SIZE_SPECS[paperSize];
  const isLandscape = paperSpec.forcedLandscape || template.orientation === 'LANDSCAPE';
  const pageWidthMm = isLandscape ? Math.max(paperSpec.widthMm, paperSpec.heightMm) : paperSpec.widthMm;
  const pageHeightMm = isLandscape ? Math.min(paperSpec.widthMm, paperSpec.heightMm) : paperSpec.heightMm;

  const requiredKeys: string[] = [];
  const jsonSchemaProperties: Record<string, unknown> = {};
  let totalFields = 0;

  const enrichedSections = template.schemaJson.sections.map((sec) => {
    const sectionTone = getSemanticSectionTone(sec.title);
    const sectionPalette = SEMANTIC_HEX_PALETTE[sectionTone];
    const translatedSectionTitle = translateClinicalText(sec.title, primaryLang);
    const secondarySectionTitle = secondaryLang ? translateClinicalText(sec.title, secondaryLang) : null;

    const fields = sec.fields.map((field) => {
      totalFields += 1;
      const fieldTone = getSemanticFieldTone(sec.title, field);
      const fieldPalette = SEMANTIC_HEX_PALETTE[fieldTone];
      const loinc = matchStandardCodingForField(field.label, field.key);
      if (field.required) requiredKeys.push(field.key);
      jsonSchemaProperties[field.key] = fieldToJsonSchemaProperty(field);

      return {
        key: field.key,
        label: field.label,
        localizedLabel: formatFormLabel(field.label, primaryLang, secondaryLang),
        primaryLabel: translateClinicalText(field.label, primaryLang),
        ...(secondaryLang ? {secondaryLabel: translateClinicalText(field.label, secondaryLang)} : {}),
        type: field.type,
        required: Boolean(field.required),
        placeholder: field.placeholder || '',
        unit: field.unit || '',
        options: field.options ?? [],
        colSpan: field.span ?? 1,
        sectionColumns: sec.columns,
        semanticTone: fieldTone,
        styling: {
          toneLabel: fieldPalette.label,
          accentHex: fieldPalette.accentHex,
          bgHex: fieldPalette.bgHex,
          borderHex: fieldPalette.borderHex,
          textHex: fieldPalette.textHex,
          cssClass: `opes-tone-${fieldTone}`,
          tailwind: {
            labelClass: TONE_STYLES[fieldTone].fieldLabelClass,
            inputEmptyClass: TONE_STYLES[fieldTone].inputEmptyClass,
            inputFilledClass: TONE_STYLES[fieldTone].inputFilledClass,
          },
        },
        standardCoding: loinc,
      };
    });

    return {
      id: sec.id,
      title: sec.title,
      localizedTitle: formatFormLabel(sec.title, primaryLang, secondaryLang),
      primaryTitle: translatedSectionTitle,
      ...(secondarySectionTitle ? {secondaryTitle: secondarySectionTitle} : {}),
      columns: sec.columns,
      semanticTone: sectionTone,
      styling: {
        toneLabel: sectionPalette.label,
        accentHex: sectionPalette.accentHex,
        bgHex: sectionPalette.bgHex,
        borderHex: sectionPalette.borderHex,
        textHex: sectionPalette.textHex,
        cssClass: `opes-tone-${sectionTone}`,
        tailwindSectionBarClass: TONE_STYLES[sectionTone].sectionBarClass,
      },
      fields,
    };
  });

  const stylesheetCss =
    params.includeCss !== false
      ? buildFormBlueprintStylesheet({
          primaryColor,
          accentColor,
          borderRadiusPx,
          fontFamily,
          pageWidthMm,
          pageHeightMm,
        })
      : undefined;

  const jsonSchema =
    params.includeJsonSchema !== false
      ? {
          $schema: 'https://json-schema.org/draft/2020-12/schema',
          $id: `${origin}/api/v1/forms-api/v1/templates/${encodeURIComponent(template.code)}/blueprint`,
          title: template.title,
          type: 'object',
          properties: jsonSchemaProperties,
          required: requiredKeys,
        }
      : undefined;

  const cleanOrigin = origin.replace(/\/+$/, '');
  const codeEnc = encodeURIComponent(template.code);

  return {
    schemaVersion: 'opes.form.blueprint/v1',
    generatedAt: new Date().toISOString(),
    template: {
      code: template.code,
      title: template.title,
      localizedTitle: formatFormLabel(template.title, primaryLang, secondaryLang),
      departmentCode: template.departmentCode,
      category: template.category,
      documentType: template.documentType,
      version: template.currentVersion,
      description: template.description,
      requiresCosign: template.requiresCosign,
      retentionYears: template.retentionYears,
      sectionCount: enrichedSections.length,
      fieldCount: totalFields,
    },
    localization: {
      primaryLang,
      secondaryLang,
      supportedLanguagesCount: 20,
    },
    layout: {
      paperSize,
      orientation: isLandscape ? 'LANDSCAPE' : 'PORTRAIT',
      pageWidthMm,
      pageHeightMm,
      paperLabel: paperSpec.label,
    },
    designTokens: {
      brand: {
        hospitalName: params.theme?.hospitalName || branding.hospitalName,
        primaryColor,
        accentColor,
        borderRadiusPx,
        fontFamily,
        hidePoweredBy: Boolean(params.theme?.hidePoweredBy),
      },
      clinicalColorSystem: SEMANTIC_HEX_PALETTE,
    },
    sections: enrichedSections,
    ...(stylesheetCss ? {stylesheetCss} : {}),
    ...(jsonSchema ? {jsonSchema} : {}),
    endpoints: {
      blueprintUrl: `${cleanOrigin}/api/v1/forms-api/v1/templates/${codeEnc}/blueprint`,
      standaloneHtmlUrl: `${cleanOrigin}/api/v1/forms-api/v1/templates/${codeEnc}/html`,
      createEmbedSessionUrl: `${cleanOrigin}/api/v1/forms-api/v1/embed-sessions`,
      headlessSubmitUrl: `${cleanOrigin}/api/v1/forms-api/v1/submissions`,
      embedSdkScriptUrl: `${cleanOrigin}/api/v1/developer/sdk.js`,
    },
    integrationSnippets: {
      curlBlueprint: `curl -H "X-API-Key: opes_live_YOUR_KEY" \\\n  "${cleanOrigin}/api/v1/forms-api/v1/templates/${codeEnc}/blueprint?lang=${primaryLang}"`,
      jsSdkEmbed: `<div id="emr-clinical-form"></div>\n<script src="${cleanOrigin}/api/v1/developer/sdk.js"></script>\n<script>\n  OpesForms.mount('#emr-clinical-form', {\n    embedToken: '<SESSION_TOKEN_FROM_YOUR_BACKEND>',\n    height: '820px',\n    onSubmit: (result) => {\n      console.log('Verified Doc UID:', result.documentUid);\n      console.log('FHIR R4 Bundle:', result.fhirBundle);\n    }\n  });\n</script>`,
      iframeHtml: `<iframe\n  src="${cleanOrigin}/embed/form/<SESSION_TOKEN>"\n  style="width:100%;height:820px;border:1px solid #CBD5E1;border-radius:8px;"\n  title="${template.title.replace(/"/g, '')}"\n></iframe>`,
    },
  };
}

// ─── Standalone Escaped HTML5 + Inline CSS Form Export ───────────────────────

function escapeHtml(raw: unknown): string {
  return String(raw ?? '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');
}

export function buildStandaloneFormHtml(params: {
  template: DocumentTemplate;
  origin: string;
  primaryLang?: string;
  secondaryLang?: string;
  theme?: FormBlueprintThemeOverride;
  branding?: HospitalBranding;
  prefillData?: Record<string, unknown>;
}): string {
  const bp = buildFormBlueprintPayload({
    template: params.template,
    origin: params.origin,
    primaryLang: params.primaryLang,
    secondaryLang: params.secondaryLang,
    theme: params.theme,
    branding: params.branding,
    includeCss: true,
    includeJsonSchema: false,
  });
  const prefill = params.prefillData ?? {};

  const sectionsHtml = bp.sections
    .map((sec) => {
      const cols = Math.max(1, Math.min(4, sec.columns || 2));
      const fieldsHtml = sec.fields
        .map((f) => {
          const spanCols = Math.min(cols, Math.max(1, f.colSpan || 1));
          const gridSpan = Math.round((12 / cols) * spanCols);
          const rawVal = prefill[f.key];
          const valStr = rawVal === undefined || rawVal === null ? '' : String(rawVal);
          const reqAttr = f.required ? ' required' : '';
          const labelText = escapeHtml(f.localizedLabel);
          const unitBadge = f.unit ? ` <span style="font-weight:400;opacity:0.75">(${escapeHtml(f.unit)})</span>` : '';
          const reqMark = f.required ? ' <span style="color:#B91C1C">*</span>' : '';

          let controlHtml = '';
          if (f.type === 'textarea') {
            controlHtml = `<textarea name="${escapeHtml(f.key)}" rows="3" placeholder="${escapeHtml(f.placeholder)}"${reqAttr}>${escapeHtml(valStr)}</textarea>`;
          } else if (f.type === 'select') {
            const opts = ['<option value="">— Select —</option>']
              .concat(
                f.options.map(
                  (opt) =>
                    `<option value="${escapeHtml(opt)}"${valStr === opt ? ' selected' : ''}>${escapeHtml(opt)}</option>`,
                ),
              )
              .join('');
            controlHtml = `<select name="${escapeHtml(f.key)}"${reqAttr}>${opts}</select>`;
          } else if (f.type === 'checkbox') {
            controlHtml = `<label style="display:flex;align-items:center;gap:8px;font-weight:500"><input type="checkbox" name="${escapeHtml(f.key)}" style="width:auto"${rawVal ? ' checked' : ''}/> ${labelText}</label>`;
          } else if (f.type === 'vitals_grid') {
            controlHtml = `<table class="opes-table"><thead><tr><th>BP (mmHg)</th><th>HR (/min)</th><th>RR (/min)</th><th>Temp (°C)</th><th>SpO2 (%)</th><th>Weight (kg)</th></tr></thead><tbody><tr><td><input name="vitals.bp"/></td><td><input name="vitals.hr"/></td><td><input name="vitals.rr"/></td><td><input name="vitals.temp"/></td><td><input name="vitals.spo2"/></td><td><input name="vitals.weight"/></td></tr></tbody></table>`;
          } else if (f.type === 'lab_grid') {
            controlHtml = `<table class="opes-table"><thead><tr><th>Test</th><th>Result</th><th>Unit</th><th>Reference</th><th>Flag</th></tr></thead><tbody><tr><td><input name="lab_results[0].testName"/></td><td><input name="lab_results[0].result"/></td><td><input name="lab_results[0].unit"/></td><td><input name="lab_results[0].referenceRange"/></td><td><input name="lab_results[0].flag"/></td></tr></tbody></table>`;
          } else if (f.type === 'medication_table') {
            controlHtml = `<table class="opes-table"><thead><tr><th>Medication</th><th>Dose</th><th>Route</th><th>Frequency</th><th>Instructions</th></tr></thead><tbody><tr><td><input name="medications[0].medication"/></td><td><input name="medications[0].dose"/></td><td><input name="medications[0].route"/></td><td><input name="medications[0].frequency"/></td><td><input name="medications[0].instructions"/></td></tr></tbody></table>`;
          } else {
            const inputType = f.type === 'date' ? 'date' : f.type === 'number' ? 'number' : 'text';
            controlHtml = `<input type="${inputType}" name="${escapeHtml(f.key)}" value="${escapeHtml(valStr)}" placeholder="${escapeHtml(f.placeholder)}"${reqAttr}/>`;
          }

          return `<div class="opes-field ${escapeHtml(f.styling.cssClass)}" style="grid-column:span ${gridSpan} / span ${gridSpan}">${f.type === 'checkbox' ? '' : `<label>${labelText}${unitBadge}${reqMark}</label>`}${controlHtml}</div>`;
        })
        .join('\n');

      return `<section class="opes-section ${escapeHtml(sec.styling.cssClass)}">
  <div class="opes-section-head"><span>${escapeHtml(sec.localizedTitle)}</span><span style="font-size:11px;font-weight:500;opacity:0.85">${escapeHtml(sec.styling.toneLabel)}</span></div>
  <div class="opes-grid">${fieldsHtml}</div>
</section>`;
    })
    .join('\n');

  const poweredBy = bp.designTokens.brand.hidePoweredBy
    ? ''
    : `<div style="margin-top:16px;font-size:11px;color:#64748B;text-align:right">Powered by OPES CDMS Clinical Form Engine · ${escapeHtml(bp.template.code)} v${escapeHtml(bp.template.version)}</div>`;

  return `<!DOCTYPE html>
<html lang="${escapeHtml(bp.localization.primaryLang)}">
<head>
<meta charset="utf-8"/>
<meta name="viewport" content="width=device-width,initial-scale=1"/>
<title>${escapeHtml(bp.template.localizedTitle)} — ${escapeHtml(bp.designTokens.brand.hospitalName)}</title>
<style>${bp.stylesheetCss || ''}</style>
</head>
<body style="background:#F8FAFC;margin:0;padding:20px;">
<form class="opes-form-sheet" data-opes-template="${escapeHtml(bp.template.code)}">
  <header class="opes-form-header">
    <div>
      <div style="font-size:12px;font-weight:700;color:var(--opes-accent);letter-spacing:0.04em">${escapeHtml(bp.designTokens.brand.hospitalName)}</div>
      <h1 class="opes-form-title">${escapeHtml(bp.template.localizedTitle)}</h1>
      <div class="opes-form-meta">${escapeHtml(bp.template.code)} · ${escapeHtml(bp.template.departmentCode)} · ${escapeHtml(bp.template.category)} · ${escapeHtml(bp.layout.paperLabel)}</div>
    </div>
    <div style="text-align:right;font-size:11px;color:#475569">v${escapeHtml(bp.template.version)}<br/>Retention: ${bp.template.retentionYears} yrs</div>
  </header>
  ${sectionsHtml}
  <div class="opes-actions opes-no-print">
    <button type="button" class="opes-btn-secondary" onclick="window.print()">Print Clinical Sheet</button>
    <button type="submit" class="opes-btn-primary">Submit Structured Record</button>
  </div>
  ${poweredBy}
</form>
</body>
</html>`;
}

// ─── Embed Session & Headless Submission Service ─────────────────────────────

export async function createEmbedSession(params: {
  apiKey: VerifiedDeveloperApiKey;
  templateCode: string;
  externalPatientRef?: string;
  externalPatientName?: string;
  externalEncounterRef?: string;
  primaryLang?: string;
  secondaryLang?: string;
  theme?: FormBlueprintThemeOverride;
  prefillData?: Record<string, unknown>;
  callbackOrigin?: string;
  webhookUrl?: string;
  ttlMinutes?: number;
  origin: string;
}) {
  const [tpl] = await db
    .select()
    .from(documentTemplates)
    .where(eq(documentTemplates.code, params.templateCode.trim()))
    .limit(1);
  if (!tpl) {
    throw new Error(`Template "${params.templateCode}" not found.`);
  }

  const cleanWebhook = (params.webhookUrl || params.apiKey.webhookUrl || '').trim();
  if (cleanWebhook && !isSafePublicWebhookUrl(cleanWebhook)) {
    throw new Error('Invalid webhook URL.');
  }

  const cleanCallbackOrigin = (params.callbackOrigin || '').trim();
  if (cleanCallbackOrigin && !isSafeHttpUrl(cleanCallbackOrigin)) {
    throw new Error('Invalid callbackOrigin URL.');
  }

  // Enforce white-label entitlement from plan
  const safeTheme: FormBlueprintThemeOverride = {
    ...(params.theme ?? {}),
    hidePoweredBy: params.apiKey.whiteLabelEnabled ? Boolean(params.theme?.hidePoweredBy) : false,
  };

  const sessionToken = `emb_${crypto.randomBytes(20).toString('base64url')}`;
  const ttlMs = Math.max(5, Math.min(24 * 60, params.ttlMinutes ?? 60)) * 60 * 1000;
  const expiresAt = new Date(Date.now() + ttlMs);

  const [created] = await db
    .insert(developerEmbedSessions)
    .values({
      sessionToken,
      apiKeyId: params.apiKey.id,
      organizationName: params.apiKey.organizationName,
      templateCode: tpl.code,
      externalPatientRef: (params.externalPatientRef || '').slice(0, 80),
      externalPatientName: (params.externalPatientName || '').slice(0, 140),
      externalEncounterRef: (params.externalEncounterRef || '').slice(0, 80),
      primaryLang: params.primaryLang && isValidFormLanguage(params.primaryLang) ? params.primaryLang : 'en',
      secondaryLang: params.secondaryLang && isValidFormLanguage(params.secondaryLang) ? params.secondaryLang : '',
      themeJson: safeTheme,
      prefillDataJson: params.prefillData ?? {},
      callbackOrigin: cleanCallbackOrigin,
      webhookUrl: cleanWebhook,
      status: 'OPEN',
      expiresAt,
    })
    .returning();

  const cleanOrigin = params.origin.replace(/\/+$/, '');
  return {
    sessionToken: created!.sessionToken,
    embedUrl: `${cleanOrigin}/embed/form/${created!.sessionToken}`,
    templateCode: tpl.code,
    templateTitle: tpl.title,
    whiteLabelApplied: Boolean(safeTheme.hidePoweredBy),
    expiresAt: created!.expiresAt.toISOString(),
  };
}

export async function getEmbedSessionByToken(sessionToken: string) {
  const [session] = await db
    .select()
    .from(developerEmbedSessions)
    .where(
      and(
        eq(developerEmbedSessions.sessionToken, sessionToken.trim()),
        gt(developerEmbedSessions.expiresAt, new Date()),
      ),
    )
    .limit(1);
  if (!session) return null;

  const [tpl] = await db
    .select()
    .from(documentTemplates)
    .where(eq(documentTemplates.code, session.templateCode))
    .limit(1);
  if (!tpl) return null;

  const [brandingRow] = await db.select().from(hospitalBranding).limit(1);

  return {
    session: {
      sessionToken: session.sessionToken,
      organizationName: session.organizationName,
      templateCode: session.templateCode,
      externalPatientRef: session.externalPatientRef,
      externalPatientName: session.externalPatientName,
      externalEncounterRef: session.externalEncounterRef,
      primaryLang: session.primaryLang,
      secondaryLang: session.secondaryLang,
      theme: session.themeJson,
      prefillData: session.prefillDataJson,
      callbackOrigin: session.callbackOrigin,
      status: session.status,
      submittedDocumentUid: session.submittedDocumentUid,
      expiresAt: session.expiresAt.toISOString(),
    },
    template: tpl as unknown as DocumentTemplate,
    branding: (brandingRow as unknown as HospitalBranding) ?? DEFAULT_BRANDING,
  };
}

let ephemeralWebhookKey: Buffer | null = null;

function resolveWebhookSigningKey(): Buffer | string {
  const configured = (process.env['WEBHOOK_SIGNING_SECRET'] || process.env['STAFF_SESSION_SECRET'] || '').trim();
  if (configured.length >= 16) return configured;
  if (!ephemeralWebhookKey) {
    ephemeralWebhookKey = crypto.randomBytes(32);
  }
  return ephemeralWebhookKey;
}

async function dispatchSubmissionWebhook(webhookUrl: string, payload: Record<string, unknown>) {
  if (!webhookUrl || !isSafePublicWebhookUrl(webhookUrl)) return;
  try {
    const body = JSON.stringify(payload);
    const sig = crypto
      .createHmac('sha256', resolveWebhookSigningKey())
      .update(body)
      .digest('hex');
    await fetch(webhookUrl, {
      method: 'POST',
      redirect: 'error',
      headers: {
        'Content-Type': 'application/json',
        'X-OPES-Event': 'clinical_document.submitted',
        'X-OPES-Signature': `sha256=${sig}`,
      },
      body,
      signal: AbortSignal.timeout(4000),
    });
  } catch {
    // Non-blocking external webhook delivery
  }
}

export async function createHeadlessApiSubmission(params: {
  apiKey?: VerifiedDeveloperApiKey | null;
  organizationName: string;
  contactEmail: string;
  templateCode: string;
  patientName?: string;
  patientMrn?: string;
  patientDob?: string;
  encounterNumber?: string;
  authorName?: string;
  formData: Record<string, unknown>;
  finalize?: boolean;
  webhookUrl?: string;
  origin: string;
}) {
  const [tpl] = await db
    .select()
    .from(documentTemplates)
    .where(eq(documentTemplates.code, params.templateCode.trim()))
    .limit(1);
  if (!tpl) {
    throw new Error(`Template "${params.templateCode}" not found.`);
  }

  const [brandingRow] = await db.select().from(hospitalBranding).limit(1);
  const branding = (brandingRow as unknown as HospitalBranding) ?? DEFAULT_BRANDING;

  const uid = `DOC-API-${crypto.randomBytes(4).toString('hex').toUpperCase()}`;
  const verificationCode = `MCV-AP${crypto.randomBytes(4).toString('hex').toUpperCase()}`;
  const status = params.finalize ? 'FINALIZED' : 'DRAFT';
  const contentHash = crypto
    .createHash('sha256')
    .update(JSON.stringify({templateCode: tpl.code, formData: params.formData}))
    .digest('hex');

  const [created] = await db
    .insert(documentInstances)
    .values({
      uid,
      templateId: tpl.id,
      templateCode: tpl.code,
      templateVersion: tpl.currentVersion,
      title: tpl.title,
      departmentCode: tpl.departmentCode,
      documentType: tpl.documentType,
      patientName: (params.patientName || String(params.formData['patient_name'] || '')).slice(0, 140),
      patientMrn: (params.patientMrn || String(params.formData['patient_mrn'] || '')).slice(0, 80),
      patientDob: (params.patientDob || String(params.formData['patient_dob'] || '')).slice(0, 40),
      encounterNumber: (params.encounterNumber || '').slice(0, 80),
      status,
      authorName: (params.authorName || `${params.organizationName} EMR API`).slice(0, 140),
      authorEmail: params.contactEmail.slice(0, 160),
      versionNumber: 1,
      verificationCode,
      contentHash,
      formData: params.formData,
    })
    .returning();

  const cdsEvaluation = evaluateFullClinicalCds({
    formData: params.formData,
    patientDob: created!.patientDob,
  });

  const serializedDoc: DocumentInstance = {
    id: created!.id,
    uid: created!.uid,
    templateId: created!.templateId,
    templateCode: created!.templateCode,
    templateVersion: created!.templateVersion,
    title: created!.title,
    departmentCode: created!.departmentCode,
    documentType: created!.documentType as DocumentInstance['documentType'],
    status: created!.status as DocumentInstance['status'],
    patientName: created!.patientName,
    patientMrn: created!.patientMrn,
    patientDob: created!.patientDob,
    encounterNumber: created!.encounterNumber,
    authorName: created!.authorName,
    authorEmail: created!.authorEmail,
    cosignedByName: created!.cosignedByName,
    cosignedAt: created!.cosignedAt?.toISOString() ?? null,
    versionNumber: created!.versionNumber,
    verificationCode: created!.verificationCode,
    contentHash: created!.contentHash,
    formData: created!.formData as Record<string, unknown>,
    printCount: created!.printCount,
    createdAt: created!.createdAt.toISOString(),
    updatedAt: created!.updatedAt.toISOString(),
  };

  const fhirBundle = buildFhirBundle(
    serializedDoc,
    tpl as unknown as DocumentTemplate,
    branding,
  );

  const cleanOrigin = params.origin.replace(/\/+$/, '');
  const verifyUrl = `${cleanOrigin}/verify?code=${encodeURIComponent(verificationCode)}`;

  await appendChainedAuditEvent({
    action: 'EXTERNAL_API_DOCUMENT_SUBMITTED',
    actorName: params.organizationName,
    actorEmail: params.contactEmail,
    details: {
      documentUid: created!.uid,
      templateCode: tpl.code,
      verificationCode,
      criticalValuesCount: cdsEvaluation.criticalValues.length,
    },
  });

  const responsePayload = {
    documentId: created!.id,
    documentUid: created!.uid,
    templateCode: tpl.code,
    status: created!.status,
    verificationCode,
    verifyUrl,
    contentHashSha256: contentHash,
    cdsEvaluation,
    fhirBundle,
    createdAt: created!.createdAt.toISOString(),
  };

  const targetWebhook = params.webhookUrl || params.apiKey?.webhookUrl || '';
  if (targetWebhook) {
    void dispatchSubmissionWebhook(targetWebhook, {
      event: 'clinical_document.submitted',
      organizationName: params.organizationName,
      data: responsePayload,
    });
  }

  return responsePayload;
}

export async function submitEmbedSession(params: {
  sessionToken: string;
  formData: Record<string, unknown>;
  authorName?: string;
  finalize?: boolean;
  origin: string;
}) {
  const [session] = await db
    .select()
    .from(developerEmbedSessions)
    .where(
      and(
        eq(developerEmbedSessions.sessionToken, params.sessionToken.trim()),
        gt(developerEmbedSessions.expiresAt, new Date()),
      ),
    )
    .limit(1);

  if (!session) {
    throw new Error('Embed session is invalid or expired.');
  }

  let apiKeyRow: typeof developerApiKeys.$inferSelect | undefined;
  if (session.apiKeyId) {
    const [k] = await db
      .select()
      .from(developerApiKeys)
      .where(eq(developerApiKeys.id, session.apiKeyId))
      .limit(1);
    apiKeyRow = k;
  }

  const submitted = await createHeadlessApiSubmission({
    organizationName: session.organizationName || 'Embedded EMR Partner',
    contactEmail: apiKeyRow?.contactEmail || 'emr-embed@opeshealthsystems.org',
    templateCode: session.templateCode,
    patientName: session.externalPatientName,
    patientMrn: session.externalPatientRef,
    encounterNumber: session.externalEncounterRef,
    authorName: params.authorName,
    formData: params.formData,
    finalize: params.finalize ?? true,
    webhookUrl: session.webhookUrl || apiKeyRow?.webhookUrl || '',
    origin: params.origin,
  });

  await db
    .update(developerEmbedSessions)
    .set({
      status: 'SUBMITTED',
      submittedDocumentId: submitted.documentId,
      submittedDocumentUid: submitted.documentUid,
    })
    .where(eq(developerEmbedSessions.id, session.id));

  if (apiKeyRow) {
    await recordDeveloperApiUsage({
      apiKey: {
        id: apiKeyRow.id,
        keyPrefix: apiKeyRow.keyPrefix,
        organizationName: apiKeyRow.organizationName,
        productName: apiKeyRow.productName,
        contactEmail: apiKeyRow.contactEmail,
        planCode: apiKeyRow.planCode as DeveloperPlanCode,
        scopes: apiKeyRow.scopesJson,
        allowedOrigins: apiKeyRow.allowedOriginsJson,
        monthlyCallLimit: apiKeyRow.monthlyCallLimit,
        monthlyRenderLimit: apiKeyRow.monthlyRenderLimit,
        callsThisMonth: apiKeyRow.callsThisMonth,
        rendersThisMonth: apiKeyRow.rendersThisMonth,
        overagePricePer1kCents: apiKeyRow.overagePricePer1kCents,
        whiteLabelEnabled: apiKeyRow.whiteLabelEnabled,
        webhookUrl: apiKeyRow.webhookUrl,
      },
      endpoint: `/api/v1/forms-api/v1/embed/${session.sessionToken.slice(0, 12)}/submit`,
      method: 'POST',
      templateCode: session.templateCode,
      actionType: 'SUBMISSION_CREATE',
      statusCode: 201,
      latencyMs: 35,
      isRenderUnit: true,
    });
  }

  return submitted;
}
