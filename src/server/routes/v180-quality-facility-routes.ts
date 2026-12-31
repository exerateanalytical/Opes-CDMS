/**
 * @module server/routes/v180-quality-facility-routes
 *
 * OPES CDMS v1.8.0 Express router powering:
 * 1. Clinical Quality & Governance: Safety Incidents / Near-Miss & Morbidity/Mortality (M&M) reviews
 * 2. Hospital Support & Facility Ops: CSSD Sterile Trays, Dietary/NPO Hold Board, Housekeeping linked to Ward Beds
 * 3. Extended Specialty Outpatient Clinics: Ophthalmology, Hemodialysis & Oncology Chemotherapy Cycles
 * 4. No-Login Public QR Appointment Booking & Safe Status Lookup (rate-limited, zero private PHI leak)
 * 5. Idempotent Realistic Sample Data Seeder for all v1.8.0 modules
 */
import crypto from 'node:crypto';
import express, {type RequestHandler} from 'express';
import {and, desc, eq} from 'drizzle-orm';
import {z} from 'zod';
import {db} from '../../db/index.ts';
import {
  cssdSterileLoads,
  dietaryMealOrders,
  hemodialysisRuns,
  housekeepingTasks,
  mmCaseReviews,
  oncologyChemoCycles,
  ophthalmologyExams,
  publicAppointmentRequests,
  safetyIncidentReports,
  wardBedStatuses,
} from '../../db/schema.ts';
import {requireAuth, type AuthRequest} from '../../middleware/auth.ts';
import {appendChainedAuditEvent} from '../audit-chain.ts';
import {upsertUser} from '../repository.ts';
import {withSeed} from './route-context.ts';

export function computeDialysisWeightDeltaKg(preWeightKg: string, postWeightKg: string): number | null {
  const pre = Number(preWeightKg);
  const post = Number(postWeightKg);
  if (!Number.isFinite(pre) || !Number.isFinite(post) || pre <= 0 || post <= 0) return null;
  return Math.round((post - pre) * 100) / 100;
}

export function canClearChemoInfusion(flags: {
  preMedsChecked: boolean;
  consentVerified: boolean;
  labsVerified: boolean;
}): boolean {
  return Boolean(flags.preMedsChecked && flags.consentVerified && flags.labsVerified);
}

export function toPublicBookingConfirmation(row: {
  requestCode: string;
  department: string;
  preferredDate: string;
  preferredTime: string;
  status: string;
  createdAt: Date | string;
}) {
  return {
    requestCode: row.requestCode,
    department: row.department,
    preferredDate: row.preferredDate,
    preferredTime: row.preferredTime,
    status: row.status,
    createdAt: row.createdAt,
  };
}

export function createV180QualityFacilityRouter(publicLimiter: RequestHandler): express.Router {
  const router = express.Router();

  // ── 0. No-Login Public QR Appointment Booking & Confirmation Lookup ───────
  router.post('/api/public/appointments', publicLimiter, withSeed, async (req, res) => {
    const parsed = z
      .object({
        patientName: z.string().trim().min(2).max(120),
        phone: z.string().trim().min(5).max(32),
        department: z.string().trim().min(2).max(100),
        preferredDate: z.string().regex(/^\d{4}-\d{2}-\d{2}$/),
        preferredTime: z.string().trim().max(16).optional(),
        reason: z.string().trim().max(240).optional(),
      })
      .safeParse(req.body);
    if (!parsed.success) {
      res.status(400).json({error: 'Please enter valid name, phone, department, and date.'});
      return;
    }
    try {
      const requestCode = `APT-${new Date().toISOString().slice(2, 10).replace(/-/g, '')}-${crypto.randomBytes(2).toString('hex').toUpperCase()}`;
      const [created] = await db
        .insert(publicAppointmentRequests)
        .values({
          requestCode,
          patientName: parsed.data.patientName,
          phone: parsed.data.phone,
          department: parsed.data.department,
          preferredDate: parsed.data.preferredDate,
          preferredTime: parsed.data.preferredTime || '09:00',
          reason: parsed.data.reason || '',
          status: 'PENDING',
        })
        .returning();
      res.status(201).json({confirmation: toPublicBookingConfirmation(created)});
    } catch (err) {
      res.status(500).json({error: err instanceof Error ? err.message : 'Unable to submit booking request.'});
    }
  });

  router.get('/api/public/appointments/:code', publicLimiter, withSeed, async (req, res) => {
    const code = String(req.params['code'] || '').trim().toUpperCase();
    if (!/^APT-\d{6}-[A-Z0-9]{4,8}$/.test(code)) {
      res.status(400).json({error: 'Invalid booking reference format.'});
      return;
    }
    try {
      const [row] = await db
        .select()
        .from(publicAppointmentRequests)
        .where(eq(publicAppointmentRequests.requestCode, code))
        .limit(1);
      if (!row) {
        res.status(404).json({error: 'Booking reference not found.'});
        return;
      }
      res.json({confirmation: toPublicBookingConfirmation(row)});
    } catch (err) {
      res.status(500).json({error: err instanceof Error ? err.message : 'Unable to check booking status.'});
    }
  });

  // ── 1. Clinical Quality: Safety Incidents & Near-Miss Reporting ───────────
  router.get('/api/v1/quality/incidents', withSeed, requireAuth, async (_req, res) => {
    try {
      const incidents = await db
        .select()
        .from(safetyIncidentReports)
        .orderBy(desc(safetyIncidentReports.createdAt))
        .limit(200);
      res.json({incidents});
    } catch (err) {
      res.status(500).json({error: err instanceof Error ? err.message : 'Unable to load safety incidents.'});
    }
  });

  router.post('/api/v1/quality/incidents', withSeed, requireAuth, async (req: AuthRequest, res) => {
    const parsed = z
      .object({
        category: z.enum(['MEDICATION_ERROR', 'NEAR_MISS', 'FALL', 'EQUIPMENT', 'SURGICAL', 'INFECTION', 'OTHER']),
        severity: z.enum(['LOW', 'MODERATE', 'SEVERE', 'SENTINEL']),
        wardUnit: z.string().trim().min(2).max(100),
        patientMrn: z.string().trim().max(64).optional(),
        patientName: z.string().trim().max(160).optional(),
        description: z.string().trim().min(5).max(800),
        rootCause: z.string().trim().max(500).optional(),
        correctiveAction: z.string().trim().max(500).optional(),
      })
      .safeParse(req.body);
    if (!parsed.success) {
      res.status(400).json({error: 'Invalid incident report payload.'});
      return;
    }
    try {
      const actor = await upsertUser(req.user!.uid, req.user!.email ?? '', req.user!.name ?? undefined);
      const actorName = actor.displayName || actor.email;
      const incidentCode = `INC-${new Date().toISOString().slice(2, 10).replace(/-/g, '')}-${crypto.randomBytes(2).toString('hex').toUpperCase()}`;
      const [created] = await db
        .insert(safetyIncidentReports)
        .values({
          incidentCode,
          category: parsed.data.category,
          severity: parsed.data.severity,
          wardUnit: parsed.data.wardUnit,
          patientMrn: (parsed.data.patientMrn || '').toUpperCase(),
          patientName: parsed.data.patientName || '',
          description: parsed.data.description,
          rootCause: parsed.data.rootCause || '',
          correctiveAction: parsed.data.correctiveAction || '',
          status: 'OPEN',
          reportedBy: actorName,
        })
        .returning();
      await appendChainedAuditEvent({
        action: 'SAFETY_INCIDENT_REPORTED',
        actorName,
        actorEmail: actor.email,
        details: {incidentCode, category: parsed.data.category, severity: parsed.data.severity},
      });
      res.status(201).json({incident: created});
    } catch (err) {
      res.status(500).json({error: err instanceof Error ? err.message : 'Unable to save incident report.'});
    }
  });

  router.patch('/api/v1/quality/incidents/:id', withSeed, requireAuth, async (req: AuthRequest, res) => {
    const id = Number(req.params['id']);
    if (!Number.isInteger(id) || id <= 0) {
      res.status(400).json({error: 'Invalid incident ID.'});
      return;
    }
    const parsed = z
      .object({
        status: z.enum(['OPEN', 'INVESTIGATING', 'CLOSED']).optional(),
        rootCause: z.string().trim().max(500).optional(),
        correctiveAction: z.string().trim().max(500).optional(),
      })
      .safeParse(req.body);
    if (!parsed.success) {
      res.status(400).json({error: 'Invalid incident update.'});
      return;
    }
    const actor = await upsertUser(req.user!.uid, req.user!.email ?? '', req.user!.name ?? undefined);
    const [updated] = await db
      .update(safetyIncidentReports)
      .set({
        ...(parsed.data.status ? {status: parsed.data.status} : {}),
        ...(parsed.data.rootCause !== undefined ? {rootCause: parsed.data.rootCause} : {}),
        ...(parsed.data.correctiveAction !== undefined ? {correctiveAction: parsed.data.correctiveAction} : {}),
        reviewedBy: actor.displayName || actor.email,
        updatedAt: new Date(),
      })
      .where(eq(safetyIncidentReports.id, id))
      .returning();
    res.json({incident: updated});
  });

  // ── 2. Morbidity & Mortality (M&M) Case Review Minutes ────────────────────
  router.get('/api/v1/quality/mm-reviews', withSeed, requireAuth, async (_req, res) => {
    try {
      const reviews = await db.select().from(mmCaseReviews).orderBy(desc(mmCaseReviews.createdAt)).limit(150);
      res.json({reviews});
    } catch (err) {
      res.status(500).json({error: err instanceof Error ? err.message : 'Unable to load M&M reviews.'});
    }
  });

  router.post('/api/v1/quality/mm-reviews', withSeed, requireAuth, async (req: AuthRequest, res) => {
    const parsed = z
      .object({
        specialty: z.string().trim().min(2).max(100),
        outcomeType: z.enum(['MORBIDITY', 'MORTALITY', 'NEAR_MISS']),
        patientMrn: z.string().trim().max(64).optional(),
        summary: z.string().trim().min(5).max(1000),
        systemFactors: z.string().trim().max(600).optional(),
        actionItems: z.string().trim().max(600).optional(),
        ownerName: z.string().trim().max(120).optional(),
        reviewDate: z.string().regex(/^\d{4}-\d{2}-\d{2}$/),
      })
      .safeParse(req.body);
    if (!parsed.success) {
      res.status(400).json({error: 'Invalid M&M review payload.'});
      return;
    }
    try {
      const actor = await upsertUser(req.user!.uid, req.user!.email ?? '', req.user!.name ?? undefined);
      const caseRef = `MM-${new Date().toISOString().slice(0, 7).replace('-', '')}-${crypto.randomBytes(2).toString('hex').toUpperCase()}`;
      const [created] = await db
        .insert(mmCaseReviews)
        .values({
          caseRef,
          specialty: parsed.data.specialty,
          outcomeType: parsed.data.outcomeType,
          patientMrn: (parsed.data.patientMrn || '').toUpperCase(),
          summary: parsed.data.summary,
          systemFactors: parsed.data.systemFactors || '',
          actionItems: parsed.data.actionItems || '',
          ownerName: parsed.data.ownerName || '',
          reviewDate: parsed.data.reviewDate,
          status: 'ACTION_OPEN',
          presenterName: actor.displayName || actor.email,
        })
        .returning();
      res.status(201).json({review: created});
    } catch (err) {
      res.status(500).json({error: err instanceof Error ? err.message : 'Unable to save M&M review.'});
    }
  });

  router.patch('/api/v1/quality/mm-reviews/:id', withSeed, requireAuth, async (req, res) => {
    const id = Number(req.params['id']);
    if (!Number.isInteger(id) || id <= 0) {
      res.status(400).json({error: 'Invalid review ID.'});
      return;
    }
    const status = ['DRAFT', 'ACTION_OPEN', 'CLOSED'].includes(String(req.body?.status))
      ? String(req.body.status)
      : 'CLOSED';
    const [updated] = await db.update(mmCaseReviews).set({status}).where(eq(mmCaseReviews.id, id)).returning();
    res.json({review: updated});
  });

  // ── 3. CSSD Sterile Tray Autoclave & Biological Indicator Log ─────────────
  router.get('/api/v1/facility/cssd-loads', withSeed, requireAuth, async (_req, res) => {
    try {
      const loads = await db.select().from(cssdSterileLoads).orderBy(desc(cssdSterileLoads.createdAt)).limit(200);
      res.json({loads});
    } catch (err) {
      res.status(500).json({error: err instanceof Error ? err.message : 'Unable to load CSSD records.'});
    }
  });

  router.post('/api/v1/facility/cssd-loads', withSeed, requireAuth, async (req: AuthRequest, res) => {
    const parsed = z
      .object({
        trayCode: z.string().trim().min(2).max(40),
        trayName: z.string().trim().min(2).max(160),
        autoclaveUnit: z.string().trim().min(2).max(60).optional(),
        tempCelsius: z.number().int().min(100).max(150).optional(),
        pressureBar: z.string().trim().max(16).optional(),
        durationMin: z.number().int().min(1).max(240).optional(),
        chemicalIndicator: z.enum(['PASS', 'FAIL']).optional(),
        bioIndicator: z.enum(['PENDING', 'PASS', 'FAIL']).optional(),
      })
      .safeParse(req.body);
    if (!parsed.success) {
      res.status(400).json({error: 'Invalid CSSD load payload.'});
      return;
    }
    try {
      const actor = await upsertUser(req.user!.uid, req.user!.email ?? '', req.user!.name ?? undefined);
      const loadCode = `CSSD-${new Date().toISOString().slice(2, 10).replace(/-/g, '')}-${crypto.randomBytes(2).toString('hex').toUpperCase()}`;
      const expiryDate = new Date(Date.now() + 30 * 86400_000).toISOString().slice(0, 10);
      const failed = parsed.data.chemicalIndicator === 'FAIL' || parsed.data.bioIndicator === 'FAIL';
      const [created] = await db
        .insert(cssdSterileLoads)
        .values({
          loadCode,
          trayCode: parsed.data.trayCode.toUpperCase(),
          trayName: parsed.data.trayName,
          autoclaveUnit: parsed.data.autoclaveUnit || 'AUTOCLAVE-1',
          tempCelsius: parsed.data.tempCelsius ?? 134,
          pressureBar: parsed.data.pressureBar || '2.1',
          durationMin: parsed.data.durationMin ?? 18,
          chemicalIndicator: parsed.data.chemicalIndicator || 'PASS',
          bioIndicator: parsed.data.bioIndicator || 'PENDING',
          expiryDate,
          status: failed ? 'QUARANTINED' : parsed.data.bioIndicator === 'PASS' ? 'RELEASED' : 'STERILIZED',
          operatorName: actor.displayName || actor.email,
        })
        .returning();
      res.status(201).json({load: created});
    } catch (err) {
      res.status(500).json({error: err instanceof Error ? err.message : 'Unable to save CSSD load.'});
    }
  });

  router.patch('/api/v1/facility/cssd-loads/:id', withSeed, requireAuth, async (req, res) => {
    const id = Number(req.params['id']);
    if (!Number.isInteger(id) || id <= 0) {
      res.status(400).json({error: 'Invalid load ID.'});
      return;
    }
    const bio = ['PENDING', 'PASS', 'FAIL'].includes(String(req.body?.bioIndicator))
      ? String(req.body.bioIndicator)
      : 'PASS';
    const nextStatus = bio === 'FAIL' ? 'QUARANTINED' : bio === 'PASS' ? 'RELEASED' : 'STERILIZED';
    const [updated] = await db
      .update(cssdSterileLoads)
      .set({bioIndicator: bio, status: nextStatus})
      .where(eq(cssdSterileLoads.id, id))
      .returning();
    res.json({load: updated});
  });

  // ── 4. Inpatient Dietary, Therapeutic Meals & NPO Hold Board ──────────────
  router.get('/api/v1/facility/dietary-orders', withSeed, requireAuth, async (_req, res) => {
    try {
      const orders = await db.select().from(dietaryMealOrders).orderBy(desc(dietaryMealOrders.createdAt)).limit(200);
      res.json({orders});
    } catch (err) {
      res.status(500).json({error: err instanceof Error ? err.message : 'Unable to load dietary orders.'});
    }
  });

  router.post('/api/v1/facility/dietary-orders', withSeed, requireAuth, async (req: AuthRequest, res) => {
    const parsed = z
      .object({
        patientMrn: z.string().trim().max(64).optional(),
        patientName: z.string().trim().min(2).max(160),
        wardUnit: z.string().trim().min(2).max(100),
        bedLabel: z.string().trim().max(40).optional(),
        dietType: z.enum(['REGULAR', 'DIABETIC', 'LOW_SODIUM', 'SOFT', 'LIQUID', 'RENAL', 'NPO']),
        mealSlot: z.enum(['BREAKFAST', 'LUNCH', 'DINNER', 'SNACK']).optional(),
        allergies: z.string().trim().max(200).optional(),
        specialInstructions: z.string().trim().max(300).optional(),
        npoHoldFlag: z.boolean().optional(),
      })
      .safeParse(req.body);
    if (!parsed.success) {
      res.status(400).json({error: 'Invalid dietary order.'});
      return;
    }
    try {
      const actor = await upsertUser(req.user!.uid, req.user!.email ?? '', req.user!.name ?? undefined);
      const isNpo = parsed.data.dietType === 'NPO' || Boolean(parsed.data.npoHoldFlag);
      const [created] = await db
        .insert(dietaryMealOrders)
        .values({
          patientMrn: (parsed.data.patientMrn || '').toUpperCase(),
          patientName: parsed.data.patientName,
          wardUnit: parsed.data.wardUnit,
          bedLabel: parsed.data.bedLabel || '',
          dietType: isNpo ? 'NPO' : parsed.data.dietType,
          mealSlot: parsed.data.mealSlot || 'LUNCH',
          allergies: parsed.data.allergies || '',
          specialInstructions: parsed.data.specialInstructions || '',
          npoHoldFlag: isNpo,
          status: isNpo ? 'HELD' : 'ORDERED',
          orderedBy: actor.displayName || actor.email,
        })
        .returning();
      res.status(201).json({order: created});
    } catch (err) {
      res.status(500).json({error: err instanceof Error ? err.message : 'Unable to save meal order.'});
    }
  });

  router.patch('/api/v1/facility/dietary-orders/:id', withSeed, requireAuth, async (req, res) => {
    const id = Number(req.params['id']);
    if (!Number.isInteger(id) || id <= 0) {
      res.status(400).json({error: 'Invalid order ID.'});
      return;
    }
    const status = ['ORDERED', 'PREPARED', 'DELIVERED', 'HELD'].includes(String(req.body?.status))
      ? String(req.body.status)
      : 'DELIVERED';
    const [updated] = await db
      .update(dietaryMealOrders)
      .set({status, npoHoldFlag: status === 'HELD'})
      .where(eq(dietaryMealOrders.id, id))
      .returning();
    res.json({order: updated});
  });

  // ── 5. Housekeeping Terminal Bed Cleaning (linked to Ward Bed Board) ──────
  router.get('/api/v1/facility/housekeeping', withSeed, requireAuth, async (_req, res) => {
    try {
      const tasks = await db.select().from(housekeepingTasks).orderBy(desc(housekeepingTasks.createdAt)).limit(200);
      res.json({tasks});
    } catch (err) {
      res.status(500).json({error: err instanceof Error ? err.message : 'Unable to load housekeeping tasks.'});
    }
  });

  router.post('/api/v1/facility/housekeeping', withSeed, requireAuth, async (req, res) => {
    const parsed = z
      .object({
        wardUnit: z.string().trim().min(2).max(100),
        bedLabel: z.string().trim().min(1).max(40),
        taskType: z.enum(['TERMINAL_CLEAN', 'ROUTINE_CLEAN', 'ISOLATION_DISINFECTION', 'SPILL']).optional(),
        checklistSummary: z.string().trim().max(300).optional(),
        chlorinePpm: z.number().int().min(0).max(10000).optional(),
        assignedTo: z.string().trim().max(120).optional(),
      })
      .safeParse(req.body);
    if (!parsed.success) {
      res.status(400).json({error: 'Invalid housekeeping task.'});
      return;
    }
    try {
      const [created] = await db
        .insert(housekeepingTasks)
        .values({
          wardUnit: parsed.data.wardUnit,
          bedLabel: parsed.data.bedLabel,
          taskType: parsed.data.taskType || 'TERMINAL_CLEAN',
          checklistSummary: parsed.data.checklistSummary || 'High-touch surfaces, rails, mattress, floor, bathroom',
          chlorinePpm: parsed.data.chlorinePpm ?? 1000,
          status: 'PENDING',
          assignedTo: parsed.data.assignedTo || '',
        })
        .returning();
      res.status(201).json({task: created});
    } catch (err) {
      res.status(500).json({error: err instanceof Error ? err.message : 'Unable to create housekeeping task.'});
    }
  });

  router.patch('/api/v1/facility/housekeeping/:id', withSeed, requireAuth, async (req: AuthRequest, res) => {
    const id = Number(req.params['id']);
    if (!Number.isInteger(id) || id <= 0) {
      res.status(400).json({error: 'Invalid task ID.'});
      return;
    }
    const status = ['PENDING', 'IN_PROGRESS', 'VERIFIED_CLEAN'].includes(String(req.body?.status))
      ? String(req.body.status)
      : 'VERIFIED_CLEAN';
    const actor = await upsertUser(req.user!.uid, req.user!.email ?? '', req.user!.name ?? undefined);
    const [updated] = await db
      .update(housekeepingTasks)
      .set({
        status,
        ...(status === 'VERIFIED_CLEAN'
          ? {verifiedBy: actor.displayName || actor.email, verifiedAt: new Date()}
          : {}),
      })
      .where(eq(housekeepingTasks.id, id))
      .returning();

    // Auto-flip matching ward bed from CLEANING -> AVAILABLE upon housekeeping sign-off
    if (updated && status === 'VERIFIED_CLEAN') {
      await db
        .update(wardBedStatuses)
        .set({status: 'AVAILABLE', updatedAt: new Date()})
        .where(
          and(
            eq(wardBedStatuses.wardUnit, updated.wardUnit),
            eq(wardBedStatuses.bedLabel, updated.bedLabel),
            eq(wardBedStatuses.status, 'CLEANING'),
          ),
        );
    }
    res.json({task: updated});
  });

  // ── 6. Ophthalmology, Hemodialysis & Oncology Chemotherapy Clinics ────────
  router.get('/api/v1/clinics/ophthalmology', withSeed, requireAuth, async (_req, res) => {
    const exams = await db.select().from(ophthalmologyExams).orderBy(desc(ophthalmologyExams.createdAt)).limit(200);
    res.json({exams});
  });

  router.post('/api/v1/clinics/ophthalmology', withSeed, requireAuth, async (req: AuthRequest, res) => {
    const parsed = z
      .object({
        patientMrn: z.string().trim().max(64).optional(),
        patientName: z.string().trim().min(2).max(160),
        vaRight: z.string().trim().max(24).optional(),
        vaLeft: z.string().trim().max(24).optional(),
        iopRightMmhg: z.number().int().min(0).max(80).optional(),
        iopLeftMmhg: z.number().int().min(0).max(80).optional(),
        refractionOd: z.string().trim().max(60).optional(),
        refractionOs: z.string().trim().max(60).optional(),
        slitLampFindings: z.string().trim().max(400).optional(),
        diagnosis: z.string().trim().max(200).optional(),
        plan: z.string().trim().max(300).optional(),
      })
      .safeParse(req.body);
    if (!parsed.success) {
      res.status(400).json({error: 'Invalid ophthalmology exam payload.'});
      return;
    }
    const actor = await upsertUser(req.user!.uid, req.user!.email ?? '', req.user!.name ?? undefined);
    const [created] = await db
      .insert(ophthalmologyExams)
      .values({
        patientMrn: (parsed.data.patientMrn || '').toUpperCase(),
        patientName: parsed.data.patientName,
        vaRight: parsed.data.vaRight || '6/6',
        vaLeft: parsed.data.vaLeft || '6/6',
        iopRightMmhg: parsed.data.iopRightMmhg ?? 14,
        iopLeftMmhg: parsed.data.iopLeftMmhg ?? 14,
        refractionOd: parsed.data.refractionOd || '',
        refractionOs: parsed.data.refractionOs || '',
        slitLampFindings: parsed.data.slitLampFindings || '',
        diagnosis: parsed.data.diagnosis || '',
        plan: parsed.data.plan || '',
        examinerName: actor.displayName || actor.email,
      })
      .returning();
    res.status(201).json({exam: created});
  });

  router.get('/api/v1/clinics/dialysis', withSeed, requireAuth, async (_req, res) => {
    const runs = await db.select().from(hemodialysisRuns).orderBy(desc(hemodialysisRuns.createdAt)).limit(200);
    res.json({runs});
  });

  router.post('/api/v1/clinics/dialysis', withSeed, requireAuth, async (req: AuthRequest, res) => {
    const parsed = z
      .object({
        patientMrn: z.string().trim().max(64).optional(),
        patientName: z.string().trim().min(2).max(160),
        sessionNumber: z.number().int().min(1).max(5000).optional(),
        vascularAccess: z.enum(['AV_FISTULA', 'AV_GRAFT', 'CATHETER']).optional(),
        preWeightKg: z.string().trim().min(1).max(16),
        postWeightKg: z.string().trim().max(16).optional(),
        targetUfMl: z.number().int().min(0).max(8000).optional(),
        achievedUfMl: z.number().int().min(0).max(8000).optional(),
        durationMin: z.number().int().min(30).max(480).optional(),
        preBp: z.string().trim().max(24).optional(),
        postBp: z.string().trim().max(24).optional(),
        complications: z.string().trim().max(300).optional(),
      })
      .safeParse(req.body);
    if (!parsed.success) {
      res.status(400).json({error: 'Invalid hemodialysis run payload.'});
      return;
    }
    const actor = await upsertUser(req.user!.uid, req.user!.email ?? '', req.user!.name ?? undefined);
    const [created] = await db
      .insert(hemodialysisRuns)
      .values({
        patientMrn: (parsed.data.patientMrn || '').toUpperCase(),
        patientName: parsed.data.patientName,
        sessionNumber: parsed.data.sessionNumber ?? 1,
        vascularAccess: parsed.data.vascularAccess || 'AV_FISTULA',
        preWeightKg: parsed.data.preWeightKg,
        postWeightKg: parsed.data.postWeightKg || '',
        targetUfMl: parsed.data.targetUfMl ?? 2000,
        achievedUfMl: parsed.data.achievedUfMl ?? 0,
        durationMin: parsed.data.durationMin ?? 240,
        preBp: parsed.data.preBp || '',
        postBp: parsed.data.postBp || '',
        complications: parsed.data.complications || '',
        status: parsed.data.postWeightKg ? 'COMPLETED' : 'IN_PROGRESS',
        nurseName: actor.displayName || actor.email,
      })
      .returning();
    res.status(201).json({run: created});
  });

  router.patch('/api/v1/clinics/dialysis/:id', withSeed, requireAuth, async (req, res) => {
    const id = Number(req.params['id']);
    if (!Number.isInteger(id) || id <= 0) {
      res.status(400).json({error: 'Invalid run ID.'});
      return;
    }
    const [updated] = await db
      .update(hemodialysisRuns)
      .set({
        status: String(req.body?.status || 'COMPLETED'),
        ...(typeof req.body?.postWeightKg === 'string' ? {postWeightKg: req.body.postWeightKg} : {}),
        ...(Number.isFinite(Number(req.body?.achievedUfMl)) ? {achievedUfMl: Number(req.body.achievedUfMl)} : {}),
        ...(typeof req.body?.postBp === 'string' ? {postBp: req.body.postBp} : {}),
      })
      .where(eq(hemodialysisRuns.id, id))
      .returning();
    res.json({run: updated});
  });

  router.get('/api/v1/clinics/oncology', withSeed, requireAuth, async (_req, res) => {
    const cycles = await db.select().from(oncologyChemoCycles).orderBy(desc(oncologyChemoCycles.createdAt)).limit(200);
    res.json({cycles});
  });

  router.post('/api/v1/clinics/oncology', withSeed, requireAuth, async (req: AuthRequest, res) => {
    const parsed = z
      .object({
        patientMrn: z.string().trim().max(64).optional(),
        patientName: z.string().trim().min(2).max(160),
        diagnosis: z.string().trim().max(200).optional(),
        regimenName: z.string().trim().min(2).max(120),
        cycleNumber: z.number().int().min(1).max(100).optional(),
        totalCycles: z.number().int().min(1).max(100).optional(),
        plannedDate: z.string().regex(/^\d{4}-\d{2}-\d{2}$/),
        bsaM2: z.string().trim().max(16).optional(),
        preMedsChecked: z.boolean().optional(),
        consentVerified: z.boolean().optional(),
        labsVerified: z.boolean().optional(),
        toxicityNotes: z.string().trim().max(400).optional(),
      })
      .safeParse(req.body);
    if (!parsed.success) {
      res.status(400).json({error: 'Invalid chemotherapy cycle payload.'});
      return;
    }
    const actor = await upsertUser(req.user!.uid, req.user!.email ?? '', req.user!.name ?? undefined);
    const cleared = canClearChemoInfusion({
      preMedsChecked: Boolean(parsed.data.preMedsChecked),
      consentVerified: Boolean(parsed.data.consentVerified),
      labsVerified: Boolean(parsed.data.labsVerified),
    });
    const [created] = await db
      .insert(oncologyChemoCycles)
      .values({
        patientMrn: (parsed.data.patientMrn || '').toUpperCase(),
        patientName: parsed.data.patientName,
        diagnosis: parsed.data.diagnosis || '',
        regimenName: parsed.data.regimenName,
        cycleNumber: parsed.data.cycleNumber ?? 1,
        totalCycles: parsed.data.totalCycles ?? 6,
        plannedDate: parsed.data.plannedDate,
        bsaM2: parsed.data.bsaM2 || '1.75',
        preMedsChecked: Boolean(parsed.data.preMedsChecked),
        consentVerified: Boolean(parsed.data.consentVerified),
        labsVerified: Boolean(parsed.data.labsVerified),
        infusionStatus: cleared ? 'CLEARED' : 'PLANNED',
        toxicityNotes: parsed.data.toxicityNotes || '',
        oncologistName: actor.displayName || actor.email,
      })
      .returning();
    res.status(201).json({cycle: created});
  });

  router.patch('/api/v1/clinics/oncology/:id', withSeed, requireAuth, async (req, res) => {
    const id = Number(req.params['id']);
    if (!Number.isInteger(id) || id <= 0) {
      res.status(400).json({error: 'Invalid cycle ID.'});
      return;
    }
    const [existing] = await db.select().from(oncologyChemoCycles).where(eq(oncologyChemoCycles.id, id)).limit(1);
    if (!existing) {
      res.status(404).json({error: 'Cycle not found.'});
      return;
    }
    const nextFlags = {
      preMedsChecked: typeof req.body?.preMedsChecked === 'boolean' ? req.body.preMedsChecked : existing.preMedsChecked,
      consentVerified: typeof req.body?.consentVerified === 'boolean' ? req.body.consentVerified : existing.consentVerified,
      labsVerified: typeof req.body?.labsVerified === 'boolean' ? req.body.labsVerified : existing.labsVerified,
    };
    let nextStatus = String(req.body?.infusionStatus || existing.infusionStatus);
    if ((nextStatus === 'INFUSING' || nextStatus === 'CLEARED') && !canClearChemoInfusion(nextFlags)) {
      res.status(400).json({error: 'Complete Pre-Meds, Consent, and Labs checks before clearing infusion.'});
      return;
    }
    if (nextStatus === 'PLANNED' && canClearChemoInfusion(nextFlags)) {
      nextStatus = 'CLEARED';
    }
    const [updated] = await db
      .update(oncologyChemoCycles)
      .set({...nextFlags, infusionStatus: nextStatus})
      .where(eq(oncologyChemoCycles.id, id))
      .returning();
    res.json({cycle: updated});
  });

  // ── 7. Idempotent Realistic Sample Data Seeder for v1.8.0 ─────────────────
  router.post('/api/v1/seed/v180-demo', withSeed, requireAuth, async (_req, res) => {
    try {
      const today = new Date().toISOString().slice(0, 10);
      const plusDays = (d: number) => new Date(Date.now() + d * 86400_000).toISOString().slice(0, 10);
      const inserted: Record<string, number> = {};

      if ((await db.select().from(safetyIncidentReports).limit(1)).length === 0) {
        await db.insert(safetyIncidentReports).values([
          {incidentCode: 'INC-DEMO-001', category: 'NEAR_MISS', severity: 'LOW', wardUnit: 'Medical Ward', patientMrn: 'MRN-1002', patientName: 'Paul Mbarga', description: 'Look-alike vial flagged during double-check before IV draw.', rootCause: 'Similar shelf bin placement in med room', correctiveAction: 'Separated high-alert vials with tall-man labeling', status: 'INVESTIGATING', reportedBy: 'Nurse Grace'},
          {incidentCode: 'INC-DEMO-002', category: 'FALL', severity: 'MODERATE', wardUnit: 'Surgery Ward', description: 'Assisted slip near bedside rail; zero injury on exam.', rootCause: 'Wet floor after cleaning', correctiveAction: 'Non-slip mat & mandatory wet-floor signage', status: 'CLOSED', reportedBy: 'Charge Nurse Eric', reviewedBy: 'Quality Lead'},
        ]);
        inserted.incidents = 2;
      }

      if ((await db.select().from(mmCaseReviews).limit(1)).length === 0) {
        await db.insert(mmCaseReviews).values([
          {caseRef: 'MM-DEMO-001', specialty: 'Obstetrics & Gynecology', outcomeType: 'NEAR_MISS', patientMrn: 'MRN-1001', summary: 'Delayed blood crossmatch during postpartum hemorrhage drill.', systemFactors: 'Manual phone handover slowed reserve pickup', actionItems: 'Adopt direct Blood Bank dashboard alert & MTP checklist', ownerName: 'Dr. Emmanuel Ndi', reviewDate: today, status: 'ACTION_OPEN', presenterName: 'Quality Lead'},
        ]);
        inserted.mmReviews = 1;
      }

      if ((await db.select().from(cssdSterileLoads).limit(1)).length === 0) {
        await db.insert(cssdSterileLoads).values([
          {loadCode: 'CSSD-DEMO-001', trayCode: 'OR-CS-01', trayName: 'Cesarean Section Instrument Tray', autoclaveUnit: 'AUTOCLAVE-1', tempCelsius: 134, pressureBar: '2.1', durationMin: 18, chemicalIndicator: 'PASS', bioIndicator: 'PASS', expiryDate: plusDays(30), status: 'RELEASED', operatorName: 'CSSD Tech Paul'},
          {loadCode: 'CSSD-DEMO-002', trayCode: 'OR-LAP-04', trayName: 'General Laparotomy Set', autoclaveUnit: 'AUTOCLAVE-2', tempCelsius: 134, pressureBar: '2.1', durationMin: 18, chemicalIndicator: 'PASS', bioIndicator: 'PENDING', expiryDate: plusDays(30), status: 'STERILIZED', operatorName: 'CSSD Tech Paul'},
        ]);
        inserted.cssd = 2;
      }

      if ((await db.select().from(dietaryMealOrders).limit(1)).length === 0) {
        await db.insert(dietaryMealOrders).values([
          {patientMrn: 'MRN-4001', patientName: 'Hélène Tchuente', wardUnit: 'Medical Ward', bedLabel: 'Bed 2', dietType: 'DIABETIC', mealSlot: 'LUNCH', allergies: 'Shellfish', specialInstructions: 'Low glycemic carbs, no added sugar', npoHoldFlag: false, status: 'ORDERED', orderedBy: 'Ward Nurse'},
          {patientMrn: 'MRN-1001', patientName: 'Marie Ngono', wardUnit: 'Maternity', bedLabel: 'Bed 1', dietType: 'NPO', mealSlot: 'LUNCH', allergies: 'None', specialInstructions: 'Pre-op fasting since midnight', npoHoldFlag: true, status: 'HELD', orderedBy: 'Surgical Team'},
        ]);
        inserted.dietary = 2;
      }

      if ((await db.select().from(housekeepingTasks).limit(1)).length === 0) {
        await db.insert(housekeepingTasks).values([
          {wardUnit: 'Surgery Ward', bedLabel: 'Bed 4', taskType: 'TERMINAL_CLEAN', checklistSummary: 'Rails, IV pole, mattress, floor, bathroom', chlorinePpm: 1000, status: 'PENDING', assignedTo: 'Housekeeping Team A'},
        ]);
        inserted.housekeeping = 1;
      }

      if ((await db.select().from(ophthalmologyExams).limit(1)).length === 0) {
        await db.insert(ophthalmologyExams).values([
          {patientMrn: 'MRN-5001', patientName: 'Jean-Paul Eyenga', vaRight: '6/12', vaLeft: '6/9', iopRightMmhg: 23, iopLeftMmhg: 16, refractionOd: '-1.25 / -0.50 x 90', refractionOs: '-0.75 DS', slitLampFindings: 'Mild cortical lens opacity OD', diagnosis: 'Ocular hypertension OD, early cataract', plan: 'Timolol 0.5% OD BID, repeat IOP in 4 weeks', examinerName: 'Dr. Sandrine Eye'},
        ]);
        inserted.ophthalmology = 1;
      }

      if ((await db.select().from(hemodialysisRuns).limit(1)).length === 0) {
        await db.insert(hemodialysisRuns).values([
          {patientMrn: 'MRN-6002', patientName: 'Albertine Ngo', sessionNumber: 42, vascularAccess: 'AV_FISTULA', preWeightKg: '68.4', postWeightKg: '66.1', targetUfMl: 2300, achievedUfMl: 2300, durationMin: 240, preBp: '148/88', postBp: '126/78', complications: 'Tolerated well, no cramps', status: 'COMPLETED', nurseName: 'Dialysis RN Patrick'},
        ]);
        inserted.dialysis = 1;
      }

      if ((await db.select().from(oncologyChemoCycles).limit(1)).length === 0) {
        await db.insert(oncologyChemoCycles).values([
          {patientMrn: 'MRN-7001', patientName: 'Yvonne Manga', diagnosis: 'Stage II Breast Carcinoma', regimenName: 'AC (Doxorubicin + Cyclophosphamide)', cycleNumber: 3, totalCycles: 4, plannedDate: today, bsaM2: '1.68', preMedsChecked: true, consentVerified: true, labsVerified: true, infusionStatus: 'CLEARED', oncologistName: 'Dr. Michel Onco'},
        ]);
        inserted.oncology = 1;
      }

      res.json({seeded: true, inserted});
    } catch (err) {
      res.status(500).json({error: err instanceof Error ? err.message : 'v1.8.0 demo seeding failed.'});
    }
  });

  return router;
}
