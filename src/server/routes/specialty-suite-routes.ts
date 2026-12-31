/**
 * @module server/routes/specialty-suite-routes
 *
 * OPES CDMS v1.5.0 Express router powering:
 * 1. Operating Theatre (OR) board & WHO Surgical Safety Checklist (Sign In / Time Out / Sign Out)
 * 2. Blood Bank inventory, crossmatch reservation & transfusion reaction logging
 * 3. Interactive Labor Partograph & newborn APGAR delivery records
 * 4. Pediatric growth tracking & EPI vaccination schedule logs
 * 5. Biomedical asset register & preventive maintenance (PM) overdue alerts
 * 6. Workforce duty roster, on-call swap requests, clock-in/out & overtime tracking
 * 7. Staff professional license & certification expiry tracker
 * 8. Sequential Birth & Death civil-registry certificate numbering
 * 9. Pharmacy supply chain: FEFO batch expiry sort, PO/GRN intake, ward stock requisitions & reorder suggestions
 * 10. One-click Accreditation Evidence Pack exporter (JSON/CSV/printable summary)
 */
import crypto from 'node:crypto';
import express from 'express';
import {desc, eq} from 'drizzle-orm';
import {z} from 'zod';
import {db} from '../../db/index.ts';
import {
  auditEvents,
  biomedicalAssets,
  bloodBankUnits,
  civilRegistryCertificates,
  emarMedicationOrders,
  maternityPartographLogs,
  pediatricGrowthEpiLogs,
  pharmacyInventoryItems,
  pharmacyPurchaseOrders,
  revenueApprovalRequests,
  staffCredentials,
  staffRosterShifts,
  surgicalCases,
  wardStockRequisitions,
} from '../../db/schema.ts';
import {requireAuth, type AuthRequest} from '../../middleware/auth.ts';
import {appendChainedAuditEvent} from '../audit-chain.ts';
import {broadcastRealtimeAlert} from '../collab.ts';
import {upsertUser} from '../repository.ts';
import {withSeed} from './route-context.ts';

function daysUntilIso(dateIso: string): number | null {
  if (!dateIso || !/^\d{4}-\d{2}-\d{2}/.test(dateIso)) return null;
  const target = Date.parse(dateIso.slice(0, 10));
  if (!Number.isFinite(target)) return null;
  return Math.ceil((target - Date.now()) / 86400_000);
}

export function createSpecialtySuiteRouter(): express.Router {
  const router = express.Router();

  // ── 1. Operating Theatre (OR) Board & WHO Surgical Safety Checklist ───────
  router.get('/api/v1/specialty/or-cases', withSeed, requireAuth, async (_req, res) => {
    try {
      const cases = await db.select().from(surgicalCases).orderBy(desc(surgicalCases.updatedAt)).limit(150);
      res.json({cases});
    } catch (err) {
      res.status(500).json({error: err instanceof Error ? err.message : 'Unable to load OR cases.'});
    }
  });

  router.post('/api/v1/specialty/or-cases', withSeed, requireAuth, async (req: AuthRequest, res) => {
    const parsed = z
      .object({
        patientMrn: z.string().trim().max(64).optional(),
        patientName: z.string().trim().min(2).max(160),
        procedureName: z.string().trim().min(2).max(200),
        theatreRoom: z.string().trim().max(40).optional(),
        surgeonName: z.string().trim().max(120).optional(),
        anesthetistName: z.string().trim().max(120).optional(),
        scheduledAt: z.string().trim().min(4).max(40),
        estimatedMinutes: z.number().int().min(10).max(960).optional(),
      })
      .safeParse(req.body);
    if (!parsed.success) {
      res.status(400).json({error: 'Invalid OR case payload.', issues: parsed.error.issues});
      return;
    }
    try {
      const actor = await upsertUser(req.user!.uid, req.user!.email ?? '', req.user!.name ?? undefined);
      const actorName = actor.displayName || actor.email;
      const caseNumber = `OR-${new Date().getFullYear()}-${crypto.randomBytes(2).toString('hex').toUpperCase()}`;
      const [created] = await db
        .insert(surgicalCases)
        .values({
          caseNumber,
          patientMrn: (parsed.data.patientMrn || '').toUpperCase(),
          patientName: parsed.data.patientName,
          procedureName: parsed.data.procedureName,
          theatreRoom: parsed.data.theatreRoom || 'OR-1',
          surgeonName: parsed.data.surgeonName || '',
          anesthetistName: parsed.data.anesthetistName || '',
          scheduledAt: parsed.data.scheduledAt,
          estimatedMinutes: parsed.data.estimatedMinutes ?? 60,
          status: 'SCHEDULED',
          createdBy: actorName,
        })
        .returning();
      await appendChainedAuditEvent({
        action: 'OR_CASE_SCHEDULED',
        actorName,
        actorEmail: actor.email,
        details: {caseNumber, procedureName: created.procedureName, theatreRoom: created.theatreRoom},
      });
      res.status(201).json({orCase: created});
    } catch (err) {
      res.status(500).json({error: err instanceof Error ? err.message : 'Unable to schedule OR case.'});
    }
  });

  router.patch('/api/v1/specialty/or-cases/:id', withSeed, requireAuth, async (req: AuthRequest, res) => {
    const id = Number(req.params['id']);
    if (!Number.isInteger(id) || id <= 0) {
      res.status(400).json({error: 'Invalid case ID.'});
      return;
    }
    const parsed = z
      .object({
        status: z.enum(['SCHEDULED', 'PRE_OP', 'IN_THEATRE', 'RECOVERY', 'COMPLETED', 'CANCELLED']).optional(),
        whoSignInDone: z.boolean().optional(),
        whoTimeOutDone: z.boolean().optional(),
        whoSignOutDone: z.boolean().optional(),
        checklistNotes: z.string().trim().max(600).optional(),
      })
      .safeParse(req.body);
    if (!parsed.success) {
      res.status(400).json({error: 'Invalid OR case update.'});
      return;
    }
    try {
      const actor = await upsertUser(req.user!.uid, req.user!.email ?? '', req.user!.name ?? undefined);
      const actorName = actor.displayName || actor.email;
      const [existing] = await db.select().from(surgicalCases).where(eq(surgicalCases.id, id)).limit(1);
      if (!existing) {
        res.status(404).json({error: 'OR case not found.'});
        return;
      }
      const nextSignIn = parsed.data.whoSignInDone ?? existing.whoSignInDone;
      const nextTimeOut = parsed.data.whoTimeOutDone ?? existing.whoTimeOutDone;
      const nextSignOut = parsed.data.whoSignOutDone ?? existing.whoSignOutDone;
      const [updated] = await db
        .update(surgicalCases)
        .set({
          status: parsed.data.status ?? existing.status,
          whoSignInDone: nextSignIn,
          whoTimeOutDone: nextTimeOut,
          whoSignOutDone: nextSignOut,
          checklistNotes: parsed.data.checklistNotes ?? existing.checklistNotes,
          updatedAt: new Date(),
        })
        .where(eq(surgicalCases.id, id))
        .returning();
      await appendChainedAuditEvent({
        action: 'OR_WHO_CHECKLIST_UPDATED',
        actorName,
        actorEmail: actor.email,
        details: {
          caseNumber: updated.caseNumber,
          status: updated.status,
          signIn: nextSignIn,
          timeOut: nextTimeOut,
          signOut: nextSignOut,
        },
      });
      res.json({orCase: updated});
    } catch (err) {
      res.status(500).json({error: err instanceof Error ? err.message : 'Unable to update OR case.'});
    }
  });

  // ── 2. Blood Bank Inventory, Crossmatch & Transfusion Reaction Log ────────
  router.get('/api/v1/specialty/blood-bank', withSeed, requireAuth, async (_req, res) => {
    try {
      const units = await db.select().from(bloodBankUnits).orderBy(bloodBankUnits.expiryDate).limit(200);
      const enriched = units.map((u) => {
        const dte = daysUntilIso(u.expiryDate);
        return {...u, daysToExpiry: dte, expiringSoon: dte !== null && dte >= 0 && dte <= 7, isExpired: dte !== null && dte < 0};
      });
      res.json({units: enriched});
    } catch (err) {
      res.status(500).json({error: err instanceof Error ? err.message : 'Unable to load blood bank inventory.'});
    }
  });

  router.post('/api/v1/specialty/blood-bank', withSeed, requireAuth, async (req: AuthRequest, res) => {
    const parsed = z
      .object({
        bloodGroup: z.enum(['O+', 'O-', 'A+', 'A-', 'B+', 'B-', 'AB+', 'AB-']),
        component: z.enum(['WHOLE_BLOOD', 'PRBC', 'FFP', 'PLATELETS']).optional(),
        volumeMl: z.number().int().min(50).max(1000).optional(),
        donorRef: z.string().trim().max(80).optional(),
        collectionDate: z.string().regex(/^\d{4}-\d{2}-\d{2}$/),
        expiryDate: z.string().regex(/^\d{4}-\d{2}-\d{2}$/),
      })
      .safeParse(req.body);
    if (!parsed.success) {
      res.status(400).json({error: 'Invalid blood unit payload.', issues: parsed.error.issues});
      return;
    }
    try {
      const actor = await upsertUser(req.user!.uid, req.user!.email ?? '', req.user!.name ?? undefined);
      const actorName = actor.displayName || actor.email;
      const unitCode = `BB-${parsed.data.bloodGroup.replace('+', 'P').replace('-', 'N')}-${crypto.randomBytes(2).toString('hex').toUpperCase()}`;
      const [created] = await db
        .insert(bloodBankUnits)
        .values({
          unitCode,
          bloodGroup: parsed.data.bloodGroup,
          component: parsed.data.component || 'WHOLE_BLOOD',
          volumeMl: parsed.data.volumeMl ?? 450,
          donorRef: parsed.data.donorRef || '',
          collectionDate: parsed.data.collectionDate,
          expiryDate: parsed.data.expiryDate,
          status: 'AVAILABLE',
          updatedBy: actorName,
        })
        .returning();
      res.status(201).json({unit: created});
    } catch (err) {
      res.status(500).json({error: err instanceof Error ? err.message : 'Unable to register blood unit.'});
    }
  });

  router.patch('/api/v1/specialty/blood-bank/:id', withSeed, requireAuth, async (req: AuthRequest, res) => {
    const id = Number(req.params['id']);
    if (!Number.isInteger(id) || id <= 0) {
      res.status(400).json({error: 'Invalid unit ID.'});
      return;
    }
    const parsed = z
      .object({
        status: z.enum(['AVAILABLE', 'RESERVED', 'TRANSFUSED', 'QUARANTINED', 'EXPIRED']).optional(),
        reservedForMrn: z.string().trim().max(64).optional(),
        reservedForName: z.string().trim().max(160).optional(),
        crossmatchResult: z.enum(['', 'COMPATIBLE', 'INCOMPATIBLE', 'PENDING']).optional(),
        transfusionNotes: z.string().trim().max(500).optional(),
        reactionFlag: z.boolean().optional(),
      })
      .safeParse(req.body);
    if (!parsed.success) {
      res.status(400).json({error: 'Invalid blood unit update.'});
      return;
    }
    try {
      const actor = await upsertUser(req.user!.uid, req.user!.email ?? '', req.user!.name ?? undefined);
      const actorName = actor.displayName || actor.email;
      const [existing] = await db.select().from(bloodBankUnits).where(eq(bloodBankUnits.id, id)).limit(1);
      if (!existing) {
        res.status(404).json({error: 'Blood unit not found.'});
        return;
      }
      const nextReaction = parsed.data.reactionFlag ?? existing.reactionFlag;
      const [updated] = await db
        .update(bloodBankUnits)
        .set({
          status: parsed.data.status ?? existing.status,
          reservedForMrn: parsed.data.reservedForMrn !== undefined ? parsed.data.reservedForMrn.toUpperCase() : existing.reservedForMrn,
          reservedForName: parsed.data.reservedForName ?? existing.reservedForName,
          crossmatchResult: parsed.data.crossmatchResult ?? existing.crossmatchResult,
          transfusionNotes: parsed.data.transfusionNotes ?? existing.transfusionNotes,
          reactionFlag: nextReaction,
          updatedBy: actorName,
          updatedAt: new Date(),
        })
        .where(eq(bloodBankUnits.id, id))
        .returning();

      if (nextReaction && !existing.reactionFlag) {
        broadcastRealtimeAlert({
          kind: 'TRANSFUSION_REACTION',
          title: `STAT: Transfusion Reaction Flagged (${updated.unitCode})`,
          subtitle: `${updated.reservedForName || 'Patient'} (${updated.reservedForMrn || 'N/A'}) · Group ${updated.bloodGroup}. ${updated.transfusionNotes || 'Immediate physician evaluation required.'}`,
        });
      }
      await appendChainedAuditEvent({
        action: nextReaction ? 'BLOOD_TRANSFUSION_REACTION' : 'BLOOD_UNIT_UPDATED',
        actorName,
        actorEmail: actor.email,
        details: {unitCode: updated.unitCode, status: updated.status, crossmatchResult: updated.crossmatchResult, reactionFlag: nextReaction},
      });
      res.json({unit: updated});
    } catch (err) {
      res.status(500).json({error: err instanceof Error ? err.message : 'Unable to update blood unit.'});
    }
  });

  // ── 3. Interactive Labor Partograph & Newborn APGAR Delivery Sheet ────────
  router.get('/api/v1/specialty/maternity', withSeed, requireAuth, async (req, res) => {
    try {
      const mrn = typeof req.query['patientMrn'] === 'string' ? req.query['patientMrn'].trim().toUpperCase() : '';
      const base = db.select().from(maternityPartographLogs);
      const logs = await (mrn ? base.where(eq(maternityPartographLogs.patientMrn, mrn)) : base)
        .orderBy(desc(maternityPartographLogs.recordedAt))
        .limit(150);
      res.json({logs});
    } catch (err) {
      res.status(500).json({error: err instanceof Error ? err.message : 'Unable to load partograph logs.'});
    }
  });

  router.post('/api/v1/specialty/maternity', withSeed, requireAuth, async (req: AuthRequest, res) => {
    const parsed = z
      .object({
        patientMrn: z.string().trim().max(64).optional(),
        patientName: z.string().trim().min(2).max(160),
        gravidaPara: z.string().trim().max(40).optional(),
        hoursInLabor: z.number().int().min(0).max(48),
        cervicalDilationCm: z.number().int().min(0).max(10),
        fetalHeartRateBpm: z.number().int().min(50).max(240),
        contractionsPer10m: z.number().int().min(0).max(10).optional(),
        membraneStatus: z.enum(['INTACT', 'CLEAR', 'MECONIUM']).optional(),
        apgar1: z.number().int().min(0).max(10).nullable().optional(),
        apgar5: z.number().int().min(0).max(10).nullable().optional(),
        apgar10: z.number().int().min(0).max(10).nullable().optional(),
        birthWeightGrams: z.number().int().min(300).max(7000).nullable().optional(),
        deliveryMode: z.enum(['', 'SVD', 'C_SECTION', 'ASSISTED']).optional(),
        notes: z.string().trim().max(500).optional(),
      })
      .safeParse(req.body);
    if (!parsed.success) {
      res.status(400).json({error: 'Invalid partograph entry.', issues: parsed.error.issues});
      return;
    }
    try {
      const actor = await upsertUser(req.user!.uid, req.user!.email ?? '', req.user!.name ?? undefined);
      const actorName = actor.displayName || actor.email;
      const d = parsed.data;
      const [created] = await db
        .insert(maternityPartographLogs)
        .values({
          patientMrn: (d.patientMrn || '').toUpperCase(),
          patientName: d.patientName,
          deliveryRef: `DEL-${new Date().toISOString().slice(2, 10).replace(/-/g, '')}`,
          gravidaPara: d.gravidaPara || '',
          hoursInLabor: d.hoursInLabor,
          cervicalDilationCm: d.cervicalDilationCm,
          fetalHeartRateBpm: d.fetalHeartRateBpm,
          contractionsPer10m: d.contractionsPer10m ?? 3,
          membraneStatus: d.membraneStatus || 'INTACT',
          apgar1: d.apgar1 ?? null,
          apgar5: d.apgar5 ?? null,
          apgar10: d.apgar10 ?? null,
          birthWeightGrams: d.birthWeightGrams ?? null,
          deliveryMode: d.deliveryMode || '',
          notes: d.notes || '',
          recordedBy: actorName,
        })
        .returning();
      res.status(201).json({log: created});
    } catch (err) {
      res.status(500).json({error: err instanceof Error ? err.message : 'Unable to save partograph entry.'});
    }
  });

  // ── 4. Pediatric Growth Curves & EPI Vaccination Matrix ───────────────────
  router.get('/api/v1/specialty/pediatrics', withSeed, requireAuth, async (req, res) => {
    try {
      const mrn = typeof req.query['patientMrn'] === 'string' ? req.query['patientMrn'].trim().toUpperCase() : '';
      const base = db.select().from(pediatricGrowthEpiLogs);
      const logs = await (mrn ? base.where(eq(pediatricGrowthEpiLogs.patientMrn, mrn)) : base)
        .orderBy(desc(pediatricGrowthEpiLogs.createdAt))
        .limit(200);
      res.json({logs});
    } catch (err) {
      res.status(500).json({error: err instanceof Error ? err.message : 'Unable to load pediatric logs.'});
    }
  });

  router.post('/api/v1/specialty/pediatrics', withSeed, requireAuth, async (req: AuthRequest, res) => {
    const parsed = z
      .object({
        patientMrn: z.string().trim().max(64).optional(),
        patientName: z.string().trim().min(2).max(160),
        ageMonths: z.number().int().min(0).max(216),
        weightKg: z.string().trim().max(16).optional(),
        heightCm: z.string().trim().max(16).optional(),
        muacCm: z.string().trim().max(16).optional(),
        vaccineCode: z.string().trim().max(24).optional(),
        vaccineDose: z.string().trim().max(40).optional(),
        status: z.enum(['GIVEN', 'DUE', 'OVERDUE']).optional(),
        notes: z.string().trim().max(400).optional(),
      })
      .safeParse(req.body);
    if (!parsed.success) {
      res.status(400).json({error: 'Invalid pediatric entry.', issues: parsed.error.issues});
      return;
    }
    try {
      const actor = await upsertUser(req.user!.uid, req.user!.email ?? '', req.user!.name ?? undefined);
      const actorName = actor.displayName || actor.email;
      const muacVal = Number(parsed.data.muacCm || 0);
      const nutritionalStatus =
        muacVal > 0 && muacVal < 11.5 ? 'SEVERE' : muacVal >= 11.5 && muacVal < 12.5 ? 'MODERATE' : 'NORMAL';
      const [created] = await db
        .insert(pediatricGrowthEpiLogs)
        .values({
          patientMrn: (parsed.data.patientMrn || '').toUpperCase(),
          patientName: parsed.data.patientName,
          ageMonths: parsed.data.ageMonths,
          weightKg: parsed.data.weightKg || '',
          heightCm: parsed.data.heightCm || '',
          muacCm: parsed.data.muacCm || '',
          nutritionalStatus,
          vaccineCode: (parsed.data.vaccineCode || '').toUpperCase(),
          vaccineDose: parsed.data.vaccineDose || '',
          status: parsed.data.status || 'GIVEN',
          notes: parsed.data.notes || '',
          recordedBy: actorName,
        })
        .returning();
      res.status(201).json({log: created});
    } catch (err) {
      res.status(500).json({error: err instanceof Error ? err.message : 'Unable to save pediatric entry.'});
    }
  });

  // ── 5. Biomedical Asset Register & Preventive Maintenance Alerts ──────────
  router.get('/api/v1/specialty/biomed', withSeed, requireAuth, async (_req, res) => {
    try {
      const assets = await db.select().from(biomedicalAssets).orderBy(biomedicalAssets.nextPmDate).limit(200);
      const enriched = assets.map((a) => {
        const days = daysUntilIso(a.nextPmDate);
        return {...a, daysToPm: days, pmOverdue: days !== null && days < 0, pmDueSoon: days !== null && days >= 0 && days <= 14};
      });
      res.json({assets: enriched});
    } catch (err) {
      res.status(500).json({error: err instanceof Error ? err.message : 'Unable to load biomedical assets.'});
    }
  });

  router.post('/api/v1/specialty/biomed', withSeed, requireAuth, async (req: AuthRequest, res) => {
    const parsed = z
      .object({
        equipmentName: z.string().trim().min(2).max(160),
        department: z.string().trim().max(80).optional(),
        serialNumber: z.string().trim().max(80).optional(),
        manufacturer: z.string().trim().max(100).optional(),
        status: z.enum(['OPERATIONAL', 'MAINTENANCE_DUE', 'DOWNTIME', 'RETIRED']).optional(),
        lastPmDate: z.string().max(24).optional(),
        nextPmDate: z.string().max(24).optional(),
        downtimeIssue: z.string().max(400).optional(),
      })
      .safeParse(req.body);
    if (!parsed.success) {
      res.status(400).json({error: 'Invalid biomedical asset payload.'});
      return;
    }
    try {
      const actor = await upsertUser(req.user!.uid, req.user!.email ?? '', req.user!.name ?? undefined);
      const actorName = actor.displayName || actor.email;
      const assetTag = `BIO-${new Date().getFullYear()}-${crypto.randomBytes(2).toString('hex').toUpperCase()}`;
      const [created] = await db
        .insert(biomedicalAssets)
        .values({
          assetTag,
          equipmentName: parsed.data.equipmentName,
          department: parsed.data.department || 'General',
          serialNumber: parsed.data.serialNumber || '',
          manufacturer: parsed.data.manufacturer || '',
          status: parsed.data.status || 'OPERATIONAL',
          lastPmDate: parsed.data.lastPmDate || '',
          nextPmDate: parsed.data.nextPmDate || '',
          downtimeIssue: parsed.data.downtimeIssue || '',
          updatedBy: actorName,
        })
        .returning();
      res.status(201).json({asset: created});
    } catch (err) {
      res.status(500).json({error: err instanceof Error ? err.message : 'Unable to register biomedical asset.'});
    }
  });

  router.patch('/api/v1/specialty/biomed/:id', withSeed, requireAuth, async (req: AuthRequest, res) => {
    const id = Number(req.params['id']);
    if (!Number.isInteger(id) || id <= 0) {
      res.status(400).json({error: 'Invalid asset ID.'});
      return;
    }
    try {
      const actor = await upsertUser(req.user!.uid, req.user!.email ?? '', req.user!.name ?? undefined);
      const [existing] = await db.select().from(biomedicalAssets).where(eq(biomedicalAssets.id, id)).limit(1);
      if (!existing) {
        res.status(404).json({error: 'Asset not found.'});
        return;
      }
      const nextStatus = typeof req.body?.status === 'string' ? req.body.status : existing.status;
      const [updated] = await db
        .update(biomedicalAssets)
        .set({
          status: nextStatus,
          lastPmDate: typeof req.body?.lastPmDate === 'string' ? req.body.lastPmDate : existing.lastPmDate,
          nextPmDate: typeof req.body?.nextPmDate === 'string' ? req.body.nextPmDate : existing.nextPmDate,
          downtimeIssue: typeof req.body?.downtimeIssue === 'string' ? req.body.downtimeIssue : existing.downtimeIssue,
          updatedBy: actor.displayName || actor.email,
          updatedAt: new Date(),
        })
        .where(eq(biomedicalAssets.id, id))
        .returning();
      res.json({asset: updated});
    } catch (err) {
      res.status(500).json({error: err instanceof Error ? err.message : 'Unable to update asset.'});
    }
  });

  // ── 6. Workforce Duty Roster, Swap Requests & Attendance Clock-In/Out ─────
  router.get('/api/v1/workforce/roster', withSeed, requireAuth, async (_req, res) => {
    try {
      const shifts = await db.select().from(staffRosterShifts).orderBy(desc(staffRosterShifts.shiftDate)).limit(200);
      res.json({shifts});
    } catch (err) {
      res.status(500).json({error: err instanceof Error ? err.message : 'Unable to load duty roster.'});
    }
  });

  router.post('/api/v1/workforce/roster', withSeed, requireAuth, async (req: AuthRequest, res) => {
    const parsed = z
      .object({
        staffName: z.string().trim().min(2).max(120),
        staffRole: z.string().trim().max(40).optional(),
        department: z.string().trim().max(60).optional(),
        shiftDate: z.string().regex(/^\d{4}-\d{2}-\d{2}$/),
        shiftType: z.enum(['MORNING', 'AFTERNOON', 'NIGHT', 'ON_CALL']).optional(),
      })
      .safeParse(req.body);
    if (!parsed.success) {
      res.status(400).json({error: 'Invalid roster shift payload.'});
      return;
    }
    try {
      const actor = await upsertUser(req.user!.uid, req.user!.email ?? '', req.user!.name ?? undefined);
      const [created] = await db
        .insert(staffRosterShifts)
        .values({
          staffName: parsed.data.staffName,
          staffRole: parsed.data.staffRole || 'NURSE',
          department: parsed.data.department || 'OPD',
          shiftDate: parsed.data.shiftDate,
          shiftType: parsed.data.shiftType || 'MORNING',
          status: 'SCHEDULED',
          createdBy: actor.displayName || actor.email,
        })
        .returning();
      res.status(201).json({shift: created});
    } catch (err) {
      res.status(500).json({error: err instanceof Error ? err.message : 'Unable to create roster shift.'});
    }
  });

  router.patch('/api/v1/workforce/roster/:id', withSeed, requireAuth, async (req, res) => {
    const id = Number(req.params['id']);
    if (!Number.isInteger(id) || id <= 0) {
      res.status(400).json({error: 'Invalid shift ID.'});
      return;
    }
    try {
      const [existing] = await db.select().from(staffRosterShifts).where(eq(staffRosterShifts.id, id)).limit(1);
      if (!existing) {
        res.status(404).json({error: 'Roster shift not found.'});
        return;
      }
      const action = typeof req.body?.action === 'string' ? req.body.action : '';
      let patch: Partial<typeof staffRosterShifts.$inferInsert> = {};
      if (action === 'CLOCK_IN') {
        patch = {clockInAt: new Date()};
      } else if (action === 'CLOCK_OUT') {
        const out = new Date();
        const inMs = existing.clockInAt ? new Date(existing.clockInAt).getTime() : out.getTime();
        const workedMin = Math.max(0, Math.round((out.getTime() - inMs) / 60000));
        patch = {clockOutAt: out, overtimeMinutes: Math.max(0, workedMin - 480), status: 'COMPLETED'};
      } else if (action === 'REQUEST_SWAP') {
        patch = {
          status: 'SWAP_REQUESTED',
          swapRequestedWith: String(req.body?.swapWith || '').slice(0, 120),
          swapReason: String(req.body?.reason || '').slice(0, 300),
        };
      } else if (action === 'APPROVE_SWAP') {
        patch = {
          status: 'SWAPPED',
          staffName: existing.swapRequestedWith || existing.staffName,
        };
      }
      const [updated] = await db.update(staffRosterShifts).set(patch).where(eq(staffRosterShifts.id, id)).returning();
      res.json({shift: updated});
    } catch (err) {
      res.status(500).json({error: err instanceof Error ? err.message : 'Unable to update roster shift.'});
    }
  });

  // ── 7. Staff Credentials & License Expiry Tracker ─────────────────────────
  router.get('/api/v1/workforce/credentials', withSeed, requireAuth, async (_req, res) => {
    try {
      const credentials = await db.select().from(staffCredentials).orderBy(staffCredentials.expiryDate).limit(200);
      const enriched = credentials.map((c) => {
        const days = daysUntilIso(c.expiryDate);
        return {...c, daysToExpiry: days, isExpired: days !== null && days < 0, expiringSoon: days !== null && days >= 0 && days <= 60};
      });
      res.json({credentials: enriched});
    } catch (err) {
      res.status(500).json({error: err instanceof Error ? err.message : 'Unable to load credentials.'});
    }
  });

  router.post('/api/v1/workforce/credentials', withSeed, requireAuth, async (req, res) => {
    const parsed = z
      .object({
        staffName: z.string().trim().min(2).max(120),
        staffRole: z.string().trim().max(40).optional(),
        department: z.string().trim().max(60).optional(),
        credentialType: z.string().trim().min(2).max(60),
        licenseNumber: z.string().trim().min(2).max(80),
        issuingBody: z.string().trim().max(120).optional(),
        expiryDate: z.string().regex(/^\d{4}-\d{2}-\d{2}$/),
      })
      .safeParse(req.body);
    if (!parsed.success) {
      res.status(400).json({error: 'Invalid credential payload.'});
      return;
    }
    try {
      const [created] = await db.insert(staffCredentials).values(parsed.data).returning();
      res.status(201).json({credential: created});
    } catch (err) {
      res.status(500).json({error: err instanceof Error ? err.message : 'Unable to save credential.'});
    }
  });

  // ── 8. Automated Birth & Death Civil-Registry Certificate Numbering ───────
  router.get('/api/v1/workforce/civil-registry', withSeed, requireAuth, async (_req, res) => {
    try {
      const certificates = await db
        .select()
        .from(civilRegistryCertificates)
        .orderBy(desc(civilRegistryCertificates.createdAt))
        .limit(200);
      res.json({certificates});
    } catch (err) {
      res.status(500).json({error: err instanceof Error ? err.message : 'Unable to load civil registry.'});
    }
  });

  router.post('/api/v1/workforce/civil-registry', withSeed, requireAuth, async (req: AuthRequest, res) => {
    const parsed = z
      .object({
        certType: z.enum(['BIRTH', 'DEATH']),
        subjectName: z.string().trim().min(2).max(160),
        parentOrNextOfKin: z.string().trim().max(160).optional(),
        eventDate: z.string().regex(/^\d{4}-\d{2}-\d{2}$/),
        placeOfEvent: z.string().trim().max(120).optional(),
        sex: z.string().trim().max(16).optional(),
        causeOrWeight: z.string().trim().max(160).optional(),
        attendingClinician: z.string().trim().max(120).optional(),
      })
      .safeParse(req.body);
    if (!parsed.success) {
      res.status(400).json({error: 'Invalid certificate payload.'});
      return;
    }
    try {
      const actor = await upsertUser(req.user!.uid, req.user!.email ?? '', req.user!.name ?? undefined);
      const actorName = actor.displayName || actor.email;
      const year = parsed.data.eventDate.slice(0, 4);
      const existingAll = await db
        .select({certType: civilRegistryCertificates.certType, certificateNumber: civilRegistryCertificates.certificateNumber})
        .from(civilRegistryCertificates)
        .where(eq(civilRegistryCertificates.certType, parsed.data.certType));
      const seq = String(existingAll.length + 1).padStart(4, '0');
      const certificateNumber = `${parsed.data.certType}-${year}-${seq}`;

      const [created] = await db
        .insert(civilRegistryCertificates)
        .values({
          certificateNumber,
          certType: parsed.data.certType,
          subjectName: parsed.data.subjectName,
          parentOrNextOfKin: parsed.data.parentOrNextOfKin || '',
          eventDate: parsed.data.eventDate,
          placeOfEvent: parsed.data.placeOfEvent || 'Hospital Maternity / Ward',
          sex: parsed.data.sex || '',
          causeOrWeight: parsed.data.causeOrWeight || '',
          attendingClinician: parsed.data.attendingClinician || actorName,
          issuedBy: actorName,
        })
        .returning();

      await appendChainedAuditEvent({
        action: `CIVIL_${parsed.data.certType}_CERTIFICATE_ISSUED`,
        actorName,
        actorEmail: actor.email,
        details: {certificateNumber, subjectName: created.subjectName, eventDate: created.eventDate},
      });
      res.status(201).json({certificate: created});
    } catch (err) {
      res.status(500).json({error: err instanceof Error ? err.message : 'Unable to issue certificate.'});
    }
  });

  // ── 9. Pharmacy Supply Chain: FEFO, PO/GRN, Ward Requisitions & Reorders ──
  router.get('/api/v1/pharmacy/supply-chain', withSeed, requireAuth, async (_req, res) => {
    try {
      const [inventory, pos, reqs, emarRows] = await Promise.all([
        db.select().from(pharmacyInventoryItems).limit(300),
        db.select().from(pharmacyPurchaseOrders).orderBy(desc(pharmacyPurchaseOrders.createdAt)).limit(100),
        db.select().from(wardStockRequisitions).orderBy(desc(wardStockRequisitions.createdAt)).limit(100),
        db.select().from(emarMedicationOrders).orderBy(desc(emarMedicationOrders.createdAt)).limit(300),
      ]);

      // FEFO sorting (First-Expire First-Out)
      const fefoItems = inventory
        .map((it) => {
          const days = daysUntilIso(it.expiryDate);
          return {
            ...it,
            daysToExpiry: days,
            expiryAlert:
              days !== null && days < 0 ? 'EXPIRED' : days !== null && days <= 30 ? 'CRITICAL_30D' : days !== null && days <= 90 ? 'SOON_90D' : 'OK',
          };
        })
        .sort((a, b) => (a.daysToExpiry ?? 99999) - (b.daysToExpiry ?? 99999));

      // Usage-based reorder suggestions (30-day eMAR demand proxy + safety buffer)
      const usageByMed = new Map<string, number>();
      for (const m of emarRows) {
        const key = m.medication.trim().toLowerCase();
        usageByMed.set(key, (usageByMed.get(key) || 0) + 1);
      }
      const reorderSuggestions = fefoItems
        .filter((it) => it.stockQty <= it.reorderLevel * 1.25)
        .map((it) => {
          const monthlyOrders = usageByMed.get(it.medicationName.trim().toLowerCase()) || 0;
          const suggestedQty = Math.max(it.reorderLevel * 2 - it.stockQty, monthlyOrders * 3, 25);
          return {
            sku: it.sku,
            medicationName: it.medicationName,
            stockQty: it.stockQty,
            reorderLevel: it.reorderLevel,
            monthlyUsageOrders: monthlyOrders,
            suggestedOrderQty: Math.round(suggestedQty),
          };
        });

      res.json({fefoItems, purchaseOrders: pos, requisitions: reqs, reorderSuggestions});
    } catch (err) {
      res.status(500).json({error: err instanceof Error ? err.message : 'Unable to load supply chain data.'});
    }
  });

  router.post('/api/v1/pharmacy/po', withSeed, requireAuth, async (req: AuthRequest, res) => {
    const parsed = z
      .object({
        supplierName: z.string().trim().min(2).max(160),
        sku: z.string().trim().min(1).max(64),
        medicationName: z.string().trim().min(2).max(160),
        orderedQty: z.number().int().min(1).max(100000),
        unitCost: z.number().int().min(0).optional(),
      })
      .safeParse(req.body);
    if (!parsed.success) {
      res.status(400).json({error: 'Invalid purchase order payload.'});
      return;
    }
    try {
      const actor = await upsertUser(req.user!.uid, req.user!.email ?? '', req.user!.name ?? undefined);
      const poNumber = `PO-${new Date().toISOString().slice(2, 10).replace(/-/g, '')}-${crypto.randomBytes(2).toString('hex').toUpperCase()}`;
      const [created] = await db
        .insert(pharmacyPurchaseOrders)
        .values({
          poNumber,
          supplierName: parsed.data.supplierName,
          sku: parsed.data.sku.toUpperCase(),
          medicationName: parsed.data.medicationName,
          orderedQty: parsed.data.orderedQty,
          unitCost: parsed.data.unitCost ?? 0,
          status: 'ORDERED',
          createdBy: actor.displayName || actor.email,
        })
        .returning();
      res.status(201).json({po: created});
    } catch (err) {
      res.status(500).json({error: err instanceof Error ? err.message : 'Unable to create purchase order.'});
    }
  });

  router.post('/api/v1/pharmacy/po/:id/receive', withSeed, requireAuth, async (req: AuthRequest, res) => {
    const id = Number(req.params['id']);
    if (!Number.isInteger(id) || id <= 0) {
      res.status(400).json({error: 'Invalid PO ID.'});
      return;
    }
    const parsed = z
      .object({
        receivedQty: z.number().int().min(1).max(100000),
        batchNumber: z.string().trim().max(64).optional(),
        expiryDate: z.string().max(24).optional(),
      })
      .safeParse(req.body);
    if (!parsed.success) {
      res.status(400).json({error: 'Invalid GRN payload.'});
      return;
    }
    try {
      const actor = await upsertUser(req.user!.uid, req.user!.email ?? '', req.user!.name ?? undefined);
      const [po] = await db.select().from(pharmacyPurchaseOrders).where(eq(pharmacyPurchaseOrders.id, id)).limit(1);
      if (!po) {
        res.status(404).json({error: 'Purchase order not found.'});
        return;
      }
      const nextReceived = po.receivedQty + parsed.data.receivedQty;
      const nextStatus = nextReceived >= po.orderedQty ? 'RECEIVED' : 'PARTIAL';
      const [updatedPo] = await db
        .update(pharmacyPurchaseOrders)
        .set({
          receivedQty: nextReceived,
          batchNumber: parsed.data.batchNumber || po.batchNumber,
          expiryDate: parsed.data.expiryDate || po.expiryDate,
          status: nextStatus,
          receivedAt: new Date(),
        })
        .where(eq(pharmacyPurchaseOrders.id, id))
        .returning();

      // Auto-increment matching Pharmacy Inventory SKU stock & batch/expiry
      const [inv] = await db.select().from(pharmacyInventoryItems).where(eq(pharmacyInventoryItems.sku, po.sku)).limit(1);
      if (inv) {
        await db
          .update(pharmacyInventoryItems)
          .set({
            stockQty: inv.stockQty + parsed.data.receivedQty,
            lotNumber: parsed.data.batchNumber || inv.lotNumber,
            expiryDate: parsed.data.expiryDate || inv.expiryDate,
            updatedAt: new Date(),
          })
          .where(eq(pharmacyInventoryItems.id, inv.id));
      } else {
        await db.insert(pharmacyInventoryItems).values({
          sku: po.sku,
          medicationName: po.medicationName,
          stockQty: parsed.data.receivedQty,
          lotNumber: parsed.data.batchNumber || '',
          expiryDate: parsed.data.expiryDate || '',
        });
      }

      await appendChainedAuditEvent({
        action: 'PHARMACY_GRN_RECEIVED',
        actorName: actor.displayName || actor.email,
        actorEmail: actor.email,
        details: {poNumber: po.poNumber, sku: po.sku, receivedQty: parsed.data.receivedQty, batchNumber: parsed.data.batchNumber || ''},
      });
      res.json({po: updatedPo});
    } catch (err) {
      res.status(500).json({error: err instanceof Error ? err.message : 'Unable to receive goods note.'});
    }
  });

  router.post('/api/v1/pharmacy/requisitions', withSeed, requireAuth, async (req: AuthRequest, res) => {
    const parsed = z
      .object({
        wardUnit: z.string().trim().min(2).max(100),
        sku: z.string().trim().min(1).max(64),
        medicationName: z.string().trim().min(2).max(160),
        requestedQty: z.number().int().min(1).max(10000),
        notes: z.string().trim().max(300).optional(),
      })
      .safeParse(req.body);
    if (!parsed.success) {
      res.status(400).json({error: 'Invalid ward requisition payload.'});
      return;
    }
    try {
      const actor = await upsertUser(req.user!.uid, req.user!.email ?? '', req.user!.name ?? undefined);
      const reqNumber = `REQ-${new Date().toISOString().slice(2, 10).replace(/-/g, '')}-${crypto.randomBytes(2).toString('hex').toUpperCase()}`;
      const [created] = await db
        .insert(wardStockRequisitions)
        .values({
          reqNumber,
          wardUnit: parsed.data.wardUnit,
          sku: parsed.data.sku.toUpperCase(),
          medicationName: parsed.data.medicationName,
          requestedQty: parsed.data.requestedQty,
          status: 'PENDING',
          requestedBy: actor.displayName || actor.email,
          notes: parsed.data.notes || '',
        })
        .returning();
      res.status(201).json({requisition: created});
    } catch (err) {
      res.status(500).json({error: err instanceof Error ? err.message : 'Unable to submit ward requisition.'});
    }
  });

  router.post('/api/v1/pharmacy/requisitions/:id/issue', withSeed, requireAuth, async (req: AuthRequest, res) => {
    const id = Number(req.params['id']);
    if (!Number.isInteger(id) || id <= 0) {
      res.status(400).json({error: 'Invalid requisition ID.'});
      return;
    }
    try {
      const actor = await upsertUser(req.user!.uid, req.user!.email ?? '', req.user!.name ?? undefined);
      const [reqRow] = await db.select().from(wardStockRequisitions).where(eq(wardStockRequisitions.id, id)).limit(1);
      if (!reqRow) {
        res.status(404).json({error: 'Requisition not found.'});
        return;
      }
      const [inv] = await db.select().from(pharmacyInventoryItems).where(eq(pharmacyInventoryItems.sku, reqRow.sku)).limit(1);
      const issueQty = inv ? Math.min(inv.stockQty, reqRow.requestedQty) : reqRow.requestedQty;
      if (inv) {
        await db
          .update(pharmacyInventoryItems)
          .set({stockQty: Math.max(0, inv.stockQty - issueQty), updatedAt: new Date()})
          .where(eq(pharmacyInventoryItems.id, inv.id));
      }
      const [updated] = await db
        .update(wardStockRequisitions)
        .set({status: 'ISSUED', issuedQty: issueQty, issuedBy: actor.displayName || actor.email, updatedAt: new Date()})
        .where(eq(wardStockRequisitions.id, id))
        .returning();
      res.json({requisition: updated});
    } catch (err) {
      res.status(500).json({error: err instanceof Error ? err.message : 'Unable to issue ward stock.'});
    }
  });

  // ── 10. One-Click Accreditation Evidence Pack Export ──────────────────────
  router.get('/api/v1/governance/accreditation-pack', withSeed, requireAuth, async (_req, res) => {
    try {
      const [audits, cases, units, assets, creds, certs, approvals, invs] = await Promise.all([
        db.select().from(auditEvents).orderBy(desc(auditEvents.createdAt)).limit(50),
        db.select().from(surgicalCases).limit(200),
        db.select().from(bloodBankUnits).limit(200),
        db.select().from(biomedicalAssets).limit(200),
        db.select().from(staffCredentials).limit(200),
        db.select().from(civilRegistryCertificates).limit(200),
        db.select().from(revenueApprovalRequests).limit(200),
        db.select().from(pharmacyInventoryItems).limit(300),
      ]);

      const completedOrCases = cases.filter((c) => c.whoSignInDone && c.whoTimeOutDone && c.whoSignOutDone).length;
      const whoCompliancePct = cases.length > 0 ? Math.round((completedOrCases / cases.length) * 100) : 100;
      const expiredCreds = creds.filter((c) => {
        const d = daysUntilIso(c.expiryDate);
        return d !== null && d < 0;
      }).length;
      const overduePm = assets.filter((a) => {
        const d = daysUntilIso(a.nextPmDate);
        return d !== null && d < 0;
      }).length;
      const expiredDrugs = invs.filter((i) => {
        const d = daysUntilIso(i.expiryDate);
        return d !== null && d < 0;
      }).length;

      res.json({
        generatedAt: new Date().toISOString(),
        standard: 'OPES-CDMS-ACCREDITATION-PACK-V15',
        scorecard: {
          whoSurgicalChecklistCompliancePct: whoCompliancePct,
          totalSurgicalCases: cases.length,
          bloodUnitsTracked: units.length,
          transfusionReactions: units.filter((u) => u.reactionFlag).length,
          biomedicalAssetsTotal: assets.length,
          biomedicalOverduePm: overduePm,
          staffCredentialsTracked: creds.length,
          expiredStaffLicenses: expiredCreds,
          civilRegistryCertificates: certs.length,
          revenueApprovalsLogged: approvals.length,
          pharmacyExpiredBatches: expiredDrugs,
          recentAuditEventsCount: audits.length,
        },
        recentAuditEvidence: audits.slice(0, 25).map((a) => ({
          action: a.action,
          actor: a.actorName,
          createdAt: a.createdAt,
        })),
      });
    } catch (err) {
      res.status(500).json({error: err instanceof Error ? err.message : 'Unable to generate accreditation evidence pack.'});
    }
  });

  return router;
}
