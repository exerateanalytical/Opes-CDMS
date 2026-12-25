export interface PublicFaqItem {
  question: string;
  answer: string;
  category: 'Forms' | 'Verification' | 'Compliance' | 'Interoperability';
}

export const PUBLIC_FAQS: PublicFaqItem[] = [
  {
    category: 'Forms',
    question: 'What clinical and hospital forms are included in OPES CDMS?',
    answer:
      'OPES CDMS includes 1,299+ structured, print-ready templates spanning 29+ hospital departments — including Emergency triage forms, informed surgical consents, doctors’ progress notes, nursing care plans, medication orders, laboratory requisitions, operative reports, obstetric records, discharge summaries, certificates, prescriptions, and administrative SOPs.',
  },
  {
    category: 'Forms',
    question: 'Can clinicians print blank forms for pen-and-paper wards or fill them digitally?',
    answer:
      'Yes. Every template switches between a clean blank A4/A5 print sheet with writing lines and checkboxes, an interactive digital fill form, and a completed-document view that renders filled answers cleanly like an official signed hospital record.',
  },
  {
    category: 'Forms',
    question: 'Do filled forms still look like raw web inputs when saved or printed?',
    answer:
      'No. Finalized, locked, shared, and previewed completed forms render values on clean baseline rules with crisp printed checkmarks, formatted dates, flowing multi-line clinical prose, populated ledger rows, drawn ink signatures, and a QR verification code.',
  },
  {
    category: 'Verification',
    question: 'How does anyone verify if a printed clinical form or certificate is authentic?',
    answer:
      'Every printed document carries a unique QR code and verification identifier. Scanning the code or entering it on the public Verify page checks the live registry status (Finalized, Voided, or Addendum) and tamper-evident record hash without exposing confidential patient content.',
  },
  {
    category: 'Compliance',
    question: 'Which records governance and security standards does OPES CDMS support?',
    answer:
      'The platform supports role-based access control, document-level ACLs, immutable revision snapshots, SHA-256 hash-chained audit logs, X.509 digital signatures, legal holds with eDiscovery ZIP export, event-based retention schedules, four-eyes disposition review, MFA, Break-the-Glass emergency overrides, and dynamic viewer watermarks.',
  },
  {
    category: 'Interoperability',
    question: 'Can OPES CDMS exchange records with existing EHR or hospital systems?',
    answer:
      'Yes. Documents export to canonical JSON, HL7 FHIR R4 Bundles, CSV, and formatted PDF. Inbound HL7 v2 ADT/MDM parsing with MSA|AA acknowledgements and EMPI duplicate patient matching keep records synchronized across facilities.',
  },
  {
    category: 'Forms',
    question: 'How can patients request copies of their medical records?',
    answer:
      'Patients, legal guardians, or authorized representatives can submit and track Release of Information (ROI) requests directly through the public Patient Records Request portal at /roi-portal, where Medical Records officers review, redact PHI, and fulfill requests.',
  },
  {
    category: 'Interoperability',
    question: 'Does OPES CDMS work offline in clinics with intermittent internet?',
    answer:
      'Yes. Installed as a Progressive Web App (PWA), OPES CDMS caches the form workspace locally, supports offline drafting with IndexedDB queuing, and reconciles edits automatically once connectivity returns.',
  },
];

export const SITE_BRAND = 'OPES CDMS';
export const SITE_TAGLINE = 'Structured Clinical Forms & Hospital Document Management';
