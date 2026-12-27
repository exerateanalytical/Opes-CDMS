export type PublicFaqCategory =
  | 'Forms'
  | 'Certificates'
  | 'Verification'
  | 'Compliance'
  | 'Interoperability'
  | 'EnterpriseDMS'
  | 'ResearchTrials'
  | 'OfflinePrint'
  | 'Deployment';

export interface PublicFaqItem {
  id: string;
  question: string;
  answer: string;
  category: PublicFaqCategory;
  relatedPath?: string;
  relatedLabel?: string;
}

export const FAQ_CATEGORY_META: ReadonlyArray<{id: PublicFaqCategory; label: string}> = [
  {id: 'Forms', label: 'Forms & Filling'},
  {id: 'Certificates', label: 'Certificates & 24 Borders'},
  {id: 'Verification', label: 'QR & Verification'},
  {id: 'Compliance', label: 'Compliance & Security'},
  {id: 'Interoperability', label: 'HL7, FHIR & APIs'},
  {id: 'EnterpriseDMS', label: 'Enterprise DMS & OCR'},
  {id: 'ResearchTrials', label: 'Research Suite (EDC & eTMF)'},
  {id: 'OfflinePrint', label: 'Offline, Print & Languages'},
  {id: 'Deployment', label: 'Rollout & Multi-Tenant'},
];

export const PUBLIC_FAQS: PublicFaqItem[] = [
  // ── Forms & Filling (8) ────────────────────────────────────────────────────
  {
    id: 'f1',
    category: 'Forms',
    question: 'What clinical and hospital forms are included in OPES CDMS?',
    answer:
      'OPES CDMS includes 1,445+ structured, print-ready templates spanning 37+ hospital departments — including Emergency triage forms, informed surgical consents, doctors’ progress notes, nursing care plans, medication orders, laboratory requisitions, operative reports, obstetric records, discharge summaries, certificates, prescriptions, HR/procurement forms, wide-format HMIS registers, plus 88 optional Research & Clinical Trials templates (40 EDC eCRFs and 48 DIA v3.3.1 eTMF regulatory templates).',
    relatedPath: '/directory',
    relatedLabel: 'Browse Clinical Forms Directory',
  },
  {
    id: 'f2',
    category: 'Forms',
    question: 'Can clinicians print blank forms for pen-and-paper wards or fill them digitally?',
    answer:
      'Yes. Every template toggles instantaneously between a clean blank A4/A5/3×A4 print sheet with writing lines and checkboxes, an interactive digital fill form, and a completed-document preview that renders filled answers cleanly like an official signed hospital record.',
    relatedPath: '/how-to/print-blank-downtime-hospital-forms',
    relatedLabel: 'How to Print Blank Forms',
  },
  {
    id: 'f3',
    category: 'Forms',
    question: 'Do filled forms still look like raw web inputs when saved or printed?',
    answer:
      'No. Finalized, locked, shared, and previewed completed forms render values on clean baseline rules with crisp printed checkmarks, formatted dates, flowing multi-line clinical prose, populated ledger rows, drawn high-DPI ink signatures, hospital stamps, and a QR verification code.',
    relatedPath: '/how-to/fill-sign-lock-download-clinical-form',
    relatedLabel: 'Form Filling Guide',
  },
  {
    id: 'f7',
    category: 'Forms',
    question: 'How can patients request copies of their medical records?',
    answer:
      'Patients, legal guardians, or authorized representatives can submit and track Release of Information (ROI) requests directly through the public Patient Records Request portal at /roi-portal, where Medical Records officers verify identity, redact sensitive fields if required, and fulfill requests.',
    relatedPath: '/roi-portal',
    relatedLabel: 'Open Patient ROI Portal',
  },
  {
    id: 'f9',
    category: 'Forms',
    question: 'What happens if a doctor or nurse is interrupted halfway through filling a form?',
    answer:
      'Every keystroke automatically saves locally in IndexedDB and syncs to server drafts when online. When returning to the dashboard, a Resume Half-Left Work strip highlights unfinished drafts with exact timestamps so clinicians pick up right where they left off without losing a single field.',
    relatedPath: '/how-to/resume-drafts-and-clone-previous-visits',
    relatedLabel: 'Draft Recovery & Cloning Guide',
  },
  {
    id: 'f10',
    category: 'Forms',
    question: 'Can clinicians clone a previous patient document for repeat follow-up visits?',
    answer:
      'Yes. Clicking Clone on any saved or finalized clinical record creates a clean new draft pre-filled with the patient’s demographics and baseline clinical fields while automatically stripping prior signatures, timestamps, lock status, and verification codes so the new visit is signed fresh.',
    relatedPath: '/how-to/resume-drafts-and-clone-previous-visits',
    relatedLabel: '1-Click Cloning Playbook',
  },
  {
    id: 'f11',
    category: 'Forms',
    question: 'Can doctors suggest new hospital forms or request new fields on existing forms?',
    answer:
      'Yes. Built-in duplicate-protected form suggestions let clinicians propose new forms or field additions. If a requested form already exists in the catalog, real-time similarity detection blocks creating a duplicate and guides the clinician directly to open the existing form or submit a field improvement request instead.',
    relatedPath: '/how-to/suggest-new-forms-or-fields-without-duplicates',
    relatedLabel: 'Form Suggestion Guide',
  },
  {
    id: 'f12',
    category: 'Forms',
    question: 'How does Master Patient Index (MPI) auto-fill work when filling forms?',
    answer:
      'Selecting any patient from the MPI selector automatically populates full legal name, MRN, date of birth, sex, phone number, blood group, allergies, and next-of-kin across compatible form fields without overwriting clinician-edited text—cutting wrong-patient clerical errors and repetitive typing.',
    relatedPath: '/docs/clinical-forms',
    relatedLabel: 'Clinical Forms Documentation',
  },

  // ── Certificates & Hospital Seal Studio (6) ────────────────────────────────
  {
    id: 'f13',
    category: 'Certificates',
    question: 'How many customizable official hospital seal designs are built into the Seal Studio?',
    answer:
      'OPES CDMS includes 10 pre-designed, customizable vector hospital seals and crests — including Caduceus Sovereign Foil, Asclepius Classical Seal, Heraldic Shield & Laurel, Star of Life Clinical Crest, Treasury Guilloché Rosette, Academic Codex & Torch, Civil Registry Olive Wreath, Octagonal Board Stamp, Classic Oval Ink Stamp, and Modern Swiss Medical Cross.',
    relatedPath: '/docs/certificate-security',
    relatedLabel: 'Preview Hospital Seal Studio',
  },
  {
    id: 'f14',
    category: 'Certificates',
    question: 'How do hospitals customize their official seal and certificate crest?',
    answer:
      'Inside Hospital Branding, administrators select any of the 10 Seal Studio presets, type the hospital name, motto, license number, and established year, choose from institutional ink palettes, and upload a dedicated Certificate Logo or crest. The seal updates across every live certificate and PDF automatically.',
    relatedPath: '/how-to/configure-hospital-branding-watermark-stamp',
    relatedLabel: 'Branding & Seal Studio Guide',
  },
  {
    id: 'f15',
    category: 'Certificates',
    question: 'How are certificates laid out so they stay clean and responsive on every screen and paper size?',
    answer:
      'Every certificate renders on a spotless, responsive white sheet with generous padding and balanced typography — no cramped decorative border boxes squeezing content on mobile, tablet, or desktop. Layouts automatically adapt cleanly to ISO A4, A5, and Letter print sheets.',
    relatedPath: '/docs/certificate-security',
    relatedLabel: 'View Certificate Layout Guide',
  },
  {
    id: 'f16',
    category: 'Certificates',
    question: 'Do certificates and official hospital seals match between browser preview and downloaded PDF?',
    answer:
      'Yes. Both the on-screen preview and the exported vector jsPDF document pull directly from your active campus branding profile — embedding your crisp logo, custom Hospital Seal Studio stamp, authorized signature, watermark opacity, and QR verification block with consistent placement.',
    relatedPath: '/docs/certificate-security',
    relatedLabel: 'Certificate Rendering Architecture',
  },
  {
    id: 'f17',
    category: 'Certificates',
    question: 'Which official hospital certificates can be issued with verifiable QR protection?',
    answer:
      'Hospitals issue verifiable Medical Fitness Certificates, Sick Leave / Medical Excuse Certificates, Hospital Birth Notifications & Certificates, WHO MCCD Cause of Death Certificates, International Vaccination / Immunization Certificates, Residency & Fellowship Diplomas, and Clinical Clearance Certificates.',
    relatedPath: '/certificates',
    relatedLabel: 'Browse Certificate Templates',
  },
  {
    id: 'f18',
    category: 'Certificates',
    question: 'Can each hospital campus use its own logo, colors, watermark, and official seal?',
    answer:
      'Yes. With per-campus branding, each hospital branch configures its own letterhead name, accreditation number, dedicated certificate crest, primary and accent ink colors, watermark opacity (4%–12%), authorized signature, and custom Hospital Seal Studio stamp independently.',
    relatedPath: '/how-to/configure-hospital-branding-watermark-stamp',
    relatedLabel: 'Configure Per-Campus Branding',
  },

  // ── QR & Verification (5) ──────────────────────────────────────────────────
  {
    id: 'f4',
    category: 'Verification',
    question: 'How does anyone verify if a printed clinical form or certificate is authentic?',
    answer:
      'Every printed document and certificate carries a unique verification code and scannable QR code. Scanning the code or entering it on the public /verify page checks live registry status (Finalized, Voided, or Addendum) and the SHA-256 fingerprint without exposing confidential patient content.',
    relatedPath: '/verify',
    relatedLabel: 'Verify a Document Now',
  },
  {
    id: 'f19',
    category: 'Verification',
    question: 'Does public QR verification expose sensitive patient diagnoses or medical history?',
    answer:
      'Never. In compliance with HIPAA minimum-necessary privacy principles, the public verification screen only confirms authenticity status, issuing hospital, document/certificate type, issue timestamp, signatory name, and SHA-256 fingerprint—keeping clinical narratives private.',
    relatedPath: '/docs/qr-verification',
    relatedLabel: 'QR Verification Specs',
  },
  {
    id: 'f20',
    category: 'Verification',
    question: 'What happens when someone scans a certificate that was later voided or amended?',
    answer:
      'Scanning a voided document immediately displays a clear red VOIDED / INVALIDATED status with revocation timestamp and reason, while scanning an amended record alerts the verifier that a newer linked Addendum exists.',
    relatedPath: '/how-to/issue-addendum-or-void-signed-record',
    relatedLabel: 'Addendum & Void Playbook',
  },
  {
    id: 'f21',
    category: 'Verification',
    question: 'How does SHA-256 cryptographic sealing prevent post-print tampering?',
    answer:
      'When a clinician finalizes a document, OPES CDMS computes a deterministic SHA-256 digest over the canonical form payload, template version, and signatory metadata. Any alteration to printed dates, names, or leave durations immediately mismatches the live verification registry.',
    relatedPath: '/docs/qr-verification',
    relatedLabel: 'Cryptographic Sealing Docs',
  },
  {
    id: 'f22',
    category: 'Verification',
    question: 'Do blog articles and SOP reference printouts also carry QR codes and version history?',
    answer:
      'Yes. Every published article in the OPES CDMS Knowledge Hub carries a permanent canonical QR code (visible on screen and on printed copies), current version number, SHA-256 digest, and an expandable edit history ledger.',
    relatedPath: '/blog',
    relatedLabel: 'Explore Knowledge Hub',
  },

  // ── Compliance & Security (7) ──────────────────────────────────────────────
  {
    id: 'f5',
    category: 'Compliance',
    question: 'Which records governance and security standards does OPES CDMS support?',
    answer:
      'The platform supports least-privilege RBAC, document-level ACLs, immutable revision snapshots, SHA-256 hash-chained audit logs, X.509/PKI digital signature records, legal holds with eDiscovery ZIP export, event-based retention schedules, four-eyes disposition review, TOTP MFA, Break-the-Glass emergency overrides, and dynamic watermarks.',
    relatedPath: '/security',
    relatedLabel: 'Security & Compliance Overview',
  },
  {
    id: 'f23',
    category: 'Compliance',
    question: 'Can a signed or finalized clinical document ever be silently edited or deleted?',
    answer:
      'No. Finalized clinical records are permanently locked read-only to preserve legal health record integrity. Corrections must be issued as linked Addenda (retaining complete parent-child lineage) or formally Voided with a mandatory reason and diagonal VOID watermark.',
    relatedPath: '/how-to/issue-addendum-or-void-signed-record',
    relatedLabel: 'Addendum & Void Workflow',
  },
  {
    id: 'f24',
    category: 'Compliance',
    question: 'What is Break-the-Glass emergency access and how is it audited?',
    answer:
      'When an emergency physician needs urgent access to a restricted record outside their assigned department, Break-the-Glass grants time-boxed access after capturing a mandatory clinical reason—recording the event permanently inside the hash-chained audit log and alerting privacy officers.',
    relatedPath: '/docs/governance-security',
    relatedLabel: 'Governance & RBAC Docs',
  },
  {
    id: 'f25',
    category: 'Compliance',
    question: 'How do hash-chained audit logs prove nobody tampered with hospital logs?',
    answer:
      'Each audit record computes a SHA-256 hash combining the previous event’s chain hash with the new actor, action, timestamp, and payload details. Any retroactive edit breaks the downstream chain immediately, verifiable in one click by compliance auditors.',
    relatedPath: '/docs/governance-security',
    relatedLabel: 'Audit Chain Documentation',
  },
  {
    id: 'f26',
    category: 'Compliance',
    question: 'Does OPES CDMS support resident/trainee drafting with Attending Physician co-signatures?',
    answer:
      'Yes. Teaching hospitals can route draft notes and certificates into a Pending Co-Sign queue so attending physicians review, comment inline, and apply their authenticated countersignature and medical council license number before release.',
    relatedPath: '/docs/governance-security',
    relatedLabel: 'RBAC & Co-Sign Matrix',
  },
  {
    id: 'f27',
    category: 'Compliance',
    question: 'Does the platform support Multi-Factor Authentication (MFA) and fast Ward PIN switching?',
    answer:
      'Yes. Staff accounts support TOTP authenticator-app MFA for secure logins, plus rapid Ward PIN switching on shared nursing station terminals so clinicians switch active sessions in seconds without leaving accounts unlocked.',
    relatedPath: '/docs/governance-security',
    relatedLabel: 'Authentication Controls',
  },
  {
    id: 'f28',
    category: 'Compliance',
    question: 'Is OPES CDMS suitable for JCI, COHSASA, HIPAA, GDPR, and ISO 15489 accreditation audits?',
    answer:
      'Yes. Automated pre-lock completeness checks, attributed UTC timestamps, controlled template versioning, retention schedules, legal holds, and 1-click auditor exports directly satisfy core JCI MOI, COHSASA, HIPAA Security Rule, GDPR, and ISO 15489 requirements.',
    relatedPath: '/blog/jci-and-cohsasa-hospital-accreditation-documentation-readiness',
    relatedLabel: 'Read Accreditation Guide',
  },

  // ── HL7, FHIR & APIs (6) ───────────────────────────────────────────────────
  {
    id: 'f6',
    category: 'Interoperability',
    question: 'Can OPES CDMS exchange records with existing EHR or hospital systems?',
    answer:
      'Yes. Documents export cleanly to canonical JSON, HL7 FHIR R4 Bundles (DocumentReference, Composition, Patient, Encounter), HL7 v2.5.1 (ADT/ORU/MDM), RFC 4180 CSV, and archival vector PDF. Inbound HL7 v2 parsing and EMPI patient matching keep facilities synchronized.',
    relatedPath: '/docs/interoperability',
    relatedLabel: 'Interoperability API Specs',
  },
  {
    id: 'f29',
    category: 'Interoperability',
    question: 'Can OPES CDMS connect to our ERP and accounting tools like SAP, Odoo, or QuickBooks?',
    answer:
      'Yes. Approved Procurement Purchase Requisitions, Goods Received Notes (GRN), and Hospital Billing Clearances export cleanly as normalized JSON/CSV feeds and HMAC-signed webhooks mapped directly to ERP cost centers and vendor IDs.',
    relatedPath: '/how-to/export-hl7-fhir-erp-accounting',
    relatedLabel: 'HL7, FHIR & ERP Export Guide',
  },
  {
    id: 'f30',
    category: 'Interoperability',
    question: 'How do contactless Patient Pre-Visit QR Intake links work?',
    answer:
      'Staff generate a time-limited, template-scoped intake link or waiting-room QR code. Patients complete registration or medical history on their own phone without installing an app, and submissions land in an Intake Review Queue where nurses verify and convert them into official records.',
    relatedPath: '/how-to/create-patient-pre-visit-qr-intake-links',
    relatedLabel: 'QR Intake Playbook',
  },
  {
    id: 'f31',
    category: 'Interoperability',
    question: 'Does OPES CDMS support webhooks for real-time lab, pharmacy, or SMS automation?',
    answer:
      'Yes. Signed HTTPS webhooks emit structured events (document finalized, co-signed, voided, intake submitted) with HMAC-SHA256 signatures, SSRF destination protection, retry backoff, and delivery logs.',
    relatedPath: '/docs/api-webhooks',
    relatedLabel: 'REST API & Webhook Reference',
  },
  {
    id: 'f32',
    category: 'Interoperability',
    question: 'Can hospitals export monthly HMIS and DHIS2 ministry of health statistics automatically?',
    answer:
      'Yes. Structured Admission and Consultation Register books tally admissions, discharges, referrals, and ICD-10 diagnoses automatically—ready for ministry reporting and DHIS2 CSV/JSON feeds without manual counting.',
    relatedPath: '/blog/dhis2-and-ministry-of-health-hmis-automated-reporting-pipelines',
    relatedLabel: 'DHIS2 & HMIS Reporting Guide',
  },
  {
    id: 'f33',
    category: 'Interoperability',
    question: 'Are our hospital records locked into a proprietary format if we ever migrate?',
    answer:
      'Never. Every document is stored as open UTF-8 JSON alongside downloadable vector PDFs and bulk ZIP archives. Hospitals retain 100% ownership and full open-standard portability at all times.',
    relatedPath: '/how-to/bulk-export-patient-charts-zip',
    relatedLabel: 'Bulk Chart Export Guide',
  },

  // ── Enterprise DMS & OCR (5) ───────────────────────────────────────────────
  {
    id: 'f34',
    category: 'EnterpriseDMS',
    question: 'Can OPES CDMS manage legacy paper chart rooms alongside digital records?',
    answer:
      'Yes. The Hybrid Physical-to-Digital Vault tracks barcoded shelves, archival boxes, and chart folders with full check-out/check-in chain of custody while linking scanned PDFs straight to digital patient timelines.',
    relatedPath: '/how-to/manage-physical-barcodes-and-zonal-ocr-vault',
    relatedLabel: 'Hybrid Vault & OCR Guide',
  },
  {
    id: 'f35',
    category: 'EnterpriseDMS',
    question: 'How does Zonal OCR make scanned referrals and lab slips searchable?',
    answer:
      'Uploaded or scanned paper documents pass through automated OCR extraction to index patient MRNs, dates, form codes, and full clinical text inside PostgreSQL—making scanned PDFs searchable right alongside native digital forms.',
    relatedPath: '/docs/enterprise-dms',
    relatedLabel: 'Enterprise DMS Documentation',
  },
  {
    id: 'f36',
    category: 'EnterpriseDMS',
    question: 'How do Legal Holds and 4-Eyes Certified Destruction protect the hospital?',
    answer:
      'Legal Counsel can freeze any patient chart or record group with a 1-click Legal Hold to prevent spoliation during litigation. When unheld records reach retention expiry, two distinct authorized officers (4-Eyes) must approve disposal, generating a permanent non-PHI Certificate of Destruction.',
    relatedPath: '/how-to/legal-holds-and-four-eyes-destruction',
    relatedLabel: 'Legal Hold & Disposal Guide',
  },
  {
    id: 'f37',
    category: 'EnterpriseDMS',
    question: 'Can different clinical departments have different legal retention periods?',
    answer:
      'Yes. Every template carries its own statutory retention rule (for example, 7–10 years for adult outpatient records, 21–25 years for pediatric and maternity records, and permanent archival for vital registries).',
    relatedPath: '/blog/electronic-health-record-retention-schedules-by-department-and-age',
    relatedLabel: 'Retention Schedule Guide',
  },
  {
    id: 'f38',
    category: 'EnterpriseDMS',
    question: 'Can we export an entire patient dossier as a single ZIP packet for insurance or court discovery?',
    answer:
      'Yes. Records officers can multi-select documents by patient, department, or date range and trigger a 1-click Bulk ZIP export containing clean vector PDFs with optional copy stamps (INSURANCE COPY, CONFIDENTIAL) and an audit log entry.',
    relatedPath: '/how-to/bulk-export-patient-charts-zip',
    relatedLabel: 'Bulk Export Playbook',
  },

  // ── Offline, Print & Languages (6) ─────────────────────────────────────────
  {
    id: 'f8',
    category: 'OfflinePrint',
    question: 'Does OPES CDMS work offline in clinics with intermittent internet?',
    answer:
      'Yes. Installed as a Progressive Web App (PWA), OPES CDMS caches templates, departments, branding, and patients in IndexedDB, supports uninterrupted offline filling and PDF printing, queues mutations, and reconciles conflicts safely once connectivity returns.',
    relatedPath: '/how-to/chart-offline-and-sync-safely',
    relatedLabel: 'Offline Charting Guide',
  },
  {
    id: 'f39',
    category: 'OfflinePrint',
    question: 'How many languages does OPES CDMS support, and does it handle Arabic RTL?',
    answer:
      'OPES CDMS supports 20 global languages across both the workspace interface and clinical forms—including full Right-to-Left (RTL) layout mirroring for Arabic, Hebrew, and Urdu while preserving LTR formatting for MRNs, dosages, and hashes.',
    relatedPath: '/how-to/setup-bilingual-20-language-clinical-forms',
    relatedLabel: '20-Language & RTL Setup',
  },
  {
    id: 'f40',
    category: 'OfflinePrint',
    question: 'Can we print a single form in two languages side-by-side (Bilingual Mode)?',
    answer:
      'Yes. Selecting a Primary Language (e.g., English or French) plus an optional Secondary Language (e.g., Arabic, Spanish, Swahili, French) renders bilingual labels on screen and in PDF exports—ideal for surgical consents, bilingual hospitals, and international patients.',
    relatedPath: '/how-to/setup-bilingual-20-language-clinical-forms',
    relatedLabel: 'Bilingual Forms Guide',
  },
  {
    id: 'f41',
    category: 'OfflinePrint',
    question: 'Which paper sizes and hospital register book formats are supported?',
    answer:
      'OPES CDMS generates exact millimeter layouts for ISO A4 Portrait/Landscape, ISO A5 Prescriptions & Patient Booklets, and wide-format 3×A4 / 4×A4 Landscape Hospital Admission and Consultation Registers.',
    relatedPath: '/docs/print-paper-registers',
    relatedLabel: 'Print & Register Specs',
  },
  {
    id: 'f42',
    category: 'OfflinePrint',
    question: 'Does OPES CDMS work smoothly on smartphones, bedside tablets, and desktop monitors?',
    answer:
      'Yes. Every page, form, table, and modal auto-adjusts cleanly across mobile, tablet, and widescreen desktops with large comfortable typography (18–20 px), crisp pure-white glassy surfaces, and touch-ready signature pads.',
    relatedPath: '/docs/offline-bedside',
    relatedLabel: 'Bedside UX Documentation',
  },
  {
    id: 'f43',
    category: 'OfflinePrint',
    question: 'Can clinicians dictate clinical notes using voice-to-text at the bedside?',
    answer:
      'Yes. Clinical narrative fields include browser-native multilingual voice dictation aligned automatically with the active form language, plus 1-click Smart Phrases / Clinical Macros to speed up routine exams and discharge counseling.',
    relatedPath: '/docs/offline-bedside',
    relatedLabel: 'Voice & Macros Docs',
  },

  // ── Deployment & Multi-Tenant (5) ──────────────────────────────────────────
  {
    id: 'f44',
    category: 'Deployment',
    question: 'Can multiple hospitals or satellite clinics run on one OPES CDMS deployment safely?',
    answer:
      'Yes. OPES CDMS uses strict multi-tenant SaaS isolation where every query, patient chart, document, and hospital letterhead is scoped server-side to the authenticated campus tenant—with optional Super-Admin cross-campus governance.',
    relatedPath: '/how-to/onboard-multi-tenant-hospital-campus',
    relatedLabel: 'Multi-Campus Onboarding Guide',
  },
  {
    id: 'f45',
    category: 'Deployment',
    question: 'Do we need an existing EHR before adopting OPES CDMS?',
    answer:
      'No. Mid-sized hospitals and clinics can deploy OPES CDMS standalone as a complete clinical forms, MPI, certificate, and archival documentation system on Day 1—or run it alongside an existing EHR via HL7/FHIR.',
    relatedPath: '/blog/bridging-the-gap-for-hospitals-without-a-full-ehr',
    relatedLabel: 'Standalone CDMS Guide',
  },
  {
    id: 'f46',
    category: 'Deployment',
    question: 'How fast can a hospital go live with OPES CDMS?',
    answer:
      'Hospitals can launch their branded workspace and pilot Outpatient, Medical Records, and Certificates in under 48 hours, with full multi-department rollout completed smoothly within a 30-day phased schedule.',
    relatedPath: '/blog/30-day-hospital-cdms-rollout-playbook-zero-disruption-go-live',
    relatedLabel: '30-Day Rollout Playbook',
  },
  {
    id: 'f47',
    category: 'Deployment',
    question: 'Can our hospital create custom templates or modify existing forms in-house?',
    answer:
      'Yes. Authorized administrators use the built-in Form Studio to clone any master template, add specialty-specific sections or tables, preview A4/A5 vector printouts, and publish versioned updates hospital-wide with zero coding.',
    relatedPath: '/docs/form-studio-schema',
    relatedLabel: 'Form Studio Documentation',
  },
  {
    id: 'f48',
    category: 'Deployment',
    question: 'How do we launch a new hospital workspace or explore plans?',
    answer:
      'Click Launch Hospital (/get-started) to configure your hospital campus workspace immediately, or review Community Free, Multi-Campus Pro, EMR Forms API, and optional Research & Trials Suite plans on the Pricing page.',
    relatedPath: '/get-started',
    relatedLabel: 'Launch Hospital Workspace',
  },

  // ── Research Suite: EDC, eTMF & Automated Gap Scanner (8) ──────────────────
  {
    id: 'f49',
    category: 'ResearchTrials',
    question: 'What is the OPES Research & Trials Suite (EDC + eTMF)?',
    answer:
      'The OPES Research & Trials Suite is an optional enterprise extension built natively on top of OPES CDMS for teaching hospitals, academic medical centers, NGO outbreak cohorts, and regional CROs. It combines a Clinical Data Management System / Electronic Data Capture (EDC) workbench with a complete DIA TMF Reference Model v3.3.1 electronic Trial Master File (eTMF) and an automated inspection Gap Scanner.',
    relatedPath: '/research-suite',
    relatedLabel: 'Explore Research & Trials Suite',
  },
  {
    id: 'f50',
    category: 'ResearchTrials',
    question: 'Does adding EDC and eTMF clutter the workspace for standard clinics that do not run clinical trials?',
    answer:
      'No. Everyday Hospital CDMS remains the clean, uncluttered default front door for clinics, diagnostics, and general hospitals. The Research & Trials Suite is an opt-in module tucked neatly under Enterprise & Research so standard hospital buyers never face trial complexity unless they activate a clinical study.',
    relatedPath: '/what-is-opes-cdms',
    relatedLabel: 'Read Platform Architecture Guide',
  },
  {
    id: 'f51',
    category: 'ResearchTrials',
    question: 'How does the Hospital CDMS to EDC eSource bridge prevent double data entry?',
    answer:
      'When enrolling a hospital patient into a clinical study, coordinators link the subject directly to their existing OPES Master Patient Index (MRN). Baseline demographics, sex, date of birth, and source references automatically populate into Subject × Visit eCRFs while preserving pseudonymized Subject IDs for sponsor reporting and blinding.',
    relatedPath: '/docs/research-edc-etmf',
    relatedLabel: 'Read Research Suite Documentation',
  },
  {
    id: 'f52',
    category: 'ResearchTrials',
    question: 'How many pre-built EDC eCRF and DIA eTMF templates are included?',
    answer:
      'The suite ships with 88 gap-audited trial templates ready on Day 1: 40 CDISC-aligned EDC eCRFs (screening, consent, pediatric/LAR assent, re-consent, screen failure, eligibility, randomization, emergency unblinding, vitals, labs with Hy’s Law ULN ratios, biobank/PGx custody, diagnostics/microbiology, intercurrent illness/procedures, dose modification/re-challenge, AE/SAE/SUSAR 24h reports, malaria/outbreak endpoints, protocol deviations, PI Part 11 sign-off, and DB hard-lock) plus 48 DIA TMF v3.3.1 regulatory templates spanning Zones 01 through 11.',
    relatedPath: '/directory',
    relatedLabel: 'Browse All 88 Trial Templates',
  },
  {
    id: 'f53',
    category: 'ResearchTrials',
    question: 'How does the Automated Study Gap Scanner catch missing forms, documents, and fields?',
    answer:
      'Inside the Research & Trials Console, the live Gap Scanner continuously audits every active study across five inspection dimensions: (1) missing, unapproved, or unsigned DIA Zones 01–11 eTMF documents at Trial, Country, and per-Site levels; (2) missing scheduled Subject × Visit eCRFs; (3) blank required fields and pending SDV or PI signatures inside saved eCRFs; (4) expired or ≤90-day expiring IRB approvals, medical licenses, GCP certificates, and trial insurance; and (5) full 72-template catalog schema integrity—with 1-click remediation buttons and formula-safe CSV audit export.',
    relatedPath: '/docs/research-edc-etmf',
    relatedLabel: 'Gap Scanner API & Playbook',
  },
  {
    id: 'f54',
    category: 'ResearchTrials',
    question: 'How does OPES support 21 CFR Part 11 signatures, CRA Source Data Verification (SDV), and Regulatory Inspector Mode?',
    answer:
      'Every eCRF and eTMF record supports password-reauthenticated electronic signatures with explicit regulatory meaning (Author, CRA SDV, Principal Investigator Approval, QC Approval), immutable SHA-256 hash-chained audit trails with mandatory reason-for-change capture, and a dedicated Read-Only Inspector Mode for FDA, EMA, WHO, or Ministry of Health auditors.',
    relatedPath: '/research-suite',
    relatedLabel: 'View ICH-GCP & Part 11 Controls',
  },
  {
    id: 'f55',
    category: 'ResearchTrials',
    question: 'Can biostatisticians export CDISC ODM XML and SDTM datasets and enforce Database Hard-Lock?',
    answer:
      'Yes. Studies export one-click CDISC ODM 1.3.2 XML snapshots and formula-safe SDTM CSV datasets (DM, AE, VS, LB, EX, DS) sealed with SHA-256 dataset checksums. Study Database Hard-Lock programmatically verifies zero open data queries before sealing the trial database read-only.',
    relatedPath: '/docs/research-edc-etmf',
    relatedLabel: 'CDISC & Hard-Lock Specs',
  },
  {
    id: 'f56',
    category: 'ResearchTrials',
    question: 'How much does the OPES Research & Trials Suite cost compared to Medidata or Veeva Vault eTMF?',
    answer:
      'Legacy enterprise EDC and eTMF vendors routinely cost $1,500–$10,000+ per month with six-figure annual contracts. OPES Research & Trials Suite plans start at $299/month (179,000 XAF) for Academic Pilot, $799/month (479,000 XAF) for Multi-Site Trial Pro, and $1,799/month (1,079,000 XAF) for CRO & Ministry Enterprise—delivering 3×+ cost savings with offline PWA and 20-language clinical support included.',
    relatedPath: '/pricing',
    relatedLabel: 'Compare Research Suite Pricing',
  },
];

export const SITE_BRAND = 'OPES CDMS';
export const SITE_TAGLINE = 'Structured Clinical Forms & Hospital Document Management';
