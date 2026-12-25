import type {SeedTemplate} from './catalog-data.ts';

export const OFFICIAL_REGISTER_TEMPLATES: SeedTemplate[] = [
  {
    code: 'NURS-REG-HOSP-01',
    title: "Registre d'Hospitalisation / Admission Register (24-Column Unified Landscape)",
    departmentCode: 'NURS',
    documentType: 'CHART',
    category: 'Inpatient Registers & Consultation Logs',
    currentVersion: '1.0',
    pageSize: 'LONG_3X',
    orientation: 'LANDSCAPE',
    description:
      'Official bilingual (FR/EN) Ministry of Public Health (MINSANTE) 24-column unified landscape hospitalization & consultation register. Combines Health Unit cover identification, Columns 1–13 (Admission & Patient ID), and Columns 14–24 continuation (Clinical Course, Discharge & Outcome) into one continuous form with red-ink date column, auto hospitalization-day calculation, daily exploitation totals, and bilingual filling instructions.',
    retentionYears: 15,
    requiresCosign: false,
    schemaJson: {
      hospitalBanner:
        'République du Cameroun (Paix - Travail - Patrie) · Ministère de la Santé Publique  |  Republic of Cameroon (Peace - Work - Fatherland) · Ministry of Public Health',
      footerNote:
        'Kept by the Ward Charge (Major) for daily exploitation. Transcribe daily totals in 3 copies before 10:00 AM (Director, Nursing Superintendent, Ward copy) & compile monthly into the Monthly Activity Report (MAR / RMA) for the District Health Service (DHS / SSD).',
      sections: [
        {
          id: 'cover_identification',
          title: 'Identification de la Formation Sanitaire / Health Unit & Register Cover',
          description:
            'Official cover identification matching the MINSANTE Registre d’Hospitalisation / Admission Register.',
          columns: 4,
          fields: [
            {
              key: 'regional_delegation',
              label: 'Délégation Régionale de la Santé Publique de / Regional Delegation of Public Health of',
              type: 'text',
              span: 2,
              placeholder: 'e.g., Centre / Littoral / North West',
            },
            {
              key: 'health_district',
              label: 'District de Santé de / Health District of',
              type: 'text',
              span: 2,
              placeholder: 'e.g., Biyem-Assi / Bamenda',
            },
            {
              key: 'health_area',
              label: 'Aire de Santé de / Health Area of',
              type: 'text',
              span: 2,
              placeholder: 'e.g., Melen / Mendong',
            },
            {
              key: 'health_unit_name',
              label: 'Nom de la Formation Sanitaire / Name of Health Unit',
              type: 'text',
              span: 2,
              required: true,
              placeholder: 'Name of Hospital / Health Center',
            },
            {
              key: 'facility_category',
              label: 'Catégorie / Type (CSI/IHC · CMA/MAC · CD/DC · CM/MO · CSMS/HCC · Autre/Other)',
              type: 'radio',
              span: 2,
              options: [
                'CSI / IHC',
                'CMA / MAC',
                'CD / DC',
                'CM / MO',
                'CSMS / HCC',
                'Autre / Other',
              ],
            },
            {
              key: 'facility_status',
              label: 'Statut / Status',
              type: 'radio',
              span: 2,
              options: [
                'Public / Public',
                'Para-public / Para-public',
                'Privé laïc / Lay private',
                'Privé confessionnel / Confessional private',
              ],
            },
            {
              key: 'opening_date',
              label: 'Période d’utilisation — Date de début / Opening Date',
              type: 'date',
              span: 1,
            },
            {
              key: 'closing_date',
              label: 'Période d’utilisation — Date de fin / Closing Date',
              type: 'date',
              span: 1,
            },
            {
              key: 'ward_service',
              label: 'Service / Ward',
              type: 'text',
              span: 1,
              placeholder: 'e.g., Inpatient Medical / Maternity / Surgery',
            },
            {
              key: 'register_volume',
              label: 'N° Registre / Register Volume',
              type: 'text',
              span: 1,
              placeholder: 'e.g., Vol. 2026-01',
            },
          ],
        },
        {
          id: 'unified_24col_register',
          title:
            "Registre d'Hospitalisation / Admission Register — Unified 24-Column Ledger (Cols 1–13 + Continuation Cols 14–24)",
          description:
            'Single unified landscape form: Columns 14–24 are the direct continuation of Columns 1–13 for the exact same patient row. Prints across aligned facing landscape sheets (Page 1: Cols 1–13, Continuation Page 2: Cols 14–24).',
          columns: 1,
          fields: [
            {
              key: 'admission_register_rows',
              label: '24-Column Hospitalization & Consultation Register Entries',
              type: 'admission_register_table',
              span: 1,
            },
          ],
        },
        {
          id: 'daily_exploitation_signoff',
          title: 'Exploitation Quotidienne & Visa / Daily Supervision & Monthly Report Sign-Off',
          description:
            'Daily sign-off by Ward Charge (Major) before 10:00 AM and review by Nursing Superintendent / Hospital Director.',
          columns: 4,
          fields: [
            {
              key: 'daily_copies_dispatched',
              label:
                'Daily 3-copy collection sheet transcribed before 10:00 AM (Director, Nursing Superintendent, Ward copy)',
              type: 'checkbox',
              span: 2,
            },
            {
              key: 'mar_rma_compiled',
              label:
                'Monthly summary compiled into Monthly Activity Report (MAR / RMA) for District Health Service (DHS / SSD)',
              type: 'checkbox',
              span: 2,
            },
            {
              key: 'improvement_suggestions',
              label:
                "Propositions d'amélioration & Observations Journalières / Quality Improvement Suggestions & Shift Notes",
              type: 'textarea',
              rows: 2,
              span: 4,
              placeholder:
                'Documented quality-of-care observations, stock alerts, referral follow-ups, or feedback from hierarchy...',
            },
            {
              key: 'ward_charge_sig',
              label: 'Visa du Major du Service / Ward Charge Daily Signature',
              type: 'signature',
              span: 2,
            },
            {
              key: 'supervisor_sig',
              label: 'Visa du Surveillant Général / Nursing Superintendent & Director Review',
              type: 'signature',
              span: 2,
            },
          ],
        },
      ],
    },
  },
  {
    code: 'NOTES-REG-CONS-01',
    title: "Registre de Consultation / Doctor's Consultation Notes Book (Long Landscape 3×/4× A4)",
    departmentCode: 'NOTES',
    documentType: 'NOTE',
    category: 'Consultation Registers & Doctors’ Notes Books',
    currentVersion: '1.0',
    pageSize: 'LONG_3X',
    orientation: 'LANDSCAPE',
    description:
      'Panoramic hospital Doctor’s Outpatient Consultation Register Book designed for 3×A4 (891 × 210 mm) and 4×A4 (1188 × 210 mm) long landscape books used on consultation desks. Displays both the live fillable/auto-fillable table and the unfilled 15-row printable book sheet across 18 structured bilingual columns (Date, Order, Case, Patient, Vitals, Chief Complaint, Clinical Exam Notes, Investigations, Findings, Diagnosis, Prescription, Disposition, and Attending Doctor).',
    retentionYears: 15,
    requiresCosign: false,
    schemaJson: {
      hospitalBanner:
        'Hospital Outpatient & General Medicine Desk Book · Long Landscape Register Format (3×A4 · 891 × 210 mm / 4×A4 · 1188 × 210 mm)',
      footerNote:
        'Official hospital Doctor’s Consultation Notes Book. Prints across continuous 3×A4 or 4×A4 landscape register sheets. Every entry is fillable manually or auto-filled from saved patient records.',
      sections: [
        {
          id: 'consultation_book_cover',
          title: 'Consultation Book Header & Clinic Desk Identification',
          description:
            'Clinic / Consultation Room metadata printed at the top of the long landscape doctor’s consultation register book.',
          columns: 4,
          fields: [
            {
              key: 'clinic_service',
              label: 'Service / Consultation Clinic',
              type: 'text',
              span: 1,
              required: true,
              placeholder: 'e.g., General Outpatient / Internal Medicine',
            },
            {
              key: 'consultation_room',
              label: 'Salle / Consultation Desk No.',
              type: 'text',
              span: 1,
              placeholder: 'e.g., Consultation Box 02',
            },
            {
              key: 'attending_doctor',
              label: 'Médecin Consultant / Lead Physician',
              type: 'text',
              span: 1,
              placeholder: 'e.g., Dr. K. Ndongo',
            },
            {
              key: 'book_volume',
              label: 'N° Registre / Book Volume & Period',
              type: 'text',
              span: 1,
              placeholder: 'e.g., Vol. 2026-Q4 (Long 3×A4)',
            },
          ],
        },
        {
          id: 'unified_consultation_book',
          title:
            "Registre de Consultation / Doctor's Consultation Notes Book — 18-Column Long Landscape Ledger (Filled + Unfilled)",
          description:
            'One continuous panoramic consultation book designed for 3×A4 (891 × 210 mm) and 4×A4 (1188 × 210 mm) long landscape books. Shows both Filled/Auto-Fillable rows and an Unfilled 15-row printable sheet.',
          columns: 1,
          fields: [
            {
              key: 'consultation_register_rows',
              label: "18-Column Doctor's Consultation Notes Book",
              type: 'consultation_register_table',
              span: 1,
            },
          ],
        },
        {
          id: 'consultation_shift_signoff',
          title: 'Daily Consultation Book Sign-Off & Clinic Handover',
          columns: 4,
          fields: [
            {
              key: 'shift_summary_notes',
              label: 'End-of-Clinic Notes, Notifiable Diseases & Stock Alerts',
              type: 'textarea',
              rows: 2,
              span: 4,
              placeholder:
                'Summarize epidemic-prone cases, urgent referrals, pharmacy stock-outs, or pending lab callbacks...',
            },
            {
              key: 'consulting_physician_sig',
              label: 'Signature du Médecin Consultant / Attending Physician',
              type: 'signature',
              span: 2,
            },
            {
              key: 'chief_medical_officer_sig',
              label: 'Visa du Médecin-Chef / Chief Medical Officer Review',
              type: 'signature',
              span: 2,
            },
          ],
        },
      ],
    },
  },
];
