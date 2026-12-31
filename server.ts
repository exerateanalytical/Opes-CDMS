/**
 * @module server
 *
 * OPES CDMS — Enterprise Clinical Document Management System HTTP & WebSocket Server.
 *
 * Architecture: Modular Monolith with Domain-Driven Express Routers:
 * - Request correlation (`X-Request-Id`) & structured NDJSON logging (`src/server/logger.ts`)
 * - Request-scoped multi-tenant SaaS isolation (`src/server/tenant-context.ts`)
 * - 9 cohesive domain routers under `src/server/routes/` and `src/server/*-routes.ts`
 * - Authenticated WebSocket live collaboration (`src/server/collab.ts`)
 * - Background DMS watched-folder ingestion & SLA escalation daemons
 * - Graceful `SIGTERM`/`SIGINT` HTTP, WebSocket, and PostgreSQL pool shutdown
 */
import 'dotenv/config';
import express from 'express';
import fs from 'node:fs';
import http from 'node:http';
import path from 'node:path';
import {fileURLToPath} from 'node:url';
import {pool} from './src/db/index.ts';
import {optionalAuth} from './src/middleware/auth.ts';
import {createAdminPlatformRouter} from './src/server/admin-platform-routes.ts';
import {getPlatformSettings} from './src/server/admin-platform-service.ts';
import {createClinicalOpsRouter} from './src/server/clinical-ops-routes.ts';
import {attachCollaborationServer} from './src/server/collab.ts';
import {createCpanelOpsRouter} from './src/server/cpanel-ops-routes.ts';
import {
  createBackupSnapshot,
  getCpanelOpsSettings,
  recordServerErrorLog,
} from './src/server/cpanel-ops-service.ts';
import {createDoctorHealthRouter} from './src/server/doctor-health-routes.ts';
import {
  evaluateRoutingSlaAndRules,
  ingestFromWatchedFolder,
} from './src/server/enterprise-dms-repository.ts';
import {createEnterpriseSuiteRouter} from './src/server/enterprise-suite-routes.ts';
import {logger, requestCorrelationMiddleware} from './src/server/logger.ts';
import {createCapturePkiRouter} from './src/server/routes/capture-pki-routes.ts';
import {createClinicalOcrRouter} from './src/server/routes/clinical-ocr-routes.ts';
import {createClinicalOperationsRouter} from './src/server/routes/clinical-operations-routes.ts';
import {createClosedLoopOpsRouter} from './src/server/routes/closed-loop-ops-routes.ts';
import {createWardContinuityRevenueRouter} from './src/server/routes/ward-continuity-revenue-routes.ts';
import {createSpecialtySuiteRouter} from './src/server/routes/specialty-suite-routes.ts';
import {createV160OperationsRouter} from './src/server/routes/v160-operations-routes.ts';
import {createV170SuiteRouter} from './src/server/routes/v170-suite-routes.ts';
import {createV180QualityFacilityRouter} from './src/server/routes/v180-quality-facility-routes.ts';
import {createV190ExecutiveLogisticsRouter} from './src/server/routes/v190-executive-logistics-routes.ts';
import {createCorePlatformRouter} from './src/server/routes/core-platform-routes.ts';
import {createDmsVaultRouter} from './src/server/routes/dms-vault-routes.ts';
import {createDocumentsOpsRouter} from './src/server/routes/documents-ops-routes.ts';
import {createFormSuggestionsRouter} from './src/server/routes/form-suggestions-routes.ts';
import {createIndustryLeaderRouter} from './src/server/routes/industry-leader-routes.ts';
import {createDeveloperApiRouter} from './src/server/routes/developer-api-routes.ts';
import {createResearchSuiteRouter} from './src/server/routes/research-suite-routes.ts';
import {createCdmsLeadershipRouter, runAutomatedSlaEscalationScan} from './src/server/routes/cdms-leadership-routes.ts';
import {createAiGovernanceRouter} from './src/server/routes/ai-governance-routes.ts';
import {createDesktopRouter} from './src/server/routes/desktop-routes.ts';
import {withAdvisoryLock} from './src/server/services/distributed-lock.ts';
import {generateExecutiveComplianceDigest} from './src/server/services/opes-executive-digest.ts';
import {runRetentionColdArchiveScan} from './src/server/services/opes-retention-scheduler.ts';
import {enqueueBackgroundJob, processPendingJobBatch} from './src/server/job-queue.ts';
import {
  dmsSchedulerStatus,
  publicVerifyLimiter,
  staffAuthLimiter,
  withSeed,
} from './src/server/routes/route-context.ts';
import {ensureSeeded} from './src/server/seed.ts';
import {createSeoAndPublicRouter, injectRouteSeoHtml} from './src/server/seo-routes.ts';
import {createTenantContextMiddleware, type CampusIsolationMode} from './src/server/tenant-context.ts';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

const app = express();
app.disable('x-powered-by');
app.set('trust proxy', 1);
app.use(requestCorrelationMiddleware);
app.use(express.json({limit: '18mb'}));

// Defensive HTTP security headers (iframe-compatible; omits X-Frame-Options)
app.use((req, res, next) => {
  res.setHeader('X-Content-Type-Options', 'nosniff');
  res.setHeader('Referrer-Policy', 'strict-origin-when-cross-origin');
  res.setHeader('Permissions-Policy', 'camera=(self), microphone=(), geolocation=()');
  res.setHeader('X-Permitted-Cross-Domain-Policies', 'none');
  const forwardedProto = String(req.headers['x-forwarded-proto'] || req.protocol || '').toLowerCase();
  if (process.env['NODE_ENV'] === 'production' && (req.secure || forwardedProto.includes('https'))) {
    res.setHeader('Strict-Transport-Security', 'max-age=31536000; includeSubDomains');
  }
  next();
});

// Allowlisted CORS for https://opescdms.com and Expo mobile clients (never wildcard on auth routes)
const ALLOWED_MOBILE_ORIGINS = new Set<string>([
  'https://opescdms.com',
  'https://www.opescdms.com',
  'https://opescdms.org',
  'https://www.opescdms.org',
  'http://localhost:8081',
  'http://127.0.0.1:8081',
  'http://localhost:19006',
  'http://localhost:3000',
]);
app.use('/api', (req, res, next) => {
  const origin = typeof req.headers.origin === 'string' ? req.headers.origin.trim() : '';
  if (origin && ALLOWED_MOBILE_ORIGINS.has(origin)) {
    res.setHeader('Access-Control-Allow-Origin', origin);
    res.setHeader('Vary', 'Origin');
    res.setHeader('Access-Control-Allow-Methods', 'GET, POST, PUT, PATCH, DELETE, OPTIONS');
    res.setHeader('Access-Control-Allow-Headers', 'Authorization, Content-Type, X-Tenant-Id, X-Request-Id, X-Share-Passcode, X-Referral-Passcode, X-Roi-Passcode');
    res.setHeader('Access-Control-Allow-Credentials', 'true');
  }
  if (req.method === 'OPTIONS') {
    res.status(204).end();
    return;
  }
  next();
});

// iOS Universal Links & Android App Links verification manifests for the OPES CDMS Expo mobile app
app.get('/.well-known/apple-app-site-association', (_req, res) => {
  const teamId = (process.env['APPLE_TEAM_ID'] || '').trim() || 'TEAMIDPLACEHOLDER';
  res.setHeader('Content-Type', 'application/json');
  res.json({
    applinks: {
      apps: [],
      details: [
        {
          appID: `${teamId}.com.opescdms.app`,
          paths: ['/records/*', '/documents/*', '/patients/*', '/forms/*', '/verify*', '/ward-ops*', '/billing*'],
        },
      ],
    },
  });
});

app.get('/.well-known/assetlinks.json', (_req, res) => {
  const fingerprint = (process.env['ANDROID_APP_SHA256_CERT_FINGERPRINT'] || '').trim();
  res.setHeader('Content-Type', 'application/json');
  res.json([
    {
      relation: ['delegate_permission/common.handle_all_urls'],
      target: {
        namespace: 'android_app',
        package_name: 'com.opescdms.app',
        sha256_cert_fingerprints: fingerprint ? [fingerprint] : [],
      },
    },
  ]);
});

// Resolve authenticated identity + authoritative multi-tenant SaaS context per API request
const tenantContextMiddleware = createTenantContextMiddleware(async (): Promise<CampusIsolationMode> => {
  try {
    const settings = await getPlatformSettings();
    const mode = settings.campusIsolationMode;
    if (mode === 'SHARED_PATIENTS' || mode === 'INTAKE_ONLY') return mode;
    return 'STRICT_CAMPUS';
  } catch {
    return 'STRICT_CAMPUS';
  }
});
app.use('/api', optionalAuth, tenantContextMiddleware);

// Global read-only enforcement for Regulatory Inspector accounts across every mutating API route
app.use('/api', (req: express.Request, res: express.Response, next: express.NextFunction) => {
  const method = req.method.toUpperCase();
  if (method === 'GET' || method === 'HEAD' || method === 'OPTIONS') {
    next();
    return;
  }
  const pathOnly = req.originalUrl.split('?')[0] || '';
  if (pathOnly.startsWith('/api/v1/auth/')) {
    next();
    return;
  }
  const role = String((req as {user?: {role?: string}}).user?.role || '').toUpperCase();
  if (role === 'REGULATORY_INSPECTOR') {
    res.status(403).json({
      error: 'Read-only access enforced: Regulatory Inspector accounts cannot create, modify, or delete platform records.',
      code: 'READ_ONLY_INSPECTOR',
    });
    return;
  }
  next();
});

// Maintenance mode guard — always permits health probes, auth, public status, and ADMIN accounts
app.use('/api', async (req: express.Request, res: express.Response, next: express.NextFunction) => {
  const pathOnly = req.originalUrl.split('?')[0] || '';
  if (
    pathOnly === '/api/v1/health' ||
    pathOnly === '/api/v1/mobile/ota-manifest' ||
    pathOnly.startsWith('/api/v1/auth/') ||
    pathOnly.startsWith('/api/v1/public/platform-status') ||
    pathOnly.startsWith('/api/v1/admin/')
  ) {
    next();
    return;
  }
  const role = String((req as {user?: {role?: string}}).user?.role || '').toUpperCase();
  if (role === 'ADMIN') {
    next();
    return;
  }
  try {
    const ops = await getCpanelOpsSettings();
    if (ops.maintenanceMode) {
      res.status(503).json({
        error: ops.maintenanceMessage || 'Scheduled platform maintenance is in progress.',
        code: 'MAINTENANCE_MODE',
      });
      return;
    }
  } catch {
    // Allow traffic if settings cannot be queried
  }
  next();
});

// Mount all domain routers
app.use(createCorePlatformRouter());
app.use(createDocumentsOpsRouter());
app.use(createDmsVaultRouter());
app.use(createClinicalOcrRouter());
app.use(createClinicalOperationsRouter());
app.use(createClosedLoopOpsRouter());
app.use(createWardContinuityRevenueRouter());
app.use(createSpecialtySuiteRouter());
app.use(createV160OperationsRouter());
app.use(createV170SuiteRouter());
app.use(createV180QualityFacilityRouter(publicVerifyLimiter));
app.use(createV190ExecutiveLogisticsRouter());
app.use(createCapturePkiRouter());
app.use(createFormSuggestionsRouter());
app.use(createAdminPlatformRouter(withSeed, publicVerifyLimiter, staffAuthLimiter));
app.use(createCpanelOpsRouter(withSeed));
app.use(createClinicalOpsRouter(withSeed, publicVerifyLimiter));
app.use(createDoctorHealthRouter(withSeed));
app.use(createEnterpriseSuiteRouter(withSeed));
app.use(createIndustryLeaderRouter(withSeed));
app.use(createDeveloperApiRouter(withSeed));
app.use(createResearchSuiteRouter(withSeed));
app.use(createCdmsLeadershipRouter(withSeed));
app.use(createAiGovernanceRouter(withSeed));
app.use(createDesktopRouter(withSeed));
app.use(createSeoAndPublicRouter(withSeed));

const httpServer = http.createServer(app);
const collabWss = attachCollaborationServer(httpServer);

// Global JSON parse & unhandled error middleware (avoids HTML/stack traces on API clients)
app.use(
  (
    err: unknown,
    req: express.Request,
    res: express.Response,
    next: express.NextFunction,
  ) => {
    if (res.headersSent) {
      next(err);
      return;
    }
    const syntaxErr = err as {type?: string; status?: number};
    if (syntaxErr?.type === 'entity.parse.failed' || syntaxErr?.status === 400) {
      res.status(400).json({error: 'Invalid JSON request payload.'});
      return;
    }
    const requestId = (req as {requestId?: string}).requestId || '';
    logger.error('unhandled_express_error', {
      requestId,
      method: req.method,
      route: req.originalUrl,
      error: err,
    });
    void recordServerErrorLog({
      level: 'error',
      requestId,
      method: req.method,
      route: req.originalUrl,
      statusCode: 500,
      message: err instanceof Error ? err.message : 'Unhandled server error',
      details: err instanceof Error ? {name: err.name} : undefined,
    });
    res.status(500).json({error: 'Internal server error.'});
  },
);

/**
 * Boots the HTTP/WebSocket server, mounts either Vite dev middleware or production
 * static assets with route-level SEO HTML injection, starts DMS background daemons,
 * and registers graceful shutdown handlers.
 */
async function start(): Promise<void> {
  app.use('/api', (_req, res) => {
    res.status(404).json({error: 'API endpoint not found'});
  });

  const isProd = process.env['NODE_ENV'] === 'production';
  if (!isProd) {
    const {createServer: createViteServer} = await import('vite');
    const disableHmr = process.env['DISABLE_HMR'] === 'true';
    const vite = await createViteServer({
      server: {
        middlewareMode: true,
        allowedHosts: true,
        hmr: disableHmr ? false : {server: httpServer},
        ws: disableHmr ? false : {server: httpServer},
      },
      appType: 'spa',
    });
    app.use(vite.middlewares);
  } else {
    const distPath = path.join(__dirname, 'dist');
    const indexHtmlPath = path.join(distPath, 'index.html');
    if (!fs.existsSync(indexHtmlPath)) {
      logger.warn('production_build_missing', {distPath});
    }
    app.use(express.static(distPath));
    app.get('*', async (req, res) => {
      if (!fs.existsSync(indexHtmlPath)) {
        res.status(503).send('Application bundle missing. Run "npm run build" first.');
        return;
      }
      try {
        const baseHtml = fs.readFileSync(indexHtmlPath, 'utf8');
        const configured = (process.env['APP_URL'] || '').trim().replace(/\/+$/, '');
        const proto =
          String(req.headers['x-forwarded-proto'] || req.protocol || 'https')
            .split(',')[0]
            ?.trim() || 'https';
        const host =
          String(req.headers['x-forwarded-host'] || req.headers.host || 'localhost:3000')
            .split(',')[0]
            ?.trim() || 'localhost:3000';
        const origin = configured && /^https?:\/\//i.test(configured) ? configured : `${proto}://${host}`;
        const seoHtml = await injectRouteSeoHtml(baseHtml, req.originalUrl, origin);
        res.type('text/html; charset=utf-8').send(seoHtml);
      } catch {
        res.sendFile(indexHtmlPath);
      }
    });
  }

  const port = Number(process.env['PORT'] ?? 3000);
  httpServer.listen(port, '0.0.0.0', () => {
    logger.info('server_listening', {port, env: isProd ? 'production' : 'development'});
  });

  // Enterprise DMS Background Automation Daemons (Watched-Folder Scanner + SLA Escalation Engine)
  let watchedPollTimer: NodeJS.Timeout | null = null;
  let slaSweepTimer: NodeJS.Timeout | null = null;
  let dailyGovernanceTimer: NodeJS.Timeout | null = null;
  let watchedPollBusy = false;
  let slaSweepBusy = false;

  if (dmsSchedulerStatus.enabled) {
    const runWatchedPoll = async () => {
      if (watchedPollBusy) return;
      watchedPollBusy = true;
      try {
        await withAdvisoryLock('watched_folder_poll', async () => {
          await ensureSeeded();
          const res = await ingestFromWatchedFolder({
            actorName: 'DMS Watched-Folder Daemon',
            actorEmail: 'daemon@opeshealthsystems.org',
          });
          dmsSchedulerStatus.lastWatchedPollAt = new Date().toISOString();
          dmsSchedulerStatus.lastWatchedIngestedCount = res.filesIngested;
        });
      } catch (err) {
        logger.warn('dms_watched_folder_poll_skipped', {error: err});
      } finally {
        watchedPollBusy = false;
      }
    };

    const runSlaSweep = async () => {
      if (slaSweepBusy) return;
      slaSweepBusy = true;
      try {
        await withAdvisoryLock('sla_escalation_sweep', async () => {
          await ensureSeeded();
          const res = await evaluateRoutingSlaAndRules({
            actorName: 'DMS SLA Escalation Daemon',
            actorEmail: 'daemon@opeshealthsystems.org',
          });
          dmsSchedulerStatus.lastSlaSweepAt = new Date().toISOString();
          dmsSchedulerStatus.lastSlaEscalatedCount = res.escalatedCount;
          await runAutomatedSlaEscalationScan().catch((e) => logger.warn('leadership_sla_scan_skipped', {error: e}));
        });
      } catch (err) {
        logger.warn('dms_sla_sweep_skipped', {error: err});
      } finally {
        slaSweepBusy = false;
      }
    };

    watchedPollTimer = setInterval(() => {
      void enqueueBackgroundJob({
        jobType: 'WATCHED_FOLDER_INGEST',
        dedupKey: `watch:${Math.floor(Date.now() / (dmsSchedulerStatus.watchedFolderIntervalSec * 1000))}`,
      }).catch(() => {});
      void runWatchedPoll();
    }, dmsSchedulerStatus.watchedFolderIntervalSec * 1000);
    watchedPollTimer.unref();

    slaSweepTimer = setInterval(() => {
      void enqueueBackgroundJob({
        jobType: 'SLA_ESCALATION_SWEEP',
        dedupKey: `sla:${Math.floor(Date.now() / (dmsSchedulerStatus.slaSweepIntervalSec * 1000))}`,
      }).catch(() => {});
      void runSlaSweep();
    }, dmsSchedulerStatus.slaSweepIntervalSec * 1000);
    slaSweepTimer.unref();

    // Daily automated Retention Cold-Archive + Executive Compliance Digest scheduler (advisory-locked)
    let lastDailyGovernanceMs = 0;
    let dailyGovernanceBusy = false;
    dailyGovernanceTimer = setInterval(() => {
      if (dailyGovernanceBusy) return;
      if (Date.now() - lastDailyGovernanceMs < 24 * 60 * 60 * 1000) return;
      dailyGovernanceBusy = true;
      void (async () => {
        try {
          await withAdvisoryLock('daily_governance_sweep', async () => {
            await ensureSeeded();
            await runRetentionColdArchiveScan({dryRun: false});
            await generateExecutiveComplianceDigest({periodLabel: 'Automated Daily Compliance Digest'});
            lastDailyGovernanceMs = Date.now();
          });
        } catch (err) {
          logger.warn('daily_governance_job_skipped', {error: err});
        } finally {
          dailyGovernanceBusy = false;
        }
      })();
    }, 60 * 60 * 1000);
    dailyGovernanceTimer.unref();
  }

  // Durable PostgreSQL SKIP LOCKED Job Queue Worker (runs queued tasks & retries cleanly)
  let queueWorkerBusy = false;
  const queueWorkerTimer = setInterval(() => {
    if (queueWorkerBusy) return;
    queueWorkerBusy = true;
    void processPendingJobBatch(`node-${process.pid}`, 5)
      .catch((err) => {
        logger.warn('bg_job_worker_error', {error: err});
      })
      .finally(() => {
        queueWorkerBusy = false;
      });
  }, 45_000);
  queueWorkerTimer.unref();

  // Scheduled platform backup daemon (checks every 15 min if enabled in cPanel, advisory-locked)
  let lastScheduledBackupMs = 0;
  let backupBusy = false;
  const backupTimer = setInterval(() => {
    if (backupBusy) return;
    backupBusy = true;
    void (async () => {
      try {
        await withAdvisoryLock('scheduled_platform_backup', async () => {
          const ops = await getCpanelOpsSettings();
          if (!ops.backupScheduleEnabled) return;
          const intervalMs = Math.max(1, ops.backupScheduleIntervalHours) * 60 * 60 * 1000;
          if (Date.now() - lastScheduledBackupMs < intervalMs) return;
          await ensureSeeded();
          await createBackupSnapshot({triggerType: 'SCHEDULED', createdByEmail: 'scheduler@opeshealthsystems.org'});
          lastScheduledBackupMs = Date.now();
        });
      } catch (err) {
        logger.warn('scheduled_backup_skipped', {error: err});
      } finally {
        backupBusy = false;
      }
    })();
  }, 15 * 60 * 1000);
  backupTimer.unref();

  let shuttingDown = false;
  const shutdown = (signal: string) => {
    if (shuttingDown) return;
    shuttingDown = true;
    logger.info('server_shutdown_initiated', {signal});
    if (watchedPollTimer) clearInterval(watchedPollTimer);
    if (slaSweepTimer) clearInterval(slaSweepTimer);
    if (dailyGovernanceTimer) clearInterval(dailyGovernanceTimer);
    clearInterval(queueWorkerTimer);
    clearInterval(backupTimer);
    for (const client of collabWss.clients) {
      client.close(1001, 'Server shutting down');
    }
    collabWss.close();
    httpServer.close(async () => {
      try {
        await pool.end();
      } catch (err) {
        logger.error('pg_pool_close_failed', {error: err});
      }
      process.exit(0);
    });
    setTimeout(() => {
      process.exit(1);
    }, 10_000).unref();
  };

  process.on('SIGTERM', () => shutdown('SIGTERM'));
  process.on('SIGINT', () => shutdown('SIGINT'));
}

start().catch((err) => {
  logger.error('server_boot_failed', {error: err});
  process.exit(1);
});
