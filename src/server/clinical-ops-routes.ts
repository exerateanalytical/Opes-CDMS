import express from 'express';
import {z} from 'zod';
import {requireAuth, type AuthRequest} from '../middleware/auth.ts';
import {
  createPayPalOrder,
  getPlatformSettings,
  requestMtnMomoPayment,
} from './admin-platform-service.ts';
import {
  approveOnboardingRequest,
  buildSanitizedJsonBackup,
  buildSanitizedSqlBackup,
  deleteDepartmentOverride,
  deliverDocumentSummary,
  getProductionMonitoringMetrics,
  listDepartmentOverrides,
  listOnboardingRequests,
  rejectOnboardingRequest,
  runDepartmentSlaReminders,
  submitHospitalOnboarding,
  upsertDepartmentOverride,
} from './clinical-ops-service.ts';
import {canAccessSensitiveDept} from '../shared/permissions.ts';
import {checkResourceAclAccess} from './enterprise-dms-repository.ts';
import {logOutboundMessage} from './enterprise-suite-automation.ts';
import {getOpsSettings} from './ops-repository.ts';
import {getDocumentById, upsertUser} from './repository.ts';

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
        selectedDepartments: z.array(z.string().max(16)).max(40).optional().default(['ER', 'IM', 'OBGYN', 'LAB', 'PHARM']),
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
      const [actor, doc, settings] = await Promise.all([
        upsertUser(req.user!.uid, req.user!.email ?? '', req.user!.name ?? undefined),
        getDocumentById(docId),
        getOpsSettings(),
      ]);
      if (!doc) {
        res.status(404).json({error: 'Clinical document not found.'});
        return;
      }
      const isAuthor = Boolean(doc.authorEmail && doc.authorEmail.toLowerCase() === actor.email.toLowerCase());
      if (
        settings.restrictHrFinance &&
        !canAccessSensitiveDept(actor.role, doc.departmentCode, isAuthor)
      ) {
        res.status(403).json({error: 'Restricted HR/Finance record.'});
        return;
      }
      const acl = await checkResourceAclAccess({
        resourceType: 'DOCUMENT',
        resourceId: doc.id,
        viewer: {email: actor.email, role: actor.role},
        requiredPermission: 'VIEW',
      });
      if (!acl.allowed) {
        res.status(403).json({error: acl.reason || 'Access denied by document ACL policy.'});
        return;
      }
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

  // ── 4. Admin-Only Onboarding Queue, Dept Branding/SLA, Monitoring & Backups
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
      console.error('Admin onboarding requests error:', err);
      res.status(500).json({error: 'Unable to load onboarding requests'});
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
      console.error('Department overrides load error:', err);
      res.status(500).json({error: 'Unable to load department branding'});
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
      console.error('SLA reminders error:', err);
      res.status(500).json({error: 'Unable to run SLA reminders'});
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
      console.error('Monitoring metrics error:', err);
      res.status(500).json({error: 'Unable to read monitoring metrics'});
    }
  });

  router.post('/api/v1/admin/monitoring/alert-test', withSeed, requireAuth, async (req: AuthRequest, res) => {
    const bodyParsed = z
      .object({
        to: z.string().trim().email().max(180).optional().or(z.literal('')),
      })
      .safeParse(req.body ?? {});
    if (!bodyParsed.success) {
      res.status(400).json({error: 'Provide a valid recipient email address.'});
      return;
    }
    try {
      const actor = await upsertUser(req.user!.uid, req.user!.email ?? '', req.user!.name ?? undefined);
      if (!isAdminRole(actor.role)) {
        res.status(403).json({error: 'Administrator privileges required.'});
        return;
      }
      const settings = await getPlatformSettings();
      const targetEmail =
        bodyParsed.data.to?.trim() || settings.alertRecipientEmail || actor.email;
      const metrics = await getProductionMonitoringMetrics();
      const msg = await logOutboundMessage({
        channel: 'EMAIL',
        recipient: targetEmail,
        subject: `[OPES CDMS Health Alert] Status: ${metrics.readiness.status.toUpperCase()} (${metrics.database.sizePretty})`,
        bodyPreview: `PostgreSQL size: ${metrics.database.sizePretty} · Tables: ${metrics.readiness.tablesPresent} · Templates: ${metrics.readiness.templatesSeeded} · Memory RSS: ${metrics.runtime.rssMb} MB · Uptime: ${metrics.runtime.uptimeSeconds}s.`,
      });
      res.json({sentTo: targetEmail, status: msg.status, provider: msg.provider});
    } catch (err) {
      console.error('Health alert dispatch error:', err);
      res.status(500).json({error: 'Health alert dispatch failed'});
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
      console.error('JSON backup error:', err);
      res.status(500).json({error: 'Unable to generate JSON backup'});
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
