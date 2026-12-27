export type HowToRole =
  | 'Clinicians'
  | 'Medical Records & HIM'
  | 'Hospital Admins'
  | 'IT & Interoperability';

export type HowToDifficulty = 'Quick Start' | 'Standard' | 'Enterprise';

export interface HowToStep {
  title: string;
  instruction: string;
  tip?: string;
}

export interface HowToGuide {
  slug: string;
  title: string;
  shortTitle: string;
  role: HowToRole;
  estimatedMinutes: number;
  difficulty: HowToDifficulty;
  summary: string;
  prerequisites: string[];
  steps: HowToStep[];
  relatedDocsPath: string;
  relatedDocsLabel: string;
  relatedDirectoryQuery?: string;
}

export const HOW_TO_ROLES: ReadonlyArray<HowToRole> = [
  'Clinicians',
  'Medical Records & HIM',
  'Hospital Admins',
  'IT & Interoperability',
];

export const HOW_TO_GUIDES: readonly HowToGuide[] = [
  {
    slug: 'fill-sign-lock-download-clinical-form',
    title: 'How to Fill, Preview, Sign, Lock & Download a Verified Clinical Form',
    shortTitle: 'Fill, Sign & Download Form',
    role: 'Clinicians',
    estimatedMinutes: 4,
    difficulty: 'Quick Start',
    summary:
      'Complete any clinical template gap-free with MPI patient auto-fill, live completeness tracking, clean print preview, digital signature, SHA-256 lock, and QR-verified PDF export.',
    prerequisites: [
      'Signed-in Clinician, Nurse, or Attending Physician workspace account',
      'Patient registered in Master Patient Index (optional—manual entry also supported)',
    ],
    steps: [
      {
        title: 'Select the Clinical Form from the Sidebar or Catalog',
        instruction:
          'Open the left sidebar, click Departments or Document Types to browse by specialty, or type the form title or code in the workspace search bar, then click Fill Form.',
        tip: 'Press "/" anywhere in the workspace to jump straight to instant form search.',
      },
      {
        title: 'Attach a Patient for 1-Click MPI Auto-Fill',
        instruction:
          'Choose the patient from the top Patient Bar. Full Name, MRN, Date of Birth, Sex, Phone, Blood Group, and Allergy Alerts populate automatically without overwriting text you already typed.',
      },
      {
        title: 'Complete Structured Sections & Monitor the Completeness Bar',
        instruction:
          'Enter vitals, examination findings, medication tables, or checklist responses. Watch the live Completeness Bar at the top of the editor confirm every required field is satisfied.',
        tip: 'Every keystroke auto-saves locally to IndexedDB and syncs to server drafts so nothing is lost during interruptions.',
      },
      {
        title: 'Switch to Clean Preview Mode for Patient Review',
        instruction:
          'Toggle Preview Mode to hide web input boxes and display the exact printed hospital layout so patients or co-signers can verify surgical consents or discharge instructions comfortably.',
      },
      {
        title: 'Capture High-DPI Signatures & Hospital Stamp',
        instruction:
          'Draw clinician and patient/witness signatures directly inside the signature pads using touchscreen, stylus, or mouse. Your hospital seal and header branding render automatically.',
      },
      {
        title: 'Finalize, Cryptographically Seal & Download Vector PDF',
        instruction:
          'Click Finalize & Lock to compute the immutable SHA-256 content hash and generate the public QR verification code. Click Download PDF or Print to produce a crisp ISO 216 hospital record.',
      },
    ],
    relatedDocsPath: '/docs/clinical-forms',
    relatedDocsLabel: 'Clinical Forms Reference',
    relatedDirectoryQuery: 'Discharge',
  },
  {
    slug: 'issue-secure-certificate-24-borders',
    title: 'How to Issue an Anti-Counterfeit Certificate with 24 ISO 216 Security Borders',
    shortTitle: 'Issue 24-Border Certificate',
    role: 'Clinicians',
    estimatedMinutes: 5,
    difficulty: 'Quick Start',
    summary:
      'Generate tamper-evident Medical Fitness, Birth, Cause of Death, Sick Leave, Immunization, and Residency Diploma certificates with precision-measured vector frames and QR verification.',
    prerequisites: [
      'Hospital Branding configured with official hospital name, logo, and primary/accent inks',
      'Authorized clinician or hospital records signatory account',
    ],
    steps: [
      {
        title: 'Open Any Hospital Certificate Template',
        instruction:
          'Filter Document Types by Certificates & Medical Reports in the left sidebar and open your required certificate (e.g., Medical Fitness Certificate, Birth Certificate, Sick Leave, or Cause of Death).',
      },
      {
        title: 'Review the Auto-Assigned Heritage Security Border',
        instruction:
          'OPES CDMS automatically assigns a distinct, precision-measured ISO 216 border matched to the certificate type (e.g., Sovereign Guilloché for Medical Fitness, Caduceus Heritage for Residency Diplomas).',
      },
      {
        title: 'Inspect or Switch Frames in the Border Frame (24) Picker',
        instruction:
          'Click Border Frame (24) in the editor toolbar to compare all 24 measured frames side-by-side. Toggle Corner Zoom to inspect the Ø 16.0 mm (A4) / Ø 11.8 mm (A5) corner medallions before selecting an override.',
        tip: 'Choose Reset to Auto-Match anytime to return to the recommended border for that certificate class.',
      },
      {
        title: 'Verify Safe Margin Clearance & Bilingual Overlay',
        instruction:
          'Confirm all patient details, ICD/clinical statements, dates, and optional Secondary Language subtitles sit cleanly inside the 26.0 mm (A4) / 21.0 mm (A5) protected inner safety zone.',
      },
      {
        title: 'Sign, Seal & Export 1200-DPI Vector PDF',
        instruction:
          'Apply the physician signature and click Finalize & Lock. Download the vector PDF containing the repeating 2.5–3.0 pt microprint security rail, hospital watermark, official stamp, and live QR verification block.',
      },
    ],
    relatedDocsPath: '/docs/certificate-security',
    relatedDocsLabel: '24 Certificate Borders Spec',
    relatedDirectoryQuery: 'Certificate',
  },
  {
    slug: 'resume-drafts-and-clone-previous-visits',
    title: 'How to Resume Half-Left Drafts & Clone Previous Patient Records Safely',
    shortTitle: 'Resume Drafts & Clone Visits',
    role: 'Clinicians',
    estimatedMinutes: 3,
    difficulty: 'Quick Start',
    summary:
      'Eliminate rework during busy ward rounds by picking up interrupted forms in one click and cloning prior visit baselines with automatic signature stripping.',
    prerequisites: [
      'At least one saved draft or finalized document in the patient or ward record list',
    ],
    steps: [
      {
        title: 'Locate Unfinished Work in the Resume Half-Left Work Strip',
        instruction:
          'On the main workspace dashboard, check the Resume Half-Left Work panel showing every in-progress draft with patient name, form title, completion progress, and last-edited timestamp.',
      },
      {
        title: 'Restore Exact Draft State in One Click',
        instruction:
          'Click Continue Draft to reopen the form with every text field, checkbox, vital sign row, and table entry intact—even if your browser tab closed unexpectedly.',
      },
      {
        title: 'Clone a Previous Visit for Repeat Follow-Up Care',
        instruction:
          'Open the Saved Documents table or Patient Chart Drawer, locate a prior finalized consultation, prescription, or progress note, and click Clone.',
      },
      {
        title: 'Verify Automatic Stripping of Prior Signatures & Locks',
        instruction:
          'Confirm the cloned draft retains patient demographics and baseline history while automatically clearing previous signatures, verification codes, content hashes, and lock timestamps.',
        tip: 'Always update the encounter date, current vitals, and assessment before signing the cloned record.',
      },
      {
        title: 'Finalize as a Distinct New Clinical Encounter',
        instruction:
          'Sign and lock the updated note to generate a brand-new unique document ID, SHA-256 fingerprint, and QR code linked cleanly to the patient chart.',
      },
    ],
    relatedDocsPath: '/docs/clinical-forms',
    relatedDocsLabel: 'Drafts & Cloning Architecture',
  },
  {
    slug: 'verify-printed-document-qr-code',
    title: 'How to Verify a Printed Hospital Certificate or Clinical Record via QR Code',
    shortTitle: 'Verify Printed QR Document',
    role: 'Medical Records & HIM',
    estimatedMinutes: 2,
    difficulty: 'Quick Start',
    summary:
      'Allow embassies, employers, insurers, courts, and receiving hospitals to authenticate any printed OPES CDMS document in seconds without exposing private PHI.',
    prerequisites: [
      'A finalized printed or PDF document carrying an OPES CDMS QR code or Verification Code',
      'Any smartphone camera or browser with internet access (no login required)',
    ],
    steps: [
      {
        title: 'Scan the QR Code Printed on the Document Footer',
        instruction:
          'Point any smartphone camera at the QR block printed near the signature footer and tap the verification link, or navigate manually to /verify.',
      },
      {
        title: 'Confirm Verification Code Match',
        instruction:
          'If typing manually, enter the alphanumeric Verification Code (e.g., OPES-CERT-9F42A8) printed directly beneath the QR code and click Verify Authenticity.',
      },
      {
        title: 'Inspect the Live Cryptographic Status Banner',
        instruction:
          'Check that the status reads VALID & FINALIZED. If the hospital later revoked the certificate, the portal prominently displays VOIDED along with the revocation timestamp.',
      },
      {
        title: 'Cross-Check Issuing Hospital, Signatory & SHA-256 Hash',
        instruction:
          'Compare the hospital name, document title, issuing timestamp, signing clinician, and truncated SHA-256 hash against the physical paper in hand.',
        tip: 'By HIPAA/GDPR design, clinical diagnoses and sensitive medical notes are intentionally withheld from public QR verification screens.',
      },
    ],
    relatedDocsPath: '/docs/qr-verification',
    relatedDocsLabel: 'QR Verification & Sealing Spec',
  },
  {
    slug: 'suggest-new-forms-or-fields-without-duplicates',
    title: 'How Doctors & Nurses Suggest New Forms or Field Improvements (Duplicate-Protected)',
    shortTitle: 'Suggest New Forms or Fields',
    role: 'Clinicians',
    estimatedMinutes: 4,
    difficulty: 'Quick Start',
    summary:
      'Empower frontline clinicians to propose missing specialty forms or add fields to existing templates while preventing duplicate catalog sprawl.',
    prerequisites: [
      'Signed-in hospital staff account',
    ],
    steps: [
      {
        title: 'Open the Suggest Form / Field Request Dialog',
        instruction:
          'Click Suggest Form / Field from the workspace header or inside any open clinical form editor toolbar.',
      },
      {
        title: 'Choose New Form Proposal or Existing Form Improvement',
        instruction:
          'Select Improve Existing Form to request additional fields, options, or sections on an active template, or select Propose New Form for a clinical document not yet in the catalog.',
      },
      {
        title: 'Review Automatic Duplicate Detection Matches',
        instruction:
          'As you type a proposed form title, the duplicate engine scans all 1,323+ active templates in real time. If an equivalent template already exists, new-form submission is blocked and direct buttons let you Open Existing Form or Switch to Field Improvement.',
      },
      {
        title: 'Specify Clinical Justification, Department & Proposed Fields',
        instruction:
          'List the exact field labels, data types (text, checkbox, vitals, signature), and regulatory or workflow justification so the HIM committee can review quickly.',
      },
      {
        title: 'Track Approval & Rollout Status',
        instruction:
          'Submit the request to notify Hospital Admins and HIM Form Stewards. Once approved in Form Studio, the updated schema publishes instantaneously across all wards with version tracking.',
      },
    ],
    relatedDocsPath: '/docs/form-studio-schema',
    relatedDocsLabel: 'Form Studio & Schema Spec',
  },
  {
    slug: 'print-blank-downtime-hospital-forms',
    title: 'How to Print Crisp Blank Hospital Forms & Downtime Packs (A4, A5 & Long Books)',
    shortTitle: 'Print Blank Downtime Forms',
    role: 'Medical Records & HIM',
    estimatedMinutes: 3,
    difficulty: 'Quick Start',
    summary:
      'Generate crisp pen-and-paper clinical sheets with handwriting baselines, checkboxes, hospital headers, and wide-format ward registers for power outages or offline clinics.',
    prerequisites: [
      'A4 or A5 printer (or A3/wide-format printer for 3×A4 / 4×A4 HMIS registers)',
    ],
    steps: [
      {
        title: 'Open the Target Template in Blank Print Copy Mode',
        instruction:
          'From either the public Clinical Forms Directory or the authenticated Workspace, open any form and select Blank Print Copy.',
      },
      {
        title: 'Confirm Paper Size, Orientation & Language Overlay',
        instruction:
          'Verify whether the form targets ISO A4 Portrait, A5 Half-Sheet (ideal for prescriptions and lab slips), or 3×A4/4×A4 Landscape Registers. Optionally toggle a second language for bilingual ward pads.',
      },
      {
        title: 'Verify Your Hospital Header & Watermark Settings',
        instruction:
          'Inside the workspace, confirm your hospital logo, address, and form version code appear cleanly at the top margin with sufficient writing line height for clinicians.',
      },
      {
        title: 'Export Vector PDF or Print at 100% Scale',
        instruction:
          'Click Download Blank PDF or Print. In your OS print dialog, select Scale: 100% (Actual Size) and disable Browser Headers & Footers so millimeter margins stay exact.',
        tip: 'Print a quarterly Downtime Binder containing Emergency Triage, Admission, Medication Administration, and Consent sheets for every nursing station.',
      },
    ],
    relatedDocsPath: '/docs/print-paper-registers',
    relatedDocsLabel: 'ISO 216 Paper & Register Specs',
  },
  {
    slug: 'configure-hospital-branding-watermark-stamp',
    title: 'How to Configure Hospital Branding, Official Stamp, Watermark & Ink Colors',
    shortTitle: 'Configure Hospital Branding',
    role: 'Hospital Admins',
    estimatedMinutes: 5,
    difficulty: 'Quick Start',
    summary:
      'Apply your institution’s identity—logo crest, dedicated certificate logo, customizable Hospital Seal Studio stamp, primary and accent colors, address block, and security watermark—automatically across all 1,323+ forms and certificates.',
    prerequisites: [
      'Hospital Admin or Super Admin role',
      'High-resolution PNG/SVG hospital logo and optional custom crest artwork',
    ],
    steps: [
      {
        title: 'Navigate to Hospital Branding in Workspace Settings',
        instruction:
          'Sign in as a Hospital Admin and open Branding & Identity from the workspace navigation menu. Pick your campus profile when managing multiple hospital branches.',
      },
      {
        title: 'Enter Institutional Header & Accreditation Details',
        instruction:
          'Set the Official Hospital Name, Campus Subtitle, Physical Address, Phone, Email, Website, and Ministry/Accreditation License Number.',
      },
      {
        title: 'Upload Your Hospital Logo & Design Your Official Seal',
        instruction:
          'Upload a crisp transparent PNG/SVG logo plus an optional dedicated Certificate Crest. Use the Hospital Seal Studio to pick from 10 pre-designed seals, customize curved lettering, motto, license line, and ink palette.',
      },
      {
        title: 'Select Primary & Accent Ink Palette',
        instruction:
          'Pick your institutional Primary Ink (e.g., Navy #0F2942) and Accent Ink (e.g., Clinical Teal #0D8A72). Both inks theme your headers, Hospital Seal Studio stamp, and clean PDF letterheads.',
        tip: 'Keep dark, high-contrast primary inks so black-and-white laser printers still produce crisp seals and typography.',
      },
      {
        title: 'Set Watermark Opacity & Default Paper Size',
        instruction:
          'Choose subtle security watermark opacity (recommended 5%–8%) and select your regional default paper size (ISO A4 or A5), then click Save Branding to update every template immediately.',
      },
    ],
    relatedDocsPath: '/docs/getting-started',
    relatedDocsLabel: 'Campus Setup Documentation',
  },
  {
    slug: 'setup-bilingual-20-language-clinical-forms',
    title: 'How to Set Up 20-Language & Bilingual Dual-Language Clinical Forms (Including RTL)',
    shortTitle: '20-Language & Bilingual Setup',
    role: 'Clinicians',
    estimatedMinutes: 3,
    difficulty: 'Quick Start',
    summary:
      'Deliver culturally accessible informed consents and discharge instructions in 20 languages—including native Arabic, Hebrew, and Urdu RTL mirroring—without duplicating templates.',
    prerequisites: [
      'Any public directory view or signed-in clinical workspace session',
    ],
    steps: [
      {
        title: 'Open the Language Pair Picker in the Header or Editor',
        instruction:
          'Click the Language selector button in the top navigation bar or inside the clinical form editor toolbar.',
      },
      {
        title: 'Choose the Primary Documentation Language',
        instruction:
          'Pick from 20 supported languages including English, French, Spanish, Arabic, Portuguese, Swahili, Hausa, Yoruba, Igbo, Hindi, Chinese, German, Hebrew, Urdu, and more.',
      },
      {
        title: 'Enable Optional Secondary Language Overlay for Patients',
        instruction:
          'Select a Secondary Language (for example, English primary + Arabic or French secondary) so every section title, field label, and consent statement renders bilingually side-by-side.',
      },
      {
        title: 'Verify RTL Layout & LTR Clinical Data Preservation',
        instruction:
          'When Arabic, Hebrew, or Urdu is active, confirm navigation and headings mirror naturally right-to-left while MRNs, lab values, dosages, verification hashes, and dates stay crisp left-to-right.',
      },
      {
        title: 'Download or Print the Bilingual Verified PDF',
        instruction:
          'Export the finalized PDF—both languages preserve cleanly inside the vector output so patients take home discharge instructions they truly understand.',
      },
    ],
    relatedDocsPath: '/docs/offline-bedside',
    relatedDocsLabel: '20 Languages & RTL Reference',
  },
  {
    slug: 'create-patient-pre-visit-qr-intake-links',
    title: 'How to Create & Share Patient Pre-Visit QR Intake Links',
    shortTitle: 'Patient QR Intake Links',
    role: 'Medical Records & HIM',
    estimatedMinutes: 4,
    difficulty: 'Standard',
    summary:
      'Cut waiting-room bottlenecks by letting patients complete registration, medical history, and pre-operative questionnaires on their own phones before seeing the doctor.',
    prerequisites: [
      'Signed-in Reception, Nurse, or Clinician account',
    ],
    steps: [
      {
        title: 'Open the Intake Form Template in the Workspace',
        instruction:
          'Select an outpatient registration, antenatal history, allergy screening, or pre-anesthesia questionnaire template.',
      },
      {
        title: 'Generate a Scoped Patient Intake Link & QR Code',
        instruction:
          'Click Share Patient Intake Link in the editor toolbar, optionally bind an appointment reference or expiry window, and generate the one-time token URL and scannable QR code.',
      },
      {
        title: 'Deliver via Reception QR Display, SMS, or WhatsApp',
        instruction:
          'Let walk-in patients scan the QR code from a reception screen or send the HTTPS intake link before their scheduled clinic visit.',
      },
      {
        title: 'Review Submitted Answers Inside the Clinician Queue',
        instruction:
          'Once the patient submits, the completed responses appear in your workspace Intake Queue clearly marked as Patient-Submitted.',
      },
      {
        title: 'Verify Clinically, Co-Sign & Commit to the Medical Chart',
        instruction:
          'Review allergies and medications with the patient in the exam room, add clinical observations, and finalize to lock the official record into the patient’s permanent chart.',
      },
    ],
    relatedDocsPath: '/docs/clinical-forms',
    relatedDocsLabel: 'Intake & Charting Workflows',
  },
  {
    slug: 'export-hl7-fhir-erp-accounting',
    title: 'How to Export Clinical Records to HL7 FHIR R4, HL7 v2.5.1 & ERP Accounting CSV',
    shortTitle: 'Export HL7, FHIR & ERP CSV',
    role: 'IT & Interoperability',
    estimatedMinutes: 6,
    difficulty: 'Enterprise',
    summary:
      'Connect OPES CDMS to your hospital EHR, LIS, RIS, DHIS2, SAP, Odoo, or QuickBooks systems using standards-compliant FHIR R4 Bundles, HL7 v2.5.1 messages, and RFC 4180 CSV.',
    prerequisites: [
      'Hospital Admin, HIM Officer, or IT Integration role',
      'At least one finalized clinical document or procurement/billing form',
    ],
    steps: [
      {
        title: 'Open the Interoperability Export Panel on Any Finalized Record',
        instruction:
          'Open a finalized clinical record (such as a Discharge Summary or Lab Report) and click Export / Interop in the top action bar.',
      },
      {
        title: 'Export HL7 FHIR R4 JSON Bundle',
        instruction:
          'Choose FHIR R4 Bundle to download or push Patient, Encounter, Composition, and DocumentReference resources mapped with LOINC document codes and SHA-256 PDF integrity hashes.',
      },
      {
        title: 'Generate Legacy HL7 v2.5.1 Pipe-Delimited Messages',
        instruction:
          'Select HL7 v2.5.1 for hospital interface engines (Mirth Connect / Rhapsody) supporting ADT^A01 admission updates, ORU^R01 observations, and MDM^T02 document notifications.',
      },
      {
        title: 'Export ERP Financial & Procurement CSV/JSON',
        instruction:
          'For pharmacy requisitions, billing invoices, and supply purchase orders, choose ERP CSV (RFC 4180) to import clean line-item tables into SAP, Odoo, Tally, or QuickBooks.',
      },
      {
        title: 'Configure Automated HMAC-Signed Webhooks (Optional)',
        instruction:
          'Register an HTTPS webhook endpoint in Admin Integrations so every document.finalized or document.voided event dispatches automatically with X-OPES-Signature HMAC-SHA256 verification.',
      },
    ],
    relatedDocsPath: '/docs/interoperability',
    relatedDocsLabel: 'HL7, FHIR & Webhook Reference',
  },
  {
    slug: 'issue-addendum-or-void-signed-record',
    title: 'How to Issue a Legal Addendum or Void a Finalized Signed Record',
    shortTitle: 'Addendum or Void a Record',
    role: 'Clinicians',
    estimatedMinutes: 3,
    difficulty: 'Standard',
    summary:
      'Correct charting mistakes or revoke an erroneously issued certificate while preserving 100% medico-legal immutability and audit lineage.',
    prerequisites: [
      'Finalized (locked) document in the hospital workspace',
      'Original signing clinician, Attending Physician, or HIM Administrator role',
    ],
    steps: [
      {
        title: 'Understand Why Locked Records Cannot Be Silently Overwritten',
        instruction:
          'Once a document is finalized, its SHA-256 fingerprint is sealed permanently. Never attempt to delete a signed medical record; instead use Addendum (for additions/clarifications) or Void (for erroneous records).',
      },
      {
        title: 'Create a Linked Clinical Addendum for Late Entries',
        instruction:
          'Open the locked document, click Issue Addendum, type the clarifying clinical note or updated lab interpretation, sign it, and finalize. Both parent and addendum remain permanently cross-linked.',
      },
      {
        title: 'Void an Erroneous Record or Revoke a Certificate',
        instruction:
          'If a document was filed under the wrong patient MRN or a certificate must be revoked, click Void Record and enter a mandatory medico-legal reason.',
      },
      {
        title: 'Confirm Diagonal VOID Watermark & Public QR Update',
        instruction:
          'Verify that re-printing the voided document displays a bold diagonal VOID watermark across every page and that scanning its QR code at /verify immediately alerts external verifiers that the record is VOIDED.',
      },
    ],
    relatedDocsPath: '/docs/qr-verification',
    relatedDocsLabel: 'Immutability & Sealing Rules',
  },
  {
    slug: 'manage-physical-barcodes-and-zonal-ocr-vault',
    title: 'How to Track Physical Chart Barcodes & Index Scanned PDFs with Zonal OCR',
    shortTitle: 'Paper Barcodes & Zonal OCR',
    role: 'Medical Records & HIM',
    estimatedMinutes: 7,
    difficulty: 'Standard',
    summary:
      'Bridge legacy paper chart rooms and searchable digital archives by assigning barcode custody locations and ingesting external referral PDFs via Zonal OCR.',
    prerequisites: [
      'Records Officer or Hospital Admin role',
      'Enterprise DMS module enabled in workspace',
    ],
    steps: [
      {
        title: 'Register Physical Shelves, Archival Boxes & Chart Folders',
        instruction:
          'Open the Enterprise DMS Vault tab and define your physical storage hierarchy (Building → Room → Shelf → Box) to generate printable custody barcodes.',
      },
      {
        title: 'Log Physical Chart Check-Out & Check-In Custody',
        instruction:
          'When a clinic requests a legacy paper chart, scan its barcode to log the borrowing clinician, ward destination, and expected return date with full audit history.',
      },
      {
        title: 'Upload External Referral Letters, Scans & Lab PDFs',
        instruction:
          'Drag-and-drop scanned PDFs or images into the Vault Ingest queue, select the target Patient MRN and Department, and trigger automated Zonal OCR extraction.',
      },
      {
        title: 'Verify Extracted Metadata & Full-Text Index',
        instruction:
          'Review OCR-extracted dates, patient identifiers, and clinical text, confirm the SHA-256 file checksum, and save so the scanned PDF becomes instantly searchable alongside native digital forms.',
      },
    ],
    relatedDocsPath: '/docs/enterprise-dms',
    relatedDocsLabel: 'Enterprise DMS Architecture',
  },
  {
    slug: 'legal-holds-and-four-eyes-destruction',
    title: 'How to Apply Litigation Legal Holds & Execute 4-Eyes Archival Destruction',
    shortTitle: 'Legal Holds & 4-Eyes Disposal',
    role: 'Medical Records & HIM',
    estimatedMinutes: 6,
    difficulty: 'Enterprise',
    summary:
      'Enforce ISO 15489 retention schedules, freeze records during medico-legal inquiries, and require dual independent officer approval before permanent archival disposal.',
    prerequisites: [
      'Two distinct authorized staff accounts (HIM Records Officer + Compliance/Legal Approver)',
    ],
    steps: [
      {
        title: 'Review Automated Statutory Retention Schedules',
        instruction:
          'Open DMS Governance → Retention Queue to view documents grouped by statutory retention policy (7–10 years adult, 21+ years pediatric/obstetric, permanent vital registries).',
      },
      {
        title: 'Place an Instant Legal Hold on Litigated or Audited Charts',
        instruction:
          'Search for the patient dossier or specific document, click Apply Legal Hold, enter the case reference number and legal rationale, and activate. Held records are cryptographically immune from disposal.',
      },
      {
        title: 'Initiate a 4-Eyes Destruction Batch for Eligible Expired Records',
        instruction:
          'Select expired records with zero active Legal Holds and click Request Destruction Approval. The system records Officer #1 as the Initiator.',
      },
      {
        title: 'Complete Independent Second-Officer Sign-Off',
        instruction:
          'A second distinct authorized officer (Officer #2) signs in, audits the batch list, and enters MFA/PIN approval. Self-approval by the initiating officer is blocked at the API level.',
      },
      {
        title: 'Archive the Permanent Certificate of Destruction',
        instruction:
          'Once purged, download and file the immutable non-PHI Certificate of Destruction documenting record counts, retention policy basis, both approving officers, and UTC completion timestamp.',
      },
    ],
    relatedDocsPath: '/docs/enterprise-dms',
    relatedDocsLabel: 'Retention & Legal Hold Spec',
  },
  {
    slug: 'chart-offline-and-sync-safely',
    title: 'How to Chart Offline During Hospital Network Outages & Sync Safely',
    shortTitle: 'Chart Offline & Sync Safely',
    role: 'Clinicians',
    estimatedMinutes: 4,
    difficulty: 'Standard',
    summary:
      'Maintain uninterrupted bedside documentation across ward Wi-Fi dead zones, rural outreach clinics, and ISP outages with IndexedDB persistence and conflict-safe reconnect sync.',
    prerequisites: [
      'Clinician signed in at least once on the device so master templates hydrate locally',
    ],
    steps: [
      {
        title: 'Confirm Offline Hydration Before Outreach or Rounds',
        instruction:
          'Sign into OPES CDMS while connected to hospital Wi-Fi. Master templates, departments, branding, and recent patient records automatically cache inside encrypted browser-local IndexedDB.',
      },
      {
        title: 'Open, Fill & Save Forms Normally Without Internet',
        instruction:
          'When connectivity drops, continue opening forms, selecting cached patients, recording vitals, and clicking Save Draft. All mutations queue sequentially in the local Outbox.',
      },
      {
        title: 'Print or Export Local Vector PDFs Even While Offline',
        instruction:
          'Because the jsPDF vector engine, hospital branding, and Seal Studio stamps execute locally in the browser, clinicians can still generate and print clean, responsive PDFs on local Wi-Fi/USB printers during ISP outages.',
      },
      {
        title: 'Reconnect & Verify Automatic Background Sync',
        instruction:
          'When network access returns, OPES CDMS flushes the offline queue automatically to Cloud SQL PostgreSQL. If a colleague edited the same draft simultaneously, resolve the clear side-by-side diff prompt so zero clinical data is overwritten silently.',
      },
    ],
    relatedDocsPath: '/docs/offline-bedside',
    relatedDocsLabel: 'Offline Resilience Reference',
  },
  {
    slug: 'onboard-multi-tenant-hospital-campus',
    title: 'How to Onboard a New Hospital Campus or Multi-Branch Clinic Network',
    shortTitle: 'Onboard Multi-Campus Hospital',
    role: 'Hospital Admins',
    estimatedMinutes: 10,
    difficulty: 'Enterprise',
    summary:
      'Provision an isolated hospital tenant with custom branding, department structure, RBAC staff rosters, Ward PINs, TOTP MFA, and verified PostgreSQL persistence.',
    prerequisites: [
      'Hospital Administrator or Super Admin privileges',
      'Staff roster CSV or list of initial clinician emails and roles',
    ],
    steps: [
      {
        title: 'Create the Isolated Campus Tenant via Get Started or Admin Console',
        instruction:
          'Launch a new tenant workspace from /get-started or the Super Admin console. Every tenant receives an isolated tenant_id enforced across all Cloud SQL queries and API routes.',
      },
      {
        title: 'Apply Institutional Branding, Stamp & Default Language',
        instruction:
          'Configure hospital name, logo, accent palette, official stamp, watermark opacity, default ISO paper size (A4/A5), and regional default language pair.',
      },
      {
        title: 'Provision Staff Accounts with Least-Privilege RBAC Roles',
        instruction:
          'Add Admin, Attending Physician, Clinician/Nurse, Records Officer, and Auditor accounts. Enable TOTP MFA for Administrators and configure rapid Ward PINs for shared bedside tablets.',
      },
      {
        title: 'Seed Initial Patients & Activate Priority Department Templates',
        instruction:
          'Import or register baseline MPI records and bookmark the facility’s top 15 daily forms (OPD, Triage, Admission, Prescriptions, Certificates, Discharge) for fast ward onboarding.',
      },
      {
        title: 'Run a Live End-to-End Dry Run (Fill → Sign → Print → QR Verify)',
        instruction:
          'Complete one test Medical Fitness Certificate, download the PDF, scan its QR code from a mobile phone, and confirm the hash-chained Audit Ledger logs every step cleanly.',
      },
    ],
    relatedDocsPath: '/docs/getting-started',
    relatedDocsLabel: 'Multi-Campus Onboarding Spec',
  },
  {
    slug: 'bulk-export-patient-charts-zip',
    title: 'How to Bulk Export a Complete Patient Chart Bundle (ZIP) for Referrals or ROI',
    shortTitle: 'Bulk Export Patient Chart ZIP',
    role: 'Medical Records & HIM',
    estimatedMinutes: 4,
    difficulty: 'Standard',
    summary:
      'Assemble every finalized clinical form, certificate, addendum, and scanned vault attachment for a patient into one ordered, SHA-256-verified referral or ROI ZIP archive.',
    prerequisites: [
      'Records Officer, Attending Physician, or Hospital Admin role',
      'Patient record with finalized documents in the workspace',
    ],
    steps: [
      {
        title: 'Open the Patient Master Chart in the Workspace',
        instruction:
          'Navigate to Patients, search by MRN, full name, or phone number, and open the patient’s longitudinal clinical timeline.',
      },
      {
        title: 'Filter Documents by Date Range, Department, or Status',
        instruction:
          'Narrow the chart to a specific admission episode or select All Finalized Records. Optionally exclude voided drafts or include attached Enterprise DMS scans.',
      },
      {
        title: 'Generate the Ordered Chart ZIP Bundle',
        instruction:
          'Click Bulk Export Chart (ZIP). OPES CDMS compiles each finalized vector PDF with chronological filenames alongside a JSON manifest listing document IDs, signatories, and SHA-256 hashes.',
      },
      {
        title: 'Log Release of Information (ROI) & Audit Trail',
        instruction:
          'If fulfilling a /roi-portal patient request or tertiary hospital referral, link the export to the ROI ticket so the hash-chained audit ledger records who released the bundle and when.',
      },
    ],
    relatedDocsPath: '/docs/enterprise-dms',
    relatedDocsLabel: 'DMS Export & ROI Governance',
  },
];
