import crypto from 'node:crypto';
import express from 'express';
import {z} from 'zod';
import {optionalAuth, requireAuth, type AuthRequest} from '../middleware/auth.ts';
import {ROLE_OPTIONS} from '../shared/permissions.ts';
import {
  addPublicBlogComment,
  adminDeleteUser,
  adminResetUserMfa,
  adminUpdateUser,
  archiveIntakeSubmission,
  bulkSetAdminFormStatus,
  capturePayPalOrder,
  checkMtnMomoPaymentStatus,
  cloneAdminForm,
  convertIntakeSubmissionToRecord,
  createAdminDepartment,
  createBlogPost,
  createInstitution,
  createIntakeSession,
  createPayPalOrder,
  deleteAdminDepartment,
  deleteAdminForm,
  deleteAdminMessage,
  deleteBlogComment,
  deleteBlogPost,
  deleteDemoAccountByRole,
  deleteInstitution,
  exportAdminFormsCsv,
  exportAdminUsersCsv,
  getAdminInboxAndQueueCounts,
  getAdminPaymentsSummary,
  getDeepReadinessStatus,
  getPlatformSettings,
  getPublicAuthConfig,
  getPublicBillingStatus,
  getPublicBlogPostBySlug,
  getPublicIntakeSession,
  handleMtnMomoCallback,
  handlePayPalWebhook,
  importSanitizedJsonBackup,
  listAdminBlogPosts,
  listAdminDepartments,
  listAdminForms,
  listAdminMessages,
  listAdminUsersWithMfa,
  listAllAdminBlogComments,
  listBlogPostRevisions,
  listInstitutions,
  listIntakeSessions,
  listIntakeSubmissions,
  listPublicBlogPosts,
  moderateBlogComment,
  ratePublicBlogPost,
  requestMtnMomoPayment,
  restoreBlogPostRevision,
  restoreDemoAccountByRole,
  setAdminFormStatus,
  submitPublicIntake,
  toggleIntakeSession,
  updateAdminDepartment,
  updateAdminMessageStatus,
  updateBlogPost,
  updateInstitution,
  updatePaymentTransactionStatus,
  updatePlatformSettings,
} from './admin-platform-service.ts';
import {getSmtpConfigSummary, sendTestSmtpEmail} from './enterprise-suite-automation.ts';
import {runLivePlatformAudit} from './platform-audit-engine.ts';
import {logAuditEvent, upsertUser} from './repository.ts';
import {completeStaffMfaLogin, provisionStaffCredential} from './staff-repository.ts';

function isAdminRole(role: string | undefined): boolean {
  return String(role || '').toUpperCase() === 'ADMIN';
}

export function createAdminPlatformRouter(
  withSeed: express.RequestHandler,
  publicLimiter: express.RequestHandler,
  authLimiter: express.RequestHandler,
): express.Router {
  const router = express.Router();

  // ── Deep Readiness Probe (/readyz) ────────────────────────────────────────
  router.get('/readyz', withSeed, async (_req, res) => {
    try {
      const readiness = await getDeepReadinessStatus();
      res.status(readiness.status === 'ready' ? 200 : 503).json(readiness);
    } catch (err) {
      res.status(503).json({
        status: 'degraded',
        error: err instanceof Error ? err.message : 'Readiness check failed',
      });
    }
  });

  // ── Public Auth Config (reflects Admin demo-role toggles & deletes live) ──
  router.get('/api/v1/auth/config', withSeed, async (_req, res) => {
    try {
      const config = await getPublicAuthConfig();
      res.setHeader('Cache-Control', 'no-store');
      res.json(config);
    } catch (err) {
      res.status(500).json({error: err instanceof Error ? err.message : 'Failed to load auth config'});
    }
  });

  // ── Live TOTP / Recovery Code MFA Verification Step ───────────────────────
  router.post('/api/v1/auth/staff-mfa-verify', authLimiter, withSeed, async (req, res) => {
    const parsed = z
      .object({
        challengeToken: z.string().min(10).max(512),
        code: z.string().trim().min(6).max(32),
      })
      .safeParse(req.body);
    if (!parsed.success) {
      res.status(400).json({error: 'Enter your 6-digit authenticator code or recovery code.'});
      return;
    }
    try {
      const result = await completeStaffMfaLogin(parsed.data);
      if (!result) {
        res.status(401).json({error: 'Invalid or expired authenticator code. Please try again.'});
        return;
      }
      res.json(result);
    } catch (err) {
      res.status(500).json({error: err instanceof Error ? err.message : 'MFA verification failed'});
    }
  });

  // ── Public Blog Directory, Reader, Ratings & Comments ─────────────────────
  const blogCommentRateBucket = new Map<string, number[]>();
  const checkBlogCommentThrottle = (ip: string): boolean => {
    const now = Date.now();
    const windowMs = 15 * 60 * 1000;
    const recent = (blogCommentRateBucket.get(ip) ?? []).filter((ts) => now - ts < windowMs);
    if (recent.length >= 10) return false;
    recent.push(now);
    blogCommentRateBucket.set(ip, recent);
    return true;
  };

  const deriveVoterKey = (req: AuthRequest): string => {
    if (req.user?.email) {
      return `user:${req.user.email.toLowerCase()}`;
    }
    const rawIp = String(req.ip || req.socket.remoteAddress || 'unknown');
    const ua = String(req.headers['user-agent'] || '').slice(0, 120);
    return `anon:${crypto.createHash('sha256').update(`${rawIp}|${ua}`).digest('hex').slice(0, 24)}`;
  };

  router.get('/api/v1/public/blog', withSeed, async (req, res) => {
    try {
      const category = typeof req.query['category'] === 'string' ? req.query['category'] : undefined;
      const q = typeof req.query['q'] === 'string' ? req.query['q'] : undefined;
      const page = typeof req.query['page'] === 'string' ? Number(req.query['page']) || 1 : 1;
      const limit = typeof req.query['limit'] === 'string' ? Number(req.query['limit']) || 120 : 120;
      const result = await listPublicBlogPosts({category, q, page, limit});
      res.json(result);
    } catch (err) {
      res.status(500).json({error: err instanceof Error ? err.message : 'Failed to load blog posts'});
    }
  });

  router.get('/api/v1/public/blog/:slug', withSeed, optionalAuth, async (req: AuthRequest, res) => {
    try {
      const voterKey = deriveVoterKey(req);
      let isAdmin = false;
      if (req.user?.uid) {
        const userRole = String((req.user as {role?: string}).role ?? '').toUpperCase();
        isAdmin = userRole === 'ADMIN';
      }
      const data = await getPublicBlogPostBySlug(String(req.params['slug'] ?? ''), {
        voterKey,
        includeHiddenComments: isAdmin,
      });
      if (!data) {
        res.status(404).json({error: 'Blog article not found.'});
        return;
      }
      res.json({...data, canModerateComments: isAdmin});
    } catch (err) {
      res.status(500).json({error: err instanceof Error ? err.message : 'Failed to load blog post'});
    }
  });

  router.post('/api/v1/public/blog/:slug/rate', withSeed, publicLimiter, optionalAuth, async (req: AuthRequest, res) => {
    const parsed = z
      .object({
        rating: z.number().int().min(1).max(5),
      })
      .safeParse(req.body);
    if (!parsed.success) {
      res.status(400).json({error: 'Select a star rating between 1 and 5.'});
      return;
    }
    try {
      const voterKey = deriveVoterKey(req);
      const voterName = req.user?.name || req.user?.email || '';
      const result = await ratePublicBlogPost({
        slug: String(req.params['slug'] ?? ''),
        rating: parsed.data.rating,
        voterKey,
        voterName: String(voterName),
      });
      res.json(result);
    } catch (err) {
      res.status(400).json({error: err instanceof Error ? err.message : 'Failed to record rating'});
    }
  });

  router.post('/api/v1/public/blog/:slug/comments', withSeed, publicLimiter, optionalAuth, async (req: AuthRequest, res) => {
    const clientIp = String(req.ip || req.socket.remoteAddress || 'unknown');
    if (!checkBlogCommentThrottle(clientIp)) {
      res.status(429).json({error: 'Too many comments submitted recently. Please wait a few minutes and try again.'});
      return;
    }
    const parsed = z
      .object({
        authorName: z.string().trim().min(2).max(120),
        authorRole: z.string().trim().max(120).optional(),
        body: z.string().trim().min(3).max(2000),
      })
      .safeParse(req.body);
    if (!parsed.success) {
      res.status(400).json({error: 'Provide your name and a comment between 3 and 2,000 characters.'});
      return;
    }
    try {
      const isVerifiedStaff = Boolean(req.user?.uid);
      const comment = await addPublicBlogComment({
        slug: String(req.params['slug'] ?? ''),
        authorName: parsed.data.authorName,
        authorRole: parsed.data.authorRole || (isVerifiedStaff ? String((req.user as {role?: string}).role ?? 'Verified Clinician') : ''),
        authorEmail: req.user?.email || '',
        isVerifiedStaff,
        body: parsed.data.body,
      });
      res.status(201).json({comment});
    } catch (err) {
      res.status(400).json({error: err instanceof Error ? err.message : 'Failed to post comment'});
    }
  });

  // ── Public Billing Status (Free-mode posture & available gateways) ────────
  router.get('/api/v1/public/billing/status', withSeed, async (_req, res) => {
    try {
      const status = await getPublicBillingStatus();
      res.json(status);
    } catch (err) {
      res.status(500).json({error: err instanceof Error ? err.message : 'Failed to load billing status'});
    }
  });

  // ── Institutions list for authenticated workspace Campus Switcher ─────────
  router.get('/api/v1/institutions', withSeed, requireAuth, async (_req, res) => {
    try {
      const institutions = await listInstitutions();
      res.json({institutions: institutions.filter((i) => i.isActive)});
    } catch (err) {
      res.status(500).json({error: err instanceof Error ? err.message : 'Failed to load campuses'});
    }
  });

  // ── Zero-Login Public Patient QR Pre-Check-In Intake ──────────────────────
  router.get('/api/v1/public/intake/:token', publicLimiter, withSeed, async (req, res) => {
    try {
      const data = await getPublicIntakeSession(String(req.params['token'] ?? ''));
      if (!data) {
        res.status(404).json({error: 'This patient pre-check-in QR link is inactive or expired.'});
        return;
      }
      res.json(data);
    } catch (err) {
      res.status(500).json({error: err instanceof Error ? err.message : 'Unable to load intake form'});
    }
  });

  router.post('/api/v1/public/intake/:token/submit', publicLimiter, withSeed, async (req, res) => {
    const parsed = z
      .object({
        language: z.string().max(12).default('en'),
        patientName: z.string().trim().min(2).max(160),
        patientPhone: z.string().max(48).optional().default(''),
        patientDob: z.string().max(32).optional().default(''),
        formData: z.record(z.string(), z.unknown()).default({}),
        signatureDataUrl: z
          .string()
          .max(500_000)
          .refine(
            (val) =>
              val === '' ||
              /^data:image\/(png|jpeg|jpg|webp|gif);base64,[A-Za-z0-9+/=]+$/i.test(val),
            'Signature must be a PNG, JPEG, WEBP, or GIF image.',
          )
          .optional()
          .default(''),
      })
      .safeParse(req.body);
    if (!parsed.success) {
      res.status(400).json({error: 'Please enter your full name and valid intake details.'});
      return;
    }
    try {
      const receipt = await submitPublicIntake({
        token: String(req.params['token'] ?? ''),
        ...parsed.data,
      });
      res.status(201).json({receipt});
    } catch (err) {
      res.status(400).json({error: err instanceof Error ? err.message : 'Unable to submit intake form'});
    }
  });

  // ── Authenticated Staff Patient QR Intake Management & Conversion ─────────
  router.get('/api/v1/intake/sessions', withSeed, requireAuth, async (req, res) => {
    try {
      const tenantId = req.query['tenantId'] ? Number(req.query['tenantId']) : null;
      const sessions = await listIntakeSessions(Number.isFinite(tenantId) ? tenantId : null);
      res.json({sessions});
    } catch (err) {
      res.status(500).json({error: err instanceof Error ? err.message : 'Failed to load intake sessions'});
    }
  });

  router.post('/api/v1/intake/sessions', withSeed, requireAuth, async (req: AuthRequest, res) => {
    const parsed = z
      .object({
        title: z.string().trim().max(180).default(''),
        templateCode: z.string().trim().min(2).max(64),
        tenantId: z.number().int().positive().nullable().optional(),
        expiresInDays: z.number().int().min(0).max(365).optional(),
      })
      .safeParse(req.body);
    if (!parsed.success) {
      res.status(400).json({error: 'Select a valid clinical form template for QR intake.'});
      return;
    }
    try {
      const actor = await upsertUser(req.user!.uid, req.user!.email ?? '', req.user!.name ?? undefined);
      const session = await createIntakeSession({
        ...parsed.data,
        actor: {name: actor.displayName || actor.email, email: actor.email},
      });
      res.status(201).json({session});
    } catch (err) {
      res.status(400).json({error: err instanceof Error ? err.message : 'Failed to create intake QR session'});
    }
  });

  router.patch('/api/v1/intake/sessions/:id', withSeed, requireAuth, async (req: AuthRequest, res) => {
    const id = Number(req.params['id']);
    const parsed = z.object({isActive: z.boolean()}).safeParse(req.body);
    if (!Number.isInteger(id) || id <= 0 || !parsed.success) {
      res.status(400).json({error: 'Invalid session toggle payload.'});
      return;
    }
    try {
      const actor = await upsertUser(req.user!.uid, req.user!.email ?? '', req.user!.name ?? undefined);
      const session = await toggleIntakeSession(id, parsed.data.isActive, {
        name: actor.displayName || actor.email,
        email: actor.email,
      });
      res.json({session});
    } catch (err) {
      res.status(400).json({error: err instanceof Error ? err.message : 'Failed to update intake session'});
    }
  });

  router.get('/api/v1/intake/submissions', withSeed, requireAuth, async (req, res) => {
    try {
      const status = typeof req.query['status'] === 'string' ? req.query['status'] : undefined;
      const tenantId = req.query['tenantId'] ? Number(req.query['tenantId']) : null;
      const submissions = await listIntakeSubmissions({
        status,
        tenantId: Number.isFinite(tenantId) ? tenantId : null,
      });
      res.json({submissions});
    } catch (err) {
      res.status(500).json({error: err instanceof Error ? err.message : 'Failed to load intake queue'});
    }
  });

  router.post('/api/v1/intake/submissions/:id/convert', withSeed, requireAuth, async (req: AuthRequest, res) => {
    const id = Number(req.params['id']);
    if (!Number.isInteger(id) || id <= 0) {
      res.status(400).json({error: 'Invalid intake submission ID.'});
      return;
    }
    try {
      const actor = await upsertUser(req.user!.uid, req.user!.email ?? '', req.user!.name ?? undefined);
      const result = await convertIntakeSubmissionToRecord(id, {
        id: actor.id,
        name: actor.displayName || actor.email,
        email: actor.email,
      });
      res.json(result);
    } catch (err) {
      res.status(400).json({error: err instanceof Error ? err.message : 'Unable to convert intake submission'});
    }
  });

  router.patch('/api/v1/intake/submissions/:id/archive', withSeed, requireAuth, async (req: AuthRequest, res) => {
    const id = Number(req.params['id']);
    if (!Number.isInteger(id) || id <= 0) {
      res.status(400).json({error: 'Invalid intake submission ID.'});
      return;
    }
    try {
      const actor = await upsertUser(req.user!.uid, req.user!.email ?? '', req.user!.name ?? undefined);
      const submission = await archiveIntakeSubmission(id, {
        name: actor.displayName || actor.email,
        email: actor.email,
      });
      res.json({submission});
    } catch (err) {
      res.status(400).json({error: err instanceof Error ? err.message : 'Unable to archive submission'});
    }
  });

  // ── Payments: PayPal REST v2 + MTN MoMo Collections ───────────────────────
  router.post('/api/v1/payments/paypal/create-order', withSeed, requireAuth, async (req: AuthRequest, res) => {
    const parsed = z
      .object({
        planCode: z.string().min(2).max(64),
        currency: z.enum(['USD', 'EUR']).optional(),
        tenantId: z.number().int().positive().nullable().optional(),
        returnUrl: z.string().url().optional(),
        cancelUrl: z.string().url().optional(),
      })
      .safeParse(req.body);
    if (!parsed.success) {
      res.status(400).json({error: 'Invalid PayPal order request.'});
      return;
    }
    try {
      const actor = await upsertUser(req.user!.uid, req.user!.email ?? '', req.user!.name ?? undefined);
      const order = await createPayPalOrder({
        ...parsed.data,
        actor: {name: actor.displayName || actor.email, email: actor.email},
      });
      res.status(201).json(order);
    } catch (err) {
      res.status(400).json({error: err instanceof Error ? err.message : 'PayPal order failed'});
    }
  });

  router.post('/api/v1/payments/paypal/capture', withSeed, requireAuth, async (req: AuthRequest, res) => {
    const parsed = z.object({orderId: z.string().min(4).max(120)}).safeParse(req.body);
    if (!parsed.success) {
      res.status(400).json({error: 'PayPal orderId is required.'});
      return;
    }
    try {
      const actor = await upsertUser(req.user!.uid, req.user!.email ?? '', req.user!.name ?? undefined);
      const result = await capturePayPalOrder(parsed.data.orderId, {
        name: actor.displayName || actor.email,
        email: actor.email,
      });
      res.json(result);
    } catch (err) {
      res.status(400).json({error: err instanceof Error ? err.message : 'PayPal capture failed'});
    }
  });

  router.post('/api/v1/payments/paypal/webhook', publicLimiter, withSeed, async (req, res) => {
    try {
      const result = await handlePayPalWebhook(
        (req.body as Record<string, unknown>) ?? {},
        req.headers as Record<string, string | string[] | undefined>,
      );
      res.json(result);
    } catch (err) {
      const msg = err instanceof Error ? err.message : 'Webhook handling failed';
      res.status(msg.includes('WEBHOOK_VERIFICATION_FAILED') ? 401 : 400).json({error: msg});
    }
  });

  router.post('/api/v1/payments/mtn-momo/request-to-pay', withSeed, requireAuth, async (req: AuthRequest, res) => {
    const parsed = z
      .object({
        planCode: z.string().min(2).max(64),
        msisdn: z.string().trim().min(8).max(20),
        currency: z.enum(['XAF', 'EUR', 'USD']).optional(),
        tenantId: z.number().int().positive().nullable().optional(),
      })
      .safeParse(req.body);
    if (!parsed.success) {
      res.status(400).json({error: 'Provide a valid plan and MTN MoMo phone number (MSISDN).'});
      return;
    }
    try {
      const actor = await upsertUser(req.user!.uid, req.user!.email ?? '', req.user!.name ?? undefined);
      const result = await requestMtnMomoPayment({
        ...parsed.data,
        actor: {name: actor.displayName || actor.email, email: actor.email},
      });
      res.status(202).json(result);
    } catch (err) {
      res.status(400).json({error: err instanceof Error ? err.message : 'MTN MoMo request failed'});
    }
  });

  router.get('/api/v1/payments/mtn-momo/status/:reference', withSeed, requireAuth, async (req, res) => {
    try {
      const result = await checkMtnMomoPaymentStatus(String(req.params['reference'] ?? ''));
      res.json(result);
    } catch (err) {
      res.status(400).json({error: err instanceof Error ? err.message : 'MTN MoMo status lookup failed'});
    }
  });

  router.post('/api/v1/payments/mtn-momo/callback', publicLimiter, withSeed, async (req, res) => {
    try {
      const result = await handleMtnMomoCallback(
        (req.body as Record<string, unknown>) ?? {},
        req.headers as Record<string, string | string[] | undefined>,
      );
      res.json(result);
    } catch (err) {
      const msg = err instanceof Error ? err.message : 'Callback failed';
      res.status(msg.includes('WEBHOOK_VERIFICATION_FAILED') ? 401 : 400).json({error: msg});
    }
  });

  // ═══════════════════════════════════════════════════════════════════════════
  // ADMIN-ONLY CONTROL PANEL ENDPOINTS (STRICT ADMIN ROLE GUARD)
  // ═══════════════════════════════════════════════════════════════════════════

  async function requireAdminActor(req: AuthRequest, res: express.Response) {
    const actor = await upsertUser(req.user!.uid, req.user!.email ?? '', req.user!.name ?? undefined);
    if (!isAdminRole(actor.role)) {
      res.status(403).json({error: 'Administrator privileges are required for this action.'});
      return null;
    }
    return actor;
  }

  // 1. Platform Overview, Settings, Demo Logins & SMTP Test
  router.get('/api/v1/admin/overview', withSeed, requireAuth, async (req: AuthRequest, res) => {
    try {
      const actor = await requireAdminActor(req, res);
      if (!actor) return;
      const [settings, readiness, institutions, staffList, blogList, payments, queueCounts] = await Promise.all([
        getPlatformSettings(),
        getDeepReadinessStatus(),
        listInstitutions(),
        listAdminUsersWithMfa(),
        listAdminBlogPosts(),
        getAdminPaymentsSummary(),
        getAdminInboxAndQueueCounts(),
      ]);
      res.json({
        settings,
        readiness,
        smtp: getSmtpConfigSummary(),
        counts: {
          templates: readiness.templatesSeeded,
          users: staffList.length,
          activeUsers: staffList.filter((u) => u.isActive).length,
          institutions: institutions.length,
          publishedBlogs: blogList.filter((b) => b.status === 'PUBLISHED').length,
          totalBlogs: blogList.length,
          transactions: payments.transactions.length,
          contactQueued: queueCounts.contactQueued,
          pendingSuggestions: queueCounts.pendingSuggestions,
          totalVisibleComments: queueCounts.totalVisibleComments,
        },
      });
    } catch (err) {
      res.status(500).json({error: err instanceof Error ? err.message : 'Failed to load admin overview'});
    }
  });

  router.get('/api/v1/admin/platform-audit', withSeed, requireAuth, async (req: AuthRequest, res) => {
    try {
      const actor = await requireAdminActor(req, res);
      if (!actor) return;
      const report = await runLivePlatformAudit();
      res.setHeader('Cache-Control', 'no-store');
      res.json(report);
    } catch (err) {
      res.status(500).json({error: err instanceof Error ? err.message : 'Failed to execute live platform audit'});
    }
  });

  router.post('/api/v1/admin/platform-audit/run', withSeed, requireAuth, async (req: AuthRequest, res) => {
    try {
      const actor = await requireAdminActor(req, res);
      if (!actor) return;
      const report = await runLivePlatformAudit();
      await logAuditEvent({
        action: 'PLATFORM_AUDIT_RUN',
        actorName: actor.displayName || actor.email,
        actorEmail: actor.email,
        details: {
          overallScore: report.overallScore,
          overallStatus: report.overallStatus,
          passed: report.summary.passed,
          warnings: report.summary.warnings,
          failed: report.summary.failed,
          templates: report.metrics.templates,
          fields: report.metrics.fields,
          blogPosts: report.metrics.blogPosts,
        },
      });
      res.setHeader('Cache-Control', 'no-store');
      res.json(report);
    } catch (err) {
      res.status(500).json({error: err instanceof Error ? err.message : 'Failed to execute live platform audit'});
    }
  });

  router.put('/api/v1/admin/settings', withSeed, requireAuth, async (req: AuthRequest, res) => {
    const parsed = z
      .object({
        billingEnabled: z.boolean().optional(),
        freeTierNotice: z.string().max(400).optional(),
        enabledDemoRoles: z
          .array(
            z.enum([
              'ADMIN',
              'PHYSICIAN',
              'NURSE',
              'EXECUTIVE',
              'PRINCIPAL_INVESTIGATOR',
              'CRA_MONITOR',
              'DATA_MANAGER',
              'REGULATORY_INSPECTOR',
              'API_DEVELOPER',
            ]),
          )
          .optional(),
        paypalMode: z.enum(['sandbox', 'live']).optional(),
        mtnMomoEnvironment: z.string().min(2).max(40).optional(),
        campusIsolationMode: z.enum(['STRICT_CAMPUS', 'SHARED_PATIENTS', 'INTAKE_ONLY']).optional(),
        onboardingMode: z.enum(['INSTANT', 'APPROVAL_REQUIRED', 'ADMIN_ONLY']).optional(),
        alertRecipientEmail: z.string().max(180).optional(),
        billingPlans: z
          .array(
            z.object({
              code: z.string().min(2).max(40),
              name: z.string().min(2).max(120),
              monthlyUsdCents: z.number().int().min(0),
              monthlyXaf: z.number().int().min(0),
              description: z.string().max(300),
              features: z.array(z.string().max(160)),
            }),
          )
          .optional(),
      })
      .safeParse(req.body);
    if (!parsed.success) {
      res.status(400).json({error: 'Invalid platform settings payload.'});
      return;
    }
    try {
      const actor = await requireAdminActor(req, res);
      if (!actor) return;
      const settings = await updatePlatformSettings({
        ...parsed.data,
        actorName: actor.displayName || actor.email,
        actorEmail: actor.email,
      });
      res.json({settings});
    } catch (err) {
      res.status(400).json({error: err instanceof Error ? err.message : 'Failed to save platform settings'});
    }
  });

  router.delete('/api/v1/admin/demo-accounts/:role', withSeed, requireAuth, async (req: AuthRequest, res) => {
    try {
      const actor = await requireAdminActor(req, res);
      if (!actor) return;
      const settings = await deleteDemoAccountByRole(String(req.params['role'] ?? ''), {
        name: actor.displayName || actor.email,
        email: actor.email,
      });
      res.json({settings});
    } catch (err) {
      res.status(400).json({error: err instanceof Error ? err.message : 'Failed to delete demo account'});
    }
  });

  router.post('/api/v1/admin/demo-accounts/:role/restore', withSeed, requireAuth, async (req: AuthRequest, res) => {
    try {
      const actor = await requireAdminActor(req, res);
      if (!actor) return;
      const settings = await restoreDemoAccountByRole(String(req.params['role'] ?? ''), {
        name: actor.displayName || actor.email,
        email: actor.email,
      });
      res.json({settings});
    } catch (err) {
      res.status(400).json({error: err instanceof Error ? err.message : 'Failed to restore demo account'});
    }
  });

  router.post('/api/v1/admin/smtp/test', withSeed, requireAuth, async (req: AuthRequest, res) => {
    const parsed = z.object({toEmail: z.string().trim().email()}).safeParse(req.body);
    if (!parsed.success) {
      res.status(400).json({error: 'Enter a valid recipient email address for the SMTP test.'});
      return;
    }
    try {
      const actor = await requireAdminActor(req, res);
      if (!actor) return;
      const result = await sendTestSmtpEmail(
        parsed.data.toEmail,
        actor.displayName || actor.email,
        actor.email,
      );
      res.json({result});
    } catch (err) {
      res.status(500).json({error: err instanceof Error ? err.message : 'SMTP test failed'});
    }
  });

  // 2. Forms Catalog Manager
  router.get('/api/v1/admin/forms', withSeed, requireAuth, async (req: AuthRequest, res) => {
    try {
      const actor = await requireAdminActor(req, res);
      if (!actor) return;
      const data = await listAdminForms({
        q: typeof req.query['q'] === 'string' ? req.query['q'] : undefined,
        department: typeof req.query['department'] === 'string' ? req.query['department'] : undefined,
        status: typeof req.query['status'] === 'string' ? req.query['status'] : undefined,
        page: req.query['page'] ? Number(req.query['page']) : 1,
        limit: req.query['limit'] ? Number(req.query['limit']) : 25,
      });
      res.json(data);
    } catch (err) {
      res.status(500).json({error: err instanceof Error ? err.message : 'Failed to load forms catalog'});
    }
  });

  router.patch('/api/v1/admin/forms/:code/status', withSeed, requireAuth, async (req: AuthRequest, res) => {
    const parsed = z.object({status: z.enum(['ACTIVE', 'DRAFT', 'RETIRED'])}).safeParse(req.body);
    if (!parsed.success) {
      res.status(400).json({error: 'Status must be ACTIVE, DRAFT, or RETIRED.'});
      return;
    }
    try {
      const actor = await requireAdminActor(req, res);
      if (!actor) return;
      const template = await setAdminFormStatus(String(req.params['code'] ?? ''), parsed.data.status, {
        name: actor.displayName || actor.email,
        email: actor.email,
      });
      res.json({template});
    } catch (err) {
      res.status(400).json({error: err instanceof Error ? err.message : 'Failed to update form status'});
    }
  });

  router.delete('/api/v1/admin/forms/:code', withSeed, requireAuth, async (req: AuthRequest, res) => {
    try {
      const actor = await requireAdminActor(req, res);
      if (!actor) return;
      const result = await deleteAdminForm(String(req.params['code'] ?? ''), {
        name: actor.displayName || actor.email,
        email: actor.email,
      });
      res.json(result);
    } catch (err) {
      res.status(400).json({error: err instanceof Error ? err.message : 'Failed to delete form'});
    }
  });

  // 3. Users & Staff Directory Manager (Full CRUD + MFA reset)
  router.get('/api/v1/admin/staff', withSeed, requireAuth, async (req: AuthRequest, res) => {
    try {
      const actor = await requireAdminActor(req, res);
      if (!actor) return;
      const usersList = await listAdminUsersWithMfa();
      res.json({users: usersList});
    } catch (err) {
      res.status(500).json({error: err instanceof Error ? err.message : 'Failed to load staff accounts'});
    }
  });

  router.post('/api/v1/admin/staff', withSeed, requireAuth, async (req: AuthRequest, res) => {
    const parsed = z
      .object({
        email: z.string().trim().email(),
        staffId: z.string().trim().min(2).max(40),
        displayName: z.string().trim().min(2).max(160),
        role: z.enum(ROLE_OPTIONS),
        departmentCode: z.string().max(32).nullable().optional(),
        jobTitle: z.string().max(160).optional(),
        password: z.string().min(6).max(128).optional().or(z.literal('')),
        pin: z.string().regex(/^\d{4,6}$/).optional().or(z.literal('')),
        isActive: z.boolean().optional(),
      })
      .safeParse(req.body);
    if (!parsed.success) {
      res.status(400).json({error: 'Invalid staff account payload.', issues: parsed.error.issues});
      return;
    }
    try {
      const actor = await requireAdminActor(req, res);
      if (!actor) return;
      const user = await provisionStaffCredential({
        ...parsed.data,
        password: parsed.data.password || undefined,
        pin: parsed.data.pin || undefined,
        actorName: actor.displayName || actor.email,
        actorEmail: actor.email,
      });
      res.status(201).json({user});
    } catch (err) {
      res.status(400).json({error: err instanceof Error ? err.message : 'Failed to create staff account'});
    }
  });

  router.patch('/api/v1/admin/users/:id', withSeed, requireAuth, async (req: AuthRequest, res) => {
    const id = Number(req.params['id']);
    const parsed = z
      .object({
        displayName: z.string().min(2).max(160).optional(),
        role: z.enum(ROLE_OPTIONS).optional(),
        departmentCode: z.string().max(32).nullable().optional(),
        jobTitle: z.string().max(160).optional(),
        facility: z.string().max(200).optional(),
        defaultTenantId: z.number().int().positive().nullable().optional(),
        isActive: z.boolean().optional(),
        password: z.string().min(6).max(128).optional().or(z.literal('')),
        pin: z.string().regex(/^\d{4,6}$/).optional().or(z.literal('')),
      })
      .safeParse(req.body);
    if (!Number.isInteger(id) || id <= 0 || !parsed.success) {
      res.status(400).json({error: 'Invalid user update payload.'});
      return;
    }
    try {
      const actor = await requireAdminActor(req, res);
      if (!actor) return;
      const updated = await adminUpdateUser({
        id,
        ...parsed.data,
        password: parsed.data.password || undefined,
        pin: parsed.data.pin || undefined,
        actor: {id: actor.id, name: actor.displayName || actor.email, email: actor.email},
      });
      res.json({user: updated});
    } catch (err) {
      res.status(400).json({error: err instanceof Error ? err.message : 'Failed to update user'});
    }
  });

  router.post('/api/v1/admin/users/:id/reset-mfa', withSeed, requireAuth, async (req: AuthRequest, res) => {
    const id = Number(req.params['id']);
    if (!Number.isInteger(id) || id <= 0) {
      res.status(400).json({error: 'Invalid user ID.'});
      return;
    }
    try {
      const actor = await requireAdminActor(req, res);
      if (!actor) return;
      const result = await adminResetUserMfa(id, {
        name: actor.displayName || actor.email,
        email: actor.email,
      });
      res.json(result);
    } catch (err) {
      res.status(400).json({error: err instanceof Error ? err.message : 'Failed to reset MFA'});
    }
  });

  router.delete('/api/v1/admin/users/:id', withSeed, requireAuth, async (req: AuthRequest, res) => {
    const id = Number(req.params['id']);
    if (!Number.isInteger(id) || id <= 0) {
      res.status(400).json({error: 'Invalid user ID.'});
      return;
    }
    try {
      const actor = await requireAdminActor(req, res);
      if (!actor) return;
      const result = await adminDeleteUser(id, {
        id: actor.id,
        name: actor.displayName || actor.email,
        email: actor.email,
      });
      res.json(result);
    } catch (err) {
      res.status(400).json({error: err instanceof Error ? err.message : 'Failed to delete user'});
    }
  });

  // 4. Institutions & Campuses Manager
  router.get('/api/v1/admin/institutions', withSeed, requireAuth, async (req: AuthRequest, res) => {
    try {
      const actor = await requireAdminActor(req, res);
      if (!actor) return;
      const institutions = await listInstitutions();
      res.json({institutions});
    } catch (err) {
      res.status(500).json({error: err instanceof Error ? err.message : 'Failed to load institutions'});
    }
  });

  router.post('/api/v1/admin/institutions', withSeed, requireAuth, async (req: AuthRequest, res) => {
    const parsed = z
      .object({
        name: z.string().trim().min(2).max(180),
        slug: z.string().max(64).optional(),
        region: z.string().max(100).optional(),
        complianceProfile: z.string().max(80).optional(),
        retentionDefaultYears: z.number().int().min(1).max(50).optional(),
        isPrimary: z.boolean().optional(),
      })
      .safeParse(req.body);
    if (!parsed.success) {
      res.status(400).json({error: 'Enter a valid institution name.'});
      return;
    }
    try {
      const actor = await requireAdminActor(req, res);
      if (!actor) return;
      const institution = await createInstitution({
        ...parsed.data,
        actor: {name: actor.displayName || actor.email, email: actor.email},
      });
      res.status(201).json({institution});
    } catch (err) {
      res.status(400).json({error: err instanceof Error ? err.message : 'Failed to create institution'});
    }
  });

  router.patch('/api/v1/admin/institutions/:id', withSeed, requireAuth, async (req: AuthRequest, res) => {
    const id = Number(req.params['id']);
    const parsed = z
      .object({
        name: z.string().trim().min(2).max(180).optional(),
        region: z.string().max(100).optional(),
        complianceProfile: z.string().max(80).optional(),
        retentionDefaultYears: z.number().int().min(1).max(50).optional(),
        isPrimary: z.boolean().optional(),
        isActive: z.boolean().optional(),
      })
      .safeParse(req.body);
    if (!Number.isInteger(id) || id <= 0 || !parsed.success) {
      res.status(400).json({error: 'Invalid institution update payload.'});
      return;
    }
    try {
      const actor = await requireAdminActor(req, res);
      if (!actor) return;
      const institution = await updateInstitution({
        id,
        ...parsed.data,
        actor: {name: actor.displayName || actor.email, email: actor.email},
      });
      res.json({institution});
    } catch (err) {
      res.status(400).json({error: err instanceof Error ? err.message : 'Failed to update institution'});
    }
  });

  router.delete('/api/v1/admin/institutions/:id', withSeed, requireAuth, async (req: AuthRequest, res) => {
    const id = Number(req.params['id']);
    if (!Number.isInteger(id) || id <= 0) {
      res.status(400).json({error: 'Invalid institution ID.'});
      return;
    }
    try {
      const actor = await requireAdminActor(req, res);
      if (!actor) return;
      const result = await deleteInstitution(id, {
        name: actor.displayName || actor.email,
        email: actor.email,
      });
      res.json(result);
    } catch (err) {
      res.status(400).json({error: err instanceof Error ? err.message : 'Failed to delete institution'});
    }
  });

  // 5. Blog CMS Manager
  router.get('/api/v1/admin/blog', withSeed, requireAuth, async (req: AuthRequest, res) => {
    try {
      const actor = await requireAdminActor(req, res);
      if (!actor) return;
      const posts = await listAdminBlogPosts();
      res.json({posts});
    } catch (err) {
      res.status(500).json({error: err instanceof Error ? err.message : 'Failed to load blog posts'});
    }
  });

  const safeCoverImageUrl = z
    .string()
    .max(500)
    .refine(
      (val) =>
        val === '' ||
        (/^\/(?!\/)/.test(val) && !/[\s\u0000-\u001f]/.test(val)) ||
        (val.startsWith('https://') && !/[\s\u0000-\u001f]/.test(val)),
      'Cover image URL must be an HTTPS link or local / path.',
    )
    .optional();

  router.post('/api/v1/admin/blog', withSeed, requireAuth, async (req: AuthRequest, res) => {
    const parsed = z
      .object({
        title: z.string().trim().min(3).max(200),
        slug: z.string().max(120).optional(),
        category: z.string().max(80).optional(),
        summary: z.string().trim().min(5).max(500),
        content: z.string().trim().min(10).max(50_000),
        coverImageUrl: safeCoverImageUrl,
        seoDescription: z.string().max(200).optional(),
        seoKeywords: z.string().max(300).optional(),
        changeSummary: z.string().max(240).optional(),
        featured: z.boolean().optional(),
        status: z.enum(['DRAFT', 'PUBLISHED']).default('DRAFT'),
      })
      .safeParse(req.body);
    if (!parsed.success) {
      res.status(400).json({error: 'Provide a valid title, summary, article body, and HTTPS cover URL.'});
      return;
    }
    try {
      const actor = await requireAdminActor(req, res);
      if (!actor) return;
      const post = await createBlogPost({
        ...parsed.data,
        authorName: actor.displayName || actor.email,
        authorEmail: actor.email,
      });
      res.status(201).json({post});
    } catch (err) {
      res.status(400).json({error: err instanceof Error ? err.message : 'Failed to create blog post'});
    }
  });

  router.put('/api/v1/admin/blog/:id', withSeed, requireAuth, async (req: AuthRequest, res) => {
    const id = Number(req.params['id']);
    const parsed = z
      .object({
        title: z.string().trim().min(3).max(200).optional(),
        slug: z.string().max(120).optional(),
        category: z.string().max(80).optional(),
        summary: z.string().trim().min(5).max(500).optional(),
        content: z.string().trim().min(10).max(50_000).optional(),
        coverImageUrl: safeCoverImageUrl,
        seoDescription: z.string().max(200).optional(),
        seoKeywords: z.string().max(300).optional(),
        changeSummary: z.string().max(240).optional(),
        featured: z.boolean().optional(),
        status: z.enum(['DRAFT', 'PUBLISHED']).optional(),
      })
      .safeParse(req.body);
    if (!Number.isInteger(id) || id <= 0 || !parsed.success) {
      res.status(400).json({error: 'Invalid blog post update payload.'});
      return;
    }
    try {
      const actor = await requireAdminActor(req, res);
      if (!actor) return;
      const post = await updateBlogPost({
        id,
        ...parsed.data,
        actor: {name: actor.displayName || actor.email, email: actor.email},
      });
      res.json({post});
    } catch (err) {
      res.status(400).json({error: err instanceof Error ? err.message : 'Failed to update blog post'});
    }
  });

  router.delete('/api/v1/admin/blog/:id', withSeed, requireAuth, async (req: AuthRequest, res) => {
    const id = Number(req.params['id']);
    if (!Number.isInteger(id) || id <= 0) {
      res.status(400).json({error: 'Invalid blog post ID.'});
      return;
    }
    try {
      const actor = await requireAdminActor(req, res);
      if (!actor) return;
      const result = await deleteBlogPost(id, {
        name: actor.displayName || actor.email,
        email: actor.email,
      });
      res.json(result);
    } catch (err) {
      res.status(400).json({error: err instanceof Error ? err.message : 'Failed to delete blog post'});
    }
  });

  router.patch('/api/v1/admin/blog/comments/:commentId', withSeed, requireAuth, async (req: AuthRequest, res) => {
    const commentId = Number(req.params['commentId']);
    const parsed = z.object({status: z.enum(['VISIBLE', 'HIDDEN'])}).safeParse(req.body);
    if (!Number.isInteger(commentId) || commentId <= 0 || !parsed.success) {
      res.status(400).json({error: 'Invalid moderation payload.'});
      return;
    }
    try {
      const actor = await requireAdminActor(req, res);
      if (!actor) return;
      const result = await moderateBlogComment({
        commentId,
        status: parsed.data.status,
        actor: {name: actor.displayName || actor.email, email: actor.email},
      });
      res.json(result);
    } catch (err) {
      res.status(400).json({error: err instanceof Error ? err.message : 'Failed to moderate comment'});
    }
  });

  router.delete('/api/v1/admin/blog/comments/:commentId', withSeed, requireAuth, async (req: AuthRequest, res) => {
    const commentId = Number(req.params['commentId']);
    if (!Number.isInteger(commentId) || commentId <= 0) {
      res.status(400).json({error: 'Invalid comment ID.'});
      return;
    }
    try {
      const actor = await requireAdminActor(req, res);
      if (!actor) return;
      const result = await deleteBlogComment(commentId, {
        name: actor.displayName || actor.email,
        email: actor.email,
      });
      res.json(result);
    } catch (err) {
      res.status(400).json({error: err instanceof Error ? err.message : 'Failed to delete comment'});
    }
  });

  // 6. Payments Summary & Ledger
  router.get('/api/v1/admin/payments', withSeed, requireAuth, async (req: AuthRequest, res) => {
    try {
      const actor = await requireAdminActor(req, res);
      if (!actor) return;
      const data = await getAdminPaymentsSummary();
      res.json(data);
    } catch (err) {
      res.status(500).json({error: err instanceof Error ? err.message : 'Failed to load payment ledger'});
    }
  });

  router.patch('/api/v1/admin/payments/:id/status', withSeed, requireAuth, async (req: AuthRequest, res) => {
    const id = Number(req.params['id']);
    const parsed = z
      .object({
        status: z.enum(['PENDING', 'COMPLETED', 'FAILED', 'CANCELLED', 'REFUNDED']),
        note: z.string().max(300).optional(),
      })
      .safeParse(req.body);
    if (!Number.isInteger(id) || id <= 0 || !parsed.success) {
      res.status(400).json({error: 'Invalid payment status update payload.'});
      return;
    }
    try {
      const actor = await requireAdminActor(req, res);
      if (!actor) return;
      const transaction = await updatePaymentTransactionStatus(id, parsed.data.status, parsed.data.note, {
        name: actor.displayName || actor.email,
        email: actor.email,
      });
      res.json({transaction});
    } catch (err) {
      res.status(400).json({error: err instanceof Error ? err.message : 'Failed to update payment status'});
    }
  });

  // 7. Departments Full CRUD
  router.get('/api/v1/admin/departments', withSeed, requireAuth, async (req: AuthRequest, res) => {
    try {
      const actor = await requireAdminActor(req, res);
      if (!actor) return;
      const departmentsList = await listAdminDepartments();
      res.json({departments: departmentsList});
    } catch (err) {
      res.status(500).json({error: err instanceof Error ? err.message : 'Failed to load departments'});
    }
  });

  router.post('/api/v1/admin/departments', withSeed, requireAuth, async (req: AuthRequest, res) => {
    const parsed = z
      .object({
        code: z.string().trim().min(2).max(16),
        name: z.string().trim().min(2).max(120),
        description: z.string().trim().min(2).max(400),
        floorWing: z.string().max(100).optional(),
        sortOrder: z.number().int().min(0).max(999).optional(),
      })
      .safeParse(req.body);
    if (!parsed.success) {
      res.status(400).json({error: 'Provide a valid department code, name, and description.'});
      return;
    }
    try {
      const actor = await requireAdminActor(req, res);
      if (!actor) return;
      const department = await createAdminDepartment({
        ...parsed.data,
        actor: {name: actor.displayName || actor.email, email: actor.email},
      });
      res.status(201).json({department});
    } catch (err) {
      res.status(400).json({error: err instanceof Error ? err.message : 'Failed to create department'});
    }
  });

  router.patch('/api/v1/admin/departments/:code', withSeed, requireAuth, async (req: AuthRequest, res) => {
    const parsed = z
      .object({
        name: z.string().trim().min(2).max(120).optional(),
        description: z.string().trim().min(2).max(400).optional(),
        floorWing: z.string().max(100).optional(),
        sortOrder: z.number().int().min(0).max(999).optional(),
      })
      .safeParse(req.body);
    if (!parsed.success) {
      res.status(400).json({error: 'Invalid department update payload.'});
      return;
    }
    try {
      const actor = await requireAdminActor(req, res);
      if (!actor) return;
      const department = await updateAdminDepartment({
        code: String(req.params['code'] ?? ''),
        ...parsed.data,
        actor: {name: actor.displayName || actor.email, email: actor.email},
      });
      res.json({department});
    } catch (err) {
      res.status(400).json({error: err instanceof Error ? err.message : 'Failed to update department'});
    }
  });

  router.delete('/api/v1/admin/departments/:code', withSeed, requireAuth, async (req: AuthRequest, res) => {
    try {
      const actor = await requireAdminActor(req, res);
      if (!actor) return;
      const result = await deleteAdminDepartment(String(req.params['code'] ?? ''), {
        name: actor.displayName || actor.email,
        email: actor.email,
      });
      res.json(result);
    } catch (err) {
      res.status(400).json({error: err instanceof Error ? err.message : 'Failed to delete department'});
    }
  });

  // 8. Forms Clone, Bulk Status & CSV Export + Users CSV Export
  router.post('/api/v1/admin/forms/:code/clone', withSeed, requireAuth, async (req: AuthRequest, res) => {
    try {
      const actor = await requireAdminActor(req, res);
      if (!actor) return;
      const template = await cloneAdminForm(String(req.params['code'] ?? ''), {
        name: actor.displayName || actor.email,
        email: actor.email,
      });
      res.status(201).json({template});
    } catch (err) {
      res.status(400).json({error: err instanceof Error ? err.message : 'Failed to clone form template'});
    }
  });

  router.post('/api/v1/admin/forms/bulk-status', withSeed, requireAuth, async (req: AuthRequest, res) => {
    const parsed = z
      .object({
        codes: z.array(z.string().min(2).max(64)).min(1).max(200),
        status: z.enum(['ACTIVE', 'DRAFT', 'RETIRED']),
      })
      .safeParse(req.body);
    if (!parsed.success) {
      res.status(400).json({error: 'Select at least one valid form code and target status.'});
      return;
    }
    try {
      const actor = await requireAdminActor(req, res);
      if (!actor) return;
      const result = await bulkSetAdminFormStatus(parsed.data.codes, parsed.data.status, {
        name: actor.displayName || actor.email,
        email: actor.email,
      });
      res.json(result);
    } catch (err) {
      res.status(400).json({error: err instanceof Error ? err.message : 'Bulk update failed'});
    }
  });

  router.get('/api/v1/admin/forms/export.csv', withSeed, requireAuth, async (req: AuthRequest, res) => {
    try {
      const actor = await requireAdminActor(req, res);
      if (!actor) return;
      const csv = await exportAdminFormsCsv();
      const stamp = new Date().toISOString().slice(0, 10);
      res.setHeader('Content-Type', 'text/csv; charset=utf-8');
      res.setHeader('Content-Disposition', `attachment; filename="opes-forms-catalog-${stamp}.csv"`);
      res.send(csv);
    } catch (err) {
      res.status(500).json({error: err instanceof Error ? err.message : 'Failed to export forms CSV'});
    }
  });

  router.get('/api/v1/admin/users/export.csv', withSeed, requireAuth, async (req: AuthRequest, res) => {
    try {
      const actor = await requireAdminActor(req, res);
      if (!actor) return;
      const csv = await exportAdminUsersCsv();
      const stamp = new Date().toISOString().slice(0, 10);
      res.setHeader('Content-Type', 'text/csv; charset=utf-8');
      res.setHeader('Content-Disposition', `attachment; filename="opes-staff-directory-${stamp}.csv"`);
      res.send(csv);
    } catch (err) {
      res.status(500).json({error: err instanceof Error ? err.message : 'Failed to export staff CSV'});
    }
  });

  // 9. Contact Form Inbox & Outbound Dispatch Log
  router.get('/api/v1/admin/messages', withSeed, requireAuth, async (req: AuthRequest, res) => {
    try {
      const actor = await requireAdminActor(req, res);
      if (!actor) return;
      const data = await listAdminMessages({
        channel: typeof req.query['channel'] === 'string' ? req.query['channel'] : undefined,
        status: typeof req.query['status'] === 'string' ? req.query['status'] : undefined,
        q: typeof req.query['q'] === 'string' ? req.query['q'] : undefined,
      });
      res.json(data);
    } catch (err) {
      res.status(500).json({error: err instanceof Error ? err.message : 'Failed to load messages'});
    }
  });

  router.patch('/api/v1/admin/messages/:id', withSeed, requireAuth, async (req: AuthRequest, res) => {
    const id = Number(req.params['id']);
    const parsed = z
      .object({status: z.enum(['QUEUED', 'SENT', 'FAILED', 'RESOLVED', 'ARCHIVED'])})
      .safeParse(req.body);
    if (!Number.isInteger(id) || id <= 0 || !parsed.success) {
      res.status(400).json({error: 'Invalid message status update payload.'});
      return;
    }
    try {
      const actor = await requireAdminActor(req, res);
      if (!actor) return;
      const message = await updateAdminMessageStatus(id, parsed.data.status, {
        name: actor.displayName || actor.email,
        email: actor.email,
      });
      res.json({message});
    } catch (err) {
      res.status(400).json({error: err instanceof Error ? err.message : 'Failed to update message'});
    }
  });

  router.delete('/api/v1/admin/messages/:id', withSeed, requireAuth, async (req: AuthRequest, res) => {
    const id = Number(req.params['id']);
    if (!Number.isInteger(id) || id <= 0) {
      res.status(400).json({error: 'Invalid message ID.'});
      return;
    }
    try {
      const actor = await requireAdminActor(req, res);
      if (!actor) return;
      const result = await deleteAdminMessage(id, {
        name: actor.displayName || actor.email,
        email: actor.email,
      });
      res.json(result);
    } catch (err) {
      res.status(400).json({error: err instanceof Error ? err.message : 'Failed to delete message'});
    }
  });

  // 10. Global Blog Comments Moderation & Revision History
  router.get('/api/v1/admin/blog/comments', withSeed, requireAuth, async (req: AuthRequest, res) => {
    try {
      const actor = await requireAdminActor(req, res);
      if (!actor) return;
      const comments = await listAllAdminBlogComments({
        status: typeof req.query['status'] === 'string' ? req.query['status'] : undefined,
        q: typeof req.query['q'] === 'string' ? req.query['q'] : undefined,
      });
      res.json({comments});
    } catch (err) {
      res.status(500).json({error: err instanceof Error ? err.message : 'Failed to load comments'});
    }
  });

  router.get('/api/v1/admin/blog/:id/revisions', withSeed, requireAuth, async (req: AuthRequest, res) => {
    const id = Number(req.params['id']);
    if (!Number.isInteger(id) || id <= 0) {
      res.status(400).json({error: 'Invalid blog post ID.'});
      return;
    }
    try {
      const actor = await requireAdminActor(req, res);
      if (!actor) return;
      const revisions = await listBlogPostRevisions(id);
      res.json({revisions});
    } catch (err) {
      res.status(500).json({error: err instanceof Error ? err.message : 'Failed to load revisions'});
    }
  });

  router.post('/api/v1/admin/blog/:id/revisions/:revId/restore', withSeed, requireAuth, async (req: AuthRequest, res) => {
    const id = Number(req.params['id']);
    const revId = Number(req.params['revId']);
    if (!Number.isInteger(id) || id <= 0 || !Number.isInteger(revId) || revId <= 0) {
      res.status(400).json({error: 'Invalid article or revision ID.'});
      return;
    }
    try {
      const actor = await requireAdminActor(req, res);
      if (!actor) return;
      const post = await restoreBlogPostRevision(id, revId, {
        name: actor.displayName || actor.email,
        email: actor.email,
      });
      res.json({post});
    } catch (err) {
      res.status(400).json({error: err instanceof Error ? err.message : 'Failed to restore revision'});
    }
  });

  // 11. Safe JSON Backup Restore / Import (non-destructive upserts)
  router.post('/api/v1/admin/backup/restore', withSeed, requireAuth, async (req: AuthRequest, res) => {
    try {
      const actor = await requireAdminActor(req, res);
      if (!actor) return;
      if (!req.body || typeof req.body !== 'object' || Array.isArray(req.body)) {
        res.status(400).json({error: 'Upload a valid OPES CDMS JSON backup snapshot.'});
        return;
      }
      const result = await importSanitizedJsonBackup(req.body as Record<string, unknown>, {
        name: actor.displayName || actor.email,
        email: actor.email,
      });
      res.json({restored: result});
    } catch (err) {
      res.status(400).json({error: err instanceof Error ? err.message : 'Failed to restore backup snapshot'});
    }
  });

  return router;
}
