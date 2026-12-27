import express from 'express';
import {z} from 'zod';
import {requireAuth, type AuthRequest} from '../middleware/auth.ts';
import type {PublicFaqItem} from '../shared/public-seo-data.ts';
import type {HowToGuide} from '../shared/how-to-guides.ts';
import {ROLE_OPTIONS} from '../shared/permissions.ts';
import {
  DEFAULT_FEATURE_FLAGS,
  FEATURE_FLAG_METADATA,
  clearOldFailedLogins,
  clearServerErrorLogs,
  createBackupSnapshot,
  deleteBackupSnapshot,
  dispatchAndLogWebhook,
  generatePaymentInvoicePdfBuffer,
  getAdminChartsData,
  getBackupSnapshotPayload,
  getCpanelOpsSettings,
  getFaqContent,
  getHowToContent,
  getLlmsTxtContent,
  getRobotsTxtContent,
  listBackupSnapshots,
  listFailedLoginAttempts,
  listServerErrorLogs,
  listStaffSessions,
  listWebhookDeliveries,
  retryWebhookDelivery,
  revokeAllSessionsForEmail,
  revokeStaffSessionById,
  saveFaqContent,
  saveHowToContent,
  saveLlmsTxtContent,
  saveRobotsTxtContent,
  updateCpanelOpsSettings,
} from './cpanel-ops-service.ts';
import {upsertUser} from './repository.ts';
import {provisionStaffCredential} from './staff-repository.ts';

function safeLinkUrl(v: string): boolean {
  if (!v) return true;
  if (v.startsWith('/') && !v.startsWith('//')) return true;
  try {
    const parsed = new URL(v);
    return parsed.protocol === 'https:' || parsed.protocol === 'http:';
  } catch {
    return false;
  }
}

const faqItemSchema = z.object({
  id: z.string().trim().min(1).max(64),
  category: z.enum([
    'Forms',
    'Certificates',
    'Verification',
    'Compliance',
    'Interoperability',
    'EnterpriseDMS',
    'OfflinePrint',
    'Deployment',
  ]),
  question: z.string().trim().min(3).max(400),
  answer: z.string().trim().min(5).max(3000),
  relatedPath: z.string().trim().max(260).optional().refine((v) => !v || safeLinkUrl(v), {
    message: 'Related path must be a relative route or https/http URL',
  }),
  relatedLabel: z.string().trim().max(120).optional(),
});

const howToGuideSchema = z.object({
  slug: z.string().trim().min(2).max(120).regex(/^[a-z0-9-]+$/i),
  title: z.string().trim().min(3).max(240),
  shortTitle: z.string().trim().min(2).max(80),
  role: z.enum(['Clinicians', 'Medical Records & HIM', 'Hospital Admins', 'IT & Interoperability']),
  estimatedMinutes: z.number().int().min(1).max(240),
  difficulty: z.enum(['Quick Start', 'Standard', 'Enterprise']),
  summary: z.string().trim().min(5).max(1000),
  prerequisites: z.array(z.string().trim().max(240)).max(20),
  steps: z
    .array(
      z.object({
        title: z.string().trim().min(2).max(200),
        instruction: z.string().trim().min(3).max(1500),
        tip: z.string().trim().max(600).optional(),
      }),
    )
    .min(1)
    .max(30),
  relatedDocsPath: z.string().trim().max(260).refine((v) => safeLinkUrl(v), {
    message: 'Related docs path must be relative or https/http URL',
  }),
  relatedDocsLabel: z.string().trim().max(120),
});

export function createCpanelOpsRouter(
  withSeed: express.RequestHandler,
): express.Router {
  const router = express.Router();

  async function requireAdminActor(req: AuthRequest, res: express.Response) {
    if (!req.user?.uid) {
      res.status(401).json({error: 'Authentication required.'});
      return null;
    }
    const actor = await upsertUser(req.user.uid, req.user.email ?? '', req.user.name ?? undefined);
    if (String(actor.role || '').toUpperCase() !== 'ADMIN') {
      res.status(403).json({error: 'Administrator privileges required.'});
      return null;
    }
    return actor;
  }

  // ── Public Non-PII Platform Status & CMS Content ──────────────────────────
  router.get('/api/v1/public/platform-status', withSeed, async (_req, res) => {
    try {
      const ops = await getCpanelOpsSettings();
      res.json({
        maintenanceMode: ops.maintenanceMode,
        maintenanceMessage: ops.maintenanceMessage,
        featureFlags: ops.featureFlags,
      });
    } catch {
      res.json({
        maintenanceMode: false,
        maintenanceMessage: '',
        featureFlags: DEFAULT_FEATURE_FLAGS,
      });
    }
  });

  router.get('/api/v1/public/content/faq', withSeed, async (_req, res) => {
    try {
      res.json(await getFaqContent());
    } catch (error) {
      res.status(500).json({error: error instanceof Error ? error.message : 'Failed to load FAQ content'});
    }
  });

  router.get('/api/v1/public/content/how-to', withSeed, async (_req, res) => {
    try {
      res.json(await getHowToContent());
    } catch (error) {
      res.status(500).json({error: error instanceof Error ? error.message : 'Failed to load How-To guides'});
    }
  });

  // ── Real PostgreSQL Admin Analytics Charts ────────────────────────────────
  router.get('/api/v1/admin/cpanel/charts', withSeed, requireAuth, async (req: AuthRequest, res) => {
    if (!(await requireAdminActor(req, res))) return;
    try {
      const rawDays = Number(req.query['days'] ?? 14);
      const windowDays = Number.isFinite(rawDays) ? Math.min(90, Math.max(7, Math.round(rawDays))) : 14;
      const charts = await getAdminChartsData(windowDays);
      res.json(charts);
    } catch (error) {
      res.status(500).json({error: error instanceof Error ? error.message : 'Unable to load admin analytics charts'});
    }
  });

  // ── Maintenance Mode & Feature Flags ──────────────────────────────────────
  router.get('/api/v1/admin/cpanel/ops-settings', withSeed, requireAuth, async (req: AuthRequest, res) => {
    if (!(await requireAdminActor(req, res))) return;
    try {
      const settings = await getCpanelOpsSettings(true);
      res.json({settings, featureFlagMetadata: FEATURE_FLAG_METADATA});
    } catch (error) {
      res.status(500).json({error: error instanceof Error ? error.message : 'Unable to load ops settings'});
    }
  });

  router.put('/api/v1/admin/cpanel/ops-settings', withSeed, requireAuth, async (req: AuthRequest, res) => {
    const actor = await requireAdminActor(req, res);
    if (!actor) return;
    const parsed = z
      .object({
        maintenanceMode: z.boolean().optional(),
        maintenanceMessage: z.string().max(500).optional(),
        featureFlags: z.record(z.string(), z.boolean()).optional(),
        backupScheduleEnabled: z.boolean().optional(),
        backupScheduleIntervalHours: z.number().int().min(1).max(168).optional(),
        backupRetentionCount: z.number().int().min(1).max(100).optional(),
      })
      .safeParse(req.body);
    if (!parsed.success) {
      res.status(400).json({error: 'Invalid ops settings payload', issues: parsed.error.issues});
      return;
    }
    try {
      const settings = await updateCpanelOpsSettings({
        ...parsed.data,
        actorName: actor.displayName || actor.email,
        actorEmail: actor.email,
      });
      res.json({settings, featureFlagMetadata: FEATURE_FLAG_METADATA});
    } catch (error) {
      res.status(500).json({error: error instanceof Error ? error.message : 'Unable to save ops settings'});
    }
  });

  // ── Active Sessions & Failed Logins ───────────────────────────────────────
  router.get('/api/v1/admin/cpanel/sessions', withSeed, requireAuth, async (req: AuthRequest, res) => {
    if (!(await requireAdminActor(req, res))) return;
    try {
      const includeRevoked = req.query['includeRevoked'] === 'true';
      const sessions = await listStaffSessions({includeRevoked});
      res.json({sessions});
    } catch (error) {
      res.status(500).json({error: error instanceof Error ? error.message : 'Unable to load sessions'});
    }
  });

  router.post('/api/v1/admin/cpanel/sessions/:id/revoke', withSeed, requireAuth, async (req: AuthRequest, res) => {
    const actor = await requireAdminActor(req, res);
    if (!actor) return;
    const id = Number(req.params['id']);
    if (!Number.isInteger(id) || id <= 0) {
      res.status(400).json({error: 'Invalid session ID.'});
      return;
    }
    try {
      const revoked = await revokeStaffSessionById({
        sessionId: id,
        actorName: actor.displayName || actor.email,
        actorEmail: actor.email,
      });
      if (!revoked) {
        res.status(404).json({error: 'Session not found.'});
        return;
      }
      res.json({revoked});
    } catch (error) {
      res.status(500).json({error: error instanceof Error ? error.message : 'Unable to revoke session'});
    }
  });

  router.post('/api/v1/admin/cpanel/sessions/revoke-user', withSeed, requireAuth, async (req: AuthRequest, res) => {
    const actor = await requireAdminActor(req, res);
    if (!actor) return;
    const parsed = z.object({email: z.string().email()}).safeParse(req.body);
    if (!parsed.success) {
      res.status(400).json({error: 'Valid user email required.'});
      return;
    }
    try {
      const out = await revokeAllSessionsForEmail({
        targetEmail: parsed.data.email,
        actorName: actor.displayName || actor.email,
        actorEmail: actor.email,
      });
      res.json(out);
    } catch (error) {
      res.status(500).json({error: error instanceof Error ? error.message : 'Unable to revoke user sessions'});
    }
  });

  router.get('/api/v1/admin/cpanel/failed-logins', withSeed, requireAuth, async (req: AuthRequest, res) => {
    if (!(await requireAdminActor(req, res))) return;
    try {
      const search = typeof req.query['q'] === 'string' ? req.query['q'] : undefined;
      const attempts = await listFailedLoginAttempts({search});
      res.json({attempts});
    } catch (error) {
      res.status(500).json({error: error instanceof Error ? error.message : 'Unable to load failed login log'});
    }
  });

  router.delete('/api/v1/admin/cpanel/failed-logins', withSeed, requireAuth, async (req: AuthRequest, res) => {
    const actor = await requireAdminActor(req, res);
    if (!actor) return;
    try {
      res.json(await clearOldFailedLogins(actor.displayName || actor.email, actor.email));
    } catch (error) {
      res.status(500).json({error: error instanceof Error ? error.message : 'Unable to clear failed login log'});
    }
  });

  // ── Server Error Log Viewer ───────────────────────────────────────────────
  router.get('/api/v1/admin/cpanel/error-logs', withSeed, requireAuth, async (req: AuthRequest, res) => {
    if (!(await requireAdminActor(req, res))) return;
    try {
      const level = typeof req.query['level'] === 'string' ? req.query['level'] : undefined;
      const search = typeof req.query['q'] === 'string' ? req.query['q'] : undefined;
      const logs = await listServerErrorLogs({level, search});
      res.json({logs});
    } catch (error) {
      res.status(500).json({error: error instanceof Error ? error.message : 'Unable to load server error logs'});
    }
  });

  router.delete('/api/v1/admin/cpanel/error-logs', withSeed, requireAuth, async (req: AuthRequest, res) => {
    const actor = await requireAdminActor(req, res);
    if (!actor) return;
    try {
      res.json(await clearServerErrorLogs(actor.displayName || actor.email, actor.email));
    } catch (error) {
      res.status(500).json({error: error instanceof Error ? error.message : 'Unable to clear error logs'});
    }
  });

  // ── Scheduled & Manual Backup Snapshots ───────────────────────────────────
  router.get('/api/v1/admin/cpanel/backups', withSeed, requireAuth, async (req: AuthRequest, res) => {
    if (!(await requireAdminActor(req, res))) return;
    try {
      const backups = await listBackupSnapshots();
      res.json({backups});
    } catch (error) {
      res.status(500).json({error: error instanceof Error ? error.message : 'Unable to load backups'});
    }
  });

  router.post('/api/v1/admin/cpanel/backups/run', withSeed, requireAuth, async (req: AuthRequest, res) => {
    const actor = await requireAdminActor(req, res);
    if (!actor) return;
    try {
      const backup = await createBackupSnapshot({
        triggerType: 'MANUAL',
        createdByEmail: actor.email,
      });
      res.status(201).json({backup});
    } catch (error) {
      res.status(500).json({error: error instanceof Error ? error.message : 'Unable to create backup snapshot'});
    }
  });

  router.get('/api/v1/admin/cpanel/backups/:id/download', withSeed, requireAuth, async (req: AuthRequest, res) => {
    if (!(await requireAdminActor(req, res))) return;
    const id = Number(req.params['id']);
    if (!Number.isInteger(id) || id <= 0) {
      res.status(400).json({error: 'Invalid backup ID.'});
      return;
    }
    try {
      const payload = await getBackupSnapshotPayload(id);
      if (!payload) {
        res.status(404).json({error: 'Backup snapshot not found.'});
        return;
      }
      res.setHeader('Content-Type', 'application/json');
      res.setHeader('Content-Disposition', `attachment; filename="${payload.backupCode}.json"`);
      res.send(JSON.stringify(payload.snapshotJson, null, 2));
    } catch (error) {
      res.status(500).json({error: error instanceof Error ? error.message : 'Unable to download backup'});
    }
  });

  router.delete('/api/v1/admin/cpanel/backups/:id', withSeed, requireAuth, async (req: AuthRequest, res) => {
    if (!(await requireAdminActor(req, res))) return;
    const id = Number(req.params['id']);
    if (!Number.isInteger(id) || id <= 0) {
      res.status(400).json({error: 'Invalid backup ID.'});
      return;
    }
    try {
      const ok = await deleteBackupSnapshot(id);
      if (!ok) {
        res.status(404).json({error: 'Backup snapshot not found.'});
        return;
      }
      res.json({deleted: true});
    } catch (error) {
      res.status(500).json({error: error instanceof Error ? error.message : 'Unable to delete backup'});
    }
  });

  // ── Webhook Delivery & Retry Log ──────────────────────────────────────────
  router.get('/api/v1/admin/cpanel/webhooks', withSeed, requireAuth, async (req: AuthRequest, res) => {
    if (!(await requireAdminActor(req, res))) return;
    try {
      const status = typeof req.query['status'] === 'string' ? req.query['status'] : undefined;
      const deliveries = await listWebhookDeliveries({status});
      res.json({deliveries});
    } catch (error) {
      res.status(500).json({error: error instanceof Error ? error.message : 'Unable to load webhook deliveries'});
    }
  });

  router.post('/api/v1/admin/cpanel/webhooks/test', withSeed, requireAuth, async (req: AuthRequest, res) => {
    const actor = await requireAdminActor(req, res);
    if (!actor) return;
    const parsed = z
      .object({
        targetUrl: z.string().trim().url().max(400),
        eventType: z.string().trim().min(2).max(80).default('system.ping'),
      })
      .safeParse(req.body);
    if (!parsed.success) {
      res.status(400).json({error: 'Provide a valid http/https webhook URL.'});
      return;
    }
    try {
      const delivery = await dispatchAndLogWebhook({
        eventType: parsed.data.eventType,
        targetUrl: parsed.data.targetUrl,
        payload: {
          event: parsed.data.eventType,
          timestamp: new Date().toISOString(),
          triggeredBy: actor.email,
          source: 'opes-cdms-cpanel',
        },
      });
      res.status(201).json({delivery});
    } catch (error) {
      res.status(400).json({error: error instanceof Error ? error.message : 'Webhook dispatch failed'});
    }
  });

  router.post('/api/v1/admin/cpanel/webhooks/:id/retry', withSeed, requireAuth, async (req: AuthRequest, res) => {
    if (!(await requireAdminActor(req, res))) return;
    const id = Number(req.params['id']);
    if (!Number.isInteger(id) || id <= 0) {
      res.status(400).json({error: 'Invalid delivery ID.'});
      return;
    }
    try {
      const delivery = await retryWebhookDelivery(id);
      if (!delivery) {
        res.status(404).json({error: 'Webhook delivery not found.'});
        return;
      }
      res.json({delivery});
    } catch (error) {
      res.status(400).json({error: error instanceof Error ? error.message : 'Webhook retry failed'});
    }
  });

  // ── Billing Invoice PDF Download ──────────────────────────────────────────
  router.get('/api/v1/admin/cpanel/invoices/:txId/pdf', withSeed, requireAuth, async (req: AuthRequest, res) => {
    if (!(await requireAdminActor(req, res))) return;
    const txId = Number(req.params['txId']);
    if (!Number.isInteger(txId) || txId <= 0) {
      res.status(400).json({error: 'Invalid transaction ID.'});
      return;
    }
    try {
      const pdf = await generatePaymentInvoicePdfBuffer(txId);
      if (!pdf) {
        res.status(404).json({error: 'Payment transaction not found.'});
        return;
      }
      res.setHeader('Content-Type', 'application/pdf');
      res.setHeader('Content-Disposition', `attachment; filename="${pdf.filename}"`);
      res.send(pdf.buffer);
    } catch (error) {
      res.status(500).json({error: error instanceof Error ? error.message : 'Unable to generate invoice PDF'});
    }
  });

  // ── Admin FAQ & How-To CMS Editors ────────────────────────────────────────
  router.put('/api/v1/admin/cpanel/content/faq', withSeed, requireAuth, async (req: AuthRequest, res) => {
    const actor = await requireAdminActor(req, res);
    if (!actor) return;
    const parsed = z.object({items: z.array(faqItemSchema).max(200)}).safeParse(req.body);
    if (!parsed.success) {
      res.status(400).json({error: 'Invalid FAQ items payload', issues: parsed.error.issues});
      return;
    }
    try {
      res.json(
        await saveFaqContent(
          parsed.data.items as PublicFaqItem[],
          actor.displayName || actor.email,
          actor.email,
        ),
      );
    } catch (error) {
      res.status(500).json({error: error instanceof Error ? error.message : 'Unable to save FAQ items'});
    }
  });

  router.put('/api/v1/admin/cpanel/content/how-to', withSeed, requireAuth, async (req: AuthRequest, res) => {
    const actor = await requireAdminActor(req, res);
    if (!actor) return;
    const parsed = z.object({items: z.array(howToGuideSchema).max(80)}).safeParse(req.body);
    if (!parsed.success) {
      res.status(400).json({error: 'Invalid How-To guides payload', issues: parsed.error.issues});
      return;
    }
    try {
      res.json(
        await saveHowToContent(
          parsed.data.items as HowToGuide[],
          actor.displayName || actor.email,
          actor.email,
        ),
      );
    } catch (error) {
      res.status(500).json({error: error instanceof Error ? error.message : 'Unable to save How-To guides'});
    }
  });

  // ── Admin robots.txt & llms.txt Editors ───────────────────────────────────
  const resolveOriginForReq = (req: express.Request): string => {
    const configured = (process.env['APP_URL'] || '').trim().replace(/\/+$/, '');
    if (configured && /^https?:\/\//i.test(configured)) return configured;
    const proto = String(req.headers['x-forwarded-proto'] || req.protocol || 'https').split(',')[0]?.trim() || 'https';
    const host = String(req.headers['x-forwarded-host'] || req.headers.host || 'localhost:3000').split(',')[0]?.trim() || 'localhost:3000';
    return `${proto}://${host}`;
  };

  router.get('/api/v1/admin/cpanel/content/robots', withSeed, requireAuth, async (req: AuthRequest, res) => {
    const actor = await requireAdminActor(req, res);
    if (!actor) return;
    try {
      res.json(await getRobotsTxtContent(resolveOriginForReq(req)));
    } catch (error) {
      res.status(500).json({error: error instanceof Error ? error.message : 'Unable to load robots.txt'});
    }
  });

  router.put('/api/v1/admin/cpanel/content/robots', withSeed, requireAuth, async (req: AuthRequest, res) => {
    const actor = await requireAdminActor(req, res);
    if (!actor) return;
    const parsed = z.object({content: z.string().max(60_000)}).safeParse(req.body);
    if (!parsed.success) {
      res.status(400).json({error: 'Invalid robots.txt payload', issues: parsed.error.issues});
      return;
    }
    try {
      res.json(
        await saveRobotsTxtContent(
          parsed.data.content,
          resolveOriginForReq(req),
          actor.displayName || actor.email,
          actor.email,
        ),
      );
    } catch (error) {
      res.status(500).json({error: error instanceof Error ? error.message : 'Unable to save robots.txt'});
    }
  });

  router.get('/api/v1/admin/cpanel/content/llms', withSeed, requireAuth, async (req: AuthRequest, res) => {
    const actor = await requireAdminActor(req, res);
    if (!actor) return;
    try {
      res.json(await getLlmsTxtContent(resolveOriginForReq(req)));
    } catch (error) {
      res.status(500).json({error: error instanceof Error ? error.message : 'Unable to load llms.txt'});
    }
  });

  router.put('/api/v1/admin/cpanel/content/llms', withSeed, requireAuth, async (req: AuthRequest, res) => {
    const actor = await requireAdminActor(req, res);
    if (!actor) return;
    const parsed = z.object({content: z.string().max(120_000)}).safeParse(req.body);
    if (!parsed.success) {
      res.status(400).json({error: 'Invalid llms.txt payload', issues: parsed.error.issues});
      return;
    }
    try {
      res.json(
        await saveLlmsTxtContent(
          parsed.data.content,
          resolveOriginForReq(req),
          actor.displayName || actor.email,
          actor.email,
        ),
      );
    } catch (error) {
      res.status(500).json({error: error instanceof Error ? error.message : 'Unable to save llms.txt'});
    }
  });

  // ── Admin Staff CSV Bulk Import ───────────────────────────────────────────
  const staffImportRowSchema = z.object({
    email: z.string().trim().email(),
    staffId: z.string().trim().min(2).max(40),
    displayName: z.string().trim().min(2).max(160),
    role: z.enum(ROLE_OPTIONS),
    departmentCode: z.string().trim().max(32).optional().default(''),
    jobTitle: z.string().trim().max(160).optional().default(''),
    pin: z.string().trim().regex(/^\d{4,6}$/).optional().or(z.literal('')),
    isActive: z.boolean().optional().default(true),
  });

  router.post('/api/v1/admin/cpanel/users/bulk-import', withSeed, requireAuth, async (req: AuthRequest, res) => {
    const actor = await requireAdminActor(req, res);
    if (!actor) return;
    const parsed = z.object({rows: z.array(staffImportRowSchema).min(1).max(200)}).safeParse(req.body);
    if (!parsed.success) {
      res.status(400).json({error: 'Invalid staff CSV import payload.', issues: parsed.error.issues});
      return;
    }
    let importedCount = 0;
    let failedCount = 0;
    const errors: Array<{row: number; email: string; error: string}> = [];

    for (let i = 0; i < parsed.data.rows.length; i++) {
      const row = parsed.data.rows[i];
      try {
        await provisionStaffCredential({
          email: row.email,
          staffId: row.staffId,
          displayName: row.displayName,
          role: row.role,
          departmentCode: row.departmentCode || null,
          jobTitle: row.jobTitle || undefined,
          pin: row.pin || undefined,
          isActive: row.isActive,
          actorName: actor.displayName || actor.email,
          actorEmail: actor.email,
        });
        importedCount++;
      } catch (err) {
        failedCount++;
        errors.push({
          row: i + 1,
          email: row.email,
          error: err instanceof Error ? err.message : 'Unable to provision staff row',
        });
      }
    }

    res.json({importedCount, failedCount, errors});
  });

  return router;
}
