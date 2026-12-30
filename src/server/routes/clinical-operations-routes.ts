/**
 * @module server/routes/clinical-operations-routes
 *
 * REST routes for:
 * - Live Ward Bed Management (status, transfer, discharge & cleaning)
 * - SBAR Shift Handover Board
 * - eMAR & Pharmacy Dispensing Queue
 * - Outpatient Scheduling & ED Triage Board
 * - CPOE Lab & Imaging Order Tracking Worklist
 * - Longitudinal Patient Vitals/Lab Trends & NEWS2 Scoring
 * - Server-synced Notification Read State, Expo Push Registration & SMS/WhatsApp Gateway
 */
import express from 'express';
import {z} from 'zod';
import {requireAuth, type AuthRequest} from '../../middleware/auth.ts';
import {broadcastRealtimeAlert} from '../collab.ts';
import {logAuditEvent, upsertUser} from '../repository.ts';
import {
  acknowledgeSbarHandover,
  adjustPharmacyInventoryStock,
  computePatientLongitudinalTrends,
  createCpoeOrder,
  createEmarOrder,
  createOutpatientTriage,
  createSbarHandover,
  dischargePatientFromWard,
  getPilotReadinessStats,
  listClinicalMessageLogs,
  listCpoeOrders,
  listEmarOrdersWithSafety,
  listOutpatientTriage,
  listPharmacyInventory,
  listSbarHandovers,
  listWardBeds,
  markNotificationsRead,
  notifyMobileCliniciansPush,
  recordClinicalMessageLog,
  recordEmarAction,
  registerMobilePushToken,
  seedHospitalPilotDemoPack,
  transferPatientBed,
  updateCpoeOrder,
  updateOutpatientTriage,
  upsertPharmacyInventoryItem,
  upsertWardBedStatus,
} from '../services/clinical-operations-service.ts';
import {evaluateExpiryStatus} from '../../shared/clinical-safety.ts';
import {
  getMessagingProviderSummary,
  sendClinicalSmsOrWhatsapp,
} from '../services/sms-messaging-service.ts';
import {withSeed} from './route-context.ts';

export function createClinicalOperationsRouter(): express.Router {
  const router = express.Router();

  // ── 1. Ward Bed Management ────────────────────────────────────────────────
  router.get('/api/v1/ward-ops/beds', withSeed, requireAuth, async (req, res) => {
    try {
      const ward = typeof req.query['ward'] === 'string' ? req.query['ward'].trim() : undefined;
      const beds = await listWardBeds(ward || undefined);
      res.json({beds});
    } catch (err) {
      res.status(500).json({error: err instanceof Error ? err.message : 'Unable to load ward beds.'});
    }
  });

  router.post('/api/v1/ward-ops/beds/status', withSeed, requireAuth, async (req: AuthRequest, res) => {
    const parsed = z
      .object({
        wardUnit: z.string().trim().min(2).max(100),
        bedLabel: z.string().trim().min(1).max(40),
        status: z.enum(['AVAILABLE', 'OCCUPIED', 'CLEANING', 'ISOLATION', 'MAINTENANCE']),
        isolationType: z.string().max(80).optional(),
        notes: z.string().max(400).optional(),
      })
      .safeParse(req.body);
    if (!parsed.success) {
      res.status(400).json({error: 'Invalid bed status update.', issues: parsed.error.issues});
      return;
    }
    try {
      const actor = await upsertUser(req.user!.uid, req.user!.email ?? '', req.user!.name ?? undefined);
      const bed = await upsertWardBedStatus({...parsed.data, actorName: actor.displayName || actor.email});
      await logAuditEvent({
        action: 'WARD_BED_STATUS_UPDATED',
        actorName: actor.displayName || actor.email,
        actorEmail: actor.email,
        details: {wardUnit: bed.wardUnit, bedLabel: bed.bedLabel, status: bed.status},
      });
      res.json({bed});
    } catch (err) {
      res.status(500).json({error: err instanceof Error ? err.message : 'Unable to update bed status.'});
    }
  });

  router.post('/api/v1/ward-ops/patients/:mrn/transfer', withSeed, requireAuth, async (req: AuthRequest, res) => {
    const mrn = String(req.params['mrn'] || '').trim();
    const parsed = z
      .object({
        targetWardUnit: z.string().trim().min(2).max(100),
        targetBedLabel: z.string().trim().min(1).max(40),
        isolationType: z.string().max(80).optional(),
        reason: z.string().max(300).optional(),
      })
      .safeParse(req.body);
    if (!mrn || !parsed.success) {
      res.status(400).json({error: 'Target ward and bed label are required.'});
      return;
    }
    try {
      const actor = await upsertUser(req.user!.uid, req.user!.email ?? '', req.user!.name ?? undefined);
      const transfer = await transferPatientBed({
        mrn,
        ...parsed.data,
        actorName: actor.displayName || actor.email,
      });
      await logAuditEvent({
        action: 'PATIENT_WARD_TRANSFER',
        actorName: actor.displayName || actor.email,
        actorEmail: actor.email,
        details: transfer,
      });
      broadcastRealtimeAlert({
        kind: 'WARD_TRANSFER',
        title: `Bed Transfer: ${transfer.patientName}`,
        subtitle: `${transfer.fromWard || 'Intake'} ${transfer.fromBed} → ${transfer.toWard} ${transfer.toBed}`,
      });
      res.json({ok: true, transfer});
    } catch (err) {
      res.status(400).json({error: err instanceof Error ? err.message : 'Unable to transfer patient.'});
    }
  });

  router.post('/api/v1/ward-ops/patients/:mrn/discharge', withSeed, requireAuth, async (req: AuthRequest, res) => {
    const mrn = String(req.params['mrn'] || '').trim();
    const parsed = z.object({disposition: z.string().max(120).optional()}).safeParse(req.body ?? {});
    if (!mrn || !parsed.success) {
      res.status(400).json({error: 'Valid patient MRN required.'});
      return;
    }
    try {
      const actor = await upsertUser(req.user!.uid, req.user!.email ?? '', req.user!.name ?? undefined);
      const discharge = await dischargePatientFromWard({
        mrn,
        disposition: parsed.data.disposition,
        actorName: actor.displayName || actor.email,
      });
      await logAuditEvent({
        action: 'PATIENT_WARD_DISCHARGED',
        actorName: actor.displayName || actor.email,
        actorEmail: actor.email,
        details: discharge,
      });
      res.json({ok: true, discharge});
    } catch (err) {
      res.status(400).json({error: err instanceof Error ? err.message : 'Unable to discharge patient.'});
    }
  });

  // ── 2. SBAR Shift Handover Board ──────────────────────────────────────────
  router.get('/api/v1/ward-ops/sbar', withSeed, requireAuth, async (req, res) => {
    try {
      const ward = typeof req.query['ward'] === 'string' ? req.query['ward'].trim() : undefined;
      const handovers = await listSbarHandovers(ward || undefined);
      res.json({handovers});
    } catch (err) {
      res.status(500).json({error: err instanceof Error ? err.message : 'Unable to load SBAR handovers.'});
    }
  });

  router.post('/api/v1/ward-ops/sbar', withSeed, requireAuth, async (req: AuthRequest, res) => {
    const parsed = z
      .object({
        wardUnit: z.string().trim().min(2).max(100),
        bedLabel: z.string().max(40).optional(),
        patientMrn: z.string().max(64).optional(),
        patientName: z.string().trim().min(2).max(140),
        shiftLabel: z.string().max(60).optional(),
        acuity: z.enum(['STABLE', 'WATCH', 'UNSTABLE', 'CRITICAL']).default('STABLE'),
        situation: z.string().trim().min(3).max(1000),
        background: z.string().max(1000).optional(),
        assessment: z.string().max(1000).optional(),
        recommendation: z.string().max(1000).optional(),
      })
      .safeParse(req.body);
    if (!parsed.success) {
      res.status(400).json({error: 'Patient, ward, and SBAR Situation are required.', issues: parsed.error.issues});
      return;
    }
    try {
      const actor = await upsertUser(req.user!.uid, req.user!.email ?? '', req.user!.name ?? undefined);
      const handover = await createSbarHandover({
        ...parsed.data,
        outgoingClinician: actor.displayName || actor.email,
        outgoingEmail: actor.email,
      });
      if (handover.acuity === 'CRITICAL' || handover.acuity === 'UNSTABLE') {
        broadcastRealtimeAlert({
          kind: 'SBAR_ESCALATION',
          title: `${handover.acuity} SBAR Handover · ${handover.wardUnit}`,
          subtitle: `${handover.patientName} (${handover.bedLabel || 'Ward'}) — ${handover.situation.slice(0, 100)}`,
        });
      }
      res.status(201).json({handover});
    } catch (err) {
      res.status(500).json({error: err instanceof Error ? err.message : 'Unable to save SBAR handover.'});
    }
  });

  router.post('/api/v1/ward-ops/sbar/:id/acknowledge', withSeed, requireAuth, async (req: AuthRequest, res) => {
    const id = Number(req.params['id']);
    if (!Number.isInteger(id) || id <= 0) {
      res.status(400).json({error: 'Invalid SBAR ID.'});
      return;
    }
    try {
      const actor = await upsertUser(req.user!.uid, req.user!.email ?? '', req.user!.name ?? undefined);
      const handover = await acknowledgeSbarHandover(id, actor.displayName || actor.email);
      if (!handover) {
        res.status(404).json({error: 'Handover not found.'});
        return;
      }
      res.json({handover});
    } catch (err) {
      res.status(500).json({error: err instanceof Error ? err.message : 'Unable to acknowledge SBAR.'});
    }
  });

  // ── 3. eMAR & Pharmacy Dispensing Queue (with live allergy screening) ─────
  router.get('/api/v1/ward-ops/emar', withSeed, requireAuth, async (req, res) => {
    try {
      const mrn = typeof req.query['mrn'] === 'string' ? req.query['mrn'].trim() : undefined;
      const orders = await listEmarOrdersWithSafety(mrn || undefined);
      res.json({orders});
    } catch (err) {
      res.status(500).json({error: err instanceof Error ? err.message : 'Unable to load eMAR orders.'});
    }
  });

  router.post('/api/v1/ward-ops/emar', withSeed, requireAuth, async (req: AuthRequest, res) => {
    const parsed = z
      .object({
        patientMrn: z.string().trim().min(1).max(64),
        patientName: z.string().trim().min(2).max(140),
        wardUnit: z.string().trim().min(2).max(100),
        bedLabel: z.string().max(40).optional(),
        medication: z.string().trim().min(2).max(160),
        dose: z.string().max(60).optional(),
        route: z.string().max(32).optional(),
        frequency: z.string().max(60).optional(),
        scheduledTime: z.string().max(40).optional(),
      })
      .safeParse(req.body);
    if (!parsed.success) {
      res.status(400).json({error: 'Patient MRN, name, ward, and medication are required.'});
      return;
    }
    try {
      const actor = await upsertUser(req.user!.uid, req.user!.email ?? '', req.user!.name ?? undefined);
      const order = await createEmarOrder({...parsed.data, orderedBy: actor.displayName || actor.email});
      res.status(201).json({order});
    } catch (err) {
      res.status(500).json({error: err instanceof Error ? err.message : 'Unable to create medication order.'});
    }
  });

  router.post('/api/v1/ward-ops/emar/:id/administer', withSeed, requireAuth, async (req: AuthRequest, res) => {
    const id = Number(req.params['id']);
    const parsed = z
      .object({
        status: z.enum(['DUE', 'DISPENSED', 'GIVEN', 'HELD', 'REFUSED']),
        pharmacyStatus: z.enum(['PENDING', 'VERIFIED', 'DISPENSED']).optional(),
        barcodeVerified: z.boolean().optional(),
        notes: z.string().max(300).optional(),
      })
      .safeParse(req.body);
    if (!Number.isInteger(id) || id <= 0 || !parsed.success) {
      res.status(400).json({error: 'Invalid eMAR status update.'});
      return;
    }
    try {
      const actor = await upsertUser(req.user!.uid, req.user!.email ?? '', req.user!.name ?? undefined);
      const order = await recordEmarAction({
        id,
        ...parsed.data,
        actorName: actor.displayName || actor.email,
      });
      if (!order) {
        res.status(404).json({error: 'Medication order not found.'});
        return;
      }
      await logAuditEvent({
        action: 'EMAR_DOSE_RECORDED',
        actorName: actor.displayName || actor.email,
        actorEmail: actor.email,
        details: {orderId: id, medication: order.medication, status: order.status, barcodeVerified: order.barcodeVerified},
      });
      res.json({order});
    } catch (err) {
      res.status(500).json({error: err instanceof Error ? err.message : 'Unable to record eMAR action.'});
    }
  });

  // ── 4. Outpatient Scheduling & ED Triage Board ────────────────────────────
  router.get('/api/v1/ward-ops/appointments', withSeed, requireAuth, async (_req, res) => {
    try {
      const entries = await listOutpatientTriage();
      res.json({entries});
    } catch (err) {
      res.status(500).json({error: err instanceof Error ? err.message : 'Unable to load triage/appointments.'});
    }
  });

  router.post('/api/v1/ward-ops/appointments', withSeed, requireAuth, async (req: AuthRequest, res) => {
    const parsed = z
      .object({
        patientMrn: z.string().max(64).optional(),
        patientName: z.string().trim().min(2).max(140),
        departmentCode: z.string().trim().min(2).max(24).default('OPD'),
        providerName: z.string().max(120).optional(),
        appointmentTime: z.string().max(60).optional(),
        visitType: z.enum(['OUTPATIENT', 'EMERGENCY_TRIAGE', 'FOLLOW_UP', 'PROCEDURE']).default('OUTPATIENT'),
        esiLevel: z.number().int().min(1).max(5).default(3),
        chiefComplaint: z.string().max(400).optional(),
        vitalsSummary: z.string().max(240).optional(),
        status: z.enum(['SCHEDULED', 'CHECKED_IN', 'TRIAGED', 'IN_CONSULT', 'COMPLETED', 'NO_SHOW']).optional(),
        roomLabel: z.string().max(40).optional(),
      })
      .safeParse(req.body);
    if (!parsed.success) {
      res.status(400).json({error: 'Invalid appointment or triage details.'});
      return;
    }
    try {
      const actor = await upsertUser(req.user!.uid, req.user!.email ?? '', req.user!.name ?? undefined);
      const entry = await createOutpatientTriage({
        ...parsed.data,
        esiLevel: parsed.data.esiLevel as 1 | 2 | 3 | 4 | 5,
        createdBy: actor.displayName || actor.email,
      });
      if (entry.esiLevel <= 2) {
        broadcastRealtimeAlert({
          kind: 'ED_TRIAGE_CRITICAL',
          title: `ESI-${entry.esiLevel} Urgent Triage: ${entry.patientName}`,
          subtitle: entry.chiefComplaint || `${entry.departmentCode} · ${entry.vitalsSummary}`,
        });
      }
      res.status(201).json({entry});
    } catch (err) {
      res.status(500).json({error: err instanceof Error ? err.message : 'Unable to create queue entry.'});
    }
  });

  router.patch('/api/v1/ward-ops/appointments/:id', withSeed, requireAuth, async (req: AuthRequest, res) => {
    const id = Number(req.params['id']);
    const parsed = z
      .object({
        status: z.enum(['SCHEDULED', 'CHECKED_IN', 'TRIAGED', 'IN_CONSULT', 'COMPLETED', 'NO_SHOW']).optional(),
        esiLevel: z.number().int().min(1).max(5).optional(),
        roomLabel: z.string().max(40).optional(),
        vitalsSummary: z.string().max(240).optional(),
        providerName: z.string().max(120).optional(),
      })
      .safeParse(req.body);
    if (!Number.isInteger(id) || id <= 0 || !parsed.success) {
      res.status(400).json({error: 'Invalid triage update.'});
      return;
    }
    try {
      const entry = await updateOutpatientTriage(id, {
        ...parsed.data,
        esiLevel: parsed.data.esiLevel as 1 | 2 | 3 | 4 | 5 | undefined,
      });
      if (!entry) {
        res.status(404).json({error: 'Queue entry not found.'});
        return;
      }
      res.json({entry});
    } catch (err) {
      res.status(500).json({error: err instanceof Error ? err.message : 'Unable to update triage entry.'});
    }
  });

  // ── 5. CPOE Lab & Imaging Order Tracking ──────────────────────────────────
  router.get('/api/v1/ward-ops/orders', withSeed, requireAuth, async (req, res) => {
    try {
      const mrn = typeof req.query['mrn'] === 'string' ? req.query['mrn'].trim() : undefined;
      const orders = await listCpoeOrders(mrn || undefined);
      res.json({orders});
    } catch (err) {
      res.status(500).json({error: err instanceof Error ? err.message : 'Unable to load CPOE orders.'});
    }
  });

  router.post('/api/v1/ward-ops/orders', withSeed, requireAuth, async (req: AuthRequest, res) => {
    const parsed = z
      .object({
        patientMrn: z.string().trim().min(1).max(64),
        patientName: z.string().trim().min(2).max(140),
        wardUnit: z.string().trim().min(2).max(100),
        category: z.enum(['LAB', 'RADIOLOGY', 'PATHOLOGY', 'CARDIOLOGY']).default('LAB'),
        testName: z.string().trim().min(2).max(180),
        priority: z.enum(['ROUTINE', 'URGENT', 'STAT']).default('ROUTINE'),
      })
      .safeParse(req.body);
    if (!parsed.success) {
      res.status(400).json({error: 'Patient, ward, and test name are required.'});
      return;
    }
    try {
      const actor = await upsertUser(req.user!.uid, req.user!.email ?? '', req.user!.name ?? undefined);
      const order = await createCpoeOrder({...parsed.data, orderedBy: actor.displayName || actor.email});
      res.status(201).json({order});
    } catch (err) {
      res.status(500).json({error: err instanceof Error ? err.message : 'Unable to place diagnostic order.'});
    }
  });

  router.patch('/api/v1/ward-ops/orders/:id', withSeed, requireAuth, async (req: AuthRequest, res) => {
    const id = Number(req.params['id']);
    const parsed = z
      .object({
        status: z.enum(['ORDERED', 'COLLECTED', 'IN_LAB', 'RESULTED', 'CRITICAL_ACK']).optional(),
        specimenId: z.string().max(64).optional(),
        resultSummary: z.string().max(600).optional(),
        isCritical: z.boolean().optional(),
        criticalCallbackLog: z.string().max(400).optional(),
      })
      .safeParse(req.body);
    if (!Number.isInteger(id) || id <= 0 || !parsed.success) {
      res.status(400).json({error: 'Invalid CPOE order update.'});
      return;
    }
    try {
      const order = await updateCpoeOrder(id, parsed.data);
      if (!order) {
        res.status(404).json({error: 'Diagnostic order not found.'});
        return;
      }
      if (order.isCritical && order.status === 'RESULTED') {
        broadcastRealtimeAlert({
          kind: 'CPOE_CRITICAL_RESULT',
          title: `CRITICAL ${order.category}: ${order.testName}`,
          subtitle: `${order.patientName} (${order.patientMrn}) · ${order.resultSummary}`,
        });
        void notifyMobileCliniciansPush({
          title: `CRITICAL ${order.category}: ${order.testName}`,
          body: `${order.patientName} (${order.wardUnit}): ${order.resultSummary || 'Immediate review required.'}`,
          data: {patientMrn: order.patientMrn, orderNumber: order.orderNumber},
        });
      }
      res.json({order});
    } catch (err) {
      res.status(500).json({error: err instanceof Error ? err.message : 'Unable to update CPOE order.'});
    }
  });

  // ── 6. Longitudinal Patient Trends & NEWS2 Score ──────────────────────────
  router.get('/api/v1/ward-ops/patients/:mrn/trends', withSeed, requireAuth, async (req, res) => {
    const mrn = String(req.params['mrn'] || '').trim();
    if (!mrn) {
      res.status(400).json({error: 'Patient MRN required.'});
      return;
    }
    try {
      const trends = await computePatientLongitudinalTrends(mrn);
      res.json({trends});
    } catch (err) {
      res.status(500).json({error: err instanceof Error ? err.message : 'Unable to compute clinical trends.'});
    }
  });

  // ── 7. Server-Synced Notification Read State & Mobile Push Tokens ─────────
  router.post('/api/v1/notifications/read', withSeed, requireAuth, async (req: AuthRequest, res) => {
    const parsed = z.object({ids: z.array(z.string().min(1).max(160)).min(1).max(200)}).safeParse(req.body);
    if (!parsed.success) {
      res.status(400).json({error: 'Provide notification IDs to mark read.'});
      return;
    }
    try {
      const actor = await upsertUser(req.user!.uid, req.user!.email ?? '', req.user!.name ?? undefined);
      await markNotificationsRead(actor.email, parsed.data.ids);
      res.json({ok: true});
    } catch (err) {
      res.status(500).json({error: err instanceof Error ? err.message : 'Unable to sync notification read state.'});
    }
  });

  router.post('/api/v1/mobile/push-token', withSeed, requireAuth, async (req: AuthRequest, res) => {
    const parsed = z
      .object({
        expoPushToken: z.string().trim().min(10).max(200),
        platform: z.enum(['ios', 'android', 'web', 'unknown']).default('unknown'),
      })
      .safeParse(req.body);
    if (!parsed.success) {
      res.status(400).json({error: 'Valid Expo push token required.'});
      return;
    }
    try {
      const actor = await upsertUser(req.user!.uid, req.user!.email ?? '', req.user!.name ?? undefined);
      await registerMobilePushToken({
        userEmail: actor.email,
        userRole: actor.role,
        expoPushToken: parsed.data.expoPushToken,
        platform: parsed.data.platform,
      });
      res.json({ok: true});
    } catch (err) {
      res.status(500).json({error: err instanceof Error ? err.message : 'Unable to register push token.'});
    }
  });

  // ── 8. SMS & WhatsApp Gateway Diagnostics / Dispatch + Persisted Log ──────
  router.get('/api/v1/ops/messaging-status', withSeed, requireAuth, (_req, res) => {
    res.json({messaging: getMessagingProviderSummary()});
  });

  router.get('/api/v1/ops/messages', withSeed, requireAuth, async (req, res) => {
    try {
      const q = typeof req.query['q'] === 'string' ? req.query['q'] : undefined;
      const channelRaw = typeof req.query['channel'] === 'string' ? req.query['channel'].toUpperCase() : '';
      const channel = channelRaw === 'SMS' || channelRaw === 'WHATSAPP' ? channelRaw : undefined;
      const data = await listClinicalMessageLogs({q, channel});
      res.json(data);
    } catch (err) {
      res.status(500).json({error: err instanceof Error ? err.message : 'Unable to load message delivery log.'});
    }
  });

  router.post('/api/v1/ops/send-sms', withSeed, requireAuth, async (req: AuthRequest, res) => {
    const parsed = z
      .object({
        to: z.string().trim().min(7).max(24),
        body: z.string().trim().min(2).max(640),
        channel: z.enum(['SMS', 'WHATSAPP']).default('SMS'),
        patientName: z.string().max(140).optional(),
        patientMrn: z.string().max(64).optional(),
        templateKind: z.string().max(64).optional(),
      })
      .safeParse(req.body);
    if (!parsed.success) {
      res.status(400).json({error: 'Valid international phone number and message are required.'});
      return;
    }
    try {
      const actor = await upsertUser(req.user!.uid, req.user!.email ?? '', req.user!.name ?? undefined);
      const result = await sendClinicalSmsOrWhatsapp({
        to: parsed.data.to,
        body: parsed.data.body,
        channel: parsed.data.channel,
      });
      const logStatus = result.delivered
        ? 'DELIVERED'
        : result.provider === 'none'
          ? 'NOT_CONFIGURED'
          : 'FAILED';
      const logEntry = await recordClinicalMessageLog({
        recipientPhone: parsed.data.to,
        patientName: parsed.data.patientName,
        patientMrn: parsed.data.patientMrn,
        channel: parsed.data.channel,
        templateKind: parsed.data.templateKind || 'CUSTOM',
        messageBody: parsed.data.body,
        provider: result.provider,
        providerMessageId: result.messageId,
        status: logStatus,
        errorMessage: result.error,
        sentBy: actor.displayName || actor.email,
        sentByEmail: actor.email,
      });
      await logAuditEvent({
        action: 'CLINICAL_SMS_DISPATCH',
        actorName: actor.displayName || actor.email,
        actorEmail: actor.email,
        details: {
          channel: parsed.data.channel,
          provider: result.provider,
          delivered: result.delivered,
          messageLogId: logEntry.id,
        },
      });
      res.status(result.delivered ? 200 : 422).json({...result, logEntry});
    } catch (err) {
      res.status(500).json({error: err instanceof Error ? err.message : 'SMS send failed.'});
    }
  });

  // ── 8b. Pilot Hospital Readiness & Demo Data Pack ─────────────────────────
  router.get('/api/v1/ops/pilot-readiness', withSeed, requireAuth, async (_req, res) => {
    try {
      const stats = await getPilotReadinessStats();
      res.json({stats, messaging: getMessagingProviderSummary()});
    } catch (err) {
      res.status(500).json({error: err instanceof Error ? err.message : 'Unable to load pilot readiness.'});
    }
  });

  router.post('/api/v1/ops/seed-pilot-pack', withSeed, requireAuth, async (req: AuthRequest, res) => {
    try {
      const actor = await upsertUser(req.user!.uid, req.user!.email ?? '', req.user!.name ?? undefined);
      const role = String(actor.role || '').toUpperCase();
      if (role === 'REGULATORY_INSPECTOR') {
        res.status(403).json({error: 'Read-only inspectors cannot seed pilot data.'});
        return;
      }
      const seeded = await seedHospitalPilotDemoPack(actor.displayName || actor.email, actor.email);
      await logAuditEvent({
        action: 'PILOT_DEMO_PACK_SEEDED',
        actorName: actor.displayName || actor.email,
        actorEmail: actor.email,
        details: seeded,
      });
      res.status(201).json({ok: true, seeded});
    } catch (err) {
      res.status(500).json({error: err instanceof Error ? err.message : 'Unable to load pilot demo pack.'});
    }
  });

  // ── 9. Hospital Pharmacy Inventory & Dispensing Stock Control ─────────────
  router.get('/api/v1/pharmacy/inventory', withSeed, requireAuth, async (req, res) => {
    try {
      const q = typeof req.query['q'] === 'string' ? req.query['q'] : '';
      const data = await listPharmacyInventory(q);
      const nowMs = Date.now();
      let expiredCount = 0;
      const items = data.items.map((item) => {
        const exp = evaluateExpiryStatus(item.expiryDate, nowMs, 90);
        if (exp.status === 'EXPIRED') expiredCount += 1;
        return {...item, expiryStatus: exp.status, daysToExpiry: exp.daysRemaining};
      });
      res.json({
        items,
        lowStockCount: data.lowStockCount,
        expiringSoonCount: data.expiringSoonCount,
        expiredCount,
      });
    } catch (err) {
      res.status(500).json({error: err instanceof Error ? err.message : 'Unable to load pharmacy inventory.'});
    }
  });

  router.post('/api/v1/pharmacy/inventory', withSeed, requireAuth, async (req: AuthRequest, res) => {
    const parsed = z
      .object({
        sku: z.string().max(48).optional(),
        medicationName: z.string().trim().min(2).max(160),
        genericName: z.string().max(120).optional(),
        category: z.string().max(80).optional(),
        strength: z.string().max(48).optional(),
        unit: z.string().max(32).optional(),
        stockQty: z.number().int().min(0).max(1_000_000),
        reorderLevel: z.number().int().min(0).max(100_000).optional(),
        lotNumber: z.string().max(64).optional(),
        expiryDate: z.string().max(32).optional(),
        location: z.string().max(120).optional(),
      })
      .safeParse(req.body);
    if (!parsed.success) {
      res.status(400).json({error: 'Medication name and non-negative stock quantity are required.'});
      return;
    }
    try {
      const actor = await upsertUser(req.user!.uid, req.user!.email ?? '', req.user!.name ?? undefined);
      const item = await upsertPharmacyInventoryItem(parsed.data);
      await logAuditEvent({
        action: 'PHARMACY_STOCK_UPSERTED',
        actorName: actor.displayName || actor.email,
        actorEmail: actor.email,
        details: {sku: item.sku, medicationName: item.medicationName, stockQty: item.stockQty},
      });
      res.status(201).json({item});
    } catch (err) {
      res.status(500).json({error: err instanceof Error ? err.message : 'Unable to save pharmacy stock item.'});
    }
  });

  router.patch('/api/v1/pharmacy/inventory/:id/adjust', withSeed, requireAuth, async (req: AuthRequest, res) => {
    const id = Number(req.params['id']);
    const parsed = z
      .object({
        delta: z.number().int().min(-100_000).max(100_000),
        reason: z.string().max(240).optional(),
      })
      .safeParse(req.body);
    if (!Number.isInteger(id) || id <= 0 || !parsed.success) {
      res.status(400).json({error: 'Valid item ID and stock delta required.'});
      return;
    }
    try {
      const actor = await upsertUser(req.user!.uid, req.user!.email ?? '', req.user!.name ?? undefined);
      const item = await adjustPharmacyInventoryStock(id, parsed.data.delta);
      if (!item) {
        res.status(404).json({error: 'Inventory item not found.'});
        return;
      }
      await logAuditEvent({
        action: 'PHARMACY_STOCK_ADJUSTED',
        actorName: actor.displayName || actor.email,
        actorEmail: actor.email,
        details: {itemId: item.id, sku: item.sku, delta: parsed.data.delta, newQty: item.stockQty, reason: parsed.data.reason || ''},
      });
      res.json({item});
    } catch (err) {
      res.status(500).json({error: err instanceof Error ? err.message : 'Unable to adjust stock.'});
    }
  });

  return router;
}
