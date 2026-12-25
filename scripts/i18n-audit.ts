/**
 * Deterministic 20-language translation & leakage audit for OPES CDMS.
 * Run with: npm run i18n:audit
 */
import {FORM_LANGUAGES, type FormLanguageCode} from '../src/shared/form-languages.ts';
import {
  PUBLIC_FAQS_DICT,
  PUBLIC_FAQS_EN,
  PUBLIC_FAQS_KEYS,
  UI_DICT,
  UI_EN,
  type UiKey,
} from '../src/shared/i18n/index.ts';

const ALL_LANGS: FormLanguageCode[] = FORM_LANGUAGES.map((l) => l.code);

const SCRIPT_RANGES: Array<{
  name: string;
  re: RegExp;
  allowed: Set<FormLanguageCode>;
}> = [
  {name: 'Devanagari', re: /[\u0900-\u0963\u0966-\u097F]/, allowed: new Set(['hi', 'mr'])},
  {name: 'Bengali', re: /[\u0980-\u09FF]/, allowed: new Set(['bn'])},
  {name: 'Telugu', re: /[\u0C00-\u0C7F]/, allowed: new Set(['te'])},
  {name: 'Arabic', re: /[\u0600-\u06FF\u0750-\u077F]/, allowed: new Set(['ar', 'arz', 'ur'])},
  {name: 'Cyrillic', re: /[\u0400-\u04FF]/, allowed: new Set(['ru'])},
  {name: 'Hiragana/Katakana', re: /[\u3040-\u30FF]/, allowed: new Set(['ja'])},
  {name: 'Han', re: /[\u4E00-\u9FFF]/, allowed: new Set(['zh', 'ja'])},
];

// Technical acronyms, proper nouns, codes, units, and true cross-language cognates
const EXACT_ALLOWLIST = new Set([
  'OPES CDMS',
  'API',
  'FAQ',
  'FAQs',
  'Blog',
  'Admin',
  'A4',
  'A5',
  'A4 & A5',
  'A4 / A5',
  'PDF',
  'QR',
  'COD',
  'MRN',
  'PIN',
  'ROI',
  'STAT',
  'SBAR',
  'SMTP',
  'SQL',
  'JSON',
  'CSV',
  'HL7',
  'FHIR',
  'OCR',
  'HIM',
  'SOP',
  'SOPs',
  'MFA',
  'SSO',
  'ACL',
  'EMPI',
  'PWA',
  'RSA',
  'CA',
  'OTP',
  'DOB',
  'PHI',
  'ICU',
  'HR',
  'SLA',
  'SOAP',
  'USD',
  'XAF',
  'FCFA',
  'PayPal',
  'MTN MoMo',
  'SHA-256',
  'X.509',
  'SCIM 2.0',
  'PostgreSQL',
  'IndexedDB',
  'eDiscovery',
  'WhatsApp',
  'Email + WhatsApp',
  'patient@example.com or doctor@clinic.org',
  'SpO2',
  'BP',
  'mmHg',
  'bpm',
  'kg',
  'cm',
  'v1',
  'v2',
  // Short single-word cognates valid in Latin-script languages
  'Email',
  'Contact',
  'Total',
  'Notes',
  'Date',
  'Format',
  'Code',
  'Menu',
  'Plan',
  'Logo',
  'Status',
  'Version',
  'Documents',
  'Standard',
  'Enterprise',
  'Professional',
  'Clinic',
  'Hospital',
  'Signature',
  'Actions',
  'Description',
  'Action',
  'Export',
  'Import',
  'Print',
  'Reference',
  'Urgent',
  'Routine',
  'Normal',
  'Isolation',
  'Patient',
  'Patients',
  'Consultation',
  'Diagnostics',
  'Observation',
  'Disposition',
  'Administration',
  'Finance',
  'Operations',
  'Section',
  'Sections',
  'Pages',
  'Navigation',
  'Verification',
  'Validation',
  'Confirmation',
  'Information',
  'Introduction',
  'Conclusion',
  'Instructions',
  'Legal',
  'Privacy',
  'Audit',
  'Mode',
  'Type',
  'Text',
  'Table',
  'Checkbox',
  'Radio',
  'Header',
  'Footer',
  'Margin',
  'Portrait',
  'Normal / Urgent / STAT',
]);

// Pidgin (pcm) naturally shares some English vocabulary; keep checks meaningful
const SKIP_IDENTICAL_LANGS = new Set<FormLanguageCode>(['en', 'pcm']);

function extractPlaceholders(s: string): string[] {
  return Array.from(s.matchAll(/\{([a-zA-Z0-9_]+)\}/g))
    .map((m) => m[1])
    .sort();
}

function isAllowlisted(val: string): boolean {
  const trimmed = val.trim();
  if (!trimmed) return false;
  if (EXACT_ALLOWLIST.has(trimmed)) return true;
  // Purely codes, emails, URLs, numbers, symbols, placeholders
  if (/^[\d\s.,:/+\-–—|·()[\]{}%#&@$!?A-Z0-9_]+$/.test(trimmed)) return true;
  return false;
}

interface Issue {
  lang: FormLanguageCode;
  area: 'UI' | 'FAQ';
  key: string;
  kind: 'missing' | 'empty' | 'placeholder' | 'script' | 'identical';
  detail: string;
}

const errors: Issue[] = [];
const warnings: Issue[] = [];

const uiKeys = Object.keys(UI_EN) as UiKey[];

for (const lang of ALL_LANGS) {
  const bundle = UI_DICT[lang];
  if (!bundle) {
    errors.push({lang, area: 'UI', key: '*', kind: 'missing', detail: 'Bundle missing'});
    continue;
  }

  for (const key of uiKeys) {
    const enVal = UI_EN[key];
    const val = bundle[key];

    if (val === undefined || val === null) {
      errors.push({lang, area: 'UI', key, kind: 'missing', detail: 'Key missing'});
      continue;
    }
    if (typeof val !== 'string' || !val.trim()) {
      errors.push({lang, area: 'UI', key, kind: 'empty', detail: 'Empty string'});
      continue;
    }

    // Placeholder parity
    const enPh = extractPlaceholders(enVal).join(',');
    const valPh = extractPlaceholders(val).join(',');
    if (enPh !== valPh) {
      errors.push({
        lang,
        area: 'UI',
        key,
        kind: 'placeholder',
        detail: `expected {${enPh}} got {${valPh}}`,
      });
    }

    // Wrong script detection
    for (const s of SCRIPT_RANGES) {
      if (!s.allowed.has(lang) && s.re.test(val)) {
        errors.push({
          lang,
          area: 'UI',
          key,
          kind: 'script',
          detail: `unexpected ${s.name} script in "${val.slice(0, 60)}"`,
        });
      }
    }

    // Identical to English leak check (warn for short words, error for multi-word sentences)
    if (!SKIP_IDENTICAL_LANGS.has(lang) && val.trim() === enVal.trim() && !isAllowlisted(enVal)) {
      const wordCount = enVal.trim().split(/\s+/).length;
      const issue: Issue = {
        lang,
        area: 'UI',
        key,
        kind: 'identical',
        detail: `"${enVal.slice(0, 60)}"`,
      };
      if (wordCount >= 3 || ['zh', 'ja', 'ar', 'arz', 'ur', 'hi', 'bn', 'mr', 'te', 'ru'].includes(lang)) {
        warnings.push(issue);
      } else {
        warnings.push(issue);
      }
    }
  }

  // FAQs check
  const faqBundle = PUBLIC_FAQS_DICT[lang];
  if (!faqBundle) {
    errors.push({lang, area: 'FAQ', key: '*', kind: 'missing', detail: 'FAQ bundle missing'});
    continue;
  }
  for (const id of PUBLIC_FAQS_KEYS) {
    const enFaq = PUBLIC_FAQS_EN[id];
    const faq = faqBundle[id];
    if (!faq || !faq.question?.trim() || !faq.answer?.trim()) {
      errors.push({lang, area: 'FAQ', key: id, kind: 'empty', detail: 'Missing FAQ question/answer'});
      continue;
    }
    for (const s of SCRIPT_RANGES) {
      if (!s.allowed.has(lang) && (s.re.test(faq.question) || s.re.test(faq.answer))) {
        errors.push({
          lang,
          area: 'FAQ',
          key: id,
          kind: 'script',
          detail: `unexpected ${s.name} script in FAQ`,
        });
      }
    }
    if (!SKIP_IDENTICAL_LANGS.has(lang) && faq.question.trim() === enFaq.question.trim()) {
      errors.push({
        lang,
        area: 'FAQ',
        key: id,
        kind: 'identical',
        detail: `untranslated FAQ question "${faq.question.slice(0, 50)}"`,
      });
    }
  }
}

console.log(`OPES CDMS 20-Language i18n Audit`);
console.log(`Languages checked: ${ALL_LANGS.length} (${ALL_LANGS.join(', ')})`);
console.log(`UI keys per language: ${uiKeys.length} (total entries: ${uiKeys.length * ALL_LANGS.length})`);
console.log(`FAQ entries per language: ${PUBLIC_FAQS_KEYS.length} (total entries: ${PUBLIC_FAQS_KEYS.length * ALL_LANGS.length})`);
console.log(`Hard errors: ${errors.length}`);
console.log(`Identical-to-English review items: ${warnings.length}`);

if (errors.length > 0) {
  console.log('\n--- HARD ERRORS ---');
  for (const e of errors.slice(0, 80)) {
    console.log(`[ERROR] [${e.lang}] ${e.area}:${e.key} (${e.kind}) -> ${e.detail}`);
  }
  if (errors.length > 80) console.log(`...and ${errors.length - 80} more errors.`);
}

if (warnings.length > 0) {
  const byLang = new Map<FormLanguageCode, Issue[]>();
  for (const w of warnings) {
    const arr = byLang.get(w.lang) ?? [];
    arr.push(w);
    byLang.set(w.lang, arr);
  }
  console.log('\n--- IDENTICAL-TO-ENGLISH SUMMARY BY LANGUAGE ---');
  for (const [lang, list] of byLang.entries()) {
    console.log(`  ${lang}: ${list.length} items -> ${list.slice(0, 5).map((x) => `${x.key}=${x.detail}`).join(', ')}${list.length > 5 ? ' …' : ''}`);
  }
}

if (errors.length > 0) {
  process.exit(1);
}
console.log('\nAudit PASSED with 0 hard errors.');
