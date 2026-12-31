/**
 * @module server/routes/ward-continuity-revenue-routes
 *
 * OPES CDMS v1.4.0 Express router powering:
 * 1. Ward Bed Nurse Assignments, Acuity Levels, Fall Risk & Oxygen Support.
 * 2. Inpatient Fluid Intake/Output (I/O) Chart & Nursing Care Plan Checklist.
 * 3. Scheduled eMAR Missed-Dose Escalation Alerts & Real-Time Ward Escalation.
 * 4. Bilingual EN/FR Discharge Packet Builder & Follow-Up Recall Creation.
 * 5. Automated Patient Recall Tracker (ANC, Immunization, Postnatal, Discharge Follow-Up).
 * 6. Revenue Integrity & Anti-Leakage Controls:
 *    - Manager Approval Workflow for Discounts, Waivers & Voids
 *    - Dispensed-vs-Billed Mismatch Detection across Pharmacy/CPOE & Cashier
 *    - Split-Payment & Mobile Money Reference Reconciliation
 *    - High-Void / Off-Hours / Variance Shift Anomaly Detection
 */
import crypto from 'node:crypto';
import express from 'express';
import {and, desc, eq} from 'drizzle-orm';
import {z} from 'zod';
import {db} from '../../db/index.ts';
import {
  cashierShifts,
  clinicalMessageLogs,
  cpoeDiagnosticOrders,
  emarMedicationOrders,
  nursingFlowsheetEntries,
  patientRecallItems,
  patients,
  rcmInvoices,
  revenueApprovalRequests,
  wardBedNursingMeta,
} from '../../db/schema.ts';
import {requireAuth, type AuthRequest} from '../../middleware/auth.ts';
import {appendChainedAuditEvent} from '../audit-chain.ts';
import {broadcastRealtimeAlert} from '../collab.ts';
import {upsertUser} from '../repository.ts';
import {getCurrentTenantId} from '../tenant-context.ts';
import {withSeed} from './route-context.ts';

const MANAGER_APPROVAL_ROLES = new Set([
  'ADMIN',
  'SUPER_ADMIN',
  'CEO',
  'DIRECTOR',
  'FINANCE',
  'CFO',
  'ACCOUNTANT',
  'BILLING_MANAGER',
  'HOSPITAL_ADMIN',
]);

const bedNursingSchema = z.object({
  wardUnit: z.string().trim().min(2).max(100),
  bedLabel: z.string().trim().min(1).max(40),
  assignedNurse: z.string().trim().max(120).optional(),
  acuityLevel: z.enum(['STABLE', 'WATCH', 'UNSTABLE', 'CRITICAL']).optional(),
  fallRisk: z.boolean().optional(),
  oxygenSupport: z.string().trim().max(80).optional(),
});

const flowsheetCreateSchema = z.object({
  patientMrn: z.string().trim().min(1).max(64),
  patientName: z.string().trim().min(1).max(160),
  wardUnit: z.string().trim().max(100).optional(),
  bedLabel: z.string().trim().max(40).optional(),
  entryType: z.enum(['FLUID_IN', 'FLUID_OUT', 'CARE_PLAN']),
  category: z.string().trim().min(1).max(40),
  label: z.string().trim().min(1).max(200),
  amountMl: z.number().int().min(0).max(20000).optional(),
  shiftLabel: z.string().trim().max(60).optional(),
  completed: z.boolean().optional(),
  notes: z.string().trim().max(500).optional(),
});

const recallCreateSchema = z.object({
  patientMrn: z.string().trim().max(64).optional(),
  patientName: z.string().trim().min(2).max(160),
  phone: z.string().trim().max(48).optional(),
  program: z.enum(['ANC', 'IMMUNIZATION', 'POSTNATAL', 'DISCHARGE_FOLLOWUP', 'CHRONIC']),
  visitLabel: z.string().trim().min(2).max(160),
  dueDate: z.string().regex(/^\d{4}-\d{2}-\d{2}$/, 'Use YYYY-MM-DD format'),
  channelPref: z.enum(['SMS', 'WHATSAPP', 'PHONE']).optional(),
  notes: z.string().trim().max(500).optional(),
});

const revenueApprovalCreateSchema = z.object({
  requestType: z.enum(['DISCOUNT', 'WAIVER', 'VOID']),
  invoiceId: z.number().int().positive().optional(),
  invoiceNumber: z.string().trim().max(64).optional(),
  patientMrn: z.string().trim().max(64).optional(),
  patientName: z.string().trim().max(160).optional(),
  originalAmount: z.number().int().min(0).optional(),
  requestedAmount: z.number().int().min(0),
  currency: z.string().trim().max(8).optional(),
  reason: z.string().trim().min(4).max(500),
});

function parseScheduledTimeMinutes(raw: string): number | null {
  const m = /^(\d{1,2}):(\d{2})/.exec(String(raw || '').trim());
  if (!m) return null;
  const hh = Number(m[1]);
  const mm = Number(m[2]);
  if (!Number.isFinite(hh) || !Number.isFinite(mm) || hh < 0 || hh > 23 || mm < 0 || mm > 59) return null;
  return hh * 60 + mm;
}

export function createWardContinuityRevenueRouter(): express.Router {
  const router = express.Router();

  // ── 1. Ward Bed Nursing Assignments & Acuity Metadata ─────────────────────
  router.get('/api/v1/ward-ops/bed-nursing', withSeed, requireAuth, async (req, res) => {
    try {
      const ward = typeof req.query['ward'] === 'string' ? req.query['ward'].trim() : '';
      const rows = await db
        .select()
        .from(wardBedNursingMeta)
        .orderBy(desc(wardBedNursingMeta.updatedAt))
        .limit(500);
      const filtered = ward && ward !== 'ALL' ? rows.filter((r) => r.wardUnit === ward) : rows;
      res.json({assignments: filtered});
    } catch (err) {
      res.status(500).json({error: err instanceof Error ? err.message : 'Unable to load nurse assignments.'});
    }
  });

  router.post('/api/v1/ward-ops/bed-nursing', withSeed, requireAuth, async (req: AuthRequest, res) => {
    const parsed = bedNursingSchema.safeParse(req.body);
    if (!parsed.success) {
      res.status(400).json({error: 'Invalid nurse assignment payload.', issues: parsed.error.issues});
      return;
    }
    try {
      const actor = await upsertUser(req.user!.uid, req.user!.email ?? '', req.user!.name ?? undefined);
      const actorName = actor.displayName || actor.email;
      const tenantId = getCurrentTenantId();
      const {wardUnit, bedLabel, assignedNurse, acuityLevel, fallRisk, oxygenSupport} = parsed.data;

      const [existing] = await db
        .select()
        .from(wardBedNursingMeta)
        .where(and(eq(wardBedNursingMeta.wardUnit, wardUnit), eq(wardBedNursingMeta.bedLabel, bedLabel)))
        .limit(1);

      let saved;
      if (existing) {
        const [updated] = await db
          .update(wardBedNursingMeta)
          .set({
            assignedNurse: assignedNurse !== undefined ? assignedNurse : existing.assignedNurse,
            acuityLevel: acuityLevel ?? existing.acuityLevel,
            fallRisk: fallRisk !== undefined ? fallRisk : existing.fallRisk,
            oxygenSupport: oxygenSupport !== undefined ? oxygenSupport : existing.oxygenSupport,
            updatedBy: actorName,
            updatedAt: new Date(),
          })
          .where(eq(wardBedNursingMeta.id, existing.id))
          .returning();
        saved = updated;
      } else {
        const [inserted] = await db
          .insert(wardBedNursingMeta)
          .values({
            tenantId,
            wardUnit,
            bedLabel,
            assignedNurse: assignedNurse ?? '',
            acuityLevel: acuityLevel ?? 'STABLE',
            fallRisk: Boolean(fallRisk),
            oxygenSupport: oxygenSupport ?? '',
            updatedBy: actorName,
          })
          .returning();
        saved = inserted;
      }

      await appendChainedAuditEvent({
        action: 'WARD_BED_NURSING_UPDATED',
        actorName,
        actorEmail: actor.email,
        details: {wardUnit, bedLabel, assignedNurse: saved.assignedNurse, acuityLevel: saved.acuityLevel},
      });
      res.json({assignment: saved});
    } catch (err) {
      res.status(500).json({error: err instanceof Error ? err.message : 'Unable to save nurse assignment.'});
    }
  });

  // ── 2. Inpatient Fluid Intake/Output (I/O) Chart & Care Plan Checklist ────
  router.get('/api/v1/ward-ops/flowsheet', withSeed, requireAuth, async (req, res) => {
    try {
      const mrn = typeof req.query['patientMrn'] === 'string' ? req.query['patientMrn'].trim().toUpperCase() : '';
      const base = db.select().from(nursingFlowsheetEntries);
      const rows = await (mrn ? base.where(eq(nursingFlowsheetEntries.patientMrn, mrn)) : base)
        .orderBy(desc(nursingFlowsheetEntries.recordedAt))
        .limit(200);

      let totalInMl = 0;
      let totalOutMl = 0;
      let carePlanTotal = 0;
      let carePlanDone = 0;
      for (const r of rows) {
        if (r.entryType === 'FLUID_IN') totalInMl += r.amountMl;
        else if (r.entryType === 'FLUID_OUT') totalOutMl += r.amountMl;
        else if (r.entryType === 'CARE_PLAN') {
          carePlanTotal += 1;
          if (r.completed) carePlanDone += 1;
        }
      }
      res.json({
        entries: rows,
        summary: {
          totalInMl,
          totalOutMl,
          netBalanceMl: totalInMl - totalOutMl,
          carePlanDone,
          carePlanTotal,
        },
      });
    } catch (err) {
      res.status(500).json({error: err instanceof Error ? err.message : 'Unable to load nursing flowsheet.'});
    }
  });

  router.post('/api/v1/ward-ops/flowsheet', withSeed, requireAuth, async (req: AuthRequest, res) => {
    const parsed = flowsheetCreateSchema.safeParse(req.body);
    if (!parsed.success) {
      res.status(400).json({error: 'Invalid flowsheet entry.', issues: parsed.error.issues});
      return;
    }
    try {
      const actor = await upsertUser(req.user!.uid, req.user!.email ?? '', req.user!.name ?? undefined);
      const actorName = actor.displayName || actor.email;
      const tenantId = getCurrentTenantId();
      const d = parsed.data;
      const [created] = await db
        .insert(nursingFlowsheetEntries)
        .values({
          tenantId,
          patientMrn: d.patientMrn.toUpperCase(),
          patientName: d.patientName,
          wardUnit: d.wardUnit || 'General Medical Ward',
          bedLabel: d.bedLabel || '',
          entryType: d.entryType,
          category: d.category.toUpperCase(),
          label: d.label,
          amountMl: d.entryType === 'CARE_PLAN' ? 0 : Math.max(0, d.amountMl ?? 0),
          shiftLabel: d.shiftLabel || 'Day Shift',
          completed: Boolean(d.completed),
          notes: d.notes || '',
          recordedBy: actorName,
        })
        .returning();

      await appendChainedAuditEvent({
        action: 'NURSING_FLOWSHEET_RECORDED',
        actorName,
        actorEmail: actor.email,
        details: {entryType: created.entryType, patientMrn: created.patientMrn, amountMl: created.amountMl, label: created.label},
      });
      res.status(201).json({entry: created});
    } catch (err) {
      res.status(500).json({error: err instanceof Error ? err.message : 'Unable to save flowsheet entry.'});
    }
  });

  router.patch('/api/v1/ward-ops/flowsheet/:id', withSeed, requireAuth, async (req: AuthRequest, res) => {
    const id = Number(req.params['id']);
    if (!Number.isInteger(id) || id <= 0) {
      res.status(400).json({error: 'Invalid flowsheet entry ID.'});
      return;
    }
    const parsed = z
      .object({
        completed: z.boolean().optional(),
        notes: z.string().trim().max(500).optional(),
      })
      .safeParse(req.body);
    if (!parsed.success) {
      res.status(400).json({error: 'Invalid flowsheet update.'});
      return;
    }
    try {
      const [existing] = await db.select().from(nursingFlowsheetEntries).where(eq(nursingFlowsheetEntries.id, id)).limit(1);
      if (!existing) {
        res.status(404).json({error: 'Flowsheet entry not found.'});
        return;
      }
      const [updated] = await db
        .update(nursingFlowsheetEntries)
        .set({
          completed: parsed.data.completed !== undefined ? parsed.data.completed : existing.completed,
          notes: parsed.data.notes !== undefined ? parsed.data.notes : existing.notes,
        })
        .where(eq(nursingFlowsheetEntries.id, id))
        .returning();
      res.json({entry: updated});
    } catch (err) {
      res.status(500).json({error: err instanceof Error ? err.message : 'Unable to update flowsheet entry.'});
    }
  });

  router.delete('/api/v1/ward-ops/flowsheet/:id', withSeed, requireAuth, async (req, res) => {
    const id = Number(req.params['id']);
    if (!Number.isInteger(id) || id <= 0) {
      res.status(400).json({error: 'Invalid flowsheet entry ID.'});
      return;
    }
    try {
      await db.delete(nursingFlowsheetEntries).where(eq(nursingFlowsheetEntries.id, id));
      res.json({ok: true});
    } catch (err) {
      res.status(500).json({error: err instanceof Error ? err.message : 'Unable to delete entry.'});
    }
  });

  // ── 3. Scheduled eMAR Missed-Dose Escalation Alerts ───────────────────────
  router.get('/api/v1/ward-ops/emar/escalations', withSeed, requireAuth, async (_req, res) => {
    try {
      const orders = await db
        .select()
        .from(emarMedicationOrders)
        .orderBy(desc(emarMedicationOrders.createdAt))
        .limit(200);

      const now = new Date();
      const nowMin = now.getHours() * 60 + now.getMinutes();

      const escalations = orders
        .filter((o) => o.status !== 'GIVEN' && o.status !== 'ADMINISTERED' && o.status !== 'DISCONTINUED')
        .map((o) => {
          const schedMin = parseScheduledTimeMinutes(o.scheduledTime);
          const minutesOverdue = schedMin !== null ? nowMin - schedMin : 0;
          const isExplicitHold = o.status === 'HELD' || o.status === 'REFUSED' || o.status === 'MISSED';
          const severity: 'CRITICAL' | 'OVERDUE' | 'UPCOMING' =
            isExplicitHold || minutesOverdue >= 120
              ? 'CRITICAL'
              : minutesOverdue >= 45
                ? 'OVERDUE'
                : 'UPCOMING';
          return {
            id: o.id,
            patientMrn: o.patientMrn,
            patientName: o.patientName,
            wardUnit: o.wardUnit,
            bedLabel: o.bedLabel,
            medication: o.medication,
            dose: o.dose,
            route: o.route,
            scheduledTime: o.scheduledTime,
            status: o.status,
            minutesOverdue: Math.max(0, minutesOverdue),
            severity,
            recommendedAction:
              severity === 'CRITICAL'
                ? 'Notify Charge Nurse & Attending Physician immediately'
                : severity === 'OVERDUE'
                  ? 'Prioritize bedside administration & document variance'
                  : 'Scheduled for current medication pass',
          };
        })
        .filter((e) => e.severity !== 'UPCOMING' || e.minutesOverdue > 0)
        .sort((a, b) => {
          const rank: Record<'CRITICAL' | 'OVERDUE' | 'UPCOMING', number> = {CRITICAL: 0, OVERDUE: 1, UPCOMING: 2};
          return rank[a.severity] - rank[b.severity] || b.minutesOverdue - a.minutesOverdue;
        });

      res.json({
        escalations,
        counts: {
          critical: escalations.filter((e) => e.severity === 'CRITICAL').length,
          overdue: escalations.filter((e) => e.severity === 'OVERDUE').length,
        },
      });
    } catch (err) {
      res.status(500).json({error: err instanceof Error ? err.message : 'Unable to evaluate eMAR escalations.'});
    }
  });

  router.post('/api/v1/ward-ops/emar/:id/escalate', withSeed, requireAuth, async (req: AuthRequest, res) => {
    const id = Number(req.params['id']);
    if (!Number.isInteger(id) || id <= 0) {
      res.status(400).json({error: 'Invalid eMAR order ID.'});
      return;
    }
    try {
      const actor = await upsertUser(req.user!.uid, req.user!.email ?? '', req.user!.name ?? undefined);
      const actorName = actor.displayName || actor.email;
      const [order] = await db.select().from(emarMedicationOrders).where(eq(emarMedicationOrders.id, id)).limit(1);
      if (!order) {
        res.status(404).json({error: 'Medication order not found.'});
        return;
      }
      const note = typeof req.body?.note === 'string' ? req.body.note.trim().slice(0, 300) : '';
      const updatedNotes = [order.notes, `[ESCALATED ${new Date().toISOString().slice(11, 16)} by ${actorName}] ${note || 'Missed dose escalated to Charge Nurse'}`]
        .filter(Boolean)
        .join(' | ');

      await db.update(emarMedicationOrders).set({notes: updatedNotes}).where(eq(emarMedicationOrders.id, id));

      broadcastRealtimeAlert({
        kind: 'EMAR_MISSED_DOSE',
        title: `eMAR Escalation: ${order.medication} (${order.bedLabel || order.wardUnit})`,
        subtitle: `${order.patientName} (${order.patientMrn}) missed/overdue ${order.dose} ${order.route} scheduled at ${order.scheduledTime || 'TBD'}. Escalated by ${actorName}.`,
      });

      await appendChainedAuditEvent({
        action: 'EMAR_MISSED_DOSE_ESCALATED',
        actorName,
        actorEmail: actor.email,
        details: {orderId: id, patientMrn: order.patientMrn, medication: order.medication, scheduledTime: order.scheduledTime},
      });
      res.json({ok: true});
    } catch (err) {
      res.status(500).json({error: err instanceof Error ? err.message : 'Unable to escalate missed dose.'});
    }
  });

  // ── 4. Bilingual EN/FR Discharge Packet Builder ───────────────────────────
  router.get('/api/v1/patients/:mrn/discharge-packet', withSeed, requireAuth, async (req, res) => {
    const mrn = String(req.params['mrn'] || '').trim().toUpperCase();
    if (!mrn) {
      res.status(400).json({error: 'Patient MRN is required.'});
      return;
    }
    try {
      const [patient] = await db.select().from(patients).where(eq(patients.mrn, mrn)).limit(1);
      if (!patient) {
        res.status(404).json({error: 'Patient not found.'});
        return;
      }
      const meds = await db
        .select()
        .from(emarMedicationOrders)
        .where(eq(emarMedicationOrders.patientMrn, mrn))
        .orderBy(desc(emarMedicationOrders.createdAt))
        .limit(25);
      const orders = await db
        .select()
        .from(cpoeDiagnosticOrders)
        .where(eq(cpoeDiagnosticOrders.patientMrn, mrn))
        .orderBy(desc(cpoeDiagnosticOrders.updatedAt))
        .limit(15);
      const invoices = await db
        .select()
        .from(rcmInvoices)
        .where(eq(rcmInvoices.patientMrn, mrn))
        .orderBy(desc(rcmInvoices.createdAt))
        .limit(10);
      const recalls = await db
        .select()
        .from(patientRecallItems)
        .where(eq(patientRecallItems.patientMrn, mrn))
        .orderBy(desc(patientRecallItems.dueDate))
        .limit(10);

      const defaultFollowupDate = new Date(Date.now() + 7 * 86400_000).toISOString().slice(0, 10);
      const totalBalanceDue = invoices.reduce(
        (sum, inv) => sum + (inv.status === 'VOID' ? 0 : Math.max(0, inv.patientDueAmount - inv.paidAmount)),
        0,
      );

      res.json({
        generatedAt: new Date().toISOString(),
        patient: {
          mrn: patient.mrn,
          fullName: patient.fullName,
          dateOfBirth: patient.dateOfBirth,
          sex: patient.sex,
          phone: patient.phone,
          bloodGroup: patient.bloodGroup,
          allergies: patient.allergies,
        },
        medications: meds.map((m) => ({
          medication: m.medication,
          dose: m.dose,
          route: m.route,
          frequency: m.frequency,
          status: m.status,
        })),
        recentDiagnostics: orders.map((o) => ({
          orderNumber: o.orderNumber,
          testName: o.testName,
          category: o.category,
          status: o.status,
          resultSummary: o.resultSummary,
          isCritical: o.isCritical,
        })),
        billing: {
          balanceDue: totalBalanceDue,
          currency: invoices[0]?.currency || 'XAF',
          invoices: invoices.map((i) => ({
            invoiceNumber: i.invoiceNumber,
            patientDueAmount: i.patientDueAmount,
            paidAmount: i.paidAmount,
            status: i.status,
          })),
        },
        followUpRecalls: recalls,
        suggestedFollowUpDate: recalls[0]?.dueDate || defaultFollowupDate,
        checklistEn: [
          'Take all prescribed medications at the exact doses and times listed.',
          'Return immediately for fever >= 38.5 C, difficulty breathing, severe pain, or bleeding.',
          'Keep wound/dressing clean and dry; report redness, swelling, or drainage.',
          'Bring this discharge packet and previous lab results to your follow-up visit.',
        ],
        checklistFr: [
          'Prenez tous les medicaments prescrits aux doses et heures exactes indiquees.',
          'Revenez immediatement en cas de fievre >= 38,5 C, gene respiratoire, douleur intense ou saignement.',
          'Gardez la plaie/le pansement propre et sec; signalez rougeur, gonflement ou ecoulement.',
          'Apportez ce dossier de sortie et vos anciens resultats de laboratoire lors de votre suivi.',
        ],
      });
    } catch (err) {
      res.status(500).json({error: err instanceof Error ? err.message : 'Unable to build discharge packet.'});
    }
  });

  router.post('/api/v1/patients/:mrn/discharge-packet/send', withSeed, requireAuth, async (req: AuthRequest, res) => {
    const mrn = String(req.params['mrn'] || '').trim().toUpperCase();
    const parsed = z
      .object({
        channel: z.enum(['SMS', 'WHATSAPP', 'PRINT']).default('WHATSAPP'),
        phone: z.string().trim().max(48).optional(),
        followUpDate: z.string().regex(/^\d{4}-\d{2}-\d{2}$/).optional(),
        followUpLabel: z.string().trim().max(160).optional(),
        messageText: z.string().trim().min(5).max(1200),
      })
      .safeParse(req.body);
    if (!mrn || !parsed.success) {
      res.status(400).json({error: 'Invalid discharge packet dispatch payload.'});
      return;
    }
    try {
      const actor = await upsertUser(req.user!.uid, req.user!.email ?? '', req.user!.name ?? undefined);
      const actorName = actor.displayName || actor.email;
      const tenantId = getCurrentTenantId();
      const [patient] = await db.select().from(patients).where(eq(patients.mrn, mrn)).limit(1);
      if (!patient) {
        res.status(404).json({error: 'Patient not found.'});
        return;
      }

      if (parsed.data.channel !== 'PRINT') {
        await db.insert(clinicalMessageLogs).values({
          channel: parsed.data.channel,
          recipientPhone: parsed.data.phone || patient.phone || 'N/A',
          patientName: patient.fullName,
          patientMrn: mrn,
          templateKind: 'DISCHARGE_PACKET',
          messageBody: parsed.data.messageText,
          provider: 'OPES_DISCHARGE_TEMPLATE',
          status: 'QUEUED',
          sentBy: actorName,
          sentByEmail: actor.email,
        });
      }

      let recall = null;
      if (parsed.data.followUpDate) {
        const [inserted] = await db
          .insert(patientRecallItems)
          .values({
            tenantId,
            patientMrn: mrn,
            patientName: patient.fullName,
            phone: parsed.data.phone || patient.phone || '',
            program: 'DISCHARGE_FOLLOWUP',
            visitLabel: parsed.data.followUpLabel || 'Post-Discharge Review Visit',
            dueDate: parsed.data.followUpDate,
            status: 'DUE',
            channelPref: parsed.data.channel === 'PRINT' ? 'WHATSAPP' : parsed.data.channel,
            notes: `Created from bilingual EN/FR discharge packet by ${actorName}`,
            createdBy: actorName,
          })
          .returning();
        recall = inserted;
      }

      await appendChainedAuditEvent({
        action: 'DISCHARGE_PACKET_DISPATCHED',
        actorName,
        actorEmail: actor.email,
        details: {patientMrn: mrn, channel: parsed.data.channel, followUpDate: parsed.data.followUpDate || null},
      });
      res.json({ok: true, recall});
    } catch (err) {
      res.status(500).json({error: err instanceof Error ? err.message : 'Unable to dispatch discharge packet.'});
    }
  });

  // ── 5. Automated Patient Recall Tracker (ANC, Immunization, Postnatal) ────
  router.get('/api/v1/recalls', withSeed, requireAuth, async (req, res) => {
    try {
      const program = typeof req.query['program'] === 'string' ? req.query['program'].trim().toUpperCase() : 'ALL';
      const statusFilter = typeof req.query['status'] === 'string' ? req.query['status'].trim().toUpperCase() : 'ALL';
      const rows = await db
        .select()
        .from(patientRecallItems)
        .orderBy(desc(patientRecallItems.dueDate))
        .limit(300);

      const todayIso = new Date().toISOString().slice(0, 10);
      const enriched = rows.map((r) => {
        const computedStatus =
          r.status === 'COMPLETED'
            ? 'COMPLETED'
            : r.dueDate < todayIso && r.status !== 'REMINDED'
              ? 'OVERDUE'
              : r.status;
        return {...r, computedStatus};
      });

      const filtered = enriched.filter((r) => {
        if (program && program !== 'ALL' && r.program !== program) return false;
        if (statusFilter && statusFilter !== 'ALL' && r.computedStatus !== statusFilter) return false;
        return true;
      });

      res.json({
        recalls: filtered,
        counts: {
          total: enriched.length,
          overdue: enriched.filter((r) => r.computedStatus === 'OVERDUE').length,
          due: enriched.filter((r) => r.computedStatus === 'DUE').length,
          reminded: enriched.filter((r) => r.computedStatus === 'REMINDED').length,
          completed: enriched.filter((r) => r.computedStatus === 'COMPLETED').length,
        },
      });
    } catch (err) {
      res.status(500).json({error: err instanceof Error ? err.message : 'Unable to load recall tracker.'});
    }
  });

  router.post('/api/v1/recalls', withSeed, requireAuth, async (req: AuthRequest, res) => {
    const parsed = recallCreateSchema.safeParse(req.body);
    if (!parsed.success) {
      res.status(400).json({error: 'Invalid recall entry.', issues: parsed.error.issues});
      return;
    }
    try {
      const actor = await upsertUser(req.user!.uid, req.user!.email ?? '', req.user!.name ?? undefined);
      const actorName = actor.displayName || actor.email;
      const tenantId = getCurrentTenantId();
      const todayIso = new Date().toISOString().slice(0, 10);
      const [created] = await db
        .insert(patientRecallItems)
        .values({
          tenantId,
          patientMrn: (parsed.data.patientMrn || '').toUpperCase(),
          patientName: parsed.data.patientName,
          phone: parsed.data.phone || '',
          program: parsed.data.program,
          visitLabel: parsed.data.visitLabel,
          dueDate: parsed.data.dueDate,
          status: parsed.data.dueDate < todayIso ? 'OVERDUE' : 'DUE',
          channelPref: parsed.data.channelPref || 'WHATSAPP',
          notes: parsed.data.notes || '',
          createdBy: actorName,
        })
        .returning();
      res.status(201).json({recall: created});
    } catch (err) {
      res.status(500).json({error: err instanceof Error ? err.message : 'Unable to create recall item.'});
    }
  });

  router.patch('/api/v1/recalls/:id', withSeed, requireAuth, async (req: AuthRequest, res) => {
    const id = Number(req.params['id']);
    if (!Number.isInteger(id) || id <= 0) {
      res.status(400).json({error: 'Invalid recall ID.'});
      return;
    }
    const parsed = z
      .object({
        status: z.enum(['DUE', 'OVERDUE', 'REMINDED', 'COMPLETED']).optional(),
        dueDate: z.string().regex(/^\d{4}-\d{2}-\d{2}$/).optional(),
        notes: z.string().trim().max(500).optional(),
        logReminder: z.boolean().optional(),
        messageBody: z.string().trim().max(1000).optional(),
      })
      .safeParse(req.body);
    if (!parsed.success) {
      res.status(400).json({error: 'Invalid recall update.'});
      return;
    }
    try {
      const actor = await upsertUser(req.user!.uid, req.user!.email ?? '', req.user!.name ?? undefined);
      const actorName = actor.displayName || actor.email;
      const [existing] = await db.select().from(patientRecallItems).where(eq(patientRecallItems.id, id)).limit(1);
      if (!existing) {
        res.status(404).json({error: 'Recall item not found.'});
        return;
      }
      const nextStatus = parsed.data.status ?? existing.status;
      const [updated] = await db
        .update(patientRecallItems)
        .set({
          status: nextStatus,
          dueDate: parsed.data.dueDate ?? existing.dueDate,
          notes: parsed.data.notes !== undefined ? parsed.data.notes : existing.notes,
          lastContactedAt: nextStatus === 'REMINDED' || parsed.data.logReminder ? new Date() : existing.lastContactedAt,
          updatedAt: new Date(),
        })
        .where(eq(patientRecallItems.id, id))
        .returning();

      if (parsed.data.logReminder && parsed.data.messageBody) {
        await db.insert(clinicalMessageLogs).values({
          channel: existing.channelPref === 'SMS' ? 'SMS' : 'WHATSAPP',
          recipientPhone: existing.phone || 'N/A',
          patientName: existing.patientName,
          patientMrn: existing.patientMrn,
          templateKind: 'RECALL_REMINDER',
          messageBody: parsed.data.messageBody,
          provider: 'OPES_RECALL_TEMPLATE',
          status: 'QUEUED',
          sentBy: actorName,
          sentByEmail: actor.email,
        });
      }
      res.json({recall: updated});
    } catch (err) {
      res.status(500).json({error: err instanceof Error ? err.message : 'Unable to update recall item.'});
    }
  });

  router.delete('/api/v1/recalls/:id', withSeed, requireAuth, async (req, res) => {
    const id = Number(req.params['id']);
    if (!Number.isInteger(id) || id <= 0) {
      res.status(400).json({error: 'Invalid recall ID.'});
      return;
    }
    try {
      await db.delete(patientRecallItems).where(eq(patientRecallItems.id, id));
      res.json({ok: true});
    } catch (err) {
      res.status(500).json({error: err instanceof Error ? err.message : 'Unable to delete recall item.'});
    }
  });

  // ── 6. Revenue Integrity, Anti-Leakage & Manager Approvals ────────────────
  router.get('/api/v1/rcm/integrity/overview', withSeed, requireAuth, async (_req, res) => {
    try {
      const [invoices, shifts, emarRows, cpoeRows, approvals] = await Promise.all([
        db.select().from(rcmInvoices).orderBy(desc(rcmInvoices.createdAt)).limit(250),
        db.select().from(cashierShifts).orderBy(desc(cashierShifts.openedAt)).limit(60),
        db.select().from(emarMedicationOrders).orderBy(desc(emarMedicationOrders.createdAt)).limit(150),
        db.select().from(cpoeDiagnosticOrders).orderBy(desc(cpoeDiagnosticOrders.updatedAt)).limit(150),
        db.select().from(revenueApprovalRequests).orderBy(desc(revenueApprovalRequests.createdAt)).limit(100),
      ]);

      // A. Dispensed-vs-Billed Mismatch Detection
      const billedMrns = new Set(
        invoices.filter((i) => i.status !== 'VOID').map((i) => i.patientMrn.trim().toUpperCase()),
      );
      const mismatches: Array<{
        source: 'PHARMACY_EMAR' | 'LAB_CPOE';
        patientMrn: string;
        patientName: string;
        itemLabel: string;
        status: string;
        timestamp: string;
        severity: 'HIGH' | 'MEDIUM';
      }> = [];
      const seenKeys = new Set<string>();
      for (const m of emarRows) {
        const mrn = m.patientMrn.trim().toUpperCase();
        if (!mrn || billedMrns.has(mrn)) continue;
        const key = `EMAR:${mrn}:${m.medication.toLowerCase()}`;
        if (seenKeys.has(key)) continue;
        seenKeys.add(key);
        mismatches.push({
          source: 'PHARMACY_EMAR',
          patientMrn: mrn,
          patientName: m.patientName,
          itemLabel: `${m.medication} (${m.dose || 'dose'})`,
          status: m.status,
          timestamp: m.createdAt.toISOString(),
          severity: 'HIGH',
        });
      }
      for (const o of cpoeRows) {
        const mrn = o.patientMrn.trim().toUpperCase();
        if (!mrn || billedMrns.has(mrn)) continue;
        const key = `CPOE:${mrn}:${o.testName.toLowerCase()}`;
        if (seenKeys.has(key)) continue;
        seenKeys.add(key);
        mismatches.push({
          source: 'LAB_CPOE',
          patientMrn: mrn,
          patientName: o.patientName,
          itemLabel: `${o.testName} (${o.category})`,
          status: o.status,
          timestamp: o.updatedAt.toISOString(),
          severity: o.status === 'RESULTED' || o.status === 'CRITICAL_ACK' ? 'HIGH' : 'MEDIUM',
        });
      }

      // B. Split-Payment & Mobile Money Reconciliation
      const momoTotals = {
        cash: 0,
        mtnMomo: 0,
        orangeMoney: 0,
        cardBank: 0,
        insurance: 0,
        refunds: 0,
        missingRefCount: 0,
        duplicateRefCount: 0,
      };
      const seenMomoRefs = new Map<string, number>();
      const momoIssues: Array<{
        shiftCode: string;
        channel: string;
        amount: number;
        reference: string;
        issue: 'MISSING_REFERENCE' | 'DUPLICATE_REFERENCE';
        patientName: string;
      }> = [];

      for (const s of shifts) {
        momoTotals.cash += s.cashTotal;
        momoTotals.mtnMomo += s.mtnMomoTotal;
        momoTotals.orangeMoney += s.orangeMoneyTotal;
        momoTotals.cardBank += s.cardBankTotal;
        momoTotals.insurance += s.insuranceTotal;
        momoTotals.refunds += s.refundsTotal;

        for (const tx of s.transactionsJson || []) {
          if (tx.channel === 'MTN_MOMO' || tx.channel === 'ORANGE_MONEY') {
            const ref = String(tx.reference || '').trim().toUpperCase();
            if (!ref) {
              momoTotals.missingRefCount += 1;
              momoIssues.push({
                shiftCode: s.shiftCode,
                channel: tx.channel,
                amount: tx.amount,
                reference: '(missing)',
                issue: 'MISSING_REFERENCE',
                patientName: tx.patientName || 'Walk-in',
              });
            } else {
              const count = (seenMomoRefs.get(ref) || 0) + 1;
              seenMomoRefs.set(ref, count);
              if (count > 1) {
                momoTotals.duplicateRefCount += 1;
                momoIssues.push({
                  shiftCode: s.shiftCode,
                  channel: tx.channel,
                  amount: tx.amount,
                  reference: ref,
                  issue: 'DUPLICATE_REFERENCE',
                  patientName: tx.patientName || 'Walk-in',
                });
              }
            }
          }
        }
      }

      // C. Automatic Anomaly Flags for High-Void / Off-Hours / Variance Shifts
      const shiftAnomalies: Array<{
        shiftId: number;
        shiftCode: string;
        cashierName: string;
        registerName: string;
        flags: string[];
        severity: 'CRITICAL' | 'WARNING';
        refundRatioPct: number;
        variance: number;
        openedAt: string;
      }> = [];
      for (const s of shifts) {
        const gross = s.cashTotal + s.mtnMomoTotal + s.orangeMoneyTotal + s.cardBankTotal + s.insuranceTotal;
        const refundRatioPct = gross > 0 ? Math.round((s.refundsTotal / gross) * 1000) / 10 : 0;
        const flags: string[] = [];
        const openHour = new Date(s.openedAt).getHours();
        if (refundRatioPct >= 10) flags.push(`High refund/void ratio (${refundRatioPct}%)`);
        if (Math.abs(s.variance) >= 2000) flags.push(`Cash variance ${s.variance >= 0 ? '+' : ''}${s.variance.toLocaleString()} ${s.currency}`);
        if (openHour < 6 || openHour >= 22) flags.push(`Off-hours shift opened (${String(openHour).padStart(2, '0')}:00)`);
        if (flags.length > 0) {
          shiftAnomalies.push({
            shiftId: s.id,
            shiftCode: s.shiftCode,
            cashierName: s.cashierName,
            registerName: s.registerName,
            flags,
            severity: refundRatioPct >= 20 || Math.abs(s.variance) >= 10000 ? 'CRITICAL' : 'WARNING',
            refundRatioPct,
            variance: s.variance,
            openedAt: s.openedAt.toISOString(),
          });
        }
      }

      res.json({
        approvals,
        pendingApprovalCount: approvals.filter((a) => a.status === 'PENDING').length,
        mismatches: mismatches.slice(0, 40),
        momoTotals,
        momoIssues: momoIssues.slice(0, 40),
        shiftAnomalies,
      });
    } catch (err) {
      res.status(500).json({error: err instanceof Error ? err.message : 'Unable to compute revenue integrity overview.'});
    }
  });

  router.post('/api/v1/rcm/approvals', withSeed, requireAuth, async (req: AuthRequest, res) => {
    const parsed = revenueApprovalCreateSchema.safeParse(req.body);
    if (!parsed.success) {
      res.status(400).json({error: 'Invalid approval request.', issues: parsed.error.issues});
      return;
    }
    try {
      const actor = await upsertUser(req.user!.uid, req.user!.email ?? '', req.user!.name ?? undefined);
      const actorName = actor.displayName || actor.email;
      const tenantId = getCurrentTenantId();
      const d = parsed.data;

      let invoiceRow = null;
      if (d.invoiceId) {
        const [found] = await db.select().from(rcmInvoices).where(eq(rcmInvoices.id, d.invoiceId)).limit(1);
        invoiceRow = found || null;
      } else if (d.invoiceNumber) {
        const [found] = await db
          .select()
          .from(rcmInvoices)
          .where(eq(rcmInvoices.invoiceNumber, d.invoiceNumber.trim().toUpperCase()))
          .limit(1);
        invoiceRow = found || null;
      }

      const originalAmount = d.originalAmount ?? invoiceRow?.patientDueAmount ?? d.requestedAmount;
      const requestCode = `REV-${new Date().toISOString().slice(2, 10).replace(/-/g, '')}-${crypto.randomBytes(2).toString('hex').toUpperCase()}`;

      const [created] = await db
        .insert(revenueApprovalRequests)
        .values({
          tenantId,
          requestCode,
          requestType: d.requestType,
          invoiceId: invoiceRow?.id ?? null,
          invoiceNumber: invoiceRow?.invoiceNumber || d.invoiceNumber || '',
          patientMrn: (invoiceRow?.patientMrn || d.patientMrn || '').toUpperCase(),
          patientName: invoiceRow?.patientName || d.patientName || '',
          originalAmount,
          requestedAmount: d.requestType === 'VOID' ? originalAmount : d.requestedAmount,
          currency: invoiceRow?.currency || d.currency || 'XAF',
          reason: d.reason,
          status: 'PENDING',
          requestedBy: actorName,
          requestedByEmail: actor.email,
        })
        .returning();

      await appendChainedAuditEvent({
        action: `REVENUE_${d.requestType}_REQUESTED`,
        actorName,
        actorEmail: actor.email,
        details: {requestCode, invoiceNumber: created.invoiceNumber, requestedAmount: created.requestedAmount, reason: d.reason},
      });
      res.status(201).json({approval: created});
    } catch (err) {
      res.status(500).json({error: err instanceof Error ? err.message : 'Unable to submit approval request.'});
    }
  });

  router.post('/api/v1/rcm/approvals/:id/review', withSeed, requireAuth, async (req: AuthRequest, res) => {
    const id = Number(req.params['id']);
    if (!Number.isInteger(id) || id <= 0) {
      res.status(400).json({error: 'Invalid approval ID.'});
      return;
    }
    const parsed = z
      .object({
        decision: z.enum(['APPROVED', 'REJECTED']),
        reviewNote: z.string().trim().max(400).optional(),
      })
      .safeParse(req.body);
    if (!parsed.success) {
      res.status(400).json({error: 'Invalid decision payload.'});
      return;
    }
    try {
      const actor = await upsertUser(req.user!.uid, req.user!.email ?? '', req.user!.name ?? undefined);
      const actorName = actor.displayName || actor.email;
      const actorRole = String(actor.role || '').toUpperCase();
      if (!MANAGER_APPROVAL_ROLES.has(actorRole)) {
        res.status(403).json({
          error: 'Manager authorization required (Director, Finance, Admin, or CEO) to approve or reject discounts, waivers, and voids.',
        });
        return;
      }

      const [reqRow] = await db.select().from(revenueApprovalRequests).where(eq(revenueApprovalRequests.id, id)).limit(1);
      if (!reqRow) {
        res.status(404).json({error: 'Approval request not found.'});
        return;
      }
      if (reqRow.status !== 'PENDING') {
        res.status(409).json({error: `Request ${reqRow.requestCode} is already ${reqRow.status}.`});
        return;
      }

      const [updated] = await db
        .update(revenueApprovalRequests)
        .set({
          status: parsed.data.decision,
          reviewedBy: actorName,
          reviewedAt: new Date(),
          reviewNote: parsed.data.reviewNote || '',
        })
        .where(eq(revenueApprovalRequests.id, id))
        .returning();

      // Apply approved discount / waiver / void directly to linked invoice
      if (parsed.data.decision === 'APPROVED' && reqRow.invoiceId) {
        const [inv] = await db.select().from(rcmInvoices).where(eq(rcmInvoices.id, reqRow.invoiceId)).limit(1);
        if (inv) {
          if (reqRow.requestType === 'VOID') {
            await db.update(rcmInvoices).set({status: 'VOID', updatedAt: new Date()}).where(eq(rcmInvoices.id, inv.id));
          } else {
            const nextDue = Math.max(0, inv.patientDueAmount - reqRow.requestedAmount);
            const nextStatus = nextDue <= inv.paidAmount ? 'PAID' : inv.paidAmount > 0 ? 'PARTIALLY_PAID' : inv.status;
            await db
              .update(rcmInvoices)
              .set({patientDueAmount: nextDue, status: nextStatus, updatedAt: new Date()})
              .where(eq(rcmInvoices.id, inv.id));
          }
        }
      }

      await appendChainedAuditEvent({
        action: `REVENUE_${reqRow.requestType}_${parsed.data.decision}`,
        actorName,
        actorEmail: actor.email,
        details: {
          requestCode: reqRow.requestCode,
          invoiceNumber: reqRow.invoiceNumber,
          requestedAmount: reqRow.requestedAmount,
          reviewNote: parsed.data.reviewNote || '',
        },
      });
      res.json({approval: updated});
    } catch (err) {
      res.status(500).json({error: err instanceof Error ? err.message : 'Unable to review approval request.'});
    }
  });

  return router;
}
