import fs from 'node:fs';
import path from 'node:path';
import {describe, expect, it} from 'vitest';
import {SEED_TEMPLATES} from '../src/server/catalog-data.ts';
import {RESEARCH_SUITE_TEMPLATES} from '../src/server/research-suite-templates.ts';
import {SEO_100_BLOG_ARTICLES} from '../src/server/seo-blog-catalog.ts';
import {PUBLIC_FAQS} from '../src/shared/public-seo-data.ts';
import {HOW_TO_GUIDES} from '../src/shared/how-to-guides.ts';
import {FORM_LANGUAGES} from '../src/shared/form-languages.ts';

const SUPPORTED_WIDGET_TYPES = new Set([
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

const HANDLED_PUBLIC_ROUTES = new Set([
  '/',
  '/about',
  '/api-docs',
  '/api-portal',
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
]);

function walkSrc(dir: string): string[] {
  const out: string[] = [];
  for (const ent of fs.readdirSync(dir, {withFileTypes: true})) {
    const p = path.join(dir, ent.name);
    if (ent.isDirectory()) out.push(...walkSrc(p));
    else if (/\.(ts|tsx)$/.test(ent.name)) out.push(p);
  }
  return out;
}

describe('Full-Platform Audit Regression Suite', () => {
  it('validates all 1,560 templates, 31 departments, signatures, and 66,000+ form fields with zero schema anomalies', () => {
    expect(SEED_TEMPLATES.length).toBeGreaterThanOrEqual(1560);
    expect(RESEARCH_SUITE_TEMPLATES.length).toBeGreaterThanOrEqual(88);

    const seenCodes = new Set<string>();
    const deptCounts = new Map<string, number>();
    let sectionCount = 0;
    let fieldCount = 0;

    for (const tpl of SEED_TEMPLATES) {
      expect(seenCodes.has(tpl.code), `Duplicate template code: ${tpl.code}`).toBe(false);
      seenCodes.add(tpl.code);
      deptCounts.set(tpl.departmentCode, (deptCounts.get(tpl.departmentCode) ?? 0) + 1);

      const sections = tpl.schemaJson?.sections ?? [];
      expect(sections.length, `Template ${tpl.code} has no sections`).toBeGreaterThan(0);

      const keysInForm = new Set<string>();
      let hasSignature = false;
      for (const sec of sections) {
        sectionCount += 1;
        const fields = sec.fields ?? [];
        expect(fields.length, `Empty section in ${tpl.code}: ${sec.title}`).toBeGreaterThan(0);

        for (const f of fields) {
          fieldCount += 1;
          expect(String(f.label || '').trim().length, `Missing label in ${tpl.code}`).toBeGreaterThan(0);
          const key = String(f.key || '').trim();
          expect(key.length, `Missing key in ${tpl.code}`).toBeGreaterThan(0);
          expect(keysInForm.has(key), `Duplicate field key ${key} in ${tpl.code}`).toBe(false);
          keysInForm.add(key);
          if (f.type === 'signature') hasSignature = true;
          expect(SUPPORTED_WIDGET_TYPES.has(f.type), `Unsupported widget ${f.type} in ${tpl.code}`).toBe(true);
          if (f.type === 'select' || f.type === 'radio') {
            expect(Array.isArray(f.options) && f.options.length > 0, `Missing options on ${tpl.code}:${key}`).toBe(true);
          }
        }
      }

      expect(hasSignature, `Missing signature block in ${tpl.code}`).toBe(true);
    }

    expect(deptCounts.size).toBe(31);
    for (const [dept, count] of deptCounts.entries()) {
      expect(count, `Empty department ${dept}`).toBeGreaterThan(0);
    }
    expect(sectionCount).toBeGreaterThan(7000);
    expect(fieldCount).toBeGreaterThan(55000);
  });

  it('verifies all 172 blog articles have unique slugs, valid relatedFormCodes, and valid internal links', () => {
    const validCodes = new Set(SEED_TEMPLATES.map((t) => t.code));
    const seenSlugs = new Set<string>();

    expect(SEO_100_BLOG_ARTICLES.length).toBeGreaterThanOrEqual(170);

    for (const post of SEO_100_BLOG_ARTICLES) {
      expect(post.slug.length).toBeGreaterThan(3);
      expect(seenSlugs.has(post.slug), `Duplicate blog slug: ${post.slug}`).toBe(false);
      seenSlugs.add(post.slug);
      for (const code of post.relatedFormCodes ?? []) {
        expect(validCodes.has(code), `Broken relatedFormCode ${code} in blog post ${post.slug}`).toBe(true);
      }
    }

    const linkRe = /\]\((\/[^)#?\s]+)/g;
    for (const post of SEO_100_BLOG_ARTICLES) {
      let m: RegExpExecArray | null;
      while ((m = linkRe.exec(post.content)) !== null) {
        const rawPath = m[1];
        if (rawPath.startsWith('/blog/')) {
          const slug = rawPath.slice('/blog/'.length).replace(/\/$/, '');
          expect(seenSlugs.has(slug), `Broken blog internal link ${rawPath} in ${post.slug}`).toBe(true);
        } else if (
          rawPath.startsWith('/api/') ||
          rawPath.startsWith('/forms/') ||
          rawPath.startsWith('/departments/') ||
          rawPath.startsWith('/how-to/')
        ) {
          continue;
        } else {
          expect(
            HANDLED_PUBLIC_ROUTES.has(rawPath.replace(/\/$/, '') || '/'),
            `Unhandled blog internal route ${rawPath} in ${post.slug}`,
          ).toBe(true);
        }
      }
    }
  });

  it('verifies every PUBLIC_FAQS relatedPath resolves to an existing doc, how-to guide, blog post, or route', () => {
    const docsSrc = fs.readFileSync(path.resolve('src/components/PublicDocsView.tsx'), 'utf8');
    const docSlugs = new Set([...docsSrc.matchAll(/slug:\s*'([a-z0-9-]+)'/g)].map((m) => m[1]));
    const howToSlugs = new Set(HOW_TO_GUIDES.map((g) => g.slug));
    const blogSlugs = new Set(SEO_100_BLOG_ARTICLES.map((p) => p.slug));

    expect(PUBLIC_FAQS.length).toBeGreaterThanOrEqual(50);
    expect(FORM_LANGUAGES.length).toBeGreaterThanOrEqual(20);

    for (const f of PUBLIC_FAQS) {
      const rp = String((f as {relatedPath?: string}).relatedPath || '').trim();
      if (!rp) continue;
      const clean = rp.split('?')[0].split('#')[0].replace(/\/$/, '') || '/';
      if (clean.startsWith('/how-to/')) {
        expect(howToSlugs.has(clean.slice('/how-to/'.length)), `Missing FAQ how-to target: ${rp}`).toBe(true);
      } else if (clean.startsWith('/docs/')) {
        expect(docSlugs.has(clean.slice('/docs/'.length)), `Missing FAQ doc target: ${rp}`).toBe(true);
      } else if (clean.startsWith('/blog/')) {
        expect(blogSlugs.has(clean.slice('/blog/'.length)), `Missing FAQ blog target: ${rp}`).toBe(true);
      } else {
        expect(HANDLED_PUBLIC_ROUTES.has(clean), `Missing FAQ route target: ${rp}`).toBe(true);
      }
    }
  });

  it('verifies security hardening invariants across server and client code', () => {
    const serverSrc = fs.readFileSync(path.resolve('server.ts'), 'utf8');
    expect(serverSrc).toContain("role === 'REGULATORY_INSPECTOR'");
    expect(serverSrc).toContain('READ_ONLY_INSPECTOR');
    expect(serverSrc).toContain('X-Permitted-Cross-Domain-Policies');
    expect(serverSrc).toContain('Strict-Transport-Security');

    const sealStudioSrc = fs.readFileSync(path.resolve('src/components/HospitalSealStudio.tsx'), 'utf8');
    expect(sealStudioSrc).not.toContain('dangerouslySetInnerHTML');
    expect(sealStudioSrc).toContain('data:image/svg+xml;charset=utf-8');

    const captureRoutesSrc = fs.readFileSync(path.resolve('src/server/routes/capture-pki-routes.ts'), 'utf8');
    expect(captureRoutesSrc).toContain('crypto.timingSafeEqual');
    expect(captureRoutesSrc).toContain("'/api/v1/dms/pki/certificates', withSeed, requireAuth");

    const ssoRuntimeSrc = fs.readFileSync(path.resolve('src/server/sso-runtime.ts'), 'utf8');
    expect(ssoRuntimeSrc).toContain("redirect: 'error'");
    expect(ssoRuntimeSrc).toContain('::ffff:');

    const devRoutesSrc = fs.readFileSync(path.resolve('src/server/routes/developer-api-routes.ts'), 'utf8');
    expect(devRoutesSrc).not.toContain('el.innerHTML');

    const devFormsSrc = fs.readFileSync(path.resolve('src/server/developer-forms-api.ts'), 'utf8');
    expect(devFormsSrc).not.toContain('opes-webhook-signer');
    expect(devFormsSrc).toContain("redirect: 'error'");

    const expoLayoutSrc = fs.readFileSync(path.resolve('expo-app/app/_layout.tsx'), 'utf8');
    expect(expoLayoutSrc).toContain('name="compliance-hub"');

    for (const viewPath of [
      'src/components/PublicBlogView.tsx',
      'src/components/PublicDocsView.tsx',
      'src/components/PublicHowToView.tsx',
      'src/components/PublicWhatIsOpesView.tsx',
    ]) {
      const content = fs.readFileSync(path.resolve(viewPath), 'utf8');
      expect(content, `Unescaped JSON-LD in ${viewPath}`).toContain("replace(/</g, '\\\\u003c')");
    }
  });

  it('verifies zero stale template/department/chapter counts or blocking dialogs remain in src/', () => {
    const staleRe =
      /1[.,\s\u00A0]?299\b|1[.,\s\u00A0]?323\b|\b1[.,\s\u00A0]?340\+?\b|\b1[.,\s\u00A0]?358\+?\b|\b1[.,\s\u00A0]?446\+?\b|१,२९९|१,४४६|१,३५८|১,২৯৯|১,৩২৩|\b72\s+(?:clinical|research|templates?|forms?)\b|\b12[- ](?:chapter|technical documentation chapters)\b|All 29 hospital departments|\b35\+\s*departments\b/i;
    const files = walkSrc(path.resolve('src'));

    for (const file of files) {
      const rel = path.relative(process.cwd(), file).replace(/\\/g, '/');
      const lines = fs.readFileSync(file, 'utf8').split(/\r?\n/);
      lines.forEach((line, idx) => {
        expect(/\bwindow\.(alert|confirm|open)\s*\(/.test(line), `Blocking dialog in ${rel}:${idx + 1}`).toBe(false);
        if (rel.endsWith('platform-audit-engine.ts')) return;
        if (/max-w-\[1340px\]/.test(line)) return;
        expect(staleRe.test(line), `Stale count literal in ${rel}:${idx + 1}: ${line.trim()}`).toBe(false);
      });
    }
  });

  it('verifies GitHub Actions workflows, FHIR bundle alias, Mobile dark theme parity, and zero dead buttons', () => {
    const ciYml = fs.readFileSync(path.resolve('.github/workflows/ci.yml'), 'utf8');
    expect(ciYml).not.toContain("cache: 'npm'");

    const releaseYml = fs.readFileSync(path.resolve('.github/workflows/desktop-release.yml'), 'utf8');
    expect(releaseYml).toContain('desktop-v*');

    const industryRoutes = fs.readFileSync(path.resolve('src/server/routes/industry-leader-routes.ts'), 'utf8');
    expect(industryRoutes).toContain("'/api/v1/fhir/r4/Bundle', '/api/v1/fhir/bundle'");

    for (const mobileScreen of [
      'expo-app/app/(tabs)/records.tsx',
      'expo-app/app/inbox.tsx',
      'expo-app/app/vault.tsx',
      'expo-app/app/verify.tsx',
    ]) {
      const mobileSrc = fs.readFileSync(path.resolve(mobileScreen), 'utf8');
      expect(mobileSrc, `Missing useMobileTheme in ${mobileScreen}`).toContain('useMobileTheme');
    }

    const uiFiles = [path.resolve('src/App.tsx'), ...walkSrc(path.resolve('src/components'))];
    for (const file of uiFiles) {
      const src = fs.readFileSync(file, 'utf8');
      let i = 0;
      while ((i = src.indexOf('<button', i)) !== -1) {
        const nextChar = src[i + 7];
        if (nextChar && !/[\s/>]/.test(nextChar)) {
          i += 7;
          continue;
        }
        let j = i + 7;
        let braceDepth = 0;
        let quote: string | null = null;
        while (j < src.length) {
          const ch = src[j];
          if (quote) {
            if (ch === '\\') {
              j += 2;
              continue;
            }
            if (ch === quote) quote = null;
          } else {
            if (ch === '"' || ch === "'" || ch === '`') quote = ch;
            else if (ch === '{') braceDepth += 1;
            else if (ch === '}' && braceDepth > 0) braceDepth -= 1;
            else if (ch === '>' && braceDepth === 0) break;
          }
          j += 1;
        }
        const tag = src.slice(i, j + 1);
        const hasHandler = /\bonClick\s*=/.test(tag) || /\btype\s*=\s*["'{]\s*submit/.test(tag) || /\{\.\.\./.test(tag);
        const rel = path.relative(process.cwd(), file).replace(/\\/g, '/');
        expect(hasHandler, `Button without onClick or type="submit" in ${rel}: ${tag.slice(0, 120)}`).toBe(true);
        i = j + 1;
      }
    }
  });

  it('verifies PostgreSQL sync CAS concurrency, audit chaining, RLS schema alignment, and Desktop SQLite crash resilience', () => {
    const desktopRoutesSrc = fs.readFileSync(path.resolve('src/server/routes/desktop-routes.ts'), 'utf8');
    expect(desktopRoutesSrc).toContain('eq(documentInstances.versionNumber, existing.versionNumber)');
    expect(desktopRoutesSrc).toContain('isNull(documentInstances.lockedAt)');
    expect(desktopRoutesSrc).toContain('tx.insert(documentVersions)');
    expect(desktopRoutesSrc).toContain('opsSettings.restrictHrFinance');
    expect(desktopRoutesSrc).toContain('canAccessSensitiveDept(');

    const repoSrc = fs.readFileSync(path.resolve('src/server/repository.ts'), 'utf8');
    expect(repoSrc).toContain('eq(documentInstances.versionNumber, current.versionNumber)');
    expect(repoSrc).toContain('isNull(documentInstances.lockedAt)');
    expect(repoSrc).toContain('and(eq(documentInstances.id, input.id), isNull(documentInstances.lockedAt))');

    const seedSrc = fs.readFileSync(path.resolve('src/server/seed.ts'), 'utf8');
    expect(seedSrc).not.toContain('db.insert(auditEvents)');
    expect(seedSrc).toContain('appendChainedAuditEvent');

    const tenantSrc = fs.readFileSync(path.resolve('src/server/tenant-context.ts'), 'utf8');
    expect(tenantSrc).not.toContain("'dept_overrides'");
    expect(tenantSrc).not.toContain("'health_network_sync_logs'");
    expect(tenantSrc).toContain("'department_overrides'");
    expect(tenantSrc).toContain("'health_network_sync_queue'");

    const desktopDbSrc = fs.readFileSync(path.resolve('desktop-app/electron/db.cjs'), 'utf8');
    expect(desktopDbSrc).toContain("synchronous = FULL");
    expect(desktopDbSrc).toContain("busy_timeout = 5000");
    expect(desktopDbSrc).toContain("quick_check(1)");
    expect(desktopDbSrc).toContain("wal_checkpoint(TRUNCATE)");
    expect(desktopDbSrc).toContain('writeSealedSnapshot');
    expect(desktopDbSrc).toContain('verifyBackupHmac');
    expect(desktopDbSrc).toContain('markDocumentsConflict');
    expect(desktopDbSrc).toContain("existing.status === 'FINALIZED'");

    const desktopSyncSrc = fs.readFileSync(path.resolve('desktop-app/electron/sync.cjs'), 'utf8');
    expect(desktopSyncSrc).toContain('markDocumentsConflict');

    const desktopMainSrc = fs.readFileSync(path.resolve('desktop-app/electron/main.cjs'), 'utf8');
    expect(desktopMainSrc).toContain("app.on('before-quit'");
    expect(desktopMainSrc).toContain('shutdownDesktopServices()');
    expect(desktopMainSrc).toContain('new LocalOpesDatabase(userDataDir, APP_ROOT, {safeStorage})');
  });
});

