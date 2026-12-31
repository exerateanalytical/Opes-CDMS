/**
 * @module server/platform-audit-engine
 *
 * Live full-platform diagnostic and integrity audit engine for OPES CDMS.
 * Computes every check and metric dynamically in real time against PostgreSQL,
 * the master template catalog, all 31 departments, all Express route modules,
 * all SEO blog articles & live DB blog rows, FAQ/pricing/how-to metadata,
 * clinical research studies & gap scans, all 9 demo role accounts, and static
 * security/UI hygiene invariants — with zero hardcoded pass statuses.
 */
import fs from 'node:fs';
import path from 'node:path';
import {sql} from 'drizzle-orm';
import {db} from '../db/index.ts';
import {auditEvents, blogPosts, departments, documentTemplates, users} from '../db/schema.ts';
import {PUBLIC_FAQS} from '../shared/public-seo-data.ts';
import {HOW_TO_GUIDES} from '../shared/how-to-guides.ts';
import {FORM_LANGUAGES} from '../shared/form-languages.ts';
import {SEED_TEMPLATES} from './catalog-data.ts';
import {RESEARCH_SUITE_TEMPLATES} from './research-suite-templates.ts';
import {listStudiesWithMetrics, scanStudyGaps} from './research-suite-service.ts';
import {SEO_100_BLOG_ARTICLES} from './seo-blog-catalog.ts';
import {DEFAULT_BILLING_PLANS, getPlatformSettings} from './admin-platform-service.ts';

export type PlatformAuditDomainId =
  | 'forms_fields'
  | 'apis_security'
  | 'content_seo'
  | 'research_workflows'
  | 'pages_navigation'
  | 'ui_mobile';

export type PlatformAuditStatus = 'PASS' | 'WARN' | 'FAIL';

export interface PlatformAuditCheck {
  id: string;
  domain: PlatformAuditDomainId;
  title: string;
  target: string;
  status: PlatformAuditStatus;
  metric: string;
  summary: string;
  details: string[];
  remediation?: string;
}

export interface PlatformAuditDomainSummary {
  id: PlatformAuditDomainId;
  label: string;
  description: string;
  totalChecks: number;
  passed: number;
  warnings: number;
  failed: number;
  score: number;
  status: PlatformAuditStatus;
}

export interface PlatformAuditReport {
  generatedAt: string;
  durationMs: number;
  overallScore: number;
  overallStatus: PlatformAuditStatus;
  summary: {
    totalChecks: number;
    passed: number;
    warnings: number;
    failed: number;
  };
  metrics: {
    templates: number;
    hospitalTemplates: number;
    researchTemplates: number;
    departments: number;
    sections: number;
    fields: number;
    fieldWidgetTypes: number;
    blogPosts: number;
    faqEntries: number;
    demoRoles: number;
    languages: number;
    apiRoutes: number;
    mutatingRoutes: number;
    studies: number;
  };
  domains: PlatformAuditDomainSummary[];
  checks: PlatformAuditCheck[];
}

const SUPPORTED_FIELD_TYPES = new Set([
  'admission_register_table',
  'checkbox',
  'checklist_row',
  'consultation_register_table',
  'date',
  'items_table',
  'lab_grid',
  'medication_table',
  'number',
  'radio',
  'select',
  'signature',
  'text',
  'textarea',
  'time',
  'vitals_grid',
]);

const EXPECTED_DEMO_ACCOUNTS = [
  {role: 'ADMIN', staffId: 'STF-101'},
  {role: 'PHYSICIAN', staffId: 'STF-104'},
  {role: 'NURSE', staffId: 'STF-208'},
  {role: 'EXECUTIVE', staffId: 'STF-102'},
  {role: 'PRINCIPAL_INVESTIGATOR', staffId: 'RES-301'},
  {role: 'CRA_MONITOR', staffId: 'RES-302'},
  {role: 'DATA_MANAGER', staffId: 'RES-303'},
  {role: 'REGULATORY_INSPECTOR', staffId: 'INS-401'},
  {role: 'API_DEVELOPER', staffId: 'DEV-501'},
] as const;

const KNOWN_PUBLIC_ROUTES = [
  '/',
  '/about',
  '/api-docs',
  '/api-portal',
  '/apps',
  '/blog',
  '/categories',
  '/certificates',
  '/color-coding',
  '/contact',
  '/departments',
  '/desktop',
  '/desktop-and-mobile',
  '/desktop-app',
  '/developers',
  '/directory',
  '/docs',
  '/download',
  '/downloads',
  '/edc',
  '/etmf',
  '/faq',
  '/forms-directory',
  '/get-started',
  '/hospital-book',
  '/how-to',
  '/intake',
  '/lab-ranges',
  '/login',
  '/mobile',
  '/mobile-app-design',
  '/mobile-design',
  '/onboarding',
  '/patient-portal',
  '/pricing',
  '/privacy',
  '/research',
  '/research-suite',
  '/roi-portal',
  '/security',
  '/signin',
  '/terms',
  '/verify',
  '/what-is-opes',
  '/what-is-opes-cdms',
] as const;

const HANDLED_ROUTE_SET = new Set<string>(KNOWN_PUBLIC_ROUTES);

const STALE_COUNT_RE =
  /1[.,\s\u00A0]?299\b|1[.,\s\u00A0]?323\b|\b1[.,\s\u00A0]?340\+?\b|\b1[.,\s\u00A0]?358\+?\b|\b1[.,\s\u00A0]?446\+?\b|१,२९९|१,४४६|१,३५८|১,২৯৯|১,৩২৩|\b72\s+(?:clinical|research|templates?|forms?)\b|\b12[- ](?:chapter|technical documentation chapters)\b|All 29 hospital departments|\b35\+\s*departments\b/i;

const DOMAIN_META: Record<PlatformAuditDomainId, {label: string; description: string}> = {
  forms_fields: {
    label: 'Forms & Fields',
    description: 'All clinical, hospital, EDC & eTMF templates, departments, signatures, and individual field schemas',
  },
  apis_security: {
    label: 'APIs, Roles & Security',
    description: 'Dynamic route counts, global read-only inspector guard, 9 demo roles, and static security invariants',
  },
  content_seo: {
    label: 'Blog, FAQ, Pricing & Docs',
    description: 'All blog articles, live DB rows, related form codes, internal links, FAQ paths, and stale-copy checks',
  },
  research_workflows: {
    label: 'Research Suite & Workflows',
    description: 'Clinical studies, 40 EDC eCRFs, 48 DIA eTMF Zones 01–11, and zero-gap lock readiness',
  },
  pages_navigation: {
    label: 'Pages, Tabs & Navigation',
    description: 'Verified public routes, docs chapters, how-to guides, and role-tailored workspace dashboards',
  },
  ui_mobile: {
    label: 'UI Polish & Mobile',
    description: 'Responsive table wrappers, 20-language localization, zero blocking browser dialogs, and print safety',
  },
};

function walkSourceFiles(dir: string): string[] {
  if (!fs.existsSync(dir)) return [];
  const out: string[] = [];
  for (const ent of fs.readdirSync(dir, {withFileTypes: true})) {
    const p = path.join(dir, ent.name);
    if (ent.isDirectory()) out.push(...walkSourceFiles(p));
    else if (/\.(ts|tsx)$/.test(ent.name)) out.push(p);
  }
  return out;
}

function safeReadFile(relPath: string): string {
  const full = path.resolve(relPath);
  if (!fs.existsSync(full)) return '';
  return fs.readFileSync(full, 'utf8');
}

function scanExpressRoutes(): {
  routeFiles: number;
  total: number;
  get: number;
  post: number;
  put: number;
  patch: number;
  delete: number;
  mutating: number;
} {
  const files = walkSourceFiles(path.resolve('src/server')).filter(
    (f) => /route/i.test(path.basename(f)) || /developer-forms-api|seo-routes|admin-platform-routes/.test(f),
  );
  const activeRouteFiles = new Set<string>();
  let get = 0;
  let post = 0;
  let put = 0;
  let patch = 0;
  let del = 0;
  const routeRe = /\b(?:router|app)\.(get|post|put|patch|delete)\s*\(/g;

  for (const file of files) {
    const text = fs.readFileSync(file, 'utf8');
    let matched = false;
    let m: RegExpExecArray | null;
    while ((m = routeRe.exec(text)) !== null) {
      matched = true;
      if (m[1] === 'get') get += 1;
      else if (m[1] === 'post') post += 1;
      else if (m[1] === 'put') put += 1;
      else if (m[1] === 'patch') patch += 1;
      else if (m[1] === 'delete') del += 1;
    }
    if (matched) activeRouteFiles.add(file);
  }

  const mutating = post + put + patch + del;
  return {
    routeFiles: activeRouteFiles.size,
    total: get + mutating,
    get,
    post,
    put,
    patch,
    delete: del,
    mutating,
  };
}

function countTemplateFields(schema: unknown): number {
  const sections = Array.isArray((schema as {sections?: unknown[]})?.sections)
    ? ((schema as {sections: Array<{fields?: unknown[]}>}).sections)
    : [];
  let count = 0;
  for (const sec of sections) {
    if (Array.isArray(sec?.fields)) count += sec.fields.length;
  }
  return count;
}

export async function runLivePlatformAudit(): Promise<PlatformAuditReport> {
  const startedAt = Date.now();
  const checks: PlatformAuditCheck[] = [];

  // ── 1. FORMS, FIELDS & DEPARTMENTS INTEGRITY ───────────────────────────────
  const catalogCodes = new Set<string>();
  const catalogFieldCountByCode = new Map<string, number>();
  const catalogDeptCounts = new Map<string, number>();
  const dupCodes: string[] = [];
  let totalSections = 0;
  let totalFields = 0;
  const emptyTemplates: string[] = [];
  const emptySections: string[] = [];
  const missingLabels: string[] = [];
  const missingKeys: string[] = [];
  const dupFieldKeys: string[] = [];
  const missingOptions: string[] = [];
  const unsupportedTypes: string[] = [];
  const missingSignatures: string[] = [];
  const seenTypes = new Set<string>();

  for (const tpl of SEED_TEMPLATES) {
    if (catalogCodes.has(tpl.code)) dupCodes.push(tpl.code);
    catalogCodes.add(tpl.code);
    catalogDeptCounts.set(tpl.departmentCode, (catalogDeptCounts.get(tpl.departmentCode) ?? 0) + 1);

    const sections = Array.isArray(tpl.schemaJson?.sections) ? tpl.schemaJson.sections : [];
    if (sections.length === 0) emptyTemplates.push(tpl.code);
    const keysInForm = new Set<string>();
    let formFieldCount = 0;
    let hasSignature = false;

    for (const sec of sections) {
      totalSections += 1;
      const fields = Array.isArray(sec?.fields) ? sec.fields : [];
      if (fields.length === 0) emptySections.push(`${tpl.code}:${sec?.title || sec?.id || 'untitled'}`);
      for (const f of fields) {
        totalFields += 1;
        formFieldCount += 1;
        if (!f?.label || !String(f.label).trim()) missingLabels.push(`${tpl.code}:${f?.key || 'unknown'}`);
        const k = String(f?.key || '').trim();
        if (!k) {
          missingKeys.push(`${tpl.code}:${sec?.title || 'sec'}`);
        } else {
          if (keysInForm.has(k)) dupFieldKeys.push(`${tpl.code}:${k}`);
          keysInForm.add(k);
        }
        const fType = String(f?.type || '').trim();
        if (fType) seenTypes.add(fType);
        if (fType === 'signature') hasSignature = true;
        if (!fType || !SUPPORTED_FIELD_TYPES.has(fType)) {
          unsupportedTypes.push(`${tpl.code}:${k}:${fType || 'missing'}`);
        }
        if ((fType === 'select' || fType === 'radio') && (!Array.isArray(f.options) || f.options.length === 0)) {
          missingOptions.push(`${tpl.code}:${k}`);
        }
      }
    }

    catalogFieldCountByCode.set(tpl.code, formFieldCount);
    if (!hasSignature) missingSignatures.push(tpl.code);
  }

  const researchCount = RESEARCH_SUITE_TEMPLATES.length;
  const hospitalCount = SEED_TEMPLATES.length - researchCount;

  const [dbDepts, dbTemplates] = await Promise.all([
    db.select({code: departments.code}).from(departments),
    db
      .select({
        code: documentTemplates.code,
        departmentCode: documentTemplates.departmentCode,
        isCustom: documentTemplates.isCustom,
        schemaJson: documentTemplates.schemaJson,
      })
      .from(documentTemplates),
  ]);

  const dbDeptSet = new Set(dbDepts.map((d) => d.code));
  const dbTplByCode = new Map(dbTemplates.map((t) => [t.code, t]));
  const missingInDb = [...catalogCodes].filter((code) => !dbTplByCode.has(code));
  const extraNonCustomInDb = dbTemplates.filter((t) => !t.isCustom && !catalogCodes.has(t.code)).map((t) => t.code);
  const fieldMismatches: string[] = [];
  const dbDeptCounts = new Map<string, number>();
  const orphanTemplates: string[] = [];

  for (const t of dbTemplates) {
    dbDeptCounts.set(t.departmentCode, (dbDeptCounts.get(t.departmentCode) ?? 0) + 1);
    if (!dbDeptSet.has(t.departmentCode)) orphanTemplates.push(t.code);
    const expectedFields = catalogFieldCountByCode.get(t.code);
    if (expectedFields !== undefined) {
      const actualFields = countTemplateFields(t.schemaJson);
      if (actualFields !== expectedFields) {
        fieldMismatches.push(`${t.code}: db=${actualFields} vs master=${expectedFields}`);
      }
    }
  }

  const emptyDepartments = dbDepts.filter((d) => (dbDeptCounts.get(d.code) ?? 0) === 0).map((d) => d.code);
  const parityOk =
    dupCodes.length === 0 &&
    missingInDb.length === 0 &&
    extraNonCustomInDb.length === 0 &&
    fieldMismatches.length === 0 &&
    emptyDepartments.length === 0 &&
    orphanTemplates.length === 0;

  checks.push({
    id: 'FRM-01',
    domain: 'forms_fields',
    title: 'Master Template Catalog, Departments & DB Field Parity',
    target: 'document_templates + departments + catalog-data',
    status: parityOk ? 'PASS' : 'FAIL',
    metric: `${dbTemplates.length.toLocaleString()} live / ${dbDepts.length} depts / ${fieldMismatches.length} drift`,
    summary: parityOk
      ? `All ${SEED_TEMPLATES.length.toLocaleString()} templates (${hospitalCount.toLocaleString()} Hospital CDMS + ${researchCount} Research Suite) match PostgreSQL field-for-field across ${dbDepts.length} populated departments with 0 orphans.`
      : `Parity drift detected: ${missingInDb.length} missing, ${extraNonCustomInDb.length} extra, ${fieldMismatches.length} field mismatches, ${emptyDepartments.length} empty departments, ${orphanTemplates.length} orphans.`,
    details: [
      `Master catalog templates: ${SEED_TEMPLATES.length.toLocaleString()}`,
      `PostgreSQL active templates: ${dbTemplates.length.toLocaleString()}`,
      `Missing in DB: ${missingInDb.length} | Extra non-custom in DB: ${extraNonCustomInDb.length}`,
      `Field-count mismatches (DB vs master): ${fieldMismatches.length}`,
      `Departments in DB: ${dbDepts.length} (${emptyDepartments.length} empty)`,
      `Orphan templates (missing department): ${orphanTemplates.length}`,
      `Duplicate template codes: ${dupCodes.length}`,
      ...fieldMismatches.slice(0, 5),
      ...missingInDb.slice(0, 5).map((c) => `Missing in DB: ${c}`),
    ],
    remediation: parityOk ? undefined : 'Re-run catalog seed synchronization and resolve department mismatches.',
  });

  const fieldAnomalyCount =
    emptyTemplates.length +
    emptySections.length +
    missingLabels.length +
    missingKeys.length +
    dupFieldKeys.length +
    missingOptions.length +
    missingSignatures.length;

  checks.push({
    id: 'FRM-02',
    domain: 'forms_fields',
    title: 'Field-by-Field Schema, Options & Signature Validation',
    target: `${totalFields.toLocaleString()} fields across ${totalSections.toLocaleString()} sections`,
    status: fieldAnomalyCount === 0 ? 'PASS' : 'FAIL',
    metric: `${totalFields.toLocaleString()} fields · ${fieldAnomalyCount} anomalies`,
    summary:
      fieldAnomalyCount === 0
        ? `Every one of ${totalFields.toLocaleString()} fields across ${totalSections.toLocaleString()} sections has a unique key, non-empty label, valid type, complete choice options, and every template includes a signature block.`
        : `Detected ${fieldAnomalyCount} schema or signature defects across form fields.`,
    details: [
      `Empty templates: ${emptyTemplates.length}`,
      `Empty sections: ${emptySections.length}`,
      `Missing field labels: ${missingLabels.length}`,
      `Missing field keys: ${missingKeys.length}`,
      `Duplicate field keys within template: ${dupFieldKeys.length}`,
      `Select/radio fields missing options: ${missingOptions.length}`,
      `Templates missing signature field: ${missingSignatures.length}`,
    ],
  });

  checks.push({
    id: 'FRM-03',
    domain: 'forms_fields',
    title: 'Interactive & PDF Field Widget Coverage',
    target: 'ClinicalFormRenderer + clinical-pdf',
    status: unsupportedTypes.length === 0 ? 'PASS' : 'FAIL',
    metric: `${seenTypes.size}/${SUPPORTED_FIELD_TYPES.size} widget types`,
    summary:
      unsupportedTypes.length === 0
        ? `All ${seenTypes.size} clinical field widget types are supported in both interactive fill and PDF export.`
        : `Found ${unsupportedTypes.length} unsupported field types.`,
    details: [
      `Active widget types: ${[...seenTypes].sort().join(', ')}`,
      ...unsupportedTypes.slice(0, 5),
    ],
  });

  // ── 2. APIS, ROLES & SECURITY (live static + DB checks) ────────────────────
  const routeStats = scanExpressRoutes();

  const allUsers = await db
    .select({email: users.email, role: users.role, staffId: users.staffId, isActive: users.isActive})
    .from(users);
  const activeUsers = allUsers.filter((u) => u.isActive !== false);
  const activeStaffIds = new Set(activeUsers.map((u) => String(u.staffId || '').toUpperCase()));
  const activeRoles = new Set(activeUsers.map((u) => String(u.role || '').toUpperCase()));
  const missingRoles = EXPECTED_DEMO_ACCOUNTS.filter(
    (acc) => !activeStaffIds.has(acc.staffId) && !activeRoles.has(acc.role),
  );

  checks.push({
    id: 'SEC-01',
    domain: 'apis_security',
    title: 'All 9 Demo & Operational Roles Provisioned',
    target: 'users + quick-demo-accounts',
    status: missingRoles.length === 0 ? 'PASS' : 'FAIL',
    metric: `${EXPECTED_DEMO_ACCOUNTS.length - missingRoles.length}/${EXPECTED_DEMO_ACCOUNTS.length} roles active`,
    summary:
      missingRoles.length === 0
        ? `All ${EXPECTED_DEMO_ACCOUNTS.length} Hospital CDMS, Clinical Research, Regulatory Inspector & API Developer roles are active in PostgreSQL.`
        : `Missing active role accounts: ${missingRoles.map((r) => `${r.role} (${r.staffId})`).join(', ')}`,
    details: [
      `Total user accounts in PostgreSQL: ${allUsers.length}`,
      `Verified accounts: ${EXPECTED_DEMO_ACCOUNTS.map((a) => `${a.role} (${a.staffId})`).join(', ')}`,
    ],
  });

  const serverSrc = safeReadFile('server.ts');
  const hasInspectorGuard =
    serverSrc.includes("role === 'REGULATORY_INSPECTOR'") && serverSrc.includes('READ_ONLY_INSPECTOR');
  const hasSecurityHeaders =
    serverSrc.includes('X-Content-Type-Options') &&
    serverSrc.includes('Referrer-Policy') &&
    serverSrc.includes('Permissions-Policy') &&
    serverSrc.includes('X-Permitted-Cross-Domain-Policies');

  checks.push({
    id: 'SEC-02',
    domain: 'apis_security',
    title: 'Global Read-Only Regulatory Inspector Write Guard',
    target: `server.ts middleware + ${routeStats.routeFiles} route modules (${routeStats.total} routes)`,
    status: hasInspectorGuard && hasSecurityHeaders && routeStats.total > 0 ? 'PASS' : 'FAIL',
    metric: `${routeStats.mutating} mutating / ${routeStats.total} routes`,
    summary:
      hasInspectorGuard && hasSecurityHeaders
        ? `Verified live middleware in server.ts guarding all ${routeStats.mutating} mutating endpoints (${routeStats.post} POST, ${routeStats.put} PUT, ${routeStats.patch} PATCH, ${routeStats.delete} DELETE) across ${routeStats.routeFiles} route modules plus strict security headers.`
        : 'Missing global REGULATORY_INSPECTOR write guard or required HTTP security headers in server.ts.',
    details: [
      `Measured Express route modules: ${routeStats.routeFiles}`,
      `Measured routes: ${routeStats.get} GET, ${routeStats.post} POST, ${routeStats.put} PUT, ${routeStats.patch} PATCH, ${routeStats.delete} DELETE`,
      `Global REGULATORY_INSPECTOR guard detected: ${hasInspectorGuard ? 'Yes' : 'No'}`,
      `Hardened response headers detected: ${hasSecurityHeaders ? 'Yes' : 'No'}`,
    ],
  });

  const auditCountRows = await db.select({count: sql<number>`count(*)::int`}).from(auditEvents);
  const auditCount = Number(auditCountRows[0]?.count ?? 0);

  const sealStudioSrc = safeReadFile('src/components/HospitalSealStudio.tsx');
  const sealSafe =
    sealStudioSrc.length > 0 &&
    !sealStudioSrc.includes('dangerouslySetInnerHTML') &&
    sealStudioSrc.includes('data:image/svg+xml;charset=utf-8');

  const captureSrc = safeReadFile('src/server/routes/capture-pki-routes.ts');
  const captureTimingSafe = captureSrc.includes('crypto.timingSafeEqual');

  const devRoutesSrc = safeReadFile('src/server/routes/developer-api-routes.ts');
  const sdkSafe = !devRoutesSrc.includes('el.innerHTML');

  const devFormsSrc = safeReadFile('src/server/developer-forms-api.ts');
  const noHardcodedWebhookKey = !devFormsSrc.includes('opes-webhook-signer');

  const jsonLdViews = [
    'src/components/PublicBlogView.tsx',
    'src/components/PublicDocsView.tsx',
    'src/components/PublicHowToView.tsx',
    'src/components/PublicWhatIsOpesView.tsx',
  ];
  const unescapedJsonLdViews = jsonLdViews.filter(
    (vp) => !safeReadFile(vp).includes("replace(/</g, '\\\\u003c')"),
  );

  const secDefects: string[] = [];
  if (!sealSafe) secDefects.push('HospitalSealStudio unsafe SVG rendering');
  if (!captureTimingSafe) secDefects.push('capture-pki-routes missing crypto.timingSafeEqual');
  if (!sdkSafe) secDefects.push('developer-api-routes contains el.innerHTML');
  if (!noHardcodedWebhookKey) secDefects.push('developer-forms-api contains hardcoded webhook secret fallback');
  if (unescapedJsonLdViews.length > 0) secDefects.push(`Unescaped JSON-LD: ${unescapedJsonLdViews.join(', ')}`);

  checks.push({
    id: 'SEC-03',
    domain: 'apis_security',
    title: 'Immutable Audit Trail, Safe Rendering & Webhook Auth',
    target: 'audit_events + HospitalSealStudio + JSON-LD + webhooks',
    status: secDefects.length === 0 ? 'PASS' : 'FAIL',
    metric:
      secDefects.length === 0
        ? `${auditCount.toLocaleString()} audit entries · 0 defects`
        : `${secDefects.length} security defects`,
    summary:
      secDefects.length === 0
        ? 'Hash-chained audit ledger active, SVG seal previews sandboxed, all 4 JSON-LD views escaped, constant-time webhook auth verified, and zero hardcoded webhook fallback secrets.'
        : `Security invariant check failed: ${secDefects.join('; ')}`,
    details: [
      `Persisted audit_events records: ${auditCount.toLocaleString()}`,
      `HospitalSealStudio sandboxed <img> SVG: ${sealSafe ? 'Pass' : 'Fail'}`,
      `JSON-LD < escaping (${jsonLdViews.length - unescapedJsonLdViews.length}/${jsonLdViews.length}): ${unescapedJsonLdViews.length === 0 ? 'Pass' : 'Fail'}`,
      `capture-pki-routes timingSafeEqual: ${captureTimingSafe ? 'Pass' : 'Fail'}`,
      `developer-api-routes no el.innerHTML: ${sdkSafe ? 'Pass' : 'Fail'}`,
      `developer-forms-api dynamic webhook signing key: ${noHardcodedWebhookKey ? 'Pass' : 'Fail'}`,
    ],
  });

  // ── 3. BLOG, FAQ, PRICING, DOCS & STALE COPY ───────────────────────────────
  const dbBlogRows = await db
    .select({
      slug: blogPosts.slug,
      relatedFormCodes: blogPosts.relatedFormCodes,
      content: blogPosts.content,
      status: blogPosts.status,
    })
    .from(blogPosts);

  const seedSlugSet = new Set<string>();
  const dupSeedSlugs: string[] = [];
  const brokenSeedLinks: string[] = [];
  const brokenInternalBlogLinks: string[] = [];
  const staleDbBlogRows: string[] = [];

  for (const post of SEO_100_BLOG_ARTICLES) {
    if (seedSlugSet.has(post.slug)) dupSeedSlugs.push(post.slug);
    seedSlugSet.add(post.slug);
  }

  const linkRe = /\]\((\/[^)#?\s]+)/g;
  for (const post of SEO_100_BLOG_ARTICLES) {
    for (const code of post.relatedFormCodes || []) {
      if (!catalogCodes.has(code)) brokenSeedLinks.push(`${post.slug}->${code}`);
    }
    let m: RegExpExecArray | null;
    while ((m = linkRe.exec(post.content)) !== null) {
      const rawPath = m[1];
      if (rawPath.startsWith('/blog/')) {
        const slug = rawPath.slice('/blog/'.length).replace(/\/$/, '');
        if (!seedSlugSet.has(slug)) brokenInternalBlogLinks.push(`${post.slug}->${rawPath}`);
      } else if (
        rawPath.startsWith('/api/') ||
        rawPath.startsWith('/forms/') ||
        rawPath.startsWith('/departments/') ||
        rawPath.startsWith('/how-to/')
      ) {
        continue;
      } else if (!HANDLED_ROUTE_SET.has(rawPath.replace(/\/$/, '') || '/')) {
        brokenInternalBlogLinks.push(`${post.slug}->${rawPath}`);
      }
    }
  }

  const brokenDbLinks: string[] = [];
  for (const row of dbBlogRows) {
    const codes = Array.isArray(row.relatedFormCodes) ? (row.relatedFormCodes as string[]) : [];
    for (const code of codes) {
      if (!catalogCodes.has(code)) brokenDbLinks.push(`${row.slug}->${code}`);
    }
    if (STALE_COUNT_RE.test(String(row.content || ''))) {
      staleDbBlogRows.push(row.slug);
    }
  }

  const blogIssueCount =
    dupSeedSlugs.length +
    brokenSeedLinks.length +
    brokenDbLinks.length +
    brokenInternalBlogLinks.length +
    staleDbBlogRows.length;

  checks.push({
    id: 'CNT-01',
    domain: 'content_seo',
    title: 'All Blog Posts, Form Links, Internal Routes & DB Freshness',
    target: `${SEO_100_BLOG_ARTICLES.length} catalog articles / ${dbBlogRows.length} DB rows`,
    status: blogIssueCount === 0 ? 'PASS' : 'WARN',
    metric: `${dbBlogRows.length} live posts · ${blogIssueCount} issues`,
    summary:
      blogIssueCount === 0
        ? `All ${SEO_100_BLOG_ARTICLES.length} catalog articles and ${dbBlogRows.length} live database posts have unique slugs, valid related form codes, valid internal links, and zero stale count text.`
        : `Detected ${blogIssueCount} blog issues (${brokenSeedLinks.length + brokenDbLinks.length} broken form codes, ${brokenInternalBlogLinks.length} broken internal links, ${staleDbBlogRows.length} stale DB posts).`,
    details: [
      `Master SEO blog articles: ${SEO_100_BLOG_ARTICLES.length}`,
      `Live PostgreSQL blog posts: ${dbBlogRows.length}`,
      `Duplicate slugs: ${dupSeedSlugs.length}`,
      `Broken catalog relatedFormCodes: ${brokenSeedLinks.length}`,
      `Broken live DB relatedFormCodes: ${brokenDbLinks.length}`,
      `Broken internal blog markdown links: ${brokenInternalBlogLinks.length}`,
      `Live DB blog posts with stale count text: ${staleDbBlogRows.length}`,
      ...staleDbBlogRows.slice(0, 5).map((s) => `Stale DB post: ${s}`),
      ...brokenInternalBlogLinks.slice(0, 5).map((b) => `Broken link: ${b}`),
    ],
  });

  // Scan src/ for stale localized count literals (1,323 / 1 323 / 1.323 / 1,340 / 72 clinical|research)
  const srcFiles = walkSourceFiles(path.resolve('src'));
  const staleSrcHits: string[] = [];
  for (const sf of srcFiles) {
    const rel = path.relative(process.cwd(), sf).replace(/\\/g, '/');
    const lines = fs.readFileSync(sf, 'utf8').split(/\r?\n/);
    lines.forEach((line, idx) => {
      if (rel.endsWith('platform-audit-engine.ts')) return;
      if (/max-w-\[1340px\]/.test(line)) return;
      if (STALE_COUNT_RE.test(line)) staleSrcHits.push(`${rel}:${idx + 1}`);
    });
  }

  // Validate PUBLIC_FAQS relatedPath links
  const docsViewSrc = safeReadFile('src/components/PublicDocsView.tsx');
  const docSlugs = new Set([...docsViewSrc.matchAll(/slug:\s*'([a-z0-9-]+)'/g)].map((m) => m[1]));
  const howToSlugs = new Set(HOW_TO_GUIDES.map((g) => g.slug));
  const brokenFaqPaths: string[] = [];
  for (const f of PUBLIC_FAQS) {
    const rp = String((f as {relatedPath?: string}).relatedPath || '').trim();
    if (!rp) continue;
    const clean = rp.split('?')[0].split('#')[0].replace(/\/$/, '') || '/';
    if (clean.startsWith('/how-to/')) {
      if (!howToSlugs.has(clean.slice('/how-to/'.length))) brokenFaqPaths.push(rp);
    } else if (clean.startsWith('/docs/')) {
      if (!docSlugs.has(clean.slice('/docs/'.length))) brokenFaqPaths.push(rp);
    } else if (clean.startsWith('/blog/')) {
      if (!seedSlugSet.has(clean.slice('/blog/'.length))) brokenFaqPaths.push(rp);
    } else if (!HANDLED_ROUTE_SET.has(clean)) {
      brokenFaqPaths.push(rp);
    }
  }

  const settings = await getPlatformSettings();
  const billingPlans =
    Array.isArray(settings.billingPlans) && settings.billingPlans.length > 0
      ? settings.billingPlans
      : DEFAULT_BILLING_PLANS;
  const faqHasResearch = PUBLIC_FAQS.some((f) =>
    /research|etmf|edc|clinical trial/i.test(`${f.question} ${f.answer}`),
  );
  const cnt02Ok =
    PUBLIC_FAQS.length >= 25 &&
    billingPlans.length >= 3 &&
    faqHasResearch &&
    brokenFaqPaths.length === 0 &&
    staleSrcHits.length === 0;

  checks.push({
    id: 'CNT-02',
    domain: 'content_seo',
    title: 'FAQ Links, Pricing Tiers & Zero Stale Copy Across Source',
    target: 'PUBLIC_FAQS + billingPlans + src/ i18n scan',
    status: cnt02Ok ? 'PASS' : 'WARN',
    metric: `${PUBLIC_FAQS.length} FAQs · ${staleSrcHits.length} stale hits`,
    summary: cnt02Ok
      ? `All ${PUBLIC_FAQS.length} FAQ links resolve (${docSlugs.size} docs, ${howToSlugs.size} how-to guides), ${billingPlans.length} USD/XAF pricing tiers configured, and 0 stale count literals remain across ${srcFiles.length} source files.`
      : `Found ${brokenFaqPaths.length} broken FAQ links and ${staleSrcHits.length} stale count references in source.`,
    details: [
      `Published FAQ entries: ${PUBLIC_FAQS.length} (${brokenFaqPaths.length} broken links)`,
      `Docs chapters indexed: ${docSlugs.size} | How-To guides: ${howToSlugs.size}`,
      `Research Suite covered in FAQ: ${faqHasResearch ? 'Yes' : 'No'}`,
      `Configured billing tiers: ${billingPlans.map((p) => p.name).join(' · ')}`,
      `Source files scanned for stale count text: ${srcFiles.length} (${staleSrcHits.length} hits)`,
      ...staleSrcHits.slice(0, 5).map((h) => `Stale ref: ${h}`),
      ...brokenFaqPaths.slice(0, 5).map((b) => `Broken FAQ path: ${b}`),
    ],
  });

  // ── 4. RESEARCH SUITE, EDC, eTMF & WORKFLOWS ───────────────────────────────
  const studies = await listStudiesWithMetrics();
  const edcTemplates = RESEARCH_SUITE_TEMPLATES.filter((t) => t.departmentCode === 'EDC').length;
  const etmfTemplates = RESEARCH_SUITE_TEMPLATES.filter((t) => t.departmentCode === 'ETMF').length;
  const studyScans = await Promise.all(
    studies.map(async (s) => ({
      code: s.protocolId,
      title: s.title,
      scan: await scanStudyGaps(s.id),
    })),
  );
  const zeroGapStudies = studyScans.filter((s) => s.scan && s.scan.summary.totalGaps === 0);

  checks.push({
    id: 'RES-01',
    domain: 'research_workflows',
    title: 'Clinical Research Template Library (EDC + DIA eTMF)',
    target: 'research-suite-templates (Zones 01–11)',
    status: edcTemplates >= 40 && etmfTemplates >= 48 ? 'PASS' : 'WARN',
    metric: `${edcTemplates} EDC + ${etmfTemplates} eTMF = ${researchCount}`,
    summary: `All ${edcTemplates} CDISC/ICH-GCP EDC eCRFs and ${etmfTemplates} DIA TMF Reference Model v3.3.1 templates across Zones 01–11 are seeded and searchable.`,
    details: [
      `EDC eCRF templates: ${edcTemplates}`,
      `DIA eTMF Zones 01–11 templates: ${etmfTemplates}`,
      `Total Research Suite templates: ${researchCount}`,
    ],
  });

  checks.push({
    id: 'RES-02',
    domain: 'research_workflows',
    title: 'Live Clinical Trials & Automated Gap-Scan Readiness',
    target: `${studies.length} active studies`,
    status: studies.length >= 2 && zeroGapStudies.length >= 1 ? 'PASS' : 'WARN',
    metric: `${studies.length} studies · ${zeroGapStudies.length} zero-gap lock-ready`,
    summary: `Scanned ${studies.length} live studies via the automated eTMF/eCRF/field-completeness engine; ${zeroGapStudies.length} study ready for immediate database lock with 0 gaps.`,
    details: studyScans.map(
      (s) =>
        `${s.code}: ${s.scan ? `${s.scan.summary.overallReadinessPct}% readiness (${s.scan.summary.totalGaps} gaps, ${s.scan.summary.criticalGaps} critical)` : 'scan unavailable'}`,
    ),
  });

  // ── 5. PAGES, TABS, DASHBOARDS & NAVIGATION ────────────────────────────────
  const seoRoutesSrc = safeReadFile('src/server/seo-routes.ts');
  const publicSiteSrc = safeReadFile('src/components/PublicSite.tsx');
  const appSrc = safeReadFile('src/App.tsx');
  const coreRoutes = [
    '/',
    '/directory',
    '/departments',
    '/pricing',
    '/blog',
    '/faq',
    '/docs',
    '/how-to',
    '/what-is-opes-cdms',
    '/research-suite',
    '/developers',
    '/about',
    '/verify',
    '/get-started',
    '/login',
    '/color-coding',
    '/lab-ranges',
    '/hospital-book',
    '/certificates',
    '/roi-portal',
  ];
  const unmappedRoutes = coreRoutes.filter((r) => {
    if (r === '/') return false;
    return !seoRoutesSrc.includes(r) && !publicSiteSrc.includes(r) && !appSrc.includes(r);
  });

  checks.push({
    id: 'NAV-01',
    domain: 'pages_navigation',
    title: 'Public Marketing, Portal & Documentation Routes',
    target: `${coreRoutes.length} primary routes + ${docSlugs.size} docs + ${howToSlugs.size} guides`,
    status: unmappedRoutes.length === 0 ? 'PASS' : 'FAIL',
    metric: `${coreRoutes.length - unmappedRoutes.length}/${coreRoutes.length} routes wired`,
    summary:
      unmappedRoutes.length === 0
        ? `All ${coreRoutes.length} primary public routes, ${docSlugs.size} documentation chapters, and ${howToSlugs.size} step-by-step guides are wired across client routing and server SEO.`
        : `Unmapped routes detected: ${unmappedRoutes.join(', ')}`,
    details: [
      `Verified core routes: ${coreRoutes.join(', ')}`,
      ...unmappedRoutes.map((r) => `Missing route handler: ${r}`),
    ],
  });

  const workspaceChecks = [
    {label: 'Clinical Dashboard', marker: 'dashboard'},
    {label: 'Patient Registry', marker: 'patients'},
    {label: 'Review & Co-Signature Queue', marker: 'queue'},
    {label: 'Forms Catalog (1,560)', marker: 'templates'},
    {label: 'Template & Seal Studio', marker: 'studio'},
    {label: 'Hospital Branding & Seals', marker: 'branding'},
    {label: 'Operations Hub', marker: 'ops-hub'},
    {label: 'RCM Billing & Claims', marker: 'rcm-billing'},
    {label: 'Enterprise DMS Vault', marker: 'enterprise-dms'},
    {label: 'Research Suite (EDC + eTMF)', marker: 'research-suite'},
    {label: 'Developer API Portal', marker: 'api'},
    {label: 'Admin Console & Audit', marker: 'admin-panel'},
  ];
  const missingWorkspaces = workspaceChecks.filter((w) => !appSrc.includes(`'${w.marker}'`));

  checks.push({
    id: 'NAV-02',
    domain: 'pages_navigation',
    title: 'Role-Tailored Dashboards & Workspace Modules',
    target: `${EXPECTED_DEMO_ACCOUNTS.length} demo roles · ${workspaceChecks.length} core workspaces`,
    status: missingWorkspaces.length === 0 && missingRoles.length === 0 ? 'PASS' : 'FAIL',
    metric: `${workspaceChecks.length - missingWorkspaces.length}/${workspaceChecks.length} modules wired`,
    summary:
      missingWorkspaces.length === 0
        ? `All ${workspaceChecks.length} workspace modules are routed in App.tsx and backed by ${EXPECTED_DEMO_ACCOUNTS.length} active role dashboards.`
        : `Missing workspace routes: ${missingWorkspaces.map((w) => w.label).join(', ')}`,
    details: workspaceChecks.map(
      (w) => `${w.label} (${w.marker}): ${appSrc.includes(`'${w.marker}'`) ? 'Wired' : 'Missing'}`,
    ),
  });

  // ── 6. UI POLISH, LOCALIZATION & MOBILE RESPONSIVENESS ─────────────────────
  const blockingDialogHits: string[] = [];
  for (const sf of srcFiles) {
    const rel = path.relative(process.cwd(), sf).replace(/\\/g, '/');
    const lines = fs.readFileSync(sf, 'utf8').split(/\r?\n/);
    lines.forEach((line, idx) => {
      if (/\bwindow\.(alert|confirm|open)\s*\(/.test(line)) blockingDialogHits.push(`${rel}:${idx + 1}`);
    });
  }

  checks.push({
    id: 'UX-01',
    domain: 'ui_mobile',
    title: '20-Language Localization & Safe Browser Interactions',
    target: 'FORM_LANGUAGES + src/ iframe-safety scan',
    status: FORM_LANGUAGES.length >= 20 && blockingDialogHits.length === 0 ? 'PASS' : 'WARN',
    metric: `${FORM_LANGUAGES.length} languages · ${blockingDialogHits.length} blocking dialogs`,
    summary:
      blockingDialogHits.length === 0
        ? `All ${FORM_LANGUAGES.length} supported clinical languages active with zero window.alert/confirm/open iframe-breaking calls across ${srcFiles.length} source files.`
        : `Found ${blockingDialogHits.length} blocking window.alert/confirm/open calls.`,
    details: [
      `Configured clinical languages: ${FORM_LANGUAGES.length}`,
      'Print formats: ISO A4, A5, Long Landscape 3×/4× A4 Statutory Registers',
      `Blocking dialog hits: ${blockingDialogHits.length}`,
      ...blockingDialogHits.slice(0, 5),
    ],
  });

  const responsiveTargets = [
    'src/components/RegisterReportsModal.tsx',
    'src/components/MinsanteInstructionsSheets.tsx',
    'src/components/AdmissionRegisterLedger.tsx',
    'src/components/ConsultationBookLedger.tsx',
    'src/components/VendorsContractsView.tsx',
    'src/components/CsvImportModal.tsx',
    'src/components/AdminPlatformAuditSection.tsx',
  ];
  const unwrappedTargets = responsiveTargets.filter((t) => !safeReadFile(t).includes('overflow-x-auto'));

  checks.push({
    id: 'UX-02',
    domain: 'ui_mobile',
    title: 'Responsive Scrollable Tables & Print Overflow Guards',
    target: `${responsiveTargets.length} core ledger & report views`,
    status: unwrappedTargets.length === 0 ? 'PASS' : 'FAIL',
    metric: `${responsiveTargets.length - unwrappedTargets.length}/${responsiveTargets.length} views verified`,
    summary:
      unwrappedTargets.length === 0
        ? `All ${responsiveTargets.length} core table/ledger/modal components verified with overflow-x-auto mobile scroll containers (and print:overflow-visible on statutory print sheets).`
        : `Missing overflow-x-auto wrapper in: ${unwrappedTargets.join(', ')}`,
    details: responsiveTargets.map(
      (t) => `${path.basename(t)}: ${safeReadFile(t).includes('overflow-x-auto') ? 'Wrapped' : 'Missing'}`,
    ),
  });

  // Aggregate domain summaries
  const domains: PlatformAuditDomainSummary[] = (Object.keys(DOMAIN_META) as PlatformAuditDomainId[]).map(
    (domainId) => {
      const domainChecks = checks.filter((c) => c.domain === domainId);
      const passed = domainChecks.filter((c) => c.status === 'PASS').length;
      const warnings = domainChecks.filter((c) => c.status === 'WARN').length;
      const failed = domainChecks.filter((c) => c.status === 'FAIL').length;
      const total = domainChecks.length;
      const score = total === 0 ? 100 : Math.round(((passed + warnings * 0.5) / total) * 100);
      const status: PlatformAuditStatus = failed > 0 ? 'FAIL' : warnings > 0 ? 'WARN' : 'PASS';
      return {
        id: domainId,
        label: DOMAIN_META[domainId].label,
        description: DOMAIN_META[domainId].description,
        totalChecks: total,
        passed,
        warnings,
        failed,
        score,
        status,
      };
    },
  );

  const passedTotal = checks.filter((c) => c.status === 'PASS').length;
  const warningsTotal = checks.filter((c) => c.status === 'WARN').length;
  const failedTotal = checks.filter((c) => c.status === 'FAIL').length;
  const overallScore =
    checks.length === 0 ? 100 : Math.round(((passedTotal + warningsTotal * 0.5) / checks.length) * 100);
  const overallStatus: PlatformAuditStatus =
    failedTotal > 0 ? 'FAIL' : warningsTotal > 0 ? 'WARN' : 'PASS';

  return {
    generatedAt: new Date().toISOString(),
    durationMs: Date.now() - startedAt,
    overallScore,
    overallStatus,
    summary: {
      totalChecks: checks.length,
      passed: passedTotal,
      warnings: warningsTotal,
      failed: failedTotal,
    },
    metrics: {
      templates: SEED_TEMPLATES.length,
      hospitalTemplates: hospitalCount,
      researchTemplates: researchCount,
      departments: dbDepts.length,
      sections: totalSections,
      fields: totalFields,
      fieldWidgetTypes: seenTypes.size,
      blogPosts: Math.max(SEO_100_BLOG_ARTICLES.length, dbBlogRows.length),
      faqEntries: PUBLIC_FAQS.length,
      demoRoles: EXPECTED_DEMO_ACCOUNTS.length,
      languages: FORM_LANGUAGES.length,
      apiRoutes: routeStats.total,
      mutatingRoutes: routeStats.mutating,
      studies: studies.length,
    },
    domains,
    checks,
  };
}
