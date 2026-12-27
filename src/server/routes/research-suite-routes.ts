import crypto from 'node:crypto';
import express, {type Response} from 'express';
import {eq} from 'drizzle-orm';
import {z} from 'zod';
import {db} from '../../db/index.ts';
import {
  clinicalStudySites,
  edcDataQueries,
  etmfArtifacts,
} from '../../db/schema.ts';
import {requireAuth, type AuthRequest} from '../../middleware/auth.ts';
import {
  DIA_TMF_ZONES,
  PART_11_SIGNATURE_MEANINGS,
  RESEARCH_SUITE_PLANS,
} from '../../shared/research-suite.ts';
import {RESEARCH_SUITE_TEMPLATES} from '../research-suite-templates.ts';
import {
  auditResearchCatalogIntegrity,
  autoProvisionMissingEtmfArtifacts,
  buildCdiscExport,
  buildStudyGapReportCsv,
  createClinicalStudy,
  enrollStudySubject,
  getStudyWorkspaceDetail,
  listStudiesWithMetrics,
  lockStudyDatabase,
  saveEdcCrfRecord,
  scanStudyGaps,
  transitionEdcCrfWorkflow,
} from '../research-suite-service.ts';

function blockReadOnlyInspector(req: AuthRequest, res: Response, next: express.NextFunction) {
  if (String(req.user?.role || '').toUpperCase() === 'REGULATORY_INSPECTOR') {
    res.status(403).json({
      error: 'Read-Only Regulatory Inspector accounts cannot create, modify, sign, or lock clinical trial records.',
    });
    return;
  }
  next();
}

function sha256Hex(payload: unknown): string {
  return crypto.createHash('sha256').update(JSON.stringify(payload)).digest('hex');
}

const createStudySchema = z.object({
  protocolId: z.string().min(3).max(48),
  title: z.string().min(5).max(240),
  shortTitle: z.string().max(100).optional(),
  phase: z.enum(['PHASE_I', 'PHASE_II', 'PHASE_III', 'PHASE_IV', 'OBSERVATIONAL', 'OUTBREAK_COHORT']).default('PHASE_III'),
  therapeuticArea: z.string().min(2).max(120).default('Infectious Disease'),
  sponsorName: z.string().min(2).max(160),
  registryId: z.string().max(80).optional(),
  targetEnrollment: z.number().int().min(5).max(500000).default(200),
  arms: z.array(z.string().min(1).max(120)).max(10).optional(),
  initialSiteName: z.string().max(160).optional(),
  initialSiteCountry: z.string().max(80).optional(),
  initialPiName: z.string().max(120).optional(),
});

const createSiteSchema = z.object({
  siteNumber: z.string().min(2).max(40),
  siteName: z.string().min(3).max(180),
  country: z.string().min(2).max(80).default('Cameroon'),
  principalInvestigator: z.string().min(2).max(120),
  irbApprovalNumber: z.string().max(80).optional(),
  irbExpiryDate: z.string().max(24).optional(),
  enrollmentTarget: z.number().int().min(1).max(100000).default(50),
});

const enrollSubjectSchema = z.object({
  siteId: z.number().int().positive(),
  subjectCode: z.string().min(3).max(48),
  linkedPatientMrn: z.string().max(64).optional(),
  initials: z.string().min(1).max(10),
  armName: z.string().min(1).max(140),
  consentVersion: z.string().min(1).max(60).default('ICF v1.0'),
});

const saveCrfSchema = z.object({
  siteId: z.number().int().positive(),
  subjectId: z.number().int().positive(),
  visitCode: z.string().min(1).max(40),
  visitLabel: z.string().max(120).default(''),
  templateCode: z.string().min(3).max(48),
  formData: z.record(z.string(), z.unknown()),
  status: z.enum(['IN_PROGRESS', 'COMPLETED']).default('COMPLETED'),
});

const crfWorkflowSchema = z.object({
  action: z.enum(['SDV_VERIFY', 'PI_SIGN', 'LOCK']),
  signatureMeaning: z.string().max(120).optional(),
});

const createQuerySchema = z.object({
  crfRecordId: z.number().int().positive().nullable().optional(),
  subjectCode: z.string().min(1).max(48),
  visitCode: z.string().max(40).default(''),
  templateCode: z.string().max(48).default(''),
  fieldKey: z.string().max(80).default(''),
  queryType: z.enum(['MANUAL', 'AUTO_RANGE', 'MISSING_REQUIRED', 'PROTOCOL_DEVIATION']).default('MANUAL'),
  severity: z.enum(['INFO', 'WARNING', 'CRITICAL']).default('WARNING'),
  questionText: z.string().min(5).max(1000),
});

const answerQuerySchema = z.object({
  action: z.enum(['ANSWER', 'CLOSE', 'REOPEN']),
  responseText: z.string().max(1000).optional(),
});

const createEtmfSchema = z.object({
  siteId: z.number().int().positive().nullable().optional(),
  zoneCode: z.string().min(2).max(4),
  sectionCode: z.string().max(16).default(''),
  artifactCode: z.string().min(3).max(24),
  artifactName: z.string().min(3).max(180),
  level: z.enum(['TRIAL', 'COUNTRY', 'SITE']).default('TRIAL'),
  templateCode: z.string().max(48).default(''),
  versionLabel: z.string().max(32).default('v1.0'),
  status: z.enum(['EXPECTED', 'DRAFT', 'IN_QC', 'APPROVED', 'SUPERSEDED', 'EXPIRED']).default('IN_QC'),
  effectiveDate: z.string().max(24).default(''),
  expiryDate: z.string().max(24).default(''),
  fileReference: z.string().max(240).default(''),
  notes: z.string().max(1000).default(''),
  inspectionCritical: z.boolean().default(true),
});

const updateEtmfSchema = z.object({
  status: z.enum(['EXPECTED', 'DRAFT', 'IN_QC', 'APPROVED', 'SUPERSEDED', 'EXPIRED']).optional(),
  versionLabel: z.string().max(32).optional(),
  effectiveDate: z.string().max(24).optional(),
  expiryDate: z.string().max(24).optional(),
  fileReference: z.string().max(240).optional(),
  notes: z.string().max(1000).optional(),
  signatureMeaning: z.string().max(120).optional(),
  qcApprove: z.boolean().optional(),
});

export function createResearchSuiteRouter(withSeed: express.RequestHandler): express.Router {
  const router = express.Router();

  // ── 1. Public Overview (for /research-suite & /pricing) ───────────────────
  router.get('/api/v1/research/public/overview', (_req, res) => {
    const edcForms = RESEARCH_SUITE_TEMPLATES.filter((t) => t.departmentCode === 'EDC');
    const etmfForms = RESEARCH_SUITE_TEMPLATES.filter((t) => t.departmentCode === 'ETMF');
    res.json({
      diaZones: DIA_TMF_ZONES,
      part11SignatureMeanings: PART_11_SIGNATURE_MEANINGS,
      plans: RESEARCH_SUITE_PLANS,
      counts: {
        totalResearchForms: RESEARCH_SUITE_TEMPLATES.length,
        edcFormsCount: edcForms.length,
        etmfFormsCount: etmfForms.length,
        diaZonesCount: DIA_TMF_ZONES.length,
      },
      edcForms: edcForms.map((t) => ({
        code: t.code,
        title: t.title,
        category: t.category,
        description: t.description,
      })),
      etmfForms: etmfForms.map((t) => ({
        code: t.code,
        title: t.title,
        category: t.category,
        description: t.description,
      })),
    });
  });

  // ── 2. List Studies & Summary KPIs ────────────────────────────────────────
  router.get('/api/v1/research/studies', withSeed, requireAuth, async (_req, res: Response) => {
    try {
      const studies = await listStudiesWithMetrics();
      res.json({
        studies,
        diaZones: DIA_TMF_ZONES,
        part11SignatureMeanings: PART_11_SIGNATURE_MEANINGS,
      });
    } catch (err) {
      res.status(500).json({error: err instanceof Error ? err.message : 'Unable to load studies'});
    }
  });

  // ── 3. Create Clinical Study ──────────────────────────────────────────────
  router.post('/api/v1/research/studies', withSeed, requireAuth, blockReadOnlyInspector, async (req: AuthRequest, res: Response) => {
    const parsed = createStudySchema.safeParse(req.body);
    if (!parsed.success) {
      res.status(400).json({error: 'Invalid study parameters', issues: parsed.error.issues});
      return;
    }
    try {
      const study = await createClinicalStudy({
        ...parsed.data,
        actorName: req.user?.displayName || req.user?.email || 'Investigator',
        actorEmail: req.user?.email || '',
      });
      res.status(201).json({study});
    } catch (err) {
      res.status(400).json({error: err instanceof Error ? err.message : 'Unable to create study'});
    }
  });

  // ── 4. Full Study Workspace Detail (EDC Matrix + Queries + eTMF Binder) ───
  router.get('/api/v1/research/studies/:studyId', withSeed, requireAuth, async (req, res: Response) => {
    const studyId = Number(req.params['studyId']);
    if (!Number.isInteger(studyId) || studyId <= 0) {
      res.status(400).json({error: 'Invalid study ID'});
      return;
    }
    try {
      const detail = await getStudyWorkspaceDetail(studyId);
      if (!detail) {
        res.status(404).json({error: 'Clinical study not found'});
        return;
      }
      res.json({
        ...detail,
        diaZones: DIA_TMF_ZONES,
        part11SignatureMeanings: PART_11_SIGNATURE_MEANINGS,
      });
    } catch (err) {
      res.status(500).json({error: err instanceof Error ? err.message : 'Unable to load study detail'});
    }
  });

  // ── 5. Add Clinical Trial Site ────────────────────────────────────────────
  router.post('/api/v1/research/studies/:studyId/sites', withSeed, requireAuth, blockReadOnlyInspector, async (req: AuthRequest, res: Response) => {
    const studyId = Number(req.params['studyId']);
    const parsed = createSiteSchema.safeParse(req.body);
    if (!Number.isInteger(studyId) || studyId <= 0 || !parsed.success) {
      res.status(400).json({error: 'Invalid trial site data'});
      return;
    }
    try {
      const [site] = await db
        .insert(clinicalStudySites)
        .values({
          studyId,
          siteNumber: parsed.data.siteNumber.trim().toUpperCase(),
          siteName: parsed.data.siteName.trim(),
          country: parsed.data.country.trim(),
          principalInvestigator: parsed.data.principalInvestigator.trim(),
          irbApprovalNumber: parsed.data.irbApprovalNumber?.trim() || '',
          irbExpiryDate: parsed.data.irbExpiryDate?.trim() || '',
          enrollmentTarget: parsed.data.enrollmentTarget,
          status: 'ENROLLING',
        })
        .returning();
      if (site) {
        const siteArtifacts: Array<typeof etmfArtifacts.$inferInsert> = [];
        for (const zone of DIA_TMF_ZONES) {
          for (const art of zone.coreArtifacts) {
            if (art.level === 'SITE') {
              siteArtifacts.push({
                studyId,
                siteId: site.id,
                zoneCode: zone.code,
                sectionCode: art.sectionCode,
                artifactCode: art.artifactCode,
                artifactName: art.name,
                level: 'SITE',
                templateCode: art.templateCode,
                versionLabel: 'v1.0',
                status: 'EXPECTED',
                inspectionCritical: art.inspectionCritical,
                createdByEmail: req.user?.email || '',
              });
            }
          }
        }
        if (siteArtifacts.length > 0) {
          await db.insert(etmfArtifacts).values(siteArtifacts);
        }
      }
      res.status(201).json({site});
    } catch (err) {
      res.status(400).json({error: err instanceof Error ? err.message : 'Unable to create site'});
    }
  });

  // ── 6. Enroll & Randomize Subject (with optional Hospital eSource MRN) ────
  router.post('/api/v1/research/studies/:studyId/subjects', withSeed, requireAuth, blockReadOnlyInspector, async (req: AuthRequest, res: Response) => {
    const studyId = Number(req.params['studyId']);
    const parsed = enrollSubjectSchema.safeParse(req.body);
    if (!Number.isInteger(studyId) || studyId <= 0 || !parsed.success) {
      res.status(400).json({error: 'Invalid subject enrollment payload'});
      return;
    }
    try {
      const subject = await enrollStudySubject({
        studyId,
        ...parsed.data,
        actorName: req.user?.displayName || req.user?.email || 'Coordinator',
        actorEmail: req.user?.email || '',
      });
      res.status(201).json({subject});
    } catch (err) {
      res.status(400).json({error: err instanceof Error ? err.message : 'Unable to enroll subject'});
    }
  });

  // ── 7. Save eCRF Record (runs automated edit checks) ──────────────────────
  router.post('/api/v1/research/studies/:studyId/crfs', withSeed, requireAuth, blockReadOnlyInspector, async (req: AuthRequest, res: Response) => {
    const studyId = Number(req.params['studyId']);
    const parsed = saveCrfSchema.safeParse(req.body);
    if (!Number.isInteger(studyId) || studyId <= 0 || !parsed.success) {
      res.status(400).json({error: 'Invalid eCRF payload'});
      return;
    }
    try {
      const result = await saveEdcCrfRecord({
        studyId,
        ...parsed.data,
        actorName: req.user?.displayName || req.user?.email || 'Researcher',
        actorEmail: req.user?.email || '',
      });
      res.json(result);
    } catch (err) {
      res.status(400).json({error: err instanceof Error ? err.message : 'Unable to save eCRF'});
    }
  });

  // ── 8. eCRF Workflow: SDV Verify / 21 CFR Part 11 PI Sign / Lock ──────────
  router.post('/api/v1/research/crfs/:crfId/transition', withSeed, requireAuth, blockReadOnlyInspector, async (req: AuthRequest, res: Response) => {
    const crfId = Number(req.params['crfId']);
    const parsed = crfWorkflowSchema.safeParse(req.body);
    if (!Number.isInteger(crfId) || crfId <= 0 || !parsed.success) {
      res.status(400).json({error: 'Invalid workflow transition'});
      return;
    }
    try {
      const updated = await transitionEdcCrfWorkflow({
        crfId,
        action: parsed.data.action,
        signatureMeaning: parsed.data.signatureMeaning,
        actorName: req.user?.displayName || req.user?.email || 'Investigator',
        actorEmail: req.user?.email || '',
      });
      res.json({record: updated});
    } catch (err) {
      res.status(400).json({error: err instanceof Error ? err.message : 'Transition failed'});
    }
  });

  // ── 9. Open Manual Data Query ─────────────────────────────────────────────
  router.post('/api/v1/research/studies/:studyId/queries', withSeed, requireAuth, blockReadOnlyInspector, async (req: AuthRequest, res: Response) => {
    const studyId = Number(req.params['studyId']);
    const parsed = createQuerySchema.safeParse(req.body);
    if (!Number.isInteger(studyId) || studyId <= 0 || !parsed.success) {
      res.status(400).json({error: 'Invalid data query payload'});
      return;
    }
    try {
      const [query] = await db
        .insert(edcDataQueries)
        .values({
          studyId,
          crfRecordId: parsed.data.crfRecordId ?? null,
          subjectCode: parsed.data.subjectCode.trim(),
          visitCode: parsed.data.visitCode.trim(),
          templateCode: parsed.data.templateCode.trim(),
          fieldKey: parsed.data.fieldKey.trim(),
          queryType: parsed.data.queryType,
          severity: parsed.data.severity,
          status: 'OPEN',
          questionText: parsed.data.questionText.trim(),
          openedBy: req.user?.displayName || req.user?.email || 'CRA Monitor',
        })
        .returning();
      res.status(201).json({query});
    } catch (err) {
      res.status(400).json({error: err instanceof Error ? err.message : 'Unable to open query'});
    }
  });

  // ── 10. Answer / Close / Reopen Data Query ────────────────────────────────
  router.patch('/api/v1/research/queries/:queryId', withSeed, requireAuth, blockReadOnlyInspector, async (req: AuthRequest, res: Response) => {
    const queryId = Number(req.params['queryId']);
    const parsed = answerQuerySchema.safeParse(req.body);
    if (!Number.isInteger(queryId) || queryId <= 0 || !parsed.success) {
      res.status(400).json({error: 'Invalid query update'});
      return;
    }
    const actor = req.user?.displayName || req.user?.email || 'Researcher';
    const now = new Date();
    let patch: Partial<typeof edcDataQueries.$inferInsert> = {};
    if (parsed.data.action === 'ANSWER') {
      patch = {
        status: 'ANSWERED',
        responseText: parsed.data.responseText?.trim() || '',
        answeredBy: actor,
        answeredAt: now,
      };
    } else if (parsed.data.action === 'CLOSE') {
      patch = {
        status: 'CLOSED',
        closedBy: actor,
        closedAt: now,
      };
    } else {
      patch = {status: 'OPEN'};
    }

    const [updated] = await db
      .update(edcDataQueries)
      .set(patch)
      .where(eq(edcDataQueries.id, queryId))
      .returning();
    if (!updated) {
      res.status(404).json({error: 'Query not found'});
      return;
    }
    res.json({query: updated});
  });

  // ── 11. File New eTMF Artifact (DIA Reference Model) ──────────────────────
  router.post('/api/v1/research/studies/:studyId/etmf', withSeed, requireAuth, blockReadOnlyInspector, async (req: AuthRequest, res: Response) => {
    const studyId = Number(req.params['studyId']);
    const parsed = createEtmfSchema.safeParse(req.body);
    if (!Number.isInteger(studyId) || studyId <= 0 || !parsed.success) {
      res.status(400).json({error: 'Invalid eTMF artifact payload'});
      return;
    }
    try {
      const contentHash = sha256Hex({studyId, ...parsed.data, ts: Date.now()});
      const [artifact] = await db
        .insert(etmfArtifacts)
        .values({
          studyId,
          siteId: parsed.data.siteId ?? null,
          zoneCode: parsed.data.zoneCode,
          sectionCode: parsed.data.sectionCode,
          artifactCode: parsed.data.artifactCode,
          artifactName: parsed.data.artifactName,
          level: parsed.data.level,
          templateCode: parsed.data.templateCode,
          versionLabel: parsed.data.versionLabel,
          status: parsed.data.status,
          effectiveDate: parsed.data.effectiveDate,
          expiryDate: parsed.data.expiryDate,
          fileReference: parsed.data.fileReference,
          notes: parsed.data.notes,
          contentHash,
          inspectionCritical: parsed.data.inspectionCritical,
          createdByEmail: req.user?.email || '',
        })
        .returning();
      res.status(201).json({artifact});
    } catch (err) {
      res.status(400).json({error: err instanceof Error ? err.message : 'Unable to file eTMF artifact'});
    }
  });

  // ── 12. Update / QC Approve / 21 CFR Part 11 Sign eTMF Artifact ───────────
  router.patch('/api/v1/research/etmf/:artifactId', withSeed, requireAuth, blockReadOnlyInspector, async (req: AuthRequest, res: Response) => {
    const artifactId = Number(req.params['artifactId']);
    const parsed = updateEtmfSchema.safeParse(req.body);
    if (!Number.isInteger(artifactId) || artifactId <= 0 || !parsed.success) {
      res.status(400).json({error: 'Invalid eTMF update'});
      return;
    }
    const actor = req.user?.displayName || req.user?.email || 'QA Reviewer';
    const now = new Date();
    const patch: Partial<typeof etmfArtifacts.$inferInsert> = {
      updatedAt: now,
    };
    if (parsed.data.status) patch.status = parsed.data.status;
    if (parsed.data.versionLabel !== undefined) patch.versionLabel = parsed.data.versionLabel;
    if (parsed.data.effectiveDate !== undefined) patch.effectiveDate = parsed.data.effectiveDate;
    if (parsed.data.expiryDate !== undefined) patch.expiryDate = parsed.data.expiryDate;
    if (parsed.data.fileReference !== undefined) patch.fileReference = parsed.data.fileReference;
    if (parsed.data.notes !== undefined) patch.notes = parsed.data.notes;
    if (parsed.data.qcApprove || parsed.data.status === 'APPROVED') {
      patch.status = 'APPROVED';
      patch.qcReviewerName = actor;
      patch.qcReviewedAt = now;
      patch.signedByName = actor;
      patch.signatureMeaning = parsed.data.signatureMeaning || 'QUALITY_REVIEW';
      patch.signedAt = now;
      patch.contentHash = sha256Hex({artifactId, actor, ts: now.toISOString()});
    }

    const [updated] = await db
      .update(etmfArtifacts)
      .set(patch)
      .where(eq(etmfArtifacts.id, artifactId))
      .returning();
    if (!updated) {
      res.status(404).json({error: 'eTMF artifact not found'});
      return;
    }
    res.json({artifact: updated});
  });

  // ── 13. Study Database Hard-Lock ──────────────────────────────────────────
  router.post('/api/v1/research/studies/:studyId/lock-database', withSeed, requireAuth, blockReadOnlyInspector, async (req: AuthRequest, res: Response) => {
    const studyId = Number(req.params['studyId']);
    if (!Number.isInteger(studyId) || studyId <= 0) {
      res.status(400).json({error: 'Invalid study ID'});
      return;
    }
    try {
      const updated = await lockStudyDatabase({
        studyId,
        actorName: req.user?.displayName || req.user?.email || 'Data Manager',
        actorEmail: req.user?.email || '',
      });
      res.json({study: updated});
    } catch (err) {
      res.status(400).json({error: err instanceof Error ? err.message : 'Unable to lock database'});
    }
  });

  // ── 14. CDISC ODM 1.3.2 XML & SDTM CSV Export ─────────────────────────────
  router.get('/api/v1/research/studies/:studyId/export', withSeed, requireAuth, async (req, res: Response) => {
    const studyId = Number(req.params['studyId']);
    const format = String(req.query['format'] || 'SDTM_CSV').toUpperCase() === 'ODM_XML' ? 'ODM_XML' : 'SDTM_CSV';
    if (!Number.isInteger(studyId) || studyId <= 0) {
      res.status(400).json({error: 'Invalid study ID'});
      return;
    }
    try {
      const out = await buildCdiscExport(studyId, format);
      if (!out) {
        res.status(404).json({error: 'Study not found'});
        return;
      }
      res.setHeader('Content-Type', out.mimeType);
      res.setHeader('Content-Disposition', `attachment; filename="${out.filename}"`);
      res.send(out.content);
    } catch (err) {
      res.status(500).json({error: err instanceof Error ? err.message : 'Export failed'});
    }
  });

  // ── 15. Live Study Gap Scanner (Missing eTMF Docs, Missing eCRFs & Missing Fields) ─
  router.get('/api/v1/research/studies/:studyId/gap-scan', withSeed, requireAuth, async (req, res: Response) => {
    const studyId = Number(req.params['studyId']);
    if (!Number.isInteger(studyId) || studyId <= 0) {
      res.status(400).json({error: 'Invalid study ID'});
      return;
    }
    try {
      const scan = await scanStudyGaps(studyId);
      if (!scan) {
        res.status(404).json({error: 'Clinical study not found'});
        return;
      }
      res.json(scan);
    } catch (err) {
      res.status(500).json({error: err instanceof Error ? err.message : 'Gap scan failed'});
    }
  });

  // ── 16. Export Inspection Gap Audit CSV Report ────────────────────────────
  router.get('/api/v1/research/studies/:studyId/gap-scan/export', withSeed, requireAuth, async (req, res: Response) => {
    const studyId = Number(req.params['studyId']);
    if (!Number.isInteger(studyId) || studyId <= 0) {
      res.status(400).json({error: 'Invalid study ID'});
      return;
    }
    try {
      const out = await buildStudyGapReportCsv(studyId);
      if (!out) {
        res.status(404).json({error: 'Clinical study not found'});
        return;
      }
      res.setHeader('Content-Type', out.mimeType);
      res.setHeader('Content-Disposition', `attachment; filename="${out.filename}"`);
      res.send(out.content);
    } catch (err) {
      res.status(500).json({error: err instanceof Error ? err.message : 'Gap report export failed'});
    }
  });

  // ── 16b. 1-Click Auto-Provision Missing eTMF Artifacts ────────────────────
  router.post(
    '/api/v1/research/studies/:studyId/gap-scan/auto-fill-etmf',
    withSeed,
    requireAuth,
    blockReadOnlyInspector,
    async (req: AuthRequest, res: Response) => {
      const studyId = Number(req.params['studyId']);
      if (!Number.isInteger(studyId) || studyId <= 0) {
        res.status(400).json({error: 'Invalid study ID'});
        return;
      }
      try {
        const result = await autoProvisionMissingEtmfArtifacts({
          studyId,
          actorName: req.user?.displayName || req.user?.email || 'CRA Monitor',
          actorEmail: req.user?.email || '',
        });
        res.json(result);
      } catch (err) {
        res.status(400).json({error: err instanceof Error ? err.message : 'Auto-provision failed'});
      }
    },
  );

  // ── 17. Catalog & Schema Completeness Audit (All 88 EDC & eTMF Forms) ─────
  router.get('/api/v1/research/catalog-gap-audit', withSeed, requireAuth, (_req, res: Response) => {
    res.json(auditResearchCatalogIntegrity());
  });

  return router;
}
