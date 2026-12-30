/**
 * @module server/services/clinical-operations-service
 *
 * PostgreSQL-backed clinical ward operations:
 * - Ward Bed Board (capacity, bed status, transfer, discharge & cleaning)
 * - Live SBAR Shift Handover Board with incoming clinician sign-off
 * - eMAR & Pharmacy Dispensing Queue
 * - Outpatient Scheduling, Check-In Queue & ED Triage Acuity Board
 * - CPOE Lab & Imaging Order Tracking Worklist
 * - Longitudinal Vitals/Lab Trends & NEWS2 Deterioration Scoring
 * - Server-synced Notification Read State & Expo Mobile Push Tokens
 */
import crypto from 'node:crypto';
import {pool} from '../../db/index.ts';
import {
  computeNews2Score,
  parseBloodPressure,
  parseLeadingNumber,
  type AppointmentTriageStatus,
  type BedStatusCode,
  type CpoeOrderRecord,
  type CpoeOrderStatus,
  type EmarMedicationOrder,
  type EmarStatus,
  type LabTrendSeries,
  type OutpatientTriageEntry,
  type PatientLongitudinalTrends,
  type SbarAcuity,
  type SbarHandoverRecord,
  type VitalTrendPoint,
  type WardBedRecord,
} from '../../shared/clinical-ops-types.ts';
import {STANDARD_HOSPITAL_WARDS} from '../../shared/ocr-ward-types.ts';
import {sendExpoPushNotifications} from './sms-messaging-service.ts';

let tablesReadyPromise: Promise<void> | null = null;

async function tablesExist(names: string[]): Promise<boolean> {
  const res = await pool.query<{cnt: number}>(
    `SELECT COUNT(*)::int AS cnt FROM information_schema.tables WHERE table_schema = 'public' AND table_name = ANY($1::text[])`,
    [names],
  );
  return (res.rows[0]?.cnt ?? 0) === names.length;
}

export async function ensureClinicalOpsTables(): Promise<void> {
  if (!tablesReadyPromise) {
    tablesReadyPromise = (async () => {
      const requiredTables = [
        'ward_bed_statuses',
        'sbar_shift_handovers',
        'emar_medication_orders',
        'outpatient_triage_queue',
        'cpoe_diagnostic_orders',
        'user_notification_reads',
        'mobile_push_tokens',
      ];
      if (!(await tablesExist(requiredTables))) {
        await pool.query(`
        CREATE TABLE IF NOT EXISTS ward_bed_statuses (
          id SERIAL PRIMARY KEY,
          ward_unit TEXT NOT NULL,
          bed_label TEXT NOT NULL,
          status TEXT NOT NULL DEFAULT 'AVAILABLE',
          isolation_type TEXT NOT NULL DEFAULT '',
          patient_mrn TEXT NOT NULL DEFAULT '',
          patient_name TEXT NOT NULL DEFAULT '',
          notes TEXT NOT NULL DEFAULT '',
          updated_by TEXT NOT NULL DEFAULT '',
          updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
          UNIQUE (ward_unit, bed_label)
        );

        CREATE TABLE IF NOT EXISTS sbar_shift_handovers (
          id SERIAL PRIMARY KEY,
          ward_unit TEXT NOT NULL,
          bed_label TEXT NOT NULL DEFAULT '',
          patient_mrn TEXT NOT NULL DEFAULT '',
          patient_name TEXT NOT NULL,
          shift_label TEXT NOT NULL DEFAULT 'Day → Night',
          acuity TEXT NOT NULL DEFAULT 'STABLE',
          situation TEXT NOT NULL,
          background TEXT NOT NULL DEFAULT '',
          assessment TEXT NOT NULL DEFAULT '',
          recommendation TEXT NOT NULL DEFAULT '',
          outgoing_clinician TEXT NOT NULL,
          outgoing_email TEXT NOT NULL DEFAULT '',
          acknowledged_by TEXT NOT NULL DEFAULT '',
          acknowledged_at TIMESTAMPTZ,
          created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
        );

        CREATE TABLE IF NOT EXISTS emar_medication_orders (
          id SERIAL PRIMARY KEY,
          patient_mrn TEXT NOT NULL,
          patient_name TEXT NOT NULL,
          ward_unit TEXT NOT NULL DEFAULT 'General Medical Ward',
          bed_label TEXT NOT NULL DEFAULT '',
          medication TEXT NOT NULL,
          dose TEXT NOT NULL DEFAULT '',
          route TEXT NOT NULL DEFAULT 'PO',
          frequency TEXT NOT NULL DEFAULT 'BID',
          scheduled_time TEXT NOT NULL DEFAULT '',
          pharmacy_status TEXT NOT NULL DEFAULT 'VERIFIED',
          status TEXT NOT NULL DEFAULT 'DUE',
          barcode_verified BOOLEAN NOT NULL DEFAULT FALSE,
          administered_by TEXT NOT NULL DEFAULT '',
          administered_at TIMESTAMPTZ,
          notes TEXT NOT NULL DEFAULT '',
          ordered_by TEXT NOT NULL DEFAULT '',
          created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
        );

        CREATE TABLE IF NOT EXISTS outpatient_triage_queue (
          id SERIAL PRIMARY KEY,
          patient_mrn TEXT NOT NULL DEFAULT '',
          patient_name TEXT NOT NULL,
          department_code TEXT NOT NULL DEFAULT 'OPD',
          provider_name TEXT NOT NULL DEFAULT '',
          appointment_time TEXT NOT NULL DEFAULT '',
          visit_type TEXT NOT NULL DEFAULT 'OUTPATIENT',
          esi_level INTEGER NOT NULL DEFAULT 3,
          chief_complaint TEXT NOT NULL DEFAULT '',
          vitals_summary TEXT NOT NULL DEFAULT '',
          status TEXT NOT NULL DEFAULT 'CHECKED_IN',
          room_label TEXT NOT NULL DEFAULT '',
          created_by TEXT NOT NULL DEFAULT '',
          updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
        );

        CREATE TABLE IF NOT EXISTS cpoe_diagnostic_orders (
          id SERIAL PRIMARY KEY,
          order_number TEXT NOT NULL UNIQUE,
          patient_mrn TEXT NOT NULL,
          patient_name TEXT NOT NULL,
          ward_unit TEXT NOT NULL DEFAULT 'General Medical Ward',
          category TEXT NOT NULL DEFAULT 'LAB',
          test_name TEXT NOT NULL,
          priority TEXT NOT NULL DEFAULT 'ROUTINE',
          status TEXT NOT NULL DEFAULT 'ORDERED',
          specimen_id TEXT NOT NULL DEFAULT '',
          result_summary TEXT NOT NULL DEFAULT '',
          is_critical BOOLEAN NOT NULL DEFAULT FALSE,
          critical_callback_log TEXT NOT NULL DEFAULT '',
          ordered_by TEXT NOT NULL DEFAULT '',
          updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
        );

        CREATE TABLE IF NOT EXISTS user_notification_reads (
          user_email TEXT NOT NULL,
          notification_id TEXT NOT NULL,
          read_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
          PRIMARY KEY (user_email, notification_id)
        );

        CREATE TABLE IF NOT EXISTS mobile_push_tokens (
          id SERIAL PRIMARY KEY,
          user_email TEXT NOT NULL,
          user_role TEXT NOT NULL DEFAULT 'CLINICIAN',
          expo_push_token TEXT NOT NULL UNIQUE,
          platform TEXT NOT NULL DEFAULT 'unknown',
          updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
        );
      `);
      }

      // Seed default baseline beds per core ward if table is empty
      const countRes = await pool.query<{cnt: number}>('SELECT COUNT(*)::int AS cnt FROM ward_bed_statuses');
      if ((countRes.rows[0]?.cnt ?? 0) === 0) {
        const defaultWards = STANDARD_HOSPITAL_WARDS.slice(0, 6);
        for (const ward of defaultWards) {
          for (let i = 1; i <= 4; i++) {
            const label = `Bed ${String(i).padStart(2, '0')}`;
            await pool.query(
              `INSERT INTO ward_bed_statuses (ward_unit, bed_label, status, updated_by)
               VALUES ($1, $2, 'AVAILABLE', 'System')
               ON CONFLICT (ward_unit, bed_label) DO NOTHING`,
              [ward, label],
            );
          }
        }
      }
    })().catch((err) => {
      tablesReadyPromise = null;
      throw err;
    });
  }
  return tablesReadyPromise;
}

// ── 1. Live Bed Management (Status, Transfer & Discharge) ───────────────────

export async function listWardBeds(wardUnit?: string): Promise<WardBedRecord[]> {
  await ensureClinicalOpsTables();
  // Sync currently admitted patients into ward_bed_statuses so occupied beds are always live
  const patientsRes = await pool.query<{
    mrn: string;
    full_name: string;
    ward_unit: string;
    bed_label: string;
  }>(
    `SELECT mrn, full_name, ward_unit, bed_label FROM patients
     WHERE COALESCE(TRIM(bed_label), '') <> '' AND COALESCE(TRIM(ward_unit), '') <> ''`,
  );
  for (const p of patientsRes.rows) {
    await pool.query(
      `INSERT INTO ward_bed_statuses (ward_unit, bed_label, status, patient_mrn, patient_name, updated_by)
       VALUES ($1, $2, 'OCCUPIED', $3, $4, 'Census Sync')
       ON CONFLICT (ward_unit, bed_label) DO UPDATE
       SET patient_mrn = EXCLUDED.patient_mrn,
           patient_name = EXCLUDED.patient_name,
           status = CASE WHEN ward_bed_statuses.status = 'ISOLATION' THEN 'ISOLATION' ELSE 'OCCUPIED' END`,
      [p.ward_unit.trim(), p.bed_label.trim(), p.mrn, p.full_name],
    );
  }

  const res = wardUnit
    ? await pool.query(
        `SELECT * FROM ward_bed_statuses WHERE ward_unit = $1 ORDER BY ward_unit ASC, bed_label ASC`,
        [wardUnit],
      )
    : await pool.query(`SELECT * FROM ward_bed_statuses ORDER BY ward_unit ASC, bed_label ASC`);

  return res.rows.map((r) => ({
    id: Number(r.id),
    wardUnit: String(r.ward_unit),
    bedLabel: String(r.bed_label),
    status: String(r.status) as BedStatusCode,
    isolationType: String(r.isolation_type || ''),
    patientMrn: String(r.patient_mrn || ''),
    patientName: String(r.patient_name || ''),
    notes: String(r.notes || ''),
    updatedBy: String(r.updated_by || ''),
    updatedAt: new Date(r.updated_at).toISOString(),
  }));
}

export async function upsertWardBedStatus(input: {
  wardUnit: string;
  bedLabel: string;
  status: BedStatusCode;
  isolationType?: string;
  notes?: string;
  actorName: string;
}): Promise<WardBedRecord> {
  await ensureClinicalOpsTables();
  const clearPatient = input.status === 'AVAILABLE' || input.status === 'CLEANING' || input.status === 'MAINTENANCE';
  const res = await pool.query(
    `INSERT INTO ward_bed_statuses (ward_unit, bed_label, status, isolation_type, patient_mrn, patient_name, notes, updated_by, updated_at)
     VALUES ($1, $2, $3, $4, '', '', $5, $6, NOW())
     ON CONFLICT (ward_unit, bed_label) DO UPDATE
     SET status = EXCLUDED.status,
         isolation_type = EXCLUDED.isolation_type,
         notes = EXCLUDED.notes,
         patient_mrn = CASE WHEN $7 THEN '' ELSE ward_bed_statuses.patient_mrn END,
         patient_name = CASE WHEN $7 THEN '' ELSE ward_bed_statuses.patient_name END,
         updated_by = EXCLUDED.updated_by,
         updated_at = NOW()
     RETURNING *`,
    [
      input.wardUnit.trim(),
      input.bedLabel.trim(),
      input.status,
      (input.isolationType || '').trim(),
      (input.notes || '').trim(),
      input.actorName,
      clearPatient,
    ],
  );
  const r = res.rows[0];
  return {
    id: Number(r.id),
    wardUnit: String(r.ward_unit),
    bedLabel: String(r.bed_label),
    status: String(r.status) as BedStatusCode,
    isolationType: String(r.isolation_type || ''),
    patientMrn: String(r.patient_mrn || ''),
    patientName: String(r.patient_name || ''),
    notes: String(r.notes || ''),
    updatedBy: String(r.updated_by || ''),
    updatedAt: new Date(r.updated_at).toISOString(),
  };
}

export async function transferPatientBed(input: {
  mrn: string;
  targetWardUnit: string;
  targetBedLabel: string;
  isolationType?: string;
  reason?: string;
  actorName: string;
}): Promise<{patientMrn: string; patientName: string; fromWard: string; fromBed: string; toWard: string; toBed: string}> {
  await ensureClinicalOpsTables();
  const pRes = await pool.query<{id: number; mrn: string; full_name: string; ward_unit: string; bed_label: string}>(
    `SELECT id, mrn, full_name, ward_unit, bed_label FROM patients WHERE UPPER(mrn) = UPPER($1) LIMIT 1`,
    [input.mrn.trim()],
  );
  const patient = pRes.rows[0];
  if (!patient) {
    throw new Error(`Patient with MRN ${input.mrn} not found.`);
  }

  const fromWard = (patient.ward_unit || '').trim();
  const fromBed = (patient.bed_label || '').trim();
  const toWard = input.targetWardUnit.trim();
  const toBed = input.targetBedLabel.trim();

  // Mark old bed as CLEANING if patient had one
  if (fromWard && fromBed && (fromWard !== toWard || fromBed !== toBed)) {
    await pool.query(
      `INSERT INTO ward_bed_statuses (ward_unit, bed_label, status, patient_mrn, patient_name, notes, updated_by, updated_at)
       VALUES ($1, $2, 'CLEANING', '', '', $3, $4, NOW())
       ON CONFLICT (ward_unit, bed_label) DO UPDATE
       SET status = 'CLEANING', patient_mrn = '', patient_name = '', notes = EXCLUDED.notes, updated_by = EXCLUDED.updated_by, updated_at = NOW()`,
      [fromWard, fromBed, `Vacated by transfer of ${patient.mrn} to ${toWard} ${toBed}`, input.actorName],
    );
  }

  // Update patient record
  await pool.query(
    `UPDATE patients SET ward_unit = $1, bed_label = $2, updated_at = NOW() WHERE id = $3`,
    [toWard, toBed, patient.id],
  );

  // Occupy target bed
  const targetStatus: BedStatusCode = input.isolationType?.trim() ? 'ISOLATION' : 'OCCUPIED';
  await pool.query(
    `INSERT INTO ward_bed_statuses (ward_unit, bed_label, status, isolation_type, patient_mrn, patient_name, notes, updated_by, updated_at)
     VALUES ($1, $2, $3, $4, $5, $6, $7, $8, NOW())
     ON CONFLICT (ward_unit, bed_label) DO UPDATE
     SET status = EXCLUDED.status,
         isolation_type = EXCLUDED.isolation_type,
         patient_mrn = EXCLUDED.patient_mrn,
         patient_name = EXCLUDED.patient_name,
         notes = EXCLUDED.notes,
         updated_by = EXCLUDED.updated_by,
         updated_at = NOW()`,
    [
      toWard,
      toBed,
      targetStatus,
      (input.isolationType || '').trim(),
      patient.mrn,
      patient.full_name,
      (input.reason || `Transferred from ${fromWard || 'Intake'} ${fromBed}`).trim(),
      input.actorName,
    ],
  );

  return {patientMrn: patient.mrn, patientName: patient.full_name, fromWard, fromBed, toWard, toBed};
}

export async function dischargePatientFromWard(input: {
  mrn: string;
  disposition?: string;
  actorName: string;
}): Promise<{patientMrn: string; patientName: string; vacatedWard: string; vacatedBed: string}> {
  await ensureClinicalOpsTables();
  const pRes = await pool.query<{id: number; mrn: string; full_name: string; ward_unit: string; bed_label: string}>(
    `SELECT id, mrn, full_name, ward_unit, bed_label FROM patients WHERE UPPER(mrn) = UPPER($1) LIMIT 1`,
    [input.mrn.trim()],
  );
  const patient = pRes.rows[0];
  if (!patient) {
    throw new Error(`Patient with MRN ${input.mrn} not found.`);
  }
  const vacatedWard = (patient.ward_unit || '').trim();
  const vacatedBed = (patient.bed_label || '').trim();

  await pool.query(
    `UPDATE patients SET ward_unit = 'Discharged', bed_label = '', updated_at = NOW() WHERE id = $1`,
    [patient.id],
  );

  if (vacatedWard && vacatedBed) {
    await pool.query(
      `INSERT INTO ward_bed_statuses (ward_unit, bed_label, status, patient_mrn, patient_name, notes, updated_by, updated_at)
       VALUES ($1, $2, 'CLEANING', '', '', $3, $4, NOW())
       ON CONFLICT (ward_unit, bed_label) DO UPDATE
       SET status = 'CLEANING', patient_mrn = '', patient_name = '', notes = EXCLUDED.notes, updated_by = EXCLUDED.updated_by, updated_at = NOW()`,
      [vacatedWard, vacatedBed, `Discharged (${input.disposition || 'Home'}) — Ready for terminal cleaning`, input.actorName],
    );
  }

  return {patientMrn: patient.mrn, patientName: patient.full_name, vacatedWard, vacatedBed};
}

// ── 2. SBAR Shift Handover Board ────────────────────────────────────────────

export async function listSbarHandovers(wardUnit?: string): Promise<SbarHandoverRecord[]> {
  await ensureClinicalOpsTables();
  const res = wardUnit
    ? await pool.query(
        `SELECT * FROM sbar_shift_handovers WHERE ward_unit = $1 ORDER BY created_at DESC LIMIT 80`,
        [wardUnit],
      )
    : await pool.query(`SELECT * FROM sbar_shift_handovers ORDER BY created_at DESC LIMIT 80`);
  return res.rows.map((r) => ({
    id: Number(r.id),
    wardUnit: String(r.ward_unit),
    bedLabel: String(r.bed_label || ''),
    patientMrn: String(r.patient_mrn || ''),
    patientName: String(r.patient_name),
    shiftLabel: String(r.shift_label),
    acuity: String(r.acuity) as SbarAcuity,
    situation: String(r.situation),
    background: String(r.background || ''),
    assessment: String(r.assessment || ''),
    recommendation: String(r.recommendation || ''),
    outgoingClinician: String(r.outgoing_clinician),
    outgoingEmail: String(r.outgoing_email || ''),
    acknowledgedBy: String(r.acknowledged_by || ''),
    acknowledgedAt: r.acknowledged_at ? new Date(r.acknowledged_at).toISOString() : null,
    createdAt: new Date(r.created_at).toISOString(),
  }));
}

export async function createSbarHandover(input: {
  wardUnit: string;
  bedLabel?: string;
  patientMrn?: string;
  patientName: string;
  shiftLabel?: string;
  acuity: SbarAcuity;
  situation: string;
  background?: string;
  assessment?: string;
  recommendation?: string;
  outgoingClinician: string;
  outgoingEmail: string;
}): Promise<SbarHandoverRecord> {
  await ensureClinicalOpsTables();
  const res = await pool.query(
    `INSERT INTO sbar_shift_handovers
      (ward_unit, bed_label, patient_mrn, patient_name, shift_label, acuity, situation, background, assessment, recommendation, outgoing_clinician, outgoing_email)
     VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11,$12) RETURNING *`,
    [
      input.wardUnit,
      input.bedLabel || '',
      input.patientMrn || '',
      input.patientName,
      input.shiftLabel || 'Day → Night',
      input.acuity,
      input.situation,
      input.background || '',
      input.assessment || '',
      input.recommendation || '',
      input.outgoingClinician,
      input.outgoingEmail,
    ],
  );
  const r = res.rows[0];
  return {
    id: Number(r.id),
    wardUnit: String(r.ward_unit),
    bedLabel: String(r.bed_label || ''),
    patientMrn: String(r.patient_mrn || ''),
    patientName: String(r.patient_name),
    shiftLabel: String(r.shift_label),
    acuity: String(r.acuity) as SbarAcuity,
    situation: String(r.situation),
    background: String(r.background || ''),
    assessment: String(r.assessment || ''),
    recommendation: String(r.recommendation || ''),
    outgoingClinician: String(r.outgoing_clinician),
    outgoingEmail: String(r.outgoing_email || ''),
    acknowledgedBy: String(r.acknowledged_by || ''),
    acknowledgedAt: null,
    createdAt: new Date(r.created_at).toISOString(),
  };
}

export async function acknowledgeSbarHandover(id: number, incomingClinician: string): Promise<SbarHandoverRecord | null> {
  await ensureClinicalOpsTables();
  const res = await pool.query(
    `UPDATE sbar_shift_handovers SET acknowledged_by = $2, acknowledged_at = NOW() WHERE id = $1 RETURNING *`,
    [id, incomingClinician],
  );
  const r = res.rows[0];
  if (!r) return null;
  return {
    id: Number(r.id),
    wardUnit: String(r.ward_unit),
    bedLabel: String(r.bed_label || ''),
    patientMrn: String(r.patient_mrn || ''),
    patientName: String(r.patient_name),
    shiftLabel: String(r.shift_label),
    acuity: String(r.acuity) as SbarAcuity,
    situation: String(r.situation),
    background: String(r.background || ''),
    assessment: String(r.assessment || ''),
    recommendation: String(r.recommendation || ''),
    outgoingClinician: String(r.outgoing_clinician),
    outgoingEmail: String(r.outgoing_email || ''),
    acknowledgedBy: String(r.acknowledged_by || ''),
    acknowledgedAt: r.acknowledged_at ? new Date(r.acknowledged_at).toISOString() : null,
    createdAt: new Date(r.created_at).toISOString(),
  };
}

// ── 3. eMAR & Pharmacy Dispensing Queue ─────────────────────────────────────

export async function listEmarOrders(patientMrn?: string): Promise<EmarMedicationOrder[]> {
  await ensureClinicalOpsTables();
  const res = patientMrn
    ? await pool.query(
        `SELECT * FROM emar_medication_orders WHERE UPPER(patient_mrn) = UPPER($1) ORDER BY created_at DESC LIMIT 100`,
        [patientMrn],
      )
    : await pool.query(`SELECT * FROM emar_medication_orders ORDER BY created_at DESC LIMIT 120`);
  return res.rows.map((r) => ({
    id: Number(r.id),
    patientMrn: String(r.patient_mrn),
    patientName: String(r.patient_name),
    wardUnit: String(r.ward_unit),
    bedLabel: String(r.bed_label || ''),
    medication: String(r.medication),
    dose: String(r.dose || ''),
    route: String(r.route || 'PO'),
    frequency: String(r.frequency || 'BID'),
    scheduledTime: String(r.scheduled_time || ''),
    pharmacyStatus: String(r.pharmacy_status || 'VERIFIED') as EmarMedicationOrder['pharmacyStatus'],
    status: String(r.status) as EmarStatus,
    barcodeVerified: Boolean(r.barcode_verified),
    administeredBy: String(r.administered_by || ''),
    administeredAt: r.administered_at ? new Date(r.administered_at).toISOString() : null,
    notes: String(r.notes || ''),
    orderedBy: String(r.ordered_by || ''),
    createdAt: new Date(r.created_at).toISOString(),
  }));
}

export async function createEmarOrder(input: {
  patientMrn: string;
  patientName: string;
  wardUnit: string;
  bedLabel?: string;
  medication: string;
  dose?: string;
  route?: string;
  frequency?: string;
  scheduledTime?: string;
  orderedBy: string;
}): Promise<EmarMedicationOrder> {
  await ensureClinicalOpsTables();
  const res = await pool.query(
    `INSERT INTO emar_medication_orders
      (patient_mrn, patient_name, ward_unit, bed_label, medication, dose, route, frequency, scheduled_time, pharmacy_status, status, ordered_by)
     VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9,'PENDING','DUE',$10) RETURNING *`,
    [
      input.patientMrn.toUpperCase(),
      input.patientName,
      input.wardUnit,
      input.bedLabel || '',
      input.medication,
      input.dose || '',
      input.route || 'PO',
      input.frequency || 'BID',
      input.scheduledTime || new Date().toISOString().slice(11, 16),
      input.orderedBy,
    ],
  );
  const r = res.rows[0];
  return {
    id: Number(r.id),
    patientMrn: String(r.patient_mrn),
    patientName: String(r.patient_name),
    wardUnit: String(r.ward_unit),
    bedLabel: String(r.bed_label || ''),
    medication: String(r.medication),
    dose: String(r.dose || ''),
    route: String(r.route || 'PO'),
    frequency: String(r.frequency || 'BID'),
    scheduledTime: String(r.scheduled_time || ''),
    pharmacyStatus: String(r.pharmacy_status) as EmarMedicationOrder['pharmacyStatus'],
    status: String(r.status) as EmarStatus,
    barcodeVerified: Boolean(r.barcode_verified),
    administeredBy: String(r.administered_by || ''),
    administeredAt: null,
    notes: String(r.notes || ''),
    orderedBy: String(r.ordered_by || ''),
    createdAt: new Date(r.created_at).toISOString(),
  };
}

export async function recordEmarAction(input: {
  id: number;
  status: EmarStatus;
  pharmacyStatus?: 'PENDING' | 'VERIFIED' | 'DISPENSED';
  barcodeVerified?: boolean;
  notes?: string;
  actorName: string;
}): Promise<EmarMedicationOrder | null> {
  await ensureClinicalOpsTables();
  const nextPharm =
    input.pharmacyStatus ?? (input.status === 'DISPENSED' ? 'DISPENSED' : 'VERIFIED');
  const res = await pool.query(
    `UPDATE emar_medication_orders
     SET status = $2,
         pharmacy_status = $3,
         barcode_verified = COALESCE($4, barcode_verified),
         notes = COALESCE($5, notes),
         administered_by = $6,
         administered_at = NOW()
     WHERE id = $1 RETURNING *`,
    [
      input.id,
      input.status,
      nextPharm,
      typeof input.barcodeVerified === 'boolean' ? input.barcodeVerified : null,
      input.notes ?? null,
      input.actorName,
    ],
  );
  const r = res.rows[0];
  if (!r) return null;
  return {
    id: Number(r.id),
    patientMrn: String(r.patient_mrn),
    patientName: String(r.patient_name),
    wardUnit: String(r.ward_unit),
    bedLabel: String(r.bed_label || ''),
    medication: String(r.medication),
    dose: String(r.dose || ''),
    route: String(r.route || 'PO'),
    frequency: String(r.frequency || 'BID'),
    scheduledTime: String(r.scheduled_time || ''),
    pharmacyStatus: String(r.pharmacy_status) as EmarMedicationOrder['pharmacyStatus'],
    status: String(r.status) as EmarStatus,
    barcodeVerified: Boolean(r.barcode_verified),
    administeredBy: String(r.administered_by || ''),
    administeredAt: r.administered_at ? new Date(r.administered_at).toISOString() : null,
    notes: String(r.notes || ''),
    orderedBy: String(r.ordered_by || ''),
    createdAt: new Date(r.created_at).toISOString(),
  };
}

// ── 4. Outpatient Scheduling & ED Triage Board ──────────────────────────────

export async function listOutpatientTriage(): Promise<OutpatientTriageEntry[]> {
  await ensureClinicalOpsTables();
  const res = await pool.query(
    `SELECT * FROM outpatient_triage_queue ORDER BY esi_level ASC, updated_at DESC LIMIT 120`,
  );
  return res.rows.map((r) => ({
    id: Number(r.id),
    patientMrn: String(r.patient_mrn || ''),
    patientName: String(r.patient_name),
    departmentCode: String(r.department_code),
    providerName: String(r.provider_name || ''),
    appointmentTime: String(r.appointment_time || ''),
    visitType: String(r.visit_type) as OutpatientTriageEntry['visitType'],
    esiLevel: Math.min(5, Math.max(1, Number(r.esi_level || 3))) as 1 | 2 | 3 | 4 | 5,
    chiefComplaint: String(r.chief_complaint || ''),
    vitalsSummary: String(r.vitals_summary || ''),
    status: String(r.status) as AppointmentTriageStatus,
    roomLabel: String(r.room_label || ''),
    createdBy: String(r.created_by || ''),
    updatedAt: new Date(r.updated_at).toISOString(),
  }));
}

export async function createOutpatientTriage(input: {
  patientMrn?: string;
  patientName: string;
  departmentCode: string;
  providerName?: string;
  appointmentTime?: string;
  visitType: OutpatientTriageEntry['visitType'];
  esiLevel: 1 | 2 | 3 | 4 | 5;
  chiefComplaint?: string;
  vitalsSummary?: string;
  status?: AppointmentTriageStatus;
  roomLabel?: string;
  createdBy: string;
}): Promise<OutpatientTriageEntry> {
  await ensureClinicalOpsTables();
  const res = await pool.query(
    `INSERT INTO outpatient_triage_queue
      (patient_mrn, patient_name, department_code, provider_name, appointment_time, visit_type, esi_level, chief_complaint, vitals_summary, status, room_label, created_by)
     VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11,$12) RETURNING *`,
    [
      (input.patientMrn || '').toUpperCase(),
      input.patientName,
      input.departmentCode.toUpperCase(),
      input.providerName || '',
      input.appointmentTime || new Date().toISOString().slice(0, 16).replace('T', ' '),
      input.visitType,
      input.esiLevel,
      input.chiefComplaint || '',
      input.vitalsSummary || '',
      input.status || (input.visitType === 'EMERGENCY_TRIAGE' ? 'TRIAGED' : 'SCHEDULED'),
      input.roomLabel || '',
      input.createdBy,
    ],
  );
  const r = res.rows[0];
  return {
    id: Number(r.id),
    patientMrn: String(r.patient_mrn || ''),
    patientName: String(r.patient_name),
    departmentCode: String(r.department_code),
    providerName: String(r.provider_name || ''),
    appointmentTime: String(r.appointment_time || ''),
    visitType: String(r.visit_type) as OutpatientTriageEntry['visitType'],
    esiLevel: Number(r.esi_level) as 1 | 2 | 3 | 4 | 5,
    chiefComplaint: String(r.chief_complaint || ''),
    vitalsSummary: String(r.vitals_summary || ''),
    status: String(r.status) as AppointmentTriageStatus,
    roomLabel: String(r.room_label || ''),
    createdBy: String(r.created_by || ''),
    updatedAt: new Date(r.updated_at).toISOString(),
  };
}

export async function updateOutpatientTriage(
  id: number,
  patch: Partial<{
    status: AppointmentTriageStatus;
    esiLevel: 1 | 2 | 3 | 4 | 5;
    roomLabel: string;
    vitalsSummary: string;
    providerName: string;
  }>,
): Promise<OutpatientTriageEntry | null> {
  await ensureClinicalOpsTables();
  const res = await pool.query(
    `UPDATE outpatient_triage_queue
     SET status = COALESCE($2, status),
         esi_level = COALESCE($3, esi_level),
         room_label = COALESCE($4, room_label),
         vitals_summary = COALESCE($5, vitals_summary),
         provider_name = COALESCE($6, provider_name),
         updated_at = NOW()
     WHERE id = $1 RETURNING *`,
    [
      id,
      patch.status ?? null,
      patch.esiLevel ?? null,
      patch.roomLabel ?? null,
      patch.vitalsSummary ?? null,
      patch.providerName ?? null,
    ],
  );
  const r = res.rows[0];
  if (!r) return null;
  return {
    id: Number(r.id),
    patientMrn: String(r.patient_mrn || ''),
    patientName: String(r.patient_name),
    departmentCode: String(r.department_code),
    providerName: String(r.provider_name || ''),
    appointmentTime: String(r.appointment_time || ''),
    visitType: String(r.visit_type) as OutpatientTriageEntry['visitType'],
    esiLevel: Number(r.esi_level) as 1 | 2 | 3 | 4 | 5,
    chiefComplaint: String(r.chief_complaint || ''),
    vitalsSummary: String(r.vitals_summary || ''),
    status: String(r.status) as AppointmentTriageStatus,
    roomLabel: String(r.room_label || ''),
    createdBy: String(r.created_by || ''),
    updatedAt: new Date(r.updated_at).toISOString(),
  };
}

// ── 5. CPOE Lab & Imaging Order Tracking ────────────────────────────────────

export async function listCpoeOrders(patientMrn?: string): Promise<CpoeOrderRecord[]> {
  await ensureClinicalOpsTables();
  const res = patientMrn
    ? await pool.query(
        `SELECT * FROM cpoe_diagnostic_orders WHERE UPPER(patient_mrn) = UPPER($1) ORDER BY updated_at DESC LIMIT 100`,
        [patientMrn],
      )
    : await pool.query(`SELECT * FROM cpoe_diagnostic_orders ORDER BY is_critical DESC, updated_at DESC LIMIT 120`);
  return res.rows.map((r) => ({
    id: Number(r.id),
    orderNumber: String(r.order_number),
    patientMrn: String(r.patient_mrn),
    patientName: String(r.patient_name),
    wardUnit: String(r.ward_unit),
    category: String(r.category) as CpoeOrderRecord['category'],
    testName: String(r.test_name),
    priority: String(r.priority) as CpoeOrderRecord['priority'],
    status: String(r.status) as CpoeOrderStatus,
    specimenId: String(r.specimen_id || ''),
    resultSummary: String(r.result_summary || ''),
    isCritical: Boolean(r.is_critical),
    criticalCallbackLog: String(r.critical_callback_log || ''),
    orderedBy: String(r.ordered_by || ''),
    updatedAt: new Date(r.updated_at).toISOString(),
  }));
}

export async function createCpoeOrder(input: {
  patientMrn: string;
  patientName: string;
  wardUnit: string;
  category: CpoeOrderRecord['category'];
  testName: string;
  priority: CpoeOrderRecord['priority'];
  orderedBy: string;
}): Promise<CpoeOrderRecord> {
  await ensureClinicalOpsTables();
  const orderNumber = `ORD-${Date.now().toString(36).toUpperCase()}-${crypto.randomBytes(2).toString('hex').toUpperCase()}`;
  const res = await pool.query(
    `INSERT INTO cpoe_diagnostic_orders
      (order_number, patient_mrn, patient_name, ward_unit, category, test_name, priority, status, ordered_by)
     VALUES ($1,$2,$3,$4,$5,$6,$7,'ORDERED',$8) RETURNING *`,
    [
      orderNumber,
      input.patientMrn.toUpperCase(),
      input.patientName,
      input.wardUnit,
      input.category,
      input.testName,
      input.priority,
      input.orderedBy,
    ],
  );
  const r = res.rows[0];
  return {
    id: Number(r.id),
    orderNumber: String(r.order_number),
    patientMrn: String(r.patient_mrn),
    patientName: String(r.patient_name),
    wardUnit: String(r.ward_unit),
    category: String(r.category) as CpoeOrderRecord['category'],
    testName: String(r.test_name),
    priority: String(r.priority) as CpoeOrderRecord['priority'],
    status: String(r.status) as CpoeOrderStatus,
    specimenId: String(r.specimen_id || ''),
    resultSummary: String(r.result_summary || ''),
    isCritical: Boolean(r.is_critical),
    criticalCallbackLog: String(r.critical_callback_log || ''),
    orderedBy: String(r.ordered_by || ''),
    updatedAt: new Date(r.updated_at).toISOString(),
  };
}

export async function updateCpoeOrder(
  id: number,
  patch: Partial<{
    status: CpoeOrderStatus;
    specimenId: string;
    resultSummary: string;
    isCritical: boolean;
    criticalCallbackLog: string;
  }>,
): Promise<CpoeOrderRecord | null> {
  await ensureClinicalOpsTables();
  const res = await pool.query(
    `UPDATE cpoe_diagnostic_orders
     SET status = COALESCE($2, status),
         specimen_id = COALESCE($3, specimen_id),
         result_summary = COALESCE($4, result_summary),
         is_critical = COALESCE($5, is_critical),
         critical_callback_log = COALESCE($6, critical_callback_log),
         updated_at = NOW()
     WHERE id = $1 RETURNING *`,
    [
      id,
      patch.status ?? null,
      patch.specimenId ?? null,
      patch.resultSummary ?? null,
      typeof patch.isCritical === 'boolean' ? patch.isCritical : null,
      patch.criticalCallbackLog ?? null,
    ],
  );
  const r = res.rows[0];
  if (!r) return null;
  return {
    id: Number(r.id),
    orderNumber: String(r.order_number),
    patientMrn: String(r.patient_mrn),
    patientName: String(r.patient_name),
    wardUnit: String(r.ward_unit),
    category: String(r.category) as CpoeOrderRecord['category'],
    testName: String(r.test_name),
    priority: String(r.priority) as CpoeOrderRecord['priority'],
    status: String(r.status) as CpoeOrderStatus,
    specimenId: String(r.specimen_id || ''),
    resultSummary: String(r.result_summary || ''),
    isCritical: Boolean(r.is_critical),
    criticalCallbackLog: String(r.critical_callback_log || ''),
    orderedBy: String(r.ordered_by || ''),
    updatedAt: new Date(r.updated_at).toISOString(),
  };
}

// ── 6. Longitudinal Vitals / Lab Trends & NEWS2 Calculation ─────────────────

export async function computePatientLongitudinalTrends(mrn: string): Promise<PatientLongitudinalTrends> {
  const res = await pool.query<{
    uid: string;
    form_data: Record<string, unknown> | null;
    created_at: Date;
  }>(
    `SELECT uid, form_data, created_at FROM document_instances
     WHERE UPPER(patient_mrn) = UPPER($1) AND status <> 'VOID'
     ORDER BY created_at ASC LIMIT 80`,
    [mrn.trim()],
  );

  const vitalPoints: VitalTrendPoint[] = [];
  const labMap = new Map<string, LabTrendSeries>();

  for (const row of res.rows) {
    const fd = row.form_data && typeof row.form_data === 'object' ? row.form_data : {};
    const recordedAt = new Date(row.created_at).toISOString();

    // Extract vitals from either nested `vitals` / `ocr_vitals` objects or flat fields
    const vitalsObj = (
      (fd['vitals'] && typeof fd['vitals'] === 'object' ? fd['vitals'] : null) ||
      (fd['ocr_vitals'] && typeof fd['ocr_vitals'] === 'object' ? fd['ocr_vitals'] : null) ||
      (fd['vital_signs'] && typeof fd['vital_signs'] === 'object' ? fd['vital_signs'] : null) ||
      {}
    ) as Record<string, unknown>;

    const bpRaw = vitalsObj['bp'] ?? fd['bp'] ?? fd['blood_pressure'];
    const {systolic, diastolic} = parseBloodPressure(bpRaw);
    const hr = parseLeadingNumber(vitalsObj['hr'] ?? fd['hr'] ?? fd['heart_rate'] ?? fd['pulse']);
    const rr = parseLeadingNumber(vitalsObj['rr'] ?? fd['rr'] ?? fd['respiratory_rate']);
    const temp = parseLeadingNumber(vitalsObj['temp'] ?? fd['temp'] ?? fd['temperature']);
    const spo2 = parseLeadingNumber(vitalsObj['spo2'] ?? fd['spo2'] ?? fd['oxygen_saturation']);

    if (systolic != null || hr != null || rr != null || temp != null || spo2 != null) {
      const news2 = computeNews2Score({
        respirationRate: rr,
        spo2Pct: spo2,
        systolicBp: systolic,
        heartRate: hr,
        temperatureC: temp,
      });
      vitalPoints.push({
        recordedAt,
        documentUid: row.uid,
        bpSystolic: systolic,
        bpDiastolic: diastolic,
        heartRate: hr,
        respirationRate: rr,
        temperatureC: temp,
        spo2Pct: spo2,
        news2Score: news2?.score ?? null,
      });
    }

    // Extract numeric lab results across arrays (`ocr_lab_results`, `lab_results`, `lab_panel`)
    const labCandidates = [fd['ocr_lab_results'], fd['lab_results'], fd['lab_panel']];
    for (const candidate of labCandidates) {
      if (!Array.isArray(candidate)) continue;
      for (const item of candidate) {
        if (!item || typeof item !== 'object') continue;
        const obj = item as Record<string, unknown>;
        const name = String(obj['testName'] || obj['test'] || '').trim();
        const rawVal = String(obj['result'] || obj['value'] || '').trim();
        const num = parseLeadingNumber(rawVal);
        if (!name || num == null) continue;
        const key = name.toLowerCase();
        let series = labMap.get(key);
        if (!series) {
          series = {testName: name, unit: String(obj['unit'] || ''), points: []};
          labMap.set(key, series);
        }
        series.points.push({
          recordedAt,
          documentUid: row.uid,
          value: num,
          rawValue: rawVal,
          flag: String(obj['flag'] || '').toUpperCase(),
        });
      }
    }
  }

  const latestVital = vitalPoints[vitalPoints.length - 1];
  const latestNews2 = latestVital
    ? computeNews2Score({
        respirationRate: latestVital.respirationRate,
        spo2Pct: latestVital.spo2Pct,
        systolicBp: latestVital.bpSystolic,
        heartRate: latestVital.heartRate,
        temperatureC: latestVital.temperatureC,
      })
    : null;

  return {
    patientMrn: mrn.toUpperCase(),
    vitalPoints,
    labSeries: Array.from(labMap.values()).slice(0, 12),
    latestNews2,
  };
}

// ── 7. Server-Synced Notification Reads & Expo Push Token Registry ──────────

export async function getReadNotificationIds(userEmail: string): Promise<string[]> {
  await ensureClinicalOpsTables();
  const res = await pool.query<{notification_id: string}>(
    `SELECT notification_id FROM user_notification_reads WHERE LOWER(user_email) = LOWER($1) ORDER BY read_at DESC LIMIT 300`,
    [userEmail],
  );
  return res.rows.map((r) => r.notification_id);
}

export async function markNotificationsRead(userEmail: string, notificationIds: string[]): Promise<void> {
  await ensureClinicalOpsTables();
  const clean = Array.from(new Set(notificationIds.map((id) => id.trim()).filter(Boolean))).slice(0, 200);
  for (const id of clean) {
    await pool.query(
      `INSERT INTO user_notification_reads (user_email, notification_id, read_at)
       VALUES (LOWER($1), $2, NOW())
       ON CONFLICT (user_email, notification_id) DO NOTHING`,
      [userEmail, id],
    );
  }
}

export async function registerMobilePushToken(input: {
  userEmail: string;
  userRole: string;
  expoPushToken: string;
  platform: string;
}): Promise<void> {
  await ensureClinicalOpsTables();
  await pool.query(
    `INSERT INTO mobile_push_tokens (user_email, user_role, expo_push_token, platform, updated_at)
     VALUES (LOWER($1), $2, $3, $4, NOW())
     ON CONFLICT (expo_push_token) DO UPDATE
     SET user_email = EXCLUDED.user_email,
         user_role = EXCLUDED.user_role,
         platform = EXCLUDED.platform,
         updated_at = NOW()`,
    [input.userEmail, input.userRole, input.expoPushToken.trim(), input.platform.slice(0, 24)],
  );
}

export async function notifyMobileCliniciansPush(input: {
  title: string;
  body: string;
  data?: Record<string, unknown>;
  targetEmails?: string[];
}): Promise<{sent: number; failed: number}> {
  await ensureClinicalOpsTables();
  const res =
    input.targetEmails && input.targetEmails.length > 0
      ? await pool.query<{expo_push_token: string}>(
          `SELECT expo_push_token FROM mobile_push_tokens WHERE LOWER(user_email) = ANY($1::text[]) LIMIT 100`,
          [input.targetEmails.map((e) => e.toLowerCase())],
        )
      : await pool.query<{expo_push_token: string}>(
          `SELECT expo_push_token FROM mobile_push_tokens ORDER BY updated_at DESC LIMIT 100`,
        );

  if (res.rows.length === 0) return {sent: 0, failed: 0};
  return sendExpoPushNotifications(
    res.rows.map((r) => ({
      to: r.expo_push_token,
      title: input.title,
      body: input.body,
      data: input.data,
      priority: 'high',
    })),
  );
}

// ── 9. Hospital Pharmacy Inventory & Formulary Stock ─────────────────────────
export interface PharmacyInventoryItem {
  id: number;
  sku: string;
  medicationName: string;
  genericName: string;
  category: string;
  strength: string;
  unit: string;
  stockQty: number;
  reorderLevel: number;
  lotNumber: string;
  expiryDate: string;
  location: string;
  updatedAt: string;
}

let pharmacyTableReady: Promise<void> | null = null;

async function ensurePharmacyInventoryTable(): Promise<void> {
  if (!pharmacyTableReady) {
    pharmacyTableReady = (async () => {
      if (!(await tablesExist(['pharmacy_inventory_items']))) {
        await pool.query(`
        CREATE TABLE IF NOT EXISTS pharmacy_inventory_items (
          id SERIAL PRIMARY KEY,
          sku TEXT NOT NULL UNIQUE,
          medication_name TEXT NOT NULL,
          generic_name TEXT NOT NULL DEFAULT '',
          category TEXT NOT NULL DEFAULT 'Essential Medicine',
          strength TEXT NOT NULL DEFAULT '',
          unit TEXT NOT NULL DEFAULT 'tablets',
          stock_qty INTEGER NOT NULL DEFAULT 0,
          reorder_level INTEGER NOT NULL DEFAULT 25,
          lot_number TEXT NOT NULL DEFAULT '',
          expiry_date TEXT NOT NULL DEFAULT '',
          location TEXT NOT NULL DEFAULT 'Main Hospital Pharmacy',
          updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
        );
      `);
      }
      const countRes = await pool.query<{cnt: string}>(`SELECT COUNT(*)::text AS cnt FROM pharmacy_inventory_items`);
      if (Number(countRes.rows[0]?.cnt || '0') === 0) {
        const starterRows: Array<[string, string, string, string, string, string, number, number, string, string, string]> = [
          ['PHM-CEF-1G', 'Ceftriaxone 1g IV Vial', 'Ceftriaxone', 'Antibiotic', '1g', 'vials', 84, 30, 'LOT-26A1', '2027-08-30', 'Main Pharmacy · Shelf A2'],
          ['PHM-PCM-500', 'Paracetamol 500mg', 'Acetaminophen', 'Analgesic', '500mg', 'tablets', 420, 100, 'LOT-26B4', '2027-11-15', 'Main Pharmacy · Shelf B1'],
          ['PHM-AMX-500', 'Amoxicillin-Clavulanate 625mg', 'Co-amoxiclav', 'Antibiotic', '625mg', 'tablets', 18, 40, 'LOT-26C2', '2027-03-20', 'Main Pharmacy · Shelf A4'],
          ['PHM-ART-80', 'Artemether-Lumefantrine 20/120mg', 'Coartem', 'Antimalarial', '20/120mg', 'packs', 64, 25, 'LOT-26M1', '2027-09-10', 'OPD Dispensary · Bin C3'],
          ['PHM-OXY-10', 'Oxytocin 10 IU Ampoule', 'Oxytocin', 'Maternal Care', '10 IU/mL', 'ampoules', 14, 20, 'LOT-26OB', '2027-02-28', 'Cold Chain Fridge 1'],
          ['PHM-INS-100', 'Insulin Glargine 100U/mL Pen', 'Insulin Glargine', 'Endocrine', '100U/mL', 'pens', 22, 15, 'LOT-26IN', '2027-05-01', 'Cold Chain Fridge 2'],
          ['PHM-NS-500', 'Normal Saline 0.9% 500mL IV Bag', 'Sodium Chloride', 'IV Fluid', '500mL', 'bags', 145, 50, 'LOT-26IV', '2028-01-31', 'Ward Supply Room'],
          ['PHM-AML-5', 'Amlodipine 5mg', 'Amlodipine', 'Cardiovascular', '5mg', 'tablets', 190, 50, 'LOT-26CV', '2027-12-01', 'OPD Dispensary · Bin D2'],
        ];
        for (const row of starterRows) {
          await pool.query(
            `INSERT INTO pharmacy_inventory_items
             (sku, medication_name, generic_name, category, strength, unit, stock_qty, reorder_level, lot_number, expiry_date, location)
             VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11)
             ON CONFLICT (sku) DO NOTHING`,
            row,
          );
        }
      }
    })();
  }
  await pharmacyTableReady;
}

function mapPharmacyRow(r: Record<string, unknown>): PharmacyInventoryItem {
  return {
    id: Number(r.id),
    sku: String(r.sku || ''),
    medicationName: String(r.medication_name || ''),
    genericName: String(r.generic_name || ''),
    category: String(r.category || ''),
    strength: String(r.strength || ''),
    unit: String(r.unit || 'units'),
    stockQty: Number(r.stock_qty || 0),
    reorderLevel: Number(r.reorder_level || 25),
    lotNumber: String(r.lot_number || ''),
    expiryDate: String(r.expiry_date || ''),
    location: String(r.location || ''),
    updatedAt: r.updated_at ? new Date(String(r.updated_at)).toISOString() : new Date().toISOString(),
  };
}

export async function listPharmacyInventory(query?: string): Promise<{
  items: PharmacyInventoryItem[];
  lowStockCount: number;
  expiringSoonCount: number;
}> {
  await ensurePharmacyInventoryTable();
  const q = (query || '').trim();
  const res = q
    ? await pool.query(
        `SELECT * FROM pharmacy_inventory_items
         WHERE medication_name ILIKE $1 OR generic_name ILIKE $1 OR sku ILIKE $1 OR category ILIKE $1
         ORDER BY (stock_qty <= reorder_level) DESC, medication_name ASC`,
        [`%${q}%`],
      )
    : await pool.query(
        `SELECT * FROM pharmacy_inventory_items
         ORDER BY (stock_qty <= reorder_level) DESC, medication_name ASC`,
      );
  const items = res.rows.map((r) => mapPharmacyRow(r as Record<string, unknown>));
  const ninetyDaysMs = Date.now() + 90 * 24 * 60 * 60 * 1000;
  const lowStockCount = items.filter((i) => i.stockQty <= i.reorderLevel).length;
  const expiringSoonCount = items.filter((i) => {
    if (!i.expiryDate) return false;
    const t = Date.parse(i.expiryDate);
    return Number.isFinite(t) && t <= ninetyDaysMs;
  }).length;
  return {items, lowStockCount, expiringSoonCount};
}

export async function upsertPharmacyInventoryItem(input: {
  sku?: string;
  medicationName: string;
  genericName?: string;
  category?: string;
  strength?: string;
  unit?: string;
  stockQty: number;
  reorderLevel?: number;
  lotNumber?: string;
  expiryDate?: string;
  location?: string;
}): Promise<PharmacyInventoryItem> {
  await ensurePharmacyInventoryTable();
  const sku =
    (input.sku || '').trim().toUpperCase() ||
    `PHM-${input.medicationName.replace(/[^A-Za-z0-9]/g, '').slice(0, 6).toUpperCase()}-${Date.now().toString(36).slice(-3).toUpperCase()}`;
  const res = await pool.query(
    `INSERT INTO pharmacy_inventory_items
     (sku, medication_name, generic_name, category, strength, unit, stock_qty, reorder_level, lot_number, expiry_date, location, updated_at)
     VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11,NOW())
     ON CONFLICT (sku) DO UPDATE
     SET medication_name = EXCLUDED.medication_name,
         generic_name = EXCLUDED.generic_name,
         category = EXCLUDED.category,
         strength = EXCLUDED.strength,
         unit = EXCLUDED.unit,
         stock_qty = EXCLUDED.stock_qty,
         reorder_level = EXCLUDED.reorder_level,
         lot_number = EXCLUDED.lot_number,
         expiry_date = EXCLUDED.expiry_date,
         location = EXCLUDED.location,
         updated_at = NOW()
     RETURNING *`,
    [
      sku,
      input.medicationName.trim(),
      (input.genericName || '').trim(),
      (input.category || 'Essential Medicine').trim(),
      (input.strength || '').trim(),
      (input.unit || 'units').trim(),
      Math.max(0, Math.round(input.stockQty)),
      Math.max(0, Math.round(input.reorderLevel ?? 25)),
      (input.lotNumber || '').trim(),
      (input.expiryDate || '').trim(),
      (input.location || 'Main Hospital Pharmacy').trim(),
    ],
  );
  return mapPharmacyRow(res.rows[0] as Record<string, unknown>);
}

export async function adjustPharmacyInventoryStock(
  id: number,
  delta: number,
): Promise<PharmacyInventoryItem | null> {
  await ensurePharmacyInventoryTable();
  const res = await pool.query(
    `UPDATE pharmacy_inventory_items
     SET stock_qty = GREATEST(0, stock_qty + $2),
         updated_at = NOW()
     WHERE id = $1
     RETURNING *`,
    [id, Math.round(delta)],
  );
  if (res.rows.length === 0) return null;
  return mapPharmacyRow(res.rows[0] as Record<string, unknown>);
}

// ── 10. Enriched Drug Allergy Alerts on eMAR Queue ──────────────────────────
export interface EnrichedEmarOrder extends EmarMedicationOrder {
  patientAllergies: string;
  allergyAlert: {
    severity: 'NONE' | 'CAUTION' | 'HIGH';
    matchedAllergen: string;
    reason: string;
  };
}

export async function listEmarOrdersWithSafety(patientMrn?: string): Promise<EnrichedEmarOrder[]> {
  const {evaluateDrugAllergySafety} = await import('../../shared/clinical-safety.ts');
  const orders = await listEmarOrders(patientMrn);
  if (orders.length === 0) return [];
  const mrns = Array.from(new Set(orders.map((o) => o.patientMrn.toUpperCase()).filter(Boolean)));
  const allergyMap = new Map<string, string>();
  if (mrns.length > 0) {
    const pRes = await pool.query<{mrn: string; allergies: string}>(
      `SELECT mrn, COALESCE(allergies, '') AS allergies FROM patients WHERE UPPER(mrn) = ANY($1::text[])`,
      [mrns],
    );
    for (const row of pRes.rows) {
      allergyMap.set(String(row.mrn).toUpperCase(), String(row.allergies || ''));
    }
  }
  return orders.map((order) => {
    const patientAllergies = allergyMap.get(order.patientMrn.toUpperCase()) || '';
    const allergyAlert = evaluateDrugAllergySafety(order.medication, patientAllergies);
    return {...order, patientAllergies, allergyAlert};
  });
}

// ── 11. Persisted SMS & WhatsApp Clinical Message Delivery Log ──────────────
export interface ClinicalMessageLogRecord {
  id: number;
  recipientPhone: string;
  patientName: string;
  patientMrn: string;
  channel: 'SMS' | 'WHATSAPP';
  templateKind: string;
  messageBody: string;
  provider: string;
  providerMessageId: string;
  status: 'DELIVERED' | 'FAILED' | 'NOT_CONFIGURED';
  errorMessage: string;
  sentBy: string;
  sentByEmail: string;
  createdAt: string;
}

let messageLogTableReady: Promise<void> | null = null;

async function ensureMessageLogTable(): Promise<void> {
  if (!messageLogTableReady) {
    messageLogTableReady = (async () => {
      if (await tablesExist(['clinical_message_logs'])) return;
      await pool.query(`
        CREATE TABLE IF NOT EXISTS clinical_message_logs (
          id SERIAL PRIMARY KEY,
          recipient_phone TEXT NOT NULL,
          patient_name TEXT NOT NULL DEFAULT '',
          patient_mrn TEXT NOT NULL DEFAULT '',
          channel TEXT NOT NULL DEFAULT 'SMS',
          template_kind TEXT NOT NULL DEFAULT 'CUSTOM',
          message_body TEXT NOT NULL,
          provider TEXT NOT NULL DEFAULT 'none',
          provider_message_id TEXT NOT NULL DEFAULT '',
          status TEXT NOT NULL DEFAULT 'NOT_CONFIGURED',
          error_message TEXT NOT NULL DEFAULT '',
          sent_by TEXT NOT NULL DEFAULT '',
          sent_by_email TEXT NOT NULL DEFAULT '',
          created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
        );
      `);
    })().catch((err) => {
      messageLogTableReady = null;
      throw err;
    });
  }
  await messageLogTableReady;
}

function mapMessageLogRow(r: Record<string, unknown>): ClinicalMessageLogRecord {
  return {
    id: Number(r.id),
    recipientPhone: String(r.recipient_phone || ''),
    patientName: String(r.patient_name || ''),
    patientMrn: String(r.patient_mrn || ''),
    channel: (String(r.channel || 'SMS').toUpperCase() === 'WHATSAPP' ? 'WHATSAPP' : 'SMS'),
    templateKind: String(r.template_kind || 'CUSTOM'),
    messageBody: String(r.message_body || ''),
    provider: String(r.provider || 'none'),
    providerMessageId: String(r.provider_message_id || ''),
    status: (
      r.status === 'DELIVERED' || r.status === 'FAILED' ? r.status : 'NOT_CONFIGURED'
    ),
    errorMessage: String(r.error_message || ''),
    sentBy: String(r.sent_by || ''),
    sentByEmail: String(r.sent_by_email || ''),
    createdAt: r.created_at ? new Date(String(r.created_at)).toISOString() : new Date().toISOString(),
  };
}

export async function recordClinicalMessageLog(input: {
  recipientPhone: string;
  patientName?: string;
  patientMrn?: string;
  channel: 'SMS' | 'WHATSAPP';
  templateKind?: string;
  messageBody: string;
  provider: string;
  providerMessageId?: string;
  status: 'DELIVERED' | 'FAILED' | 'NOT_CONFIGURED';
  errorMessage?: string;
  sentBy: string;
  sentByEmail: string;
}): Promise<ClinicalMessageLogRecord> {
  await ensureMessageLogTable();
  const res = await pool.query(
    `INSERT INTO clinical_message_logs
      (recipient_phone, patient_name, patient_mrn, channel, template_kind, message_body, provider, provider_message_id, status, error_message, sent_by, sent_by_email)
     VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11,$12)
     RETURNING *`,
    [
      input.recipientPhone.trim(),
      (input.patientName || '').trim(),
      (input.patientMrn || '').trim().toUpperCase(),
      input.channel,
      (input.templateKind || 'CUSTOM').trim().toUpperCase(),
      input.messageBody.trim().slice(0, 640),
      input.provider,
      input.providerMessageId || '',
      input.status,
      (input.errorMessage || '').slice(0, 320),
      input.sentBy,
      input.sentByEmail,
    ],
  );
  return mapMessageLogRow(res.rows[0] as Record<string, unknown>);
}

export async function listClinicalMessageLogs(params?: {
  q?: string;
  channel?: 'SMS' | 'WHATSAPP';
  limit?: number;
}): Promise<{
  messages: ClinicalMessageLogRecord[];
  deliveredCount: number;
  failedCount: number;
  totalCount: number;
}> {
  await ensureMessageLogTable();
  const q = (params?.q || '').trim();
  const channel = params?.channel;
  const limit = Math.min(200, Math.max(1, params?.limit ?? 100));

  const conditions: string[] = [];
  const values: unknown[] = [];
  if (q) {
    values.push(`%${q}%`);
    const idx = values.length;
    conditions.push(`(recipient_phone ILIKE $${idx} OR patient_name ILIKE $${idx} OR patient_mrn ILIKE $${idx} OR message_body ILIKE $${idx})`);
  }
  if (channel === 'SMS' || channel === 'WHATSAPP') {
    values.push(channel);
    conditions.push(`channel = $${values.length}`);
  }
  values.push(limit);
  const whereSql = conditions.length > 0 ? `WHERE ${conditions.join(' AND ')}` : '';
  const res = await pool.query(
    `SELECT * FROM clinical_message_logs ${whereSql} ORDER BY created_at DESC LIMIT $${values.length}`,
    values,
  );
  const messages = res.rows.map((r) => mapMessageLogRow(r as Record<string, unknown>));

  const statsRes = await pool.query<{total: string; delivered: string; failed: string}>(`
    SELECT
      COUNT(*)::text AS total,
      COUNT(*) FILTER (WHERE status = 'DELIVERED')::text AS delivered,
      COUNT(*) FILTER (WHERE status = 'FAILED')::text AS failed
    FROM clinical_message_logs
  `);
  const s = statsRes.rows[0];
  return {
    messages,
    totalCount: Number(s?.total || 0),
    deliveredCount: Number(s?.delivered || 0),
    failedCount: Number(s?.failed || 0),
  };
}

// ── 12. Pilot Readiness Snapshot & Idempotent Real Hospital Demo Pack ───────
export async function getPilotReadinessStats(): Promise<{
  patientsCount: number;
  bedsCount: number;
  occupiedBedsCount: number;
  pharmacySkusCount: number;
  lowStockCount: number;
  expiringSoonCount: number;
  labOrdersCount: number;
  criticalLabsCount: number;
  appointmentsCount: number;
  messageLogsCount: number;
  emarOrdersCount: number;
}> {
  await ensureClinicalOpsTables();
  await ensurePharmacyInventoryTable();
  await ensureMessageLogTable();

  const [p, b, inv, lab, appt, msg, emar] = await Promise.all([
    pool.query<{cnt: string}>(`SELECT COUNT(*)::text AS cnt FROM patients`),
    pool.query<{total: string; occ: string}>(
      `SELECT COUNT(*)::text AS total, COUNT(*) FILTER (WHERE status IN ('OCCUPIED','ISOLATION'))::text AS occ FROM ward_bed_statuses`,
    ),
    listPharmacyInventory(),
    pool.query<{total: string; crit: string}>(
      `SELECT COUNT(*)::text AS total, COUNT(*) FILTER (WHERE is_critical = TRUE)::text AS crit FROM cpoe_diagnostic_orders`,
    ),
    pool.query<{cnt: string}>(`SELECT COUNT(*)::text AS cnt FROM outpatient_triage_queue`),
    pool.query<{cnt: string}>(`SELECT COUNT(*)::text AS cnt FROM clinical_message_logs`),
    pool.query<{cnt: string}>(`SELECT COUNT(*)::text AS cnt FROM emar_medication_orders`),
  ]);

  return {
    patientsCount: Number(p.rows[0]?.cnt || 0),
    bedsCount: Number(b.rows[0]?.total || 0),
    occupiedBedsCount: Number(b.rows[0]?.occ || 0),
    pharmacySkusCount: inv.items.length,
    lowStockCount: inv.lowStockCount,
    expiringSoonCount: inv.expiringSoonCount,
    labOrdersCount: Number(lab.rows[0]?.total || 0),
    criticalLabsCount: Number(lab.rows[0]?.crit || 0),
    appointmentsCount: Number(appt.rows[0]?.cnt || 0),
    messageLogsCount: Number(msg.rows[0]?.cnt || 0),
    emarOrdersCount: Number(emar.rows[0]?.cnt || 0),
  };
}

export async function seedHospitalPilotDemoPack(actorName: string, actorEmail: string): Promise<{
  patientsSeeded: number;
  emarSeeded: number;
  labsSeeded: number;
  appointmentsSeeded: number;
  pharmacySeeded: number;
  messagesSeeded: number;
}> {
  await ensureClinicalOpsTables();
  await ensurePharmacyInventoryTable();
  await ensureMessageLogTable();

  // 1. Seed 6 realistic pilot patients (one with documented Penicillin allergy)
  const pilotPatients = [
    {mrn: 'PILOT-1001', fullName: 'Nadia Kamga', dob: '1988-04-12', sex: 'Female', phone: '+237677100101', bloodGroup: 'O+', allergies: 'Penicillin', wardUnit: 'General Medical Ward', bedLabel: 'Bed 01'},
    {mrn: 'PILOT-1002', fullName: 'Samuel Osei', dob: '1975-09-23', sex: 'Male', phone: '+237677100102', bloodGroup: 'A+', allergies: 'Sulfa (Cotrimoxazole)', wardUnit: 'General Medical Ward', bedLabel: 'Bed 02'},
    {mrn: 'PILOT-1003', fullName: 'Beatrice Fon', dob: '1994-11-05', sex: 'Female', phone: '+237677100103', bloodGroup: 'B+', allergies: 'NKDA', wardUnit: 'Maternity & OB-GYN Ward', bedLabel: 'Bed 01'},
    {mrn: 'PILOT-1004', fullName: 'David Ndi', dob: '1962-02-19', sex: 'Male', phone: '+237677100104', bloodGroup: 'AB+', allergies: 'NSAIDs, Ibuprofen', wardUnit: 'Intensive Care Unit (ICU)', bedLabel: 'Bed 01'},
    {mrn: 'PILOT-1005', fullName: 'Amina Bello', dob: '2019-07-08', sex: 'Female', phone: '+237677100105', bloodGroup: 'O-', allergies: 'NKDA', wardUnit: 'Pediatrics & NICU Ward', bedLabel: 'Bed 02'},
    {mrn: 'PILOT-1006', fullName: 'Jean-Paul Mbella', dob: '1981-12-30', sex: 'Male', phone: '+237677100106', bloodGroup: 'A-', allergies: 'NKDA', wardUnit: 'Surgical Ward', bedLabel: 'Bed 03'},
  ];

  let patientsSeeded = 0;
  for (const pat of pilotPatients) {
    const res = await pool.query(
      `INSERT INTO patients (mrn, full_name, date_of_birth, sex, phone, blood_group, allergies, ward_unit, bed_label)
       VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9)
       ON CONFLICT (mrn) DO UPDATE
       SET allergies = EXCLUDED.allergies, ward_unit = EXCLUDED.ward_unit, bed_label = EXCLUDED.bed_label, phone = EXCLUDED.phone
       RETURNING id`,
      [pat.mrn, pat.fullName, pat.dob, pat.sex, pat.phone, pat.bloodGroup, pat.allergies, pat.wardUnit, pat.bedLabel],
    );
    if (res.rowCount && res.rowCount > 0) patientsSeeded += 1;
    await pool.query(
      `INSERT INTO ward_bed_statuses (ward_unit, bed_label, status, patient_mrn, patient_name, updated_by)
       VALUES ($1,$2,'OCCUPIED',$3,$4,'Pilot Pack')
       ON CONFLICT (ward_unit, bed_label) DO UPDATE
       SET status = 'OCCUPIED', patient_mrn = EXCLUDED.patient_mrn, patient_name = EXCLUDED.patient_name, updated_by = 'Pilot Pack'`,
      [pat.wardUnit, pat.bedLabel, pat.mrn, pat.fullName],
    );
  }

  // 2. Seed pharmacy formulary SKUs including low-stock and expiring-soon lots
  const soonDate = new Date(Date.now() + 38 * 24 * 60 * 60 * 1000).toISOString().slice(0, 10);
  const expiredDate = new Date(Date.now() - 12 * 24 * 60 * 60 * 1000).toISOString().slice(0, 10);
  const pilotSkus: Array<[string, string, string, string, string, string, number, number, string, string, string]> = [
    ['PHM-AZI-500', 'Azithromycin 500mg', 'Azithromycin', 'Macrolide Antibiotic', '500mg', 'tablets', 12, 30, 'LOT-26AZ', soonDate, 'Main Pharmacy · Shelf A3'],
    ['PHM-DEX-50', 'Dextrose 50% 50mL Vial', 'Glucose', 'Emergency', '50%', 'vials', 6, 15, 'LOT-25DX', expiredDate, 'Crash Cart Reserve'],
    ['PHM-COT-960', 'Cotrimoxazole 960mg', 'Trimethoprim-Sulfa', 'Antibiotic', '960mg', 'tablets', 95, 40, 'LOT-26CT', '2027-07-15', 'OPD Dispensary · Bin A1'],
  ];
  let pharmacySeeded = 0;
  for (const sku of pilotSkus) {
    const r = await pool.query(
      `INSERT INTO pharmacy_inventory_items
        (sku, medication_name, generic_name, category, strength, unit, stock_qty, reorder_level, lot_number, expiry_date, location)
       VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11)
       ON CONFLICT (sku) DO NOTHING`,
      sku,
    );
    if (r.rowCount) pharmacySeeded += r.rowCount;
  }

  // 3. Seed eMAR orders (only if none exist for PILOT-1001 yet)
  const existingEmar = await pool.query<{cnt: string}>(
    `SELECT COUNT(*)::text AS cnt FROM emar_medication_orders WHERE patient_mrn LIKE 'PILOT-%'`,
  );
  let emarSeeded = 0;
  if (Number(existingEmar.rows[0]?.cnt || 0) === 0) {
    const pilotEmar: Array<[string, string, string, string, string, string, string, string, string, string]> = [
      ['PILOT-1001', 'Nadia Kamga', 'General Medical Ward', 'Bed 01', 'Amoxicillin-Clavulanate 625mg', '1 tab', 'PO', 'BID', '08:00', 'PENDING'],
      ['PILOT-1001', 'Nadia Kamga', 'General Medical Ward', 'Bed 01', 'Ceftriaxone 1g IV Vial', '1g', 'IV', 'OD', '10:00', 'VERIFIED'],
      ['PILOT-1002', 'Samuel Osei', 'General Medical Ward', 'Bed 02', 'Cotrimoxazole 960mg', '1 tab', 'PO', 'BID', '12:00', 'PENDING'],
      ['PILOT-1003', 'Beatrice Fon', 'Maternity & OB-GYN Ward', 'Bed 01', 'Oxytocin 10 IU Ampoule', '10 IU', 'IM', 'STAT', '09:30', 'VERIFIED'],
      ['PILOT-1005', 'Amina Bello', 'Pediatrics & NICU Ward', 'Bed 02', 'Artemether-Lumefantrine 20/120mg', '2 tabs', 'PO', 'BID', '14:00', 'PENDING'],
    ];
    for (const row of pilotEmar) {
      await pool.query(
        `INSERT INTO emar_medication_orders
          (patient_mrn, patient_name, ward_unit, bed_label, medication, dose, route, frequency, scheduled_time, pharmacy_status, status, ordered_by)
         VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,'DUE',$11)`,
        [...row, actorName],
      );
      emarSeeded += 1;
    }
  }

  // 4. Seed Lab / LIS orders
  const existingLabs = await pool.query<{cnt: string}>(
    `SELECT COUNT(*)::text AS cnt FROM cpoe_diagnostic_orders WHERE patient_mrn LIKE 'PILOT-%'`,
  );
  let labsSeeded = 0;
  if (Number(existingLabs.rows[0]?.cnt || 0) === 0) {
    const pilotLabs: Array<[string, string, string, string, string, string, string, string, string, boolean]> = [
      ['ORD-PILOT-01', 'PILOT-1004', 'David Ndi', 'Intensive Care Unit (ICU)', 'LAB', 'Serum Electrolytes (Na/K/Cl)', 'STAT', 'RESULTED', 'SP-260401', true],
      ['ORD-PILOT-02', 'PILOT-1001', 'Nadia Kamga', 'General Medical Ward', 'LAB', 'CBC + Differential', 'URGENT', 'IN_LAB', 'SP-260102', false],
      ['ORD-PILOT-03', 'PILOT-1005', 'Amina Bello', 'Pediatrics & NICU Ward', 'LAB', 'Malaria RDT & Smear', 'STAT', 'COLLECTED', 'SP-260503', false],
      ['ORD-PILOT-04', 'PILOT-1002', 'Samuel Osei', 'General Medical Ward', 'LAB', 'Liver Function Panel (LFT)', 'ROUTINE', 'ORDERED', '', false],
      ['ORD-PILOT-05', 'PILOT-1003', 'Beatrice Fon', 'Maternity & OB-GYN Ward', 'LAB', 'Type & Screen + Hb', 'URGENT', 'RESULTED', 'SP-260305', false],
    ];
    for (const row of pilotLabs) {
      const summary =
        row[0] === 'ORD-PILOT-01'
          ? 'K+ 6.3 mmol/L (CRITICAL HIGH) · Na+ 138 · Cl- 101'
          : row[0] === 'ORD-PILOT-05'
            ? 'B+ · Hb 11.4 g/dL · Antibody screen negative'
            : '';
      await pool.query(
        `INSERT INTO cpoe_diagnostic_orders
          (order_number, patient_mrn, patient_name, ward_unit, category, test_name, priority, status, specimen_id, is_critical, result_summary, ordered_by)
         VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11,$12)
         ON CONFLICT (order_number) DO NOTHING`,
        [...row, summary, actorName],
      );
      labsSeeded += 1;
    }
  }

  // 5. Seed Doctor Schedule / Outpatient Calendar appointments
  const existingAppts = await pool.query<{cnt: string}>(
    `SELECT COUNT(*)::text AS cnt FROM outpatient_triage_queue WHERE patient_mrn LIKE 'PILOT-%'`,
  );
  let appointmentsSeeded = 0;
  if (Number(existingAppts.rows[0]?.cnt || 0) === 0) {
    const pilotAppts: Array<[string, string, string, string, string, string, number, string, string, string]> = [
      ['PILOT-1001', 'Nadia Kamga', 'MED', 'Dr. A. Mbah', '09:00', 'FOLLOW_UP', 3, 'Post-fever check & antibiotic review', 'CHECKED_IN', 'Consult 1'],
      ['PILOT-1003', 'Beatrice Fon', 'OBG', 'Dr. N. Ewane', '10:00', 'OUTPATIENT', 3, 'Antenatal ultrasound follow-up', 'SCHEDULED', 'OB-GYN Suite'],
      ['PILOT-1005', 'Amina Bello', 'PED', 'Dr. F. Tchoupo', '11:00', 'EMERGENCY_TRIAGE', 2, 'High fever 39.2°C & chills', 'IN_CONSULT', 'Peds Room 2'],
      ['PILOT-1006', 'Jean-Paul Mbella', 'SUR', 'Dr. S. Ngu', '14:00', 'PROCEDURE', 3, 'Post-op wound dressing & suture review', 'SCHEDULED', 'Minor Theatre'],
      ['PILOT-1002', 'Samuel Osei', 'OPD', 'Dr. A. Mbah', '15:30', 'OUTPATIENT', 4, 'Hypertension medication refill', 'SCHEDULED', 'Consult 1'],
    ];
    for (const row of pilotAppts) {
      await pool.query(
        `INSERT INTO outpatient_triage_queue
          (patient_mrn, patient_name, department_code, provider_name, appointment_time, visit_type, esi_level, chief_complaint, status, room_label, created_by)
         VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11)`,
        [...row, actorName],
      );
      appointmentsSeeded += 1;
    }
  }

  // 6. Seed sample persisted SMS & WhatsApp log entries if empty
  const existingMsgs = await pool.query<{cnt: string}>(`SELECT COUNT(*)::text AS cnt FROM clinical_message_logs`);
  let messagesSeeded = 0;
  if (Number(existingMsgs.rows[0]?.cnt || 0) === 0) {
    const sampleLogs: Array<[string, string, string, 'SMS' | 'WHATSAPP', string, string, 'DELIVERED' | 'NOT_CONFIGURED']> = [
      ['+237677100103', 'Beatrice Fon', 'PILOT-1003', 'WHATSAPP', 'APPOINTMENT_REMINDER', 'Reminder: Your OB-GYN visit with Dr. N. Ewane is scheduled for 10:00 in OB-GYN Suite.', 'NOT_CONFIGURED'],
      ['+237677100101', 'Nadia Kamga', 'PILOT-1001', 'SMS', 'PHARMACY_PICKUP', 'Your prescription is being verified by the Hospital Pharmacy team.', 'NOT_CONFIGURED'],
      ['+237677100104', 'David Ndi', 'PILOT-1004', 'SMS', 'LAB_RESULT_READY', 'Your lab panel has been reviewed by your ICU care team.', 'NOT_CONFIGURED'],
    ];
    for (const log of sampleLogs) {
      await pool.query(
        `INSERT INTO clinical_message_logs
          (recipient_phone, patient_name, patient_mrn, channel, template_kind, message_body, provider, status, error_message, sent_by, sent_by_email)
         VALUES ($1,$2,$3,$4,$5,$6,'pilot-preview',$7,'Preview log entry — configure Twilio/AT for live carrier delivery',$8,$9)`,
        [...log, actorName, actorEmail],
      );
      messagesSeeded += 1;
    }
  }

  return {patientsSeeded, emarSeeded, labsSeeded, appointmentsSeeded, pharmacySeeded, messagesSeeded};
}


