import express from 'express';
import {z} from 'zod';
import {requireAuth, type AuthRequest} from '../middleware/auth.ts';
import {
  createPayPalOrder,
  getPlatformSettings,
  requestMtnMomoPayment,
} from './admin-platform-service.ts';
import {
  acknowledgeShiftHandoff,
  approveOnboardingRequest,
  buildSanitizedJsonBackup,
  buildSanitizedSqlBackup,
  createClinicalOrder,
  createShiftHandoff,
  createWardBed,
  deleteDepartmentOverride,
  deliverDocumentSummary,
  getProductionMonitoringMetrics,
  listClinicalOrders,
  listDepartmentOverrides,
  listOnboardingRequests,
  listShiftHandoffs,
  listWardBeds,
  rejectOnboardingRequest,
  resolveCampusFilter,
  runDepartmentSlaReminders,
  submitHospitalOnboarding,
  updateClinicalOrderStatus,
  updateWardBed,
  upsertDepartmentOverride,
} from './clinical-ops-service.ts';
import {logOutboundMessage} from './enterprise-suite-automation.ts';
import {upsertUser} from './repository.ts';

function isAdminRole(role: string | undefined): boolean {
  return String(role || '').toUpperCase() === 'ADMIN';
}

export function extractRequestedTenantId(req: express.Request): number | null {
  const fromQuery = typeof req.query['tenantId'] === 'string' ? Number(req.query['tenantId']) : NaN;
  if (Number.isInteger(fromQuery) && fromQuery > 0) return fromQuery;
  const fromHeader = Number(req.headers['x-opes-tenant-id']);
  if (Number.isInteger(fromHeader) && fromHeader > 0) return fromHeader;
  return null;
}

function getRequestOrigin(req: express.Request): string {
  const configured = (process.env['APP_URL'] || '').trim().replace(/\/+$/, '');
  if (configured && /^https?:\/\//i.test(configured)) return configured;
  const proto = String(req.headers['x-forwarded-proto'] || req.protocol || 'https').split(',')[0]?.trim() || 'https';
  const host =
    String(req.headers['x-forwarded-host'] || req.headers.host || 'localhost:3000').split(',')[0]?.trim() ||
    'localhost:3000';
  return `${proto}://${host}`;
}

export function createClinicalOpsRouter(
  withSeed: express.RequestHandler,
  publicLimiter: express.RequestHandler,
): express.Router {
  const router = express.Router();

  // ── 1. Public Hospital Self-Onboarding (Instant 60s OR Approval Queue) ────
  router.get('/api/v1/public/onboarding/config', withSeed, async (_req, res) => {
    try {
      const settings = await getPlatformSettings();
      res.json({
        onboardingMode: settings.onboardingMode,
        billingEnabled: settings.billingEnabled,
        freeTierNotice: settings.freeTierNotice,
      });
    } catch (err) {
      res.status(500).json({error: err instanceof Error ? err.message : 'Unable to load onboarding configuration'});
    }
  });

  router.post('/api/v1/public/onboarding', publicLimiter, withSeed, async (req, res) => {
    const parsed = z
      .object({
        hospitalName: z.string().trim().min(2).max(160),
        hospitalCode: z.string().trim().max(48).optional().default(''),
        city: z.string().trim().min(2).max(100),
        country: z.string().trim().min(2).max(100),
        facilityType: z.string().trim().max(80).optional().default('General Hospital'),
        adminName: z.string().trim().min(2).max(120),
        adminEmail: z.string().trim().email().max(180),
        adminPhone: z.string().trim().max(40).optional().default(''),
        password: z.string().min(8).max(128),
        selectedDepartments: z.array(z.string().max(16)).max(40).optional().default(['ER', 'IM', 'OB', 'LAB', 'PHARM']),
        requestedMode: z.enum(['INSTANT', 'APPROVAL_REQUIRED']).optional(),
      })
      .safeParse(req.body);
    if (!parsed.success) {
      res.status(400).json({error: 'Please complete all required hospital and administrator fields (password ≥ 8 chars).'});
      return;
    }
    try {
      const result = await submitHospitalOnboarding(parsed.data);
      res.status(201).json(result);
    } catch (err) {
      res.status(400).json({error: err instanceof Error ? err.message : 'Hospital onboarding failed'});
    }
  });

  // ── 2. Public Pricing & Future Checkout (PayPal + MTN MoMo) ───────────────
  router.get('/api/v1/public/pricing', withSeed, async (_req, res) => {
    try {
      const settings = await getPlatformSettings();
      res.json({
        billingEnabled: settings.billingEnabled,
        freeTierNotice: settings.freeTierNotice,
        plans: settings.billingPlans,
        paypalMode: settings.paypalMode,
        mtnMomoEnvironment: settings.mtnMomoEnvironment,
      });
    } catch (err) {
      res.status(500).json({error: err instanceof Error ? err.message : 'Unable to load pricing'});
    }
  });

  router.post('/api/v1/public/checkout/paypal', publicLimiter, withSeed, async (req, res) => {
    const parsed = z
      .object({
        planCode: z.string().min(2).max(64),
        currency: z.enum(['USD', 'EUR']).optional(),
        payerEmail: z.string().trim().email().max(180),
        hospitalName: z.string().trim().min(2).max(160),
      })
      .safeParse(req.body);
    if (!parsed.success) {
      res.status(400).json({error: 'Enter valid hospital name and billing email.'});
      return;
    }
    try {
      const settings = await getPlatformSettings();
      if (!settings.billingEnabled) {
        res.status(400).json({error: 'OPES CDMS is currently in 100% Free Mode—no payment is needed.'});
        return;
      }
      const origin = getRequestOrigin(req);
      const order = await createPayPalOrder({
        planCode: parsed.data.planCode,
        currency: parsed.data.currency,
        returnUrl: `${origin}/pricing?paypal=success`,
        cancelUrl: `${origin}/pricing?paypal=cancelled`,
        actor: {name: parsed.data.hospitalName, email: parsed.data.payerEmail},
      });
      res.status(201).json(order);
    } catch (err) {
      res.status(400).json({error: err instanceof Error ? err.message : 'Unable to create PayPal checkout'});
    }
  });

  router.post('/api/v1/public/checkout/mtn-momo', publicLimiter, withSeed, async (req, res) => {
    const parsed = z
      .object({
        planCode: z.string().min(2).max(64),
        payerMsisdn: z.string().trim().min(8).max(24),
        currency: z.enum(['EUR', 'XAF', 'XOF', 'UGX', 'GHS', 'RWF', 'ZMW']).optional(),
        payerEmail: z.string().trim().email().max(180),
        hospitalName: z.string().trim().min(2).max(160),
      })
      .safeParse(req.body);
    if (!parsed.success) {
      res.status(400).json({error: 'Enter valid hospital name, email, and MTN MoMo phone number.'});
      return;
    }
    try {
      const settings = await getPlatformSettings();
      if (!settings.billingEnabled) {
        res.status(400).json({error: 'OPES CDMS is currently in 100% Free Mode—no payment is needed.'});
        return;
      }
      const result = await requestMtnMomoPayment({
        planCode: parsed.data.planCode,
        msisdn: parsed.data.payerMsisdn,
        currency: parsed.data.currency,
        actor: {name: parsed.data.hospitalName, email: parsed.data.payerEmail},
      });
      res.status(201).json(result);
    } catch (err) {
      res.status(400).json({error: err instanceof Error ? err.message : 'Unable to initiate MTN MoMo request'});
    }
  });

  // ── 3. 1-Click Signed Document Delivery (SMTP Email + WhatsApp Link) ──────
  router.post('/api/v1/documents/:id/deliver', withSeed, requireAuth, async (req: AuthRequest, res) => {
    const docId = Number(req.params['id']);
    if (!Number.isInteger(docId) || docId <= 0) {
      res.status(400).json({error: 'Invalid document ID.'});
      return;
    }
    const parsed = z
      .object({
        channel: z.enum(['EMAIL', 'WHATSAPP', 'BOTH']),
        recipientEmail: z.string().trim().email().max(180).optional().or(z.literal('')),
        recipientPhone: z.string().trim().max(32).optional().default(''),
        customMessage: z.string().max(600).optional().default(''),
      })
      .safeParse(req.body);
    if (!parsed.success) {
      res.status(400).json({error: 'Please enter a valid recipient email or phone number.'});
      return;
    }
    try {
      const actor = await upsertUser(req.user!.uid, req.user!.email ?? '', req.user!.name ?? undefined);
      const result = await deliverDocumentSummary({
        documentId: docId,
        channel: parsed.data.channel,
        recipientEmail: parsed.data.recipientEmail || undefined,
        recipientPhone: parsed.data.recipientPhone || undefined,
        customMessage: parsed.data.customMessage,
        origin: getRequestOrigin(req),
        actor: {name: actor.displayName || actor.email, email: actor.email},
      });
      res.json(result);
    } catch (err) {
      res.status(400).json({error: err instanceof Error ? err.message : 'Unable to deliver document summary'});
    }
  });

  // ── 4. Ward Bed Census & SBAR Shift Handoff Board ─────────────────────────
  router.get('/api/v1/ward/beds', withSeed, requireAuth, async (req: AuthRequest, res) => {
    try {
      const campus = await resolveCampusFilter(extractRequestedTenantId(req), 'ward');
      const ward = typeof req.query['ward'] === 'string' ? req.query['ward'] : undefined;
      const beds = await listWardBeds({
        tenantId: campus.tenantId,
        includeNullTenant: campus.includeNullTenant,
        ward,
      });
      res.json({beds, campusMode: campus.mode});
    } catch (err) {
      res.status(500).json({error: err instanceof Error ? err.message : 'Unable to load ward beds'});
    }
  });

  router.post('/api/v1/ward/beds', withSeed, requireAuth, async (req: AuthRequest, res) => {
    const parsed = z
      .object({
        bedCode: z.string().trim().min(2).max(32),
        wardName: z.string().trim().min(2).max(80),
        departmentCode: z.string().trim().min(2).max(16).optional().default('ER'),
      })
      .safeParse(req.body);
    if (!parsed.success) {
      res.status(400).json({error: 'Bed code and ward name are required.'});
      return;
    }
    try {
      const actor = await upsertUser(req.user!.uid, req.user!.email ?? '', req.user!.name ?? undefined);
      const bed = await createWardBed({
        ...parsed.data,
        tenantId: extractRequestedTenantId(req),
        actorEmail: actor.email,
      });
      res.status(201).json({bed});
    } catch (err) {
      res.status(400).json({error: err instanceof Error ? err.message : 'Unable to create ward bed'});
    }
  });

  router.patch('/api/v1/ward/beds/:id', withSeed, requireAuth, async (req: AuthRequest, res) => {
    const id = Number(req.params['id']);
    if (!Number.isInteger(id) || id <= 0) {
      res.status(400).json({error: 'Invalid bed ID.'});
      return;
    }
    const parsed = z
      .object({
        status: z.enum(['AVAILABLE', 'OCCUPIED', 'CLEANING', 'ISOLATION', 'MAINTENANCE']).optional(),
        patientMrn: z.string().max(64).optional(),
        patientName: z.string().max(120).optional(),
        attendingName: z.string().max(120).optional(),
        acuity: z.enum(['ROUTINE', 'WATCH', 'URGENT', 'CRITICAL']).optional(),
        admissionNotes: z.string().max(500).optional(),
      })
      .safeParse(req.body);
    if (!parsed.success) {
      res.status(400).json({error: 'Invalid bed update payload.'});
      return;
    }
    try {
      const actor = await upsertUser(req.user!.uid, req.user!.email ?? '', req.user!.name ?? undefined);
      const bed = await updateWardBed(id, {...parsed.data, actorEmail: actor.email});
      res.json({bed});
    } catch (err) {
      res.status(400).json({error: err instanceof Error ? err.message : 'Unable to update bed'});
    }
  });

  router.get('/api/v1/ward/handoffs', withSeed, requireAuth, async (req: AuthRequest, res) => {
    try {
      const campus = await resolveCampusFilter(extractRequestedTenantId(req), 'ward');
      const shiftType = typeof req.query['shiftType'] === 'string' ? req.query['shiftType'] : undefined;
      const status = typeof req.query['status'] === 'string' ? req.query['status'] : undefined;
      const handoffs = await listShiftHandoffs({
        tenantId: campus.tenantId,
        includeNullTenant: campus.includeNullTenant,
        shiftType,
        status,
      });
      res.json({handoffs});
    } catch (err) {
      res.status(500).json({error: err instanceof Error ? err.message : 'Unable to load SBAR handoffs'});
    }
  });

  router.post('/api/v1/ward/handoffs', withSeed, requireAuth, async (req: AuthRequest, res) => {
    const parsed = z
      .object({
        wardName: z.string().trim().min(2).max(80),
        shiftType: z.enum(['DAY', 'EVENING', 'NIGHT']),
        bedCode: z.string().max(32).optional().default(''),
        patientMrn: z.string().max(64).optional().default(''),
        patientName: z.string().trim().min(2).max(120),
        acuity: z.enum(['ROUTINE', 'WATCH', 'URGENT', 'CRITICAL']).optional().default('ROUTINE'),
        situation: z.string().trim().min(2).max(800),
        background: z.string().max(800).optional().default(''),
        assessment: z.string().max(800).optional().default(''),
        recommendation: z.string().trim().min(2).max(800),
      })
      .safeParse(req.body);
    if (!parsed.success) {
      res.status(400).json({error: 'Ward, patient name, situation, and recommendation are required for SBAR handoff.'});
      return;
    }
    try {
      const actor = await upsertUser(req.user!.uid, req.user!.email ?? '', req.user!.name ?? undefined);
      const handoff = await createShiftHandoff({
        ...parsed.data,
        tenantId: extractRequestedTenantId(req),
        actor: {name: actor.displayName || actor.email, email: actor.email},
      });
      res.status(201).json({handoff});
    } catch (err) {
      res.status(400).json({error: err instanceof Error ? err.message : 'Unable to save SBAR handoff'});
    }
  });

  router.post('/api/v1/ward/handoffs/:id/acknowledge', withSeed, requireAuth, async (req: AuthRequest, res) => {
    const id = Number(req.params['id']);
    if (!Number.isInteger(id) || id <= 0) {
      res.status(400).json({error: 'Invalid handoff ID.'});
      return;
    }
    try {
      const actor = await upsertUser(req.user!.uid, req.user!.email ?? '', req.user!.name ?? undefined);
      const handoff = await acknowledgeShiftHandoff(id, {
        name: actor.displayName || actor.email,
        email: actor.email,
      });
      res.json({handoff});
    } catch (err) {
      res.status(400).json({error: err instanceof Error ? err.message : 'Unable to acknowledge handoff'});
    }
  });

  // ── 5. Lab, Pharmacy & Imaging Order-to-Result Tracker ────────────────────
  router.get('/api/v1/orders', withSeed, requireAuth, async (req: AuthRequest, res) => {
    try {
      const campus = await resolveCampusFilter(extractRequestedTenantId(req), 'orders');
      const orders = await listClinicalOrders({
        tenantId: campus.tenantId,
        includeNullTenant: campus.includeNullTenant,
        orderType: typeof req.query['orderType'] === 'string' ? req.query['orderType'] : undefined,
        status: typeof req.query['status'] === 'string' ? req.query['status'] : undefined,
        patientMrn: typeof req.query['patientMrn'] === 'string' ? req.query['patientMrn'] : undefined,
      });
      res.json({orders});
    } catch (err) {
      res.status(500).json({error: err instanceof Error ? err.message : 'Unable to load clinical orders'});
    }
  });

  router.post('/api/v1/orders', withSeed, requireAuth, async (req: AuthRequest, res) => {
    const parsed = z
      .object({
        orderType: z.enum(['LAB', 'PHARMACY', 'IMAGING']),
        patientMrn: z.string().max(64).optional().default(''),
        patientName: z.string().trim().min(2).max(120),
        documentId: z.number().int().positive().nullable().optional(),
        itemName: z.string().trim().min(2).max(200),
        dosageOrSpecimen: z.string().max(240).optional().default(''),
        clinicalIndication: z.string().max(400).optional().default(''),
        priority: z.enum(['ROUTINE', 'URGENT', 'STAT']).optional().default('ROUTINE'),
      })
      .safeParse(req.body);
    if (!parsed.success) {
      res.status(400).json({error: 'Order type, patient name, and medication/test name are required.'});
      return;
    }
    try {
      const actor = await upsertUser(req.user!.uid, req.user!.email ?? '', req.user!.name ?? undefined);
      const order = await createClinicalOrder({
        ...parsed.data,
        tenantId: extractRequestedTenantId(req),
        actor: {name: actor.displayName || actor.email, email: actor.email},
      });
      res.status(201).json({order});
    } catch (err) {
      res.status(400).json({error: err instanceof Error ? err.message : 'Unable to place clinical order'});
    }
  });

  router.patch('/api/v1/orders/:id', withSeed, requireAuth, async (req: AuthRequest, res) => {
    const id = Number(req.params['id']);
    if (!Number.isInteger(id) || id <= 0) {
      res.status(400).json({error: 'Invalid order ID.'});
      return;
    }
    const parsed = z
      .object({
        status: z.enum(['ORDERED', 'IN_PROGRESS', 'DISPENSED', 'RESULTED', 'CANCELLED']),
        resultSummary: z.string().max(1500).optional(),
      })
      .safeParse(req.body);
    if (!parsed.success) {
      res.status(400).json({error: 'Invalid order status update.'});
      return;
    }
    try {
      const actor = await upsertUser(req.user!.uid, req.user!.email ?? '', req.user!.name ?? undefined);
      const order = await updateClinicalOrderStatus(id, {
        ...parsed.data,
        actor: {name: actor.displayName || actor.email, email: actor.email},
      });
      res.json({order});
    } catch (err) {
      res.status(400).json({error: err instanceof Error ? err.message : 'Unable to update clinical order'});
    }
  });

  // ── 6. Admin-Only Onboarding Queue, Dept Branding/SLA, Monitoring & Backups
  router.get('/api/v1/admin/onboarding-requests', withSeed, requireAuth, async (req: AuthRequest, res) => {
    try {
      const actor = await upsertUser(req.user!.uid, req.user!.email ?? '', req.user!.name ?? undefined);
      if (!isAdminRole(actor.role)) {
        res.status(403).json({error: 'Administrator privileges required.'});
        return;
      }
      const requests = await listOnboardingRequests();
      res.json({requests});
    } catch (err) {
      res.status(500).json({error: err instanceof Error ? err.message : 'Unable to load onboarding requests'});
    }
  });

  router.post('/api/v1/admin/onboarding-requests/:id/approve', withSeed, requireAuth, async (req: AuthRequest, res) => {
    const id = Number(req.params['id']);
    if (!Number.isInteger(id) || id <= 0) {
      res.status(400).json({error: 'Invalid request ID.'});
      return;
    }
    try {
      const actor = await upsertUser(req.user!.uid, req.user!.email ?? '', req.user!.name ?? undefined);
      if (!isAdminRole(actor.role)) {
        res.status(403).json({error: 'Administrator privileges required.'});
        return;
      }
      const notes = typeof req.body?.notes === 'string' ? req.body.notes : '';
      const result = await approveOnboardingRequest(
        id,
        {name: actor.displayName || actor.email, email: actor.email},
        notes,
      );
      res.json(result);
    } catch (err) {
      res.status(400).json({error: err instanceof Error ? err.message : 'Unable to approve request'});
    }
  });

  router.post('/api/v1/admin/onboarding-requests/:id/reject', withSeed, requireAuth, async (req: AuthRequest, res) => {
    const id = Number(req.params['id']);
    if (!Number.isInteger(id) || id <= 0) {
      res.status(400).json({error: 'Invalid request ID.'});
      return;
    }
    try {
      const actor = await upsertUser(req.user!.uid, req.user!.email ?? '', req.user!.name ?? undefined);
      if (!isAdminRole(actor.role)) {
        res.status(403).json({error: 'Administrator privileges required.'});
        return;
      }
      const notes = typeof req.body?.notes === 'string' ? req.body.notes : '';
      const request = await rejectOnboardingRequest(
        id,
        {name: actor.displayName || actor.email, email: actor.email},
        notes,
      );
      res.json({request});
    } catch (err) {
      res.status(400).json({error: err instanceof Error ? err.message : 'Unable to reject request'});
    }
  });

  router.get('/api/v1/department-overrides', withSeed, requireAuth, async (_req, res) => {
    try {
      const overrides = await listDepartmentOverrides();
      res.json({overrides});
    } catch (err) {
      res.status(500).json({error: err instanceof Error ? err.message : 'Unable to load department branding'});
    }
  });

  router.post('/api/v1/admin/department-overrides', withSeed, requireAuth, async (req: AuthRequest, res) => {
    const parsed = z
      .object({
        departmentCode: z.string().trim().min(2).max(16),
        customHeaderTitle: z.string().trim().min(2).max(140),
        customSubtitle: z.string().max(200).optional().default(''),
        accentHex: z.string().max(16).optional().default('#0F2942'),
        slaHours: z.number().int().min(1).max(720).optional().default(24),
        escalationEmail: z.string().trim().email().max(180).optional().or(z.literal('')),
      })
      .safeParse(req.body);
    if (!parsed.success) {
      res.status(400).json({error: 'Department code and header title are required.'});
      return;
    }
    try {
      const actor = await upsertUser(req.user!.uid, req.user!.email ?? '', req.user!.name ?? undefined);
      if (!isAdminRole(actor.role)) {
        res.status(403).json({error: 'Administrator privileges required.'});
        return;
      }
      const override = await upsertDepartmentOverride({
        ...parsed.data,
        escalationEmail: parsed.data.escalationEmail || '',
        tenantId: extractRequestedTenantId(req),
        actor: {name: actor.displayName || actor.email, email: actor.email},
      });
      res.json({override});
    } catch (err) {
      res.status(400).json({error: err instanceof Error ? err.message : 'Unable to save department override'});
    }
  });

  router.delete('/api/v1/admin/department-overrides/:code', withSeed, requireAuth, async (req: AuthRequest, res) => {
    try {
      const actor = await upsertUser(req.user!.uid, req.user!.email ?? '', req.user!.name ?? undefined);
      if (!isAdminRole(actor.role)) {
        res.status(403).json({error: 'Administrator privileges required.'});
        return;
      }
      const deleted = await deleteDepartmentOverride(String(req.params['code'] || ''));
      res.json({deleted: Boolean(deleted)});
    } catch (err) {
      res.status(400).json({error: err instanceof Error ? err.message : 'Unable to delete department override'});
    }
  });

  router.post('/api/v1/admin/sla/send-reminders', withSeed, requireAuth, async (req: AuthRequest, res) => {
    try {
      const actor = await upsertUser(req.user!.uid, req.user!.email ?? '', req.user!.name ?? undefined);
      if (!isAdminRole(actor.role)) {
        res.status(403).json({error: 'Administrator privileges required.'});
        return;
      }
      const result = await runDepartmentSlaReminders({
        name: actor.displayName || actor.email,
        email: actor.email,
      });
      res.json(result);
    } catch (err) {
      res.status(500).json({error: err instanceof Error ? err.message : 'Unable to run SLA reminders'});
    }
  });

  router.get('/api/v1/admin/monitoring', withSeed, requireAuth, async (req: AuthRequest, res) => {
    try {
      const actor = await upsertUser(req.user!.uid, req.user!.email ?? '', req.user!.name ?? undefined);
      if (!isAdminRole(actor.role)) {
        res.status(403).json({error: 'Administrator privileges required.'});
        return;
      }
      const metrics = await getProductionMonitoringMetrics();
      res.json(metrics);
    } catch (err) {
      res.status(500).json({error: err instanceof Error ? err.message : 'Unable to read monitoring metrics'});
    }
  });

  router.post('/api/v1/admin/monitoring/alert-test', withSeed, requireAuth, async (req: AuthRequest, res) => {
    try {
      const actor = await upsertUser(req.user!.uid, req.user!.email ?? '', req.user!.name ?? undefined);
      if (!isAdminRole(actor.role)) {
        res.status(403).json({error: 'Administrator privileges required.'});
        return;
      }
      const settings = await getPlatformSettings();
      const targetEmail =
        (typeof req.body?.to === 'string' && req.body.to.trim()) || settings.alertRecipientEmail || actor.email;
      const metrics = await getProductionMonitoringMetrics();
      const msg = await logOutboundMessage({
        channel: 'EMAIL',
        recipient: targetEmail,
        subject: `[OPES CDMS Health Alert] Status: ${metrics.readiness.status.toUpperCase()} (${metrics.database.sizePretty})`,
        bodyPreview: `PostgreSQL size: ${metrics.database.sizePretty} · Tables: ${metrics.readiness.tablesPresent} · Templates: ${metrics.readiness.templatesSeeded} · Memory RSS: ${metrics.runtime.rssMb} MB · Uptime: ${metrics.runtime.uptimeSeconds}s.`,
      });
      res.json({sentTo: targetEmail, status: msg.status, provider: msg.provider});
    } catch (err) {
      res.status(500).json({error: err instanceof Error ? err.message : 'Health alert dispatch failed'});
    }
  });

  router.get('/api/v1/admin/backup/json', withSeed, requireAuth, async (req: AuthRequest, res) => {
    try {
      const actor = await upsertUser(req.user!.uid, req.user!.email ?? '', req.user!.name ?? undefined);
      if (!isAdminRole(actor.role)) {
        res.status(403).json({error: 'Administrator privileges required.'});
        return;
      }
      const backup = await buildSanitizedJsonBackup({
        name: actor.displayName || actor.email,
        email: actor.email,
      });
      const stamp = new Date().toISOString().slice(0, 10);
      res.setHeader('Content-Type', 'application/json; charset=utf-8');
      res.setHeader('Content-Disposition', `attachment; filename="opes-cdms-backup-${stamp}.json"`);
      res.send(JSON.stringify(backup, null, 2));
    } catch (err) {
      res.status(500).json({error: err instanceof Error ? err.message : 'Unable to generate JSON backup'});
    }
  });

  router.get('/api/v1/admin/backup/sql', withSeed, requireAuth, async (req: AuthRequest, res) => {
    try {
      const actor = await upsertUser(req.user!.uid, req.user!.email ?? '', req.user!.name ?? undefined);
      if (!isAdminRole(actor.role)) {
        res.status(403).json({error: 'Administrator privileges required.'});
        return;
      }
      const sqlText = await buildSanitizedSqlBackup({
        name: actor.displayName || actor.email,
        email: actor.email,
      });
      const stamp = new Date().toISOString().slice(0, 10);
      res.setHeader('Content-Type', 'application/sql; charset=utf-8');
      res.setHeader('Content-Disposition', `attachment; filename="opes-cdms-backup-${stamp}.sql"`);
      res.send(sqlText);
    } catch (err) {
      res.status(500).json({error: err instanceof Error ? err.message : 'Unable to generate SQL backup'});
    }
  });

  return router;
}
