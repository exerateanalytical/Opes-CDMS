import type {FormLanguageCode} from '../form-languages.ts';

export interface LocalizedFaqEntry {
  question: string;
  answer: string;
}

export const PUBLIC_FAQS_KEYS = ['f1', 'f2', 'f3', 'f4', 'f5', 'f6', 'f7', 'f8'] as const;
export type PublicFaqId = (typeof PUBLIC_FAQS_KEYS)[number];
export type PublicFaqPart<L extends FormLanguageCode> = Record<L, Record<PublicFaqId, LocalizedFaqEntry>>;

export const PUBLIC_FAQS_CATEGORIES: Record<PublicFaqId, 'Forms' | 'Verification' | 'Compliance' | 'Interoperability'> = {
  f1: 'Forms',
  f2: 'Forms',
  f3: 'Forms',
  f4: 'Verification',
  f5: 'Compliance',
  f6: 'Interoperability',
  f7: 'Forms',
  f8: 'Interoperability',
};

export const PUBLIC_FAQS_EN: Record<PublicFaqId, LocalizedFaqEntry> = {
  f1: {
    question: 'What clinical and hospital forms are included in OPES CDMS?',
    answer: 'OPES CDMS includes 1,446 structured, print-ready templates (1,358+ hospital forms plus 88 EDC/eTMF research templates) spanning 31 hospital, administrative, and clinical research departments — including Emergency triage forms, informed surgical consents, doctors’ progress notes, nursing care plans, medication orders, laboratory requisitions, operative reports, obstetric records, discharge summaries, certificates, prescriptions, and administrative SOPs.',
  },
  f2: {
    question: 'Can clinicians print blank forms for pen-and-paper wards or fill them digitally?',
    answer: 'Yes. Every template switches between a clean blank A4/A5 print sheet with writing lines and checkboxes, an interactive digital fill form, and a completed-document view that renders filled answers cleanly like an official signed hospital record.',
  },
  f3: {
    question: 'Do filled forms still look like raw web inputs when saved or printed?',
    answer: 'No. Finalized, locked, shared, and previewed completed forms render values on clean baseline rules with crisp printed checkmarks, formatted dates, flowing multi-line clinical prose, populated ledger rows, drawn ink signatures, and a QR verification code.',
  },
  f4: {
    question: 'How does anyone verify if a printed clinical form or certificate is authentic?',
    answer: 'Every printed document carries a unique QR code and verification identifier. Scanning the code or entering it on the public Verify page checks the live registry status (Finalized, Voided, or Addendum) and tamper-evident record hash without exposing confidential patient content.',
  },
  f5: {
    question: 'Which records governance and security standards does OPES CDMS support?',
    answer: 'The platform supports role-based access control, document-level ACLs, immutable revision snapshots, SHA-256 hash-chained audit logs, X.509 digital signatures, legal holds with eDiscovery ZIP export, event-based retention schedules, four-eyes disposition review, MFA, Break-the-Glass emergency overrides, and dynamic viewer watermarks.',
  },
  f6: {
    question: 'Can OPES CDMS exchange records with existing EHR or hospital systems?',
    answer: 'Yes. Documents export to canonical JSON, HL7 FHIR R4 Bundles, CSV, and formatted PDF. Inbound HL7 v2 ADT/MDM parsing with MSA|AA acknowledgements and EMPI duplicate patient matching keep records synchronized across facilities.',
  },
  f7: {
    question: 'How can patients request copies of their medical records?',
    answer: 'Patients, legal guardians, or authorized representatives can submit and track Release of Information (ROI) requests directly through the public Patient Records Request portal at /roi-portal, where Medical Records officers review, redact PHI, and fulfill requests.',
  },
  f8: {
    question: 'Does OPES CDMS work offline in clinics with intermittent internet?',
    answer: 'Yes. Installed as a Progressive Web App (PWA), OPES CDMS caches the form workspace locally, supports offline drafting with IndexedDB queuing, and reconciles edits automatically once connectivity returns.',
  },
};
