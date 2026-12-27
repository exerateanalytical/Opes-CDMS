import crypto from 'node:crypto';
import os from 'node:os';
import {and, asc, desc, eq, inArray, lt, sql} from 'drizzle-orm';
import {db, pool} from '../db/index.ts';
import {
  auditEvents,
  blogPosts,
  chartDeficiencies,
  departmentOverrides,
  departments,
  documentInstances,
  hospitalBranding,
  hospitalOnboardingRequests,
  intakeSessions,
  intakeSubmissions,
  patients,
  paymentTransactions,
  platformSettings,
  tenants,
  users,
} from '../db/schema.ts';
import {getPlatformSettings, getDeepReadinessStatus} from './admin-platform-service.ts';
import {appendChainedAuditEvent} from './audit-chain.ts';
import {getSmtpConfigSummary, logOutboundMessage} from './enterprise-suite-automation.ts';
import {createStaffSessionToken, hashSecret} from './staff-auth.ts';

// ═══════════════════════════════════════════════════════════════════════════════
// 1. MULTI-CAMPUS TENANT ISOLATION RESOLVER
// ═══════════════════════════════════════════════════════════════════════════════

export type IsolationScope = 'patients' | 'documents' | 'vault';

export async function resolveCampusFilter(
  requestedTenantId: number | null | undefined,
  scope: IsolationScope,
): Promise<{tenantId: number | null; includeNullTenant: boolean; mode: string}> {
  const settings = await getPlatformSettings();
  const mode = settings.campusIsolationMode || 'STRICT_CAMPUS';
  if (!requestedTenantId || !Number.isInteger(requestedTenantId) || requestedTenantId <= 0) {
    return {tenantId: null, includeNullTenant: true, mode};
  }
  if (mode === 'INTAKE_ONLY' && (scope === 'patients' || scope === 'documents' || scope === 'vault')) {
    return {tenantId: null, includeNullTenant: true, mode};
  }
  if (mode === 'SHARED_PATIENTS' && scope === 'patients') {
    return {tenantId: null, includeNullTenant: true, mode};
  }
  const [tenantRow] = await db
    .select({id: tenants.id, isPrimary: tenants.isPrimary})
    .from(tenants)
    .where(eq(tenants.id, requestedTenantId))
    .limit(1);
  if (!tenantRow) {
    return {tenantId: null, includeNullTenant: true, mode};
  }
  return {
    tenantId: tenantRow.id,
    includeNullTenant: Boolean(tenantRow.isPrimary),
    mode,
  };
}

// ═══════════════════════════════════════════════════════════════════════════════
// 2. PUBLIC 60-SECOND CLINIC SELF-ONBOARDING & ADMIN APPROVAL QUEUE
// ═══════════════════════════════════════════════════════════════════════════════

function slugifyHospitalCode(input: string): string {
  const clean = input
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '')
    .slice(0, 40);
  return clean || `clinic-${crypto.randomBytes(2).toString('hex')}`;
}

async function provisionIsolatedHospitalTenant(input: {
  hospitalName: string;
  hospitalCode: string;
  facilityType?: string;
  city: string;
  country: string;
  adminName: string;
  adminEmail: string;
  adminPhone?: string;
  password: string;
  actorEmail: string;
}) {
  const normalizedEmail = input.adminEmail.trim().toLowerCase();
  const [existingUser] = await db.select({id: users.id}).from(users).where(eq(users.email, normalizedEmail)).limit(1);
  if (existingUser) {
    throw new Error('An account with that email already exists. Sign in or register with a unique administrator email.');
  }

  const baseSlug = slugifyHospitalCode(input.hospitalCode || input.hospitalName);
  const existing = await db.select({id: tenants.id}).from(tenants).where(eq(tenants.slug, baseSlug)).limit(1);
  const finalSlug = existing.length > 0 ? `${baseSlug}-${crypto.randomBytes(2).toString('hex')}` : baseSlug;

  const regionLabel = [input.city, input.country].filter(Boolean).join(', ') || 'primary';

  const [createdTenant] = await db
    .insert(tenants)
    .values({
      slug: finalSlug,
      name: input.hospitalName.trim(),
      region: regionLabel,
      storageBucket: `campus-${finalSlug}`,
      retentionDefaultYears: 7,
      complianceProfile: 'HIPAA_ISO15489',
      isPrimary: false,
      isActive: true,
    })
    .returning();

  // Seed tenant-scoped hospital branding so newly onboarded hospitals immediately get their own letterhead
  await db
    .insert(hospitalBranding)
    .values({
      slug: `tenant-${createdTenant.id}`,
      hospitalName: input.hospitalName.trim(),
      tagline: input.facilityType?.trim() || 'Clinical & Diagnostic Facility',
      address: regionLabel,
      phone: input.adminPhone?.trim() || '',
      emergencyPhone: input.adminPhone?.trim() || '',
      email: normalizedEmail,
      website: '',
      licenseNumber: '',
      authorizationNumber: '',
      facilityCategory: input.facilityType?.trim() || 'General Hospital',
      primaryColor: '#0F2B46',
      accentColor: '#B88B2E',
      headerLayout: 'CLASSIC',
      defaultPaperSize: 'A4',
      footerDisclaimer: `Official clinical record issued by ${input.hospitalName.trim()}. Verify authenticity via QR code.`,
    })
    .onConflictDoNothing({target: hospitalBranding.slug});

  const staffId = `CLN-${crypto.randomBytes(2).toString('hex').toUpperCase()}`;
  const initialPin = String(crypto.randomInt(1000, 10000));
  const passwordHash = hashSecret(input.password);
  const pinHash = hashSecret(initialPin);

  const [userRow] = await db
    .insert(users)
    .values({
      uid: `staff:${staffId.toLowerCase()}`,
      email: normalizedEmail,
      staffId,
      displayName: input.adminName.trim(),
      role: 'ADMIN',
      jobTitle: 'Hospital Administrator',
      departmentCode: 'ALL',
      phone: input.adminPhone?.trim() || '',
      defaultTenantId: createdTenant.id,
      passwordHash,
      pinHash,
      isActive: true,
    })
    .returning();

  await appendChainedAuditEvent({
    action: 'HOSPITAL_TENANT_PROVISIONED',
    actorName: input.adminName,
    actorEmail: input.actorEmail,
    details: {tenantId: createdTenant.id, slug: createdTenant.slug, hospitalName: createdTenant.name},
  });

  const token = createStaffSessionToken({
    uid: userRow.uid,
    email: userRow.email,
    name: userRow.displayName,
    role: userRow.role,
    staffId: userRow.staffId,
    authType: 'staff-password',
  });

  return {
    tenant: createdTenant,
    user: userRow,
    token,
    staffId: userRow.staffId,
    initialPin,
  };
}

export async function submitHospitalOnboarding(input: {
  hospitalName: string;
  hospitalCode?: string;
  city: string;
  country: string;
  facilityType: string;
  adminName: string;
  adminEmail: string;
  adminPhone?: string;
  password: string;
  selectedDepartments: string[];
  requestedMode?: 'INSTANT' | 'APPROVAL_REQUIRED';
}) {
  const settings = await getPlatformSettings();
  if (settings.onboardingMode === 'ADMIN_ONLY') {
    throw new Error('Public hospital self-registration is currently disabled. Contact the platform administrator.');
  }

  const normalizedAdminEmail = input.adminEmail.trim().toLowerCase();
  const [existingAccount] = await db
    .select({id: users.id})
    .from(users)
    .where(eq(users.email, normalizedAdminEmail))
    .limit(1);
  if (existingAccount) {
    throw new Error('An account with that email already exists. Sign in or use a unique administrator email.');
  }

  const effectiveMode =
    settings.onboardingMode === 'APPROVAL_REQUIRED' || input.requestedMode === 'APPROVAL_REQUIRED'
      ? 'APPROVAL_REQUIRED'
      : 'INSTANT';

  const requestCode = `ONB-${crypto.randomBytes(3).toString('hex').toUpperCase()}`;
  const cleanCode = slugifyHospitalCode(input.hospitalCode || input.hospitalName);

  if (effectiveMode === 'INSTANT') {
    const provisioned = await provisionIsolatedHospitalTenant({
      hospitalName: input.hospitalName,
      hospitalCode: cleanCode,
      facilityType: input.facilityType,
      city: input.city,
      country: input.country,
      adminName: input.adminName,
      adminEmail: input.adminEmail,
      adminPhone: input.adminPhone,
      password: input.password,
      actorEmail: input.adminEmail,
    });

    const [reqRow] = await db
      .insert(hospitalOnboardingRequests)
      .values({
        requestCode,
        hospitalName: input.hospitalName.trim(),
        hospitalCode: provisioned.tenant.slug,
        city: input.city.trim(),
        country: input.country.trim(),
        facilityType: input.facilityType.trim() || 'General Hospital',
        adminName: input.adminName.trim(),
        adminEmail: input.adminEmail.trim().toLowerCase(),
        adminPhone: input.adminPhone?.trim() || '',
        selectedDepartmentsJson: input.selectedDepartments,
        modeUsed: 'INSTANT',
        status: 'APPROVED',
        provisionedTenantId: provisioned.tenant.id,
        provisionedStaffId: provisioned.staffId,
        reviewerEmail: 'self-serve',
        reviewedAt: new Date(),
      })
      .returning();

    // Send welcome confirmation email via SMTP (graceful fallback to audit log if SMTP not configured)
    await logOutboundMessage({
      channel: 'EMAIL',
      recipient: input.adminEmail.trim().toLowerCase(),
      subject: `Welcome to OPES CDMS — ${input.hospitalName.trim()} Workspace Ready`,
      bodyPreview: `Your isolated hospital workspace "${input.hospitalName.trim()}" (${provisioned.tenant.slug}) is live. Admin Staff ID: ${provisioned.staffId}.`,
    });

    return {
      mode: 'INSTANT' as const,
      request: reqRow,
      tenant: provisioned.tenant,
      token: provisioned.token,
      initialPin: provisioned.initialPin,
      profile: {
        id: provisioned.user.id,
        uid: provisioned.user.uid,
        email: provisioned.user.email,
        staffId: provisioned.user.staffId,
        displayName: provisioned.user.displayName,
        role: provisioned.user.role,
        jobTitle: provisioned.user.jobTitle,
        departmentCode: provisioned.user.departmentCode,
        licenseNumber: provisioned.user.licenseNumber,
        phone: provisioned.user.phone,
        signatureDataUrl: provisioned.user.signatureDataUrl,
        defaultTenantId: provisioned.tenant.id,
      },
    };
  }

  // APPROVAL_REQUIRED flow: queue request & notify Admin via SMTP
  const [reqRow] = await db
    .insert(hospitalOnboardingRequests)
    .values({
      requestCode,
      hospitalName: input.hospitalName.trim(),
      hospitalCode: cleanCode,
      city: input.city.trim(),
      country: input.country.trim(),
      facilityType: input.facilityType.trim() || 'General Hospital',
      adminName: input.adminName.trim(),
      adminEmail: input.adminEmail.trim().toLowerCase(),
      adminPhone: input.adminPhone?.trim() || '',
      selectedDepartmentsJson: input.selectedDepartments,
      modeUsed: 'APPROVAL_REQUIRED',
      status: 'PENDING',
    })
    .returning();

  const notifyEmail = settings.alertRecipientEmail || process.env['SMTP_FROM'] || 'admin@opeshealth.demo';
  await logOutboundMessage({
    channel: 'EMAIL',
    recipient: notifyEmail,
    subject: `[OPES CDMS] New Hospital Access Request: ${input.hospitalName.trim()} (${requestCode})`,
    bodyPreview: `${input.adminName} (${input.adminEmail}) requested an OPES CDMS workspace for ${input.hospitalName} in ${input.city}, ${input.country}. Review in Admin Control Panel -> Institutions.`,
  });

  return {
    mode: 'APPROVAL_REQUIRED' as const,
    request: reqRow,
  };
}

export async function listOnboardingRequests() {
  return db.select().from(hospitalOnboardingRequests).orderBy(desc(hospitalOnboardingRequests.createdAt)).limit(100);
}

export async function approveOnboardingRequest(
  id: number,
  actor: {name: string; email: string},
  notes = '',
) {
  const [reqRow] = await db
    .select()
    .from(hospitalOnboardingRequests)
    .where(eq(hospitalOnboardingRequests.id, id))
    .limit(1);
  if (!reqRow) throw new Error('Onboarding request not found.');
  if (reqRow.status === 'APPROVED') return {request: reqRow, alreadyApproved: true};

  const tempPassword = `Opes-${crypto.randomBytes(4).toString('hex')}!`;
  const provisioned = await provisionIsolatedHospitalTenant({
    hospitalName: reqRow.hospitalName,
    hospitalCode: reqRow.hospitalCode,
    facilityType: reqRow.facilityType,
    city: reqRow.city,
    country: reqRow.country,
    adminName: reqRow.adminName,
    adminEmail: reqRow.adminEmail,
    adminPhone: reqRow.adminPhone,
    password: tempPassword,
    actorEmail: actor.email,
  });

  const [updated] = await db
    .update(hospitalOnboardingRequests)
    .set({
      status: 'APPROVED',
      provisionedTenantId: provisioned.tenant.id,
      provisionedStaffId: provisioned.staffId,
      reviewerEmail: actor.email,
      reviewerNotes: notes.trim(),
      reviewedAt: new Date(),
    })
    .where(eq(hospitalOnboardingRequests.id, id))
    .returning();

  await logOutboundMessage({
    channel: 'EMAIL',
    recipient: reqRow.adminEmail,
    subject: `OPES CDMS Workspace Approved — ${reqRow.hospitalName}`,
    bodyPreview: `Your hospital workspace has been approved. Staff ID: ${provisioned.staffId}. Temporary password has been issued by your administrator.`,
  });

  return {
    request: updated,
    tenant: provisioned.tenant,
    staffId: provisioned.staffId,
    temporaryPassword: tempPassword,
  };
}

export async function rejectOnboardingRequest(id: number, actor: {name: string; email: string}, notes = '') {
  const [updated] = await db
    .update(hospitalOnboardingRequests)
    .set({
      status: 'REJECTED',
      reviewerEmail: actor.email,
      reviewerNotes: notes.trim(),
      reviewedAt: new Date(),
    })
    .where(eq(hospitalOnboardingRequests.id, id))
    .returning();
  if (!updated) throw new Error('Onboarding request not found.');
  await appendChainedAuditEvent({
    action: 'HOSPITAL_ONBOARDING_REJECTED',
    actorName: actor.name,
    actorEmail: actor.email,
    details: {requestId: id, hospitalName: updated.hospitalName},
  });
  return updated;
}

// ═══════════════════════════════════════════════════════════════════════════════
// 3. 1-CLICK SIGNED DOCUMENT DELIVERY (REAL SMTP EMAIL + WHATSAPP SHARE URL)
// ═══════════════════════════════════════════════════════════════════════════════

export async function deliverDocumentSummary(input: {
  documentId: number;
  channel: 'EMAIL' | 'WHATSAPP' | 'BOTH';
  recipientEmail?: string;
  recipientPhone?: string;
  customMessage?: string;
  origin: string;
  actor: {name: string; email: string};
}) {
  const [doc] = await db
    .select()
    .from(documentInstances)
    .where(eq(documentInstances.id, input.documentId))
    .limit(1);
  if (!doc) throw new Error('Clinical document not found.');

  const verifyUrl = `${input.origin.replace(/\/+$/, '')}/verify?code=${encodeURIComponent(doc.verificationCode)}`;
  const summaryLines = [
    `OPES Clinical Document Summary`,
    `Document: ${doc.title} (${doc.uid})`,
    `Department: ${doc.departmentCode} · Status: ${doc.status}`,
    doc.patientName ? `Patient: ${doc.patientName}${doc.patientMrn ? ` (MRN: ${doc.patientMrn})` : ''}` : '',
    `Verification Code: ${doc.verificationCode}`,
    `Verify Authenticity Online: ${verifyUrl}`,
    input.customMessage ? `Note from ${input.actor.name}: ${input.customMessage.trim()}` : '',
  ].filter(Boolean);

  const messageText = summaryLines.join('\n');
  let emailResult: {delivered: boolean; provider: string; messageCode?: string} | null = null;

  if ((input.channel === 'EMAIL' || input.channel === 'BOTH') && input.recipientEmail?.trim()) {
    const logged = await logOutboundMessage({
      channel: 'EMAIL',
      recipient: input.recipientEmail.trim(),
      subject: `${doc.title} (${doc.uid}) — Verification Code ${doc.verificationCode}`,
      bodyPreview: messageText,
    });
    emailResult = {
      delivered: logged.status === 'SENT',
      provider: logged.provider,
      messageCode: logged.messageCode,
    };
  }

  let whatsappUrl: string | null = null;
  if (input.channel === 'WHATSAPP' || input.channel === 'BOTH') {
    const digitsOnly = (input.recipientPhone || '').replace(/[^\d]/g, '');
    const encoded = encodeURIComponent(messageText);
    whatsappUrl = digitsOnly ? `https://wa.me/${digitsOnly}?text=${encoded}` : `https://wa.me/?text=${encoded}`;
  }

  await appendChainedAuditEvent({
    action: 'DOCUMENT_DELIVERED_EXTERNAL',
    documentId: doc.id,
    actorName: input.actor.name,
    actorEmail: input.actor.email,
    details: {
      uid: doc.uid,
      channel: input.channel,
      recipientEmail: input.recipientEmail || '',
      hasWhatsappLink: Boolean(whatsappUrl),
      verificationCode: doc.verificationCode,
    },
  });

  return {
    documentUid: doc.uid,
    verificationCode: doc.verificationCode,
    verifyUrl,
    emailResult,
    whatsappUrl,
    messagePreview: messageText,
  };
}

// ═══════════════════════════════════════════════════════════════════════════════
// 4. PER-DEPARTMENT BRANDING OVERRIDES & AUTOMATED SLA REMINDERS
// ═══════════════════════════════════════════════════════════════════════════════

export async function listDepartmentOverrides() {
  return db.select().from(departmentOverrides).orderBy(asc(departmentOverrides.departmentCode));
}

export async function upsertDepartmentOverride(input: {
  departmentCode: string;
  tenantId?: number | null;
  customHeaderTitle: string;
  customSubtitle?: string;
  accentHex?: string;
  slaHours?: number;
  escalationEmail?: string;
  actor: {name: string; email: string};
}) {
  const code = input.departmentCode.trim().toUpperCase();
  const safeHex = /^#[0-9A-Fa-f]{6}$/.test(input.accentHex || '') ? input.accentHex! : '#0F2942';
  const [row] = await db
    .insert(departmentOverrides)
    .values({
      departmentCode: code,
      tenantId: input.tenantId ?? null,
      customHeaderTitle: input.customHeaderTitle.trim(),
      customSubtitle: input.customSubtitle?.trim() || '',
      accentHex: safeHex,
      slaHours: Math.max(1, Math.min(720, input.slaHours ?? 24)),
      escalationEmail: input.escalationEmail?.trim() || '',
      isActive: true,
      updatedByEmail: input.actor.email,
      updatedAt: new Date(),
    })
    .onConflictDoUpdate({
      target: departmentOverrides.departmentCode,
      set: {
        customHeaderTitle: input.customHeaderTitle.trim(),
        customSubtitle: input.customSubtitle?.trim() || '',
        accentHex: safeHex,
        slaHours: Math.max(1, Math.min(720, input.slaHours ?? 24)),
        escalationEmail: input.escalationEmail?.trim() || '',
        updatedByEmail: input.actor.email,
        updatedAt: new Date(),
      },
    })
    .returning();

  await appendChainedAuditEvent({
    action: 'ADMIN_DEPT_OVERRIDE_UPDATED',
    actorName: input.actor.name,
    actorEmail: input.actor.email,
    details: {departmentCode: code, slaHours: row.slaHours},
  });
  return row;
}

export async function deleteDepartmentOverride(departmentCode: string) {
  const code = departmentCode.trim().toUpperCase();
  const [deleted] = await db
    .delete(departmentOverrides)
    .where(eq(departmentOverrides.departmentCode, code))
    .returning();
  return deleted ?? null;
}

export async function runDepartmentSlaReminders(actor: {name: string; email: string}) {
  const [overrides, settings] = await Promise.all([listDepartmentOverrides(), getPlatformSettings()]);
  const slaByDept = new Map<string, {slaHours: number; escalationEmail: string}>();
  for (const o of overrides) {
    slaByDept.set(o.departmentCode, {slaHours: o.slaHours, escalationEmail: o.escalationEmail});
  }

  const cutoffDefault = new Date(Date.now() - 24 * 60 * 60 * 1000);
  const pendingDocs = await db
    .select({
      id: documentInstances.id,
      uid: documentInstances.uid,
      title: documentInstances.title,
      departmentCode: documentInstances.departmentCode,
      status: documentInstances.status,
      updatedAt: documentInstances.updatedAt,
      authorEmail: documentInstances.authorEmail,
    })
    .from(documentInstances)
    .where(and(eq(documentInstances.status, 'DRAFT'), lt(documentInstances.updatedAt, cutoffDefault)))
    .limit(50);

  let alertsSent = 0;
  const alertedDepts = new Set<string>();
  const nowMs = Date.now();

  for (const doc of pendingDocs) {
    const rule = slaByDept.get(doc.departmentCode);
    const limitHours = rule?.slaHours ?? 24;
    const ageHours = (nowMs - doc.updatedAt.getTime()) / (1000 * 60 * 60);
    if (ageHours < limitHours) continue;

    const recipient = rule?.escalationEmail || settings.alertRecipientEmail || doc.authorEmail;
    if (!recipient) continue;
    if (alertedDepts.has(`${doc.departmentCode}:${recipient}`)) continue;
    alertedDepts.add(`${doc.departmentCode}:${recipient}`);

    await logOutboundMessage({
      channel: 'EMAIL',
      recipient,
      subject: `[OPES CDMS SLA Reminder] Overdue ${doc.departmentCode} Chart (${doc.uid})`,
      bodyPreview: `Document ${doc.title} (${doc.uid}) in ${doc.departmentCode} has remained in DRAFT for ${Math.round(ageHours)}h (SLA limit: ${limitHours}h). Please review and sign off.`,
    });
    alertsSent += 1;
  }

  await appendChainedAuditEvent({
    action: 'ADMIN_SLA_REMINDERS_TRIGGERED',
    actorName: actor.name,
    actorEmail: actor.email,
    details: {evaluatedDrafts: pendingDocs.length, alertsSent},
  });

  return {evaluatedDrafts: pendingDocs.length, alertsSent};
}

// ═══════════════════════════════════════════════════════════════════════════════
// 5. ADMIN PRODUCTION MONITORING, HEALTH ALERTS & ONE-CLICK BACKUPS (JSON + SQL)
// ═══════════════════════════════════════════════════════════════════════════════

export async function getProductionMonitoringMetrics() {
  const [readiness, smtp, dbSizeRes, tableCountsRes, pendingReviewsRes, openDeficienciesRes, pendingOnboardingRes] =
    await Promise.all([
      getDeepReadinessStatus(),
      Promise.resolve(getSmtpConfigSummary()),
      pool.query<{db_size_bytes: string; db_size_pretty: string}>(
        `SELECT pg_database_size(current_database())::text AS db_size_bytes, pg_size_pretty(pg_database_size(current_database())) AS db_size_pretty`,
      ),
      pool.query<{table_name: string; row_estimate: string}>(
        `SELECT relname AS table_name, n_live_tup::text AS row_estimate FROM pg_stat_user_tables ORDER BY n_live_tup DESC LIMIT 12`,
      ),
      db.select({count: sql<number>`count(*)::int`}).from(documentInstances).where(eq(documentInstances.status, 'IN_REVIEW')),
      db
        .select({count: sql<number>`count(*)::int`})
        .from(chartDeficiencies)
        .where(inArray(chartDeficiencies.status, ['OPEN', 'IN_PROGRESS'])),
      db
        .select({count: sql<number>`count(*)::int`})
        .from(hospitalOnboardingRequests)
        .where(eq(hospitalOnboardingRequests.status, 'PENDING')),
    ]);

  const mem = process.memoryUsage();
  return {
    readiness,
    smtp,
    database: {
      sizeBytes: Number(dbSizeRes.rows[0]?.db_size_bytes ?? 0),
      sizePretty: dbSizeRes.rows[0]?.db_size_pretty ?? '0 bytes',
      topTables: tableCountsRes.rows.map((r) => ({
        tableName: r.table_name,
        rowEstimate: Number(r.row_estimate ?? 0),
      })),
    },
    runtime: {
      nodeVersion: process.version,
      uptimeSeconds: Math.round(process.uptime()),
      rssMb: Math.round(mem.rss / (1024 * 1024)),
      heapUsedMb: Math.round(mem.heapUsed / (1024 * 1024)),
      heapTotalMb: Math.round(mem.heapTotal / (1024 * 1024)),
      cpuCount: os.cpus().length,
      platform: `${os.platform()} ${os.arch()}`,
    },
    queues: {
      pendingReviews: pendingReviewsRes[0]?.count ?? 0,
      openDeficiencies: openDeficienciesRes[0]?.count ?? 0,
      pendingOnboarding: pendingOnboardingRes[0]?.count ?? 0,
    },
  };
}

export async function buildSanitizedJsonBackup(actor: {name: string; email: string}) {
  const [
    deptRows,
    brandingRows,
    tenantRows,
    settingsRows,
    userRows,
    patientRows,
    docRows,
    blogRows,
    intakeSessionRows,
    intakeSubRows,
    overrideRows,
    paymentRows,
    auditRows,
  ] = await Promise.all([
    db.select().from(departments),
    db.select().from(hospitalBranding),
    db.select().from(tenants),
    db.select().from(platformSettings),
    // Explicitly omit passwordHash & pinHash from downloadable backup
    db
      .select({
        id: users.id,
        uid: users.uid,
        email: users.email,
        staffId: users.staffId,
        displayName: users.displayName,
        role: users.role,
        jobTitle: users.jobTitle,
        departmentCode: users.departmentCode,
        defaultTenantId: users.defaultTenantId,
        isActive: users.isActive,
        createdAt: users.createdAt,
      })
      .from(users),
    db.select().from(patients),
    db.select().from(documentInstances),
    db.select().from(blogPosts),
    db.select().from(intakeSessions),
    db.select().from(intakeSubmissions),
    db.select().from(departmentOverrides),
    db.select().from(paymentTransactions),
    db.select().from(auditEvents).orderBy(desc(auditEvents.id)).limit(1000),
  ]);

  await appendChainedAuditEvent({
    action: 'ADMIN_BACKUP_JSON_EXPORTED',
    actorName: actor.name,
    actorEmail: actor.email,
    details: {patients: patientRows.length, documents: docRows.length},
  });

  return {
    backupVersion: '1.0.0',
    platform: 'OPES CDMS',
    exportedAt: new Date().toISOString(),
    exportedBy: actor.email,
    note: 'Sensitive credential hashes and MFA secrets are intentionally excluded.',
    data: {
      departments: deptRows,
      hospitalBranding: brandingRows,
      tenants: tenantRows,
      platformSettings: settingsRows,
      users: userRows,
      patients: patientRows,
      documents: docRows,
      blogPosts: blogRows,
      intakeSessions: intakeSessionRows,
      intakeSubmissions: intakeSubRows,
      departmentOverrides: overrideRows,
      paymentTransactions: paymentRows,
      recentAuditEvents: auditRows,
    },
  };
}

function sqlLiteral(val: unknown): string {
  if (val === null || val === undefined) return 'NULL';
  if (typeof val === 'boolean') return val ? 'TRUE' : 'FALSE';
  if (typeof val === 'number') return Number.isFinite(val) ? String(val) : 'NULL';
  if (val instanceof Date) return `'${val.toISOString().replace(/'/g, "''")}'`;
  if (typeof val === 'object') {
    return `'${JSON.stringify(val).replace(/'/g, "''")}'::jsonb`;
  }
  return `'${String(val).replace(/'/g, "''")}'`;
}

export async function buildSanitizedSqlBackup(actor: {name: string; email: string}): Promise<string> {
  const safeTables = [
    'departments',
    'hospital_branding',
    'tenants',
    'platform_settings',
    'department_overrides',
    'patients',
    'document_instances',
    'blog_posts',
    'intake_sessions',
    'intake_submissions',
    'payment_transactions',
  ];

  const lines: string[] = [
    `-- OPES CDMS Logical SQL Backup`,
    `-- Generated: ${new Date().toISOString()} by ${actor.email}`,
    `-- Note: Password hashes and MFA secrets are excluded. Run Drizzle migrations before restoring.`,
    `BEGIN;`,
    '',
  ];

  for (const table of safeTables) {
    // Allowlisted static table names only
    const res = await pool.query(`SELECT * FROM "${table}" LIMIT 5000`);
    if (res.rows.length === 0) continue;
    lines.push(`-- Table: ${table} (${res.rows.length} rows)`);
    for (const row of res.rows) {
      const cols = Object.keys(row);
      const colList = cols.map((c) => `"${c}"`).join(', ');
      const valList = cols.map((c) => sqlLiteral(row[c])).join(', ');
      lines.push(`INSERT INTO "${table}" (${colList}) VALUES (${valList}) ON CONFLICT DO NOTHING;`);
    }
    lines.push('');
  }

  lines.push(`COMMIT;`);

  await appendChainedAuditEvent({
    action: 'ADMIN_BACKUP_SQL_EXPORTED',
    actorName: actor.name,
    actorEmail: actor.email,
    details: {tablesExported: safeTables.length},
  });

  return lines.join('\n');
}
