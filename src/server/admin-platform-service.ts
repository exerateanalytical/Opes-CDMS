import crypto from 'node:crypto';
import fs from 'node:fs/promises';
import path from 'node:path';
import {and, asc, desc, eq, ilike, inArray, or, sql} from 'drizzle-orm';
import {db, formatDbError, pool, withDbRetry} from '../db/index.ts';
import {
  blogPostComments,
  blogPostRatings,
  blogPostRevisions,
  blogPosts,
  departmentOverrides,
  departments,
  documentInstances,
  documentTemplates,
  formSuggestions,
  intakeSessions,
  intakeSubmissions,
  mfaSecrets,
  outboundMessages,
  patients,
  paymentTransactions,
  platformSettings,
  tenants,
  users,
} from '../db/schema.ts';
import {appendChainedAuditEvent} from './audit-chain.ts';
import {getSmtpConfigSummary} from './enterprise-suite-automation.ts';
import {computeDocumentHash, generateVerificationCode} from './hash.ts';
import {SEO_100_BLOG_ARTICLES} from './seo-blog-catalog.ts';
import {hashSecret} from './staff-auth.ts';
import {DEMO_ACCOUNT_SPECS, seedDemoStaffAccounts} from './staff-repository.ts';

export interface BillingPlanConfig {
  code: string;
  name: string;
  monthlyUsdCents: number;
  monthlyXaf: number;
  description: string;
  features: string[];
}

export const DEFAULT_BILLING_PLANS: BillingPlanConfig[] = [
  {
    code: 'COMMUNITY_FREE',
    name: 'Community Hospital (Free)',
    monthlyUsdCents: 0,
    monthlyXaf: 0,
    description: 'Full access to all 1,472+ bilingual hospital clinical forms (1,560 total with Research Suite), QR verification, and core DMS.',
    features: ['All 31 hospital, ops & research departments', '20-language clinical forms & PDF export', 'Patient QR pre-check-in intake', 'Hash-chained audit trail'],
  },
  {
    code: 'MULTI_CAMPUS_PRO',
    name: 'Multi-Campus Clinical Pro',
    monthlyUsdCents: 14900,
    monthlyXaf: 90000,
    description: 'Multi-campus governance, HL7/FHIR integration, unlimited vault storage, and SLA routing.',
    features: ['Multi-campus tenant isolation', 'Unlimited Vault OCR & e-Signatures', 'PayPal & MTN MoMo institutional billing', 'Priority SMTP & PKI signing'],
  },
  {
    code: 'HEALTH_NETWORK',
    name: 'National Health Network',
    monthlyUsdCents: 39900,
    monthlyXaf: 240000,
    description: 'Enterprise district & regional hospital network deployment with dedicated compliance suite.',
    features: ['Unlimited campuses & clinicians', 'Custom MINSANTE / DHIS2 reporting', 'Dedicated legal hold & retention rules', '24/7 clinical deployment support'],
  },
];

const STARTER_BLOG_POSTS = [
  {
    slug: 'standardizing-bilingual-clinical-forms-across-29-departments',
    title: 'Standardizing Bilingual Clinical Forms Across 31 Hospital & Research Departments',
    category: 'Clinical Governance',
    summary: 'How structured, multilingual clinical documentation reduces charting errors, speeds triage handoffs, and keeps paper-and-digital hospital teams aligned.',
    seoDescription: 'Learn how OPES CDMS standardizes 1,560 governed clinical and research forms across 31 departments in 20 languages with bilingual PDF export and QR verification.',
    authorName: 'Dr. Samuel Okafor',
    authorEmail: 'admin@opeshealth.demo',
    status: 'PUBLISHED',
    content: `Hospitals across multilingual regions routinely lose hours each week reconciling mismatched paper templates, unversioned PDFs, and inconsistent handoff notes across Emergency, Maternity, Laboratory, and Surgical departments.

## Why Controlled Form Catalogs Matter

When each ward maintains its own copy of an informed consent or discharge summary, mandatory safety prompts—such as allergy checks, surgical laterality, and physician co-signature lines—quietly drift out of compliance. A centrally governed catalog solves this by pairing strict template versioning with instant bedside availability.

## Built-In 20-Language Bedside Support

OPES CDMS delivers every clinical form with real-time 20-language translation, bilingual PDF generation (supporting Latin, Arabic RTL, CJK, and Indic scripts), and instant verification QR codes so patients and clinicians always read the exact same clinical instructions in their preferred language.

## Live Clinical Safety Calculations

Inside the editor, clinicians benefit from deterministic bedside auto-scoring for NEWS2, Glasgow Coma Scale (GCS), APGAR, BMI, and Mean Arterial Pressure (MAP)—alongside automatic allergy cross-checks against prescribed medications.`,
  },
  {
    slug: 'zero-login-patient-qr-pre-check-in-for-busy-outpatient-clinics',
    title: 'Cutting Waiting-Room Bottlenecks with Zero-Login Patient QR Pre-Check-In',
    category: 'Patient Experience',
    summary: 'Replace clipboards and manual re-typing with waiting-room QR intake codes that let patients complete forms in their own language before reaching triage.',
    seoDescription: 'Discover how zero-login mobile QR pre-check-in eliminates waiting-room clipboards and converts patient submissions directly into structured hospital charts.',
    authorName: 'Adaeze Nwosu, RN',
    authorEmail: 'nurse.ada@opeshealth.demo',
    status: 'PUBLISHED',
    content: `Front-desk staff in outpatient and emergency clinics spend a large share of every shift re-keying handwritten patient demographics, allergy lists, and symptom histories from paper clipboards.

## How Waiting-Room QR Intake Works

1. Any nurse or admissions officer generates a waiting-room QR code linked to a specific clinical intake or consent form and hospital campus.
2. Patients scan the posted QR code on their own smartphone—with zero account creation or app download required.
3. Patients choose from 20 supported languages, complete their details on large touch-friendly controls, and sign directly with their finger.
4. Submissions arrive instantly in the department's Patient Intake Queue, where staff review and convert them into a linked patient profile and structured clinical record in a single click.

## Stronger Privacy, Cleaner Data

Patients never see internal hospital records, and every submission is logged with a confirmation code, timestamp, and campus identifier.`,
  },
  {
    slug: 'cryptographic-audit-chains-and-hipaa-iso-15489-retention',
    title: 'Tamper-Evident Audit Chains and ISO 15489 Retention for Modern Hospitals',
    category: 'Compliance & Security',
    summary: 'A practical guide to SHA-256 hash-chained audit trails, X.509 PDF signing, TOTP MFA enforcement, and four-eyes record disposition.',
    seoDescription: 'Understand how SHA-256 hash-chained audit logs, TOTP MFA, X.509 PDF signatures, and ISO 15489 retention schedules protect hospital medical records.',
    authorName: 'Dr. David Boateng',
    authorEmail: 'director@opeshealth.demo',
    status: 'PUBLISHED',
    content: `Medical records remain legally discoverable and clinically vital for 7 to 25+ years after a patient encounter. Proving that a finalized discharge summary or surgical consent has not been altered after signing requires cryptographic assurance—not just database timestamps.

## Hash-Chained Audit Ledger

Every document creation, co-signature, addendum, void, and administrative change in OPES CDMS is appended to a SHA-256 hash chain linking each event to the previous entry. Any out-of-band modification breaks the chain and is immediately detected by the integrity verifier.

## Role-Based Access Across All 14 Hospital Roles

From Emergency Physicians and Charge Nurses to Finance Officers, Pharmacists, Lab Technicians, and Hospital Administrators, access controls enforce least-privilege boundaries while preserving fast bedside ward PIN switching and live TOTP authenticator MFA.`,
  },
];

let defaultsEnsured = false;
let defaultsPromise: Promise<void> | null = null;

export async function ensurePlatformDefaultsSeeded(): Promise<void> {
  if (defaultsEnsured) return;
  if (!defaultsPromise) {
    defaultsPromise = runEnsurePlatformDefaultsSeeded().finally(() => {
      defaultsPromise = null;
    });
  }
  return defaultsPromise;
}

async function runEnsurePlatformDefaultsSeeded(): Promise<void> {
  try {
    const allDefaultDemoRoles = DEMO_ACCOUNT_SPECS.map((s) => s.role);
    await withDbRetry(() =>
      db
        .insert(platformSettings)
        .values({
          slug: 'default',
          billingEnabled: false,
          freeTierNotice:
            'OPES CDMS is currently running 100% free for all hospital departments and clinics. Future paid upgrades via PayPal and MTN MoMo are pre-wired and ready whenever enabled by an Administrator.',
          enabledDemoRoles: allDefaultDemoRoles,
          deletedDemoEmails: [],
          paypalMode: process.env['PAYPAL_MODE'] === 'live' ? 'live' : 'sandbox',
          mtnMomoEnvironment: (process.env['MTN_MOMO_ENV'] || 'sandbox').trim() || 'sandbox',
          billingPlansJson: DEFAULT_BILLING_PLANS,
          updatedByEmail: 'system',
        })
        .onConflictDoNothing({target: platformSettings.slug}),
    );

    // One-time safe upgrade for existing deployments that only had the original 4 hospital demo roles
    const [existingSettings] = await withDbRetry(() =>
      db
        .select({
          enabledDemoRoles: platformSettings.enabledDemoRoles,
          deletedDemoEmails: platformSettings.deletedDemoEmails,
        })
        .from(platformSettings)
        .where(eq(platformSettings.slug, 'default'))
        .limit(1),
    );
    if (existingSettings) {
      const currentEnabled = Array.isArray(existingSettings.enabledDemoRoles)
        ? (existingSettings.enabledDemoRoles as string[]).map((r) => String(r).toUpperCase())
        : [];
      const currentDeleted = Array.isArray(existingSettings.deletedDemoEmails)
        ? (existingSettings.deletedDemoEmails as string[]).map((e) => String(e).toLowerCase())
        : [];
      const newServiceSpecs = DEMO_ACCOUNT_SPECS.filter((s) => s.category === 'RESEARCH_AND_API');
      const hasAnyNewServiceRole = newServiceSpecs.some((s) => currentEnabled.includes(s.role));
      const anyNewServiceDeleted = newServiceSpecs.some((s) => currentDeleted.includes(s.email.toLowerCase()));
      if (!hasAnyNewServiceRole && !anyNewServiceDeleted) {
        const mergedRoles = Array.from(new Set([...currentEnabled, ...newServiceSpecs.map((s) => s.role)]));
        await db
          .update(platformSettings)
          .set({enabledDemoRoles: mergedRoles, updatedAt: new Date()})
          .where(eq(platformSettings.slug, 'default'));
      }
    }

    const existingTenants = await db.select({id: tenants.id}).from(tenants).limit(1);
    if (existingTenants.length === 0) {
      await db
        .insert(tenants)
        .values({
          slug: 'main-campus',
          name: 'Opes General Hospital — Main Campus',
          region: 'Central District',
          storageBucket: 'local-vault',
          retentionDefaultYears: 7,
          complianceProfile: 'HIPAA_ISO15489',
          isPrimary: true,
          isActive: true,
        })
        .onConflictDoNothing({target: tenants.slug});
    }

    // Idempotently seed & sync v1 SEO authority blog articles without overwriting admin-edited (v2+) posts
    const now = new Date();
    const existingBlogRows = await db
      .select({
        id: blogPosts.id,
        slug: blogPosts.slug,
        versionNumber: blogPosts.versionNumber,
        contentHash: blogPosts.contentHash,
      })
      .from(blogPosts);
    const existingBySlug = new Map(existingBlogRows.map((r) => [r.slug, r]));

    const missingRows = SEO_100_BLOG_ARTICLES.filter((art) => !existingBySlug.has(art.slug)).map((art) => ({
      slug: art.slug,
      title: art.title,
      category: art.category,
      summary: art.summary,
      content: art.content,
      authorName: art.authorName,
      authorEmail: art.authorEmail,
      coverImageUrl: '',
      seoDescription: art.seoDescription,
      seoKeywords: art.seoKeywords,
      readingMinutes: art.readingMinutes,
      relatedFormCodes: art.relatedFormCodes,
      versionNumber: 1,
      contentHash: art.contentHash,
      ratingSum: 0,
      ratingCount: 0,
      featured: art.featured,
      status: 'PUBLISHED' as const,
      publishedAt: new Date(now.getTime() - art.publishedDaysAgo * 86_400_000),
    }));

    if (missingRows.length > 0) {
      for (let i = 0; i < missingRows.length; i += 25) {
        await db
          .insert(blogPosts)
          .values(missingRows.slice(i, i + 25))
          .onConflictDoNothing({target: blogPosts.slug});
      }
    }

    for (const art of SEO_100_BLOG_ARTICLES) {
      const existing = existingBySlug.get(art.slug);
      if (existing && (existing.versionNumber ?? 1) === 1 && existing.contentHash !== art.contentHash) {
        await db
          .update(blogPosts)
          .set({
            title: art.title,
            category: art.category,
            summary: art.summary,
            content: art.content,
            seoDescription: art.seoDescription,
            seoKeywords: art.seoKeywords,
            readingMinutes: art.readingMinutes,
            relatedFormCodes: art.relatedFormCodes,
            contentHash: art.contentHash,
            featured: art.featured,
            updatedAt: now,
          })
          .where(eq(blogPosts.id, existing.id));
        await db
          .update(blogPostRevisions)
          .set({
            title: art.title,
            summary: art.summary,
            content: art.content,
            contentHash: art.contentHash,
          })
          .where(eq(blogPostRevisions.postId, existing.id));
      }
    }

    // Backfill v1 revision snapshots & hashes for any posts lacking a v1 entry
    const postsMissingHash = await db
      .select({
        id: blogPosts.id,
        slug: blogPosts.slug,
        title: blogPosts.title,
        summary: blogPosts.summary,
        content: blogPosts.content,
        contentHash: blogPosts.contentHash,
        versionNumber: blogPosts.versionNumber,
        authorName: blogPosts.authorName,
        authorEmail: blogPosts.authorEmail,
        publishedAt: blogPosts.publishedAt,
        createdAt: blogPosts.createdAt,
      })
      .from(blogPosts);

    const existingRevRows = await db
      .select({postId: blogPostRevisions.postId})
      .from(blogPostRevisions);
    const hasRevSet = new Set(existingRevRows.map((r) => r.postId));

    const revInserts: Array<typeof blogPostRevisions.$inferInsert> = [];
    for (const p of postsMissingHash) {
      const hash =
        p.contentHash && p.contentHash.length >= 16
          ? p.contentHash
          : crypto
              .createHash('sha256')
              .update(`${p.slug}|v${p.versionNumber}|${p.title}|${p.content}`, 'utf8')
              .digest('hex');

      if (!p.contentHash) {
        await db
          .update(blogPosts)
          .set({contentHash: hash})
          .where(eq(blogPosts.id, p.id));
      }

      if (!hasRevSet.has(p.id)) {
        revInserts.push({
          postId: p.id,
          versionNumber: p.versionNumber || 1,
          title: p.title,
          summary: p.summary,
          content: p.content,
          contentHash: hash,
          changeSummary: 'Initial peer-reviewed publication',
          editorName: p.authorName || 'OPES Editorial Team',
          editorEmail: p.authorEmail || 'editorial@opeshealth.org',
          createdAt: p.publishedAt ?? p.createdAt,
        });
      }
    }

    if (revInserts.length > 0) {
      for (let i = 0; i < revInserts.length; i += 25) {
        await db
          .insert(blogPostRevisions)
          .values(revInserts.slice(i, i + 25))
          .onConflictDoNothing();
      }
    }

    defaultsEnsured = true;
  } catch (err) {
    console.warn('[Platform Defaults Seed] Deferred:', formatDbError(err));
  }
}

// ─── Platform Settings & Demo Account Governance ────────────────────────────

export async function getPlatformSettings() {
  await ensurePlatformDefaultsSeeded();
  const [row] = await withDbRetry(() =>
    db
      .select()
      .from(platformSettings)
      .where(eq(platformSettings.slug, 'default'))
      .limit(1),
  );
  if (!row) {
    return {
      slug: 'default',
      billingEnabled: false,
      freeTierNotice: 'OPES CDMS is currently running 100% free.',
      enabledDemoRoles: DEMO_ACCOUNT_SPECS.map((s) => s.role),
      deletedDemoEmails: [] as string[],
      paypalMode: 'sandbox',
      mtnMomoEnvironment: 'sandbox',
      billingPlans: DEFAULT_BILLING_PLANS,
      campusIsolationMode: 'STRICT_CAMPUS' as 'STRICT_CAMPUS' | 'SHARED_PATIENTS' | 'INTAKE_ONLY',
      onboardingMode: 'INSTANT' as 'INSTANT' | 'APPROVAL_REQUIRED' | 'ADMIN_ONLY',
      alertRecipientEmail: '',
      updatedByEmail: '',
      updatedAt: new Date().toISOString(),
    };
  }
  const plans =
    Array.isArray(row.billingPlansJson) && (row.billingPlansJson as unknown[]).length > 0
      ? (row.billingPlansJson as BillingPlanConfig[])
      : DEFAULT_BILLING_PLANS;
  return {
    slug: row.slug,
    billingEnabled: row.billingEnabled,
    freeTierNotice: row.freeTierNotice,
    enabledDemoRoles: Array.isArray(row.enabledDemoRoles) ? (row.enabledDemoRoles as string[]) : [],
    deletedDemoEmails: Array.isArray(row.deletedDemoEmails) ? (row.deletedDemoEmails as string[]) : [],
    paypalMode: row.paypalMode,
    mtnMomoEnvironment: row.mtnMomoEnvironment,
    billingPlans: plans,
    campusIsolationMode: (row.campusIsolationMode || 'STRICT_CAMPUS') as
      | 'STRICT_CAMPUS'
      | 'SHARED_PATIENTS'
      | 'INTAKE_ONLY',
    onboardingMode: (row.onboardingMode || 'INSTANT') as 'INSTANT' | 'APPROVAL_REQUIRED' | 'ADMIN_ONLY',
    alertRecipientEmail: row.alertRecipientEmail || '',
    updatedByEmail: row.updatedByEmail,
    updatedAt: row.updatedAt.toISOString(),
  };
}

export async function getPublicAuthConfig() {
  const settings = await getPlatformSettings();
  const envAllowed = process.env['ALLOW_DEMO_LOGIN'] !== 'false';
  const enabledRoles = envAllowed
    ? DEMO_ACCOUNT_SPECS.filter(
        (spec) =>
          settings.enabledDemoRoles.includes(spec.role) &&
          !settings.deletedDemoEmails.includes(spec.email.toLowerCase()),
      ).map((spec) => ({
        role: spec.role,
        staffId: spec.staffId,
        displayName: spec.displayName,
        jobTitle: spec.jobTitle,
        category: spec.category,
        dashboardLabel: spec.dashboardLabel,
      }))
    : [];
  return {
    demoLoginAllowed: envAllowed && enabledRoles.length > 0,
    enabledDemoAccounts: enabledRoles,
    billingEnabled: settings.billingEnabled,
    freeTierNotice: settings.freeTierNotice,
    onboardingMode: settings.onboardingMode,
    campusIsolationMode: settings.campusIsolationMode,
  };
}

export async function updatePlatformSettings(input: {
  billingEnabled?: boolean;
  freeTierNotice?: string;
  enabledDemoRoles?: string[];
  paypalMode?: 'sandbox' | 'live';
  mtnMomoEnvironment?: string;
  billingPlans?: BillingPlanConfig[];
  campusIsolationMode?: 'STRICT_CAMPUS' | 'SHARED_PATIENTS' | 'INTAKE_ONLY';
  onboardingMode?: 'INSTANT' | 'APPROVAL_REQUIRED' | 'ADMIN_ONLY';
  alertRecipientEmail?: string;
  actorName: string;
  actorEmail: string;
}) {
  await ensurePlatformDefaultsSeeded();
  const current = await getPlatformSettings();
  const allowedDemoRoleSet = new Set<string>(DEMO_ACCOUNT_SPECS.map((s) => s.role));
  const nextEnabledDemoRoles = input.enabledDemoRoles
    ? Array.from(new Set(input.enabledDemoRoles.map((r) => r.toUpperCase()))).filter((r) =>
        allowedDemoRoleSet.has(r),
      )
    : current.enabledDemoRoles;

  await db
    .update(platformSettings)
    .set({
      ...(input.billingEnabled !== undefined ? {billingEnabled: input.billingEnabled} : {}),
      ...(input.freeTierNotice !== undefined ? {freeTierNotice: input.freeTierNotice.trim()} : {}),
      ...(input.enabledDemoRoles !== undefined ? {enabledDemoRoles: nextEnabledDemoRoles} : {}),
      ...(input.paypalMode !== undefined ? {paypalMode: input.paypalMode} : {}),
      ...(input.mtnMomoEnvironment !== undefined ? {mtnMomoEnvironment: input.mtnMomoEnvironment.trim()} : {}),
      ...(input.billingPlans !== undefined ? {billingPlansJson: input.billingPlans} : {}),
      ...(input.campusIsolationMode !== undefined ? {campusIsolationMode: input.campusIsolationMode} : {}),
      ...(input.onboardingMode !== undefined ? {onboardingMode: input.onboardingMode} : {}),
      ...(input.alertRecipientEmail !== undefined ? {alertRecipientEmail: input.alertRecipientEmail.trim()} : {}),
      updatedByEmail: input.actorEmail,
      updatedAt: new Date(),
    })
    .where(eq(platformSettings.slug, 'default'));

  await appendChainedAuditEvent({
    action: 'ADMIN_PLATFORM_SETTINGS_UPDATED',
    actorName: input.actorName,
    actorEmail: input.actorEmail,
    details: {
      billingEnabled: input.billingEnabled ?? current.billingEnabled,
      enabledDemoRoles: nextEnabledDemoRoles,
      paypalMode: input.paypalMode ?? current.paypalMode,
      mtnMomoEnvironment: input.mtnMomoEnvironment ?? current.mtnMomoEnvironment,
      campusIsolationMode: input.campusIsolationMode ?? current.campusIsolationMode,
      onboardingMode: input.onboardingMode ?? current.onboardingMode,
    },
  });

  return getPlatformSettings();
}

export async function deleteDemoAccountByRole(roleInput: string, actor: {name: string; email: string}) {
  const roleUpper = roleInput.trim().toUpperCase();
  const spec = DEMO_ACCOUNT_SPECS.find((s) => s.role === roleUpper);
  if (!spec) throw new Error('Unknown demo account role.');

  // Guard: do not allow deleting the demo admin if actor IS that demo admin and no other active admin exists
  if (spec.email.toLowerCase() === actor.email.toLowerCase()) {
    const otherAdmins = await db
      .select({id: users.id})
      .from(users)
      .where(
        and(
          eq(users.role, 'ADMIN'),
          eq(users.isActive, true),
          sql`lower(${users.email}) <> ${spec.email.toLowerCase()}`,
        ),
      );
    if (otherAdmins.length === 0) {
      throw new Error('Create another active Administrator account before deleting the Demo Admin account.');
    }
  }

  await ensurePlatformDefaultsSeeded();
  const current = await getPlatformSettings();
  const nextRoles = current.enabledDemoRoles.filter((r) => r !== roleUpper);
  const nextDeleted = Array.from(new Set([...current.deletedDemoEmails, spec.email.toLowerCase()]));

  await db
    .update(platformSettings)
    .set({
      enabledDemoRoles: nextRoles,
      deletedDemoEmails: nextDeleted,
      updatedByEmail: actor.email,
      updatedAt: new Date(),
    })
    .where(eq(platformSettings.slug, 'default'));

  await db.delete(users).where(sql`lower(${users.email}) = ${spec.email.toLowerCase()}`);

  await appendChainedAuditEvent({
    action: 'ADMIN_DEMO_ACCOUNT_DELETED',
    actorName: actor.name,
    actorEmail: actor.email,
    details: {role: roleUpper, email: spec.email},
  });

  return getPlatformSettings();
}

export async function restoreDemoAccountByRole(roleInput: string, actor: {name: string; email: string}) {
  const roleUpper = roleInput.trim().toUpperCase();
  const spec = DEMO_ACCOUNT_SPECS.find((s) => s.role === roleUpper);
  if (!spec) throw new Error('Unknown demo account role.');

  await ensurePlatformDefaultsSeeded();
  const current = await getPlatformSettings();
  const nextRoles = Array.from(new Set([...current.enabledDemoRoles, roleUpper]));
  const nextDeleted = current.deletedDemoEmails.filter((e) => e !== spec.email.toLowerCase());

  await db
    .update(platformSettings)
    .set({
      enabledDemoRoles: nextRoles,
      deletedDemoEmails: nextDeleted,
      updatedByEmail: actor.email,
      updatedAt: new Date(),
    })
    .where(eq(platformSettings.slug, 'default'));

  await seedDemoStaffAccounts(roleUpper);

  await appendChainedAuditEvent({
    action: 'ADMIN_DEMO_ACCOUNT_RESTORED',
    actorName: actor.name,
    actorEmail: actor.email,
    details: {role: roleUpper, email: spec.email},
  });

  return getPlatformSettings();
}

// ─── Admin Forms Catalog Manager ────────────────────────────────────────────

export async function listAdminForms(params: {
  q?: string;
  department?: string;
  status?: string;
  page?: number;
  limit?: number;
}) {
  const page = Math.max(1, params.page ?? 1);
  const limit = Math.min(100, Math.max(10, params.limit ?? 25));
  const offset = (page - 1) * limit;

  const conds = [];
  if (params.department && params.department !== 'ALL') {
    conds.push(eq(documentTemplates.departmentCode, params.department.toUpperCase()));
  }
  if (params.status && params.status !== 'ALL') {
    conds.push(eq(documentTemplates.status, params.status.toUpperCase()));
  }
  if (params.q && params.q.trim()) {
    const like = `%${params.q.trim()}%`;
    conds.push(
      or(
        ilike(documentTemplates.code, like),
        ilike(documentTemplates.title, like),
        ilike(documentTemplates.category, like),
        ilike(documentTemplates.departmentCode, like),
      ),
    );
  }

  const whereClause = conds.length > 0 ? and(...conds) : undefined;
  const [countRow] = await db
    .select({total: sql<number>`count(*)::int`})
    .from(documentTemplates)
    .where(whereClause);

  const items = await db
    .select({
      id: documentTemplates.id,
      code: documentTemplates.code,
      title: documentTemplates.title,
      departmentCode: documentTemplates.departmentCode,
      documentType: documentTemplates.documentType,
      category: documentTemplates.category,
      currentVersion: documentTemplates.currentVersion,
      status: documentTemplates.status,
      pageSize: documentTemplates.pageSize,
      isCustom: documentTemplates.isCustom,
      downloadCount: documentTemplates.downloadCount,
      updatedAt: documentTemplates.updatedAt,
    })
    .from(documentTemplates)
    .where(whereClause)
    .orderBy(desc(documentTemplates.isCustom), asc(documentTemplates.code))
    .limit(limit)
    .offset(offset);

  return {
    total: countRow?.total ?? 0,
    page,
    limit,
    items: items.map((r) => ({...r, updatedAt: r.updatedAt.toISOString()})),
  };
}

export async function setAdminFormStatus(
  code: string,
  status: 'ACTIVE' | 'DRAFT' | 'RETIRED',
  actor: {name: string; email: string},
) {
  const [updated] = await db
    .update(documentTemplates)
    .set({status, updatedAt: new Date()})
    .where(sql`upper(${documentTemplates.code}) = ${code.trim().toUpperCase()}`)
    .returning();
  if (!updated) throw new Error('Form template not found.');
  await appendChainedAuditEvent({
    templateCode: updated.code,
    action: 'ADMIN_FORM_STATUS_CHANGED',
    actorName: actor.name,
    actorEmail: actor.email,
    details: {code: updated.code, status},
  });
  return updated;
}

export async function deleteAdminForm(code: string, actor: {name: string; email: string}) {
  const [tpl] = await db
    .select()
    .from(documentTemplates)
    .where(sql`upper(${documentTemplates.code}) = ${code.trim().toUpperCase()}`)
    .limit(1);
  if (!tpl) throw new Error('Form template not found.');

  const [usage] = await db
    .select({cnt: sql<number>`count(*)::int`})
    .from(documentInstances)
    .where(eq(documentInstances.templateId, tpl.id));

  if ((usage?.cnt ?? 0) > 0) {
    // Protect clinical referential integrity: retire instead of orphan patient records
    const [retired] = await db
      .update(documentTemplates)
      .set({status: 'RETIRED', updatedAt: new Date()})
      .where(eq(documentTemplates.id, tpl.id))
      .returning();
    await appendChainedAuditEvent({
      templateCode: tpl.code,
      action: 'ADMIN_FORM_RETIRED_REFERENCED',
      actorName: actor.name,
      actorEmail: actor.email,
      details: {code: tpl.code, referencedRecords: usage?.cnt ?? 0},
    });
    return {
      deleted: false,
      retiredInstead: true,
      message: `Template ${tpl.code} is referenced by ${usage?.cnt} saved clinical record(s) and was retired instead to preserve medical-legal integrity.`,
      template: retired,
    };
  }

  await db.delete(documentTemplates).where(eq(documentTemplates.id, tpl.id));
  await appendChainedAuditEvent({
    templateCode: tpl.code,
    action: 'ADMIN_FORM_DELETED',
    actorName: actor.name,
    actorEmail: actor.email,
    details: {code: tpl.code, title: tpl.title},
  });
  return {deleted: true, retiredInstead: false, code: tpl.code};
}

// ─── Admin Users & Staff Manager ────────────────────────────────────────────

export async function listAdminUsersWithMfa() {
  const [userRows, mfaRows] = await Promise.all([
    db.select().from(users).orderBy(desc(users.createdAt)),
    db.select({userEmail: mfaSecrets.userEmail, enabled: mfaSecrets.enabled}).from(mfaSecrets),
  ]);
  const mfaMap = new Map(mfaRows.map((m) => [m.userEmail.toLowerCase(), m.enabled]));
  const demoEmails = new Set(DEMO_ACCOUNT_SPECS.map((d) => d.email.toLowerCase()));
  return userRows.map((u) => ({
    id: u.id,
    uid: u.uid,
    email: u.email,
    displayName: u.displayName,
    role: u.role,
    departmentCode: u.departmentCode,
    jobTitle: u.jobTitle,
    facility: u.facility,
    staffId: u.staffId,
    isActive: u.isActive,
    defaultTenantId: u.defaultTenantId,
    hasPin: Boolean(u.pinHash),
    hasPassword: Boolean(u.passwordHash),
    mfaEnabled: Boolean(mfaMap.get(u.email.toLowerCase())),
    isDemoAccount: demoEmails.has(u.email.toLowerCase()),
    createdAt: u.createdAt.toISOString(),
  }));
}

export async function adminUpdateUser(input: {
  id: number;
  displayName?: string;
  role?: string;
  departmentCode?: string | null;
  jobTitle?: string;
  facility?: string;
  defaultTenantId?: number | null;
  isActive?: boolean;
  password?: string;
  pin?: string;
  actor: {id: number; name: string; email: string};
}) {
  const [target] = await db.select().from(users).where(eq(users.id, input.id)).limit(1);
  if (!target) throw new Error('User not found.');

  // Guard: do not deactivate or demote the last active ADMIN
  const demotingAdmin = target.role === 'ADMIN' && input.role && input.role !== 'ADMIN';
  const deactivatingAdmin = target.role === 'ADMIN' && input.isActive === false;
  if (demotingAdmin || deactivatingAdmin) {
    const otherAdmins = await db
      .select({id: users.id})
      .from(users)
      .where(and(eq(users.role, 'ADMIN'), eq(users.isActive, true), sql`${users.id} <> ${target.id}`));
    if (otherAdmins.length === 0) {
      throw new Error('Cannot demote or deactivate the last active Hospital Administrator.');
    }
  }

  const [updated] = await db
    .update(users)
    .set({
      ...(input.displayName !== undefined ? {displayName: input.displayName.trim()} : {}),
      ...(input.role !== undefined ? {role: input.role} : {}),
      ...(input.departmentCode !== undefined ? {departmentCode: input.departmentCode || null} : {}),
      ...(input.jobTitle !== undefined ? {jobTitle: input.jobTitle.trim()} : {}),
      ...(input.facility !== undefined ? {facility: input.facility.trim()} : {}),
      ...(input.defaultTenantId !== undefined ? {defaultTenantId: input.defaultTenantId} : {}),
      ...(input.isActive !== undefined ? {isActive: input.isActive} : {}),
      ...(input.password && input.password.trim().length >= 6
        ? {passwordHash: hashSecret(input.password.trim())}
        : {}),
      ...(input.pin && /^\d{4,6}$/.test(input.pin.trim()) ? {pinHash: hashSecret(input.pin.trim())} : {}),
      updatedAt: new Date(),
    })
    .where(eq(users.id, target.id))
    .returning();

  await appendChainedAuditEvent({
    action: 'ADMIN_USER_UPDATED',
    actorName: input.actor.name,
    actorEmail: input.actor.email,
    details: {targetEmail: target.email, role: updated?.role, isActive: updated?.isActive},
  });
  return updated;
}

export async function adminResetUserMfa(id: number, actor: {name: string; email: string}) {
  const [target] = await db.select().from(users).where(eq(users.id, id)).limit(1);
  if (!target) throw new Error('User not found.');
  await db.delete(mfaSecrets).where(eq(mfaSecrets.userEmail, target.email.toLowerCase()));
  await appendChainedAuditEvent({
    action: 'ADMIN_USER_MFA_RESET',
    actorName: actor.name,
    actorEmail: actor.email,
    details: {targetEmail: target.email},
  });
  return {reset: true, email: target.email};
}

export async function adminDeleteUser(id: number, actor: {id: number; name: string; email: string}) {
  const [target] = await db.select().from(users).where(eq(users.id, id)).limit(1);
  if (!target) throw new Error('User not found.');
  if (target.id === actor.id || target.email.toLowerCase() === actor.email.toLowerCase()) {
    throw new Error('You cannot delete your own active Administrator account.');
  }
  if (target.role === 'ADMIN' && target.isActive) {
    const otherAdmins = await db
      .select({id: users.id})
      .from(users)
      .where(and(eq(users.role, 'ADMIN'), eq(users.isActive, true), sql`${users.id} <> ${target.id}`));
    if (otherAdmins.length === 0) {
      throw new Error('Cannot delete the last active Hospital Administrator.');
    }
  }

  // If deleting a demo account, also record in platform_settings so it won't auto-reseed
  const demoSpec = DEMO_ACCOUNT_SPECS.find((d) => d.email.toLowerCase() === target.email.toLowerCase());
  if (demoSpec) {
    await deleteDemoAccountByRole(demoSpec.role, {name: actor.name, email: actor.email});
    return {deleted: true, id: target.id, email: target.email};
  }

  await db.delete(mfaSecrets).where(eq(mfaSecrets.userEmail, target.email.toLowerCase()));
  await db.delete(users).where(eq(users.id, target.id));
  await appendChainedAuditEvent({
    action: 'ADMIN_USER_DELETED',
    actorName: actor.name,
    actorEmail: actor.email,
    details: {deletedEmail: target.email, deletedRole: target.role},
  });
  return {deleted: true, id: target.id, email: target.email};
}

// ─── Admin Institutions / Campuses Manager ──────────────────────────────────

export async function listInstitutions() {
  await ensurePlatformDefaultsSeeded();
  const rows = await db.select().from(tenants).orderBy(desc(tenants.isPrimary), asc(tenants.name));
  return rows.map((t) => ({
    ...t,
    createdAt: t.createdAt.toISOString(),
    updatedAt: t.updatedAt.toISOString(),
  }));
}

export async function createInstitution(input: {
  name: string;
  slug?: string;
  region?: string;
  complianceProfile?: string;
  retentionDefaultYears?: number;
  isPrimary?: boolean;
  actor: {name: string; email: string};
}) {
  const baseSlug = (input.slug || input.name)
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-|-$/g, '')
    .slice(0, 48);
  const slug = baseSlug || `campus-${crypto.randomBytes(3).toString('hex')}`;

  if (input.isPrimary) {
    await db.update(tenants).set({isPrimary: false, updatedAt: new Date()});
  }

  const [created] = await db
    .insert(tenants)
    .values({
      slug,
      name: input.name.trim(),
      region: (input.region || 'primary').trim(),
      complianceProfile: (input.complianceProfile || 'HIPAA_ISO15489').trim(),
      retentionDefaultYears: input.retentionDefaultYears ?? 7,
      isPrimary: Boolean(input.isPrimary),
      isActive: true,
    })
    .returning();

  await appendChainedAuditEvent({
    action: 'ADMIN_INSTITUTION_CREATED',
    actorName: input.actor.name,
    actorEmail: input.actor.email,
    details: {slug: created!.slug, name: created!.name},
  });
  return {...created!, createdAt: created!.createdAt.toISOString(), updatedAt: created!.updatedAt.toISOString()};
}

export async function updateInstitution(input: {
  id: number;
  name?: string;
  region?: string;
  complianceProfile?: string;
  retentionDefaultYears?: number;
  isPrimary?: boolean;
  isActive?: boolean;
  actor: {name: string; email: string};
}) {
  const [target] = await db.select().from(tenants).where(eq(tenants.id, input.id)).limit(1);
  if (!target) throw new Error('Institution not found.');

  if (input.isPrimary) {
    await db.update(tenants).set({isPrimary: false, updatedAt: new Date()});
  }

  const [updated] = await db
    .update(tenants)
    .set({
      ...(input.name !== undefined ? {name: input.name.trim()} : {}),
      ...(input.region !== undefined ? {region: input.region.trim()} : {}),
      ...(input.complianceProfile !== undefined ? {complianceProfile: input.complianceProfile.trim()} : {}),
      ...(input.retentionDefaultYears !== undefined ? {retentionDefaultYears: input.retentionDefaultYears} : {}),
      ...(input.isPrimary !== undefined ? {isPrimary: input.isPrimary} : {}),
      ...(input.isActive !== undefined ? {isActive: input.isActive} : {}),
      updatedAt: new Date(),
    })
    .where(eq(tenants.id, target.id))
    .returning();

  await appendChainedAuditEvent({
    action: 'ADMIN_INSTITUTION_UPDATED',
    actorName: input.actor.name,
    actorEmail: input.actor.email,
    details: {id: target.id, name: updated?.name, isPrimary: updated?.isPrimary, isActive: updated?.isActive},
  });
  return {...updated!, createdAt: updated!.createdAt.toISOString(), updatedAt: updated!.updatedAt.toISOString()};
}

export async function deleteInstitution(id: number, actor: {name: string; email: string}) {
  const all = await db.select().from(tenants);
  const target = all.find((t) => t.id === id);
  if (!target) throw new Error('Institution not found.');
  if (all.length <= 1) throw new Error('Cannot delete the only remaining institution.');
  if (target.isPrimary) {
    throw new Error('Set another institution as Primary before deleting this campus.');
  }
  await db.delete(tenants).where(eq(tenants.id, id));
  await appendChainedAuditEvent({
    action: 'ADMIN_INSTITUTION_DELETED',
    actorName: actor.name,
    actorEmail: actor.email,
    details: {id, slug: target.slug, name: target.name},
  });
  return {deleted: true, id};
}

// ─── Blog CMS (Public + Admin) ──────────────────────────────────────────────

function slugifyTitle(text: string): string {
  return text
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-|-$/g, '')
    .slice(0, 90);
}

function computeBlogContentHash(slug: string, versionNumber: number, title: string, content: string): string {
  return crypto
    .createHash('sha256')
    .update(`${slug}|v${versionNumber}|${title}|${content}`, 'utf8')
    .digest('hex');
}

function estimateReadingMins(content: string): number {
  const words = content.trim().split(/\s+/).filter(Boolean).length;
  return Math.max(2, Math.min(25, Math.round(words / 185) + 1));
}

export async function listPublicBlogPosts(params?: {
  category?: string;
  q?: string;
  page?: number;
  limit?: number;
}) {
  await ensurePlatformDefaultsSeeded();
  const conds = [eq(blogPosts.status, 'PUBLISHED')];
  if (params?.category && params.category !== 'ALL') {
    conds.push(eq(blogPosts.category, params.category));
  }
  if (params?.q && params.q.trim()) {
    const like = `%${params.q.trim()}%`;
    conds.push(
      or(
        ilike(blogPosts.title, like),
        ilike(blogPosts.summary, like),
        ilike(blogPosts.seoKeywords, like),
        ilike(blogPosts.content, like),
      )!,
    );
  }

  const allPublishedCategories = await db
    .select({
      category: blogPosts.category,
      count: sql<number>`count(*)::int`,
    })
    .from(blogPosts)
    .where(eq(blogPosts.status, 'PUBLISHED'))
    .groupBy(blogPosts.category)
    .orderBy(asc(blogPosts.category));

  const totalRows = await db
    .select({count: sql<number>`count(*)::int`})
    .from(blogPosts)
    .where(and(...conds));
  const total = totalRows[0]?.count ?? 0;

  const limit = Math.min(Math.max(params?.limit ?? 120, 1), 150);
  const page = Math.max(params?.page ?? 1, 1);
  const offset = (page - 1) * limit;

  const rows = await db
    .select()
    .from(blogPosts)
    .where(and(...conds))
    .orderBy(desc(blogPosts.featured), desc(blogPosts.publishedAt), desc(blogPosts.createdAt))
    .limit(limit)
    .offset(offset);

  // Aggregate visible comment counts per post in one fast query
  const commentCounts = await db
    .select({
      postId: blogPostComments.postId,
      count: sql<number>`count(*)::int`,
    })
    .from(blogPostComments)
    .where(eq(blogPostComments.status, 'VISIBLE'))
    .groupBy(blogPostComments.postId);
  const commentCountMap = new Map(commentCounts.map((r) => [r.postId, r.count]));

  const posts = rows.map((p) => ({
    ...p,
    ratingAvg: p.ratingCount > 0 ? Number((p.ratingSum / p.ratingCount).toFixed(2)) : 0,
    commentCount: commentCountMap.get(p.id) ?? 0,
    publishedAt: p.publishedAt?.toISOString() ?? null,
    createdAt: p.createdAt.toISOString(),
    updatedAt: p.updatedAt.toISOString(),
  }));

  return {
    posts,
    total,
    page,
    limit,
    totalPages: Math.max(1, Math.ceil(total / limit)),
    categories: allPublishedCategories,
  };
}

export async function getPublicBlogPostBySlug(
  slug: string,
  options?: {voterKey?: string; includeHiddenComments?: boolean},
) {
  await ensurePlatformDefaultsSeeded();
  const [post] = await db
    .select()
    .from(blogPosts)
    .where(and(eq(blogPosts.slug, slug.trim().toLowerCase()), eq(blogPosts.status, 'PUBLISHED')))
    .limit(1);
  if (!post) return null;

  const commentConds = [eq(blogPostComments.postId, post.id)];
  if (!options?.includeHiddenComments) {
    commentConds.push(eq(blogPostComments.status, 'VISIBLE'));
  }

  const [comments, revisions, relatedRows, myRatingRow] = await Promise.all([
    db
      .select()
      .from(blogPostComments)
      .where(and(...commentConds))
      .orderBy(desc(blogPostComments.createdAt))
      .limit(200),
    db
      .select()
      .from(blogPostRevisions)
      .where(eq(blogPostRevisions.postId, post.id))
      .orderBy(desc(blogPostRevisions.versionNumber))
      .limit(50),
    db
      .select({
        id: blogPosts.id,
        slug: blogPosts.slug,
        title: blogPosts.title,
        category: blogPosts.category,
        summary: blogPosts.summary,
        readingMinutes: blogPosts.readingMinutes,
        versionNumber: blogPosts.versionNumber,
        ratingSum: blogPosts.ratingSum,
        ratingCount: blogPosts.ratingCount,
        publishedAt: blogPosts.publishedAt,
      })
      .from(blogPosts)
      .where(and(eq(blogPosts.status, 'PUBLISHED'), eq(blogPosts.category, post.category)))
      .orderBy(desc(blogPosts.featured), desc(blogPosts.publishedAt))
      .limit(5),
    options?.voterKey
      ? db
          .select({rating: blogPostRatings.rating})
          .from(blogPostRatings)
          .where(and(eq(blogPostRatings.postId, post.id), eq(blogPostRatings.voterKey, options.voterKey)))
          .limit(1)
      : Promise.resolve([]),
  ]);

  const relatedPosts = relatedRows
    .filter((r) => r.id !== post.id)
    .slice(0, 4)
    .map((r) => ({
      ...r,
      ratingAvg: r.ratingCount > 0 ? Number((r.ratingSum / r.ratingCount).toFixed(2)) : 0,
      publishedAt: r.publishedAt?.toISOString() ?? null,
    }));

  return {
    post: {
      ...post,
      ratingAvg: post.ratingCount > 0 ? Number((post.ratingSum / post.ratingCount).toFixed(2)) : 0,
      commentCount: comments.filter((c) => c.status === 'VISIBLE').length,
      publishedAt: post.publishedAt?.toISOString() ?? null,
      createdAt: post.createdAt.toISOString(),
      updatedAt: post.updatedAt.toISOString(),
    },
    comments: comments.map((c) => ({
      id: c.id,
      postId: c.postId,
      authorName: c.authorName,
      authorRole: c.authorRole,
      isVerifiedStaff: c.isVerifiedStaff,
      body: c.body,
      status: c.status,
      moderatedBy: c.moderatedBy,
      moderatedAt: c.moderatedAt?.toISOString() ?? null,
      createdAt: c.createdAt.toISOString(),
    })),
    revisions: revisions.map((r) => ({
      id: r.id,
      versionNumber: r.versionNumber,
      title: r.title,
      summary: r.summary,
      content: r.content,
      contentHash: r.contentHash,
      changeSummary: r.changeSummary,
      editorName: r.editorName,
      createdAt: r.createdAt.toISOString(),
    })),
    userRating: myRatingRow[0]?.rating ?? null,
    relatedPosts,
  };
}

export async function ratePublicBlogPost(input: {
  slug: string;
  rating: number;
  voterKey: string;
  voterName?: string;
}) {
  await ensurePlatformDefaultsSeeded();
  const [post] = await db
    .select({id: blogPosts.id, slug: blogPosts.slug})
    .from(blogPosts)
    .where(and(eq(blogPosts.slug, input.slug.trim().toLowerCase()), eq(blogPosts.status, 'PUBLISHED')))
    .limit(1);
  if (!post) throw new Error('Blog article not found.');

  const clampedRating = Math.min(5, Math.max(1, Math.round(input.rating)));
  const [existing] = await db
    .select({id: blogPostRatings.id})
    .from(blogPostRatings)
    .where(and(eq(blogPostRatings.postId, post.id), eq(blogPostRatings.voterKey, input.voterKey)))
    .limit(1);

  if (existing) {
    await db
      .update(blogPostRatings)
      .set({
        rating: clampedRating,
        voterName: (input.voterName || '').trim().slice(0, 120),
        updatedAt: new Date(),
      })
      .where(eq(blogPostRatings.id, existing.id));
  } else {
    await db.insert(blogPostRatings).values({
      postId: post.id,
      voterKey: input.voterKey,
      voterName: (input.voterName || '').trim().slice(0, 120),
      rating: clampedRating,
    });
  }

  const [agg] = await db
    .select({
      ratingSum: sql<number>`coalesce(sum(${blogPostRatings.rating}), 0)::int`,
      ratingCount: sql<number>`count(*)::int`,
    })
    .from(blogPostRatings)
    .where(eq(blogPostRatings.postId, post.id));

  const ratingSum = agg?.ratingSum ?? clampedRating;
  const ratingCount = agg?.ratingCount ?? 1;

  await db
    .update(blogPosts)
    .set({ratingSum, ratingCount})
    .where(eq(blogPosts.id, post.id));

  return {
    ratingAvg: ratingCount > 0 ? Number((ratingSum / ratingCount).toFixed(2)) : 0,
    ratingCount,
    userRating: clampedRating,
  };
}

export async function addPublicBlogComment(input: {
  slug: string;
  authorName: string;
  authorRole?: string;
  authorEmail?: string;
  isVerifiedStaff?: boolean;
  body: string;
}) {
  await ensurePlatformDefaultsSeeded();
  const [post] = await db
    .select({id: blogPosts.id})
    .from(blogPosts)
    .where(and(eq(blogPosts.slug, input.slug.trim().toLowerCase()), eq(blogPosts.status, 'PUBLISHED')))
    .limit(1);
  if (!post) throw new Error('Blog article not found.');

  const [created] = await db
    .insert(blogPostComments)
    .values({
      postId: post.id,
      authorName: input.authorName.trim().slice(0, 120),
      authorRole: (input.authorRole || '').trim().slice(0, 120),
      authorEmail: (input.authorEmail || '').trim().slice(0, 160),
      isVerifiedStaff: Boolean(input.isVerifiedStaff),
      body: input.body.trim().slice(0, 2000),
      status: 'VISIBLE',
    })
    .returning();

  return {
    id: created!.id,
    postId: created!.postId,
    authorName: created!.authorName,
    authorRole: created!.authorRole,
    isVerifiedStaff: created!.isVerifiedStaff,
    body: created!.body,
    status: created!.status,
    moderatedBy: created!.moderatedBy,
    moderatedAt: created!.moderatedAt?.toISOString() ?? null,
    createdAt: created!.createdAt.toISOString(),
  };
}

export async function moderateBlogComment(input: {
  commentId: number;
  status: 'VISIBLE' | 'HIDDEN';
  actor: {name: string; email: string};
}) {
  const [existing] = await db
    .select()
    .from(blogPostComments)
    .where(eq(blogPostComments.id, input.commentId))
    .limit(1);
  if (!existing) throw new Error('Comment not found.');

  const [updated] = await db
    .update(blogPostComments)
    .set({
      status: input.status,
      moderatedBy: input.actor.email,
      moderatedAt: new Date(),
    })
    .where(eq(blogPostComments.id, input.commentId))
    .returning();

  await appendChainedAuditEvent({
    action: 'ADMIN_BLOG_COMMENT_MODERATED',
    actorName: input.actor.name,
    actorEmail: input.actor.email,
    details: {commentId: input.commentId, postId: existing.postId, status: input.status},
  });

  return {
    id: updated!.id,
    status: updated!.status,
    moderatedBy: updated!.moderatedBy,
    moderatedAt: updated!.moderatedAt?.toISOString() ?? null,
  };
}

export async function deleteBlogComment(commentId: number, actor: {name: string; email: string}) {
  const [existing] = await db
    .select()
    .from(blogPostComments)
    .where(eq(blogPostComments.id, commentId))
    .limit(1);
  if (!existing) throw new Error('Comment not found.');

  await db.delete(blogPostComments).where(eq(blogPostComments.id, commentId));
  await appendChainedAuditEvent({
    action: 'ADMIN_BLOG_COMMENT_DELETED',
    actorName: actor.name,
    actorEmail: actor.email,
    details: {commentId, postId: existing.postId, authorName: existing.authorName},
  });
  return {deleted: true, id: commentId};
}

export async function listAdminBlogPosts() {
  await ensurePlatformDefaultsSeeded();
  const rows = await db.select().from(blogPosts).orderBy(desc(blogPosts.updatedAt));
  return rows.map((p) => ({
    ...p,
    ratingAvg: p.ratingCount > 0 ? Number((p.ratingSum / p.ratingCount).toFixed(2)) : 0,
    publishedAt: p.publishedAt?.toISOString() ?? null,
    createdAt: p.createdAt.toISOString(),
    updatedAt: p.updatedAt.toISOString(),
  }));
}

export async function createBlogPost(input: {
  title: string;
  slug?: string;
  category?: string;
  summary: string;
  content: string;
  coverImageUrl?: string;
  seoDescription?: string;
  seoKeywords?: string;
  relatedFormCodes?: string[];
  featured?: boolean;
  changeSummary?: string;
  status: 'DRAFT' | 'PUBLISHED';
  authorName: string;
  authorEmail: string;
}) {
  const base = slugifyTitle(input.slug || input.title) || `post-${crypto.randomBytes(3).toString('hex')}`;
  const existing = await db.select({id: blogPosts.id}).from(blogPosts).where(eq(blogPosts.slug, base)).limit(1);
  const slug = existing.length > 0 ? `${base}-${crypto.randomBytes(2).toString('hex')}` : base;
  const contentHash = computeBlogContentHash(slug, 1, input.title.trim(), input.content.trim());

  const [created] = await db
    .insert(blogPosts)
    .values({
      slug,
      title: input.title.trim(),
      category: (input.category || 'Clinical Governance').trim(),
      summary: input.summary.trim(),
      content: input.content.trim(),
      coverImageUrl: (input.coverImageUrl || '').trim(),
      seoDescription: (input.seoDescription || input.summary).trim().slice(0, 160),
      seoKeywords: (input.seoKeywords || '').trim().slice(0, 300),
      readingMinutes: estimateReadingMins(input.content),
      relatedFormCodes: input.relatedFormCodes ?? [],
      versionNumber: 1,
      contentHash,
      featured: Boolean(input.featured),
      status: input.status,
      authorName: input.authorName,
      authorEmail: input.authorEmail,
      publishedAt: input.status === 'PUBLISHED' ? new Date() : null,
    })
    .returning();

  await db.insert(blogPostRevisions).values({
    postId: created!.id,
    versionNumber: 1,
    title: created!.title,
    summary: created!.summary,
    content: created!.content,
    contentHash,
    changeSummary: (input.changeSummary || 'Initial publication').trim().slice(0, 240),
    editorName: input.authorName,
    editorEmail: input.authorEmail,
  });

  await appendChainedAuditEvent({
    action: 'ADMIN_BLOG_POST_CREATED',
    actorName: input.authorName,
    actorEmail: input.authorEmail,
    details: {slug: created!.slug, status: created!.status, versionNumber: 1},
  });
  return {
    ...created!,
    ratingAvg: 0,
    publishedAt: created!.publishedAt?.toISOString() ?? null,
    createdAt: created!.createdAt.toISOString(),
    updatedAt: created!.updatedAt.toISOString(),
  };
}

export async function updateBlogPost(input: {
  id: number;
  title?: string;
  slug?: string;
  category?: string;
  summary?: string;
  content?: string;
  coverImageUrl?: string;
  seoDescription?: string;
  seoKeywords?: string;
  relatedFormCodes?: string[];
  featured?: boolean;
  changeSummary?: string;
  status?: 'DRAFT' | 'PUBLISHED';
  actor: {name: string; email: string};
}) {
  const [existing] = await db.select().from(blogPosts).where(eq(blogPosts.id, input.id)).limit(1);
  if (!existing) throw new Error('Blog post not found.');

  const nextStatus = input.status ?? (existing.status as 'DRAFT' | 'PUBLISHED');
  const nextPublishedAt =
    nextStatus === 'PUBLISHED' ? existing.publishedAt ?? new Date() : null;
  const nextTitle = input.title !== undefined ? input.title.trim() : existing.title;
  const nextSummary = input.summary !== undefined ? input.summary.trim() : existing.summary;
  const nextContent = input.content !== undefined ? input.content.trim() : existing.content;
  const nextSlug = input.slug !== undefined && input.slug.trim() ? slugifyTitle(input.slug) : existing.slug;
  const contentChanged =
    nextTitle !== existing.title || nextSummary !== existing.summary || nextContent !== existing.content;
  const nextVersion = contentChanged ? (existing.versionNumber || 1) + 1 : existing.versionNumber || 1;
  const nextHash = computeBlogContentHash(nextSlug, nextVersion, nextTitle, nextContent);

  const [updated] = await db
    .update(blogPosts)
    .set({
      title: nextTitle,
      slug: nextSlug,
      ...(input.category !== undefined ? {category: input.category.trim()} : {}),
      summary: nextSummary,
      content: nextContent,
      ...(input.coverImageUrl !== undefined ? {coverImageUrl: input.coverImageUrl.trim()} : {}),
      ...(input.seoDescription !== undefined ? {seoDescription: input.seoDescription.trim().slice(0, 160)} : {}),
      ...(input.seoKeywords !== undefined ? {seoKeywords: input.seoKeywords.trim().slice(0, 300)} : {}),
      ...(input.relatedFormCodes !== undefined ? {relatedFormCodes: input.relatedFormCodes} : {}),
      ...(input.featured !== undefined ? {featured: input.featured} : {}),
      readingMinutes: estimateReadingMins(nextContent),
      versionNumber: nextVersion,
      contentHash: nextHash,
      status: nextStatus,
      publishedAt: nextPublishedAt,
      updatedAt: new Date(),
    })
    .where(eq(blogPosts.id, existing.id))
    .returning();

  if (contentChanged) {
    await db
      .insert(blogPostRevisions)
      .values({
        postId: existing.id,
        versionNumber: nextVersion,
        title: nextTitle,
        summary: nextSummary,
        content: nextContent,
        contentHash: nextHash,
        changeSummary: (input.changeSummary || `Editorial revision v${nextVersion}`).trim().slice(0, 240),
        editorName: input.actor.name,
        editorEmail: input.actor.email,
      })
      .onConflictDoNothing();
  }

  await appendChainedAuditEvent({
    action: 'ADMIN_BLOG_POST_UPDATED',
    actorName: input.actor.name,
    actorEmail: input.actor.email,
    details: {id: existing.id, slug: updated!.slug, status: updated!.status, versionNumber: nextVersion},
  });

  return {
    ...updated!,
    ratingAvg: updated!.ratingCount > 0 ? Number((updated!.ratingSum / updated!.ratingCount).toFixed(2)) : 0,
    publishedAt: updated!.publishedAt?.toISOString() ?? null,
    createdAt: updated!.createdAt.toISOString(),
    updatedAt: updated!.updatedAt.toISOString(),
  };
}

export async function deleteBlogPost(id: number, actor: {name: string; email: string}) {
  const [existing] = await db.select().from(blogPosts).where(eq(blogPosts.id, id)).limit(1);
  if (!existing) throw new Error('Blog post not found.');
  await db.delete(blogPosts).where(eq(blogPosts.id, id));
  await appendChainedAuditEvent({
    action: 'ADMIN_BLOG_POST_DELETED',
    actorName: actor.name,
    actorEmail: actor.email,
    details: {id, slug: existing.slug, title: existing.title},
  });
  return {deleted: true, id};
}

// ─── Billing & Payments (PayPal REST v2 + MTN MoMo Collections) ─────────────

function getPaymentProviderReadiness() {
  const paypalConfigured = Boolean(
    (process.env['PAYPAL_CLIENT_ID'] || '').trim() && (process.env['PAYPAL_CLIENT_SECRET'] || '').trim(),
  );
  const mtnMomoConfigured = Boolean(
    (process.env['MTN_MOMO_SUBSCRIPTION_KEY'] || '').trim() &&
      (process.env['MTN_MOMO_API_USER'] || '').trim() &&
      (process.env['MTN_MOMO_API_KEY'] || '').trim(),
  );
  return {
    paypalConfigured,
    mtnMomoConfigured,
    mtnMomoCallbackUrl: (process.env['MTN_MOMO_CALLBACK_URL'] || '').trim() || null,
  };
}

export async function getPublicBillingStatus() {
  const settings = await getPlatformSettings();
  const readiness = getPaymentProviderReadiness();
  return {
    billingEnabled: settings.billingEnabled,
    freeTierNotice: settings.freeTierNotice,
    plans: settings.billingPlans,
    providers: {
      paypal: {configured: readiness.paypalConfigured, mode: settings.paypalMode},
      mtnMomo: {configured: readiness.mtnMomoConfigured, environment: settings.mtnMomoEnvironment},
    },
  };
}

export async function getAdminPaymentsSummary() {
  const [settings, txRows] = await Promise.all([
    getPlatformSettings(),
    db.select().from(paymentTransactions).orderBy(desc(paymentTransactions.createdAt)).limit(50),
  ]);
  const readiness = getPaymentProviderReadiness();
  return {
    billingEnabled: settings.billingEnabled,
    freeTierNotice: settings.freeTierNotice,
    paypalMode: settings.paypalMode,
    mtnMomoEnvironment: settings.mtnMomoEnvironment,
    plans: settings.billingPlans,
    readiness,
    transactions: txRows.map((t) => ({
      ...t,
      createdAt: t.createdAt.toISOString(),
      updatedAt: t.updatedAt.toISOString(),
    })),
  };
}

async function getPayPalAccessToken(mode: string): Promise<{baseUrl: string; accessToken: string}> {
  const clientId = (process.env['PAYPAL_CLIENT_ID'] || '').trim();
  const clientSecret = (process.env['PAYPAL_CLIENT_SECRET'] || '').trim();
  if (!clientId || !clientSecret) {
    throw new Error(
      'PayPal credentials are not configured yet. Add PAYPAL_CLIENT_ID and PAYPAL_CLIENT_SECRET to your server .env file.',
    );
  }
  const baseUrl = mode === 'live' ? 'https://api-m.paypal.com' : 'https://api-m.sandbox.paypal.com';
  const authHeader = Buffer.from(`${clientId}:${clientSecret}`).toString('base64');
  const res = await fetch(`${baseUrl}/v1/oauth2/token`, {
    method: 'POST',
    headers: {
      Authorization: `Basic ${authHeader}`,
      'Content-Type': 'application/x-www-form-urlencoded',
    },
    body: 'grant_type=client_credentials',
  });
  if (!res.ok) {
    const errText = await res.text().catch(() => '');
    throw new Error(`PayPal authentication failed (${res.status}): ${errText.slice(0, 140)}`);
  }
  const data = (await res.json()) as {access_token?: string};
  if (!data.access_token) throw new Error('PayPal token response missing access_token.');
  return {baseUrl, accessToken: data.access_token};
}

export async function createPayPalOrder(input: {
  planCode: string;
  currency?: string;
  tenantId?: number | null;
  returnUrl?: string;
  cancelUrl?: string;
  actor: {name: string; email: string};
}) {
  const settings = await getPlatformSettings();
  const plan =
    settings.billingPlans.find((p) => p.code === input.planCode) || settings.billingPlans[1] || DEFAULT_BILLING_PLANS[1]!;
  if (plan.monthlyUsdCents <= 0) {
    throw new Error('Selected plan is Free ($0.00) and requires no payment.');
  }

  const reference = `PAYPAL-${crypto.randomBytes(5).toString('hex').toUpperCase()}`;
  const currency = (input.currency || 'USD').toUpperCase();
  const valueStr = (plan.monthlyUsdCents / 100).toFixed(2);
  const {baseUrl, accessToken} = await getPayPalAccessToken(settings.paypalMode);

  const res = await fetch(`${baseUrl}/v2/checkout/orders`, {
    method: 'POST',
    headers: {
      Authorization: `Bearer ${accessToken}`,
      'Content-Type': 'application/json',
      'PayPal-Request-Id': reference,
    },
    body: JSON.stringify({
      intent: 'CAPTURE',
      purchase_units: [
        {
          reference_id: reference,
          description: `OPES CDMS — ${plan.name}`,
          amount: {currency_code: currency, value: valueStr},
        },
      ],
      ...(input.returnUrl || input.cancelUrl
        ? {
            application_context: {
              brand_name: 'OPES CDMS',
              ...(input.returnUrl ? {return_url: input.returnUrl} : {}),
              ...(input.cancelUrl ? {cancel_url: input.cancelUrl} : {}),
            },
          }
        : {}),
    }),
  });

  if (!res.ok) {
    const errText = await res.text().catch(() => '');
    throw new Error(`PayPal order creation failed (${res.status}): ${errText.slice(0, 160)}`);
  }

  const order = (await res.json()) as {
    id: string;
    status: string;
    links?: Array<{rel: string; href: string}>;
  };
  const approveUrl = order.links?.find((l) => l.rel === 'approve')?.href ?? null;

  const [tx] = await db
    .insert(paymentTransactions)
    .values({
      reference,
      provider: 'PAYPAL',
      planCode: plan.code,
      amountCents: plan.monthlyUsdCents,
      currency,
      payerIdentifier: input.actor.email,
      externalId: order.id,
      status: 'PENDING',
      tenantId: input.tenantId ?? null,
      metadataJson: {mode: settings.paypalMode, orderStatus: order.status, approveUrl},
      createdByEmail: input.actor.email,
    })
    .returning();

  await appendChainedAuditEvent({
    action: 'PAYMENT_PAYPAL_ORDER_CREATED',
    actorName: input.actor.name,
    actorEmail: input.actor.email,
    details: {reference, externalId: order.id, amountCents: plan.monthlyUsdCents, currency},
  });

  return {
    transaction: {...tx!, createdAt: tx!.createdAt.toISOString(), updatedAt: tx!.updatedAt.toISOString()},
    orderId: order.id,
    approveUrl,
  };
}

export async function capturePayPalOrder(orderId: string, actor: {name: string; email: string}) {
  const settings = await getPlatformSettings();
  const {baseUrl, accessToken} = await getPayPalAccessToken(settings.paypalMode);

  const res = await fetch(`${baseUrl}/v2/checkout/orders/${encodeURIComponent(orderId)}/capture`, {
    method: 'POST',
    headers: {
      Authorization: `Bearer ${accessToken}`,
      'Content-Type': 'application/json',
    },
  });

  if (!res.ok) {
    const errText = await res.text().catch(() => '');
    throw new Error(`PayPal capture failed (${res.status}): ${errText.slice(0, 160)}`);
  }

  const captureData = (await res.json()) as {id: string; status: string};
  const finalStatus = captureData.status === 'COMPLETED' ? 'COMPLETED' : 'FAILED';

  const [updated] = await db
    .update(paymentTransactions)
    .set({
      status: finalStatus,
      metadataJson: {capturedAt: new Date().toISOString(), paypalStatus: captureData.status},
      updatedAt: new Date(),
    })
    .where(eq(paymentTransactions.externalId, orderId))
    .returning();

  await appendChainedAuditEvent({
    action: 'PAYMENT_PAYPAL_ORDER_CAPTURED',
    actorName: actor.name,
    actorEmail: actor.email,
    details: {orderId, status: finalStatus},
  });

  return {orderId, status: finalStatus, transaction: updated ?? null};
}

export async function handlePayPalWebhook(
  payload: Record<string, unknown>,
  headers: Record<string, string | string[] | undefined> = {},
) {
  const eventType = String(payload['event_type'] ?? '');
  const resource = (payload['resource'] as Record<string, unknown> | undefined) ?? {};
  const relatedIds =
    (
      (resource['supplementary_data'] as Record<string, unknown> | undefined)?.[
        'related_ids'
      ] as Record<string, unknown> | undefined
    ) ?? {};
  const externalId = String(relatedIds['order_id'] ?? resource['id'] ?? '').trim();
  if (!externalId) return {processed: false};

  const [existingTx] = await db
    .select()
    .from(paymentTransactions)
    .where(and(eq(paymentTransactions.provider, 'PAYPAL'), eq(paymentTransactions.externalId, externalId)))
    .limit(1);
  if (!existingTx) {
    throw new Error('WEBHOOK_VERIFICATION_FAILED: Unknown PayPal transaction reference.');
  }

  const settings = await getPlatformSettings();
  const {baseUrl, accessToken} = await getPayPalAccessToken(settings.paypalMode);
  const webhookId = (process.env['PAYPAL_WEBHOOK_ID'] || '').trim();

  if (webhookId) {
    const readHeader = (name: string) => {
      const val = headers[name.toLowerCase()];
      return Array.isArray(val) ? String(val[0] ?? '') : String(val ?? '');
    };
    const transmissionId = readHeader('paypal-transmission-id');
    const transmissionTime = readHeader('paypal-transmission-time');
    const certUrl = readHeader('paypal-cert-url');
    const authAlgo = readHeader('paypal-auth-algo');
    const transmissionSig = readHeader('paypal-transmission-sig');
    if (!transmissionId || !transmissionTime || !certUrl || !authAlgo || !transmissionSig) {
      throw new Error('WEBHOOK_VERIFICATION_FAILED: Missing PayPal webhook signature headers.');
    }
    const verifyRes = await fetch(`${baseUrl}/v1/notifications/verify-webhook-signature`, {
      method: 'POST',
      headers: {
        Authorization: `Bearer ${accessToken}`,
        'Content-Type': 'application/json',
      },
      body: JSON.stringify({
        auth_algo: authAlgo,
        cert_url: certUrl,
        transmission_id: transmissionId,
        transmission_sig: transmissionSig,
        transmission_time: transmissionTime,
        webhook_id: webhookId,
        webhook_event: payload,
      }),
    });
    if (!verifyRes.ok) {
      throw new Error('WEBHOOK_VERIFICATION_FAILED: PayPal signature verification request failed.');
    }
    const verifyData = (await verifyRes.json()) as {verification_status?: string};
    if (verifyData.verification_status !== 'SUCCESS') {
      throw new Error('WEBHOOK_VERIFICATION_FAILED: Invalid PayPal webhook signature.');
    }
  } else {
    // Fallback authoritative check against PayPal Orders v2 API when PAYPAL_WEBHOOK_ID is not configured
    const orderRes = await fetch(`${baseUrl}/v2/checkout/orders/${encodeURIComponent(externalId)}`, {
      headers: {Authorization: `Bearer ${accessToken}`},
    });
    if (!orderRes.ok) {
      throw new Error('WEBHOOK_VERIFICATION_FAILED: Unable to verify order state with PayPal API.');
    }
    const orderData = (await orderRes.json()) as {status?: string};
    if (eventType === 'PAYMENT.CAPTURE.COMPLETED' || eventType === 'CHECKOUT.ORDER.APPROVED') {
      if (orderData.status !== 'COMPLETED' && orderData.status !== 'APPROVED') {
        throw new Error('WEBHOOK_VERIFICATION_FAILED: PayPal API order status does not match webhook event.');
      }
    }
  }

  let status: 'COMPLETED' | 'FAILED' | 'CANCELLED' | null = null;
  if (eventType === 'PAYMENT.CAPTURE.COMPLETED' || eventType === 'CHECKOUT.ORDER.APPROVED') {
    status = 'COMPLETED';
  } else if (eventType === 'PAYMENT.CAPTURE.DENIED') {
    status = 'FAILED';
  } else if (eventType === 'PAYMENT.CAPTURE.REFUNDED') {
    status = 'CANCELLED';
  }
  if (!status) return {processed: false};

  await db
    .update(paymentTransactions)
    .set({status, updatedAt: new Date()})
    .where(eq(paymentTransactions.id, existingTx.id));
  return {processed: true, externalId, status};
}

async function getMtnMomoToken(env: string): Promise<{baseUrl: string; accessToken: string; subKey: string}> {
  const subKey = (process.env['MTN_MOMO_SUBSCRIPTION_KEY'] || '').trim();
  const apiUser = (process.env['MTN_MOMO_API_USER'] || '').trim();
  const apiKey = (process.env['MTN_MOMO_API_KEY'] || '').trim();
  if (!subKey || !apiUser || !apiKey) {
    throw new Error(
      'MTN MoMo Collections credentials are not configured yet. Add MTN_MOMO_SUBSCRIPTION_KEY, MTN_MOMO_API_USER, and MTN_MOMO_API_KEY to your server .env file.',
    );
  }
  const baseUrl =
    env === 'sandbox' ? 'https://sandbox.momodeveloper.mtn.com' : 'https://proxy.momoapi.mtn.com';
  const auth = Buffer.from(`${apiUser}:${apiKey}`).toString('base64');
  const res = await fetch(`${baseUrl}/collection/token/`, {
    method: 'POST',
    headers: {
      Authorization: `Basic ${auth}`,
      'Ocp-Apim-Subscription-Key': subKey,
    },
  });
  if (!res.ok) {
    const errText = await res.text().catch(() => '');
    throw new Error(`MTN MoMo authentication failed (${res.status}): ${errText.slice(0, 140)}`);
  }
  const data = (await res.json()) as {access_token?: string};
  if (!data.access_token) throw new Error('MTN MoMo token response missing access_token.');
  return {baseUrl, accessToken: data.access_token, subKey};
}

export async function requestMtnMomoPayment(input: {
  planCode: string;
  msisdn: string;
  currency?: string;
  tenantId?: number | null;
  actor: {name: string; email: string};
}) {
  const settings = await getPlatformSettings();
  const plan =
    settings.billingPlans.find((p) => p.code === input.planCode) || settings.billingPlans[1] || DEFAULT_BILLING_PLANS[1]!;
  if (plan.monthlyXaf <= 0 && plan.monthlyUsdCents <= 0) {
    throw new Error('Selected plan is Free and requires no payment.');
  }

  const cleanPhone = input.msisdn.replace(/[^\d]/g, '');
  if (cleanPhone.length < 8 || cleanPhone.length > 15) {
    throw new Error('Enter a valid MTN MoMo phone number (MSISDN, 8–15 digits, e.g. 237670000000).');
  }

  const env = settings.mtnMomoEnvironment || 'sandbox';
  const currency = env === 'sandbox' ? 'EUR' : (input.currency || 'XAF').toUpperCase();
  const amountValue =
    currency === 'XAF' ? String(plan.monthlyXaf) : (plan.monthlyUsdCents / 100).toFixed(2);
  const amountCents = currency === 'XAF' ? plan.monthlyXaf * 100 : plan.monthlyUsdCents;

  const referenceUuid = crypto.randomUUID();
  const {baseUrl, accessToken, subKey} = await getMtnMomoToken(env);
  const callbackUrl = (process.env['MTN_MOMO_CALLBACK_URL'] || '').trim();

  const res = await fetch(`${baseUrl}/collection/v1_0/requesttopay`, {
    method: 'POST',
    headers: {
      Authorization: `Bearer ${accessToken}`,
      'X-Reference-Id': referenceUuid,
      'X-Target-Environment': env,
      'Ocp-Apim-Subscription-Key': subKey,
      'Content-Type': 'application/json',
      ...(callbackUrl ? {'X-Callback-Url': callbackUrl} : {}),
    },
    body: JSON.stringify({
      amount: amountValue,
      currency,
      externalId: `OPES-${plan.code}`,
      payer: {partyIdType: 'MSISDN', partyId: cleanPhone},
      payerMessage: `OPES CDMS ${plan.name}`,
      payeeNote: `Institution billing — ${plan.code}`,
    }),
  });

  if (!res.ok && res.status !== 202) {
    const errText = await res.text().catch(() => '');
    throw new Error(`MTN MoMo Request-to-Pay failed (${res.status}): ${errText.slice(0, 160)}`);
  }

  const [tx] = await db
    .insert(paymentTransactions)
    .values({
      reference: referenceUuid,
      provider: 'MTN_MOMO',
      planCode: plan.code,
      amountCents,
      currency,
      payerIdentifier: cleanPhone,
      externalId: referenceUuid,
      status: 'PENDING',
      tenantId: input.tenantId ?? null,
      metadataJson: {environment: env, amountSent: amountValue},
      createdByEmail: input.actor.email,
    })
    .returning();

  await appendChainedAuditEvent({
    action: 'PAYMENT_MTN_MOMO_REQUESTED',
    actorName: input.actor.name,
    actorEmail: input.actor.email,
    details: {reference: referenceUuid, msisdn: cleanPhone, amountValue, currency},
  });

  return {
    reference: referenceUuid,
    transaction: {...tx!, createdAt: tx!.createdAt.toISOString(), updatedAt: tx!.updatedAt.toISOString()},
  };
}

export async function checkMtnMomoPaymentStatus(reference: string) {
  const [tx] = await db
    .select()
    .from(paymentTransactions)
    .where(eq(paymentTransactions.reference, reference))
    .limit(1);
  if (!tx) throw new Error('Payment transaction not found.');

  const settings = await getPlatformSettings();
  const env = settings.mtnMomoEnvironment || 'sandbox';
  const {baseUrl, accessToken, subKey} = await getMtnMomoToken(env);

  const res = await fetch(`${baseUrl}/collection/v1_0/requesttopay/${encodeURIComponent(reference)}`, {
    headers: {
      Authorization: `Bearer ${accessToken}`,
      'X-Target-Environment': env,
      'Ocp-Apim-Subscription-Key': subKey,
    },
  });
  if (!res.ok) {
    throw new Error(`MTN MoMo status check failed (${res.status}).`);
  }
  const data = (await res.json()) as {status?: string; financialTransactionId?: string; reason?: string};
  let mapped: 'PENDING' | 'COMPLETED' | 'FAILED' = 'PENDING';
  if (data.status === 'SUCCESSFUL') mapped = 'COMPLETED';
  else if (data.status === 'FAILED' || data.status === 'REJECTED') mapped = 'FAILED';

  const [updated] = await db
    .update(paymentTransactions)
    .set({
      status: mapped,
      metadataJson: {
        ...(typeof tx.metadataJson === 'object' && tx.metadataJson ? tx.metadataJson : {}),
        momoStatus: data.status,
        financialTransactionId: data.financialTransactionId ?? null,
        reason: data.reason ?? null,
      },
      updatedAt: new Date(),
    })
    .where(eq(paymentTransactions.id, tx.id))
    .returning();

  return {
    reference,
    status: mapped,
    momoStatus: data.status,
    transaction: {...updated!, createdAt: updated!.createdAt.toISOString(), updatedAt: updated!.updatedAt.toISOString()},
  };
}

export async function handleMtnMomoCallback(
  payload: Record<string, unknown>,
  headers: Record<string, string | string[] | undefined> = {},
) {
  const expectedSecret = (process.env['MTN_MOMO_CALLBACK_SECRET'] || '').trim();
  if (expectedSecret) {
    const rawHeader = headers['x-momo-callback-secret'] ?? headers['authorization'];
    const rawStr = Array.isArray(rawHeader) ? String(rawHeader[0] ?? '') : String(rawHeader ?? '');
    const supplied = rawStr.replace(/^Bearer\s+/i, '').trim();
    const expectedBuf = Buffer.from(expectedSecret, 'utf8');
    const suppliedBuf = Buffer.from(supplied, 'utf8');
    if (
      suppliedBuf.length !== expectedBuf.length ||
      !crypto.timingSafeEqual(suppliedBuf, expectedBuf)
    ) {
      throw new Error('WEBHOOK_VERIFICATION_FAILED: Invalid MTN MoMo callback secret.');
    }
  }

  const ref = String(payload['referenceId'] ?? payload['externalId'] ?? '').trim();
  if (!ref) return {processed: false};

  const [tx] = await db
    .select()
    .from(paymentTransactions)
    .where(and(eq(paymentTransactions.provider, 'MTN_MOMO'), eq(paymentTransactions.reference, ref)))
    .limit(1);
  if (!tx) {
    throw new Error('WEBHOOK_VERIFICATION_FAILED: Unknown MTN MoMo payment reference.');
  }

  // Always verify authoritative payment status directly with MTN MoMo API instead of trusting unauthenticated JSON
  const verified = await checkMtnMomoPaymentStatus(tx.reference);
  return {processed: true, reference: tx.reference, status: verified.status};
}

// ─── Zero-Login Patient QR Pre-Check-In & Intake Queue ──────────────────────

export async function listIntakeSessions(tenantId?: number | null) {
  const whereClause = tenantId ? eq(intakeSessions.tenantId, tenantId) : undefined;
  const rows = await db
    .select()
    .from(intakeSessions)
    .where(whereClause)
    .orderBy(desc(intakeSessions.createdAt))
    .limit(50);
  return rows.map((s) => ({
    ...s,
    expiresAt: s.expiresAt?.toISOString() ?? null,
    createdAt: s.createdAt.toISOString(),
  }));
}

export async function createIntakeSession(input: {
  title: string;
  templateCode: string;
  tenantId?: number | null;
  expiresInDays?: number;
  actor: {name: string; email: string};
}) {
  const [tpl] = await db
    .select()
    .from(documentTemplates)
    .where(sql`upper(${documentTemplates.code}) = ${input.templateCode.trim().toUpperCase()}`)
    .limit(1);
  if (!tpl) throw new Error('Selected clinical form template was not found.');

  const token = crypto.randomBytes(12).toString('base64url');
  const expiresAt =
    input.expiresInDays && input.expiresInDays > 0
      ? new Date(Date.now() + input.expiresInDays * 86_400_000)
      : null;

  const [created] = await db
    .insert(intakeSessions)
    .values({
      token,
      title: input.title.trim() || `${tpl.title} — Waiting Room Intake`,
      templateCode: tpl.code,
      departmentCode: tpl.departmentCode,
      tenantId: input.tenantId ?? null,
      isActive: true,
      expiresAt,
      createdByName: input.actor.name,
      createdByEmail: input.actor.email,
    })
    .returning();

  await appendChainedAuditEvent({
    templateCode: tpl.code,
    action: 'PATIENT_INTAKE_SESSION_CREATED',
    actorName: input.actor.name,
    actorEmail: input.actor.email,
    details: {sessionId: created!.id, templateCode: tpl.code, departmentCode: tpl.departmentCode},
  });

  return {
    ...created!,
    expiresAt: created!.expiresAt?.toISOString() ?? null,
    createdAt: created!.createdAt.toISOString(),
  };
}

export async function toggleIntakeSession(id: number, isActive: boolean, actor: {name: string; email: string}) {
  const [updated] = await db
    .update(intakeSessions)
    .set({isActive})
    .where(eq(intakeSessions.id, id))
    .returning();
  if (!updated) throw new Error('Intake session not found.');
  await appendChainedAuditEvent({
    templateCode: updated.templateCode,
    action: isActive ? 'PATIENT_INTAKE_SESSION_ENABLED' : 'PATIENT_INTAKE_SESSION_PAUSED',
    actorName: actor.name,
    actorEmail: actor.email,
    details: {sessionId: id},
  });
  return {
    ...updated,
    expiresAt: updated.expiresAt?.toISOString() ?? null,
    createdAt: updated.createdAt.toISOString(),
  };
}

export async function getPublicIntakeSession(token: string) {
  const [session] = await db
    .select()
    .from(intakeSessions)
    .where(eq(intakeSessions.token, token.trim()))
    .limit(1);
  if (!session || !session.isActive) return null;
  if (session.expiresAt && session.expiresAt.getTime() < Date.now()) return null;

  const [tpl] = await db
    .select()
    .from(documentTemplates)
    .where(eq(documentTemplates.code, session.templateCode))
    .limit(1);
  if (!tpl) return null;

  let campusName = 'Opes General Hospital';
  if (session.tenantId) {
    const [campus] = await db.select({name: tenants.name}).from(tenants).where(eq(tenants.id, session.tenantId)).limit(1);
    if (campus) campusName = campus.name;
  }

  return {
    session: {
      id: session.id,
      token: session.token,
      title: session.title,
      templateCode: session.templateCode,
      departmentCode: session.departmentCode,
      campusName,
    },
    template: {
      code: tpl.code,
      title: tpl.title,
      departmentCode: tpl.departmentCode,
      description: tpl.description,
      schemaJson: tpl.schemaJson,
    },
  };
}

export async function submitPublicIntake(input: {
  token: string;
  language: string;
  patientName: string;
  patientPhone?: string;
  patientDob?: string;
  formData: Record<string, unknown>;
  signatureDataUrl?: string;
}) {
  const [session] = await db
    .select()
    .from(intakeSessions)
    .where(eq(intakeSessions.token, input.token.trim()))
    .limit(1);
  if (!session || !session.isActive) throw new Error('This pre-check-in link is no longer active.');
  if (session.expiresAt && session.expiresAt.getTime() < Date.now()) {
    throw new Error('This pre-check-in link has expired.');
  }

  const confirmationCode = `CHK-${crypto.randomBytes(3).toString('hex').toUpperCase()}`;
  const [created] = await db
    .insert(intakeSubmissions)
    .values({
      confirmationCode,
      sessionId: session.id,
      templateCode: session.templateCode,
      departmentCode: session.departmentCode,
      tenantId: session.tenantId,
      language: (input.language || 'en').slice(0, 12),
      patientName: input.patientName.trim(),
      patientPhone: (input.patientPhone || '').trim(),
      patientDob: (input.patientDob || '').trim(),
      formData: input.formData,
      signatureDataUrl: input.signatureDataUrl || '',
      status: 'PENDING',
    })
    .returning();

  await db
    .update(intakeSessions)
    .set({submissionCount: sql`${intakeSessions.submissionCount} + 1`})
    .where(eq(intakeSessions.id, session.id));

  return {
    id: created!.id,
    confirmationCode: created!.confirmationCode,
    patientName: created!.patientName,
    templateCode: created!.templateCode,
    createdAt: created!.createdAt.toISOString(),
  };
}

export async function listIntakeSubmissions(params?: {status?: string; tenantId?: number | null}) {
  const conds = [];
  if (params?.status && params.status !== 'ALL') {
    conds.push(eq(intakeSubmissions.status, params.status.toUpperCase()));
  }
  if (params?.tenantId) {
    conds.push(eq(intakeSubmissions.tenantId, params.tenantId));
  }
  const rows = await db
    .select()
    .from(intakeSubmissions)
    .where(conds.length > 0 ? and(...conds) : undefined)
    .orderBy(desc(intakeSubmissions.createdAt))
    .limit(100);
  return rows.map((r) => ({
    ...r,
    reviewedAt: r.reviewedAt?.toISOString() ?? null,
    createdAt: r.createdAt.toISOString(),
  }));
}

export async function convertIntakeSubmissionToRecord(
  submissionId: number,
  actor: {id: number; name: string; email: string},
) {
  const [sub] = await db
    .select()
    .from(intakeSubmissions)
    .where(eq(intakeSubmissions.id, submissionId))
    .limit(1);
  if (!sub) throw new Error('Intake submission not found.');
  if (sub.status === 'CONVERTED' && sub.convertedDocumentId) {
    return {
      alreadyConverted: true,
      documentId: sub.convertedDocumentId,
      patientId: sub.convertedPatientId,
    };
  }

  const [tpl] = await db
    .select()
    .from(documentTemplates)
    .where(eq(documentTemplates.code, sub.templateCode))
    .limit(1);
  if (!tpl) throw new Error('Associated form template no longer exists.');

  // 1. Create or reuse a Patient profile
  const mrn = `MRN-IN-${crypto.randomBytes(3).toString('hex').toUpperCase()}`;
  const [createdPatient] = await db
    .insert(patients)
    .values({
      mrn,
      fullName: sub.patientName,
      dateOfBirth: sub.patientDob,
      phone: sub.patientPhone,
      wardUnit: sub.departmentCode,
      tenantId: sub.tenantId,
      notes: `Pre-checked in via Patient QR (${sub.confirmationCode}, language: ${sub.language})`,
      createdByEmail: actor.email,
    })
    .returning();

  // 2. Create Draft Document Instance pre-populated with patient's answers
  const mergedFormData: Record<string, unknown> = {
    ...(typeof sub.formData === 'object' && sub.formData ? (sub.formData as Record<string, unknown>) : {}),
    patient_name: sub.patientName,
    patient_mrn: mrn,
    patient_dob: sub.patientDob,
    patient_phone: sub.patientPhone,
    ...(sub.signatureDataUrl ? {patient_signature: sub.signatureDataUrl} : {}),
  };

  const uid = `DOC-${new Date().getFullYear()}-${sub.departmentCode.slice(0, 3)}${crypto.randomBytes(2).toString('hex').toUpperCase()}`;
  const contentHash = computeDocumentHash({
    templateCode: tpl.code,
    templateVersion: tpl.currentVersion,
    patientName: sub.patientName,
    patientMrn: mrn,
    patientDob: sub.patientDob,
    formData: mergedFormData,
  });

  const [doc] = await db
    .insert(documentInstances)
    .values({
      uid,
      templateId: tpl.id,
      templateCode: tpl.code,
      templateVersion: tpl.currentVersion,
      title: tpl.title,
      departmentCode: tpl.departmentCode,
      documentType: tpl.documentType,
      patientName: sub.patientName,
      patientMrn: mrn,
      patientDob: sub.patientDob,
      status: 'DRAFT',
      versionNumber: 1,
      formData: mergedFormData,
      verificationCode: generateVerificationCode(),
      contentHash,
      authorUserId: actor.id,
      authorName: actor.name,
      authorEmail: actor.email,
      requiresCosign: tpl.requiresCosign,
      tenantId: sub.tenantId,
    })
    .returning();

  await db
    .update(intakeSubmissions)
    .set({
      status: 'CONVERTED',
      convertedDocumentId: doc!.id,
      convertedPatientId: createdPatient!.id,
      reviewedByEmail: actor.email,
      reviewedAt: new Date(),
    })
    .where(eq(intakeSubmissions.id, sub.id));

  await appendChainedAuditEvent({
    documentId: doc!.id,
    templateCode: tpl.code,
    action: 'PATIENT_INTAKE_CONVERTED',
    actorName: actor.name,
    actorEmail: actor.email,
    details: {confirmationCode: sub.confirmationCode, patientMrn: mrn, documentUid: doc!.uid},
  });

  return {
    alreadyConverted: false,
    documentId: doc!.id,
    documentUid: doc!.uid,
    patientId: createdPatient!.id,
    patientMrn: mrn,
  };
}

export async function archiveIntakeSubmission(submissionId: number, actor: {name: string; email: string}) {
  const [updated] = await db
    .update(intakeSubmissions)
    .set({status: 'ARCHIVED', reviewedByEmail: actor.email, reviewedAt: new Date()})
    .where(eq(intakeSubmissions.id, submissionId))
    .returning();
  if (!updated) throw new Error('Intake submission not found.');
  return {...updated, reviewedAt: updated.reviewedAt?.toISOString() ?? null, createdAt: updated.createdAt.toISOString()};
}

// ─── Deep Readiness Probe (/readyz) ─────────────────────────────────────────

export async function getDeepReadinessStatus() {
  let dbOk = false;
  let tableCount = 0;
  let templateCount = 0;
  try {
    const tRes = await pool.query(
      `SELECT count(*)::int AS cnt FROM information_schema.tables WHERE table_schema = 'public'`,
    );
    tableCount = Number(tRes.rows[0]?.cnt ?? 0);
    const tplRes = await pool.query(`SELECT count(*)::int AS cnt FROM document_templates`);
    templateCount = Number(tplRes.rows[0]?.cnt ?? 0);
    dbOk = tableCount >= 60;
  } catch {
    dbOk = false;
  }

  let storageOk = false;
  const storageDir = path.resolve(process.env['DMS_STORAGE_DIR'] || './storage/vault');
  try {
    await fs.mkdir(storageDir, {recursive: true});
    const probeFile = path.join(storageDir, '.readyz-probe');
    await fs.writeFile(probeFile, 'ok');
    await fs.unlink(probeFile);
    storageOk = true;
  } catch {
    storageOk = false;
  }

  const smtp = getSmtpConfigSummary();
  const payments = getPaymentProviderReadiness();

  return {
    status: dbOk && storageOk ? 'ready' : 'degraded',
    database: dbOk ? 'ok' : 'unavailable',
    tablesPresent: tableCount,
    templatesSeeded: templateCount,
    storage: storageOk ? 'ok' : 'unavailable',
    smtpConfigured: smtp.configured,
    payments,
    timestamp: new Date().toISOString(),
  };
}

// ─── Unified cPanel Extensions ──────────────────────────────────────────────

function csvCell(value: unknown): string {
  const raw = value === null || value === undefined ? '' : String(value);
  const safe = /^[=+\-@\t\r]/.test(raw) ? `'${raw}` : raw;
  return `"${safe.replace(/"/g, '""')}"`;
}

// 1. Departments Full CRUD
export async function listAdminDepartments() {
  const [deptRows, tplCounts, staffCounts] = await Promise.all([
    db.select().from(departments).orderBy(asc(departments.sortOrder), asc(departments.code)),
    db
      .select({
        departmentCode: documentTemplates.departmentCode,
        count: sql<number>`count(*)::int`,
      })
      .from(documentTemplates)
      .groupBy(documentTemplates.departmentCode),
    db
      .select({
        departmentCode: users.departmentCode,
        count: sql<number>`count(*)::int`,
      })
      .from(users)
      .groupBy(users.departmentCode),
  ]);
  const tplMap = new Map(tplCounts.map((r) => [r.departmentCode, r.count]));
  const staffMap = new Map(staffCounts.map((r) => [r.departmentCode ?? '', r.count]));
  return deptRows.map((d) => ({
    ...d,
    templateCount: tplMap.get(d.code) ?? 0,
    staffCount: staffMap.get(d.code) ?? 0,
  }));
}

export async function createAdminDepartment(input: {
  code: string;
  name: string;
  description: string;
  floorWing?: string;
  sortOrder?: number;
  actor: {name: string; email: string};
}) {
  const code = input.code.trim().toUpperCase().replace(/[^A-Z0-9_]/g, '');
  if (!code || code.length < 2) throw new Error('Department code must be 2–16 letters or numbers.');
  const existing = await db.select({id: departments.id}).from(departments).where(eq(departments.code, code)).limit(1);
  if (existing.length > 0) throw new Error(`Department code "${code}" already exists.`);
  const [created] = await db
    .insert(departments)
    .values({
      code,
      name: input.name.trim(),
      description: input.description.trim(),
      floorWing: (input.floorWing || '').trim(),
      sortOrder: input.sortOrder ?? 99,
    })
    .returning();
  await appendChainedAuditEvent({
    action: 'ADMIN_DEPARTMENT_CREATED',
    actorName: input.actor.name,
    actorEmail: input.actor.email,
    details: {code, name: created!.name},
  });
  return {...created!, templateCount: 0, staffCount: 0};
}

export async function updateAdminDepartment(input: {
  code: string;
  name?: string;
  description?: string;
  floorWing?: string;
  sortOrder?: number;
  actor: {name: string; email: string};
}) {
  const code = input.code.trim().toUpperCase();
  const [updated] = await db
    .update(departments)
    .set({
      ...(input.name !== undefined ? {name: input.name.trim()} : {}),
      ...(input.description !== undefined ? {description: input.description.trim()} : {}),
      ...(input.floorWing !== undefined ? {floorWing: input.floorWing.trim()} : {}),
      ...(input.sortOrder !== undefined ? {sortOrder: input.sortOrder} : {}),
    })
    .where(eq(departments.code, code))
    .returning();
  if (!updated) throw new Error('Department not found.');
  await appendChainedAuditEvent({
    action: 'ADMIN_DEPARTMENT_UPDATED',
    actorName: input.actor.name,
    actorEmail: input.actor.email,
    details: {code, name: updated.name},
  });
  return updated;
}

export async function deleteAdminDepartment(codeInput: string, actor: {name: string; email: string}) {
  const code = codeInput.trim().toUpperCase();
  const [existing] = await db.select().from(departments).where(eq(departments.code, code)).limit(1);
  if (!existing) throw new Error('Department not found.');
  const [tplUse] = await db
    .select({cnt: sql<number>`count(*)::int`})
    .from(documentTemplates)
    .where(eq(documentTemplates.departmentCode, code));
  if ((tplUse?.cnt ?? 0) > 0) {
    throw new Error(
      `Cannot delete ${code}: ${tplUse?.cnt} form template(s) belong to this department. Reassign or retire them first.`,
    );
  }
  await db.delete(departments).where(eq(departments.code, code));
  await appendChainedAuditEvent({
    action: 'ADMIN_DEPARTMENT_DELETED',
    actorName: actor.name,
    actorEmail: actor.email,
    details: {code, name: existing.name},
  });
  return {deleted: true, code};
}

// 2. Forms Clone, Bulk Status & CSV Export
export async function cloneAdminForm(codeInput: string, actor: {name: string; email: string}) {
  const code = codeInput.trim().toUpperCase();
  const [src] = await db
    .select()
    .from(documentTemplates)
    .where(sql`upper(${documentTemplates.code}) = ${code}`)
    .limit(1);
  if (!src) throw new Error('Source form template not found.');
  const suffix = crypto.randomBytes(2).toString('hex').toUpperCase();
  const newCode = `${src.code}-COPY-${suffix}`.slice(0, 60);
  const [created] = await db
    .insert(documentTemplates)
    .values({
      code: newCode,
      title: `${src.title} (Copy)`,
      departmentCode: src.departmentCode,
      documentType: src.documentType,
      category: src.category,
      currentVersion: '1.0',
      status: 'DRAFT',
      pageSize: src.pageSize,
      orientation: src.orientation,
      description: src.description,
      retentionYears: src.retentionYears,
      requiresCosign: src.requiresCosign,
      downloadCount: 0,
      isCustom: true,
      clonedFromCode: src.code,
      createdByEmail: actor.email,
      schemaJson: src.schemaJson,
    })
    .returning();
  await appendChainedAuditEvent({
    templateCode: created!.code,
    action: 'ADMIN_FORM_CLONED',
    actorName: actor.name,
    actorEmail: actor.email,
    details: {sourceCode: src.code, newCode: created!.code},
  });
  return {...created!, updatedAt: created!.updatedAt.toISOString()};
}

export async function bulkSetAdminFormStatus(
  codes: string[],
  status: 'ACTIVE' | 'DRAFT' | 'RETIRED',
  actor: {name: string; email: string},
) {
  const normalized = Array.from(new Set(codes.map((c) => c.trim().toUpperCase()).filter(Boolean))).slice(0, 200);
  if (normalized.length === 0) throw new Error('Select at least one form template.');
  const updated = await db
    .update(documentTemplates)
    .set({status, updatedAt: new Date()})
    .where(inArray(documentTemplates.code, normalized))
    .returning({code: documentTemplates.code});
  await appendChainedAuditEvent({
    action: 'ADMIN_FORMS_BULK_STATUS',
    actorName: actor.name,
    actorEmail: actor.email,
    details: {status, count: updated.length, codes: normalized.slice(0, 25)},
  });
  return {updatedCount: updated.length, status};
}

export async function exportAdminFormsCsv(): Promise<string> {
  const rows = await db
    .select({
      code: documentTemplates.code,
      title: documentTemplates.title,
      departmentCode: documentTemplates.departmentCode,
      documentType: documentTemplates.documentType,
      category: documentTemplates.category,
      currentVersion: documentTemplates.currentVersion,
      status: documentTemplates.status,
      pageSize: documentTemplates.pageSize,
      orientation: documentTemplates.orientation,
      retentionYears: documentTemplates.retentionYears,
      isCustom: documentTemplates.isCustom,
      downloadCount: documentTemplates.downloadCount,
    })
    .from(documentTemplates)
    .orderBy(asc(documentTemplates.departmentCode), asc(documentTemplates.code));
  const header = [
    'Code',
    'Title',
    'Department',
    'DocumentType',
    'Category',
    'Version',
    'Status',
    'PageSize',
    'Orientation',
    'RetentionYears',
    'IsCustom',
    'Downloads',
  ].join(',');
  const lines = rows.map((r) =>
    [
      csvCell(r.code),
      csvCell(r.title),
      csvCell(r.departmentCode),
      csvCell(r.documentType),
      csvCell(r.category),
      csvCell(r.currentVersion),
      csvCell(r.status),
      csvCell(r.pageSize),
      csvCell(r.orientation),
      csvCell(r.retentionYears),
      csvCell(r.isCustom),
      csvCell(r.downloadCount),
    ].join(','),
  );
  return [header, ...lines].join('\n');
}

// 3. Users CSV Export (secrets strictly excluded)
export async function exportAdminUsersCsv(): Promise<string> {
  const rows = await listAdminUsersWithMfa();
  const header = [
    'ID',
    'StaffID',
    'DisplayName',
    'Email',
    'Role',
    'Department',
    'JobTitle',
    'Facility',
    'Active',
    'MFAEnabled',
    'HasPIN',
    'CreatedAt',
  ].join(',');
  const lines = rows.map((u) =>
    [
      csvCell(u.id),
      csvCell(u.staffId),
      csvCell(u.displayName),
      csvCell(u.email),
      csvCell(u.role),
      csvCell(u.departmentCode ?? ''),
      csvCell(u.jobTitle),
      csvCell(u.facility),
      csvCell(u.isActive),
      csvCell(u.mfaEnabled),
      csvCell(u.hasPin),
      csvCell(u.createdAt),
    ].join(','),
  );
  return [header, ...lines].join('\n');
}

// 4. Contact Form Inbox & Outbound Dispatch Log
export async function listAdminMessages(params: {channel?: string; status?: string; q?: string; limit?: number}) {
  const conds = [];
  if (params.channel && params.channel !== 'ALL') {
    conds.push(eq(outboundMessages.channel, params.channel.toUpperCase()));
  }
  if (params.status && params.status !== 'ALL') {
    conds.push(eq(outboundMessages.status, params.status.toUpperCase()));
  }
  if (params.q && params.q.trim()) {
    const like = `%${params.q.trim()}%`;
    conds.push(
      or(
        ilike(outboundMessages.messageCode, like),
        ilike(outboundMessages.recipient, like),
        ilike(outboundMessages.subject, like),
        ilike(outboundMessages.bodyPreview, like),
      )!,
    );
  }
  const whereClause = conds.length > 0 ? and(...conds) : undefined;
  const limit = Math.min(300, Math.max(10, params.limit ?? 120));
  const [rows, countsRows] = await Promise.all([
    db
      .select()
      .from(outboundMessages)
      .where(whereClause)
      .orderBy(desc(outboundMessages.createdAt))
      .limit(limit),
    db
      .select({
        channel: outboundMessages.channel,
        status: outboundMessages.status,
        count: sql<number>`count(*)::int`,
      })
      .from(outboundMessages)
      .groupBy(outboundMessages.channel, outboundMessages.status),
  ]);
  const contactQueued = countsRows
    .filter((c) => c.channel === 'CONTACT_FORM' && c.status === 'QUEUED')
    .reduce((acc, c) => acc + c.count, 0);
  const totalContact = countsRows
    .filter((c) => c.channel === 'CONTACT_FORM')
    .reduce((acc, c) => acc + c.count, 0);
  return {
    messages: rows.map((m) => ({...m, createdAt: m.createdAt.toISOString()})),
    summary: {
      total: rows.length,
      contactQueued,
      totalContact,
    },
  };
}

export async function updateAdminMessageStatus(
  id: number,
  status: 'QUEUED' | 'SENT' | 'FAILED' | 'RESOLVED' | 'ARCHIVED',
  actor: {name: string; email: string},
) {
  const [updated] = await db
    .update(outboundMessages)
    .set({status})
    .where(eq(outboundMessages.id, id))
    .returning();
  if (!updated) throw new Error('Message not found.');
  await appendChainedAuditEvent({
    action: 'ADMIN_MESSAGE_STATUS_UPDATED',
    actorName: actor.name,
    actorEmail: actor.email,
    details: {id, messageCode: updated.messageCode, channel: updated.channel, status},
  });
  return {...updated, createdAt: updated.createdAt.toISOString()};
}

export async function deleteAdminMessage(id: number, actor: {name: string; email: string}) {
  const [existing] = await db.select().from(outboundMessages).where(eq(outboundMessages.id, id)).limit(1);
  if (!existing) throw new Error('Message not found.');
  await db.delete(outboundMessages).where(eq(outboundMessages.id, id));
  await appendChainedAuditEvent({
    action: 'ADMIN_MESSAGE_DELETED',
    actorName: actor.name,
    actorEmail: actor.email,
    details: {id, messageCode: existing.messageCode, channel: existing.channel},
  });
  return {deleted: true, id};
}

// 5. Global Blog Comments Moderation & Revision History Restore
export async function listAllAdminBlogComments(params: {status?: string; q?: string}) {
  const conds = [];
  if (params.status && params.status !== 'ALL') {
    conds.push(eq(blogPostComments.status, params.status.toUpperCase()));
  }
  if (params.q && params.q.trim()) {
    const like = `%${params.q.trim()}%`;
    conds.push(
      or(
        ilike(blogPostComments.authorName, like),
        ilike(blogPostComments.authorEmail, like),
        ilike(blogPostComments.body, like),
        ilike(blogPosts.title, like),
      )!,
    );
  }
  const rows = await db
    .select({
      id: blogPostComments.id,
      postId: blogPostComments.postId,
      postTitle: blogPosts.title,
      postSlug: blogPosts.slug,
      authorName: blogPostComments.authorName,
      authorRole: blogPostComments.authorRole,
      authorEmail: blogPostComments.authorEmail,
      isVerifiedStaff: blogPostComments.isVerifiedStaff,
      body: blogPostComments.body,
      status: blogPostComments.status,
      moderatedBy: blogPostComments.moderatedBy,
      moderatedAt: blogPostComments.moderatedAt,
      createdAt: blogPostComments.createdAt,
    })
    .from(blogPostComments)
    .innerJoin(blogPosts, eq(blogPostComments.postId, blogPosts.id))
    .where(conds.length > 0 ? and(...conds) : undefined)
    .orderBy(desc(blogPostComments.createdAt))
    .limit(200);

  return rows.map((c) => ({
    ...c,
    moderatedAt: c.moderatedAt?.toISOString() ?? null,
    createdAt: c.createdAt.toISOString(),
  }));
}

export async function listBlogPostRevisions(postId: number) {
  const rows = await db
    .select()
    .from(blogPostRevisions)
    .where(eq(blogPostRevisions.postId, postId))
    .orderBy(desc(blogPostRevisions.versionNumber))
    .limit(50);
  return rows.map((r) => ({...r, createdAt: r.createdAt.toISOString()}));
}

export async function restoreBlogPostRevision(
  postId: number,
  revisionId: number,
  actor: {name: string; email: string},
) {
  const [rev] = await db
    .select()
    .from(blogPostRevisions)
    .where(and(eq(blogPostRevisions.id, revisionId), eq(blogPostRevisions.postId, postId)))
    .limit(1);
  if (!rev) throw new Error('Revision not found for this article.');
  return updateBlogPost({
    id: postId,
    title: rev.title,
    summary: rev.summary,
    content: rev.content,
    changeSummary: `Restored from version v${rev.versionNumber}`,
    actor,
  });
}

// 6. Payment Status / Refund Tracking
export async function updatePaymentTransactionStatus(
  id: number,
  status: 'PENDING' | 'COMPLETED' | 'FAILED' | 'CANCELLED' | 'REFUNDED',
  note: string | undefined,
  actor: {name: string; email: string},
) {
  const [existing] = await db.select().from(paymentTransactions).where(eq(paymentTransactions.id, id)).limit(1);
  if (!existing) throw new Error('Payment transaction not found.');
  const prevMeta = (existing.metadataJson && typeof existing.metadataJson === 'object'
    ? existing.metadataJson
    : {}) as Record<string, unknown>;
  const [updated] = await db
    .update(paymentTransactions)
    .set({
      status,
      metadataJson: {
        ...prevMeta,
        ...(note && note.trim() ? {adminNote: note.trim().slice(0, 300)} : {}),
        statusUpdatedBy: actor.email,
        statusUpdatedAt: new Date().toISOString(),
      },
      updatedAt: new Date(),
    })
    .where(eq(paymentTransactions.id, id))
    .returning();
  await appendChainedAuditEvent({
    action: 'ADMIN_PAYMENT_STATUS_UPDATED',
    actorName: actor.name,
    actorEmail: actor.email,
    details: {id, reference: existing.reference, fromStatus: existing.status, toStatus: status},
  });
  return {...updated!, createdAt: updated!.createdAt.toISOString(), updatedAt: updated!.updatedAt.toISOString()};
}

// 7. Safe JSON Snapshot Restore / Import (non-destructive upserts only)
export async function importSanitizedJsonBackup(
  payload: Record<string, unknown>,
  actor: {name: string; email: string},
) {
  const data = (payload['data'] && typeof payload['data'] === 'object'
    ? (payload['data'] as Record<string, unknown>)
    : payload) as Record<string, unknown>;

  let departmentsRestored = 0;
  let institutionsRestored = 0;
  let overridesRestored = 0;
  let blogPostsRestored = 0;
  let settingsRestored = false;

  const deptList = Array.isArray(data['departments']) ? data['departments'] : [];
  for (const raw of deptList.slice(0, 200)) {
    const r = raw as Record<string, unknown>;
    const code = String(r['code'] || '').trim().toUpperCase();
    const name = String(r['name'] || '').trim();
    if (!code || !name) continue;
    await db
      .insert(departments)
      .values({
        code,
        name,
        description: String(r['description'] || '').trim(),
        floorWing: String(r['floorWing'] || '').trim(),
        sortOrder: Number.isFinite(Number(r['sortOrder'])) ? Number(r['sortOrder']) : 0,
      })
      .onConflictDoNothing({target: departments.code});
    departmentsRestored += 1;
  }

  const tenantList = Array.isArray(data['tenants']) ? data['tenants'] : [];
  for (const raw of tenantList.slice(0, 200)) {
    const r = raw as Record<string, unknown>;
    const slug = String(r['slug'] || '').trim().toLowerCase();
    const name = String(r['name'] || '').trim();
    if (!slug || !name) continue;
    await db
      .insert(tenants)
      .values({
        slug,
        name,
        region: String(r['region'] || 'primary').trim(),
        complianceProfile: String(r['complianceProfile'] || 'HIPAA_ISO15489').trim(),
        retentionDefaultYears: Number.isFinite(Number(r['retentionDefaultYears']))
          ? Math.min(50, Math.max(1, Number(r['retentionDefaultYears'])))
          : 7,
        isPrimary: Boolean(r['isPrimary']),
        isActive: r['isActive'] !== false,
      })
      .onConflictDoNothing({target: tenants.slug});
    institutionsRestored += 1;
  }

  const overrideList = Array.isArray(data['departmentOverrides']) ? data['departmentOverrides'] : [];
  for (const raw of overrideList.slice(0, 200)) {
    const r = raw as Record<string, unknown>;
    const departmentCode = String(r['departmentCode'] || '').trim().toUpperCase();
    const customHeaderTitle = String(r['customHeaderTitle'] || '').trim();
    if (!departmentCode || !customHeaderTitle) continue;
    await db
      .insert(departmentOverrides)
      .values({
        departmentCode,
        customHeaderTitle,
        customSubtitle: String(r['customSubtitle'] || '').trim(),
        accentHex: String(r['accentHex'] || '#0F2942').trim().slice(0, 16),
        slaHours: Number.isFinite(Number(r['slaHours']))
          ? Math.min(720, Math.max(1, Number(r['slaHours'])))
          : 24,
        escalationEmail: String(r['escalationEmail'] || '').trim(),
        isActive: r['isActive'] !== false,
        updatedByEmail: actor.email,
      })
      .onConflictDoNothing({target: departmentOverrides.departmentCode});
    overridesRestored += 1;
  }

  const blogList = Array.isArray(data['blogPosts']) ? data['blogPosts'] : [];
  for (const raw of blogList.slice(0, 300)) {
    const r = raw as Record<string, unknown>;
    const slug = String(r['slug'] || '').trim().toLowerCase();
    const title = String(r['title'] || '').trim();
    if (!slug || !title) continue;
    await db
      .insert(blogPosts)
      .values({
        slug,
        title,
        category: String(r['category'] || 'Clinical Governance').trim(),
        summary: String(r['summary'] || '').trim(),
        content: String(r['content'] || '').trim(),
        authorName: String(r['authorName'] || actor.name).trim(),
        authorEmail: String(r['authorEmail'] || actor.email).trim(),
        seoDescription: String(r['seoDescription'] || '').trim().slice(0, 160),
        seoKeywords: String(r['seoKeywords'] || '').trim().slice(0, 300),
        status: r['status'] === 'PUBLISHED' ? 'PUBLISHED' : 'DRAFT',
        publishedAt: r['status'] === 'PUBLISHED' ? new Date() : null,
      })
      .onConflictDoNothing({target: blogPosts.slug});
    blogPostsRestored += 1;
  }

  const settingsList = Array.isArray(data['platformSettings']) ? data['platformSettings'] : [];
  const s = settingsList[0] as Record<string, unknown> | undefined;
  if (s && typeof s === 'object') {
    await db
      .update(platformSettings)
      .set({
        ...(typeof s['freeTierNotice'] === 'string' ? {freeTierNotice: s['freeTierNotice'].slice(0, 400)} : {}),
        ...(typeof s['alertRecipientEmail'] === 'string'
          ? {alertRecipientEmail: s['alertRecipientEmail'].slice(0, 180)}
          : {}),
        ...(Array.isArray(s['billingPlansJson']) && s['billingPlansJson'].length > 0
          ? {billingPlansJson: s['billingPlansJson']}
          : {}),
        updatedByEmail: actor.email,
        updatedAt: new Date(),
      })
      .where(eq(platformSettings.slug, 'default'));
    settingsRestored = true;
  }

  await appendChainedAuditEvent({
    action: 'ADMIN_BACKUP_JSON_RESTORED',
    actorName: actor.name,
    actorEmail: actor.email,
    details: {departmentsRestored, institutionsRestored, overridesRestored, blogPostsRestored, settingsRestored},
  });

  return {
    departmentsRestored,
    institutionsRestored,
    overridesRestored,
    blogPostsRestored,
    settingsRestored,
  };
}

// 8. Admin Overview Counts Extension
export async function getAdminInboxAndQueueCounts() {
  const [contactQueuedRows, pendingSuggestionsRows, commentsRows] = await Promise.all([
    db
      .select({count: sql<number>`count(*)::int`})
      .from(outboundMessages)
      .where(and(eq(outboundMessages.channel, 'CONTACT_FORM'), eq(outboundMessages.status, 'QUEUED'))),
    db
      .select({count: sql<number>`count(*)::int`})
      .from(formSuggestions)
      .where(inArray(formSuggestions.status, ['PENDING', 'UNDER_REVIEW'])),
    db
      .select({count: sql<number>`count(*)::int`})
      .from(blogPostComments)
      .where(eq(blogPostComments.status, 'VISIBLE')),
  ]);
  return {
    contactQueued: contactQueuedRows[0]?.count ?? 0,
    pendingSuggestions: pendingSuggestionsRows[0]?.count ?? 0,
    totalVisibleComments: commentsRows[0]?.count ?? 0,
  };
}
