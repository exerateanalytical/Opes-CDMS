import type {DocumentInstance, PatientRecord} from './types.ts';
import {
  computeMinsanteAgeFromDob,
  formatTodayDdMmYyyy,
  normalizeMinsanteSex,
} from './admission-register.ts';

export interface ConsultationRegisterRow {
  col1Date: string;
  col2Order: string;
  col3Case: string;
  col4Name: string;
  col5Sex: string;
  col6Age: string;
  col7Mrn: string;
  col8Residence: string;
  col9Contact: string;
  col10Vitals: string;
  col11Complaint: string;
  col12ClinicalNotes: string;
  col13Investigations: string;
  col14Findings: string;
  col15Diagnosis: string;
  col16Treatment: string;
  col17Disposition: string;
  col18DoctorNotes: string;
}

export interface ConsultationColumnSpec {
  colNum: number;
  key: keyof ConsultationRegisterRow;
  frLabel: string;
  enLabel: string;
  subLines?: string[];
  headerOrientation: 'vertical' | 'horizontal' | 'horizontal_with_vertical_sub';
  minWidthPx: number;
  pdfWeight: number;
  isRedDate?: boolean;
  isDateSlash?: boolean;
  inputKind: 'text' | 'textarea' | 'select' | 'code';
  options?: Array<{value: string; label: string}>;
  placeholder: string;
}

export const CONSULTATION_ROWS_PER_PAGE = 15;

export const CONSULTATION_DISPOSITION_OPTIONS = [
  {value: 'Domicile / Home', label: 'Domicile / Home'},
  {value: 'Hospitalisé / Admitted', label: 'Hospitalisé / Admitted'},
  {value: 'Mise en Obs. / Short Stay', label: 'Mise en Obs. / Short Stay'},
  {value: 'Référé / Referred', label: 'Référé / Referred'},
  {value: 'RDV / Follow-Up', label: 'RDV / Follow-Up'},
  {value: 'Décédé / Died', label: 'Décédé / Died'},
];

export const CONSULTATION_REGISTER_COLUMNS: ConsultationColumnSpec[] = [
  {
    colNum: 1,
    key: 'col1Date',
    frLabel: 'Date',
    enLabel: 'Date',
    headerOrientation: 'horizontal',
    minWidthPx: 86,
    pdfWeight: 4.4,
    isRedDate: true,
    isDateSlash: true,
    inputKind: 'text',
    placeholder: 'dd/mm/yyyy',
  },
  {
    colNum: 2,
    key: 'col2Order',
    frLabel: "N° d'ordre",
    enLabel: 'Order No.',
    headerOrientation: 'vertical',
    minWidthPx: 44,
    pdfWeight: 2.2,
    inputKind: 'code',
    placeholder: '1',
  },
  {
    colNum: 3,
    key: 'col3Case',
    frLabel: 'Cas',
    enLabel: 'Case',
    subLines: ['1- Nouv./New', '2- Anc./Old'],
    headerOrientation: 'horizontal_with_vertical_sub',
    minWidthPx: 50,
    pdfWeight: 2.5,
    inputKind: 'select',
    options: [
      {value: '1', label: '1 · New Case / Nouveau'},
      {value: '2', label: '2 · Old / Follow-Up'},
    ],
    placeholder: '1 / 2',
  },
  {
    colNum: 4,
    key: 'col4Name',
    frLabel: 'Noms et Prénoms',
    enLabel: 'Full Name',
    headerOrientation: 'horizontal',
    minWidthPx: 180,
    pdfWeight: 9.0,
    inputKind: 'text',
    placeholder: 'Type name or pick saved patient…',
  },
  {
    colNum: 5,
    key: 'col5Sex',
    frLabel: 'Sexe',
    enLabel: 'Sex',
    subLines: ['M/F'],
    headerOrientation: 'vertical',
    minWidthPx: 42,
    pdfWeight: 2.0,
    inputKind: 'select',
    options: [
      {value: 'M', label: 'M · Male'},
      {value: 'F', label: 'F · Female'},
    ],
    placeholder: 'M/F',
  },
  {
    colNum: 6,
    key: 'col6Age',
    frLabel: 'Âge',
    enLabel: 'Age',
    subLines: ['(ans/mois)'],
    headerOrientation: 'vertical',
    minWidthPx: 56,
    pdfWeight: 2.8,
    inputKind: 'text',
    placeholder: '34 yrs',
  },
  {
    colNum: 7,
    key: 'col7Mrn',
    frLabel: 'Code / MRN',
    enLabel: 'Patient ID',
    headerOrientation: 'vertical',
    minWidthPx: 92,
    pdfWeight: 4.5,
    inputKind: 'code',
    placeholder: 'MRN-001',
  },
  {
    colNum: 8,
    key: 'col8Residence',
    frLabel: 'Quartier / Résidence',
    enLabel: 'Residence',
    headerOrientation: 'horizontal',
    minWidthPx: 105,
    pdfWeight: 5.0,
    inputKind: 'text',
    placeholder: 'Neighborhood / Village',
  },
  {
    colNum: 9,
    key: 'col9Contact',
    frLabel: 'Téléphone',
    enLabel: 'Contact',
    headerOrientation: 'horizontal',
    minWidthPx: 100,
    pdfWeight: 4.8,
    inputKind: 'text',
    placeholder: '677 00 00 00',
  },
  {
    colNum: 10,
    key: 'col10Vitals',
    frLabel: 'Constantes',
    enLabel: 'Vitals (BP · T° · HR · Wt · SpO₂)',
    headerOrientation: 'horizontal',
    minWidthPx: 155,
    pdfWeight: 7.4,
    inputKind: 'text',
    placeholder: 'BP 120/80 · T 37.2°C · HR 78 · 68kg',
  },
  {
    colNum: 11,
    key: 'col11Complaint',
    frLabel: 'Motif de Consultation',
    enLabel: 'Chief Complaint & Symptoms',
    headerOrientation: 'horizontal',
    minWidthPx: 195,
    pdfWeight: 9.2,
    inputKind: 'textarea',
    placeholder: 'Fever ×3d, headache, chills, nausea…',
  },
  {
    colNum: 12,
    key: 'col12ClinicalNotes',
    frLabel: 'Antécédents & Examen Clinique',
    enLabel: "Doctor's Consultation Notes, PMH & Exam",
    headerOrientation: 'horizontal',
    minWidthPx: 290,
    pdfWeight: 14.0,
    inputKind: 'textarea',
    placeholder: 'History, allergies, chest/abdomen/neuro exam findings…',
  },
  {
    colNum: 13,
    key: 'col13Investigations',
    frLabel: 'Examens Demandés',
    enLabel: 'Labs & Imaging Ordered',
    headerOrientation: 'horizontal',
    minWidthPx: 155,
    pdfWeight: 7.2,
    inputKind: 'text',
    placeholder: 'RDT Malaria, CBC, CRP, CXR…',
  },
  {
    colNum: 14,
    key: 'col14Findings',
    frLabel: 'Résultats',
    enLabel: 'Lab / Imaging Results',
    headerOrientation: 'horizontal',
    minWidthPx: 150,
    pdfWeight: 6.8,
    inputKind: 'text',
    placeholder: 'RDT (+), Hb 11.4 g/dL…',
  },
  {
    colNum: 15,
    key: 'col15Diagnosis',
    frLabel: 'Diagnostic Retenu',
    enLabel: 'Working / Final Diagnosis (ICD-10)',
    headerOrientation: 'horizontal',
    minWidthPx: 195,
    pdfWeight: 9.2,
    inputKind: 'textarea',
    placeholder: 'Uncomplicated Malaria (B54)…',
  },
  {
    colNum: 16,
    key: 'col16Treatment',
    frLabel: 'Traitement Prescrit',
    enLabel: 'Prescription, Dosage & Plan',
    headerOrientation: 'horizontal',
    minWidthPx: 265,
    pdfWeight: 12.6,
    inputKind: 'textarea',
    placeholder: 'Artemether-Lumefantrine 80/480mg BD ×3d, Paracetamol 1g TID…',
  },
  {
    colNum: 17,
    key: 'col17Disposition',
    frLabel: 'Décision',
    enLabel: 'Disposition',
    subLines: ['Domicile / Hosp. / Réf. / RDV'],
    headerOrientation: 'vertical',
    minWidthPx: 92,
    pdfWeight: 4.6,
    inputKind: 'select',
    options: CONSULTATION_DISPOSITION_OPTIONS,
    placeholder: 'Home / Admitted / Referred',
  },
  {
    colNum: 18,
    key: 'col18DoctorNotes',
    frLabel: 'Médecin & Observations',
    enLabel: 'Attending Doctor, Receipt & Follow-Up',
    headerOrientation: 'horizontal',
    minWidthPx: 165,
    pdfWeight: 7.8,
    inputKind: 'text',
    placeholder: 'Dr. Name · Review in 5d · Receipt #',
  },
];

export function createEmptyConsultationRow(
  orderNumber?: number,
  defaultDate = '',
): ConsultationRegisterRow {
  return {
    col1Date: defaultDate,
    col2Order: orderNumber ? String(orderNumber) : '',
    col3Case: '',
    col4Name: '',
    col5Sex: '',
    col6Age: '',
    col7Mrn: '',
    col8Residence: '',
    col9Contact: '',
    col10Vitals: '',
    col11Complaint: '',
    col12ClinicalNotes: '',
    col13Investigations: '',
    col14Findings: '',
    col15Diagnosis: '',
    col16Treatment: '',
    col17Disposition: '',
    col18DoctorNotes: '',
  };
}

export function isConsultationRowEmpty(row: ConsultationRegisterRow): boolean {
  return (
    !row.col4Name.trim() &&
    !row.col7Mrn.trim() &&
    !row.col11Complaint.trim() &&
    !row.col12ClinicalNotes.trim() &&
    !row.col15Diagnosis.trim() &&
    !row.col16Treatment.trim()
  );
}

function readStr(obj: Record<string, unknown> | undefined, keys: string[]): string {
  if (!obj) return '';
  for (const k of keys) {
    const v = obj[k];
    if (typeof v === 'string' && v.trim()) return v.trim();
    if (typeof v === 'number' && Number.isFinite(v)) return String(v);
  }
  return '';
}

function formatVitalsObj(v: unknown): string {
  if (!v || typeof v !== 'object') return '';
  const rec = v as Record<string, unknown>;
  const parts: string[] = [];
  if (rec.bp) parts.push(`BP ${rec.bp}`);
  if (rec.temp) parts.push(`T ${rec.temp}°C`);
  if (rec.hr) parts.push(`HR ${rec.hr}`);
  if (rec.spo2) parts.push(`SpO2 ${rec.spo2}%`);
  if (rec.weight) parts.push(`Wt ${rec.weight}`);
  return parts.join(' · ');
}

export function buildConsultationRowFromPatient(
  patient: PatientRecord,
  options?: {
    orderNumber?: number;
    existingDocuments?: DocumentInstance[];
    existingRow?: ConsultationRegisterRow;
    doctorName?: string;
  },
): {row: ConsultationRegisterRow; filledCount: number; hadPriorRecords: boolean} {
  const today = formatTodayDdMmYyyy();
  const base = options?.existingRow
    ? {...options.existingRow}
    : createEmptyConsultationRow(options?.orderNumber, today);

  const normMrn = patient.mrn.trim().toLowerCase();
  const normName = patient.fullName.trim().toLowerCase();
  const matchedDocs = (options?.existingDocuments ?? [])
    .filter((d) => {
      if (d.status === 'VOID') return false;
      const dMrn = (d.patientMrn || '').trim().toLowerCase();
      const dName = (d.patientName || '').trim().toLowerCase();
      return (normMrn && dMrn === normMrn) || (normName && dName === normName);
    })
    .sort((a, b) => new Date(b.updatedAt).getTime() - new Date(a.updatedAt).getTime());

  let priorVitals = '';
  let priorComplaint = '';
  let priorNotes = '';
  let priorLabs = '';
  let priorFindings = '';
  let priorDx = '';
  let priorMeds = '';

  for (const doc of matchedDocs) {
    const fd = (doc.formData ?? {}) as Record<string, unknown>;
    if (!priorVitals) {
      priorVitals =
        formatVitalsObj(fd.vitals) ||
        readStr(fd, ['vital_signs', 'vitals_summary']);
    }
    if (!priorComplaint) {
      priorComplaint = readStr(fd, ['chief_complaint', 'reason_visit', 'presenting_complaint']);
    }
    if (!priorNotes) {
      priorNotes = readStr(fd, ['subjective', 'physical_exam', 'triage_notes', 'clinical_summary', 'history']);
    }
    if (!priorLabs) {
      priorLabs = readStr(fd, ['labs_imaging', 'investigations', 'tests_ordered']);
    }
    if (!priorFindings && Array.isArray(fd.lab_results)) {
      const names = (fd.lab_results as Array<Record<string, unknown>>)
        .map((r) => {
          const n = String(r.testName ?? '').trim();
          const res = String(r.result ?? '').trim();
          return n && res ? `${n}: ${res}` : n;
        })
        .filter(Boolean);
      if (names.length > 0) priorFindings = names.slice(0, 4).join('; ');
    }
    if (!priorDx) {
      priorDx = readStr(fd, ['assessment', 'primary_diagnosis', 'diagnosis', 'working_diagnosis']);
    }
    if (!priorMeds && Array.isArray(fd.medications)) {
      const meds = (fd.medications as Array<Record<string, unknown>>)
        .map((m) => [m.medication, m.dose, m.frequency].filter(Boolean).join(' ').trim())
        .filter(Boolean);
      if (meds.length > 0) priorMeds = meds.slice(0, 4).join('; ');
    }
    if (!priorMeds) {
      priorMeds = readStr(fd, ['plan', 'medications_text', 'prescriptions']);
    }
  }

  const historyParts: string[] = [];
  if (patient.allergies.trim()) historyParts.push(`Allergies: ${patient.allergies.trim()}`);
  if (patient.bloodGroup.trim()) historyParts.push(`Blood Grp: ${patient.bloodGroup.trim()}`);
  if (patient.notes.trim()) historyParts.push(patient.notes.trim());
  if (priorNotes) historyParts.push(priorNotes);

  const sex = normalizeMinsanteSex(patient.sex);
  const age = computeMinsanteAgeFromDob(patient.dateOfBirth);

  const filled: ConsultationRegisterRow = {
    col1Date: base.col1Date.trim() || today,
    col2Order: base.col2Order.trim() || (options?.orderNumber ? String(options.orderNumber) : ''),
    col3Case: base.col3Case.trim() || (matchedDocs.length > 0 ? '2' : '1'),
    col4Name: patient.fullName.trim() || base.col4Name,
    col5Sex: sex || base.col5Sex,
    col6Age: age || base.col6Age,
    col7Mrn: patient.mrn.trim() || base.col7Mrn,
    col8Residence: patient.address.trim() || base.col8Residence,
    col9Contact:
      [patient.phone.trim(), patient.emergencyContact?.trim()].filter(Boolean).join(' / ') ||
      base.col9Contact,
    col10Vitals: base.col10Vitals.trim() || priorVitals,
    col11Complaint: base.col11Complaint.trim() || priorComplaint,
    col12ClinicalNotes: base.col12ClinicalNotes.trim() || historyParts.join(' · '),
    col13Investigations: base.col13Investigations.trim() || priorLabs,
    col14Findings: base.col14Findings.trim() || priorFindings,
    col15Diagnosis: base.col15Diagnosis.trim() || priorDx,
    col16Treatment: base.col16Treatment.trim() || priorMeds,
    col17Disposition: base.col17Disposition.trim(),
    col18DoctorNotes:
      base.col18DoctorNotes.trim() ||
      (options?.doctorName ? `${options.doctorName}` : ''),
  };

  const filledCount = CONSULTATION_REGISTER_COLUMNS.reduce(
    (acc, col) => (filled[col.key]?.trim() ? acc + 1 : acc),
    0,
  );

  return {row: filled, filledCount, hadPriorRecords: matchedDocs.length > 0};
}

export interface ConsultationSummary {
  totalConsults: number;
  newCases: number;
  oldCases: number;
  homeCount: number;
  admittedCount: number;
  referredCount: number;
  followUpCount: number;
  diedCount: number;
}

export function computeConsultationSummary(rows: ConsultationRegisterRow[]): ConsultationSummary {
  const populated = rows.filter((r) => !isConsultationRowEmpty(r));
  let newCases = 0;
  let oldCases = 0;
  let homeCount = 0;
  let admittedCount = 0;
  let referredCount = 0;
  let followUpCount = 0;
  let diedCount = 0;

  for (const r of populated) {
    if (r.col3Case === '1') newCases += 1;
    else if (r.col3Case === '2') oldCases += 1;
    const d = r.col17Disposition.toLowerCase();
    if (d.includes('domicile') || d.includes('home')) homeCount += 1;
    else if (d.includes('hospitalis') || d.includes('admitted')) admittedCount += 1;
    else if (d.includes('référ') || d.includes('referred')) referredCount += 1;
    else if (d.includes('rdv') || d.includes('follow')) followUpCount += 1;
    else if (d.includes('décéd') || d.includes('died')) diedCount += 1;
  }

  return {
    totalConsults: populated.length,
    newCases,
    oldCases,
    homeCount,
    admittedCount,
    referredCount,
    followUpCount,
    diedCount,
  };
}

export function buildConsultationRegisterCsv(rows: ConsultationRegisterRow[]): string {
  const esc = (v: string) => {
    const s = (v ?? '').replace(/"/g, '""');
    return /[",\n]/.test(s) ? `"${s}"` : s;
  };
  const header = CONSULTATION_REGISTER_COLUMNS.map((c) =>
    esc(`${c.colNum}. ${c.frLabel} / ${c.enLabel}`),
  ).join(',');
  const body = rows.map((row) =>
    CONSULTATION_REGISTER_COLUMNS.map((c) => esc(row[c.key] ?? '')).join(','),
  );
  return [header, ...body].join('\n');
}

export function buildSampleConsultationRows(): ConsultationRegisterRow[] {
  return [
    {
      col1Date: formatTodayDdMmYyyy(),
      col2Order: '1',
      col3Case: '1',
      col4Name: 'MBARGA Jean-Paul',
      col5Sex: 'M',
      col6Age: '42 yrs',
      col7Mrn: 'MRN-2026-4108',
      col8Residence: 'Biyem-Assi',
      col9Contact: '675 31 88 20',
      col10Vitals: 'BP 154/96 · T 37.0°C · HR 84 · SpO₂ 98% · 79kg',
      col11Complaint: 'Occipital headache ×4 days, mild dizziness, blurred vision on exertion',
      col12ClinicalNotes:
        'Known HTN (non-adherent ×2 mos). NKDA. Heart S1S2 regular, no murmur; lungs clear bilaterally; fundoscopy mild arteriolar narrowing; no focal neuro deficit.',
      col13Investigations: 'Fasting Glucose, Serum Cr, K+, Lipid Profile, 12-Lead ECG, Urinalysis',
      col14Findings: 'RBS 108 mg/dL · Dipstick protein trace · ECG LVH strain',
      col15Diagnosis: 'Uncontrolled Essential Hypertension (ICD-10: I10)',
      col16Treatment:
        'Amlodipine 10mg PO OD · Hydrochlorothiazide 25mg PO OD · Low-salt diet & home BP log',
      col17Disposition: 'RDV / Follow-Up',
      col18DoctorNotes: 'Dr. K. Ndongo · Review in 14 days with lab results · Receipt #8812',
    },
    {
      col1Date: formatTodayDdMmYyyy(),
      col2Order: '2',
      col3Case: '1',
      col4Name: 'FOTSO Clarisse',
      col5Sex: 'F',
      col6Age: '6 yrs',
      col7Mrn: 'MRN-2026-4109',
      col8Residence: 'Melen',
      col9Contact: '691 14 50 72',
      col10Vitals: 'T 39.2°C · HR 122 · RR 28 · SpO₂ 97% · 21kg',
      col11Complaint: 'High-grade fever ×2 days, chills, vomiting ×2 episodes, poor appetite',
      col12ClinicalNotes:
        'Fully immunized. NKDA. Alert, febrile, moist mucosa, no neck stiffness, throat non-erythematous, chest clear, mild splenomegaly 2cm below LCM.',
      col13Investigations: 'Malaria RDT (HRP2), Thick Blood Film (GE), Hemoglobin',
      col14Findings: 'RDT (+) P. falciparum · GE 12,400 troph/µL · Hb 10.6 g/dL',
      col15Diagnosis: 'Uncomplicated P. falciparum Malaria (ICD-10: B50.9)',
      col16Treatment:
        'Artemether-Lumefantrine 20/120mg (2 tabs BD ×3d with fatty meal) · Paracetamol syrup 250mg q6h PRN · ORS hydration',
      col17Disposition: 'Domicile / Home',
      col18DoctorNotes: 'Dr. K. Ndongo · Return immediately if danger signs / persistent vomiting · Receipt #8815',
    },
    createEmptyConsultationRow(3, formatTodayDdMmYyyy()),
  ];
}

/**
 * Computes the next sequential Col 2 Order Number across BOTH saved
 * NOTES-REG-CONS-01 volumes AND current in-progress rows, resetting on the 1st of each month.
 */
export function computeNextConsultationOrderNumber(
  documents: DocumentInstance[],
  localRows: ConsultationRegisterRow[] = [],
  targetDateStr?: string,
): number {
  const parseRef = (raw?: string): Date | null => {
    if (!raw) return null;
    const s = raw.trim();
    const dmy = /^(\d{1,2})\/(\d{1,2})\/(\d{4})$/.exec(s);
    if (dmy) {
      const dt = new Date(Number(dmy[3]), Number(dmy[2]) - 1, Number(dmy[1]));
      return Number.isNaN(dt.getTime()) ? null : dt;
    }
    const iso = /^(\d{4})-(\d{2})-(\d{2})/.exec(s);
    if (iso) {
      const dt = new Date(Number(iso[1]), Number(iso[2]) - 1, Number(iso[3]));
      return Number.isNaN(dt.getTime()) ? null : dt;
    }
    return null;
  };

  const refDate = parseRef(targetDateStr) ?? new Date();
  const targetMonth = refDate.getMonth();
  const targetYear = refDate.getFullYear();

  let maxOrder = 0;
  const inspectRow = (row: Partial<ConsultationRegisterRow>) => {
    const order = parseInt(String(row.col2Order ?? ''), 10);
    if (!Number.isFinite(order) || order <= 0) return;
    const rowDate = parseRef(String(row.col1Date ?? ''));
    if (rowDate && rowDate.getFullYear() === targetYear && rowDate.getMonth() === targetMonth) {
      if (order > maxOrder) maxOrder = order;
    }
  };

  for (const doc of documents) {
    if (doc.status === 'VOID') continue;
    const rows = doc.formData?.['consultation_register_rows'];
    if (!Array.isArray(rows)) continue;
    for (const item of rows) {
      if (item && typeof item === 'object') {
        inspectRow(item as Partial<ConsultationRegisterRow>);
      }
    }
  }

  for (const row of localRows) {
    inspectRow(row);
  }

  return maxOrder + 1;
}

