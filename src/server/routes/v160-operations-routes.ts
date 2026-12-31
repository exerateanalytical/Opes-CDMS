/**
 * @module server/routes/v160-operations-routes
 *
 * OPES CDMS v1.6.0 Express router powering:
 * 1. Radiology Imaging & RIS Modality Queue (with critical finding broadcast alerts)
 * 2. ICU Ventilator, Sedation (RASS), VAP & CLABSI Bundle Tracker
 * 3. Ambulance Dispatch, GPS Log & Inter-Hospital QR Referral Transfer Packets
 * 4. Infection Control (IPC), HAI Surveillance & Isolation Audits
 * 5. Mortuary Cold-Room Bay Register & Body Release Log
 * 6. General Ledger, Expense Vouchers & Profit-Loss Summary
 * 7. Staff Payroll Engine linked to live Roster Attendance & Overtime
 * 8. Insurance e-Claim Submission Batches & Denial Appeals
 * 9. Supplier Invoice 3-Way Matching against Pharmacy Purchase Orders & GRNs
 * 10. Automated Scheduled PDF/CSV/JSON Report Configurations & Quick-Dispatch
 * 11. Unified Cross-Module Quick Search (v1.5 + v1.6 operational records)
 */
import crypto from 'node:crypto';
import express from 'express';
import {desc, eq} from 'drizzle-orm';
import {z} from 'zod';
import {db} from '../../db/index.ts';
import {
  ambulanceReferrals,
  biomedicalAssets,
  bloodBankUnits,
  civilRegistryCertificates,
  icuBundleLogs,
  infectionControlAudits,
  insuranceClaimBatches,
  ledgerEntries,
  mortuaryBays,
  payrollRuns,
  pharmacyPurchaseOrders,
  radiologyOrders,
  scheduledReportConfigs,
  staffRosterShifts,
  supplierInvoices,
  surgicalCases,
} from '../../db/schema.ts';
import {requireAuth, type AuthRequest} from '../../middleware/auth.ts';
import {appendChainedAuditEvent} from '../audit-chain.ts';
import {broadcastRealtimeAlert} from '../collab.ts';
import {upsertUser} from '../repository.ts';
import {withSeed} from './route-context.ts';

function defaultBaseSalaryForRole(role: string): number {
  const r = role.toUpperCase();
  if (r.includes('DOCTOR') || r.includes('SURGEON')) return 650000;
  if (r.includes('PHARM')) return 420000;
  if (r.includes('LAB')) return 320000;
  if (r.includes('NURSE')) return 280000;
  if (r.includes('CASHIER')) return 220000;
  return 240000;
}

export function createV160OperationsRouter(): express.Router {
  const router = express.Router();

  // ── 1. Radiology Imaging & RIS Modality Queue ─────────────────────────────
  router.get('/api/v1/radiology/orders', withSeed, requireAuth, async (_req, res) => {
    try {
      const orders = await db.select().from(radiologyOrders).orderBy(desc(radiologyOrders.updatedAt)).limit(200);
      res.json({orders});
    } catch (err) {
      res.status(500).json({error: err instanceof Error ? err.message : 'Unable to load radiology orders.'});
    }
  });

  router.post('/api/v1/radiology/orders', withSeed, requireAuth, async (req: AuthRequest, res) => {
    const parsed = z
      .object({
        patientMrn: z.string().trim().max(64).optional(),
        patientName: z.string().trim().min(2).max(160),
        modality: z.enum(['XRAY', 'CT', 'MRI', 'ULTRASOUND', 'MAMMO', 'ECHO']).optional(),
        bodyPart: z.string().trim().min(2).max(120),
        priority: z.enum(['ROUTINE', 'URGENT', 'STAT']).optional(),
        clinicalIndication: z.string().trim().max(500).optional(),
      })
      .safeParse(req.body);
    if (!parsed.success) {
      res.status(400).json({error: 'Invalid radiology order payload.', issues: parsed.error.issues});
      return;
    }
    try {
      const actor = await upsertUser(req.user!.uid, req.user!.email ?? '', req.user!.name ?? undefined);
      const accessionNumber = `RAD-${new Date().getFullYear()}-${crypto.randomBytes(2).toString('hex').toUpperCase()}`;
      const [created] = await db
        .insert(radiologyOrders)
        .values({
          accessionNumber,
          patientMrn: (parsed.data.patientMrn || '').toUpperCase(),
          patientName: parsed.data.patientName,
          modality: parsed.data.modality || 'XRAY',
          bodyPart: parsed.data.bodyPart,
          priority: parsed.data.priority || 'ROUTINE',
          clinicalIndication: parsed.data.clinicalIndication || '',
          status: 'ORDERED',
          orderedBy: actor.displayName || actor.email,
        })
        .returning();
      res.status(201).json({order: created});
    } catch (err) {
      res.status(500).json({error: err instanceof Error ? err.message : 'Unable to create radiology order.'});
    }
  });

  router.patch('/api/v1/radiology/orders/:id', withSeed, requireAuth, async (req: AuthRequest, res) => {
    const id = Number(req.params['id']);
    if (!Number.isInteger(id) || id <= 0) {
      res.status(400).json({error: 'Invalid radiology order ID.'});
      return;
    }
    const parsed = z
      .object({
        status: z.enum(['ORDERED', 'SCHEDULED', 'IN_MODALITY', 'REPORTED', 'CRITICAL_ACK']).optional(),
        findings: z.string().max(1500).optional(),
        impression: z.string().max(800).optional(),
        radiologistName: z.string().max(120).optional(),
        criticalFlag: z.boolean().optional(),
        studyRef: z.string().max(160).optional(),
      })
      .safeParse(req.body);
    if (!parsed.success) {
      res.status(400).json({error: 'Invalid radiology update payload.'});
      return;
    }
    try {
      const actor = await upsertUser(req.user!.uid, req.user!.email ?? '', req.user!.name ?? undefined);
      const actorName = actor.displayName || actor.email;
      const [existing] = await db.select().from(radiologyOrders).where(eq(radiologyOrders.id, id)).limit(1);
      if (!existing) {
        res.status(404).json({error: 'Radiology order not found.'});
        return;
      }
      const nextCritical = parsed.data.criticalFlag ?? existing.criticalFlag;
      const [updated] = await db
        .update(radiologyOrders)
        .set({
          status: parsed.data.status ?? existing.status,
          findings: parsed.data.findings ?? existing.findings,
          impression: parsed.data.impression ?? existing.impression,
          radiologistName: parsed.data.radiologistName || existing.radiologistName || actorName,
          criticalFlag: nextCritical,
          studyRef: parsed.data.studyRef ?? existing.studyRef,
          updatedAt: new Date(),
        })
        .where(eq(radiologyOrders.id, id))
        .returning();

      if (nextCritical && !existing.criticalFlag) {
        broadcastRealtimeAlert({
          kind: 'CRITICAL_RADIOLOGY',
          title: `STAT Imaging Finding: ${updated.accessionNumber}`,
          subtitle: `${updated.modality} ${updated.bodyPart} — ${updated.patientName}. ${updated.impression || 'Immediate clinician review required.'}`,
        });
      }
      await appendChainedAuditEvent({
        action: nextCritical ? 'RADIOLOGY_CRITICAL_FINDING' : 'RADIOLOGY_ORDER_UPDATED',
        actorName,
        actorEmail: actor.email,
        details: {accessionNumber: updated.accessionNumber, status: updated.status, modality: updated.modality},
      });
      res.json({order: updated});
    } catch (err) {
      res.status(500).json({error: err instanceof Error ? err.message : 'Unable to update radiology order.'});
    }
  });

  // ── 2. ICU Ventilator, Sedation (RASS) & Central Line Bundles ─────────────
  router.get('/api/v1/clinical/icu-bundles', withSeed, requireAuth, async (_req, res) => {
    try {
      const logs = await db.select().from(icuBundleLogs).orderBy(desc(icuBundleLogs.recordedAt)).limit(150);
      res.json({logs});
    } catch (err) {
      res.status(500).json({error: err instanceof Error ? err.message : 'Unable to load ICU bundle logs.'});
    }
  });

  router.post('/api/v1/clinical/icu-bundles', withSeed, requireAuth, async (req: AuthRequest, res) => {
    const parsed = z
      .object({
        patientMrn: z.string().trim().max(64).optional(),
        patientName: z.string().trim().min(2).max(160),
        bedLabel: z.string().trim().max(40).optional(),
        ventilatorMode: z.string().trim().max(40).optional(),
        fio2Pct: z.number().int().min(21).max(100).optional(),
        peepCmH2o: z.number().int().min(0).max(30).optional(),
        spo2Pct: z.number().int().min(40).max(100).optional(),
        rassScore: z.number().int().min(-5).max(4).optional(),
        centralLineDay: z.number().int().min(0).max(60).optional(),
        foleyCatheterDay: z.number().int().min(0).max(60).optional(),
        vapBundleDone: z.boolean().optional(),
        clabsiBundleDone: z.boolean().optional(),
        notes: z.string().trim().max(500).optional(),
      })
      .safeParse(req.body);
    if (!parsed.success) {
      res.status(400).json({error: 'Invalid ICU bundle payload.'});
      return;
    }
    try {
      const actor = await upsertUser(req.user!.uid, req.user!.email ?? '', req.user!.name ?? undefined);
      const [created] = await db
        .insert(icuBundleLogs)
        .values({
          patientMrn: (parsed.data.patientMrn || '').toUpperCase(),
          patientName: parsed.data.patientName,
          bedLabel: parsed.data.bedLabel || 'ICU-1',
          ventilatorMode: parsed.data.ventilatorMode || 'SIMV',
          fio2Pct: parsed.data.fio2Pct ?? 40,
          peepCmH2o: parsed.data.peepCmH2o ?? 5,
          spo2Pct: parsed.data.spo2Pct ?? 98,
          rassScore: parsed.data.rassScore ?? 0,
          centralLineDay: parsed.data.centralLineDay ?? 0,
          foleyCatheterDay: parsed.data.foleyCatheterDay ?? 0,
          vapBundleDone: Boolean(parsed.data.vapBundleDone),
          clabsiBundleDone: Boolean(parsed.data.clabsiBundleDone),
          notes: parsed.data.notes || '',
          recordedBy: actor.displayName || actor.email,
        })
        .returning();
      res.status(201).json({log: created});
    } catch (err) {
      res.status(500).json({error: err instanceof Error ? err.message : 'Unable to save ICU bundle check.'});
    }
  });

  // ── 3. Ambulance Dispatch, GPS Log & QR Referral Transfer Packets ─────────
  router.get('/api/v1/clinical/ambulance-referrals', withSeed, requireAuth, async (_req, res) => {
    try {
      const referrals = await db
        .select()
        .from(ambulanceReferrals)
        .orderBy(desc(ambulanceReferrals.updatedAt))
        .limit(150);
      res.json({referrals});
    } catch (err) {
      res.status(500).json({error: err instanceof Error ? err.message : 'Unable to load ambulance referrals.'});
    }
  });

  router.post('/api/v1/clinical/ambulance-referrals', withSeed, requireAuth, async (req: AuthRequest, res) => {
    const parsed = z
      .object({
        direction: z.enum(['INBOUND', 'OUTBOUND', 'TRANSFER']).optional(),
        patientMrn: z.string().trim().max(64).optional(),
        patientName: z.string().trim().min(2).max(160),
        originatingUnit: z.string().trim().max(80).optional(),
        destinationFacility: z.string().trim().min(2).max(160),
        urgency: z.enum(['ROUTINE', 'URGENT', 'STAT']).optional(),
        ambulanceUnit: z.string().trim().max(40).optional(),
        driverName: z.string().trim().max(120).optional(),
        gpsCoords: z.string().trim().max(80).optional(),
        vitalsSnapshot: z.string().trim().max(300).optional(),
        clinicalSummary: z.string().trim().max(1000).optional(),
      })
      .safeParse(req.body);
    if (!parsed.success) {
      res.status(400).json({error: 'Invalid ambulance referral payload.'});
      return;
    }
    try {
      const actor = await upsertUser(req.user!.uid, req.user!.email ?? '', req.user!.name ?? undefined);
      const transferCode = `REF-${new Date().getFullYear()}-${crypto.randomBytes(2).toString('hex').toUpperCase()}`;
      const [created] = await db
        .insert(ambulanceReferrals)
        .values({
          transferCode,
          direction: parsed.data.direction || 'OUTBOUND',
          patientMrn: (parsed.data.patientMrn || '').toUpperCase(),
          patientName: parsed.data.patientName,
          originatingUnit: parsed.data.originatingUnit || 'Emergency',
          destinationFacility: parsed.data.destinationFacility,
          urgency: parsed.data.urgency || 'URGENT',
          ambulanceUnit: parsed.data.ambulanceUnit || 'AMB-01',
          driverName: parsed.data.driverName || '',
          gpsCoords: parsed.data.gpsCoords || '',
          status: 'REQUESTED',
          vitalsSnapshot: parsed.data.vitalsSnapshot || '',
          clinicalSummary: parsed.data.clinicalSummary || '',
          createdBy: actor.displayName || actor.email,
        })
        .returning();
      res.status(201).json({referral: created});
    } catch (err) {
      res.status(500).json({error: err instanceof Error ? err.message : 'Unable to create ambulance referral.'});
    }
  });

  router.patch('/api/v1/clinical/ambulance-referrals/:id', withSeed, requireAuth, async (req, res) => {
    const id = Number(req.params['id']);
    if (!Number.isInteger(id) || id <= 0) {
      res.status(400).json({error: 'Invalid referral ID.'});
      return;
    }
    try {
      const [existing] = await db.select().from(ambulanceReferrals).where(eq(ambulanceReferrals.id, id)).limit(1);
      if (!existing) {
        res.status(404).json({error: 'Referral not found.'});
        return;
      }
      const nextStatus = typeof req.body?.status === 'string' ? req.body.status : existing.status;
      const patch: Partial<typeof ambulanceReferrals.$inferInsert> = {
        status: nextStatus,
        gpsCoords: typeof req.body?.gpsCoords === 'string' ? req.body.gpsCoords : existing.gpsCoords,
        updatedAt: new Date(),
      };
      if (nextStatus === 'DISPATCHED' && !existing.dispatchedAt) patch.dispatchedAt = new Date();
      if ((nextStatus === 'ARRIVED' || nextStatus === 'COMPLETED') && !existing.arrivedAt) patch.arrivedAt = new Date();
      const [updated] = await db
        .update(ambulanceReferrals)
        .set(patch)
        .where(eq(ambulanceReferrals.id, id))
        .returning();
      res.json({referral: updated});
    } catch (err) {
      res.status(500).json({error: err instanceof Error ? err.message : 'Unable to update referral.'});
    }
  });

  router.get('/api/v1/clinical/referrals/:code/qr-summary', withSeed, requireAuth, async (req, res) => {
    try {
      const code = String(req.params['code'] || '').trim().toUpperCase();
      const [refRow] = await db
        .select()
        .from(ambulanceReferrals)
        .where(eq(ambulanceReferrals.transferCode, code))
        .limit(1);
      if (!refRow) {
        res.status(404).json({error: 'Transfer packet not found.'});
        return;
      }
      res.json({
        transferPacket: refRow,
        verificationDigest: crypto
          .createHash('sha256')
          .update(`${refRow.transferCode}|${refRow.patientName}|${refRow.destinationFacility}`)
          .digest('hex')
          .slice(0, 16)
          .toUpperCase(),
      });
    } catch (err) {
      res.status(500).json({error: err instanceof Error ? err.message : 'Unable to load transfer summary.'});
    }
  });

  // ── 4. Infection Control (IPC), HAI Surveillance & Isolation Audits ───────
  router.get('/api/v1/clinical/infection-control', withSeed, requireAuth, async (_req, res) => {
    try {
      const audits = await db
        .select()
        .from(infectionControlAudits)
        .orderBy(desc(infectionControlAudits.createdAt))
        .limit(200);
      res.json({audits});
    } catch (err) {
      res.status(500).json({error: err instanceof Error ? err.message : 'Unable to load IPC audits.'});
    }
  });

  router.post('/api/v1/clinical/infection-control', withSeed, requireAuth, async (req: AuthRequest, res) => {
    const parsed = z
      .object({
        recordType: z.enum(['HAI_CASE', 'HAND_HYGIENE', 'ISOLATION_AUDIT']).optional(),
        category: z.enum(['CAUTI', 'CLABSI', 'VAP', 'SSI', 'MRSA', 'HAND_HYGIENE', 'ISOLATION']).optional(),
        wardUnit: z.string().trim().min(2).max(100),
        patientMrn: z.string().trim().max(64).optional(),
        patientName: z.string().trim().max(160).optional(),
        pathogenOrCheck: z.string().trim().max(180).optional(),
        complianceScorePct: z.number().int().min(0).max(100).optional(),
        isolatedFlag: z.boolean().optional(),
        actionPlan: z.string().trim().max(500).optional(),
      })
      .safeParse(req.body);
    if (!parsed.success) {
      res.status(400).json({error: 'Invalid infection control payload.'});
      return;
    }
    try {
      const actor = await upsertUser(req.user!.uid, req.user!.email ?? '', req.user!.name ?? undefined);
      const [created] = await db
        .insert(infectionControlAudits)
        .values({
          recordType: parsed.data.recordType || 'HAND_HYGIENE',
          category: parsed.data.category || 'HAND_HYGIENE',
          wardUnit: parsed.data.wardUnit,
          patientMrn: (parsed.data.patientMrn || '').toUpperCase(),
          patientName: parsed.data.patientName || '',
          pathogenOrCheck: parsed.data.pathogenOrCheck || '',
          complianceScorePct: parsed.data.complianceScorePct ?? 100,
          isolatedFlag: Boolean(parsed.data.isolatedFlag),
          actionPlan: parsed.data.actionPlan || '',
          auditorName: actor.displayName || actor.email,
        })
        .returning();
      res.status(201).json({audit: created});
    } catch (err) {
      res.status(500).json({error: err instanceof Error ? err.message : 'Unable to save IPC record.'});
    }
  });

  // ── 5. Mortuary Cold-Room Bay Register & Body Release Log ─────────────────
  router.get('/api/v1/clinical/mortuary', withSeed, requireAuth, async (_req, res) => {
    try {
      const bays = await db.select().from(mortuaryBays).orderBy(mortuaryBays.bayCode).limit(100);
      res.json({bays});
    } catch (err) {
      res.status(500).json({error: err instanceof Error ? err.message : 'Unable to load mortuary bays.'});
    }
  });

  router.post('/api/v1/clinical/mortuary', withSeed, requireAuth, async (req, res) => {
    const parsed = z
      .object({
        bayCode: z.string().trim().min(2).max(24),
        deceasedName: z.string().trim().max(160).optional(),
        patientMrn: z.string().trim().max(64).optional(),
        dateOfDeath: z.string().trim().max(24).optional(),
        causeOfDeath: z.string().trim().max(240).optional(),
        tempCelsius: z.string().trim().max(16).optional(),
        status: z.enum(['AVAILABLE', 'OCCUPIED', 'RELEASED', 'MAINTENANCE']).optional(),
        nextOfKinName: z.string().trim().max(160).optional(),
        nextOfKinIdRef: z.string().trim().max(80).optional(),
      })
      .safeParse(req.body);
    if (!parsed.success) {
      res.status(400).json({error: 'Invalid mortuary bay payload.'});
      return;
    }
    try {
      const code = parsed.data.bayCode.toUpperCase();
      const [existing] = await db.select().from(mortuaryBays).where(eq(mortuaryBays.bayCode, code)).limit(1);
      if (existing) {
        const [updated] = await db
          .update(mortuaryBays)
          .set({
            deceasedName: parsed.data.deceasedName ?? existing.deceasedName,
            patientMrn: parsed.data.patientMrn ? parsed.data.patientMrn.toUpperCase() : existing.patientMrn,
            dateOfDeath: parsed.data.dateOfDeath ?? existing.dateOfDeath,
            causeOfDeath: parsed.data.causeOfDeath ?? existing.causeOfDeath,
            tempCelsius: parsed.data.tempCelsius ?? existing.tempCelsius,
            status: parsed.data.status ?? existing.status,
            nextOfKinName: parsed.data.nextOfKinName ?? existing.nextOfKinName,
            nextOfKinIdRef: parsed.data.nextOfKinIdRef ?? existing.nextOfKinIdRef,
            updatedAt: new Date(),
          })
          .where(eq(mortuaryBays.id, existing.id))
          .returning();
        res.json({bay: updated});
        return;
      }
      const [created] = await db
        .insert(mortuaryBays)
        .values({
          bayCode: code,
          deceasedName: parsed.data.deceasedName || '',
          patientMrn: (parsed.data.patientMrn || '').toUpperCase(),
          dateOfDeath: parsed.data.dateOfDeath || '',
          causeOfDeath: parsed.data.causeOfDeath || '',
          tempCelsius: parsed.data.tempCelsius || '3.5',
          status: parsed.data.status || (parsed.data.deceasedName ? 'OCCUPIED' : 'AVAILABLE'),
          nextOfKinName: parsed.data.nextOfKinName || '',
          nextOfKinIdRef: parsed.data.nextOfKinIdRef || '',
        })
        .returning();
      res.status(201).json({bay: created});
    } catch (err) {
      res.status(500).json({error: err instanceof Error ? err.message : 'Unable to save mortuary bay.'});
    }
  });

  router.patch('/api/v1/clinical/mortuary/:id', withSeed, requireAuth, async (req: AuthRequest, res) => {
    const id = Number(req.params['id']);
    if (!Number.isInteger(id) || id <= 0) {
      res.status(400).json({error: 'Invalid bay ID.'});
      return;
    }
    try {
      const actor = await upsertUser(req.user!.uid, req.user!.email ?? '', req.user!.name ?? undefined);
      const [existing] = await db.select().from(mortuaryBays).where(eq(mortuaryBays.id, id)).limit(1);
      if (!existing) {
        res.status(404).json({error: 'Mortuary bay not found.'});
        return;
      }
      const release = req.body?.action === 'RELEASE';
      const [updated] = await db
        .update(mortuaryBays)
        .set({
          status: release ? 'RELEASED' : String(req.body?.status || existing.status),
          nextOfKinName: typeof req.body?.nextOfKinName === 'string' ? req.body.nextOfKinName : existing.nextOfKinName,
          nextOfKinIdRef: typeof req.body?.nextOfKinIdRef === 'string' ? req.body.nextOfKinIdRef : existing.nextOfKinIdRef,
          releaseAuthRef: release ? `REL-${new Date().getFullYear()}-${crypto.randomBytes(2).toString('hex').toUpperCase()}` : existing.releaseAuthRef,
          releasedAt: release ? new Date() : existing.releasedAt,
          releasedBy: release ? actor.displayName || actor.email : existing.releasedBy,
          tempCelsius: typeof req.body?.tempCelsius === 'string' ? req.body.tempCelsius : existing.tempCelsius,
          updatedAt: new Date(),
        })
        .where(eq(mortuaryBays.id, id))
        .returning();
      res.json({bay: updated});
    } catch (err) {
      res.status(500).json({error: err instanceof Error ? err.message : 'Unable to update mortuary bay.'});
    }
  });

  // ── 6. General Ledger, Expense Vouchers & P&L Summary ─────────────────────
  router.get('/api/v1/finance/ledger', withSeed, requireAuth, async (_req, res) => {
    try {
      const entries = await db.select().from(ledgerEntries).orderBy(desc(ledgerEntries.createdAt)).limit(250);
      const active = entries.filter((e) => e.status === 'POSTED');
      const totalRevenueXaf = active.filter((e) => e.entryType === 'REVENUE').reduce((acc, e) => acc + e.amountXaf, 0);
      const totalExpenseXaf = active.filter((e) => e.entryType === 'EXPENSE').reduce((acc, e) => acc + e.amountXaf, 0);
      const netAdjustments = active.filter((e) => e.entryType === 'ADJUSTMENT').reduce((acc, e) => acc + e.amountXaf, 0);
      res.json({
        entries,
        pnl: {
          totalRevenueXaf,
          totalExpenseXaf,
          netAdjustments,
          netSurplusXaf: totalRevenueXaf - totalExpenseXaf + netAdjustments,
        },
      });
    } catch (err) {
      res.status(500).json({error: err instanceof Error ? err.message : 'Unable to load general ledger.'});
    }
  });

  router.post('/api/v1/finance/ledger', withSeed, requireAuth, async (req: AuthRequest, res) => {
    const parsed = z
      .object({
        entryType: z.enum(['REVENUE', 'EXPENSE', 'ADJUSTMENT']),
        category: z.string().trim().min(2).max(80),
        department: z.string().trim().max(80).optional(),
        description: z.string().trim().min(2).max(240),
        amountXaf: z.number().int().min(1).max(2000000000),
        paymentMethod: z.string().trim().max(40).optional(),
        referenceNo: z.string().trim().max(80).optional(),
      })
      .safeParse(req.body);
    if (!parsed.success) {
      res.status(400).json({error: 'Invalid ledger voucher payload.'});
      return;
    }
    try {
      const actor = await upsertUser(req.user!.uid, req.user!.email ?? '', req.user!.name ?? undefined);
      const voucherNo = `VCH-${new Date().toISOString().slice(2, 10).replace(/-/g, '')}-${crypto.randomBytes(2).toString('hex').toUpperCase()}`;
      const [created] = await db
        .insert(ledgerEntries)
        .values({
          voucherNo,
          entryType: parsed.data.entryType,
          category: parsed.data.category,
          department: parsed.data.department || 'Administration',
          description: parsed.data.description,
          amountXaf: parsed.data.amountXaf,
          paymentMethod: parsed.data.paymentMethod || 'BANK',
          referenceNo: parsed.data.referenceNo || '',
          status: 'POSTED',
          createdBy: actor.displayName || actor.email,
        })
        .returning();
      res.status(201).json({entry: created});
    } catch (err) {
      res.status(500).json({error: err instanceof Error ? err.message : 'Unable to post ledger voucher.'});
    }
  });

  router.patch('/api/v1/finance/ledger/:id', withSeed, requireAuth, async (req, res) => {
    const id = Number(req.params['id']);
    if (!Number.isInteger(id) || id <= 0) {
      res.status(400).json({error: 'Invalid voucher ID.'});
      return;
    }
    try {
      const [updated] = await db
        .update(ledgerEntries)
        .set({status: req.body?.status === 'VOIDED' ? 'VOIDED' : 'POSTED'})
        .where(eq(ledgerEntries.id, id))
        .returning();
      res.json({entry: updated});
    } catch (err) {
      res.status(500).json({error: err instanceof Error ? err.message : 'Unable to update ledger voucher.'});
    }
  });

  // ── 7. Staff Payroll Engine Linked to Roster Attendance & Overtime ────────
  router.get('/api/v1/finance/payroll', withSeed, requireAuth, async (_req, res) => {
    try {
      const runs = await db.select().from(payrollRuns).orderBy(desc(payrollRuns.createdAt)).limit(200);
      res.json({runs});
    } catch (err) {
      res.status(500).json({error: err instanceof Error ? err.message : 'Unable to load payroll runs.'});
    }
  });

  router.post('/api/v1/finance/payroll/generate-from-roster', withSeed, requireAuth, async (req, res) => {
    const periodMonth = /^\d{4}-\d{2}$/.test(String(req.body?.periodMonth || ''))
      ? String(req.body.periodMonth)
      : new Date().toISOString().slice(0, 7);
    try {
      const shifts = await db.select().from(staffRosterShifts).limit(500);
      const grouped = new Map<string, {staffName: string; staffRole: string; department: string; shifts: number; otMin: number}>();
      for (const s of shifts) {
        if (!s.shiftDate.startsWith(periodMonth)) continue;
        const key = s.staffName.trim().toLowerCase();
        const prev = grouped.get(key) || {
          staffName: s.staffName,
          staffRole: s.staffRole,
          department: s.department,
          shifts: 0,
          otMin: 0,
        };
        prev.shifts += 1;
        prev.otMin += s.overtimeMinutes || 0;
        grouped.set(key, prev);
      }
      const created: Array<typeof payrollRuns.$inferSelect> = [];
      for (const info of grouped.values()) {
        const base = defaultBaseSalaryForRole(info.staffRole);
        const otPay = Math.round((info.otMin / 60) * 2500);
        const deductions = Math.round(base * 0.042); // CNPS employee estimate
        const net = Math.max(0, base + otPay - deductions);
        const [row] = await db
          .insert(payrollRuns)
          .values({
            periodMonth,
            staffName: info.staffName,
            staffRole: info.staffRole,
            department: info.department,
            baseSalaryXaf: base,
            shiftsWorked: info.shifts,
            overtimeMinutes: info.otMin,
            overtimePayXaf: otPay,
            deductionsXaf: deductions,
            netPayXaf: net,
            status: 'DRAFT',
          })
          .returning();
        created.push(row);
      }
      res.json({generatedCount: created.length, runs: created});
    } catch (err) {
      res.status(500).json({error: err instanceof Error ? err.message : 'Unable to generate payroll from roster.'});
    }
  });

  router.post('/api/v1/finance/payroll', withSeed, requireAuth, async (req, res) => {
    const parsed = z
      .object({
        periodMonth: z.string().regex(/^\d{4}-\d{2}$/),
        staffName: z.string().trim().min(2).max(120),
        staffRole: z.string().trim().max(40).optional(),
        department: z.string().trim().max(80).optional(),
        baseSalaryXaf: z.number().int().min(0),
        overtimeMinutes: z.number().int().min(0).optional(),
        deductionsXaf: z.number().int().min(0).optional(),
      })
      .safeParse(req.body);
    if (!parsed.success) {
      res.status(400).json({error: 'Invalid payroll entry payload.'});
      return;
    }
    try {
      const otMin = parsed.data.overtimeMinutes ?? 0;
      const otPay = Math.round((otMin / 60) * 2500);
      const ded = parsed.data.deductionsXaf ?? 0;
      const [created] = await db
        .insert(payrollRuns)
        .values({
          periodMonth: parsed.data.periodMonth,
          staffName: parsed.data.staffName,
          staffRole: parsed.data.staffRole || 'NURSE',
          department: parsed.data.department || 'General',
          baseSalaryXaf: parsed.data.baseSalaryXaf,
          shiftsWorked: 1,
          overtimeMinutes: otMin,
          overtimePayXaf: otPay,
          deductionsXaf: ded,
          netPayXaf: Math.max(0, parsed.data.baseSalaryXaf + otPay - ded),
          status: 'DRAFT',
        })
        .returning();
      res.status(201).json({run: created});
    } catch (err) {
      res.status(500).json({error: err instanceof Error ? err.message : 'Unable to save payroll entry.'});
    }
  });

  router.patch('/api/v1/finance/payroll/:id', withSeed, requireAuth, async (req: AuthRequest, res) => {
    const id = Number(req.params['id']);
    if (!Number.isInteger(id) || id <= 0) {
      res.status(400).json({error: 'Invalid payroll ID.'});
      return;
    }
    try {
      const actor = await upsertUser(req.user!.uid, req.user!.email ?? '', req.user!.name ?? undefined);
      const nextStatus = req.body?.status === 'PAID' ? 'PAID' : 'APPROVED';
      const [updated] = await db
        .update(payrollRuns)
        .set({status: nextStatus, approvedBy: actor.displayName || actor.email})
        .where(eq(payrollRuns.id, id))
        .returning();
      res.json({run: updated});
    } catch (err) {
      res.status(500).json({error: err instanceof Error ? err.message : 'Unable to approve payroll.'});
    }
  });

  // ── 8. Insurance e-Claim Batches & Denial Appeals ─────────────────────────
  router.get('/api/v1/finance/insurance-batches', withSeed, requireAuth, async (_req, res) => {
    try {
      const batches = await db
        .select()
        .from(insuranceClaimBatches)
        .orderBy(desc(insuranceClaimBatches.submittedAt))
        .limit(150);
      res.json({batches});
    } catch (err) {
      res.status(500).json({error: err instanceof Error ? err.message : 'Unable to load claim batches.'});
    }
  });

  router.post('/api/v1/finance/insurance-batches', withSeed, requireAuth, async (req: AuthRequest, res) => {
    const parsed = z
      .object({
        insurerName: z.string().trim().min(2).max(120),
        claimCount: z.number().int().min(1).max(5000),
        totalClaimedXaf: z.number().int().min(1),
      })
      .safeParse(req.body);
    if (!parsed.success) {
      res.status(400).json({error: 'Invalid claim batch payload.'});
      return;
    }
    try {
      const actor = await upsertUser(req.user!.uid, req.user!.email ?? '', req.user!.name ?? undefined);
      const batchNumber = `CLB-${new Date().toISOString().slice(2, 10).replace(/-/g, '')}-${crypto.randomBytes(2).toString('hex').toUpperCase()}`;
      const [created] = await db
        .insert(insuranceClaimBatches)
        .values({
          batchNumber,
          insurerName: parsed.data.insurerName,
          claimCount: parsed.data.claimCount,
          totalClaimedXaf: parsed.data.totalClaimedXaf,
          status: 'SUBMITTED',
          submittedBy: actor.displayName || actor.email,
        })
        .returning();
      res.status(201).json({batch: created});
    } catch (err) {
      res.status(500).json({error: err instanceof Error ? err.message : 'Unable to submit claim batch.'});
    }
  });

  router.patch('/api/v1/finance/insurance-batches/:id', withSeed, requireAuth, async (req, res) => {
    const id = Number(req.params['id']);
    if (!Number.isInteger(id) || id <= 0) {
      res.status(400).json({error: 'Invalid batch ID.'});
      return;
    }
    try {
      const [existing] = await db
        .select()
        .from(insuranceClaimBatches)
        .where(eq(insuranceClaimBatches.id, id))
        .limit(1);
      if (!existing) {
        res.status(404).json({error: 'Claim batch not found.'});
        return;
      }
      const [updated] = await db
        .update(insuranceClaimBatches)
        .set({
          status: String(req.body?.status || existing.status),
          approvedAmountXaf:
            typeof req.body?.approvedAmountXaf === 'number' ? req.body.approvedAmountXaf : existing.approvedAmountXaf,
          deniedAmountXaf:
            typeof req.body?.deniedAmountXaf === 'number' ? req.body.deniedAmountXaf : existing.deniedAmountXaf,
          denialReason: typeof req.body?.denialReason === 'string' ? req.body.denialReason : existing.denialReason,
          appealNotes: typeof req.body?.appealNotes === 'string' ? req.body.appealNotes : existing.appealNotes,
          updatedAt: new Date(),
        })
        .where(eq(insuranceClaimBatches.id, id))
        .returning();
      res.json({batch: updated});
    } catch (err) {
      res.status(500).json({error: err instanceof Error ? err.message : 'Unable to update claim batch.'});
    }
  });

  // ── 9. Supplier Invoice 3-Way Match vs Pharmacy PO/GRN ────────────────────
  router.get('/api/v1/finance/supplier-invoices', withSeed, requireAuth, async (_req, res) => {
    try {
      const invoices = await db.select().from(supplierInvoices).orderBy(desc(supplierInvoices.createdAt)).limit(150);
      res.json({invoices});
    } catch (err) {
      res.status(500).json({error: err instanceof Error ? err.message : 'Unable to load supplier invoices.'});
    }
  });

  router.post('/api/v1/finance/supplier-invoices', withSeed, requireAuth, async (req: AuthRequest, res) => {
    const parsed = z
      .object({
        invoiceNumber: z.string().trim().min(2).max(80),
        poNumber: z.string().trim().min(2).max(80),
        supplierName: z.string().trim().min(2).max(160),
        sku: z.string().trim().max(64).optional(),
        billedQty: z.number().int().min(1),
        unitCost: z.number().int().min(0),
        notes: z.string().trim().max(300).optional(),
      })
      .safeParse(req.body);
    if (!parsed.success) {
      res.status(400).json({error: 'Invalid supplier invoice payload.'});
      return;
    }
    try {
      const actor = await upsertUser(req.user!.uid, req.user!.email ?? '', req.user!.name ?? undefined);
      const poNum = parsed.data.poNumber.toUpperCase();
      const [po] = await db
        .select()
        .from(pharmacyPurchaseOrders)
        .where(eq(pharmacyPurchaseOrders.poNumber, poNum))
        .limit(1);
      const grnQty = po ? po.receivedQty : 0;
      const matchStatus = !po
        ? 'QTY_MISMATCH'
        : parsed.data.billedQty !== po.receivedQty
          ? 'QTY_MISMATCH'
          : po.unitCost > 0 && parsed.data.unitCost !== po.unitCost
            ? 'PRICE_MISMATCH'
            : 'MATCHED';
      const [created] = await db
        .insert(supplierInvoices)
        .values({
          invoiceNumber: parsed.data.invoiceNumber.toUpperCase(),
          poNumber: poNum,
          supplierName: parsed.data.supplierName,
          sku: (parsed.data.sku || po?.sku || '').toUpperCase(),
          grnReceivedQty: grnQty,
          billedQty: parsed.data.billedQty,
          unitCost: parsed.data.unitCost,
          totalAmountXaf: parsed.data.billedQty * parsed.data.unitCost,
          matchStatus,
          notes: parsed.data.notes || (po ? `Matched vs ${po.poNumber} (GRN ${grnQty})` : 'PO not found'),
          recordedBy: actor.displayName || actor.email,
        })
        .returning();
      res.status(201).json({invoice: created});
    } catch (err) {
      res.status(500).json({error: err instanceof Error ? err.message : 'Unable to record supplier invoice.'});
    }
  });

  // ── 10. Automated Scheduled Reports for Leadership ────────────────────────
  router.get('/api/v1/governance/scheduled-reports', withSeed, requireAuth, async (_req, res) => {
    try {
      const configs = await db
        .select()
        .from(scheduledReportConfigs)
        .orderBy(desc(scheduledReportConfigs.createdAt))
        .limit(100);
      res.json({configs});
    } catch (err) {
      res.status(500).json({error: err instanceof Error ? err.message : 'Unable to load scheduled reports.'});
    }
  });

  router.post('/api/v1/governance/scheduled-reports', withSeed, requireAuth, async (req: AuthRequest, res) => {
    const parsed = z
      .object({
        reportType: z.enum(['DAILY_EXECUTIVE', 'WEEKLY_QUALITY', 'MONTHLY_DHIS2', 'FINANCE_PL']),
        recipientEmail: z.string().trim().email().max(160),
        cadence: z.enum(['DAILY', 'WEEKLY', 'MONTHLY']),
        format: z.enum(['PDF_PRINT', 'CSV', 'JSON']).optional(),
      })
      .safeParse(req.body);
    if (!parsed.success) {
      res.status(400).json({error: 'Invalid scheduled report configuration.'});
      return;
    }
    try {
      const actor = await upsertUser(req.user!.uid, req.user!.email ?? '', req.user!.name ?? undefined);
      const [created] = await db
        .insert(scheduledReportConfigs)
        .values({
          reportType: parsed.data.reportType,
          recipientEmail: parsed.data.recipientEmail,
          cadence: parsed.data.cadence,
          format: parsed.data.format || 'PDF_PRINT',
          active: true,
          createdBy: actor.displayName || actor.email,
        })
        .returning();
      res.status(201).json({config: created});
    } catch (err) {
      res.status(500).json({error: err instanceof Error ? err.message : 'Unable to create report schedule.'});
    }
  });

  router.post('/api/v1/governance/scheduled-reports/:id/send-now', withSeed, requireAuth, async (req: AuthRequest, res) => {
    const id = Number(req.params['id']);
    if (!Number.isInteger(id) || id <= 0) {
      res.status(400).json({error: 'Invalid schedule ID.'});
      return;
    }
    try {
      const actor = await upsertUser(req.user!.uid, req.user!.email ?? '', req.user!.name ?? undefined);
      const [updated] = await db
        .update(scheduledReportConfigs)
        .set({lastSentAt: new Date()})
        .where(eq(scheduledReportConfigs.id, id))
        .returning();
      if (!updated) {
        res.status(404).json({error: 'Schedule not found.'});
        return;
      }
      await appendChainedAuditEvent({
        action: 'SCHEDULED_REPORT_DISPATCHED',
        actorName: actor.displayName || actor.email,
        actorEmail: actor.email,
        details: {reportType: updated.reportType, recipientEmail: updated.recipientEmail, format: updated.format},
      });
      res.json({config: updated, dispatchedAt: updated.lastSentAt});
    } catch (err) {
      res.status(500).json({error: err instanceof Error ? err.message : 'Unable to dispatch scheduled report.'});
    }
  });

  // ── 11. Unified Cross-Module Quick Search (v1.5 + v1.6) ───────────────────
  router.get('/api/v1/search/ops', withSeed, requireAuth, async (req, res) => {
    const q = String(req.query['q'] || '').trim().toLowerCase();
    if (!q) {
      res.json({results: []});
      return;
    }
    try {
      const [rads, refs, ors, bbs, bios, certs] = await Promise.all([
        db.select().from(radiologyOrders).limit(50),
        db.select().from(ambulanceReferrals).limit(50),
        db.select().from(surgicalCases).limit(50),
        db.select().from(bloodBankUnits).limit(50),
        db.select().from(biomedicalAssets).limit(50),
        db.select().from(civilRegistryCertificates).limit(50),
      ]);
      const results: Array<{kind: string; id: string; title: string; subtitle: string; route: string}> = [];
      for (const r of rads) {
        if (`${r.accessionNumber} ${r.patientName} ${r.modality} ${r.bodyPart}`.toLowerCase().includes(q)) {
          results.push({kind: 'RADIOLOGY', id: `rad-${r.id}`, title: `${r.accessionNumber} · ${r.patientName}`, subtitle: `${r.modality} ${r.bodyPart} (${r.status})`, route: 'ward-ops'});
        }
      }
      for (const f of refs) {
        if (`${f.transferCode} ${f.patientName} ${f.destinationFacility}`.toLowerCase().includes(q)) {
          results.push({kind: 'REFERRAL', id: `ref-${f.id}`, title: `${f.transferCode} · ${f.patientName}`, subtitle: `→ ${f.destinationFacility} (${f.status})`, route: 'ward-ops'});
        }
      }
      for (const c of ors) {
        if (`${c.caseNumber} ${c.patientName} ${c.procedureName}`.toLowerCase().includes(q)) {
          results.push({kind: 'OR_CASE', id: `or-${c.id}`, title: `${c.caseNumber} · ${c.patientName}`, subtitle: `${c.procedureName} (${c.theatreRoom})`, route: 'ward-ops'});
        }
      }
      for (const b of bbs) {
        if (`${b.unitCode} ${b.bloodGroup} ${b.reservedForName}`.toLowerCase().includes(q)) {
          results.push({kind: 'BLOOD_UNIT', id: `bb-${b.id}`, title: `${b.unitCode} · Group ${b.bloodGroup}`, subtitle: `${b.component} (${b.status})`, route: 'ward-ops'});
        }
      }
      for (const a of bios) {
        if (`${a.assetTag} ${a.equipmentName} ${a.department}`.toLowerCase().includes(q)) {
          results.push({kind: 'BIOMED', id: `bio-${a.id}`, title: `${a.assetTag} · ${a.equipmentName}`, subtitle: `${a.department} · PM ${a.nextPmDate}`, route: 'ward-ops'});
        }
      }
      for (const cr of certs) {
        if (`${cr.certificateNumber} ${cr.subjectName}`.toLowerCase().includes(q)) {
          results.push({kind: 'CIVIL_CERT', id: `cert-${cr.id}`, title: `${cr.certificateNumber} · ${cr.subjectName}`, subtitle: `${cr.certType} · ${cr.eventDate}`, route: 'ward-ops'});
        }
      }
      res.json({results: results.slice(0, 15)});
    } catch (err) {
      res.status(500).json({error: err instanceof Error ? err.message : 'Unable to search operational records.'});
    }
  });

  return router;
}
