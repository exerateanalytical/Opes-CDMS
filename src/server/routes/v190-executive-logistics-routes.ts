/**
 * @module server/routes/v190-executive-logistics-routes
 *
 * OPES CDMS v1.9.0 Express router powering:
 * 1. Executive Multi-Branch Rollup & Monthly Board Report Pack
 * 2. Medical Oxygen Cylinder & Manifold Pressure/Consumption Log
 * 3. Ambulance Fleet Maintenance, Fuel & Readiness Checklist
 * 4. Antimicrobial Stewardship (AMS) & Restricted Antibiotic Approvals
 * 5. Cardiology ECG / Stress-Test Interpretation & Dermatology Lesion Registry
 * 6. Idempotent Realistic Sample Data Seeder for v1.9.0
 */
import express from 'express';
import {desc, eq} from 'drizzle-orm';
import {z} from 'zod';
import {db} from '../../db/index.ts';
import {
  ambulanceFleetLogs,
  ambulanceReferrals,
  antimicrobialStewardshipReviews,
  bloodBankUnits,
  cardiologyEcgLogs,
  chronicCohortEnrollments,
  cssdSterileLoads,
  dentalChartRecords,
  dermatologyLesionLogs,
  dietaryMealOrders,
  hemodialysisRuns,
  housekeepingTasks,
  icuBundleLogs,
  ledgerEntries,
  mmCaseReviews,
  oncologyChemoCycles,
  ophthalmologyExams,
  oxygenSupplyLogs,
  payrollRuns,
  physioRehabSessions,
  radiologyOrders,
  safetyIncidentReports,
  surgicalCases,
  tenants,
  wardBedStatuses,
} from '../../db/schema.ts';
import {requireAuth, type AuthRequest} from '../../middleware/auth.ts';
import {upsertUser} from '../repository.ts';
import {withSeed} from './route-context.ts';

export function deriveOxygenStatus(fillPct: number): 'FULL' | 'IN_USE' | 'LOW' | 'EMPTY' {
  if (fillPct <= 0) return 'EMPTY';
  if (fillPct < 25) return 'LOW';
  if (fillPct >= 90) return 'FULL';
  return 'IN_USE';
}

export function evaluateFleetReadiness(vehicle: {
  fuelLevelPct: number;
  oxygenReady: boolean;
  defibrillatorReady: boolean;
  medsKitReady: boolean;
  status: string;
}): {ready: boolean; alerts: string[]} {
  const alerts: string[] = [];
  if (vehicle.fuelLevelPct < 30) alerts.push('Low fuel (<30%)');
  if (!vehicle.oxygenReady) alerts.push('Oxygen tank not ready');
  if (!vehicle.defibrillatorReady) alerts.push('Defibrillator check missing');
  if (!vehicle.medsKitReady) alerts.push('Emergency meds kit incomplete');
  if (vehicle.status === 'MAINTENANCE') alerts.push('Vehicle in maintenance');
  return {ready: alerts.length === 0 && vehicle.status !== 'MAINTENANCE', alerts};
}

export function canApproveAmsReview(nextStatus: string): boolean {
  return ['PENDING', 'APPROVED', 'DE_ESCALATE', 'RESTRICTED'].includes(nextStatus);
}

export function createV190ExecutiveLogisticsRouter(): express.Router {
  const router = express.Router();

  // ── 1. Executive Multi-Branch Rollup & Monthly Board Report Pack ──────────
  router.get('/api/v1/executive/board-pack', withSeed, requireAuth, async (req, res) => {
    const period = /^\d{4}-\d{2}$/.test(String(req.query['period'] || ''))
      ? String(req.query['period'])
      : new Date().toISOString().slice(0, 7);
    try {
      const [
        branchRows,
        beds,
        orCases,
        bloods,
        rads,
        icus,
        refs,
        o2s,
        fleet,
        ams,
        incidents,
        mms,
        cssds,
        diets,
        hks,
        ledger,
        payroll,
        dental,
        physio,
        cohorts,
        ophtho,
        dialysis,
        onco,
        cardio,
        derm,
      ] = await Promise.all([
        db.select().from(tenants).limit(50),
        db.select().from(wardBedStatuses).limit(300),
        db.select().from(surgicalCases).limit(300),
        db.select().from(bloodBankUnits).limit(300),
        db.select().from(radiologyOrders).limit(300),
        db.select().from(icuBundleLogs).limit(300),
        db.select().from(ambulanceReferrals).limit(200),
        db.select().from(oxygenSupplyLogs).limit(200),
        db.select().from(ambulanceFleetLogs).limit(100),
        db.select().from(antimicrobialStewardshipReviews).limit(200),
        db.select().from(safetyIncidentReports).limit(200),
        db.select().from(mmCaseReviews).limit(200),
        db.select().from(cssdSterileLoads).limit(200),
        db.select().from(dietaryMealOrders).limit(200),
        db.select().from(housekeepingTasks).limit(200),
        db.select().from(ledgerEntries).limit(400),
        db.select().from(payrollRuns).limit(300),
        db.select().from(dentalChartRecords).limit(300),
        db.select().from(physioRehabSessions).limit(300),
        db.select().from(chronicCohortEnrollments).limit(300),
        db.select().from(ophthalmologyExams).limit(300),
        db.select().from(hemodialysisRuns).limit(300),
        db.select().from(oncologyChemoCycles).limit(300),
        db.select().from(cardiologyEcgLogs).limit(300),
        db.select().from(dermatologyLesionLogs).limit(300),
      ]);

      const posted = ledger.filter((l) => l.status === 'POSTED');
      const revenueXaf = posted.filter((l) => l.entryType === 'REVENUE').reduce((a, b) => a + b.amountXaf, 0);
      const expenseXaf = posted.filter((l) => l.entryType === 'EXPENSE').reduce((a, b) => a + b.amountXaf, 0);
      const payrollXaf = payroll.reduce((a, b) => a + b.netPayXaf, 0);
      const occupiedBeds = beds.filter((b) => b.status === 'OCCUPIED' || b.status === 'ISOLATION').length;
      const whoFull = orCases.filter((c) => c.whoSignInDone && c.whoTimeOutDone && c.whoSignOutDone).length;
      const readyFleet = fleet.filter((f) => evaluateFleetReadiness(f).ready).length;

      res.json({
        period,
        generatedAt: new Date().toISOString(),
        branches: {
          count: Math.max(1, branchRows.length),
          names: branchRows.length ? branchRows.map((t) => t.name) : ['Main Hospital Campus'],
        },
        clinical: {
          totalBeds: beds.length,
          occupiedBeds,
          occupancyPct: beds.length ? Math.round((occupiedBeds / beds.length) * 100) : 0,
          orCases: orCases.length,
          whoCompliancePct: orCases.length ? Math.round((whoFull / orCases.length) * 100) : 100,
          bloodAvailable: bloods.filter((b) => b.status === 'AVAILABLE').length,
          radOrders: rads.length,
          icuLogs: icus.length,
          referrals: refs.length,
        },
        qualityAndSafety: {
          openIncidents: incidents.filter((i) => i.status !== 'CLOSED').length,
          sentinelIncidents: incidents.filter((i) => i.severity === 'SENTINEL').length,
          openMmActions: mms.filter((m) => m.status !== 'CLOSED').length,
          pendingAmsReviews: ams.filter((a) => a.approvalStatus === 'PENDING').length,
          cssdQuarantined: cssds.filter((c) => c.status === 'QUARANTINED').length,
          dietaryNpoHolds: diets.filter((d) => d.npoHoldFlag).length,
          housekeepingPending: hks.filter((h) => h.status !== 'VERIFIED_CLEAN').length,
        },
        logistics: {
          oxygenUnits: o2s.length,
          oxygenLowOrEmpty: o2s.filter((o) => o.status === 'LOW' || o.status === 'EMPTY').length,
          fleetTotal: fleet.length,
          fleetReady: readyFleet,
        },
        specialtyClinicVolumes: {
          dental: dental.length,
          physio: physio.length,
          chronicCohorts: cohorts.length,
          ophthalmology: ophtho.length,
          hemodialysis: dialysis.length,
          oncology: onco.length,
          cardiology: cardio.length,
          dermatology: derm.length,
        },
        finance: {
          revenueXaf,
          expenseXaf,
          netSurplusXaf: revenueXaf - expenseXaf,
          payrollTotalXaf: payrollXaf,
        },
      });
    } catch (err) {
      res.status(500).json({error: err instanceof Error ? err.message : 'Unable to generate executive board pack.'});
    }
  });

  // ── 2. Medical Oxygen & Manifold Consumption Log ──────────────────────────
  router.get('/api/v1/logistics/oxygen', withSeed, requireAuth, async (_req, res) => {
    const units = await db.select().from(oxygenSupplyLogs).orderBy(desc(oxygenSupplyLogs.updatedAt)).limit(200);
    res.json({units});
  });

  router.post('/api/v1/logistics/oxygen', withSeed, requireAuth, async (req: AuthRequest, res) => {
    const parsed = z
      .object({
        unitCode: z.string().trim().min(2).max(40),
        location: z.string().trim().min(2).max(120),
        gasType: z.enum(['OXYGEN_CYLINDER', 'MANIFOLD', 'CONCENTRATOR', 'NITROUS_OXIDE']),
        sizeLiters: z.number().int().min(1).max(50000).optional(),
        pressureBar: z.number().int().min(0).max(300).optional(),
        fillPct: z.number().int().min(0).max(100),
        notes: z.string().trim().max(300).optional(),
      })
      .safeParse(req.body);
    if (!parsed.success) {
      res.status(400).json({error: 'Invalid oxygen log payload.'});
      return;
    }
    const actor = await upsertUser(req.user!.uid, req.user!.email ?? '', req.user!.name ?? undefined);
    const [created] = await db
      .insert(oxygenSupplyLogs)
      .values({
        unitCode: parsed.data.unitCode.toUpperCase(),
        location: parsed.data.location,
        gasType: parsed.data.gasType,
        sizeLiters: parsed.data.sizeLiters ?? 40,
        pressureBar: parsed.data.pressureBar ?? Math.round((parsed.data.fillPct / 100) * 200),
        fillPct: parsed.data.fillPct,
        status: deriveOxygenStatus(parsed.data.fillPct),
        notes: parsed.data.notes || '',
        checkedBy: actor.displayName || actor.email,
      })
      .returning();
    res.status(201).json({unit: created});
  });

  router.patch('/api/v1/logistics/oxygen/:id', withSeed, requireAuth, async (req: AuthRequest, res) => {
    const id = Number(req.params['id']);
    if (!Number.isInteger(id) || id <= 0) {
      res.status(400).json({error: 'Invalid unit ID.'});
      return;
    }
    const fillPct = Math.max(0, Math.min(100, Number(req.body?.fillPct ?? 100)));
    const actor = await upsertUser(req.user!.uid, req.user!.email ?? '', req.user!.name ?? undefined);
    const [updated] = await db
      .update(oxygenSupplyLogs)
      .set({
        fillPct,
        pressureBar: Math.round((fillPct / 100) * 200),
        status: deriveOxygenStatus(fillPct),
        checkedBy: actor.displayName || actor.email,
        updatedAt: new Date(),
      })
      .where(eq(oxygenSupplyLogs.id, id))
      .returning();
    res.json({unit: updated});
  });

  // ── 3. Ambulance Fleet Maintenance & Readiness ────────────────────────────
  router.get('/api/v1/logistics/fleet', withSeed, requireAuth, async (_req, res) => {
    const rows = await db.select().from(ambulanceFleetLogs).orderBy(desc(ambulanceFleetLogs.updatedAt)).limit(100);
    res.json({
      vehicles: rows.map((v) => ({...v, readiness: evaluateFleetReadiness(v)})),
    });
  });

  router.post('/api/v1/logistics/fleet', withSeed, requireAuth, async (req: AuthRequest, res) => {
    const parsed = z
      .object({
        vehicleCode: z.string().trim().min(2).max(40),
        plateNumber: z.string().trim().max(40).optional(),
        odometerKm: z.number().int().min(0).max(2000000).optional(),
        fuelLevelPct: z.number().int().min(0).max(100),
        oxygenReady: z.boolean().optional(),
        defibrillatorReady: z.boolean().optional(),
        medsKitReady: z.boolean().optional(),
        nextServiceDate: z.string().max(24).optional(),
        issuesNotes: z.string().trim().max(300).optional(),
        status: z.enum(['READY', 'DISPATCHED', 'MAINTENANCE']).optional(),
      })
      .safeParse(req.body);
    if (!parsed.success) {
      res.status(400).json({error: 'Invalid fleet inspection payload.'});
      return;
    }
    const actor = await upsertUser(req.user!.uid, req.user!.email ?? '', req.user!.name ?? undefined);
    const [created] = await db
      .insert(ambulanceFleetLogs)
      .values({
        vehicleCode: parsed.data.vehicleCode.toUpperCase(),
        plateNumber: parsed.data.plateNumber || '',
        odometerKm: parsed.data.odometerKm ?? 0,
        fuelLevelPct: parsed.data.fuelLevelPct,
        oxygenReady: parsed.data.oxygenReady ?? true,
        defibrillatorReady: parsed.data.defibrillatorReady ?? true,
        medsKitReady: parsed.data.medsKitReady ?? true,
        nextServiceDate: parsed.data.nextServiceDate || '',
        issuesNotes: parsed.data.issuesNotes || '',
        status: parsed.data.status || 'READY',
        inspectedBy: actor.displayName || actor.email,
      })
      .returning();
    res.status(201).json({vehicle: {...created, readiness: evaluateFleetReadiness(created)}});
  });

  router.patch('/api/v1/logistics/fleet/:id', withSeed, requireAuth, async (req, res) => {
    const id = Number(req.params['id']);
    if (!Number.isInteger(id) || id <= 0) {
      res.status(400).json({error: 'Invalid vehicle ID.'});
      return;
    }
    const status = ['READY', 'DISPATCHED', 'MAINTENANCE'].includes(String(req.body?.status))
      ? String(req.body.status)
      : 'READY';
    const [updated] = await db
      .update(ambulanceFleetLogs)
      .set({status, updatedAt: new Date()})
      .where(eq(ambulanceFleetLogs.id, id))
      .returning();
    res.json({vehicle: updated});
  });

  // ── 4. Antimicrobial Stewardship (AMS) Approval Queue ─────────────────────
  router.get('/api/v1/quality/antimicrobial', withSeed, requireAuth, async (_req, res) => {
    const reviews = await db
      .select()
      .from(antimicrobialStewardshipReviews)
      .orderBy(desc(antimicrobialStewardshipReviews.createdAt))
      .limit(200);
    res.json({reviews});
  });

  router.post('/api/v1/quality/antimicrobial', withSeed, requireAuth, async (req: AuthRequest, res) => {
    const parsed = z
      .object({
        patientMrn: z.string().trim().max(64).optional(),
        patientName: z.string().trim().min(2).max(160),
        wardUnit: z.string().trim().min(2).max(100),
        antibioticName: z.string().trim().min(2).max(140),
        indication: z.string().trim().min(2).max(240),
        cultureResult: z.string().trim().max(200).optional(),
        doseDuration: z.string().trim().max(120).optional(),
      })
      .safeParse(req.body);
    if (!parsed.success) {
      res.status(400).json({error: 'Invalid antimicrobial request.'});
      return;
    }
    const actor = await upsertUser(req.user!.uid, req.user!.email ?? '', req.user!.name ?? undefined);
    const [created] = await db
      .insert(antimicrobialStewardshipReviews)
      .values({
        patientMrn: (parsed.data.patientMrn || '').toUpperCase(),
        patientName: parsed.data.patientName,
        wardUnit: parsed.data.wardUnit,
        antibioticName: parsed.data.antibioticName,
        indication: parsed.data.indication,
        cultureResult: parsed.data.cultureResult || 'Pending',
        doseDuration: parsed.data.doseDuration || '',
        approvalStatus: 'PENDING',
        requestedBy: actor.displayName || actor.email,
      })
      .returning();
    res.status(201).json({review: created});
  });

  router.patch('/api/v1/quality/antimicrobial/:id', withSeed, requireAuth, async (req: AuthRequest, res) => {
    const id = Number(req.params['id']);
    const nextStatus = String(req.body?.approvalStatus || 'APPROVED');
    if (!Number.isInteger(id) || id <= 0 || !canApproveAmsReview(nextStatus)) {
      res.status(400).json({error: 'Invalid AMS approval update.'});
      return;
    }
    const actor = await upsertUser(req.user!.uid, req.user!.email ?? '', req.user!.name ?? undefined);
    const [updated] = await db
      .update(antimicrobialStewardshipReviews)
      .set({
        approvalStatus: nextStatus,
        reviewerNotes: typeof req.body?.reviewerNotes === 'string' ? req.body.reviewerNotes : '',
        reviewedBy: actor.displayName || actor.email,
      })
      .where(eq(antimicrobialStewardshipReviews.id, id))
      .returning();
    res.json({review: updated});
  });

  // ── 5. Cardiology ECG / Stress-Test & Dermatology Lesion Registry ─────────
  router.get('/api/v1/clinics/cardiology', withSeed, requireAuth, async (_req, res) => {
    const logs = await db.select().from(cardiologyEcgLogs).orderBy(desc(cardiologyEcgLogs.createdAt)).limit(200);
    res.json({logs});
  });

  router.post('/api/v1/clinics/cardiology', withSeed, requireAuth, async (req: AuthRequest, res) => {
    const parsed = z
      .object({
        patientMrn: z.string().trim().max(64).optional(),
        patientName: z.string().trim().min(2).max(160),
        testType: z.enum(['ECG_12LEAD', 'TREADMILL_STRESS', 'HOLTER', 'ECHO']),
        heartRateBpm: z.number().int().min(20).max(260).optional(),
        rhythm: z.string().trim().max(100).optional(),
        qtcMs: z.number().int().min(250).max(700).optional(),
        stChanges: z.string().trim().max(160).optional(),
        interpretation: z.string().trim().min(2).max(400),
        criticalFlag: z.boolean().optional(),
      })
      .safeParse(req.body);
    if (!parsed.success) {
      res.status(400).json({error: 'Invalid cardiology ECG payload.'});
      return;
    }
    const actor = await upsertUser(req.user!.uid, req.user!.email ?? '', req.user!.name ?? undefined);
    const [created] = await db
      .insert(cardiologyEcgLogs)
      .values({
        patientMrn: (parsed.data.patientMrn || '').toUpperCase(),
        patientName: parsed.data.patientName,
        testType: parsed.data.testType,
        heartRateBpm: parsed.data.heartRateBpm ?? 75,
        rhythm: parsed.data.rhythm || 'Normal Sinus',
        qtcMs: parsed.data.qtcMs ?? 410,
        stChanges: parsed.data.stChanges || 'None',
        interpretation: parsed.data.interpretation,
        criticalFlag: Boolean(parsed.data.criticalFlag),
        cardiologistName: actor.displayName || actor.email,
      })
      .returning();
    res.status(201).json({log: created});
  });

  router.get('/api/v1/clinics/dermatology', withSeed, requireAuth, async (_req, res) => {
    const lesions = await db.select().from(dermatologyLesionLogs).orderBy(desc(dermatologyLesionLogs.createdAt)).limit(200);
    res.json({lesions});
  });

  router.post('/api/v1/clinics/dermatology', withSeed, requireAuth, async (req: AuthRequest, res) => {
    const parsed = z
      .object({
        patientMrn: z.string().trim().max(64).optional(),
        patientName: z.string().trim().min(2).max(160),
        bodySite: z.string().trim().min(2).max(120),
        lesionType: z.enum(['MACULE', 'PAPULE', 'PLAQUE', 'NODULE', 'ULCER', 'NEVUS', 'RASH']),
        sizeMm: z.string().trim().max(32).optional(),
        colorPattern: z.string().trim().max(80).optional(),
        abcdeFlag: z.boolean().optional(),
        biopsyStatus: z.enum(['NONE', 'ORDERED', 'PENDING', 'BENIGN', 'MALIGNANT']).optional(),
        plan: z.string().trim().max(300).optional(),
      })
      .safeParse(req.body);
    if (!parsed.success) {
      res.status(400).json({error: 'Invalid dermatology lesion payload.'});
      return;
    }
    const actor = await upsertUser(req.user!.uid, req.user!.email ?? '', req.user!.name ?? undefined);
    const [created] = await db
      .insert(dermatologyLesionLogs)
      .values({
        patientMrn: (parsed.data.patientMrn || '').toUpperCase(),
        patientName: parsed.data.patientName,
        bodySite: parsed.data.bodySite,
        lesionType: parsed.data.lesionType,
        sizeMm: parsed.data.sizeMm || '',
        colorPattern: parsed.data.colorPattern || '',
        abcdeFlag: Boolean(parsed.data.abcdeFlag),
        biopsyStatus: parsed.data.biopsyStatus || 'NONE',
        plan: parsed.data.plan || '',
        dermatologistName: actor.displayName || actor.email,
      })
      .returning();
    res.status(201).json({lesion: created});
  });

  router.patch('/api/v1/clinics/dermatology/:id', withSeed, requireAuth, async (req, res) => {
    const id = Number(req.params['id']);
    if (!Number.isInteger(id) || id <= 0) {
      res.status(400).json({error: 'Invalid lesion ID.'});
      return;
    }
    const biopsyStatus = ['NONE', 'ORDERED', 'PENDING', 'BENIGN', 'MALIGNANT'].includes(String(req.body?.biopsyStatus))
      ? String(req.body.biopsyStatus)
      : 'BENIGN';
    const [updated] = await db
      .update(dermatologyLesionLogs)
      .set({biopsyStatus})
      .where(eq(dermatologyLesionLogs.id, id))
      .returning();
    res.json({lesion: updated});
  });

  // ── 6. Idempotent Realistic Sample Data Seeder for v1.9.0 ─────────────────
  router.post('/api/v1/seed/v190-demo', withSeed, requireAuth, async (_req, res) => {
    try {
      const plusDays = (d: number) => new Date(Date.now() + d * 86400_000).toISOString().slice(0, 10);
      const inserted: Record<string, number> = {};

      if ((await db.select().from(oxygenSupplyLogs).limit(1)).length === 0) {
        await db.insert(oxygenSupplyLogs).values([
          {unitCode: 'O2-MAN-01', location: 'Central Manifold (ICU/OR)', gasType: 'MANIFOLD', sizeLiters: 500, pressureBar: 170, fillPct: 85, status: 'IN_USE', checkedBy: 'Biomed Tech'},
          {unitCode: 'O2-CYL-14', location: 'Emergency Resus Bay', gasType: 'OXYGEN_CYLINDER', sizeLiters: 40, pressureBar: 36, fillPct: 18, status: 'LOW', notes: 'Schedule cylinder swap before night shift', checkedBy: 'ER Charge RN'},
        ]);
        inserted.oxygen = 2;
      }

      if ((await db.select().from(ambulanceFleetLogs).limit(1)).length === 0) {
        await db.insert(ambulanceFleetLogs).values([
          {vehicleCode: 'AMB-01', plateNumber: 'LT-441-OP', odometerKm: 84210, fuelLevelPct: 78, oxygenReady: true, defibrillatorReady: true, medsKitReady: true, nextServiceDate: plusDays(22), status: 'READY', inspectedBy: 'Fleet Lead'},
          {vehicleCode: 'AMB-02', plateNumber: 'LT-509-OP', odometerKm: 112450, fuelLevelPct: 24, oxygenReady: true, defibrillatorReady: false, medsKitReady: true, nextServiceDate: plusDays(3), issuesNotes: 'Defibrillator battery replacement due', status: 'MAINTENANCE', inspectedBy: 'Fleet Lead'},
        ]);
        inserted.fleet = 2;
      }

      if ((await db.select().from(antimicrobialStewardshipReviews).limit(1)).length === 0) {
        await db.insert(antimicrobialStewardshipReviews).values([
          {patientMrn: 'MRN-1090', patientName: 'Martin Atangana', wardUnit: 'ICU', antibioticName: 'Meropenem 1g IV q8h', indication: 'Hospital-acquired pneumonia', cultureResult: 'Pending sputum MCS', doseDuration: '7 days planned', approvalStatus: 'PENDING', requestedBy: 'Dr. Emmanuel Ndi'},
        ]);
        inserted.ams = 1;
      }

      if ((await db.select().from(cardiologyEcgLogs).limit(1)).length === 0) {
        await db.insert(cardiologyEcgLogs).values([
          {patientMrn: 'MRN-1008', patientName: 'Samuel Eko', testType: 'ECG_12LEAD', heartRateBpm: 98, rhythm: 'Sinus Tachycardia', qtcMs: 428, stChanges: 'None', interpretation: 'Mild sinus tachycardia, no acute ischemic ST elevation', criticalFlag: false, cardiologistName: 'Dr. Mireille Cardio'},
        ]);
        inserted.cardiology = 1;
      }

      if ((await db.select().from(dermatologyLesionLogs).limit(1)).length === 0) {
        await db.insert(dermatologyLesionLogs).values([
          {patientMrn: 'MRN-8004', patientName: 'Jacques Biyik', bodySite: 'Left Upper Back', lesionType: 'NEVUS', sizeMm: '9x7', colorPattern: 'Asymmetric dark brown/black', abcdeFlag: true, biopsyStatus: 'ORDERED', plan: 'Excisional biopsy scheduled next week', dermatologistName: 'Dr. Claire Derm'},
        ]);
        inserted.dermatology = 1;
      }

      res.json({seeded: true, inserted});
    } catch (err) {
      res.status(500).json({error: err instanceof Error ? err.message : 'v1.9.0 demo seeding failed.'});
    }
  });

  return router;
}
