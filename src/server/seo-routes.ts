import express from 'express';
import {and, asc, count, desc, eq, ilike, inArray, or, sql, type SQL} from 'drizzle-orm';
import {z} from 'zod';
import {db} from '../db/index.ts';
import {blogPosts, departments, documentTemplates, outboundMessages} from '../db/schema.ts';
import {PUBLIC_FAQS} from '../shared/public-seo-data.ts';
import {
  FORM_LANGUAGES,
  expandMultilingualSearchTerms,
  translateClinicalText,
} from '../shared/form-languages.ts';
import {ALL_HREFLANG_LINKS, SEO_BY_LANG, getSeoForLang} from '../shared/seo-i18n.ts';

function xmlEscape(input: string): string {
  return input
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&apos;');
}

function htmlEscape(input: string): string {
  return input
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;');
}

function resolveOrigin(req: express.Request): string {
  const configured = (process.env['APP_URL'] || '').trim().replace(/\/+$/, '');
  if (configured && /^https?:\/\//i.test(configured)) return configured;
  const proto = String(req.headers['x-forwarded-proto'] || req.protocol || 'https').split(',')[0]?.trim() || 'https';
  const host = String(req.headers['x-forwarded-host'] || req.headers.host || 'localhost:3000').split(',')[0]?.trim() || 'localhost:3000';
  return `${proto}://${host}`;
}

export function createSeoAndPublicRouter(withSeed: express.RequestHandler): express.Router {
  const router = express.Router();

  // ── 1. robots.txt — explicit allow for Search + AI/GEO Answer Engines ──────
  router.get('/robots.txt', (req, res) => {
    const origin = resolveOrigin(req);
    const lines = [
      '# OPES CDMS — Public Clinical Form Directory & Documentation Platform',
      'User-agent: *',
      'Allow: /',
      'Allow: /directory',
      'Allow: /directory/',
      'Allow: /departments',
      'Allow: /blog',
      'Allow: /blog/',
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
      `Sitemap: ${origin}/sitemap.xml`,
      `Sitemap: ${origin}/sitemap-forms.xml`,
      `# AI/LLM Discovery: ${origin}/llms.txt`,
      `# Full Form Index for AI: ${origin}/llms-full.txt`,
      '',
    ];
    res.type('text/plain; charset=utf-8').send(lines.join('\n'));
  });

  // ── 2. Core XML Sitemap (Static Pages + Published Blog Posts) ──────────────
  router.get('/sitemap.xml', withSeed, async (req, res) => {
    const origin = resolveOrigin(req);
    const today = new Date().toISOString().slice(0, 10);
    const staticPages = [
      {loc: '/', priority: '1.0', changefreq: 'daily'},
      {loc: '/directory', priority: '0.95', changefreq: 'daily'},
      {loc: '/departments', priority: '0.9', changefreq: 'weekly'},
      {loc: '/blog', priority: '0.85', changefreq: 'weekly'},
      {loc: '/pricing', priority: '0.85', changefreq: 'weekly'},
      {loc: '/get-started', priority: '0.85', changefreq: 'weekly'},
      {loc: '/about', priority: '0.7', changefreq: 'monthly'},
      {loc: '/faq', priority: '0.85', changefreq: 'weekly'},
      {loc: '/contact', priority: '0.7', changefreq: 'monthly'},
      {loc: '/security', priority: '0.7', changefreq: 'monthly'},
      {loc: '/privacy', priority: '0.5', changefreq: 'yearly'},
      {loc: '/terms', priority: '0.5', changefreq: 'yearly'},
      {loc: '/verify', priority: '0.75', changefreq: 'monthly'},
      {loc: '/roi-portal', priority: '0.75', changefreq: 'monthly'},
      {loc: '/hospital-book', priority: '0.75', changefreq: 'monthly'},
      {loc: '/login', priority: '0.5', changefreq: 'monthly'},
    ];
    const staticXml = staticPages.map((p) => {
      const baseUrl = `${origin}${p.loc}`;
      const alternates = ALL_HREFLANG_LINKS.map(
        ({code, hreflang}) =>
          `    <xhtml:link rel="alternate" hreflang="${hreflang}" href="${xmlEscape(`${baseUrl}?lang=${code}`)}" />`,
      ).join('\n');
      return `  <url>\n    <loc>${xmlEscape(baseUrl)}</loc>\n    <lastmod>${today}</lastmod>\n    <changefreq>${p.changefreq}</changefreq>\n    <priority>${p.priority}</priority>\n${alternates}\n    <xhtml:link rel="alternate" hreflang="x-default" href="${xmlEscape(baseUrl)}" />\n  </url>`;
    });

    let blogXml: string[] = [];
    try {
      const posts = await db
        .select({slug: blogPosts.slug, updatedAt: blogPosts.updatedAt})
        .from(blogPosts)
        .where(eq(blogPosts.status, 'PUBLISHED'))
        .orderBy(desc(blogPosts.publishedAt));
      blogXml = posts.map((post) => {
        const lastmod = (post.updatedAt ? new Date(post.updatedAt) : new Date()).toISOString().slice(0, 10);
        const postUrl = `${origin}/blog/${encodeURIComponent(post.slug)}`;
        return `  <url>\n    <loc>${xmlEscape(postUrl)}</loc>\n    <lastmod>${lastmod}</lastmod>\n    <changefreq>weekly</changefreq>\n    <priority>0.8</priority>\n  </url>`;
      });
    } catch {
      blogXml = [];
    }

    res
      .type('application/xml; charset=utf-8')
      .send(
        `<?xml version="1.0" encoding="UTF-8"?>\n<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9" xmlns:xhtml="http://www.w3.org/1999/xhtml">\n${[...staticXml, ...blogXml].join('\n')}\n</urlset>\n`,
      );
  });

  // ── 3. Dynamic Clinical Forms XML Sitemap (All 1,299+ Templates) ───────────
  router.get('/sitemap-forms.xml', withSeed, async (req, res) => {
    const origin = resolveOrigin(req);
    try {
      const rows = await db
        .select({
          code: documentTemplates.code,
          updatedAt: documentTemplates.updatedAt,
        })
        .from(documentTemplates)
        .where(eq(documentTemplates.status, 'ACTIVE'))
        .orderBy(asc(documentTemplates.code));

      const urls = rows
        .map((r) => {
          const lastmod = (r.updatedAt ? new Date(r.updatedAt) : new Date()).toISOString().slice(0, 10);
          return `  <url>\n    <loc>${xmlEscape(`${origin}/directory/${encodeURIComponent(r.code)}`)}</loc>\n    <lastmod>${lastmod}</lastmod>\n    <changefreq>weekly</changefreq>\n    <priority>0.8</priority>\n  </url>`;
        })
        .join('\n');

      res
        .type('application/xml; charset=utf-8')
        .send(
          `<?xml version="1.0" encoding="UTF-8"?>\n<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">\n${urls}\n</urlset>\n`,
        );
    } catch {
      res.status(500).type('text/plain').send('Unable to generate forms sitemap.');
    }
  });

  // ── 4. llms.txt & llms-full.txt (GEO — Generative Engine Optimization) ─────
  router.get('/llms.txt', withSeed, async (req, res) => {
    const origin = resolveOrigin(req);
    try {
      const [depts, [{totalTemplates}]] = await Promise.all([
        db.select().from(departments).orderBy(asc(departments.sortOrder), asc(departments.name)),
        db.select({totalTemplates: count()}).from(documentTemplates).where(eq(documentTemplates.status, 'ACTIVE')),
      ]);

      const deptLines = depts
        .map((d) => `- [${d.name} (${d.code})](${origin}/directory?dept=${encodeURIComponent(d.code)}): ${d.description}`)
        .join('\n');

      const faqLines = PUBLIC_FAQS.slice(0, 6)
        .map((f) => `### ${f.question}\n${f.answer}`)
        .join('\n\n');

      const md = [
        '# OPES CDMS',
        '',
        `> OPES CDMS is a global Healthcare Document Management System providing ${totalTemplates} structured, print-ready clinical and hospital administrative forms across ${depts.length} departments, complete with completed-record rendering, QR authenticity verification, e-signatures, HIPAA/ISO 15489 retention governance, HL7 FHIR R4 export, and offline-ready clinic printing.`,
        '',
        '## Key Public Pages',
        `- [Home](${origin}/): Overview of OPES CDMS and structured clinical form workflows.`,
        `- [Clinical Forms Directory](${origin}/directory): Searchable public catalog of all ${totalTemplates} hospital and clinical forms across ${depts.length} departments.`,
        `- [Hospital Departments](${origin}/departments): Directory of all ${depts.length} hospital departments and their standardized form collections.`,
        `- [About](${origin}/about): Mission, leadership, document governance standards, and healthcare records architecture.`,
        `- [FAQ](${origin}/faq): Direct answers about clinical forms, consent forms, QR verification, HL7/FHIR export, and compliance.`,
        `- [Contact](${origin}/contact): Reach OPES CDMS for hospital deployment, partnerships, or support.`,
        `- [Security & Compliance](${origin}/security): Zero-PHI public catalog, RBAC/MFA, SHA-256 audit chain, and retention controls.`,
        `- [Privacy Policy](${origin}/privacy): Data stewardship and public catalog privacy policy.`,
        `- [Terms of Service](${origin}/terms): Terms governing use of OPES CDMS.`,
        `- [Verify Printed Document](${origin}/verify): Public QR and Certificate of Destruction verification.`,
        `- [Patient Records Request Portal](${origin}/roi-portal): Self-service Release of Information (ROI) request submission and status lookup.`,
        `- [Hospital Book Designer (A5)](${origin}/hospital-book): Blank printable A5 patient record booklet generator.`,
        `- [Full Form Index for AI Engines](${origin}/llms-full.txt): Complete list of every clinical form code, title, department, and direct link.`,
        '',
        '## Supported Languages (20 Languages & Bilingual Mode)',
        FORM_LANGUAGES.map(
          (l) => `- [${l.name} (${l.nativeName})](${origin}/?lang=${l.code}) — \`${SEO_BY_LANG[l.code].hreflang}\`: ${SEO_BY_LANG[l.code].title}`,
        ).join('\n'),
        '',
        '## Hospital Departments Covered',
        deptLines,
        '',
        '## Direct Answers (AEO)',
        faqLines,
        '',
      ].join('\n');

      res.type('text/plain; charset=utf-8').send(md);
    } catch {
      res.status(500).type('text/plain').send('Unable to generate llms.txt');
    }
  });

  router.get('/llms-full.txt', withSeed, async (req, res) => {
    const origin = resolveOrigin(req);
    try {
      const [depts, tpls] = await Promise.all([
        db.select().from(departments).orderBy(asc(departments.sortOrder), asc(departments.name)),
        db
          .select({
            code: documentTemplates.code,
            title: documentTemplates.title,
            departmentCode: documentTemplates.departmentCode,
            documentType: documentTemplates.documentType,
            pageSize: documentTemplates.pageSize,
            description: documentTemplates.description,
          })
          .from(documentTemplates)
          .where(eq(documentTemplates.status, 'ACTIVE'))
          .orderBy(asc(documentTemplates.departmentCode), asc(documentTemplates.code)),
      ]);

      const deptNameByCode = new Map(depts.map((d) => [d.code, d.name]));
      const grouped = new Map<string, typeof tpls>();
      for (const t of tpls) {
        const list = grouped.get(t.departmentCode) ?? [];
        list.push(t);
        grouped.set(t.departmentCode, list);
      }

      const chunks: string[] = [
        '# OPES CDMS — Complete Public Clinical & Hospital Forms Index',
        '',
        `> Total active templates: ${tpls.length} across ${depts.length} hospital departments. Zero patient data is exposed in this public discovery catalog.`,
        '',
      ];

      for (const [deptCode, items] of grouped.entries()) {
        chunks.push(`## ${deptNameByCode.get(deptCode) ?? deptCode} (${deptCode}) — ${items.length} forms`);
        for (const t of items) {
          chunks.push(
            `- [${t.title} (${t.code})](${origin}/directory/${encodeURIComponent(t.code)}) — ${t.documentType}, ${t.pageSize}. ${t.description}`,
          );
        }
        chunks.push('');
      }

      res.type('text/plain; charset=utf-8').send(chunks.join('\n'));
    } catch {
      res.status(500).type('text/plain').send('Unable to generate llms-full.txt');
    }
  });

  // ── 5. Public Zero-PHI Clinical Forms Directory API ────────────────────────
  router.get('/api/v1/public/forms', withSeed, async (req, res) => {
    try {
      const q = String(req.query['q'] ?? '').trim();
      const dept = String(req.query['dept'] ?? 'ALL').trim().toUpperCase();
      const docType = String(req.query['type'] ?? 'ALL').trim().toUpperCase();
      const page = Math.max(1, Number(req.query['page'] ?? 1) || 1);
      const pageSize = Math.min(60, Math.max(1, Number(req.query['pageSize'] ?? 24) || 24));

      const conditions = [eq(documentTemplates.status, 'ACTIVE')];
      if (dept && dept !== 'ALL') conditions.push(eq(documentTemplates.departmentCode, dept));
      if (docType && docType !== 'ALL') conditions.push(eq(documentTemplates.documentType, docType));
      if (q) {
        const tokens = q.split(/\s+/).map((t) => t.trim()).filter(Boolean).slice(0, 6);
        for (const tok of tokens) {
          const {terms, deptCodes} = expandMultilingualSearchTerms(tok);
          const clauses: SQL[] = [];
          for (const term of terms) {
            const pattern = `%${term}%`;
            const termCond = or(
              ilike(documentTemplates.title, pattern),
              ilike(documentTemplates.code, pattern),
              ilike(documentTemplates.departmentCode, pattern),
              ilike(documentTemplates.description, pattern),
              ilike(documentTemplates.category, pattern),
              ilike(documentTemplates.documentType, pattern),
            );
            if (termCond) clauses.push(termCond);
          }
          if (deptCodes.length > 0) {
            clauses.push(inArray(documentTemplates.departmentCode, deptCodes));
          }
          const tokCond = clauses.length > 0 ? or(...clauses) : undefined;
          if (tokCond) conditions.push(tokCond);
        }
      }

      const whereClause = and(...conditions);
      const [[{total}], rows, depts] = await Promise.all([
        db.select({total: count()}).from(documentTemplates).where(whereClause),
        db
          .select({
            code: documentTemplates.code,
            title: documentTemplates.title,
            departmentCode: documentTemplates.departmentCode,
            documentType: documentTemplates.documentType,
            category: documentTemplates.category,
            pageSize: documentTemplates.pageSize,
            orientation: documentTemplates.orientation,
            description: documentTemplates.description,
            retentionYears: documentTemplates.retentionYears,
            requiresCosign: documentTemplates.requiresCosign,
            currentVersion: documentTemplates.currentVersion,
            downloadCount: documentTemplates.downloadCount,
          })
          .from(documentTemplates)
          .where(whereClause)
          .orderBy(asc(documentTemplates.departmentCode), asc(documentTemplates.title))
          .limit(pageSize)
          .offset((page - 1) * pageSize),
        db.select({code: departments.code, name: departments.name}).from(departments).orderBy(asc(departments.sortOrder), asc(departments.name)),
      ]);

      const deptMap = new Map(depts.map((d) => [d.code, d.name]));
      res.json({
        forms: rows.map((r) => ({...r, departmentName: deptMap.get(r.departmentCode) ?? r.departmentCode})),
        departments: depts,
        total,
        page,
        pageSize,
        totalPages: Math.max(1, Math.ceil(total / pageSize)),
      });
    } catch {
      res.status(500).json({error: 'Unable to load public clinical forms directory.'});
    }
  });

  router.get('/api/v1/public/forms/:code', withSeed, async (req, res) => {
    try {
      const code = String(req.params['code'] ?? '').trim().toUpperCase();
      if (!code || code.length > 64) {
        res.status(400).json({error: 'Invalid form code.'});
        return;
      }
      const [tpl] = await db
        .select()
        .from(documentTemplates)
        .where(and(sql`UPPER(${documentTemplates.code}) = ${code}`, eq(documentTemplates.status, 'ACTIVE')))
        .limit(1);
      if (!tpl) {
        res.status(404).json({error: 'Clinical form not found.'});
        return;
      }
      const [dept] = await db
        .select()
        .from(departments)
        .where(eq(departments.code, tpl.departmentCode))
        .limit(1);

      const schema = (tpl.schemaJson ?? {sections: []}) as {
        hospitalBanner?: string;
        sections?: Array<{
          id: string;
          title: string;
          description?: string;
          fields?: Array<{key: string; label: string; type: string; required?: boolean}>;
        }>;
      };

      const related = await db
        .select({
          code: documentTemplates.code,
          title: documentTemplates.title,
          documentType: documentTemplates.documentType,
          downloadCount: documentTemplates.downloadCount,
        })
        .from(documentTemplates)
        .where(and(eq(documentTemplates.departmentCode, tpl.departmentCode), eq(documentTemplates.status, 'ACTIVE'), sql`${documentTemplates.code} <> ${tpl.code}`))
        .orderBy(desc(documentTemplates.downloadCount), desc(documentTemplates.updatedAt))
        .limit(6);

      res.json({
        form: {
          code: tpl.code,
          title: tpl.title,
          departmentCode: tpl.departmentCode,
          departmentName: dept?.name ?? tpl.departmentCode,
          documentType: tpl.documentType,
          category: tpl.category,
          currentVersion: tpl.currentVersion,
          pageSize: tpl.pageSize,
          orientation: tpl.orientation,
          description: tpl.description,
          retentionYears: tpl.retentionYears,
          requiresCosign: tpl.requiresCosign,
          downloadCount: tpl.downloadCount,
          updatedAt: tpl.updatedAt.toISOString(),
          hospitalBanner: schema.hospitalBanner ?? '',
          schemaJson: tpl.schemaJson,
          sections: (schema.sections ?? []).map((s) => ({
            id: s.id,
            title: s.title,
            description: s.description ?? '',
            fields: (s.fields ?? []).map((f) => ({
              label: f.label,
              type: f.type,
              required: Boolean(f.required),
            })),
          })),
        },
        related,
      });
    } catch {
      res.status(500).json({error: 'Unable to load form details.'});
    }
  });

  // Public Download Counter Increment (Zero-PHI template blueprint)
  router.post('/api/v1/public/forms/:code/download', withSeed, async (req, res) => {
    try {
      const code = String(req.params['code'] ?? '').trim().toUpperCase();
      if (!code || code.length > 64 || !/^[A-Z0-9_-]+$/.test(code)) {
        res.status(400).json({error: 'Invalid form code.'});
        return;
      }
      const [updated] = await db
        .update(documentTemplates)
        .set({
          downloadCount: sql`${documentTemplates.downloadCount} + 1`,
        })
        .where(and(sql`UPPER(${documentTemplates.code}) = ${code}`, eq(documentTemplates.status, 'ACTIVE')))
        .returning({code: documentTemplates.code, downloadCount: documentTemplates.downloadCount});
      if (!updated) {
        res.status(404).json({error: 'Clinical form not found.'});
        return;
      }
      res.json({code: updated.code, downloadCount: updated.downloadCount});
    } catch {
      res.status(500).json({error: 'Unable to record form download.'});
    }
  });

  // ── 6. Public Contact Inquiry Submission ───────────────────────────────────
  router.post('/api/v1/public/contact', async (req, res) => {
    const parsed = z
      .object({
        name: z.string().trim().min(2).max(120),
        email: z.string().trim().email().max(160),
        organization: z.string().trim().max(160).optional(),
        topic: z.enum(['GENERAL', 'DEMO', 'FORMS_CATALOG', 'SECURITY_COMPLIANCE', 'SUPPORT']).optional(),
        message: z.string().trim().min(10).max(2000),
        website: z.string().max(120).optional(), // honeypot
      })
      .safeParse(req.body);

    if (!parsed.success) {
      res.status(400).json({error: 'Please enter your name, a valid email, and a message (at least 10 characters).'});
      return;
    }

    // Silent success on bot honeypot
    if (parsed.data.website && parsed.data.website.trim().length > 0) {
      res.status(201).json({received: true, reference: 'INQ-RECEIVED'});
      return;
    }

    try {
      const ref = `INQ-${Date.now().toString(36).toUpperCase()}`;
      await db.insert(outboundMessages).values({
        messageCode: ref,
        channel: 'CONTACT_FORM',
        recipient: 'info@opescdms.org',
        subject: `[${parsed.data.topic || 'GENERAL'}] ${parsed.data.name}${parsed.data.organization ? ` · ${parsed.data.organization}` : ''}`,
        bodyPreview: `From: ${parsed.data.email} — ${parsed.data.message.slice(0, 320)}`,
        status: 'QUEUED',
        provider: 'PUBLIC_CONTACT',
      });
      res.status(201).json({received: true, reference: ref});
    } catch {
      res.status(500).json({error: 'Unable to submit your message right now. Please try again.'});
    }
  });

  return router;
}

/**
 * Dynamically injects route-specific SEO, OpenGraph, canonical URL, and JSON-LD
 * into production index.html so search engines and AI crawlers see tailored metadata.
 */
export async function injectRouteSeoHtml(baseHtml: string, reqPath: string, origin: string): Promise<string> {
  const [rawPathname, rawQuery = ''] = reqPath.split('?');
  const cleanPath = rawPathname?.replace(/\/+$/, '') || '/';
  const params = new URLSearchParams(rawQuery);
  const requestedLang = params.get('lang');
  const {lang, entry: seoEntry} = getSeoForLang(requestedLang);

  let title = seoEntry.title;
  let description = seoEntry.description;
  const keywords = seoEntry.keywords;
  let extraJsonLd = '';

  try {
    if (cleanPath.startsWith('/directory/')) {
      const code = decodeURIComponent(cleanPath.slice('/directory/'.length)).toUpperCase();
      const [tpl] = await db
        .select({
          code: documentTemplates.code,
          title: documentTemplates.title,
          description: documentTemplates.description,
          departmentCode: documentTemplates.departmentCode,
          documentType: documentTemplates.documentType,
          pageSize: documentTemplates.pageSize,
          updatedAt: documentTemplates.updatedAt,
        })
        .from(documentTemplates)
        .where(and(sql`UPPER(${documentTemplates.code}) = ${code}`, eq(documentTemplates.status, 'ACTIVE')))
        .limit(1);

      if (tpl) {
        const localizedTitle = translateClinicalText(tpl.title, lang);
        title = `${localizedTitle} (${tpl.code}) — OPES CDMS`;
        description = `${tpl.description} (${tpl.code}, ${tpl.pageSize}, 20 languages).`.slice(0, 160);
        const jsonLd = {
          '@context': 'https://schema.org',
          '@type': 'MedicalWebPage',
          name: `${localizedTitle} (${tpl.code})`,
          inLanguage: ALL_HREFLANG_LINKS.map((h) => h.hreflang),
          description: tpl.description,
          url: `${origin}/directory/${encodeURIComponent(tpl.code)}${requestedLang ? `?lang=${encodeURIComponent(lang)}` : ''}`,
          dateModified: tpl.updatedAt.toISOString(),
          specialty: tpl.departmentCode,
          breadcrumb: {
            '@type': 'BreadcrumbList',
            itemListElement: [
              {'@type': 'ListItem', position: 1, name: 'Home', item: `${origin}/`},
              {'@type': 'ListItem', position: 2, name: 'Clinical Forms', item: `${origin}/directory`},
              {'@type': 'ListItem', position: 3, name: localizedTitle, item: `${origin}/directory/${encodeURIComponent(tpl.code)}`},
            ],
          },
        };
        extraJsonLd = `<script type="application/ld+json">${JSON.stringify(jsonLd)}</script>`;
      }
    } else if (!requestedLang && cleanPath === '/directory') {
      title = 'Clinical Forms Directory — 1,323+ Hospital Templates | OPES CDMS';
      description = 'Search and browse 1,323+ structured clinical forms, consent forms, nursing notes, lab orders, prescriptions, and hospital SOP templates in 20 languages.';
    } else if (!requestedLang && cleanPath === '/departments') {
      title = 'Hospital Departments Directory (29) | OPES CDMS';
      description = 'Explore clinical forms, consents, assessments, and documentation templates across all 29 hospital departments.';
    } else if (!requestedLang && cleanPath === '/about') {
      title = 'About OPES CDMS — Healthcare Document Management';
      description = 'Learn how OPES CDMS helps hospitals standardize clinical forms in 20 languages, protect records integrity, and streamline medical records workflows worldwide.';
    } else if (!requestedLang && cleanPath === '/faq') {
      title = 'Clinical Forms & DMS FAQ | OPES CDMS';
      description = 'Direct answers to common questions about structured clinical forms, QR document verification, HIPAA/ISO 15489 retention, HL7 FHIR export, and printing.';
    } else if (!requestedLang && cleanPath === '/contact') {
      title = 'Contact OPES CDMS — Deployments & Support';
      description = 'Contact the OPES CDMS team for hospital deployments, clinical form catalog inquiries, compliance documentation, or technical support.';
    } else if (!requestedLang && cleanPath === '/security') {
      title = 'Security & Compliance — OPES CDMS';
      description = 'Zero-PHI public catalog, role-based access control, SHA-256 tamper-evident audit chains, retention governance, and encryption standards.';
    } else if (!requestedLang && cleanPath === '/privacy') {
      title = 'Privacy Policy — OPES CDMS';
      description = 'Read how OPES CDMS protects patient privacy and keeps the public clinical forms directory free of personal health information.';
    } else if (!requestedLang && cleanPath === '/terms') {
      title = 'Terms of Service — OPES CDMS';
      description = 'Terms governing use of the OPES CDMS public clinical forms directory, verification service, and institutional workspace.';
    } else if (cleanPath.startsWith('/blog/')) {
      const slug = decodeURIComponent(cleanPath.slice('/blog/'.length)).toLowerCase();
      const [post] = await db
        .select()
        .from(blogPosts)
        .where(and(eq(blogPosts.slug, slug), eq(blogPosts.status, 'PUBLISHED')))
        .limit(1);
      if (post) {
        title = `${post.title} — OPES CDMS Blog`;
        description = (post.seoDescription || post.summary || title).slice(0, 160);
        const blogJsonLd = {
          '@context': 'https://schema.org',
          '@type': 'BlogPosting',
          headline: post.title,
          description,
          author: {'@type': 'Person', name: post.authorName},
          datePublished: (post.publishedAt ?? post.createdAt).toISOString(),
          dateModified: post.updatedAt.toISOString(),
          url: `${origin}/blog/${encodeURIComponent(post.slug)}`,
          publisher: {'@type': 'Organization', name: 'OPES CDMS'},
        };
        extraJsonLd = `<script type="application/ld+json">${JSON.stringify(blogJsonLd)}</script>`;
      }
    } else if (!requestedLang && cleanPath === '/blog') {
      title = 'Clinical Governance & Hospital DMS Blog | OPES CDMS';
      description = 'Guides, clinical documentation standards, patient pre-check-in workflows, and compliance briefings from the OPES CDMS editorial team.';
    } else if (!requestedLang && cleanPath === '/login') {
      title = 'Sign In — OPES CDMS';
      description = 'Authorized clinician and medical records staff login for OPES CDMS.';
    }
  } catch {
    // fallback gracefully to baseHtml metadata
  }

  const pageUrlBase = `${origin}${cleanPath === '/' ? '' : cleanPath}`;
  const canonical = requestedLang ? `${pageUrlBase}?lang=${encodeURIComponent(lang)}` : `${origin}${cleanPath === '/' ? '/' : cleanPath}`;
  const hreflangTags = [
    ...ALL_HREFLANG_LINKS.map(
      ({code, hreflang}) =>
        `<link rel="alternate" hreflang="${hreflang}" href="${htmlEscape(`${pageUrlBase || origin}?lang=${code}`)}" />`,
    ),
    `<link rel="alternate" hreflang="x-default" href="${htmlEscape(pageUrlBase || `${origin}/`)}" />`,
  ].join('\n    ');

  let out = baseHtml
    .replace(/<html lang="[^"]*">/, `<html lang="${htmlEscape(seoEntry.hreflang)}">`)
    .replace(/<title>[\s\S]*?<\/title>/, `<title>${htmlEscape(title)}</title>`)
    .replace(/<meta\s+name="description"\s+content="[^"]*"\s*\/?>/, `<meta name="description" content="${htmlEscape(description)}" />`)
    .replace(/<meta\s+name="keywords"\s+content="[^"]*"\s*\/?>/, `<meta name="keywords" content="${htmlEscape(keywords)}" />`)
    .replace(/<meta property="og:locale" content="[^"]*"\s*\/?>/, `<meta property="og:locale" content="${htmlEscape(seoEntry.ogLocale)}" />`)
    .replace(/<meta property="og:title" content="[^"]*"\s*\/?>/, `<meta property="og:title" content="${htmlEscape(title)}" />`)
    .replace(/<meta\s+property="og:description"\s+content="[^"]*"\s*\/?>/, `<meta property="og:description" content="${htmlEscape(description)}" />`)
    .replace(/<meta name="twitter:title" content="[^"]*"\s*\/?>/, `<meta name="twitter:title" content="${htmlEscape(title)}" />`)
    .replace(/<meta\s+name="twitter:description"\s+content="[^"]*"\s*\/?>/, `<meta name="twitter:description" content="${htmlEscape(description)}" />`)
    .replace(/<link rel="canonical" href="[^"]*"\s*\/?>/, `<link rel="canonical" href="${htmlEscape(canonical)}" />`)
    .replace(/(?:<link rel="alternate" hreflang="[^"]*" href="[^"]*"\s*\/>\s*)+/, `${hreflangTags}\n    `);

  if (extraJsonLd) {
    out = out.replace('</head>', `${extraJsonLd}\n  </head>`);
  }
  return out;
}
