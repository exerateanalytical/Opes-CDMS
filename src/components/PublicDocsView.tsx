import {useEffect, useMemo, useState} from 'react';
import {
  ArrowLeft,
  ArrowRight,
  BookOpen,
  Check,
  Code2,
  Compass,
  Copy,
  Eye,
  FileCheck2,
  FileCode2,
  FlaskConical,
  Globe,
  HardDriveDownload,
  HelpCircle,
  Lock,
  Printer,
  QrCode,
  Ruler,
  Search,
  ServerCog,
  ShieldCheck,
  Webhook,
  X,
  ZoomIn,
} from 'lucide-react';
import {
  HOSPITAL_SEAL_PRESETS,
  SEAL_INK_PALETTES,
  createDefaultSealConfig,
  renderHospitalSealSvgMarkup,
  type HospitalSealPresetId,
} from '../shared/hospital-seals.ts';
import type {HospitalBranding} from '../shared/types.ts';
import {PublicChrome} from './PublicChrome.tsx';

export interface PublicDocsViewProps {
  section?: string | null;
  branding: HospitalBranding;
  isSignedIn?: boolean;
  onNavigate: (path: string) => void;
  onOpenLogin: () => void;
  onOpenVerify: () => void;
  onOpenHospitalBook: () => void;
  onOpenRoiPortal: () => void;
  onReturnToWorkspace?: () => void;
}

interface DocCodeBlock {
  label: string;
  code: string;
}

interface DocTable {
  headers: string[];
  rows: string[][];
}

interface DocSubSection {
  id: string;
  heading: string;
  paragraphs: string[];
  bullets?: string[];
  table?: DocTable;
  codeBlock?: DocCodeBlock;
}

interface DocChapter {
  slug: string;
  title: string;
  shortTitle: string;
  category: string;
  summary: string;
  icon: typeof BookOpen;
  relatedHowTo?: {path: string; label: string};
  sections: DocSubSection[];
}

export const DOCS_CHAPTERS: readonly DocChapter[] = [
  {
    slug: 'getting-started',
    title: 'Getting Started & Multi-Campus Setup',
    shortTitle: 'Getting Started',
    category: 'Platform Onboarding',
    summary:
      'Launch a governed hospital CDMS workspace in under 15 minutes with institutional branding, staff RBAC roles, Ward PINs, and 1,560 ready-to-use hospital & clinical research templates.',
    icon: BookOpen,
    relatedHowTo: {
      path: '/how-to/onboard-multi-tenant-hospital-campus',
      label: 'Step-by-Step: Onboard a Multi-Campus Hospital',
    },
    sections: [
      {
        id: 'architecture-overview',
        heading: 'Platform Architecture & Core Workflow',
        paragraphs: [
          'OPES CDMS unifies clinical form filling, anti-counterfeit hospital certificates, Master Patient Index (MPI) demographics, archival DMS vaulting, and HL7/FHIR interoperability inside a single responsive workspace.',
          'Every hospital campus operates inside a strictly isolated multi-tenant boundary derived from authenticated server sessions. Templates are schema-driven JSON definitions rendered identically across smartphones, ward tablets, desktop browsers, and ISO 216 vector PDF printouts.',
        ],
        bullets: [
          'Centralized Hospital Branding automatically applies logos, watermarks, stamps, and colors to every form and certificate.',
          'All workspace views auto-fit cleanly from 375 px mobile devices up to widescreen clinical workstations with zero horizontal cramping.',
          'Departments and Document Types open smoothly inside the collapsible left sidebar drawer to keep the clinical workspace unobstructed.',
        ],
      },
      {
        id: 'first-day-checklist',
        heading: 'Day-One Hospital Rollout Checklist',
        paragraphs: [
          'Hospital Administrators can take a facility live in four structured steps without requiring custom engineering or downtime:',
        ],
        bullets: [
          '1. Configure Hospital Branding (Name, Logo, Primary/Accent Colors, Official Stamp, Watermark Opacity, Default Paper Size).',
          '2. Provision Staff Accounts & Ward PINs with least-privilege RBAC roles (Admin, Attending Physician, Clinician/Nurse, Records Officer, Auditor).',
          '3. Import or register initial patients into the Master Patient Index (MPI) to unlock 1-click demographic auto-fill.',
          '4. Activate your highest-volume templates (OPD Consultation, Admission Sheet, Prescriptions, Certificates) and share Pre-Visit QR Intake links.',
        ],
      },
    ],
  },
  {
    slug: 'clinical-forms',
    title: 'Clinical Form Filling, Cloning, Drafts & Suggestions',
    shortTitle: 'Clinical Forms & Filling',
    category: 'Bedside Operations',
    summary:
      'Complete end-to-end guide to gap-free form filling, MPI auto-fill, half-left draft recovery, 1-click cloning, signing, document lifecycle states, and duplicate-free form suggestions.',
    icon: FileCheck2,
    relatedHowTo: {
      path: '/how-to/fill-sign-lock-download-clinical-form',
      label: 'Step-by-Step: Fill, Sign & Download a Clinical Form',
    },
    sections: [
      {
        id: 'filling-and-autofill',
        heading: 'Interactive Fill Mode, Blank Print & Patient Auto-Fill',
        paragraphs: [
          'Every master template supports two synchronized modes from one schema: Interactive Fill (for bedside digital documentation) and Blank Print Copy (generating crisp ruled downtime sheets).',
          'Selecting a patient from the top MPI bar automatically populates full name, MRN, date of birth, sex, phone, allergies, and blood group without overwriting clinician-edited text.',
        ],
        bullets: [
          'Live Completeness Bar tracks required fields and signature pads in real time.',
          'Clean Preview Mode hides input chrome so patients can review surgical consents or discharge plans comfortably before signing.',
          'Pre-Finalization Validation gently flags missing required fields or unsigned signature pads before permanently locking the document.',
        ],
      },
      {
        id: 'document-lifecycle-states',
        heading: 'Document Lifecycle & Medico-Legal State Machine',
        paragraphs: [
          'Every clinical record transitions through deterministic, audit-logged states so draft convenience never compromises signed medical-record integrity.',
        ],
        table: {
          headers: ['Status', 'Editable?', 'QR Public Verify', 'Permitted Next Actions'],
          rows: [
            ['DRAFT', 'Yes (Auto-saved)', 'Not yet verifiable', 'Continue editing, Clone, Delete draft, Finalize & Lock'],
            ['PENDING_COSIGN', 'Locked for edits', 'Provisional / Awaiting Co-Sign', 'Attending Physician Co-Sign, Void with reason'],
            ['FINALIZED', 'Immutable (Locked)', 'VALID & FINALIZED + SHA-256', 'Download Vector PDF, Clone to new draft, Issue Addendum, Void'],
            ['ADDENDUM_LINKED', 'Immutable (Parent + Child)', 'VALID + Addendum linked', 'Download full lineage bundle, Print'],
            ['VOIDED', 'Immutable (Watermark VOID)', 'VOIDED + revocation time', 'Audit review only; re-create cleanly via Clone if needed'],
          ],
        },
      },
      {
        id: 'drafts-and-cloning',
        heading: 'Resume Half-Left Work & 1-Click Document Cloning',
        paragraphs: [
          'Every keystroke inside the editor auto-saves locally to IndexedDB and synchronizes cleanly to PostgreSQL drafts. If a clinician is called away mid-round, the Resume Half-Left Work strip on the dashboard restores exact unfinished drafts in one click.',
          'For recurring visits or multi-day inpatient progress notes, clicking Clone copies patient context and baseline entries into a fresh draft while automatically stripping previous signatures, locks, and verification codes.',
        ],
      },
      {
        id: 'form-suggestions',
        heading: 'Duplicate-Protected Clinician Form & Field Suggestions',
        paragraphs: [
          'Doctors and nurses can request new clinical forms or propose field additions to existing templates directly from the workspace or editor toolbar.',
          'Before accepting a New Form proposal, the engine performs real-time similarity matching across all active templates—blocking duplicate new forms while guiding clinicians straight to Open Existing Form or Suggest Field Improvement.',
        ],
      },
    ],
  },
  {
    slug: 'certificate-security',
    title: 'Hospital Seal Studio, Certificate Crests & Clean Print Layouts',
    shortTitle: 'Hospital Seal Studio',
    category: 'Security Stationery',
    summary:
      '10 customizable vector hospital official seals, dedicated certificate crests, per-campus branding inks, and spotless responsive certificate layouts with QR authenticity verification.',
    icon: ShieldCheck,
    relatedHowTo: {
      path: '/how-to/configure-hospital-branding-watermark-stamp',
      label: 'Step-by-Step: Configure Branding & Hospital Seal Studio',
    },
    sections: [
      {
        id: 'seal-studio-architecture',
        heading: 'Clean Responsive Certificates + Customizable Official Seals',
        paragraphs: [
          'Every OPES CDMS certificate renders on a spotless, responsive white sheet calibrated for crisp readability across phones, tablets, desktops, and ISO A4/A5/Letter laser printers—with zero cramped decorative boxes crowding patient or signatory fields.',
          'Authenticity is anchored by your dedicated Certificate Logo, one of 10 customizable Official Hospital Seals from the Seal Studio, authorized clinician signatures, configurable watermark opacity (4%–12%), SHA-256 content sealing, and a live scannable QR verification code.',
        ],
        bullets: [
          'Per-Campus Brand Identity: Each hospital branch maintains its own letterhead name, accreditation ID, crest logo, ink palette, and custom circular/oval/starburst official seal.',
          'Direct Certificate Directory: Browse and print Medical Fitness, Sick Leave, Birth, Cause of Death, Immunization, and Clearance certificates directly from the /certificates directory.',
        ],
      },
      {
        id: 'hospital-seal-studio-gallery',
        heading: 'Interactive Hospital Seal Studio Showcase (10 Customizable Seals)',
        paragraphs: [
          'Preview all 10 vector seal presets live below. Customize the hospital title, ink palette, or click any seal to inspect it at full resolution.',
        ],
      },
    ],
  },
  {
    slug: 'qr-verification',
    title: 'QR Authenticity Verification, SHA-256 Sealing & Signatures',
    shortTitle: 'QR Verification & Signing',
    category: 'Cryptographic Trust',
    summary:
      'How finalized clinical records and certificates are sealed with SHA-256 fingerprints, high-DPI signatures, and zero-login public QR authenticity verification.',
    icon: QrCode,
    relatedHowTo: {
      path: '/how-to/verify-printed-document-qr-code',
      label: 'Step-by-Step: Verify Any Printed Document QR Code',
    },
    sections: [
      {
        id: 'cryptographic-sealing',
        heading: 'SHA-256 Content Sealing & Tamper Detection',
        paragraphs: [
          'When a clinician finalizes and locks a record, the server canonicalizes the complete form payload, template code, version, and signatory metadata, computing a deterministic SHA-256 content hash stored permanently in Cloud SQL.',
          'Once locked, edits are disabled. Corrections must be issued as linked Addenda (preserving full parent-child lineage) or formally Voided with a mandatory reason and diagonal VOID watermark.',
        ],
      },
      {
        id: 'public-qr-verification',
        heading: 'Privacy-Minimized Public QR Verification',
        paragraphs: [
          'Scanning the embedded QR code on any printed PDF or certificate opens the public `/verify` portal with the exact verification code pre-filled.',
          'To protect patient confidentiality under HIPAA/GDPR, the public verification readout confirms authenticity, issuing hospital, document type, status (VALID / VOIDED), signatory name, issue timestamp, and SHA-256 fingerprint—without disclosing sensitive clinical notes.',
        ],
        codeBlock: {
          label: 'GET /api/v1/public/verify/:verificationCode',
          code: `{
  "valid": true,
  "status": "FINALIZED",
  "verificationCode": "OPES-CERT-9F42A8",
  "hospitalName": "Opes General Hospital — Main Campus",
  "documentTitle": "Medical Fitness Certificate",
  "issuedAt": "2026-12-26T09:15:00.000Z",
  "signedBy": "Dr. Amina Mensah, MD",
  "contentHash": "8a4c9f10b7e2...d391e4f0"
}`,
        },
      },
    ],
  },
  {
    slug: 'interoperability',
    title: 'HL7 FHIR R4, HL7 v2.5.1, ERP CSV & Clinical Standards',
    shortTitle: 'HL7, FHIR & Interop',
    category: 'Interoperability',
    summary:
      'Standards-based clinical and financial exchange formats connecting OPES CDMS to existing hospital EHR, LIS, RIS, DHIS2, and ERP accounting platforms.',
    icon: Webhook,
    relatedHowTo: {
      path: '/how-to/export-hl7-fhir-erp-accounting',
      label: 'Step-by-Step: Export HL7, FHIR R4 & ERP CSV',
    },
    sections: [
      {
        id: 'fhir-r4-export',
        heading: 'HL7 FHIR R4 DocumentReference & Bundle Export',
        paragraphs: [
          'Every finalized clinical document exports cleanly as a standards-aligned FHIR R4 Bundle combining Patient, Encounter, Composition, and DocumentReference resources with SHA-256 integrity metadata.',
        ],
        codeBlock: {
          label: 'Sample FHIR R4 DocumentReference Payload',
          code: `{
  "resourceType": "DocumentReference",
  "status": "current",
  "type": {
    "coding": [{
      "system": "http://loinc.org",
      "code": "18842-5",
      "display": "Discharge summary"
    }]
  },
  "subject": { "reference": "Patient/MRN-2026-00412" },
  "date": "2026-12-26T10:30:00Z",
  "content": [{
    "attachment": {
      "contentType": "application/pdf",
      "title": "DIS-001 Discharge Summary",
      "hash": "sha256:8a4c9f10b7e2..."
    }
  }]
}`,
        },
      },
      {
        id: 'hl7-v2-and-erp',
        heading: 'HL7 v2.5.1 Messaging & ERP Financial Exports',
        paragraphs: [
          'Legacy hospital lab and admission interfaces can consume pipe-delimited HL7 v2.5.1 (`ADT^A01`, `ORU^R01`, `MDM^T02`) messages directly, while Procurement and Billing forms export RFC 4180 CSV and normalized JSON ready for SAP, Odoo, and QuickBooks.',
        ],
        codeBlock: {
          label: 'Sample HL7 v2.5.1 MDM^T02 Document Notification',
          code: `MSH|^~\\&|OPES_CDMS|MAIN_CAMPUS|HOSP_EHR|CENTRAL|20261226103000||MDM^T02|MSG90421|P|2.5.1
PID|1||MRN-2026-00412^^^OPES||MENSAH^KWAME||19840512|M
TXA|1|DS|AP|20261226102800||20261226103000||||||DOC-DIS-00984|||||AU`,
        },
      },
    ],
  },
  {
    slug: 'enterprise-dms',
    title: 'Enterprise DMS Vault, Zonal OCR, Legal Holds & 4-Eyes Disposal',
    shortTitle: 'Enterprise DMS & Vault',
    category: 'Records Archival',
    summary:
      'Manage hybrid physical chart rooms and searchable digital vaults under ISO 15489 retention schedules, litigation legal holds, and dual-approval destruction.',
    icon: HardDriveDownload,
    relatedHowTo: {
      path: '/how-to/legal-holds-and-four-eyes-destruction',
      label: 'Step-by-Step: Legal Holds & 4-Eyes Disposal',
    },
    sections: [
      {
        id: 'hybrid-vault-and-ocr',
        heading: 'Physical Barcode Custody & Zonal OCR Capture',
        paragraphs: [
          'The Enterprise DMS bridges legacy paper chart rooms and digital records seamlessly. Track physical shelves, archival boxes, and folders via barcode custody scans while indexing scanned external referrals and lab PDFs through automated Zonal OCR.',
        ],
        bullets: [
          'Full-text search spans structured digital forms, attachments, and OCR-extracted PDF text simultaneously.',
          'Every vault file carries SHA-256 checksums, department tags, patient MRN links, and template retention rules.',
        ],
      },
      {
        id: 'retention-and-legal-holds',
        heading: 'Retention Schedules, Legal Holds & 4-Eyes Destruction',
        paragraphs: [
          'Templates automatically assign statutory retention durations (7–10 years adult, 21+ years pediatric/maternity, permanent vital records). Risk managers can freeze any patient dossier with an instant Legal Hold.',
          'Expired records ineligible for hold require two distinct authorized officers (Initiator + Independent Approver — 4-Eyes control) before destruction executes, leaving a permanent non-PHI Certificate of Destruction.',
        ],
      },
    ],
  },
  {
    slug: 'governance-security',
    title: 'Multi-Tenant Security, RBAC Matrix, Break-the-Glass & Audit Trails',
    shortTitle: 'Security & RBAC',
    category: 'Compliance',
    summary:
      'Defense-in-depth hospital security architecture covering authentication, least-privilege RBAC role permissions, emergency Break-the-Glass auditing, and hash-chained tamper logs.',
    icon: Lock,
    relatedHowTo: {
      path: '/how-to/issue-addendum-or-void-signed-record',
      label: 'Step-by-Step: Issue Legal Addendum or Void Record',
    },
    sections: [
      {
        id: 'rbac-and-mfa',
        heading: 'Authentication, TOTP MFA & Least-Privilege RBAC Matrix',
        paragraphs: [
          'OPES CDMS supports dual verified authentication: HMAC-signed hospital staff sessions (with password, TOTP MFA, and rapid Ward PIN switching) alongside Firebase ID tokens.',
          'Every backend endpoint enforces server-side RBAC checks and strict tenant scoping so non-admin roles can never alter hospital branding, billing rules, or locked documents.',
        ],
        table: {
          headers: ['Role', 'Fill & Sign', 'Co-Sign / Void', 'Branding & Staff', '4-Eyes Disposal', 'Audit Verify'],
          rows: [
            ['Super Admin', 'All Tenants', 'Yes', 'Platform & Tenants', 'Yes', 'Full Ledger'],
            ['Hospital Admin', 'Tenant Campus', 'Yes', 'Full Campus Control', 'Approver / Initiator', 'Campus Ledger'],
            ['Attending Physician', 'Yes', 'Yes (Co-Sign & Void)', 'Read-Only', 'No', 'Own & Ward'],
            ['Clinician / Nurse', 'Yes', 'Addendum Only', 'Read-Only', 'No', 'Own Records'],
            ['Records Officer (HIM)', 'Intake & Vault', 'ROI & Legal Hold', 'No', 'Initiator / Approver', 'HIM & ROI'],
            ['Compliance Auditor', 'Read-Only', 'No', 'No', 'Review Only', 'Full Read-Only'],
          ],
        },
      },
      {
        id: 'hash-chained-audit',
        heading: 'Cryptographic Hash-Chained Audit Ledger & Break-the-Glass',
        paragraphs: [
          'Every sensitive action—document creation, view, print, download, finalize, co-sign, void, addendum, comment moderation, and Break-the-Glass emergency override—writes to an append-only SHA-256 hash-chained ledger.',
          'Compliance auditors can run 1-click cryptographic chain verification anytime to prove zero retroactive log tampering.',
        ],
      },
    ],
  },
  {
    slug: 'offline-bedside',
    title: 'Offline-First Bedside Resilience, Voice Dictation & 20 Languages',
    shortTitle: 'Offline & 20 Languages',
    category: 'Global Clinical UX',
    summary:
      'Keep rounds moving through hospital Wi-Fi dead zones and rural networks with IndexedDB caching, conflict sync, voice dictation, and full 20-language RTL support.',
    icon: Globe,
    relatedHowTo: {
      path: '/how-to/chart-offline-and-sync-safely',
      label: 'Step-by-Step: Chart Offline & Sync Safely',
    },
    sections: [
      {
        id: 'offline-indexeddb-queue',
        heading: 'IndexedDB Local Caching & Automatic Reconnect Sync',
        paragraphs: [
          'Upon login, OPES CDMS hydrates master templates, departments, branding, and recent patient records into browser-local IndexedDB. Clinicians continue opening, filling, saving drafts, and generating vector PDFs even when internet connectivity drops completely.',
          'Queued saves and finalizations flush automatically upon reconnect, surfacing a clean side-by-side resolution prompt if another clinician updated the same server record while offline.',
        ],
        table: {
          headers: ['Clinical Operation', 'Offline Behavior', 'On Network Reconnect'],
          rows: [
            ['Open & Fill Any Template', 'Served instantaneously from IndexedDB', 'Template schema version checked silently'],
            ['Keystroke Draft Auto-Save', 'Persisted locally with UTC timestamp', 'Flushed in FIFO order to PostgreSQL'],
            ['Vector PDF & Hospital Seals', 'Generated 100% locally via jsPDF', 'Identical output online or offline'],
            ['Finalize & QR Seal', 'Queued with local preview fingerprint', 'Server assigns canonical SHA-256 & QR code'],
            ['Concurrent Edit Conflict', 'Preserved locally without overwrite', 'Side-by-side diff prompt for clinician review'],
          ],
        },
      },
      {
        id: 'multilingual-rtl-and-voice',
        heading: '20 Global Languages, Bilingual Dual-Pane & Voice Dictation',
        paragraphs: [
          'Switch both workspace chrome and clinical forms instantly across 20 languages—including native Right-to-Left (RTL) layout mirroring for Arabic, Hebrew, and Urdu while keeping MRNs, dosages, and hashes crisp LTR.',
          'Enable optional Secondary Language overlay to print bilingual surgical consents and patient discharge sheets from a single master form, and use browser-native voice dictation for hands-free bedside charting.',
        ],
      },
    ],
  },
  {
    slug: 'api-webhooks',
    title: 'REST API Endpoints & HMAC Webhook Reference',
    shortTitle: 'REST API & Webhooks',
    category: 'Developer Reference',
    summary:
      'Complete HTTP API endpoint inventory for public catalog search, QR verification, clinical document operations, blog engagement, and HMAC-SHA256 webhook verification.',
    icon: Code2,
    relatedHowTo: {
      path: '/how-to/export-hl7-fhir-erp-accounting',
      label: 'Step-by-Step: Connect EHR & ERP Systems',
    },
    sections: [
      {
        id: 'rest-endpoints-table',
        heading: 'Core HTTP REST Endpoints',
        paragraphs: [
          'All authenticated endpoints require a verified staff session cookie or Bearer token and enforce strict server-side multi-tenant scoping. Public read endpoints are rate-limited and return privacy-minimized payloads.',
        ],
        table: {
          headers: ['Method & Path', 'Auth', 'Purpose'],
          rows: [
            ['GET /api/v1/public/catalog', 'Public', 'Paginated clinical forms catalog with dept, type & search filters'],
            ['GET /api/v1/public/verify/:code', 'Public', 'Zero-login cryptographic QR authenticity & status check'],
            ['GET /api/v1/public/blog', 'Public', 'Published Knowledge Hub SEO articles with category & tag filters'],
            ['POST /api/v1/public/blog/:slug/rate', 'Public (Rate-Limited)', 'Submit or update 1–5 star reader article rating'],
            ['POST /api/v1/public/blog/:slug/comments', 'Public (Rate-Limited)', 'Publish verified reader comment with instant moderation controls'],
            ['GET /api/v1/documents', 'Staff Session', 'List tenant clinical drafts, finalized records & addenda'],
            ['POST /api/v1/documents/:id/finalize', 'Staff Session', 'Lock record, compute SHA-256 seal & assign verification code'],
            ['POST /api/v1/documents/:id/clone', 'Staff Session', 'Clone prior visit into clean unsigned draft'],
            ['GET /api/v1/documents/:id/fhir', 'Staff Session', 'Export HL7 FHIR R4 Bundle with DocumentReference'],
            ['GET /readyz', 'Internal / LB', 'Cloud SQL PostgreSQL connectivity & pool readiness probe'],
          ],
        },
      },
      {
        id: 'webhook-hmac-verification',
        heading: 'Verifying Outbound HMAC-SHA256 Webhooks',
        paragraphs: [
          'Outbound webhook events (`document.finalized`, `document.voided`, `roi.requested`, `intake.submitted`) include an `X-OPES-Signature` header computed with HMAC-SHA256 using your campus webhook secret. Always verify using constant-time comparison.',
        ],
        codeBlock: {
          label: 'Node.js / TypeScript Webhook Signature Verification',
          code: `import crypto from 'node:crypto';

export function verifyOpesWebhook(rawBody: string, signatureHeader: string, secret: string): boolean {
  const expected = 'sha256=' + crypto.createHmac('sha256', secret).update(rawBody).digest('hex');
  const a = Buffer.from(expected, 'utf8');
  const b = Buffer.from(signatureHeader || '', 'utf8');
  return a.length === b.length && crypto.timingSafeEqual(a, b);
}`,
        },
      },
    ],
  },
  {
    slug: 'form-studio-schema',
    title: 'Form Studio & JSON Schema Authoring Specification',
    shortTitle: 'Form Studio & Schema',
    category: 'Template Engineering',
    summary:
      'Author custom hospital forms, clinical tables, body diagrams, and signature blocks using the OPES declarative JSON schema engine.',
    icon: FileCode2,
    relatedHowTo: {
      path: '/how-to/suggest-new-forms-or-fields-without-duplicates',
      label: 'Step-by-Step: Propose New Forms or Fields',
    },
    sections: [
      {
        id: 'field-type-catalog',
        heading: 'Supported Clinical Field Types',
        paragraphs: [
          'Every form rendered in the browser, offline tablet, Blank Print view, and vector jsPDF generator reads from one unified `TemplateSchema` JSON specification.',
        ],
        table: {
          headers: ['Field Type', 'Interactive UI', 'Blank / Finalized PDF Rendering'],
          rows: [
            ['text / number / date', 'Validated single-line input + MPI auto-fill', 'Baseline-ruled printed entry with clean typography'],
            ['textarea', 'Auto-expanding multi-line clinical prose', 'Ruled writing lines (blank) or flowing paragraphs (filled)'],
            ['select / radio / checkbox', 'Accessible clinical selectors', 'Crisp vector checkboxes (✓ / □) across multi-column rows'],
            ['vitals', 'Structured BP, HR, RR, Temp, SpO₂, Weight grid', 'Tabular vital-sign strip with units and normal flags'],
            ['medication_table', 'Drug, dose, route, frequency, duration rows', 'Hospital Rx prescription grid with prescriber row'],
            ['lab_results', 'Test, value, unit, reference range, abnormal flag', 'Structured laboratory report table'],
            ['body_diagram', 'Interactive anatomical annotation canvas', 'High-DPI vector outline with clinician markers'],
            ['signature', 'High-DPI touch/stylus/mouse ink pad', 'Crisp vector-embedded signature + signatory metadata'],
            ['admission_register_table', 'Multi-row ward ledger with sticky headers', '3×A4 / 4×A4 wide-format HMIS register table'],
          ],
        },
      },
      {
        id: 'sample-template-schema',
        heading: 'Minimal Valid Template Schema Example',
        paragraphs: [
          'Form Stewards can import, version, and preview schemas in Form Studio before publishing campus-wide with automatic semantic version increments (`v1.0` → `v1.1`).',
        ],
        codeBlock: {
          label: 'TemplateSchema JSON Structure',
          code: `{
  "sections": [
    {
      "id": "clinical_assessment",
      "title": "Clinical Assessment & Fitness Determination",
      "fields": [
        { "id": "blood_pressure", "label": "Blood Pressure (mmHg)", "type": "text", "required": true, "colSpan": 1 },
        { "id": "fitness_status", "label": "Fitness Status", "type": "radio", "required": true, "options": ["Fit for Duty", "Fit with Restrictions", "Temporarily Unfit"] },
        { "id": "clinician_notes", "label": "Examining Physician Remarks", "type": "textarea", "rows": 4 },
        { "id": "physician_sig", "label": "Examining Physician Signature", "type": "signature", "required": true }
      ]
    }
  ]
}`,
        },
      },
    ],
  },
  {
    slug: 'print-paper-registers',
    title: 'ISO 216 Paper Sizes, Vector PDF Engine & Wide-Format Registers',
    shortTitle: 'Print & ISO Paper Sizes',
    category: 'Print Engineering',
    summary:
      'Exact millimeter specifications for A4 clinical charts, A5 prescription pads, spotless responsive certificates with Hospital Seal Studio stamps, and 3×A4 / 4×A4 HMIS hospital registers.',
    icon: Ruler,
    relatedHowTo: {
      path: '/how-to/print-blank-downtime-hospital-forms',
      label: 'Step-by-Step: Print Crisp Blank Downtime Forms',
    },
    sections: [
      {
        id: 'iso-paper-dimensions',
        heading: 'Supported ISO 216 & Wide-Format Register Dimensions',
        paragraphs: [
          'All PDFs are compiled natively as pure vector geometry in jsPDF—meaning lines, borders, microprint, checkboxes, and typography print razor-sharp at 600–1200 DPI without bitmap blur.',
        ],
        table: {
          headers: ['Paper Format', 'Exact Dimensions (mm)', 'Primary Clinical Use Cases'],
          rows: [
            ['A4 Portrait', '210 × 297 mm', 'Consultation notes, discharge summaries, surgical consents, lab reports, formal certificates'],
            ['A4 Landscape', '297 × 210 mm', 'Partographs, ICU observation flowsheets, multi-column nursing MAR sheets, diplomas'],
            ['A5 Portrait', '148 × 210 mm', 'Outpatient prescriptions, lab/radiology request slips, sick-leave notes, clinic receipts'],
            ['A5 Landscape', '210 × 148 mm', 'Compact medical fitness cards, immunization certificates, bedside ID tags'],
            ['3×A4 Long Book', '630 × 297 mm (tiled/wide)', 'OPD daily attendance registers, antenatal clinic ledgers, immunization tallies'],
            ['4×A4 Long Book', '840 × 297 mm (tiled/wide)', 'Inpatient admission & discharge HMIS registers, maternity delivery books, theater logs'],
          ],
        },
      },
      {
        id: 'printer-calibration-checklist',
        heading: 'Hospital Print-Station Calibration Checklist',
        paragraphs: [
          'For millimeter-accurate security certificate borders and baseline-aligned downtime pads, configure ward printer presets once:',
        ],
        bullets: [
          'Set Scale to 100% (Actual Size) — never "Fit to Printable Area" which shrinks ISO 216 borders by 3–5%.',
          'Disable Browser Headers & Footers in the OS print dialog so page URLs never overlap certificate microprint rails.',
          'Enable Background Graphics when printing directly from browser preview so watermarks and light table fills render cleanly.',
          'Use Download Vector PDF for archival certificates and formal diplomas to bypass browser print-driver quirks completely.',
        ],
      },
    ],
  },
  {
    slug: 'deployment-troubleshooting',
    title: 'Deployment, Health Probes (/readyz) & Troubleshooting Matrix',
    shortTitle: 'Deployment & Support',
    category: 'Operations & SRE',
    summary:
      'Production deployment guidance, Cloud SQL PostgreSQL connection resilience, readiness checks, and a fast Symptom → Cause → Resolution matrix for hospital IT teams.',
    icon: ServerCog,
    relatedHowTo: {
      path: '/how-to/onboard-multi-tenant-hospital-campus',
      label: 'Step-by-Step: Hospital Rollout Guide',
    },
    sections: [
      {
        id: 'runtime-health-probes',
        heading: 'Production Health & Cloud SQL Pool Resilience',
        paragraphs: [
          'OPES CDMS runs an Express + React + Cloud SQL PostgreSQL stack with automatic idle-connection recovery (`pool.on("error")` handling, TCP keep-alives, and retry-on-transient-reset) so scale-to-zero or transient cloud database restarts recover gracefully without dropping clinical sessions.',
          'Point your load balancer or uptime monitor to `GET /readyz` to verify active PostgreSQL query execution and application readiness.',
        ],
        codeBlock: {
          label: 'Verify Live Readiness & Sitemap Endpoints',
          code: `curl -fsS https://your-hospital-domain/readyz
curl -fsS https://your-hospital-domain/sitemap.xml | head -n 20
curl -fsS https://your-hospital-domain/llms.txt | head -n 20`,
        },
      },
      {
        id: 'troubleshooting-matrix',
        heading: 'Hospital IT Troubleshooting Matrix',
        paragraphs: [
          'Use this quick reference to diagnose and resolve the most common ward, printing, sync, and authentication questions in under two minutes.',
        ],
        table: {
          headers: ['Symptom', 'Likely Cause', 'Immediate Resolution'],
          rows: [
            ['Printed border margins look slightly shrunk', 'OS print dialog set to "Fit to Page"', 'Download Vector PDF and print at Scale: 100% (Actual Size)'],
            ['QR scan returns "Not Found"', 'Document is still a DRAFT (not finalized)', 'Open draft, sign, click Finalize & Lock, then reprint PDF'],
            ['Clinician cannot edit a signed chart', 'Immutable lock enforced after finalization', 'Use Issue Addendum for additions, or Void + Clone for wrong-MRN records'],
            ['Offline changes not yet on colleague’s PC', 'Tablet still disconnected from hospital Wi-Fi', 'Reconnect to Wi-Fi; Outbox syncs automatically with conflict prompt if needed'],
            ['Staff locked out after lost authenticator', 'TOTP MFA device replaced or lost', 'Hospital Admin resets MFA enrollment in Staff Governance (audit-logged)'],
            ['Duplicate form submission blocked', 'Active catalog already has matching template', 'Click Open Existing Form or switch proposal mode to Suggest Field Improvement'],
          ],
        },
      },
    ],
  },
  {
    slug: 'research-edc-etmf',
    title: 'Research & Trials Suite (EDC, eTMF & Gap Scanner)',
    shortTitle: 'Research Suite (EDC/eTMF)',
    category: 'Clinical Research & Regulatory',
    summary:
      'Optional ICH-GCP E6(R3) and 21 CFR Part 11 extension combining Clinical Data Management (EDC), DIA v3.3.1 eTMF (Zones 01–11), 72 pre-built trial templates, and the live Automated Study Gap Scanner.',
    icon: FlaskConical,
    sections: [
      {
        id: 'research-architecture',
        heading: 'Hospital Care → eSource EDC → DIA eTMF Architecture',
        paragraphs: [
          'The OPES Research & Trials Suite activates as an optional enterprise module for teaching hospitals, academic investigators, outbreak cohorts, and regional CROs while leaving standard Hospital CDMS completely clean and uncluttered.',
          'Enrolled subjects link directly to their Hospital Master Patient Index (MRN) so demographics, baseline vitals, and lab references pre-populate eCRFs without double transcription, while sponsor exports emit pseudonymized Subject IDs.',
        ],
        bullets: [
          '40 CDISC-aligned EDC eCRFs (Screening, ICF, Pediatric/LAR Assent, Re-Consent, Screen Failure, Eligibility, Randomization, Emergency Unblinding, Vitals, Hy’s Law Chemistry/Renal Labs, Biobank/PGx Custody, Diagnostics/Microbiology, Intercurrent Illness/Procedures, Dose Modification/Re-Challenge, AE/SAE/SUSAR 24h, Malaria/Outbreak Endpoints, Protocol Deviations, PI Part 11 Sign-Off, Database Hard-Lock).',
          '48 DIA TMF Reference Model v3.3.1 templates spanning Zones 01 through 11 at Trial, Country, and Site levels—including Trial Team Roster (01.01.05), CMP & SDV Strategy (01.03.01), Protocol Amendment Log (02.01.03), Annotated aCRF Guidelines (02.01.04), Annual Regulatory Renewal (03.02.01), IRB Continuing Review (04.01.03), Executed CTA/Budget (05.02.01), Site Staff Training Log (05.02.10), IP IWRS Spec (06.01.01), Safety CIOMS Sign-Off (07.02.02), Lab EQA Calibration (08.01.02), Vendor CAPA Oversight (09.02.01), Medical Coding & SAE Reconciliation (10.01.02), BDRM Minutes (11.01.02), and ICH E3 CSR (11.02.01).',
          'Offline PWA drafting, dedicated role dashboards (PI, CRA Monitor, Data Manager, Read-Only Regulatory Inspector), and 20-language bilingual consent/eCRF rendering for emerging-market and multi-country clinical trials.',
        ],
      },
      {
        id: 'automated-gap-scanner',
        heading: 'Automated Gap, Missing Document & Missing Field Scanner',
        paragraphs: [
          'Regulatory inspections fail most frequently on silent omissions: an unfiled IRB annual renewal, a missing Site Delegation Log, an uncreated Visit 2 eCRF, or a blank mandatory SAE notification timestamp hidden inside a saved form.',
          'The built-in Gap Scanner audits any active study on demand across all five compliance layers, computes an Inspection Readiness Score (0–100%), exposes 1-click remediation buttons (including 1-click Auto-Provision Missing eTMF Docs) in the console, and exports formula-safe CSV audit checklists for CRAs and QA teams.',
        ],
        table: {
          headers: ['Audit Dimension', 'What the Scanner Detects', '1-Click Remediation'],
          rows: [
            ['DIA eTMF Zones 01–11', 'Missing expected Trial/Country/Site artifacts, unapproved drafts, missing QC/PI signatures', 'Auto-Provision Missing Docs or QC Approve & Sign'],
            ['Subject × Visit eCRFs', 'Enrolled subjects missing scheduled eCRF records for active study visits', 'Create & Fill Missing eCRF'],
            ['Missing Required Fields', 'Blank required:true fields inside saved eCRF payloads + pending CRA SDV or PI signatures', 'Open eCRF & Fix Fields'],
            ['Regulatory Expiries', 'Expired or ≤90-day expiring IRB approvals, medical licenses, GCP certificates, and trial insurance', 'Renewal alert + Zone 04/05 filing'],
            ['88-Form Catalog Audit', 'Verifies all 40 EDC + 48 eTMF schemas have valid sections, unique field keys, and Part 11 sign-off blocks', 'Zero-gap catalog integrity badge'],
          ],
        },
        codeBlock: {
          label: 'Run Study Gap Scan & Export Audit CSV (Authenticated API)',
          code: `curl -sS -H "Cookie: opes_session=..." \\
  https://your-hospital-domain/api/v1/research/studies/1/gap-scan

# Download formula-safe CSV report for CRA / QA binder
curl -sS -H "Cookie: opes_session=..." \\
  https://your-hospital-domain/api/v1/research/studies/1/gap-scan/export -o study-gap-audit.csv

# Verify 88-template catalog schema integrity
curl -sS -H "Cookie: opes_session=..." \\
  https://your-hospital-domain/api/v1/research/catalog-gap-audit`,
        },
      },
      {
        id: 'part11-cdisc-lock',
        heading: '21 CFR Part 11 Signatures, Automated Edit Checks & CDISC Exports',
        paragraphs: [
          'Saved eCRFs trigger automated clinical edit checks—raising open Data Queries on Hy’s Law hepatotoxicity (ALT >3×ULN with elevated bilirubin), hypoxia (SpO2 <92%), and 24-hour Serious Adverse Event triggers.',
          'When all queries are resolved, CRA Source Data Verification (SDV) is completed, and the Principal Investigator applies a Part 11 signature, Data Managers trigger Study Database Hard-Lock and download SHA-256 checksummed CDISC ODM 1.3.2 XML and SDTM CSV datasets.',
        ],
        bullets: [
          'Read-Only Inspector Mode isolates FDA, EMA, WHO, or MoH auditors with immediate access to DIA Zone completeness, expiry logs, and hash-chained audit history.',
          'Built-in Computer System Validation (CSV IQ/OQ/PQ) template (ETMF-Z10-002) accelerates sponsor study-specific validation.',
        ],
      },
    ],
  },
];

function escapeJsonLd(obj: unknown): string {
  return JSON.stringify(obj).replace(/</g, '\\u003c');
}

export function PublicDocsView({
  section,
  branding,
  isSignedIn = false,
  onNavigate,
  onOpenLogin,
  onOpenVerify,
  onOpenHospitalBook,
  onOpenRoiPortal,
  onReturnToWorkspace,
}: PublicDocsViewProps) {
  const [searchQuery, setSearchQuery] = useState('');
  const [copiedCodeKey, setCopiedCodeKey] = useState<string | null>(null);
  const [inspectSealId, setInspectSealId] = useState<HospitalSealPresetId | null>(null);
  const [previewSealPaletteIdx, setPreviewSealPaletteIdx] = useState(0);
  const [previewSealHospital, setPreviewSealHospital] = useState(
    (branding.hospitalName || 'OPES GENERAL HOSPITAL').toUpperCase(),
  );

  const activeChapter = useMemo(() => {
    const clean = (section || 'getting-started').trim().toLowerCase();
    return DOCS_CHAPTERS.find((c) => c.slug === clean) ?? DOCS_CHAPTERS[0]!;
  }, [section]);

  const activeIdx = DOCS_CHAPTERS.findIndex((c) => c.slug === activeChapter.slug);
  const prevChapter = activeIdx > 0 ? DOCS_CHAPTERS[activeIdx - 1] : null;
  const nextChapter = activeIdx < DOCS_CHAPTERS.length - 1 ? DOCS_CHAPTERS[activeIdx + 1] : null;

  const searchResults = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    if (!q) return [];
    const hits: Array<{chapterSlug: string; chapterTitle: string; sectionId: string; heading: string; snippet: string}> = [];
    for (const ch of DOCS_CHAPTERS) {
      for (const sec of ch.sections) {
        const tableHay = sec.table ? sec.table.rows.flat().join(' ') : '';
        const hay = `${ch.title} ${sec.heading} ${sec.paragraphs.join(' ')} ${(sec.bullets || []).join(' ')} ${tableHay}`.toLowerCase();
        if (hay.includes(q)) {
          hits.push({
            chapterSlug: ch.slug,
            chapterTitle: ch.shortTitle,
            sectionId: sec.id,
            heading: sec.heading,
            snippet: sec.paragraphs[0] ?? ch.summary,
          });
        }
      }
    }
    return hits.slice(0, 10);
  }, [searchQuery]);

  const activeSealPalette = SEAL_INK_PALETTES[previewSealPaletteIdx] ?? SEAL_INK_PALETTES[0]!;
  const sealDataUrl = (presetId: HospitalSealPresetId) => {
    const cfg = createDefaultSealConfig({
      hospitalName: previewSealHospital || branding.hospitalName || 'OPES GENERAL HOSPITAL',
      licenseNumber: branding.licenseNumber || 'MOH-FAC-2026-0842',
      primaryColor: activeSealPalette.ink,
      accentColor: activeSealPalette.accent,
    });
    cfg.presetId = presetId;
    const svg = renderHospitalSealSvgMarkup(cfg, `doc-${presetId}`);
    return `data:image/svg+xml;charset=utf-8,${encodeURIComponent(svg)}`;
  };

  useEffect(() => {
    document.title = `${activeChapter.title} | OPES CDMS Documentation`;
  }, [activeChapter.title]);

  const handleCopyCode = async (key: string, code: string) => {
    try {
      await navigator.clipboard.writeText(code);
      setCopiedCodeKey(key);
      window.setTimeout(() => setCopiedCodeKey(null), 2000);
    } catch {
      // ignore clipboard restriction
    }
  };

  const jsonLd = useMemo(() => {
    const origin = typeof window !== 'undefined' ? window.location.origin : 'https://opeshealth.org';
    return escapeJsonLd({
      '@context': 'https://schema.org',
      '@type': 'TechArticle',
      headline: activeChapter.title,
      description: activeChapter.summary,
      url: `${origin}/docs/${activeChapter.slug}`,
      publisher: {
        '@type': 'Organization',
        name: branding.hospitalName || 'OPES CDMS',
      },
      about: activeChapter.category,
    });
  }, [activeChapter, branding.hospitalName]);

  return (
    <PublicChrome
      active="docs"
      branding={branding}
      onNavigate={onNavigate}
      onOpenLogin={onOpenLogin}
      onOpenVerify={onOpenVerify}
      onOpenHospitalBook={onOpenHospitalBook}
      onOpenRoiPortal={onOpenRoiPortal}
    >
      <script
        type="application/ld+json"
        dangerouslySetInnerHTML={{__html: jsonLd.replace(/</g, '\\u003c')}}
      />

      <div className="bg-white min-h-[calc(100vh-4rem)]">
        {/* Top Docs Bar */}
        <div className="no-print border-b border-slate-200 bg-white">
          <div className="max-w-[1320px] mx-auto px-4 sm:px-6 lg:px-10 py-6 flex flex-col lg:flex-row lg:items-center justify-between gap-4">
            <div className="space-y-1">
              <div className="text-xs font-mono uppercase tracking-wider text-teal-800 font-semibold">
                OPES CDMS Technical &amp; Clinical Documentation · {DOCS_CHAPTERS.length} Chapters
              </div>
              <h1 className="font-display text-2xl sm:text-3xl font-bold tracking-tight text-slate-900">
                Platform Reference &amp; Implementation Manual
              </h1>
              <p className="text-sm sm:text-base text-slate-600 max-w-2xl">
                Clinical form governance, Hospital Seal Studio &amp; responsive certificates, REST/Webhook APIs, JSON Form Studio schemas, RBAC security, and SRE troubleshooting.
              </p>
            </div>

            <div className="flex flex-wrap items-center gap-2 shrink-0">
              {isSignedIn && onReturnToWorkspace && (
                <button
                  type="button"
                  onClick={onReturnToWorkspace}
                  className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-md bg-navy text-xs font-semibold text-white hover:bg-navy-hover whitespace-nowrap cursor-pointer"
                >
                  <ArrowLeft className="w-3.5 h-3.5" />
                  Back to Workspace
                </button>
              )}
              <button
                type="button"
                onClick={() => onNavigate('/developers')}
                className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-md border border-cyan-300 bg-cyan-50/60 text-xs font-semibold text-navy hover:border-navy whitespace-nowrap cursor-pointer"
              >
                <Code2 className="w-3.5 h-3.5 text-slate-700" />
                EMR Forms API
              </button>
              <button
                type="button"
                onClick={() => onNavigate('/how-to')}
                className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-md border border-slate-300 bg-white text-xs font-semibold text-slate-800 hover:border-navy whitespace-nowrap cursor-pointer"
              >
                <Compass className="w-3.5 h-3.5 text-slate-700" />
                How-To Guides (16)
              </button>
              <button
                type="button"
                onClick={() => onNavigate('/faq')}
                className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-md border border-slate-300 bg-white text-xs font-semibold text-slate-800 hover:border-navy whitespace-nowrap cursor-pointer"
              >
                <HelpCircle className="w-3.5 h-3.5 text-slate-700" />
                56 FAQs
              </button>
              <button
                type="button"
                onClick={() => window.print()}
                className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-md border border-slate-300 bg-white text-xs font-semibold text-slate-800 hover:border-navy whitespace-nowrap cursor-pointer"
              >
                <Printer className="w-3.5 h-3.5 text-navy" />
                Print Reference
              </button>
              <button
                type="button"
                onClick={() => onNavigate('/blog')}
                className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-md border border-slate-300 bg-white text-xs font-semibold text-slate-800 hover:border-navy whitespace-nowrap cursor-pointer"
              >
                <BookOpen className="w-3.5 h-3.5 text-slate-700" />
                100+ Articles
              </button>
            </div>
          </div>
        </div>

        {/* 3-Zone Responsive Docs Shell */}
        <div className="max-w-[1320px] mx-auto px-4 sm:px-6 lg:px-10 py-8 grid grid-cols-1 lg:grid-cols-[270px_minmax(0,1fr)] gap-8 items-start">
          {/* Left Chapter Rail */}
          <aside className="no-print lg:sticky lg:top-20 space-y-5">
            {/* Search Box */}
            <div className="relative">
              <Search className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
              <input
                type="search"
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                placeholder={`Search ${DOCS_CHAPTERS.length} doc chapters...`}
                className="w-full pl-9 pr-3 py-2 text-sm bg-white border border-slate-300 rounded-md text-slate-900 placeholder:text-slate-400 focus:border-navy focus:outline-none"
              />
              {searchResults.length > 0 && (
                <div className="absolute left-0 right-0 mt-1.5 bg-white border border-slate-200 rounded-md shadow-xl z-30 divide-y divide-slate-100 max-h-80 overflow-y-auto">
                  {searchResults.map((hit) => (
                    <button
                      key={`${hit.chapterSlug}-${hit.sectionId}`}
                      type="button"
                      onClick={() => {
                        onNavigate(`/docs/${hit.chapterSlug}`);
                        setSearchQuery('');
                      }}
                      className="w-full text-left px-3.5 py-2.5 hover:bg-slate-50 cursor-pointer"
                    >
                      <div className="text-[11px] font-mono uppercase text-teal-800 font-semibold">
                        {hit.chapterTitle}
                      </div>
                      <div className="text-sm font-semibold text-slate-900">{hit.heading}</div>
                      <div className="text-xs text-slate-500 line-clamp-1 mt-0.5">{hit.snippet}</div>
                    </button>
                  ))}
                </div>
              )}
            </div>

            {/* Mobile Chapter Selector */}
            <div className="lg:hidden">
              <label htmlFor="docs-mobile-chapter" className="block text-xs font-semibold text-slate-500 mb-1">
                Documentation Chapter ({activeIdx + 1} of {DOCS_CHAPTERS.length})
              </label>
              <select
                id="docs-mobile-chapter"
                value={activeChapter.slug}
                onChange={(e) => onNavigate(`/docs/${e.target.value}`)}
                className="w-full rounded-md border border-slate-300 bg-white px-3 py-2 text-sm font-semibold text-slate-900"
              >
                {DOCS_CHAPTERS.map((ch, idx) => (
                  <option key={ch.slug} value={ch.slug}>
                    {idx + 1}. {ch.shortTitle}
                  </option>
                ))}
              </select>
            </div>

            {/* Desktop Chapter List */}
            <nav aria-label="Documentation chapters" className="hidden lg:block space-y-1">
              <div className="px-2.5 pb-1.5 text-xs font-mono uppercase tracking-wider text-slate-400 font-semibold">
                Chapters ({DOCS_CHAPTERS.length})
              </div>
              {DOCS_CHAPTERS.map((ch, idx) => {
                const Icon = ch.icon;
                const active = ch.slug === activeChapter.slug;
                return (
                  <button
                    key={ch.slug}
                    type="button"
                    onClick={() => onNavigate(`/docs/${ch.slug}`)}
                    className={`w-full flex items-center gap-2.5 px-3 py-2 rounded-md text-left text-sm transition-colors cursor-pointer ${
                      active
                        ? 'bg-navy text-white font-semibold'
                        : 'text-slate-700 hover:bg-slate-100 hover:text-navy font-medium'
                    }`}
                  >
                    <Icon className={`w-4 h-4 shrink-0 ${active ? 'text-teal-300' : 'text-slate-400'}`} />
                    <span className="truncate flex-1">{ch.shortTitle}</span>
                    <span className={`font-mono text-xs tabular-nums ${active ? 'text-slate-300' : 'text-slate-400'}`}>
                      {String(idx + 1).padStart(2, '0')}
                    </span>
                  </button>
                );
              })}
            </nav>

            {/* On This Page TOC */}
            <div className="hidden lg:block pt-4 border-t border-slate-200 space-y-2">
              <div className="px-2.5 text-xs font-mono uppercase tracking-wider text-slate-400 font-semibold">
                On This Page
              </div>
              <ul className="space-y-1">
                {activeChapter.sections.map((sec) => (
                  <li key={sec.id}>
                    <a
                      href={`#${sec.id}`}
                      className="block px-2.5 py-1 text-xs text-slate-600 hover:text-navy transition-colors"
                    >
                      {sec.heading}
                    </a>
                  </li>
                ))}
              </ul>
            </div>
          </aside>

          {/* Main Documentation Article */}
          <article className="min-w-0 space-y-8">
            <header className="pb-6 border-b border-slate-200 space-y-3">
              <div className="text-xs font-mono uppercase tracking-wider text-teal-800 font-semibold">
                Chapter {String(activeIdx + 1).padStart(2, '0')} of {DOCS_CHAPTERS.length} · {activeChapter.category}
              </div>
              <h2 className="font-display text-2xl sm:text-3xl font-bold tracking-tight text-slate-900">
                {activeChapter.title}
              </h2>
              <p className="text-base sm:text-lg text-slate-600 leading-relaxed max-w-3xl">
                {activeChapter.summary}
              </p>
              {activeChapter.relatedHowTo && (
                <div className="no-print pt-1">
                  <button
                    type="button"
                    onClick={() => onNavigate(activeChapter.relatedHowTo!.path)}
                    className="inline-flex items-center gap-1.5 text-xs sm:text-sm font-semibold text-teal-800 hover:text-navy hover:underline cursor-pointer"
                  >
                    <Compass className="w-4 h-4 shrink-0" />
                    <span>{activeChapter.relatedHowTo.label}</span>
                    <ArrowRight className="w-3.5 h-3.5" />
                  </button>
                </div>
              )}
            </header>

            <div className="space-y-10">
              {activeChapter.sections.map((sec) => (
                <section key={sec.id} id={sec.id} className="scroll-mt-24 space-y-4">
                  <h3 className="font-display text-xl font-bold text-slate-900 tracking-tight">
                    {sec.heading}
                  </h3>

                  {sec.paragraphs.map((p, i) => (
                    <p key={i} className="text-base text-slate-700 leading-relaxed max-w-3xl">
                      {p}
                    </p>
                  ))}

                  {sec.bullets && sec.bullets.length > 0 && (
                    <ul className="space-y-2.5 pt-1 max-w-3xl">
                      {sec.bullets.map((b, i) => (
                        <li key={i} className="flex items-start gap-2.5 text-base text-slate-700 leading-relaxed">
                          <span className="mt-2 w-1.5 h-1.5 rounded-full bg-teal-700 shrink-0" aria-hidden="true" />
                          <span>{b}</span>
                        </li>
                      ))}
                    </ul>
                  )}

                  {sec.table && (
                    <div className="overflow-x-auto rounded-md border border-slate-200 bg-white">
                      <table className="w-full text-left text-sm border-collapse">
                        <thead>
                          <tr className="border-b border-slate-200 bg-slate-50/80 text-xs font-mono uppercase tracking-wider text-slate-600">
                            {sec.table.headers.map((h, i) => (
                              <th key={i} className="py-3 px-4 font-semibold whitespace-nowrap">
                                {h}
                              </th>
                            ))}
                          </tr>
                        </thead>
                        <tbody className="divide-y divide-slate-100 text-slate-700 text-xs sm:text-sm">
                          {sec.table.rows.map((row, rIdx) => (
                            <tr key={rIdx} className="hover:bg-slate-50/50">
                              {row.map((cell, cIdx) => (
                                <td
                                  key={cIdx}
                                  className={`py-2.5 px-4 align-top ${
                                    cIdx === 0 ? 'font-semibold text-slate-900 font-mono text-xs sm:text-sm' : 'text-slate-700'
                                  }`}
                                >
                                  {cell}
                                </td>
                              ))}
                            </tr>
                          ))}
                        </tbody>
                      </table>
                    </div>
                  )}

                  {sec.codeBlock && (
                    <div className="rounded-md border border-slate-200 bg-slate-950 text-slate-100 overflow-hidden max-w-3xl">
                      <div className="px-4 py-2 border-b border-slate-800 flex items-center justify-between gap-2 bg-slate-900">
                        <span className="font-mono text-xs text-slate-300 truncate">{sec.codeBlock.label}</span>
                        <button
                          type="button"
                          onClick={() => void handleCopyCode(sec.id, sec.codeBlock!.code)}
                          className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-sm bg-slate-800 hover:bg-slate-700 text-xs font-medium text-slate-200 whitespace-nowrap cursor-pointer"
                        >
                          {copiedCodeKey === sec.id ? (
                            <>
                              <Check className="w-3.5 h-3.5 text-slate-700" />
                              Copied
                            </>
                          ) : (
                            <>
                              <Copy className="w-3.5 h-3.5" />
                              Copy
                            </>
                          )}
                        </button>
                      </div>
                      <pre className="p-4 text-xs sm:text-sm font-mono overflow-x-auto leading-relaxed">
                        <code>{sec.codeBlock.code}</code>
                      </pre>
                    </div>
                  )}

                  {/* Certificate Security Layout Matrix */}
                  {activeChapter.slug === 'certificate-security' && sec.id === 'seal-studio-architecture' && (
                    <div className="overflow-x-auto rounded-md border border-slate-200 bg-white">
                      <table className="w-full text-left text-sm border-collapse">
                        <thead>
                          <tr className="border-b border-slate-200 bg-slate-50/80 text-xs font-mono uppercase tracking-wider text-slate-600">
                            <th className="py-3 px-4 font-semibold">Trust Layer</th>
                            <th className="py-3 px-4 font-semibold">Configuration Location</th>
                            <th className="py-3 px-4 font-semibold">Authenticity Purpose</th>
                          </tr>
                        </thead>
                        <tbody className="divide-y divide-slate-100 text-slate-700 text-xs sm:text-sm">
                          <tr>
                            <td className="py-2.5 px-4 font-semibold text-slate-900">Dedicated Certificate Crest</td>
                            <td className="py-2.5 px-4 font-mono text-xs">Branding → Certificate Logo</td>
                            <td className="py-2.5 px-4 text-slate-600">Displays official crest separately from navigation mark</td>
                          </tr>
                          <tr>
                            <td className="py-2.5 px-4 font-semibold text-slate-900">10 Official Hospital Seals</td>
                            <td className="py-2.5 px-4 font-mono text-xs">Branding → Hospital Seal Studio</td>
                            <td className="py-2.5 px-4 text-slate-600">Custom curved text, motto, license number, year &amp; ink colors</td>
                          </tr>
                          <tr>
                            <td className="py-2.5 px-4 font-semibold text-slate-900">Spotless Responsive Sheet</td>
                            <td className="py-2.5 px-4 font-mono text-xs">Automatic (Mobile / A4 / A5)</td>
                            <td className="py-2.5 px-4 text-slate-600">Zero squeezed frames; balanced margins across all screens and PDFs</td>
                          </tr>
                          <tr>
                            <td className="py-2.5 px-4 font-semibold text-slate-900">Watermark &amp; E-Signature</td>
                            <td className="py-2.5 px-4 font-mono text-xs">Branding → 4%–12% Opacity</td>
                            <td className="py-2.5 px-4 text-slate-600">Subtle background institutional seal paired with signed clinician block</td>
                          </tr>
                          <tr>
                            <td className="py-2.5 px-4 font-semibold text-slate-900">SHA-256 &amp; Live QR Code</td>
                            <td className="py-2.5 px-4 font-mono text-xs">Public /verify Registry</td>
                            <td className="py-2.5 px-4 text-slate-600">Privacy-safe authenticity check confirming valid or voided status</td>
                          </tr>
                        </tbody>
                      </table>
                    </div>
                  )}

                  {/* Interactive Hospital Seal Studio Gallery (10 Pre-Designed Vector Seals) */}
                  {activeChapter.slug === 'certificate-security' && sec.id === 'hospital-seal-studio-gallery' && (
                    <div className="space-y-5">
                      <div className="rounded-md border border-slate-200 bg-slate-50/70 p-4 flex flex-col lg:flex-row lg:items-end justify-between gap-4">
                        <div className="flex-1 min-w-0 space-y-1">
                          <label className="block text-[11px] font-mono uppercase tracking-wider font-semibold text-slate-600">
                            Preview Hospital Name on Seals
                          </label>
                          <input
                            type="text"
                            value={previewSealHospital}
                            maxLength={44}
                            onChange={(e) => setPreviewSealHospital(e.target.value.toUpperCase())}
                            placeholder="OPES GENERAL HOSPITAL"
                            className="w-full h-9 px-3 rounded-sm border border-slate-300 bg-white text-xs font-semibold text-slate-900 focus:border-navy focus:outline-none"
                          />
                        </div>
                        <div className="space-y-1">
                          <div className="text-[11px] font-mono uppercase tracking-wider font-semibold text-slate-600">
                            Ink Palette
                          </div>
                          <div className="flex flex-wrap gap-1.5">
                            {SEAL_INK_PALETTES.map((pal, idx) => (
                              <button
                                key={pal.label}
                                type="button"
                                onClick={() => setPreviewSealPaletteIdx(idx)}
                                className={`inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded-sm border text-[11px] font-semibold cursor-pointer whitespace-nowrap ${
                                  previewSealPaletteIdx === idx
                                    ? 'border-navy bg-navy text-white'
                                    : 'border-slate-300 bg-white text-slate-700 hover:border-navy'
                                }`}
                              >
                                <span
                                  className="w-2.5 h-2.5 rounded-full border border-white/60 shrink-0"
                                  style={{backgroundColor: pal.ink}}
                                />
                                {pal.label.split(' ')[0]}
                              </button>
                            ))}
                          </div>
                        </div>
                      </div>

                      <div className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-3 gap-4">
                        {HOSPITAL_SEAL_PRESETS.map((preset, idx) => (
                          <div
                            key={preset.id}
                            className="rounded-md border border-slate-200 bg-white p-4 flex flex-col gap-3 hover:border-navy transition-colors"
                          >
                            <button
                              type="button"
                              onClick={() => setInspectSealId(preset.id)}
                              className="group relative aspect-square w-full rounded-sm border border-slate-100 bg-slate-50/40 p-4 flex items-center justify-center cursor-pointer"
                            >
                              <img
                                src={sealDataUrl(preset.id)}
                                alt={preset.name}
                                className="w-44 h-44 object-contain transition-transform group-hover:scale-105"
                              />
                              <span className="absolute top-2 left-2 px-1.5 py-0.5 rounded-sm bg-white border border-slate-200 font-mono text-[10px] font-bold text-slate-700 tabular-nums">
                                #{String(idx + 1).padStart(2, '0')} · {preset.shape.toUpperCase()}
                              </span>
                              <span className="absolute bottom-2 right-2 inline-flex items-center gap-1 px-2 py-1 rounded-sm bg-navy/90 text-white text-[11px] font-semibold group-hover:bg-navy">
                                <ZoomIn className="w-3 h-3" />
                                Inspect
                              </span>
                            </button>
                            <div className="space-y-1">
                              <div className="text-sm font-bold text-slate-900">{preset.name}</div>
                              <div className="text-xs text-teal-800 font-medium">{preset.category}</div>
                              <p className="text-xs text-slate-600 leading-relaxed">{preset.description}</p>
                            </div>
                          </div>
                        ))}
                      </div>
                    </div>
                  )}
                </section>
              ))}
            </div>

            {/* Chapter Prev / Next Pagination */}
            <nav
              aria-label="Chapter pagination"
              className="no-print pt-8 border-t border-slate-200 flex flex-col sm:flex-row items-stretch sm:items-center justify-between gap-3"
            >
              {prevChapter ? (
                <button
                  type="button"
                  onClick={() => onNavigate(`/docs/${prevChapter.slug}`)}
                  className="flex items-center gap-3 px-4 py-3 rounded-md border border-slate-200 bg-white hover:border-navy text-left cursor-pointer"
                >
                  <ArrowLeft className="w-4 h-4 text-navy shrink-0" />
                  <div>
                    <div className="text-xs font-mono text-slate-400">Previous Chapter</div>
                    <div className="text-sm font-semibold text-slate-900">{prevChapter.shortTitle}</div>
                  </div>
                </button>
              ) : (
                <div />
              )}

              {nextChapter && (
                <button
                  type="button"
                  onClick={() => onNavigate(`/docs/${nextChapter.slug}`)}
                  className="flex items-center justify-end gap-3 px-4 py-3 rounded-md border border-slate-200 bg-white hover:border-navy text-right cursor-pointer"
                >
                  <div>
                    <div className="text-xs font-mono text-slate-400">Next Chapter</div>
                    <div className="text-sm font-semibold text-slate-900">{nextChapter.shortTitle}</div>
                  </div>
                  <ArrowRight className="w-4 h-4 text-navy shrink-0" />
                </button>
              )}
            </nav>
          </article>
        </div>
      </div>

      {inspectSealId && (() => {
        const preset = HOSPITAL_SEAL_PRESETS.find((p) => p.id === inspectSealId);
        if (!preset) return null;
        return (
          <div
            className="fixed inset-0 z-50 bg-slate-950/75 flex items-center justify-center p-3 sm:p-6"
            onClick={() => setInspectSealId(null)}
          >
            <div
              className="bg-white rounded-md border border-slate-200 shadow-2xl max-w-xl w-full overflow-hidden"
              onClick={(e) => e.stopPropagation()}
            >
              <div className="px-4 py-3 border-b border-slate-200 flex items-center justify-between gap-3">
                <div className="min-w-0">
                  <div className="text-xs font-mono uppercase tracking-wider text-teal-800 font-semibold">
                    Hospital Seal Studio · {preset.category}
                  </div>
                  <div className="text-sm sm:text-base font-bold text-navy truncate">{preset.name}</div>
                </div>
                <button
                  type="button"
                  onClick={() => setInspectSealId(null)}
                  className="p-1.5 rounded-sm border border-slate-300 text-slate-600 hover:text-navy hover:bg-slate-50 cursor-pointer shrink-0"
                  aria-label="Close seal inspector"
                >
                  <X className="w-4 h-4" />
                </button>
              </div>
              <div className="bg-slate-50 p-8 flex items-center justify-center">
                <img
                  src={sealDataUrl(preset.id)}
                  alt={preset.name}
                  className="w-72 h-72 sm:w-80 sm:h-80 object-contain"
                />
              </div>
              <div className="px-4 py-3 border-t border-slate-200 bg-white flex flex-wrap items-center justify-between gap-2 text-xs text-slate-600">
                <span>{preset.description}</span>
                <span className="font-mono text-[11px] text-teal-800 font-semibold whitespace-nowrap">
                  Vector SVG · {activeSealPalette.label}
                </span>
              </div>
            </div>
          </div>
        );
      })()}
    </PublicChrome>
  );
}
