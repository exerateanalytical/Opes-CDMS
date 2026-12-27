import express, {type NextFunction, type Request, type Response} from 'express';
import {and, asc, eq, ilike, or, sql} from 'drizzle-orm';
import {z} from 'zod';
import {db} from '../../db/index.ts';
import {documentTemplates, hospitalBranding} from '../../db/schema.ts';
import {requireAuth, type AuthRequest} from '../../middleware/auth.ts';
import {
  API_MONETIZATION_PLAYBOOK,
  DEVELOPER_API_PLANS,
  calculateDeveloperApiEstimate,
  type DeveloperPlanCode,
} from '../../shared/developer-api-plans.ts';
import {DEFAULT_BRANDING, type DocumentTemplate, type HospitalBranding} from '../../shared/types.ts';
import {
  buildFormBlueprintPayload,
  buildStandaloneFormHtml,
  createDeveloperApiKey,
  createEmbedSession,
  createHeadlessApiSubmission,
  getDeveloperApiOverview,
  getEmbedSessionByToken,
  recordDeveloperApiUsage,
  submitEmbedSession,
  updateDeveloperApiKey,
  verifyDeveloperApiKey,
  type VerifiedDeveloperApiKey,
} from '../developer-forms-api.ts';

interface DeveloperApiRequest extends Request {
  developerKey?: VerifiedDeveloperApiKey;
  devStartedAt?: number;
}

function resolveOrigin(req: Request): string {
  const configured = (process.env['APP_URL'] || '').trim().replace(/\/+$/, '');
  if (configured && /^https?:\/\//i.test(configured)) return configured;
  const proto =
    String(req.headers['x-forwarded-proto'] || req.protocol || 'https')
      .split(',')[0]
      ?.trim() || 'https';
  const host =
    String(req.headers['x-forwarded-host'] || req.headers.host || 'localhost:3000')
      .split(',')[0]
      ?.trim() || 'localhost:3000';
  return `${proto}://${host}`;
}

function extractRawApiKey(req: Request): string {
  const headerKey = req.headers['x-api-key'];
  if (typeof headerKey === 'string' && headerKey.trim()) {
    return headerKey.trim();
  }
  const authHeader = req.headers.authorization;
  if (typeof authHeader === 'string' && authHeader.startsWith('Bearer opes_')) {
    return authHeader.slice('Bearer '.length).trim();
  }
  return '';
}

function applyOriginScopedCors(req: Request, res: Response, allowedOrigins: string[]) {
  const reqOrigin = typeof req.headers.origin === 'string' ? req.headers.origin.trim() : '';
  if (!reqOrigin) return;
  const selfOrigin = resolveOrigin(req);
  const allowed =
    reqOrigin === selfOrigin ||
    allowedOrigins.some((o) => o === reqOrigin);
  if (allowed) {
    res.setHeader('Access-Control-Allow-Origin', reqOrigin);
    res.setHeader('Vary', 'Origin');
    res.setHeader('Access-Control-Allow-Headers', 'Content-Type, X-API-Key, Authorization');
    res.setHeader('Access-Control-Allow-Methods', 'GET, POST, OPTIONS');
  }
}

async function requireDeveloperApiKey(
  req: DeveloperApiRequest,
  res: Response,
  next: NextFunction,
): Promise<void> {
  req.devStartedAt = Date.now();
  const rawKey = extractRawApiKey(req);
  const verified = await verifyDeveloperApiKey(rawKey);
  if (!verified.ok) {
    res.status(verified.status).json({
      error: verified.error,
      docsUrl: `${resolveOrigin(req)}/developers`,
    });
    return;
  }
  req.developerKey = verified.apiKey;
  applyOriginScopedCors(req, res, verified.apiKey.allowedOrigins);
  res.setHeader('X-OPES-Plan', verified.apiKey.planCode);
  res.setHeader('X-OPES-RateLimit-Limit', String(verified.apiKey.monthlyCallLimit));
  res.setHeader(
    'X-OPES-RateLimit-Remaining',
    String(Math.max(0, verified.apiKey.monthlyCallLimit - verified.apiKey.callsThisMonth - 1)),
  );
  next();
}

const themeOverrideSchema = z
  .object({
    hospitalName: z.string().max(140).optional(),
    primaryColor: z.string().max(24).optional(),
    accentColor: z.string().max(24).optional(),
    logoUrl: z.string().max(500).optional(),
    hidePoweredBy: z.boolean().optional(),
    borderRadiusPx: z.number().min(0).max(16).optional(),
    fontFamily: z.string().max(120).optional(),
  })
  .optional();

export function createDeveloperApiRouter(withSeed: express.RequestHandler): express.Router {
  const router = express.Router();

  // ── 1. Public Developer Pricing, Cost Calculator & Monetization Guide ──────
  router.get('/api/v1/developer/pricing', (_req, res) => {
    res.json({
      plans: DEVELOPER_API_PLANS,
      monetizationPlaybook: API_MONETIZATION_PLAYBOOK,
      currencyRateXafPerUsd: 600,
    });
  });

  router.post('/api/v1/developer/estimate-cost', (req, res) => {
    const parsed = z
      .object({
        facilitiesCount: z.number().min(1).max(5000).default(5),
        formsPerFacilityPerMonth: z.number().min(10).max(200000).default(400),
        apiCallsPerForm: z.number().min(2).max(40).default(8),
        needsWhiteLabel: z.boolean().default(true),
        needsMultilingual20: z.boolean().default(false),
        billingCycle: z.enum(['monthly', 'annual']).default('monthly'),
      })
      .safeParse(req.body);
    if (!parsed.success) {
      res.status(400).json({error: 'Invalid cost estimate parameters.'});
      return;
    }
    res.json({estimate: calculateDeveloperApiEstimate(parsed.data)});
  });

  // ── 2. Lightweight Zero-Dependency JavaScript Embed SDK ────────────────────
  router.get('/api/v1/developer/sdk.js', (req, res) => {
    const origin = resolveOrigin(req);
    const js = `/* OPES CDMS Clinical Forms Embed SDK v1.0 */
(function (global) {
  var BASE_URL = ${JSON.stringify(origin)};
  function mount(target, options) {
    var el = typeof target === 'string' ? document.querySelector(target) : target;
    if (!el) throw new Error('[OpesForms] Target container not found.');
    var opts = options || {};
    var src = '';
    if (opts.embedToken) {
      src = BASE_URL + '/embed/form/' + encodeURIComponent(opts.embedToken);
    } else if (opts.templateCode) {
      var qs = new URLSearchParams();
      qs.set('preview', '1');
      qs.set('code', opts.templateCode);
      if (opts.lang) qs.set('lang', opts.lang);
      if (opts.secondaryLang) qs.set('secondaryLang', opts.secondaryLang);
      if (opts.primaryColor) qs.set('primary', opts.primaryColor);
      if (opts.accentColor) qs.set('accent', opts.accentColor);
      if (opts.hospitalName) qs.set('hospital', opts.hospitalName);
      src = BASE_URL + '/embed/form/preview?' + qs.toString();
    } else {
      throw new Error('[OpesForms] Provide either embedToken or templateCode.');
    }
    var iframe = document.createElement('iframe');
    iframe.src = src;
    iframe.title = opts.title || 'OPES Clinical Document Form';
    iframe.style.width = opts.width || '100%';
    iframe.style.height = opts.height || '820px';
    iframe.style.border = opts.border || '1px solid #CBD5E1';
    iframe.style.borderRadius = opts.borderRadius || '8px';
    iframe.style.background = '#FFFFFF';
    while (el.firstChild) el.removeChild(el.firstChild);
    el.appendChild(iframe);

    function onMessage(ev) {
      if (ev.origin !== BASE_URL || !ev.data || typeof ev.data !== 'object') return;
      if (ev.data.type === 'opes:form:ready' && typeof opts.onReady === 'function') {
        opts.onReady(ev.data.payload || {});
      }
      if (ev.data.type === 'opes:form:change' && typeof opts.onChange === 'function') {
        opts.onChange(ev.data.payload || {});
      }
      if (ev.data.type === 'opes:form:submitted' && typeof opts.onSubmit === 'function') {
        opts.onSubmit(ev.data.payload || {});
      }
      if (ev.data.type === 'opes:form:resize' && ev.data.height && opts.autoResize !== false) {
        iframe.style.height = Math.max(480, Number(ev.data.height) || 820) + 'px';
      }
    }
    global.addEventListener('message', onMessage);
    return {
      iframe: iframe,
      destroy: function () {
        global.removeEventListener('message', onMessage);
        if (iframe.parentNode) iframe.parentNode.removeChild(iframe);
      },
    };
  }
  global.OpesForms = { version: '1.0.0', baseUrl: BASE_URL, mount: mount };
})(window);
`;
    res.setHeader('Content-Type', 'application/javascript; charset=utf-8');
    res.setHeader('Cache-Control', 'public, max-age=300');
    res.send(js);
  });

  // ── 3. Public Sandbox Blueprint Preview (Powers Developer Portal Explorer) ─
  router.get('/api/v1/developer/sandbox/blueprint/:code', withSeed, async (req, res) => {
    try {
      const code = String(req.params['code'] ?? '').trim();
      const [tpl] = await db
        .select()
        .from(documentTemplates)
        .where(eq(documentTemplates.code, code))
        .limit(1);
      if (!tpl) {
        res.status(404).json({error: `Template "${code}" not found.`});
        return;
      }
      const [brandingRow] = await db.select().from(hospitalBranding).limit(1);
      const lang = typeof req.query['lang'] === 'string' ? req.query['lang'] : 'en';
      const secondaryLang = typeof req.query['secondaryLang'] === 'string' ? req.query['secondaryLang'] : undefined;
      const primaryColor = typeof req.query['primary'] === 'string' ? req.query['primary'] : undefined;
      const accentColor = typeof req.query['accent'] === 'string' ? req.query['accent'] : undefined;
      const hospitalName = typeof req.query['hospital'] === 'string' ? req.query['hospital'] : undefined;
      const hidePoweredBy = req.query['whiteLabel'] === 'true';

      const blueprint = buildFormBlueprintPayload({
        template: tpl as unknown as DocumentTemplate,
        origin: resolveOrigin(req),
        primaryLang: lang,
        secondaryLang,
        theme: {hospitalName, primaryColor, accentColor, hidePoweredBy},
        branding: (brandingRow as unknown as HospitalBranding) ?? DEFAULT_BRANDING,
      });

      const standaloneHtml = buildStandaloneFormHtml({
        template: tpl as unknown as DocumentTemplate,
        origin: resolveOrigin(req),
        primaryLang: lang,
        secondaryLang,
        theme: {hospitalName, primaryColor, accentColor, hidePoweredBy},
        branding: (brandingRow as unknown as HospitalBranding) ?? DEFAULT_BRANDING,
      });

      res.json({blueprint, standaloneHtml});
    } catch (err) {
      res.status(500).json({error: err instanceof Error ? err.message : 'Failed to compile form blueprint.'});
    }
  });

  // ── 4. External EMR / IHIS Clinical Forms API v1 (API-Key Metered) ─────────
  router.options('/api/v1/forms-api/v1/*', (req, res) => {
    const reqOrigin = typeof req.headers.origin === 'string' ? req.headers.origin.trim() : '';
    if (reqOrigin && reqOrigin === resolveOrigin(req)) {
      res.setHeader('Access-Control-Allow-Origin', reqOrigin);
      res.setHeader('Vary', 'Origin');
    }
    res.setHeader('Access-Control-Allow-Headers', 'Content-Type, X-API-Key, Authorization');
    res.setHeader('Access-Control-Allow-Methods', 'GET, POST, OPTIONS');
    res.status(204).end();
  });

  // 4a. Paginated Clinical Template Catalog
  router.get('/api/v1/forms-api/v1/catalog', withSeed, requireDeveloperApiKey, async (req: DeveloperApiRequest, res) => {
    try {
      const apiKey = req.developerKey!;
      const q = typeof req.query['q'] === 'string' ? req.query['q'].trim() : '';
      const department = typeof req.query['department'] === 'string' ? req.query['department'].trim().toUpperCase() : '';
      const documentType = typeof req.query['type'] === 'string' ? req.query['type'].trim().toUpperCase() : '';
      const page = Math.max(1, Number(req.query['page'] ?? 1) || 1);
      const rawLimit = Math.max(1, Math.min(100, Number(req.query['limit'] ?? 25) || 25));
      const limit = apiKey.planCode === 'SANDBOX' ? Math.min(rawLimit, 25) : rawLimit;
      const offset = apiKey.planCode === 'SANDBOX' ? 0 : (page - 1) * limit;

      const conds = [
        or(eq(documentTemplates.status, 'ACTIVE'), eq(documentTemplates.status, 'PUBLISHED'))!,
      ];
      if (department) conds.push(eq(documentTemplates.departmentCode, department));
      if (documentType) conds.push(eq(documentTemplates.documentType, documentType));
      if (q) {
        const pattern = `%${q}%`;
        conds.push(
          or(
            ilike(documentTemplates.title, pattern),
            ilike(documentTemplates.code, pattern),
            ilike(documentTemplates.category, pattern),
          )!,
        );
      }

      const rows = await db
        .select({
          code: documentTemplates.code,
          title: documentTemplates.title,
          departmentCode: documentTemplates.departmentCode,
          category: documentTemplates.category,
          documentType: documentTemplates.documentType,
          currentVersion: documentTemplates.currentVersion,
          pageSize: documentTemplates.pageSize,
          orientation: documentTemplates.orientation,
          requiresCosign: documentTemplates.requiresCosign,
          retentionYears: documentTemplates.retentionYears,
          description: documentTemplates.description,
        })
        .from(documentTemplates)
        .where(and(...conds))
        .orderBy(asc(documentTemplates.departmentCode), asc(documentTemplates.code))
        .limit(limit)
        .offset(offset);

      const [countRow] = await db
        .select({total: sql<number>`count(*)::int`})
        .from(documentTemplates)
        .where(and(...conds));

      const origin = resolveOrigin(req);
      void recordDeveloperApiUsage({
        apiKey,
        endpoint: '/api/v1/forms-api/v1/catalog',
        method: 'GET',
        actionType: 'CATALOG_READ',
        statusCode: 200,
        latencyMs: Date.now() - (req.devStartedAt ?? Date.now()),
      });

      res.json({
        planCode: apiKey.planCode,
        page,
        limit,
        total: apiKey.planCode === 'SANDBOX' ? Math.min(25, countRow?.total ?? 0) : (countRow?.total ?? 0),
        templates: rows.map((r) => ({
          ...r,
          blueprintUrl: `${origin}/api/v1/forms-api/v1/templates/${encodeURIComponent(r.code)}/blueprint`,
          standaloneHtmlUrl: `${origin}/api/v1/forms-api/v1/templates/${encodeURIComponent(r.code)}/html`,
        })),
      });
    } catch (err) {
      res.status(500).json({error: err instanceof Error ? err.message : 'Failed to list templates.'});
    }
  });

  // 4b. Complete Form Blueprint (Fields + Semantic Color Tokens + Standalone CSS + JSON Schema + 20-Lang + LOINC)
  router.get(
    '/api/v1/forms-api/v1/templates/:code/blueprint',
    withSeed,
    requireDeveloperApiKey,
    async (req: DeveloperApiRequest, res) => {
      try {
        const apiKey = req.developerKey!;
        const code = String(req.params['code'] ?? '').trim();
        const [tpl] = await db
          .select()
          .from(documentTemplates)
          .where(eq(documentTemplates.code, code))
          .limit(1);
        if (!tpl) {
          res.status(404).json({error: `Template "${code}" not found.`});
          return;
        }
        const [brandingRow] = await db.select().from(hospitalBranding).limit(1);
        const lang = typeof req.query['lang'] === 'string' ? req.query['lang'] : 'en';
        const secondaryLang = typeof req.query['secondaryLang'] === 'string' ? req.query['secondaryLang'] : undefined;
        const primaryColor = typeof req.query['primaryColor'] === 'string' ? req.query['primaryColor'] : undefined;
        const accentColor = typeof req.query['accentColor'] === 'string' ? req.query['accentColor'] : undefined;
        const hospitalName = typeof req.query['hospitalName'] === 'string' ? req.query['hospitalName'] : undefined;
        const hidePoweredBy = apiKey.whiteLabelEnabled && req.query['whiteLabel'] === 'true';

        const blueprint = buildFormBlueprintPayload({
          template: tpl as unknown as DocumentTemplate,
          origin: resolveOrigin(req),
          primaryLang: lang,
          secondaryLang,
          theme: {hospitalName, primaryColor, accentColor, hidePoweredBy},
          branding: (brandingRow as unknown as HospitalBranding) ?? DEFAULT_BRANDING,
          includeCss: req.query['includeCss'] !== 'false',
          includeJsonSchema: req.query['includeJsonSchema'] !== 'false',
        });

        void recordDeveloperApiUsage({
          apiKey,
          endpoint: `/api/v1/forms-api/v1/templates/${code}/blueprint`,
          method: 'GET',
          templateCode: tpl.code,
          actionType: 'BLUEPRINT_FETCH',
          statusCode: 200,
          latencyMs: Date.now() - (req.devStartedAt ?? Date.now()),
        });

        res.json(blueprint);
      } catch (err) {
        res.status(500).json({error: err instanceof Error ? err.message : 'Failed to build form blueprint.'});
      }
    },
  );

  // 4c. Standalone Drop-In HTML5 + CSS Clinical Form
  router.get(
    '/api/v1/forms-api/v1/templates/:code/html',
    withSeed,
    requireDeveloperApiKey,
    async (req: DeveloperApiRequest, res) => {
      try {
        const apiKey = req.developerKey!;
        const code = String(req.params['code'] ?? '').trim();
        const [tpl] = await db
          .select()
          .from(documentTemplates)
          .where(eq(documentTemplates.code, code))
          .limit(1);
        if (!tpl) {
          res.status(404).json({error: `Template "${code}" not found.`});
          return;
        }
        const [brandingRow] = await db.select().from(hospitalBranding).limit(1);
        const html = buildStandaloneFormHtml({
          template: tpl as unknown as DocumentTemplate,
          origin: resolveOrigin(req),
          primaryLang: typeof req.query['lang'] === 'string' ? req.query['lang'] : 'en',
          secondaryLang: typeof req.query['secondaryLang'] === 'string' ? req.query['secondaryLang'] : undefined,
          theme: {
            hospitalName: typeof req.query['hospitalName'] === 'string' ? req.query['hospitalName'] : undefined,
            primaryColor: typeof req.query['primaryColor'] === 'string' ? req.query['primaryColor'] : undefined,
            accentColor: typeof req.query['accentColor'] === 'string' ? req.query['accentColor'] : undefined,
            hidePoweredBy: apiKey.whiteLabelEnabled && req.query['whiteLabel'] === 'true',
          },
          branding: (brandingRow as unknown as HospitalBranding) ?? DEFAULT_BRANDING,
        });

        void recordDeveloperApiUsage({
          apiKey,
          endpoint: `/api/v1/forms-api/v1/templates/${code}/html`,
          method: 'GET',
          templateCode: tpl.code,
          actionType: 'HTML_RENDER',
          statusCode: 200,
          latencyMs: Date.now() - (req.devStartedAt ?? Date.now()),
          isRenderUnit: true,
        });

        res.setHeader('Content-Type', 'text/html; charset=utf-8');
        res.send(html);
      } catch (err) {
        res.status(500).json({error: err instanceof Error ? err.message : 'Failed to render standalone HTML.'});
      }
    },
  );

  // 4d. Create Short-Lived Interactive Embed Session (EMR Backend -> Browser iframe)
  router.post(
    '/api/v1/forms-api/v1/embed-sessions',
    withSeed,
    requireDeveloperApiKey,
    async (req: DeveloperApiRequest, res) => {
      const parsed = z
        .object({
          templateCode: z.string().min(2).max(80),
          externalPatientRef: z.string().max(80).optional(),
          externalPatientName: z.string().max(140).optional(),
          externalEncounterRef: z.string().max(80).optional(),
          primaryLang: z.string().max(10).optional(),
          secondaryLang: z.string().max(10).optional(),
          theme: themeOverrideSchema,
          prefillData: z.record(z.string(), z.unknown()).optional(),
          callbackOrigin: z.string().max(240).optional(),
          webhookUrl: z.string().max(320).optional(),
          ttlMinutes: z.number().min(5).max(1440).optional(),
        })
        .safeParse(req.body);

      if (!parsed.success) {
        res.status(400).json({error: 'Invalid embed session request.', details: parsed.error.flatten()});
        return;
      }

      try {
        const apiKey = req.developerKey!;
        const session = await createEmbedSession({
          apiKey,
          ...parsed.data,
          origin: resolveOrigin(req),
        });

        void recordDeveloperApiUsage({
          apiKey,
          endpoint: '/api/v1/forms-api/v1/embed-sessions',
          method: 'POST',
          templateCode: parsed.data.templateCode,
          actionType: 'EMBED_CREATE',
          statusCode: 201,
          latencyMs: Date.now() - (req.devStartedAt ?? Date.now()),
        });

        res.status(201).json({session});
      } catch (err) {
        res.status(400).json({error: err instanceof Error ? err.message : 'Failed to create embed session.'});
      }
    },
  );

  // 4e. Headless Clinical Form Submission -> Verified Record + CDS + FHIR R4 + QR
  router.post(
    '/api/v1/forms-api/v1/submissions',
    withSeed,
    requireDeveloperApiKey,
    async (req: DeveloperApiRequest, res) => {
      const parsed = z
        .object({
          templateCode: z.string().min(2).max(80),
          patientName: z.string().max(140).optional(),
          patientMrn: z.string().max(80).optional(),
          patientDob: z.string().max(40).optional(),
          encounterNumber: z.string().max(80).optional(),
          authorName: z.string().max(140).optional(),
          formData: z.record(z.string(), z.unknown()),
          finalize: z.boolean().optional(),
          webhookUrl: z.string().max(320).optional(),
        })
        .safeParse(req.body);

      if (!parsed.success) {
        res.status(400).json({error: 'Invalid submission payload.', details: parsed.error.flatten()});
        return;
      }

      try {
        const apiKey = req.developerKey!;
        const submission = await createHeadlessApiSubmission({
          apiKey,
          organizationName: apiKey.organizationName,
          contactEmail: apiKey.contactEmail,
          ...parsed.data,
          origin: resolveOrigin(req),
        });

        void recordDeveloperApiUsage({
          apiKey,
          endpoint: '/api/v1/forms-api/v1/submissions',
          method: 'POST',
          templateCode: parsed.data.templateCode,
          actionType: 'SUBMISSION_CREATE',
          statusCode: 201,
          latencyMs: Date.now() - (req.devStartedAt ?? Date.now()),
          isRenderUnit: true,
        });

        res.status(201).json({submission});
      } catch (err) {
        res.status(400).json({error: err instanceof Error ? err.message : 'Failed to submit clinical document.'});
      }
    },
  );

  // ── 5. Public Embed Session Runtime Endpoints (for /embed/form/:token) ─────
  router.get('/api/v1/forms-api/v1/embed/:sessionToken', withSeed, async (req, res) => {
    try {
      const token = String(req.params['sessionToken'] ?? '').trim();
      const data = await getEmbedSessionByToken(token);
      if (!data) {
        res.status(404).json({error: 'Embed session not found or expired.'});
        return;
      }
      res.json(data);
    } catch (err) {
      res.status(500).json({error: err instanceof Error ? err.message : 'Unable to load embed session.'});
    }
  });

  router.post('/api/v1/forms-api/v1/embed/:sessionToken/submit', withSeed, async (req, res) => {
    const parsed = z
      .object({
        formData: z.record(z.string(), z.unknown()),
        authorName: z.string().max(140).optional(),
        finalize: z.boolean().optional(),
      })
      .safeParse(req.body);
    if (!parsed.success) {
      res.status(400).json({error: 'Invalid form submission data.'});
      return;
    }
    try {
      const token = String(req.params['sessionToken'] ?? '').trim();
      const submission = await submitEmbedSession({
        sessionToken: token,
        formData: parsed.data.formData,
        authorName: parsed.data.authorName,
        finalize: parsed.data.finalize,
        origin: resolveOrigin(req),
      });
      res.status(201).json({submission});
    } catch (err) {
      res.status(400).json({error: err instanceof Error ? err.message : 'Failed to submit embedded form.'});
    }
  });

  // ── 6. Authenticated Workspace Developer Console & Key Management ──────────
  router.get('/api/v1/developer/console', withSeed, requireAuth, async (_req: AuthRequest, res) => {
    try {
      const overview = await getDeveloperApiOverview();
      res.json({
        ...overview,
        plans: DEVELOPER_API_PLANS,
        monetizationPlaybook: API_MONETIZATION_PLAYBOOK,
      });
    } catch (err) {
      res.status(500).json({error: err instanceof Error ? err.message : 'Failed to load developer console.'});
    }
  });

  router.post('/api/v1/developer/keys', withSeed, requireAuth, async (req: AuthRequest, res) => {
    const parsed = z
      .object({
        organizationName: z.string().min(2).max(140),
        productName: z.string().max(140).optional(),
        contactEmail: z.string().email().max(160),
        planCode: z.enum(['SANDBOX', 'STARTER', 'GROWTH', 'ENTERPRISE_OEM']).default('STARTER'),
        environment: z.enum(['TEST', 'LIVE']).default('LIVE'),
        allowedOrigins: z.array(z.string().max(200)).max(12).optional(),
        webhookUrl: z.string().max(320).optional(),
        whiteLabelEnabled: z.boolean().optional(),
      })
      .safeParse(req.body);

    if (!parsed.success) {
      res.status(400).json({error: 'Invalid API key creation payload.', details: parsed.error.flatten()});
      return;
    }

    const userRole = String((req.user as {role?: string} | undefined)?.role || '').toUpperCase();
    if (parsed.data.planCode === 'ENTERPRISE_OEM' && userRole !== 'ADMIN' && userRole !== 'DIRECTOR') {
      res.status(403).json({error: 'Enterprise OEM keys require Hospital Admin or Director authorization.'});
      return;
    }

    try {
      const result = await createDeveloperApiKey({
        ...parsed.data,
        planCode: parsed.data.planCode as DeveloperPlanCode,
        createdByEmail: req.user?.email || 'admin@opeshealth.demo',
        actorName: req.user?.name || req.user?.email || 'Platform Admin',
      });
      res.status(201).json(result);
    } catch (err) {
      res.status(400).json({error: err instanceof Error ? err.message : 'Failed to mint API key.'});
    }
  });

  router.patch('/api/v1/developer/keys/:id', withSeed, requireAuth, async (req: AuthRequest, res) => {
    const id = Number(req.params['id']);
    if (!Number.isInteger(id) || id <= 0) {
      res.status(400).json({error: 'Invalid API key ID.'});
      return;
    }
    const parsed = z
      .object({
        status: z.enum(['ACTIVE', 'SUSPENDED', 'REVOKED']).optional(),
        planCode: z.enum(['SANDBOX', 'STARTER', 'GROWTH', 'ENTERPRISE_OEM']).optional(),
        whiteLabelEnabled: z.boolean().optional(),
        webhookUrl: z.string().max(320).optional(),
      })
      .safeParse(req.body);

    if (!parsed.success) {
      res.status(400).json({error: 'Invalid API key update payload.'});
      return;
    }

    try {
      const updated = await updateDeveloperApiKey({
        id,
        ...parsed.data,
        actorName: req.user?.name || req.user?.email || 'Platform Admin',
        actorEmail: req.user?.email || 'admin@opeshealth.demo',
      });
      res.json({key: updated});
    } catch (err) {
      res.status(400).json({error: err instanceof Error ? err.message : 'Failed to update API key.'});
    }
  });

  return router;
}
