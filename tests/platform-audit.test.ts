import fs from 'node:fs';
import path from 'node:path';
import {describe, expect, it} from 'vitest';
import {SEED_TEMPLATES} from '../src/server/catalog-data.ts';
import {RESEARCH_SUITE_TEMPLATES} from '../src/server/research-suite-templates.ts';
import {SEO_100_BLOG_ARTICLES} from '../src/server/seo-blog-catalog.ts';
import {PUBLIC_FAQS} from '../src/shared/public-seo-data.ts';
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

describe('Full-Platform Audit Regression Suite', () => {
  it('validates all 1,446 templates and 57,673+ form fields with zero schema anomalies', () => {
    expect(SEED_TEMPLATES.length).toBeGreaterThanOrEqual(1446);
    expect(RESEARCH_SUITE_TEMPLATES.length).toBeGreaterThanOrEqual(88);

    const seenCodes = new Set<string>();
    let sectionCount = 0;
    let fieldCount = 0;

    for (const tpl of SEED_TEMPLATES) {
      expect(seenCodes.has(tpl.code), `Duplicate template code: ${tpl.code}`).toBe(false);
      seenCodes.add(tpl.code);

      const sections = tpl.schemaJson?.sections ?? [];
      expect(sections.length, `Template ${tpl.code} has no sections`).toBeGreaterThan(0);

      const keysInForm = new Set<string>();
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
          expect(SUPPORTED_WIDGET_TYPES.has(f.type), `Unsupported widget ${f.type} in ${tpl.code}`).toBe(true);
          if (f.type === 'select' || f.type === 'radio') {
            expect(Array.isArray(f.options) && f.options.length > 0, `Missing options on ${tpl.code}:${key}`).toBe(true);
          }
        }
      }
    }

    expect(sectionCount).toBeGreaterThan(7000);
    expect(fieldCount).toBeGreaterThan(55000);
  });

  it('verifies all 172 blog articles have unique slugs and 100% valid relatedFormCodes', () => {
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
  });

  it('verifies security hardening invariants across server and client code', () => {
    const serverSrc = fs.readFileSync(path.resolve('server.ts'), 'utf8');
    expect(serverSrc).toContain("role === 'REGULATORY_INSPECTOR'");
    expect(serverSrc).toContain('READ_ONLY_INSPECTOR');
    expect(serverSrc).toContain('X-Permitted-Cross-Domain-Policies');

    const sealStudioSrc = fs.readFileSync(path.resolve('src/components/HospitalSealStudio.tsx'), 'utf8');
    expect(sealStudioSrc).not.toContain('dangerouslySetInnerHTML');
    expect(sealStudioSrc).toContain('data:image/svg+xml;charset=utf-8');

    const captureRoutesSrc = fs.readFileSync(path.resolve('src/server/routes/capture-pki-routes.ts'), 'utf8');
    expect(captureRoutesSrc).toContain('crypto.timingSafeEqual');

    const devRoutesSrc = fs.readFileSync(path.resolve('src/server/routes/developer-api-routes.ts'), 'utf8');
    expect(devRoutesSrc).not.toContain('el.innerHTML');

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

  it('verifies zero stale 1,323 template counts remain and FAQ/language coverage is intact', () => {
    expect(PUBLIC_FAQS.length).toBeGreaterThanOrEqual(25);
    expect(FORM_LANGUAGES.length).toBeGreaterThanOrEqual(20);

    const checkFiles = [
      'src/shared/i18n/public-pages.ts',
      'src/shared/seo-i18n.ts',
      'src/components/PublicDocsView.tsx',
      'src/components/IntakeQueueView.tsx',
      'src/server/seo-routes.ts',
      'src/server/admin-platform-service.ts',
      'src/shared/how-to-guides.ts',
    ];
    for (const rel of checkFiles) {
      const content = fs.readFileSync(path.resolve(rel), 'utf8');
      expect(content, `Stale 1,323 count found in ${rel}`).not.toContain('1,323');
    }
  });
});
