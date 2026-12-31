import {useEffect, useMemo, useState} from 'react';
import {
  Archive,
  ArrowRight,
  BookOpen,
  Building2,
  CheckCircle2,
  Clock,
  Code2,
  CreditCard,
  DollarSign,
  FileCheck2,
  FileText,
  FlaskConical,
  Globe2,
  HelpCircle,
  Layers,
  Lock,
  Menu,
  Newspaper,
  Palette,
  Printer,
  QrCode,
  ShieldAlert,
  ShieldCheck,
  Stethoscope,
  WifiOff,
  X,
  XCircle,
} from 'lucide-react';
import {DEFAULT_BRANDING, type HospitalBranding} from '../shared/types.ts';
import {useLanguage} from '../contexts/LanguageContext.tsx';
import {PublicChrome} from './PublicChrome.tsx';

interface PublicWhatIsOpesViewProps {
  branding?: HospitalBranding;
  onNavigate: (path: string) => void;
  onOpenLogin: () => void;
  onOpenVerify: () => void;
  onOpenHospitalBook: () => void;
  onOpenRoiPortal: () => void;
}

interface TocSection {
  id: string;
  num: string;
  label: string;
}

const TOC_SECTIONS: TocSection[] = [
  {id: 'definition', num: '01', label: 'What Is OPES CDMS?'},
  {id: 'problems-solved', num: '02', label: 'Problems It Solves'},
  {id: 'savings-impact', num: '03', label: 'Money, Time, Space & Errors'},
  {id: 'every-feature', num: '04', label: 'Every Core Feature'},
  {id: 'is-vs-is-not', num: '05', label: 'What It Is vs. Is Not'},
  {id: 'comparison', num: '06', label: 'CDMS vs. EMR vs. Forms'},
  {id: 'emr-ecosystem', num: '07', label: 'API & Medicuria EMR'},
  {id: 'who-uses-it', num: '08', label: 'Who Uses OPES CDMS'},
  {id: 'pricing-advantage', num: '09', label: '2× Cheaper Pricing'},
  {id: 'security-standards', num: '10', label: 'Security & Standards'},
  {id: 'quick-faq', num: '11', label: 'Common Questions'},
];

const SAVINGS_PILLARS = [
  {
    icon: DollarSign,
    accent: 'text-emerald-700',
    metric: '65–85% Lower Cost',
    title: 'Money Saved Every Month',
    summary:
      'Eliminates recurring graphic-designer fees, commercial print-shop bulk minimums, carbonless NCR booklets, toner waste, and boxes of obsolete forms discarded whenever a logo, doctor list, or Ministry guideline changes.',
  },
  {
    icon: Clock,
    accent: 'text-teal-700',
    metric: '5–15 min Reclaimed / Chart',
    title: 'Staff & Clinician Time Saved',
    summary:
      'Ends weeks spent drafting Word tables, chasing approvals, running to the photocopier, and hunting through dusty chart rooms. Instant templates, auto-filled hospital headers, and digital search cut record retrieval from 15 minutes to under 3 seconds.',
  },
  {
    icon: Archive,
    accent: 'text-cyan-700',
    metric: 'Up to 90% Floor Space Freed',
    title: 'Physical Space Reclaimed',
    summary:
      'Replaces walls of steel filing cabinets, pallet storage for pre-printed ward pads, and cramped archive rooms with indexed digital records—freeing expensive hospital floor area for exam rooms, pharmacy counters, or patient beds.',
  },
  {
    icon: ShieldAlert,
    accent: 'text-red-700',
    metric: 'Near-Zero Form & Fraud Errors',
    title: 'Clinical & Legal Errors Prevented',
    summary:
      'Stops illegible handwritten medication orders, cropped photocopies missing allergy boxes, outdated form versions remaining on wards, unverified patient IDs, and forged medical certificates via required fields, color alerts, and SHA-256 QR codes.',
  },
];

const DESIGN_PRINT_VS_OPES_ROWS = [
  {
    dimension: 'Designing & Updating Forms',
    legacy: 'Hire a designer or spend days fighting broken Word/Publisher tables; every Ministry or hospital crest update forces a full redesign.',
    opes: '1,472+ clinical forms ready immediately; update hospital letterhead, seal, or fields once in Template Studio and every ward receives the exact new revision.',
  },
  {
    dimension: 'Printing & Stocking Costs (Money)',
    legacy: 'Pre-print 5,000–50,000 paper forms at commercial print shops, pay for NCR pads and toner, and throw away unused boxes whenever a protocol changes.',
    opes: 'Fill digitally at zero paper cost, or print exact ISO 216 A4/A5 forms strictly on demand with zero dead stock and zero print-shop minimum orders.',
  },
  {
    dimension: 'Clinician & HIM Staff Hours (Time)',
    legacy: 'Nurses photocopy depleted pads, re-write patient demographics across 6 separate sheets, and records clerks spend hours filing and pulling folders.',
    opes: 'Auto-populated patient headers, one-click visit packets, bilingual rendering, and instant full-text search reclaim hundreds of clinical hours every month.',
  },
  {
    dimension: 'Archive & Supply Rooms (Physical Space)',
    legacy: 'Dedicated supply closets for blank form cartons plus entire archive rooms packed with 7–20 years of bulky paper folders and fire/moisture risk.',
    opes: 'Compact cloud + offline encrypted storage frees 20–100+ m² of prime clinical floor space and eliminates cabinets, shelves, and lost-chart storage fees.',
  },
  {
    dimension: 'Safety, Audit & Anti-Fraud (Errors)',
    legacy: 'Smudged photocopies, illegible handwriting, missed drug allergies, unsigned surgical consents, and easily counterfeited paper certificates.',
    opes: 'Mandatory safety checks, WCAG clinical color-coded alerts, automated critical lab warnings, co-signature locks, and instant public SHA-256 QR verification.',
  },
];

const PRICING_BENCHMARK_ROWS = [
  {
    segment: 'Clinic / Hospital Starter',
    tier: 'Community Starter',
    opesUsd: '$0 / mo',
    opesXaf: '0 XAF / mo',
    competitorUsd: '$150–$250 / mo',
    advantage: 'Free forever (500+ forms)',
  },
  {
    segment: 'Single / Multi-Dept Hospital',
    tier: 'Multi-Campus Pro',
    opesUsd: '$149 / mo',
    opesXaf: '90,000 XAF / mo',
    competitorUsd: '$300–$450 / mo',
    advantage: '2×+ cheaper (Save 50%+)',
  },
  {
    segment: 'Hospital Network / Ministry',
    tier: 'Health Network Enterprise',
    opesUsd: '$399 / mo',
    opesXaf: '240,000 XAF / mo',
    competitorUsd: '$850–$1,900 / mo',
    advantage: '2×–4× cheaper',
  },
  {
    segment: 'EMR / IHIS API — Startup',
    tier: 'API Starter (25k calls)',
    opesUsd: '$99 / mo',
    opesXaf: '60,000 XAF / mo',
    competitorUsd: '$200–$300 / mo',
    advantage: '2×+ cheaper',
  },
  {
    segment: 'EMR / IHIS API — White-Label',
    tier: 'API Growth (150k calls)',
    opesUsd: '$349 / mo',
    opesXaf: '210,000 XAF / mo',
    competitorUsd: '$700–$1,200 / mo',
    advantage: '2×+ cheaper',
  },
  {
    segment: 'EMR / IHIS API — National OEM',
    tier: 'API Enterprise OEM (1M calls)',
    opesUsd: '$1,250 / mo',
    opesXaf: '750,000 XAF / mo',
    competitorUsd: '$2,500–$3,800 / mo',
    advantage: '2×–3× cheaper',
  },
];

const PROBLEMS_SOLVED = [
  {
    number: '01',
    title: 'Fragmented Word, Excel & Photocopy Form Drift',
    problem:
      'Hospitals routinely run on hundreds of unmanaged Microsoft Word files, outdated photocopies, and ward-edited checklists where mandatory safety fields vanish over time.',
    solution:
      'OPES CDMS centralizes 1,472+ version-controlled clinical templates and statutory registers under a single governed catalog with hospital letterhead, seal, and revision locks.',
  },
  {
    number: '02',
    title: 'Counterfeit Medical Certificates, Sick Notes & Lab Reports',
    problem:
      'Paper medical fitness certificates, birth notifications, laboratory results, and referral letters are easily forged or altered with no fast way for embassies, insurers, or employers to check authenticity.',
    solution:
      'Every finalized record receives a cryptographic SHA-256 hash fingerprint and a live QR verification code checked instantly on the public /verify portal without exposing private chart notes.',
  },
  {
    number: '03',
    title: 'Months Wasted Hand-Coding Forms Inside EMR & IHIS Products',
    problem:
      'Software teams building an EMR or Integrated Hospital Information System spend 12–24 months manually coding hundreds of specialty clinical forms, CSS print layouts, and lab validations.',
    solution:
      'The Clinical Forms-as-a-Service API (/developers) lets any EMR/IHIS import full form blueprints, clinical color-coding tokens, drop-in CSS, JSON Schema, HTML, or an embedded form in minutes.',
  },
  {
    number: '04',
    title: 'Power Outages & Unreliable Clinic Internet',
    problem:
      'Cloud-only software freezes triage desks and operating rooms whenever facility Wi-Fi or grid electricity drops, forcing nurses back to unstructured scrap paper.',
    solution:
      'Offline-first PWA caching (IndexedDB) keeps forms usable with zero internet, while exact ISO 216 (A4/A5/Letter) blank-print binders and OCR intake guarantee uninterrupted paper-to-digital continuity.',
  },
  {
    number: '05',
    title: 'Missed Drug Allergies, Vital Alerts & Critical Lab Panic Values',
    problem:
      'Plain black-and-white forms hide life-threatening allergies, hypertensive crises, hypoxia, and critical potassium or glucose panic values inside walls of uniform text.',
    solution:
      'Deterministic WCAG-accessible Clinical Color Coding pairs visual Red/Amber/Teal/Cyan/Indigo cues with explicit text flags and automated Clinical Decision Support (CDS) warnings.',
  },
  {
    number: '06',
    title: 'Epidemic Surveillance & Outbreak Reporting Gaps',
    problem:
      'During Malaria surges or Ebola, Mpox, Yellow Fever, Cholera, and Viral Hepatitis events, facilities struggle to capture mandatory WHO-AFRO IDSR case-investigation fields uniformly.',
    solution:
      'Pre-built, gap-free infectious disease case-investigation, isolation, contact-tracing, and lab-specimen forms export directly to HL7 FHIR R4 and DHIS2 reporting structures.',
  },
  {
    number: '07',
    title: 'Bilingual & Multilingual Clinical Communication Barriers',
    problem:
      'Clinics serving bilingual regions (such as English–French hospitals in Cameroon and West/Central Africa, or international referral centers) maintain duplicate error-prone forms per language.',
    solution:
      '20-language clinical localization with side-by-side bilingual rendering (including RTL Arabic, Hebrew, and Urdu) keeps a single canonical schema while printing or displaying in the patient and clinician language.',
  },
  {
    number: '08',
    title: 'Accreditation Deficiencies, Missing Co-Signatures & Audit Risk',
    problem:
      'Unsigned operative consents, incomplete discharge summaries, and missing custody logs trigger JCI/MoH accreditation penalties and malpractice vulnerability.',
    solution:
      'Automated completeness gates, attending co-signature queues, legal-hold locks, immutable hash-chained audit trails, and a governed Release-of-Information (ROI) workflow close gaps before inspection.',
  },
];

const FEATURE_PILLARS = [
  {
    icon: FileText,
    title: '1,472+ Governed Clinical Templates & Statutory Registers',
    category: 'Clinical Content Library',
    summary:
      'Covers 31 hospital, administrative, and research (EDC/eTMF) departments—Emergency Triage, OPD, Inpatient Nursing, Surgery/OR, Anesthesia, Obstetrics & Maternity, Pediatrics, ICU, Laboratory, Radiology, Pharmacy, Oncology, Dental, Ophthalmology, Psychiatry, Mortuary, HR/Admin, and dedicated Malaria, Ebola, Mpox, Yellow Fever & Hepatitis surveillance packs.',
    highlights: [
      'Structured sections, typed clinical fields, signatures, checklists, and anatomical diagrams',
      'Statutory Outpatient Consultation, Inpatient Admission, Birth, Death, and Lab Registers',
      'Custom Template Studio to clone, edit, version, and publish facility-specific forms',
    ],
  },
  {
    icon: QrCode,
    title: 'Instant QR Code Authenticity & Cryptographic Tamper Sealing',
    category: 'Document Trust & Anti-Fraud',
    summary:
      'Every finalized clinical document or official certificate is sealed with a SHA-256 content digest and scannable QR code linked to a public authenticity verifier.',
    highlights: [
      'Real-time verification of document status, issuing hospital, author, and integrity hash',
      'Privacy-preserving output confirms validity without leaking sensitive medical notes',
      'Append-only hash-chained audit ledger records every view, edit, print, and amendment',
    ],
  },
  {
    icon: Palette,
    title: 'Deterministic Clinical Color Coding & Proposed Lab Critical Ranges',
    category: 'Patient Safety & CDS',
    summary:
      'Standardizes visual clinical safety across digital screens and printed charts—paired with proposed adult, pediatric, and pregnancy lab intervals in Conventional and SI units.',
    highlights: [
      'Red Critical (allergies, panic labs, anaphylaxis), Amber Warning (isolation, borderline), Teal Vitals, Cyan Lab, Indigo Medications',
      'Non-hue-only WCAG AA labels so color-blind staff and monochrome printers preserve meaning',
      'Real-time vital-sign and lab panic callback alerts built directly into form rendering',
    ],
  },
  {
    icon: Printer,
    title: 'Hybrid Paper + Digital Continuity, Offline PWA & Print Precision',
    category: 'Resilient Clinical Operations',
    summary:
      'Designed for real hospital wards—whether fully paperless, hybrid paper-and-digital, or operating through power and internet interruptions.',
    highlights: [
      'Exact ISO 216 A4, A5 Hospital Book, US Letter, and ZPL thermal wristband/specimen labels',
      'One-click Blank Print mode for downtime binders synced to the latest master version',
      'Offline-first IndexedDB draft storage with conflict-safe cloud synchronization',
    ],
  },
  {
    icon: Code2,
    title: 'EMR / IHIS Clinical Forms-as-a-Service API & Embed SDK',
    category: 'Developer & OEM Platform',
    summary:
      'Allows external EMR, IHIS, telehealth, and public-health software teams to import OPES clinical documents—including fields, styling CSS, validation schemas, and live rendering—via metered API keys.',
    highlights: [
      'Form Blueprint JSON, standalone CSS stylesheet, JSON Schema 2020-12, and printable HTML5',
      'Zero-dependency JavaScript Embed SDK (window.OpesForms.mount) with custom EMR branding',
      'Headless submissions returning verified QR records, CDS alerts, HL7 FHIR R4, and webhooks',
    ],
  },
  {
    icon: Globe2,
    title: '20-Language Global & Side-by-Side Bilingual Localization',
    category: 'Global & Regional Readiness',
    summary:
      'Render any clinical form in 20 languages—including side-by-side bilingual charts (e.g., English + French or English + Arabic) with automatic RTL typography.',
    highlights: [
      'Single canonical data schema across all 20 languages prevents translation drift',
      'Purpose-built for bilingual ministries and cross-border referral corridors',
      'Supports both Conventional and SI laboratory units and regional date/paper norms',
    ],
  },
  {
    icon: Building2,
    title: 'Hospital Seal Studio, Letterhead Branding & Multi-Campus Governance',
    category: 'Institutional Identity & RBAC',
    summary:
      'Every hospital applies its official crest, custom stamp/seal presets, certificate borders, campus locations, and role-based clinician permissions.',
    highlights: [
      'Role-Based Access Control (Admin, Physician, Nurse, Lab Tech, HIM, Billing, Viewer)',
      'Fast Ward PIN switching for shared nursing station tablets and computers',
      'Multi-campus institution scoping, visit packets, and patient intake/ROI portals',
    ],
  },
  {
    icon: Layers,
    title: 'Enterprise Interoperability: HL7 FHIR R4, DHIS2 & OPES Health Network',
    category: 'Connected Healthcare Ecosystem',
    summary:
      'Built on open healthcare data standards so documentation never sits trapped in a silo.',
    highlights: [
      'Native HL7 FHIR R4 Bundle / QuestionnaireResponse, LOINC, and ICD-10/11 code mapping',
      'DHIS2 IDSR outbreak aggregation payloads for district and national health reporting',
      'Seamless companion to Medicuria EMR (demo.medicuria.com) across the OPES Health Network',
    ],
  },
  {
    icon: FileCheck2,
    title: 'Optional Research & Trials Suite: EDC + DIA eTMF + Automated Gap Scanner',
    category: 'Clinical Research Extension',
    summary:
      'An opt-in module for teaching hospitals, NGO outbreak cohorts, and CROs—combining 40 CDISC-aligned EDC eCRFs, 48 DIA v3.3.1 eTMF regulatory templates, dedicated PI/CRA/Data Manager/Inspector dashboards, and a live inspection Gap Scanner at 3× lower cost.',
    highlights: [
      'Direct Hospital MRN eSource pre-fill eliminates double transcription into trial eCRFs',
      'Live Gap Scanner catches missing DIA Zones 01–11 documents, uncreated visit eCRFs, blank required fields, and expiring IRB/GCP certificates',
      '21 CFR Part 11 e-signatures, CRA SDV, Read-Only Inspector Mode, and CDISC ODM 1.3.2 XML / SDTM CSV export',
    ],
  },
];

const IS_LIST = [
  {
    title: 'A Dedicated Clinical Documentation Management System (CDMS)',
    detail:
      'Built specifically to author, govern, localize, fill, print, sign, archive, and verify clinical forms, medical certificates, and statutory hospital registers.',
  },
  {
    title: 'A Ready-to-Use Library of 1,472+ Standardized Medical Forms',
    detail:
      'Eliminates months of hospital committee formatting or software engineering by shipping gap-free forms across 35+ specialties and epidemic-prone diseases.',
  },
  {
    title: 'A Hybrid Paper + Digital & Offline-Resilient Platform',
    detail:
      'Equally strong for paperless tablets, offline wards, hybrid blank-print binders, thermal label printers, and scanned document OCR intake.',
  },
  {
    title: 'A Cryptographic Document Verification & Audit Layer',
    detail:
      'Seals finalized records with SHA-256 hashes, hash-chained audit trails, and instant public QR authenticity checking to stop certificate and lab forgery.',
  },
  {
    title: 'An Embeddable Clinical Forms-as-a-Service API for EMRs & IHIS',
    detail:
      'Lets any EMR or health-tech builder (including Medicuria EMR) import clinical templates, styling, validation schemas, and live embeddable forms programmatically.',
  },
];

const IS_NOT_LIST = [
  {
    title: 'NOT a Replacement for Full Hospital ERP, Accounting, or Inventory Systems',
    detail:
      'OPES CDMS does not replace full pharmacy stock management, payroll, general ledger accounting, or enterprise hospital ERP. For a full end-to-end enterprise EMR/IHIS, pair OPES CDMS with Medicuria EMR (demo.medicuria.com).',
  },
  {
    title: 'NOT an Autonomous Medical Diagnosis Tool Replacing Licensed Clinicians',
    detail:
      'Built-in Clinical Decision Support (CDS) alerts, color coding, and lab panic thresholds assist clinician awareness—final clinical judgment, diagnosis, and prescriptions always remain with licensed healthcare professionals.',
  },
  {
    title: 'NOT a Generic Consumer Survey Tool (Like Google Forms or Typeform)',
    detail:
      'Consumer form builders lack clinical LOINC/ICD coding, ISO 216 hospital pagination, attending co-signatures, legal holds, SHA-256 verification, and HL7 FHIR R4 / DHIS2 exports.',
  },
  {
    title: 'NOT a Static PDF Download Directory of Uneditable Scans',
    detail:
      'Every OPES document is a live, structured, schema-driven clinical template that validates data, adapts to 20 languages, applies your hospital seal, and exports clean FHIR JSON as well as print-ready PDFs.',
  },
  {
    title: 'NOT a Cloud-Only Lock-In Trap That Fails Without Internet',
    detail:
      'Hospitals retain full structured data portability (FHIR R4, CSV, ZIP chart bundles, JSON blueprints) and uninterrupted offline/print downtime continuity.',
  },
];

const COMPARISON_ROWS = [
  {
    criterion: 'Primary Purpose',
    opes: 'Governed clinical forms, certificates, registers & embeddable Forms API',
    emr: 'Longitudinal patient chart, orders, billing, pharmacy & scheduling',
    generic: 'General surveys, marketing lead capture & simple web polls',
  },
  {
    criterion: 'Ready-Made Medical Forms',
    opes: '1,472+ specialty & WHO IDSR forms out of the box',
    emr: 'Usually 20–80 basic templates; custom forms take months to build',
    generic: 'None (manual drag-and-drop from scratch)',
  },
  {
    criterion: 'Clinical Color Coding & Lab Panic Alerts',
    opes: 'Built-in WCAG Red/Amber/Teal/Cyan/Indigo + SI/Conv lab ranges',
    emr: 'Varies widely; often inconsistent across modules',
    generic: 'Not supported',
  },
  {
    criterion: 'Print Pagination & Blank Downtime Forms',
    opes: 'Exact ISO 216 A4/A5/Letter pagination + Hospital Seal Studio',
    emr: 'Often raw web-page printouts with broken page breaks',
    generic: 'Poor print formatting; no clinical headers or seals',
  },
  {
    criterion: 'QR Authenticity & Tamper Verification',
    opes: 'Instant SHA-256 hash + public /verify portal on every finalized doc',
    emr: 'Rarely built-in natively',
    generic: 'Not supported',
  },
  {
    criterion: '20-Language & Side-by-Side Bilingual',
    opes: 'Native 20-language localization + RTL Arabic/Hebrew/Urdu',
    emr: 'Usually 1–2 UI languages; forms duplicated per language',
    generic: 'Manual duplicate forms per language',
  },
  {
    criterion: 'Embeddable Forms API for Software Vendors',
    opes: 'Blueprint JSON, CSS, JSON Schema, HTML, Embed SDK & FHIR R4',
    emr: 'Closed proprietary templates tied to one vendor UI',
    generic: 'Generic JSON only; no FHIR, LOINC, or clinical CDS',
  },
  {
    criterion: 'Billing, Pharmacy Stock & Full Hospital ERP',
    opes: 'Out of scope (integrates seamlessly with Medicuria EMR / IHIS)',
    emr: 'Core strength (e.g., Medicuria EMR at demo.medicuria.com)',
    generic: 'Not supported',
  },
];

const AUDIENCE_TRACKS = [
  {
    role: 'Hospital Medical Directors & HIM / Records Officers',
    outcome:
      'Replace uncontrolled Word/paper binders across all departments in days, enforce mandatory safety fields and co-signatures, pass JCI/MoH inspections, and eliminate certificate forgery.',
    actionLabel: 'Browse 1,472 Clinical Forms',
    actionPath: '/directory',
  },
  {
    role: 'Clinic Founders & Multi-Site Hospital Groups',
    outcome:
      'Launch a new clinic with hospital-grade branded documentation on day one—and pair OPES CDMS with Medicuria EMR (demo.medicuria.com) to scale into an enterprise multi-campus health network.',
    actionLabel: 'Launch Hospital Workspace',
    actionPath: '/get-started',
  },
  {
    role: 'Ministries of Health, Public Health Agencies & NGOs',
    outcome:
      'Deploy harmonized Malaria, Ebola, Mpox, Yellow Fever, and Viral Hepatitis IDSR investigation forms across urban and rural clinics with offline resilience and DHIS2/FHIR export.',
    actionLabel: 'Explore Clinical Standards',
    actionPath: '/color-coding',
  },
  {
    role: 'EMR, IHIS & Health-Tech Software Teams',
    outcome:
      'Skip 18 months of manual medical form engineering. Import styled, localized, clinically validated forms into your software via API keys, Blueprint JSON, CSS, or our drop-in Embed SDK.',
    actionLabel: 'Open EMR Forms API Portal',
    actionPath: '/developers',
  },
  {
    role: 'Teaching Hospitals, Academic Investigators & Regional CROs',
    outcome:
      'Activate the optional OPES Research & Trials Suite to run eSource-linked EDC eCRFs, manage all 11 DIA eTMF zones across 88 pre-built trial templates, and run automated Gap Scans for missing documents and fields before regulatory audits.',
    actionLabel: 'Explore Research & Trials Suite',
    actionPath: '/research-suite',
  },
];

const QUICK_FAQS = [
  {
    q: 'If my hospital already uses an EMR (or is adopting Medicuria EMR), why do we still need OPES CDMS?',
    a: 'Even full EMRs rarely ship 1,472+ specialty-specific, print-exact, bilingual, and QR-verifiable forms (such as surgical checklists, mortuary custody forms, WHO IDSR outbreak sheets, and sealed embassy medical certificates). OPES CDMS plugs directly into Medicuria EMR or any IHIS via its Clinical Forms API and HL7 FHIR R4 endpoints so clinicians get governed forms without maintaining them by hand.',
  },
  {
    q: 'Can a small clinic use OPES CDMS before buying a full enterprise EMR?',
    a: 'Yes. Many clinics start on OPES CDMS immediately to standardize intake, consultation notes, lab reports, prescriptions, discharge summaries, and verified certificates—then connect smoothly to Medicuria EMR as their facility expands.',
  },
  {
    q: 'Does OPES CDMS support Clinical Trial Data Management (EDC) and electronic Trial Master File (eTMF) as well?',
    a: 'Yes — cleanly and modularly. Hospital CDMS remains the uncluttered default workspace for day-to-day patient care. Teaching hospitals, outbreak researchers, and CROs can activate the optional OPES Research & Trials Suite (/research-suite) for 88 gap-audited EDC eCRF & DIA v3.3.1 eTMF templates, dedicated role dashboards (PI, CRA Monitor, Data Manager, Read-Only Inspector), automated missing-document & missing-field Gap Scanning, 21 CFR Part 11 signatures, and CDISC ODM/SDTM exports.',
  },
  {
    q: 'Can other EMR or IHIS software companies white-label OPES clinical forms inside their own product?',
    a: 'Yes. Through the OPES Clinical Forms-as-a-Service API (/developers), software vendors can fetch full form blueprints, CSS stylesheets, JSON Schemas, or embeddable interactive forms styled with their own brand colors, logos, and custom domain rules.',
  },
];

export function PublicWhatIsOpesView({
  branding = DEFAULT_BRANDING,
  onNavigate,
  onOpenLogin,
  onOpenVerify,
  onOpenHospitalBook,
  onOpenRoiPortal,
}: PublicWhatIsOpesViewProps) {
  const {dir, isRtl} = useLanguage();
  const [activeSection, setActiveSection] = useState<string>('definition');
  const [mobileTocOpen, setMobileTocOpen] = useState(false);

  useEffect(() => {
    document.title = `What Is OPES CDMS? Complete Platform Guide, Features & Boundaries | ${branding.hospitalName}`;
  }, [branding.hospitalName]);

  useEffect(() => {
    const ids = TOC_SECTIONS.map((s) => s.id);
    const onScroll = () => {
      let current = ids[0]!;
      for (const id of ids) {
        const el = document.getElementById(id);
        if (!el) continue;
        const rect = el.getBoundingClientRect();
        if (rect.top <= 140) current = id;
      }
      setActiveSection(current);
    };
    window.addEventListener('scroll', onScroll, {passive: true});
    return () => window.removeEventListener('scroll', onScroll);
  }, []);

  const jumpTo = (id: string) => {
    setMobileTocOpen(false);
    setActiveSection(id);
    const el = document.getElementById(id);
    if (el) {
      el.scrollIntoView({behavior: 'smooth', block: 'start'});
    }
  };

  const structuredJsonLd = useMemo(() => {
    const origin = typeof window !== 'undefined' ? window.location.origin : 'https://opeshealth.org';
    const graph = {
      '@context': 'https://schema.org',
      '@graph': [
        {
          '@type': 'Article',
          headline: 'What Is OPES CDMS? Complete Guide to Features, Problems Solved, and Platform Scope',
          description:
            'Definitive guide explaining what OPES CDMS is, what clinical and EMR engineering problems it solves, every core capability, and what it is not.',
          author: {'@type': 'Organization', name: 'OPES Health Clinical Standards Board'},
          publisher: {'@type': 'Organization', name: branding.hospitalName || 'OPES CDMS'},
          mainEntityOfPage: {'@type': 'WebPage', '@id': `${origin}/what-is-opes-cdms`},
        },
        {
          '@type': 'SoftwareApplication',
          name: 'OPES CDMS',
          applicationCategory: 'MedicalApplication',
          operatingSystem: 'Web, PWA (Offline-First), REST API',
          description:
            'Hospital Clinical Documentation Management System with 1,472+ governed clinical forms, cryptographic QR authenticity verification, 20-language localization, and an embeddable Clinical Forms-as-a-Service API for EMRs and IHIS.',
          url: `${origin}/what-is-opes-cdms`,
        },
        {
          '@type': 'FAQPage',
          mainEntity: QUICK_FAQS.map((item) => ({
            '@type': 'Question',
            name: item.q,
            acceptedAnswer: {'@type': 'Answer', text: item.a},
          })),
        },
      ],
    };
    return JSON.stringify(graph).replace(/</g, '\\u003c');
  }, [branding.hospitalName]);

  return (
    <PublicChrome
      active="what-is-opes-cdms"
      branding={branding}
      onNavigate={onNavigate}
      onOpenLogin={onOpenLogin}
      onOpenVerify={onOpenVerify}
      onOpenHospitalBook={onOpenHospitalBook}
      onOpenRoiPortal={onOpenRoiPortal}
    >
      <script
        type="application/ld+json"
        dangerouslySetInnerHTML={{__html: structuredJsonLd.replace(/</g, '\\u003c')}}
      />

      <div dir={dir} className="max-w-[1320px] mx-auto px-4 sm:px-6 lg:px-10 py-8 sm:py-10">
        {/* Mobile Section Jump Bar */}
        <div className="lg:hidden mb-5 no-print">
          <button
            type="button"
            onClick={() => setMobileTocOpen((v) => !v)}
            className="w-full flex items-center justify-between gap-2 px-4 py-2.5 rounded-md border border-slate-200 bg-white text-sm font-semibold text-navy cursor-pointer"
          >
            <span className="inline-flex items-center gap-2">
              <Menu className="w-4 h-4 text-slate-700" />
              <span>Page Outline &amp; Quick Navigation</span>
            </span>
            {mobileTocOpen ? <X className="w-4 h-4" /> : <ArrowRight className="w-4 h-4" />}
          </button>
          {mobileTocOpen && (
            <div className="mt-2 p-3 rounded-md border border-slate-200 bg-white space-y-1">
              {TOC_SECTIONS.map((sec) => (
                <button
                  key={sec.id}
                  type="button"
                  onClick={() => jumpTo(sec.id)}
                  className={`w-full flex items-center gap-2.5 px-3 py-2 rounded-md text-start text-xs font-medium cursor-pointer ${
                    activeSection === sec.id
                      ? 'bg-navy text-white font-semibold'
                      : 'text-slate-700 hover:bg-slate-50'
                  }`}
                >
                  <span className="font-mono tabular-nums opacity-75">{sec.num}</span>
                  <span>{sec.label}</span>
                </button>
              ))}
            </div>
          )}
        </div>

        <div className="grid grid-cols-1 lg:grid-cols-[270px_minmax(0,1fr)] gap-8 items-start">
          {/* ── STICKY LEFT SIDEBAR ─────────────────────────────────────────── */}
          <aside className="hidden lg:block sticky top-24 space-y-5 no-print">
            <div className="bg-white border border-slate-200 rounded-md p-4 space-y-3">
              <div className="text-xs font-semibold text-slate-500 px-2">
                What Is OPES CDMS
              </div>
              <nav aria-label="What is OPES CDMS sections" className="space-y-0.5">
                {TOC_SECTIONS.map((sec) => {
                  const active = activeSection === sec.id;
                  return (
                    <button
                      key={sec.id}
                      type="button"
                      onClick={() => jumpTo(sec.id)}
                      className={`w-full flex items-center gap-2.5 px-2.5 py-2 rounded-md text-start text-xs transition-colors cursor-pointer ${
                        active
                          ? 'bg-navy text-white font-semibold'
                          : 'text-slate-700 hover:bg-slate-100 hover:text-navy font-medium'
                      }`}
                    >
                      <span className={`font-mono tabular-nums text-[11px] ${active ? 'text-teal-300' : 'text-slate-400'}`}>
                        {sec.num}
                      </span>
                      <span className="truncate">{sec.label}</span>
                    </button>
                  );
                })}
              </nav>
            </div>

            <div className="bg-white border border-slate-200 rounded-md p-4 space-y-2.5">
              <div className="text-xs font-semibold text-slate-500 px-1">
                Explore Platform
              </div>
              <div className="space-y-1 text-xs">
                {[
                  {label: 'Pricing (2× Cheaper)', path: '/pricing', icon: CreditCard, color: 'text-emerald-700'},
                  {label: 'EMR / IHIS Forms API', path: '/developers', icon: Code2, color: 'text-cyan-700'},
                  {label: 'Research Suite (EDC & eTMF)', path: '/research-suite', icon: FlaskConical, color: 'text-teal-700'},
                  {label: 'Clinical Color Coding', path: '/color-coding', icon: Palette, color: 'text-red-600'},
                  {label: 'Proposed Lab Ranges', path: '/lab-ranges', icon: FlaskConical, color: 'text-cyan-700'},
                  {label: 'Knowledge Library (Blog)', path: '/blog', icon: Newspaper, color: 'text-amber-600'},
                  {label: 'FAQ Answer Hub', path: '/faq', icon: HelpCircle, color: 'text-indigo-600'},
                  {label: 'Documentation (12 Ch.)', path: '/docs', icon: BookOpen, color: 'text-teal-700'},
                ].map((link) => {
                  const Icon = link.icon;
                  return (
                    <button
                      key={link.path}
                      type="button"
                      onClick={() => onNavigate(link.path)}
                      className="w-full flex items-center gap-2 px-2 py-1.5 rounded-md text-start font-medium text-slate-700 hover:bg-slate-50 hover:text-navy cursor-pointer"
                    >
                      <Icon className={`w-3.5 h-3.5 shrink-0 ${link.color}`} />
                      <span className="truncate">{link.label}</span>
                    </button>
                  );
                })}
              </div>
            </div>

            <div className="bg-white border border-slate-200 rounded-md p-4 space-y-3">
              <div className="text-xs font-semibold text-navy">Ready to evaluate?</div>
              <p className="text-xs text-slate-600 leading-relaxed">
                Explore live clinical forms, test QR verification, or generate a sandbox EMR API key in minutes.
              </p>
              <button
                type="button"
                onClick={() => onNavigate('/get-started')}
                className="w-full py-2 px-3 rounded-md bg-navy text-xs font-semibold text-white hover:bg-navy-hover cursor-pointer"
              >
                Launch Hospital Workspace
              </button>
            </div>
          </aside>

          {/* ── MAIN EDITORIAL CONTENT COLUMN ───────────────────────────────── */}
          <main className="min-w-0 space-y-10">
            {/* 01. Hero & Executive Definition */}
            <section
              id="definition"
              className="scroll-mt-24 bg-white border border-slate-200 rounded-md p-6 sm:p-9 space-y-6"
            >
              <div className="flex flex-wrap items-center gap-x-2.5 gap-y-1 text-xs text-slate-500">
                <span className="font-semibold text-teal-800">Platform Guide</span>
                <span aria-hidden="true">·</span>
                <span>Clinical Documentation Management System</span>
                <span aria-hidden="true">·</span>
                <span>Hospital Operations &amp; EMR Forms API</span>
              </div>

              <div className="space-y-4 max-w-3xl">
                <h1
                  className="font-display text-3xl sm:text-5xl font-bold tracking-tight text-navy leading-[1.12]"
                  style={{textWrap: 'balance'}}
                >
                  What Is OPES CDMS?
                </h1>
                <p className="text-base sm:text-lg text-slate-700 leading-relaxed">
                  <strong>OPES CDMS (Clinical Documentation Management System)</strong> is a dedicated medical documentation governance platform, a ready-to-deploy library of{' '}
                  <strong className="font-mono tabular-nums text-navy">1,472+</strong> standardized clinical forms and hospital registers, a cryptographic QR authenticity verification layer, and an embeddable{' '}
                  <strong>Clinical Forms-as-a-Service API</strong> for EMR and IHIS software platforms.
                </p>
                <p className="text-sm sm:text-base text-slate-600 leading-relaxed">
                  In plain terms: hospitals use OPES CDMS to eliminate chaotic Word files, paper drift, and forged certificates—while EMR and hospital software teams use the OPES API so they never have to design, code, localize, and maintain over a thousand clinical forms from scratch.
                </p>
              </div>

              {/* Quantified Proof Strip */}
              <div className="grid grid-cols-2 md:grid-cols-4 gap-4 pt-4 border-t border-slate-200">
                {[
                  {value: '1,472+', label: 'Governed Clinical Templates'},
                  {value: '35+', label: 'Hospital Departments & Packs'},
                  {value: '20', label: 'Clinical Form Languages'},
                  {value: 'SHA-256', label: 'Instant QR Tamper Proof'},
                ].map((metric) => (
                  <div key={metric.label} className="space-y-1">
                    <div className="font-display font-mono tabular-nums text-2xl font-bold text-navy">
                      {metric.value}
                    </div>
                    <div className="text-xs text-slate-600">{metric.label}</div>
                  </div>
                ))}
              </div>

              <div className="flex flex-wrap items-center gap-3 pt-2 no-print">
                <button
                  type="button"
                  onClick={() => onNavigate('/directory')}
                  className="inline-flex items-center gap-2 px-4 py-2.5 rounded-md bg-navy text-xs sm:text-sm font-semibold text-white hover:bg-navy-hover cursor-pointer"
                >
                  <span>Browse Clinical Forms</span>
                  <ArrowRight className={`w-4 h-4 ${isRtl ? 'rotate-180' : ''}`} />
                </button>
                <button
                  type="button"
                  onClick={() => onNavigate('/developers')}
                  className="inline-flex items-center gap-2 px-4 py-2.5 rounded-md border border-slate-300 bg-white text-xs sm:text-sm font-semibold text-navy hover:border-navy cursor-pointer"
                >
                  <Code2 className="w-4 h-4 text-slate-700" />
                  <span>Explore EMR Forms API</span>
                </button>
                <button
                  type="button"
                  onClick={onOpenVerify}
                  className="inline-flex items-center gap-2 px-4 py-2.5 rounded-md border border-slate-300 bg-white text-xs sm:text-sm font-semibold text-slate-700 hover:border-navy hover:text-navy cursor-pointer"
                >
                  <QrCode className="w-4 h-4 text-slate-700" />
                  <span>Test QR Verification</span>
                </button>
              </div>
            </section>

            {/* 02. The Core Problems It Solves */}
            <section id="problems-solved" className="scroll-mt-24 space-y-5">
              <div className="space-y-2">
                <div className="text-xs font-mono tabular-nums text-teal-800 font-semibold">
                  02. Why Hospitals &amp; EMR Teams Adopt OPES CDMS
                </div>
                <h2 className="font-display text-2xl sm:text-3xl font-bold tracking-tight text-navy">
                  Eight Critical Healthcare Documentation Problems It Solves
                </h2>
                <p className="text-sm sm:text-base text-slate-600 max-w-3xl leading-relaxed">
                  Most clinical documentation failures do not happen because doctors refuse to write notes—they happen because facilities lack governed templates, safety visual cues, offline resilience, and verifiable print outputs.
                </p>
              </div>

              <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                {PROBLEMS_SOLVED.map((item) => (
                  <article
                    key={item.number}
                    className="bg-white border border-slate-200 rounded-md p-5 space-y-3"
                  >
                    <div className="flex items-baseline gap-2.5">
                      <span className="font-mono tabular-nums text-xs font-bold text-teal-800">
                        {item.number}.
                      </span>
                      <h3 className="font-display text-base font-bold text-navy leading-snug">
                        {item.title}
                      </h3>
                    </div>
                    <p className="text-xs sm:text-sm text-slate-600 leading-relaxed">
                      <strong className="text-slate-900">The Gap:</strong> {item.problem}
                    </p>
                    <p className="text-xs sm:text-sm text-slate-700 leading-relaxed pt-2 border-t border-slate-100">
                      <strong className="text-teal-900">How OPES Solves It:</strong> {item.solution}
                    </p>
                  </article>
                ))}
              </div>
            </section>

            {/* 03. Stop Designing & Printing Forms Every Time (Money, Time, Space & Errors) */}
            <section id="savings-impact" className="scroll-mt-24 space-y-6">
              <div className="space-y-2">
                <div className="text-xs font-mono tabular-nums text-teal-800 font-semibold">
                  03. End the Form Design &amp; Re-Print Tax
                </div>
                <h2 className="font-display text-2xl sm:text-3xl font-bold tracking-tight text-navy">
                  How OPES CDMS Solves Designing &amp; Printing Forms Over and Over
                </h2>
                <p className="text-sm sm:text-base text-slate-600 max-w-3xl leading-relaxed">
                  Hospitals silently lose tens of thousands of dollars—and thousands of clinical hours—every year to designing Word templates from scratch, paying commercial printers for bulk form runs, storing cartons of paper and steel filing cabinets, and correcting clinical or billing mistakes caused by broken paper charts. OPES CDMS eliminates that entire cycle in four measurable ways.
                </p>
              </div>

              {/* 4 Quantified Savings Cards */}
              <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                {SAVINGS_PILLARS.map((pillar) => {
                  const Icon = pillar.icon;
                  return (
                    <div
                      key={pillar.title}
                      className="bg-white border border-slate-200 rounded-md p-5 space-y-2.5"
                    >
                      <div className="flex items-center justify-between gap-2">
                        <div className="inline-flex items-center gap-2 text-sm font-bold text-navy">
                          <Icon className={`w-4 h-4 shrink-0 ${pillar.accent}`} />
                          <span>{pillar.title}</span>
                        </div>
                        <span className="font-mono tabular-nums text-xs font-bold text-teal-800">
                          {pillar.metric}
                        </span>
                      </div>
                      <p className="text-xs sm:text-sm text-slate-600 leading-relaxed">
                        {pillar.summary}
                      </p>
                    </div>
                  );
                })}
              </div>

              {/* Side-by-Side Traditional Print-Shop Cycle vs OPES CDMS */}
              <div className="bg-white border border-slate-200 rounded-md overflow-hidden">
                <div className="px-5 py-3.5 bg-slate-50 border-b border-slate-200 flex flex-col sm:flex-row sm:items-center justify-between gap-2">
                  <div className="text-xs sm:text-sm font-bold text-navy">
                    Traditional Form Design &amp; Bulk Print Cycle vs. OPES CDMS
                  </div>
                  <button
                    type="button"
                    onClick={() => onNavigate('/pricing')}
                    className="inline-flex items-center gap-1.5 text-xs font-semibold text-teal-800 hover:text-navy cursor-pointer w-fit no-print"
                  >
                    <span>Calculate your hospital&apos;s annual savings</span>
                    <ArrowRight className={`w-3.5 h-3.5 ${isRtl ? 'rotate-180' : ''}`} />
                  </button>
                </div>
                <div className="overflow-x-auto">
                  <table className="w-full text-start border-collapse text-xs sm:text-sm">
                    <thead>
                      <tr className="border-b border-slate-200 text-slate-600 bg-white">
                        <th className="py-3 px-4 text-start font-semibold w-[22%]">Operational Area</th>
                        <th className="py-3 px-4 text-start font-semibold text-slate-600 w-[39%]">
                          Repeatedly Designing &amp; Printing Forms
                        </th>
                        <th className="py-3 px-4 text-start font-bold text-navy w-[39%] bg-teal-50/30">
                          With OPES CDMS
                        </th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-slate-100">
                      {DESIGN_PRINT_VS_OPES_ROWS.map((row) => (
                        <tr key={row.dimension}>
                          <td className="py-3 px-4 font-semibold text-slate-900 align-top">{row.dimension}</td>
                          <td className="py-3 px-4 text-slate-600 align-top leading-relaxed">{row.legacy}</td>
                          <td className="py-3 px-4 text-navy font-medium align-top leading-relaxed bg-teal-50/25">
                            {row.opes}
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              </div>
            </section>

            {/* 04. Every Core Feature Explained */}
            <section id="every-feature" className="scroll-mt-24 space-y-5">
              <div className="space-y-2">
                <div className="text-xs font-mono tabular-nums text-teal-800 font-semibold">
                  04. Complete Platform Architecture
                </div>
                <h2 className="font-display text-2xl sm:text-3xl font-bold tracking-tight text-navy">
                  Every Core Capability Inside OPES CDMS
                </h2>
                <p className="text-sm sm:text-base text-slate-600 max-w-3xl leading-relaxed">
                  OPES CDMS unifies eight interlocking modules so clinical forms remain structured, color-coded, localized, printable, and verifiable from bedside entry through external audit.
                </p>
              </div>

              <div className="grid grid-cols-1 md:grid-cols-2 gap-5">
                {FEATURE_PILLARS.map((pillar) => {
                  const Icon = pillar.icon;
                  return (
                    <div
                      key={pillar.title}
                      className="bg-white border border-slate-200 rounded-md p-6 space-y-4 flex flex-col justify-between"
                    >
                      <div className="space-y-3">
                        <div className="flex items-center gap-2.5 text-xs text-slate-500">
                          <Icon className="w-4 h-4 text-slate-700 shrink-0" />
                          <span className="font-semibold text-teal-800">{pillar.category}</span>
                        </div>
                        <h3 className="font-display text-lg font-bold text-navy leading-snug">
                          {pillar.title}
                        </h3>
                        <p className="text-sm text-slate-600 leading-relaxed">
                          {pillar.summary}
                        </p>
                      </div>
                      <ul className="space-y-1.5 pt-3 border-t border-slate-100 text-xs sm:text-sm text-slate-700">
                        {pillar.highlights.map((hl) => (
                          <li key={hl} className="flex items-start gap-2">
                            <CheckCircle2 className="w-4 h-4 text-slate-700 shrink-0 mt-0.5" />
                            <span>{hl}</span>
                          </li>
                        ))}
                      </ul>
                    </div>
                  );
                })}
              </div>
            </section>

            {/* 05. What OPES CDMS IS vs. What It Is NOT */}
            <section id="is-vs-is-not" className="scroll-mt-24 space-y-5">
              <div className="space-y-2">
                <div className="text-xs font-mono tabular-nums text-teal-800 font-semibold">
                  05. Clear Scope &amp; Honest Boundaries
                </div>
                <h2 className="font-display text-2xl sm:text-3xl font-bold tracking-tight text-navy">
                  What OPES CDMS Is — and What It Is Not
                </h2>
                <p className="text-sm sm:text-base text-slate-600 max-w-3xl leading-relaxed">
                  Healthcare buyers and software architects deserve total clarity before adopting clinical infrastructure. Here is the exact boundary of OPES CDMS.
                </p>
              </div>

              <div className="grid grid-cols-1 lg:grid-cols-2 gap-5 items-stretch">
                {/* What It IS */}
                <div className="bg-white border border-emerald-200 rounded-md p-6 space-y-4">
                  <div className="flex items-center gap-2 pb-3 border-b border-emerald-100">
                    <CheckCircle2 className="w-5 h-5 text-slate-700 shrink-0" />
                    <h3 className="font-display text-lg font-bold text-navy">
                      What OPES CDMS IS
                    </h3>
                  </div>
                  <div className="space-y-4">
                    {IS_LIST.map((item) => (
                      <div key={item.title} className="space-y-1">
                        <div className="text-sm font-bold text-slate-900">{item.title}</div>
                        <p className="text-xs sm:text-sm text-slate-600 leading-relaxed">{item.detail}</p>
                      </div>
                    ))}
                  </div>
                </div>

                {/* What It IS NOT */}
                <div className="bg-white border border-slate-200 rounded-md p-6 space-y-4">
                  <div className="flex items-center gap-2 pb-3 border-b border-slate-200">
                    <XCircle className="w-5 h-5 text-slate-700 shrink-0" />
                    <h3 className="font-display text-lg font-bold text-navy">
                      What OPES CDMS Is NOT
                    </h3>
                  </div>
                  <div className="space-y-4">
                    {IS_NOT_LIST.map((item) => (
                      <div key={item.title} className="space-y-1">
                        <div className="text-sm font-bold text-slate-900">{item.title}</div>
                        <p className="text-xs sm:text-sm text-slate-600 leading-relaxed">{item.detail}</p>
                      </div>
                    ))}
                  </div>
                </div>
              </div>
            </section>

            {/* 06. CDMS vs. EMR vs. Generic Form Builders */}
            <section id="comparison" className="scroll-mt-24 space-y-5">
              <div className="space-y-2">
                <div className="text-xs font-mono tabular-nums text-teal-800 font-semibold">
                  06. Architectural Comparison
                </div>
                <h2 className="font-display text-2xl sm:text-3xl font-bold tracking-tight text-navy">
                  OPES CDMS vs. Full EMR / IHIS vs. Generic Form Builders
                </h2>
              </div>

              <div className="bg-white border border-slate-200 rounded-md overflow-hidden">
                <div className="overflow-x-auto">
                  <table className="w-full text-start border-collapse text-xs sm:text-sm">
                    <thead>
                      <tr className="bg-slate-50 border-b border-slate-200 text-slate-700">
                        <th className="py-3 px-4 text-start font-semibold w-[22%]">Capability</th>
                        <th className="py-3 px-4 text-start font-bold text-navy w-[28%]">OPES CDMS</th>
                        <th className="py-3 px-4 text-start font-semibold w-[26%]">Full EMR / IHIS</th>
                        <th className="py-3 px-4 text-start font-semibold w-[24%]">Generic Form Builders</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-slate-100">
                      {COMPARISON_ROWS.map((row) => (
                        <tr key={row.criterion} className="hover:bg-slate-50/60">
                          <td className="py-3 px-4 font-semibold text-slate-900 align-top">{row.criterion}</td>
                          <td className="py-3 px-4 text-navy font-medium align-top bg-teal-50/25">{row.opes}</td>
                          <td className="py-3 px-4 text-slate-600 align-top">{row.emr}</td>
                          <td className="py-3 px-4 text-slate-500 align-top">{row.generic}</td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              </div>
            </section>

            {/* 07. Clinical Forms API & Medicuria EMR Ecosystem */}
            <section
              id="emr-ecosystem"
              className="scroll-mt-24 bg-white border border-slate-200 rounded-md p-6 sm:p-8 space-y-5"
            >
              <div className="space-y-2">
                <div className="text-xs font-mono tabular-nums text-teal-800 font-semibold">
                  07. OPES Health Network &amp; Embeddable Forms API
                </div>
                <h2 className="font-display text-2xl sm:text-3xl font-bold tracking-tight text-navy">
                  Built to Stand Alone — or Power Medicuria EMR &amp; Any IHIS via API
                </h2>
                <p className="text-sm sm:text-base text-slate-600 leading-relaxed max-w-3xl">
                  OPES CDMS works out of the box as a standalone clinical documentation hub for clinics and hospitals. For full hospital operations—including patient billing, pharmacy stock, laboratory analyzers, inpatient bed management, and enterprise financial reporting—we recommend pairing OPES CDMS with{' '}
                  <strong>Medicuria EMR</strong> (available at{' '}
                  <a
                    href="https://demo.medicuria.com"
                    target="_blank"
                    rel="noopener noreferrer"
                    className="font-semibold text-teal-800 underline hover:text-navy"
                  >
                    demo.medicuria.com
                  </a>
                  ), Africa&apos;s enterprise-grade EMR and flagship partner in the OPES Health Network.
                </p>
              </div>

              <div className="grid grid-cols-1 md:grid-cols-3 gap-4 pt-2">
                <div className="p-4 rounded-md border border-slate-200 bg-slate-50/60 space-y-1.5">
                  <div className="text-xs font-semibold text-navy">1. Blueprint &amp; CSS Import</div>
                  <p className="text-xs text-slate-600 leading-relaxed">
                    Fetch structured sections, fields, LOINC codes, clinical color tokens, JSON Schema, and print-ready CSS directly into your EMR frontend.
                  </p>
                </div>
                <div className="p-4 rounded-md border border-slate-200 bg-slate-50/60 space-y-1.5">
                  <div className="text-xs font-semibold text-navy">2. Zero-Dependency Embed SDK</div>
                  <p className="text-xs text-slate-600 leading-relaxed">
                    Mount any white-labeled OPES clinical form inside your hospital app using a short-lived embed token and secure postMessage events.
                  </p>
                </div>
                <div className="p-4 rounded-md border border-slate-200 bg-slate-50/60 space-y-1.5">
                  <div className="text-xs font-semibold text-navy">3. Verified FHIR R4 Submissions</div>
                  <p className="text-xs text-slate-600 leading-relaxed">
                    Receive SHA-256 verified QR URLs, live CDS allergy/vital alerts, HL7 FHIR R4 Bundles, and signed webhook callbacks on every submission.
                  </p>
                </div>
              </div>

              <div className="flex flex-wrap items-center gap-3 pt-1 no-print">
                <button
                  type="button"
                  onClick={() => onNavigate('/developers')}
                  className="inline-flex items-center gap-2 px-4 py-2 rounded-md bg-navy text-xs font-semibold text-white hover:bg-navy-hover cursor-pointer"
                >
                  <Code2 className="w-3.5 h-3.5" />
                  <span>Open Clinical Forms API &amp; Pricing Calculator</span>
                </button>
                <a
                  href="https://demo.medicuria.com"
                  target="_blank"
                  rel="noopener noreferrer"
                  className="inline-flex items-center gap-2 px-4 py-2 rounded-md border border-slate-300 bg-white text-xs font-semibold text-navy hover:border-navy"
                >
                  <Stethoscope className="w-3.5 h-3.5 text-slate-700" />
                  <span>Visit Medicuria EMR Demo</span>
                </a>
              </div>
            </section>

            {/* 08. Who Uses OPES CDMS */}
            <section id="who-uses-it" className="scroll-mt-24 space-y-5">
              <div className="space-y-2">
                <div className="text-xs font-mono tabular-nums text-teal-800 font-semibold">
                  08. Target Organizations
                </div>
                <h2 className="font-display text-2xl sm:text-3xl font-bold tracking-tight text-navy">
                  Who OPES CDMS Is Built For
                </h2>
              </div>

              <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                {AUDIENCE_TRACKS.map((track) => (
                  <div
                    key={track.role}
                    className="bg-white border border-slate-200 rounded-md p-5 flex flex-col justify-between gap-4"
                  >
                    <div className="space-y-2">
                      <h3 className="font-display text-base font-bold text-navy">{track.role}</h3>
                      <p className="text-xs sm:text-sm text-slate-600 leading-relaxed">{track.outcome}</p>
                    </div>
                    <button
                      type="button"
                      onClick={() => onNavigate(track.actionPath)}
                      className="inline-flex items-center gap-1.5 text-xs font-semibold text-teal-800 hover:text-navy cursor-pointer w-fit"
                    >
                      <span>{track.actionLabel}</span>
                      <ArrowRight className={`w-3.5 h-3.5 ${isRtl ? 'rotate-180' : ''}`} />
                    </button>
                  </div>
                ))}
              </div>
            </section>

            {/* 09. Transparent Pricing — 2x Cheaper Than Legacy Healthcare Vendors */}
            <section id="pricing-advantage" className="scroll-mt-24 space-y-5">
              <div className="space-y-2">
                <div className="text-xs font-mono tabular-nums text-teal-800 font-semibold">
                  09. Transparent Hospital &amp; API Pricing
                </div>
                <h2 className="font-display text-2xl sm:text-3xl font-bold tracking-tight text-navy">
                  Structured Like Enterprise Healthcare Platforms — at 2× Lower Cost
                </h2>
                <p className="text-sm sm:text-base text-slate-600 max-w-3xl leading-relaxed">
                  Legacy hospital document management suites, HIPAA eForms vendors, and enterprise FHIR/Form API platforms routinely charge $300–$3,800 per month plus per-seat and setup fees. OPES CDMS uses the same clear tier structure at half the market price (50%+ savings) in both USD and Central/West African XAF, with zero per-clinician seat tax.
                </p>
              </div>

              <div className="bg-white border border-slate-200 rounded-md overflow-hidden">
                <div className="overflow-x-auto">
                  <table className="w-full text-start border-collapse text-xs sm:text-sm">
                    <thead>
                      <tr className="bg-slate-50 border-b border-slate-200 text-slate-700">
                        <th className="py-3 px-4 text-start font-semibold">Plan &amp; Use Case</th>
                        <th className="py-3 px-4 text-start font-bold text-navy bg-teal-50/35">OPES CDMS (USD / XAF)</th>
                        <th className="py-3 px-4 text-start font-semibold text-slate-500">Typical Legacy Vendor</th>
                        <th className="py-3 px-4 text-start font-semibold text-emerald-800">Price Advantage</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-slate-100">
                      {PRICING_BENCHMARK_ROWS.map((row) => (
                        <tr key={row.tier} className="hover:bg-slate-50/60">
                          <td className="py-3 px-4 align-top">
                            <div className="font-semibold text-navy">{row.tier}</div>
                            <div className="text-[11px] text-slate-500">{row.segment}</div>
                          </td>
                          <td className="py-3 px-4 align-top bg-teal-50/20">
                            <div className="font-mono tabular-nums font-bold text-navy">{row.opesUsd}</div>
                            <div className="font-mono tabular-nums text-[11px] text-slate-500">{row.opesXaf}</div>
                          </td>
                          <td className="py-3 px-4 align-top font-mono tabular-nums text-slate-500 line-through">
                            {row.competitorUsd}
                          </td>
                          <td className="py-3 px-4 align-top font-semibold text-emerald-800">
                            {row.advantage}
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              </div>

              <div className="flex flex-wrap items-center gap-3 no-print">
                <button
                  type="button"
                  onClick={() => onNavigate('/pricing')}
                  className="inline-flex items-center gap-2 px-4 py-2 rounded-md bg-navy text-xs font-semibold text-white hover:bg-navy-hover cursor-pointer"
                >
                  <CreditCard className="w-3.5 h-3.5" />
                  <span>View Hospital Pricing &amp; Savings Calculator</span>
                </button>
                <button
                  type="button"
                  onClick={() => onNavigate('/developers')}
                  className="inline-flex items-center gap-2 px-4 py-2 rounded-md border border-slate-300 bg-white text-xs font-semibold text-navy hover:border-navy cursor-pointer"
                >
                  <Code2 className="w-3.5 h-3.5 text-slate-700" />
                  <span>View EMR / IHIS API Plans</span>
                </button>
              </div>
            </section>

            {/* 10. Security, Compliance & Interoperability */}
            <section
              id="security-standards"
              className="scroll-mt-24 bg-white border border-slate-200 rounded-md p-6 sm:p-8 space-y-5"
            >
              <div className="space-y-2">
                <div className="text-xs font-mono tabular-nums text-teal-800 font-semibold">
                  10. Governance &amp; Technical Standards
                </div>
                <h2 className="font-display text-2xl sm:text-3xl font-bold tracking-tight text-navy">
                  Security, Legal Defensibility &amp; Open Standards
                </h2>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4 text-xs sm:text-sm">
                {[
                  {
                    icon: ShieldCheck,
                    title: 'Cryptographic Integrity',
                    desc: 'SHA-256 document digests, append-only audit hash chains, and tamper-evident QR verification.',
                  },
                  {
                    icon: Lock,
                    title: 'RBAC & Privacy Controls',
                    desc: 'Role-scoped access, MFA/SSO support, legal-hold locks, and HIPAA/GDPR-aligned retention schedules.',
                  },
                  {
                    icon: FileCheck2,
                    title: 'Clinical Interoperability',
                    desc: 'HL7 FHIR R4 Bundles, LOINC & ICD-10/11 terminology bindings, and DHIS2 IDSR outbreak payloads.',
                  },
                  {
                    icon: WifiOff,
                    title: 'Offline & Print Standards',
                    desc: 'IndexedDB offline sync, ISO 216 (A4/A5) print layout fidelity, and ISO 15489 records governance.',
                  },
                ].map((card) => {
                  const Icon = card.icon;
                  return (
                    <div key={card.title} className="p-4 rounded-md border border-slate-200 space-y-2">
                      <Icon className="w-4 h-4 text-slate-700" />
                      <div className="font-semibold text-navy">{card.title}</div>
                      <p className="text-xs text-slate-600 leading-relaxed">{card.desc}</p>
                    </div>
                  );
                })}
              </div>
            </section>

            {/* 11. Quick FAQ */}
            <section id="quick-faq" className="scroll-mt-24 space-y-4">
              <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-3">
                <div className="space-y-1">
                  <div className="text-xs font-mono tabular-nums text-teal-800 font-semibold">
                    11. Common Questions
                  </div>
                  <h2 className="font-display text-2xl sm:text-3xl font-bold tracking-tight text-navy">
                    Quick Answers About OPES CDMS
                  </h2>
                </div>
                <button
                  type="button"
                  onClick={() => onNavigate('/faq')}
                  className="text-xs font-semibold text-teal-800 hover:text-navy inline-flex items-center gap-1 cursor-pointer"
                >
                  <span>View all 56 FAQs</span>
                  <ArrowRight className={`w-3.5 h-3.5 ${isRtl ? 'rotate-180' : ''}`} />
                </button>
              </div>

              <div className="space-y-3">
                {QUICK_FAQS.map((item) => (
                  <div key={item.q} className="bg-white border border-slate-200 rounded-md p-5 space-y-2">
                    <h3 className="text-sm sm:text-base font-bold text-navy">{item.q}</h3>
                    <p className="text-xs sm:text-sm text-slate-600 leading-relaxed">{item.a}</p>
                  </div>
                ))}
              </div>
            </section>
          </main>
        </div>
      </div>
    </PublicChrome>
  );
}
