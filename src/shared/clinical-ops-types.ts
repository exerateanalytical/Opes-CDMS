/**
 * @module shared/clinical-ops-types
 *
 * Shared TypeScript contracts and NEWS2 Early Warning Score calculator
 * for inpatient bed management, SBAR shift handovers, eMAR/pharmacy queue,
 * outpatient scheduling / ED triage, CPOE lab/imaging tracking, and longitudinal trends.
 */

export type BedStatusCode = 'AVAILABLE' | 'OCCUPIED' | 'CLEANING' | 'ISOLATION' | 'MAINTENANCE';

export interface WardBedRecord {
  id: number;
  wardUnit: string;
  bedLabel: string;
  status: BedStatusCode;
  isolationType: string;
  patientMrn: string;
  patientName: string;
  notes: string;
  updatedBy: string;
  updatedAt: string;
}

export type SbarAcuity = 'STABLE' | 'WATCH' | 'UNSTABLE' | 'CRITICAL';

export interface SbarHandoverRecord {
  id: number;
  wardUnit: string;
  bedLabel: string;
  patientMrn: string;
  patientName: string;
  shiftLabel: string;
  acuity: SbarAcuity;
  situation: string;
  background: string;
  assessment: string;
  recommendation: string;
  outgoingClinician: string;
  outgoingEmail: string;
  acknowledgedBy: string;
  acknowledgedAt: string | null;
  createdAt: string;
}

export type EmarStatus = 'DUE' | 'DISPENSED' | 'GIVEN' | 'HELD' | 'REFUSED';

export interface EmarMedicationOrder {
  id: number;
  patientMrn: string;
  patientName: string;
  wardUnit: string;
  bedLabel: string;
  medication: string;
  dose: string;
  route: string;
  frequency: string;
  scheduledTime: string;
  pharmacyStatus: 'PENDING' | 'VERIFIED' | 'DISPENSED';
  status: EmarStatus;
  barcodeVerified: boolean;
  administeredBy: string;
  administeredAt: string | null;
  notes: string;
  orderedBy: string;
  createdAt: string;
}

export type AppointmentTriageStatus =
  | 'SCHEDULED'
  | 'CHECKED_IN'
  | 'TRIAGED'
  | 'IN_CONSULT'
  | 'COMPLETED'
  | 'NO_SHOW';

export interface OutpatientTriageEntry {
  id: number;
  patientMrn: string;
  patientName: string;
  departmentCode: string;
  providerName: string;
  appointmentTime: string;
  visitType: 'OUTPATIENT' | 'EMERGENCY_TRIAGE' | 'FOLLOW_UP' | 'PROCEDURE';
  esiLevel: 1 | 2 | 3 | 4 | 5;
  chiefComplaint: string;
  vitalsSummary: string;
  status: AppointmentTriageStatus;
  roomLabel: string;
  createdBy: string;
  updatedAt: string;
}

export type CpoeOrderStatus = 'ORDERED' | 'COLLECTED' | 'IN_LAB' | 'RESULTED' | 'CRITICAL_ACK';

export interface CpoeOrderRecord {
  id: number;
  orderNumber: string;
  patientMrn: string;
  patientName: string;
  wardUnit: string;
  category: 'LAB' | 'RADIOLOGY' | 'PATHOLOGY' | 'CARDIOLOGY';
  testName: string;
  priority: 'ROUTINE' | 'URGENT' | 'STAT';
  status: CpoeOrderStatus;
  specimenId: string;
  resultSummary: string;
  isCritical: boolean;
  criticalCallbackLog: string;
  orderedBy: string;
  updatedAt: string;
}

export interface News2Assessment {
  score: number;
  riskBand: 'LOW' | 'LOW_MEDIUM' | 'MEDIUM' | 'HIGH';
  clinicalResponse: string;
  components: {
    respirationRate: number;
    spo2: number;
    systolicBp: number;
    heartRate: number;
    temperature: number;
    supplementalOxygen: number;
  };
  hasSingleParameterRedScore: boolean;
}

export interface VitalTrendPoint {
  recordedAt: string;
  documentUid: string;
  bpSystolic: number | null;
  bpDiastolic: number | null;
  heartRate: number | null;
  respirationRate: number | null;
  temperatureC: number | null;
  spo2Pct: number | null;
  news2Score: number | null;
}

export interface LabTrendSeries {
  testName: string;
  unit: string;
  points: Array<{
    recordedAt: string;
    documentUid: string;
    value: number;
    rawValue: string;
    flag: string;
  }>;
}

export interface PatientLongitudinalTrends {
  patientMrn: string;
  vitalPoints: VitalTrendPoint[];
  labSeries: LabTrendSeries[];
  latestNews2: News2Assessment | null;
}

/**
 * Parses a numeric vital sign from flexible clinical strings (e.g. "98%", "38.4 C", "118/76 mmHg").
 */
export function parseLeadingNumber(raw: unknown): number | null {
  if (typeof raw === 'number' && Number.isFinite(raw)) return raw;
  const s = String(raw ?? '').trim();
  if (!s) return null;
  const match = s.match(/-?\d+(?:\.\d+)?/);
  if (!match) return null;
  const num = Number(match[0]);
  return Number.isFinite(num) ? num : null;
}

export function parseBloodPressure(raw: unknown): {systolic: number | null; diastolic: number | null} {
  const s = String(raw ?? '').trim();
  const match = s.match(/(\d{2,3})\s*\/\s*(\d{2,3})/);
  if (match) {
    return {systolic: Number(match[1]), diastolic: Number(match[2])};
  }
  return {systolic: parseLeadingNumber(s), diastolic: null};
}

/**
 * Royal College of Physicians NEWS2 National Early Warning Score (0–20).
 */
export function computeNews2Score(input: {
  respirationRate?: number | null;
  spo2Pct?: number | null;
  systolicBp?: number | null;
  heartRate?: number | null;
  temperatureC?: number | null;
  onSupplementalOxygen?: boolean;
}): News2Assessment | null {
  const {respirationRate, spo2Pct, systolicBp, heartRate, temperatureC, onSupplementalOxygen} = input;
  const hasAny =
    respirationRate != null ||
    spo2Pct != null ||
    systolicBp != null ||
    heartRate != null ||
    temperatureC != null;
  if (!hasAny) return null;

  let rrScore = 0;
  if (respirationRate != null) {
    if (respirationRate <= 8 || respirationRate >= 25) rrScore = 3;
    else if (respirationRate >= 21) rrScore = 2;
    else if (respirationRate <= 11) rrScore = 1;
  }

  let spo2Score = 0;
  if (spo2Pct != null) {
    if (spo2Pct <= 91) spo2Score = 3;
    else if (spo2Pct <= 93) spo2Score = 2;
    else if (spo2Pct <= 95) spo2Score = 1;
  }

  let sbpScore = 0;
  if (systolicBp != null) {
    if (systolicBp <= 90 || systolicBp >= 220) sbpScore = 3;
    else if (systolicBp <= 100) sbpScore = 2;
    else if (systolicBp <= 110) sbpScore = 1;
  }

  let hrScore = 0;
  if (heartRate != null) {
    if (heartRate <= 40 || heartRate >= 131) hrScore = 3;
    else if (heartRate >= 111) hrScore = 2;
    else if (heartRate <= 50 || heartRate >= 91) hrScore = 1;
  }

  let tempScore = 0;
  if (temperatureC != null) {
    // Convert Fahrenheit automatically if value > 45
    const tempC = temperatureC > 45 ? ((temperatureC - 32) * 5) / 9 : temperatureC;
    if (tempC <= 35.0) tempScore = 3;
    else if (tempC >= 39.1) tempScore = 2;
    else if (tempC <= 36.0 || tempC >= 38.1) tempScore = 1;
  }

  const o2Score = onSupplementalOxygen ? 2 : 0;
  const score = rrScore + spo2Score + sbpScore + hrScore + tempScore + o2Score;
  const hasSingleParameterRedScore =
    rrScore === 3 || spo2Score === 3 || sbpScore === 3 || hrScore === 3 || tempScore === 3;

  let riskBand: News2Assessment['riskBand'] = 'LOW';
  let clinicalResponse = 'Routine ward monitoring every 4–6 hours.';

  if (score >= 7) {
    riskBand = 'HIGH';
    clinicalResponse = 'Emergency clinical review & continuous monitoring; consider ICU escalation.';
  } else if (score >= 5) {
    riskBand = 'MEDIUM';
    clinicalResponse = 'Urgent ward clinician review within 30 minutes; hourly observations.';
  } else if (hasSingleParameterRedScore) {
    riskBand = 'LOW_MEDIUM';
    clinicalResponse = 'Single extreme vital parameter (score 3) — urgent nurse/doctor assessment.';
  }

  return {
    score,
    riskBand,
    clinicalResponse,
    components: {
      respirationRate: rrScore,
      spo2: spo2Score,
      systolicBp: sbpScore,
      heartRate: hrScore,
      temperature: tempScore,
      supplementalOxygen: o2Score,
    },
    hasSingleParameterRedScore,
  };
}
