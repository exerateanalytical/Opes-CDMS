import express from 'express';
import {z} from 'zod';
import {requireAuth, type AuthRequest} from '../../middleware/auth.ts';
import {evaluateFullClinicalCds} from '../../shared/clinical-cds.ts';
import {isAdminRole} from '../../shared/permissions.ts';
import {generateThermalLabel} from '../../shared/zpl-labels.ts';
import {
  acknowledgeCriticalValueAlert,
  buildDhis2IdsrAggregate,
  buildFhirR4CapabilityStatement,
  buildSmartConfiguration,
  createDicomStudyLink,
  deleteDicomStudyLink,
  ingestFhirR4Bundle,
  listCriticalValueAlerts,
  listDicomStudyLinks,
  searchFhirDocumentReferences,
  searchFhirPatients,
  searchTerminology,
  syncCriticalAlertsForDocument,
} from '../clinical-cds-interop.ts';
import {getKmsAndRlsDiagnostics, rotateTenantDek} from '../crypto-kms.ts';
import {enqueueBackgroundJob, listBackgroundJobs, processPendingJobBatch, retryBackgroundJob} from '../job-queue.ts';
import {
  adjudicateRcmClaim,
  createRcmInvoice,
  exportPatientPortalDocument,
  getPatientPortalDashboard,
  getRcmSummary,
  listRcmClaims,
  listRcmInvoices,
  recordRcmInvoicePayment,
  requestPatientPortalOtp,
  submitRcmClaim,
  verifyPatientPortalOtp,
  verifyPatientPortalToken,
} from '../patient-portal-rcm.ts';
import {getHospitalBranding, upsertUser} from '../repository.ts';
import {
  closeCashierShift,
  listCashierShiftsWithDailySummary,
  openCashierShift,
  recordCashierShiftTransaction,
} from '../cashier-shifts.ts';
import {
  exchangeOidcAuthorizationCode,
  issueSessionForSsoIdentity,
  listPublicSsoProviders,
  startSsoAuthFlow,
  validateSamlAssertionXml,
} from '../sso-runtime.ts';
import {getCurrentTenantId} from '../tenant-context.ts';

function resolveOrigin(req: express.Request): string {
  const configured = (process.env['APP_URL'] || '').trim().replace(/\/+$/, '');
  if (configured && /^https?:\/\//i.test(configured)) return configured;
  const proto = String(req.headers['x-forwarded-proto'] || req.protocol || 'https').split(',')[0]?.trim() || 'https';
  const host = String(req.headers['x-forwarded-host'] || req.headers.host || 'localhost:3000').split(',')[0]?.trim() || 'localhost:3000';
  return `${proto}://${host}`;
}

async function resolveActor(req: AuthRequest) {
  const u = await upsertUser(req.user!.uid, req.user!.email ?? '', req.user!.name ?? undefined);
  return {uid: u.uid, email: u.email, name: u.displayName || u.email, role: u.role};
}

export function createIndustryLeaderRouter(withSeed: express.RequestHandler): express.Router {
  const router = express.Router();

  // ═══════════════════════════════════════════════════════════════════════════
  // 1. CLINICAL TERMINOLOGY (ICD-10, LOINC, SNOMED CT, RxNorm)
  // ═══════════════════════════════════════════════════════════════════════════
  router.get('/api/v1/terminology/search', withSeed, async (req, res) => {
    try {
      const q = String(req.query['q'] ?? '');
      const system = String(req.query['system'] ?? '');
      const idsrOnly = req.query['idsrOnly'] === 'true' || req.query['idsrOnly'] === '1';
      const limit = Number(req.query['limit'] ?? 30);
      const items = await searchTerminology({q, system, idsrOnly, limit: Number.isFinite(limit) ? limit : 30});
      res.json({items});
    } catch (err) {
      res.status(500).json({error: err instanceof Error ? err.message : 'Terminology lookup failed.'});
    }
  });

  // ═══════════════════════════════════════════════════════════════════════════
  // 2. CLINICAL DECISION SUPPORT (CDS) & CRITICAL VALUE READ-BACK
  // ═══════════════════════════════════════════════════════════════════════════
  router.post('/api/v1/cds/evaluate', withSeed, requireAuth, async (req: AuthRequest, res) => {
    const parsed = z
      .object({
        formData: z.record(z.string(), z.unknown()),
        linkedPatientAllergies: z.string().optional(),
        patientDob: z.string().optional(),
      })
      .safeParse(req.body);
    if (!parsed.success) {
      res.status(400).json({error: 'Invalid CDS payload.'});
      return;
    }
    const evaluation = evaluateFullClinicalCds(parsed.data);
    res.json({evaluation});
  });

  router.get('/api/v1/cds/critical-alerts', withSeed, requireAuth, async (req, res) => {
    try {
      const status = typeof req.query['status'] === 'string' ? req.query['status'] : undefined;
      const alerts = await listCriticalValueAlerts(status);
      res.json({alerts});
    } catch (err) {
      res.status(500).json({error: err instanceof Error ? err.message : 'Failed to list critical alerts.'});
    }
  });

  router.post('/api/v1/cds/critical-alerts', withSeed, requireAuth, async (req: AuthRequest, res) => {
    const parsed = z
      .object({
        documentId: z.number().int().positive(),
        documentUid: z.string().min(2).max(64),
        patientMrn: z.string().max(64).default(''),
        patientName: z.string().max(160).default(''),
        patientDob: z.string().max(32).optional(),
        allergies: z.string().max(300).optional(),
        formData: z.record(z.string(), z.unknown()),
      })
      .safeParse(req.body);
    if (!parsed.success) {
      res.status(400).json({error: 'Invalid critical value scan request.'});
      return;
    }
    try {
      const actor = await resolveActor(req);
      const out = await syncCriticalAlertsForDocument({...parsed.data, actorEmail: actor.email});
      res.json(out);
    } catch (err) {
      res.status(500).json({error: err instanceof Error ? err.message : 'Critical alert evaluation failed.'});
    }
  });

  router.post('/api/v1/cds/critical-alerts/:id/acknowledge', withSeed, requireAuth, async (req: AuthRequest, res) => {
    const id = Number(req.params['id']);
    const parsed = z
      .object({
        readBackNote: z.string().min(3).max(500),
        actionTaken: z.string().min(3).max(500),
      })
      .safeParse(req.body);
    if (!Number.isInteger(id) || id <= 0 || !parsed.success) {
      res.status(400).json({error: 'Read-back verification note and clinical action are required.'});
      return;
    }
    try {
      const actor = await resolveActor(req);
      const alert = await acknowledgeCriticalValueAlert({
        id,
        readBackNote: parsed.data.readBackNote,
        actionTaken: parsed.data.actionTaken,
        actorName: actor.name,
        actorEmail: actor.email,
      });
      res.json({alert});
    } catch (err) {
      res.status(400).json({error: err instanceof Error ? err.message : 'Acknowledge failed.'});
    }
  });

  // ═══════════════════════════════════════════════════════════════════════════
  // 3. DICOMweb / PACS IMAGING STUDY LINKAGE
  // ═══════════════════════════════════════════════════════════════════════════
  router.get('/api/v1/imaging/studies', withSeed, requireAuth, async (req, res) => {
    try {
      const docIdRaw = Number(req.query['documentId']);
      const patientMrn = typeof req.query['patientMrn'] === 'string' ? req.query['patientMrn'] : undefined;
      const studies = await listDicomStudyLinks({
        documentId: Number.isInteger(docIdRaw) && docIdRaw > 0 ? docIdRaw : undefined,
        patientMrn,
      });
      res.json({studies});
    } catch (err) {
      res.status(500).json({error: err instanceof Error ? err.message : 'Unable to load DICOM studies.'});
    }
  });

  router.post('/api/v1/imaging/studies', withSeed, requireAuth, async (req: AuthRequest, res) => {
    const parsed = z
      .object({
        documentId: z.number().int().positive().optional(),
        patientMrn: z.string().max(64).optional(),
        patientName: z.string().max(160).optional(),
        modality: z.enum(['CR', 'CT', 'MR', 'US', 'DX', 'MG', 'XA']),
        studyInstanceUid: z.string().min(4).max(128),
        accessionNumber: z.string().max(64).optional(),
        seriesCount: z.number().int().min(1).max(200).optional(),
        instanceCount: z.number().int().min(1).max(5000).optional(),
        dicomwebUrl: z.string().max(500).optional(),
        viewerLaunchUrl: z.string().max(500).optional(),
        studyDescription: z.string().max(300).optional(),
        radiologistFindings: z.string().max(2000).optional(),
        studyDate: z.string().max(32).optional(),
      })
      .safeParse(req.body);
    if (!parsed.success) {
      res.status(400).json({error: 'Invalid DICOM study link payload.'});
      return;
    }
    try {
      const actor = await resolveActor(req);
      const study = await createDicomStudyLink({
        ...parsed.data,
        actorEmail: actor.email,
        actorName: actor.name,
      });
      res.status(201).json({study});
    } catch (err) {
      res.status(400).json({error: err instanceof Error ? err.message : 'Failed to link DICOM study.'});
    }
  });

  router.delete('/api/v1/imaging/studies/:id', withSeed, requireAuth, async (req, res) => {
    const id = Number(req.params['id']);
    if (!Number.isInteger(id) || id <= 0) {
      res.status(400).json({error: 'Invalid study ID.'});
      return;
    }
    const ok = await deleteDicomStudyLink(id);
    if (!ok) {
      res.status(404).json({error: 'DICOM study link not found.'});
      return;
    }
    res.json({deleted: true});
  });

  // ═══════════════════════════════════════════════════════════════════════════
  // 4. BIDIRECTIONAL FHIR R4 REST API + SMART ON FHIR + DHIS2 IDSR EXPORT
  // ═══════════════════════════════════════════════════════════════════════════
  router.get('/.well-known/smart-configuration', (req, res) => {
    res.json(buildSmartConfiguration(resolveOrigin(req)));
  });

  router.get('/api/v1/fhir/r4/metadata', (req, res) => {
    res.type('application/fhir+json').json(buildFhirR4CapabilityStatement(resolveOrigin(req)));
  });

  router.get('/api/v1/fhir/r4/Patient', withSeed, requireAuth, async (req, res) => {
    const identifier = typeof req.query['identifier'] === 'string' ? req.query['identifier'] : undefined;
    const name = typeof req.query['name'] === 'string' ? req.query['name'] : undefined;
    const bundle = await searchFhirPatients({identifier, name});
    res.type('application/fhir+json').json(bundle);
  });

  router.get('/api/v1/fhir/r4/DocumentReference', withSeed, requireAuth, async (req, res) => {
    const patient = typeof req.query['patient'] === 'string' ? req.query['patient'] : undefined;
    const status = typeof req.query['status'] === 'string' ? req.query['status'] : undefined;
    const bundle = await searchFhirDocumentReferences({patientMrn: patient, status});
    res.type('application/fhir+json').json(bundle);
  });

  router.post(['/api/v1/fhir/r4/Bundle', '/api/v1/fhir/bundle'], withSeed, requireAuth, async (req: AuthRequest, res) => {
    if (!req.body || typeof req.body !== 'object') {
      res.status(400).json({error: 'JSON FHIR Bundle required.'});
      return;
    }
    try {
      const actor = await resolveActor(req);
      const outcome = await ingestFhirR4Bundle({
        bundle: req.body as Record<string, unknown>,
        actorName: actor.name,
        actorEmail: actor.email,
      });
      res.status(201).type('application/fhir+json').json({
        resourceType: 'OperationOutcome',
        issue: [
          {
            severity: 'information',
            code: 'informational',
            diagnostics: `Processed ${outcome.patientsUpserted} patient(s), ${outcome.observationsParsed} observation(s), ${outcome.conditionsParsed} condition(s).`,
          },
        ],
        ...outcome,
      });
    } catch (err) {
      res.status(400).json({error: err instanceof Error ? err.message : 'FHIR Bundle ingestion failed.'});
    }
  });

  router.get('/api/v1/idsr/dhis2-aggregate', withSeed, requireAuth, async (req, res) => {
    try {
      const period = typeof req.query['period'] === 'string' ? req.query['period'] : undefined;
      const payload = await buildDhis2IdsrAggregate(period);
      res.json(payload);
    } catch (err) {
      res.status(500).json({error: err instanceof Error ? err.message : 'DHIS2 aggregate export failed.'});
    }
  });

  // ═══════════════════════════════════════════════════════════════════════════
  // 5. KMS / PHI ENVELOPE ENCRYPTION & POSTGRES RLS DIAGNOSTICS
  // ═══════════════════════════════════════════════════════════════════════════
  router.get('/api/v1/enterprise/kms/diagnostics', withSeed, requireAuth, async (req: AuthRequest, res) => {
    const actor = await resolveActor(req);
    if (!isAdminRole(actor.role)) {
      res.status(403).json({error: 'Admin role required for KMS key diagnostics.'});
      return;
    }
    const diag = await getKmsAndRlsDiagnostics();
    res.json(diag);
  });

  router.post('/api/v1/enterprise/kms/rotate', withSeed, requireAuth, async (req: AuthRequest, res) => {
    const actor = await resolveActor(req);
    if (!isAdminRole(actor.role)) {
      res.status(403).json({error: 'Admin role required to rotate tenant encryption keys.'});
      return;
    }
    const rotated = await rotateTenantDek({
      tenantId: getCurrentTenantId(),
      actorName: actor.name,
      actorEmail: actor.email,
    });
    res.json({rotated});
  });

  // ═══════════════════════════════════════════════════════════════════════════
  // 6. LIVE OIDC (PKCE) & SAML 2.0 ENTERPRISE SSO EXECUTION
  // ═══════════════════════════════════════════════════════════════════════════
  router.get('/api/v1/auth/sso/providers/public', withSeed, async (_req, res) => {
    try {
      const providers = await listPublicSsoProviders();
      res.json({providers});
    } catch (err) {
      res.status(500).json({error: err instanceof Error ? err.message : 'Unable to load SSO providers.'});
    }
  });

  router.get('/api/v1/auth/sso/:code/start', withSeed, async (req, res) => {
    try {
      const code = String(req.params['code'] ?? '');
      const origin = resolveOrigin(req);
      const callbackUrl = `${origin}/api/v1/auth/sso/${encodeURIComponent(code)}/callback`;
      const result = await startSsoAuthFlow({
        providerCode: code,
        callbackUrl,
        redirectTo: typeof req.query['redirectTo'] === 'string' ? req.query['redirectTo'] : '/',
      });
      res.json(result);
    } catch (err) {
      res.status(400).json({error: err instanceof Error ? err.message : 'Unable to start SSO flow.'});
    }
  });

  router.get('/api/v1/auth/sso/:code/callback', withSeed, async (req, res) => {
    const code = typeof req.query['code'] === 'string' ? req.query['code'] : '';
    const state = typeof req.query['state'] === 'string' ? req.query['state'] : '';
    const errParam = typeof req.query['error'] === 'string' ? req.query['error'] : '';
    if (errParam) {
      res.redirect(`/login?sso_error=${encodeURIComponent(errParam)}`);
      return;
    }
    if (!code || !state) {
      res.redirect('/login?sso_error=missing_oidc_parameters');
      return;
    }
    try {
      const providerCode = String(req.params['code'] ?? '');
      const origin = resolveOrigin(req);
      const redirectUri = `${origin}/api/v1/auth/sso/${encodeURIComponent(providerCode)}/callback`;
      const session = await exchangeOidcAuthorizationCode({
        providerCode,
        code,
        state,
        redirectUri,
        ipAddress: req.ip,
        userAgent: String(req.headers['user-agent'] || ''),
      });
      if (session.mfaRequired) {
        res.redirect(`/login?sso_error=${encodeURIComponent('Multi-factor authentication is required for this account.')}`);
        return;
      }
      res.redirect(`/?sso_token=${encodeURIComponent(session.token)}`);
    } catch (err) {
      const msg = err instanceof Error ? err.message : 'OIDC SSO callback failed.';
      res.redirect(`/login?sso_error=${encodeURIComponent(msg)}`);
    }
  });

  router.post('/api/v1/auth/sso/:code/callback', withSeed, async (req, res) => {
    const parsed = z
      .object({
        code: z.string().min(2),
        state: z.string().min(8),
      })
      .safeParse(req.body);
    if (!parsed.success) {
      res.status(400).json({error: 'Missing OIDC authorization code or state.'});
      return;
    }
    try {
      const providerCode = String(req.params['code'] ?? '');
      const origin = resolveOrigin(req);
      const redirectUri = `${origin}/api/v1/auth/sso/${encodeURIComponent(providerCode)}/callback`;
      const session = await exchangeOidcAuthorizationCode({
        providerCode,
        code: parsed.data.code,
        state: parsed.data.state,
        redirectUri,
        ipAddress: req.ip,
        userAgent: String(req.headers['user-agent'] || ''),
      });
      res.json(session);
    } catch (err) {
      res.status(401).json({error: err instanceof Error ? err.message : 'OIDC SSO callback failed.'});
    }
  });

  router.post('/api/v1/auth/sso/:code/saml', withSeed, async (req, res) => {
    const parsed = z
      .object({
        samlResponse: z.string().min(20),
        expectedIssuer: z.string().optional(),
      })
      .safeParse(req.body);
    if (!parsed.success) {
      res.status(400).json({error: 'Invalid SAMLResponse payload.'});
      return;
    }
    try {
      const verified = validateSamlAssertionXml({
        samlResponseBase64: parsed.data.samlResponse,
        expectedIssuer: parsed.data.expectedIssuer,
      });
      const session = await issueSessionForSsoIdentity({
        providerCode: String(req.params['code'] ?? 'SAML2'),
        email: verified.email,
        displayName: verified.displayName,
        role: verified.role,
        ipAddress: req.ip,
        userAgent: String(req.headers['user-agent'] || ''),
      });
      res.json(session);
    } catch (err) {
      res.status(401).json({error: err instanceof Error ? err.message : 'SAML assertion rejected.'});
    }
  });

  // ═══════════════════════════════════════════════════════════════════════════
  // 7. DEDICATED PATIENT HEALTH PORTAL (ISOLATED `opespat1.*` BEARER TOKEN)
  // ═══════════════════════════════════════════════════════════════════════════
  router.post('/api/v1/patient-portal/request-otp', withSeed, async (req, res) => {
    const parsed = z
      .object({
        identifier: z.string().min(2).max(64),
        dateOfBirth: z.string().max(32).default(''),
      })
      .safeParse(req.body);
    if (!parsed.success) {
      res.status(400).json({error: 'Enter your MRN or OPES Health ID.'});
      return;
    }
    try {
      const challenge = await requestPatientPortalOtp(parsed.data);
      res.json(challenge);
    } catch (err) {
      res.status(400).json({error: err instanceof Error ? err.message : 'Unable to send OTP.'});
    }
  });

  router.post('/api/v1/patient-portal/verify-otp', withSeed, async (req, res) => {
    const parsed = z
      .object({
        challengeUid: z.string().min(4).max(64),
        otpCode: z.string().min(4).max(12),
      })
      .safeParse(req.body);
    if (!parsed.success) {
      res.status(400).json({error: 'Verification code is required.'});
      return;
    }
    try {
      const result = await verifyPatientPortalOtp(parsed.data);
      res.json(result);
    } catch (err) {
      res.status(401).json({error: err instanceof Error ? err.message : 'OTP verification failed.'});
    }
  });

  router.get('/api/v1/patient-portal/me', withSeed, async (req, res) => {
    const authHeader = String(req.headers['authorization'] || '');
    const token = authHeader.startsWith('Bearer ') ? authHeader.slice(7).trim() : '';
    const session = verifyPatientPortalToken(token);
    if (!session) {
      res.status(401).json({error: 'Patient portal session required.'});
      return;
    }
    try {
      const dashboard = await getPatientPortalDashboard(session.mrn);
      res.json(dashboard);
    } catch (err) {
      res.status(404).json({error: err instanceof Error ? err.message : 'Portal data unavailable.'});
    }
  });

  router.get('/api/v1/patient-portal/documents/:uid', withSeed, async (req, res) => {
    const authHeader = String(req.headers['authorization'] || '');
    const token = authHeader.startsWith('Bearer ') ? authHeader.slice(7).trim() : '';
    const session = verifyPatientPortalToken(token);
    if (!session) {
      res.status(401).json({error: 'Patient portal session required.'});
      return;
    }
    const doc = await exportPatientPortalDocument(session.mrn, String(req.params['uid'] ?? ''));
    if (!doc) {
      res.status(404).json({error: 'Document not found for your patient record.'});
      return;
    }
    res.json({document: doc});
  });

  // ═══════════════════════════════════════════════════════════════════════════
  // 8. REVENUE CYCLE MANAGEMENT (RCM), INVOICES & INSURANCE CLAIMS
  // ═══════════════════════════════════════════════════════════════════════════
  router.get('/api/v1/rcm/summary', withSeed, requireAuth, async (_req, res) => {
    const summary = await getRcmSummary();
    res.json({summary});
  });

  router.get('/api/v1/rcm/invoices', withSeed, requireAuth, async (req, res) => {
    const status = typeof req.query['status'] === 'string' ? req.query['status'] : undefined;
    const invoices = await listRcmInvoices(status);
    res.json({invoices});
  });

  router.post('/api/v1/rcm/invoices', withSeed, requireAuth, async (req: AuthRequest, res) => {
    const parsed = z
      .object({
        patientMrn: z.string().min(2).max(64),
        patientName: z.string().min(2).max(160),
        encounterNumber: z.string().max(64).optional(),
        departmentCode: z.string().max(32).optional(),
        documentId: z.number().int().positive().optional(),
        payerType: z.enum(['CASH', 'CNPS', 'NHIS', 'MUTUELLE', 'PRIVATE_INSURANCE', 'MTN_MOMO', 'ORANGE_MONEY']),
        payerName: z.string().max(120).optional(),
        currency: z.string().max(8).optional(),
        insuranceCoverageRatio: z.number().min(0).max(1).optional(),
        lineItems: z
          .array(
            z.object({
              code: z.string().max(32).default('SVC'),
              description: z.string().min(2).max(180),
              qty: z.number().min(1).max(999),
              unitPrice: z.number().min(0).max(100_000_000),
            }),
          )
          .min(1),
      })
      .safeParse(req.body);
    if (!parsed.success) {
      res.status(400).json({error: 'Invalid invoice payload.'});
      return;
    }
    try {
      const actor = await resolveActor(req);
      const invoice = await createRcmInvoice({
        ...parsed.data,
        actorName: actor.name,
        actorEmail: actor.email,
      });
      res.status(201).json({invoice});
    } catch (err) {
      res.status(400).json({error: err instanceof Error ? err.message : 'Unable to create invoice.'});
    }
  });

  router.post('/api/v1/rcm/invoices/:id/record-payment', withSeed, requireAuth, async (req: AuthRequest, res) => {
    const id = Number(req.params['id']);
    const parsed = z.object({amount: z.number().positive()}).safeParse(req.body);
    if (!Number.isInteger(id) || id <= 0 || !parsed.success) {
      res.status(400).json({error: 'Valid payment amount required.'});
      return;
    }
    try {
      const actor = await resolveActor(req);
      const invoice = await recordRcmInvoicePayment({
        id,
        amount: parsed.data.amount,
        actorName: actor.name,
        actorEmail: actor.email,
      });
      res.json({invoice});
    } catch (err) {
      res.status(400).json({error: err instanceof Error ? err.message : 'Payment recording failed.'});
    }
  });

  router.get('/api/v1/rcm/claims', withSeed, requireAuth, async (_req, res) => {
    const claims = await listRcmClaims();
    res.json({claims});
  });

  router.post('/api/v1/rcm/claims', withSeed, requireAuth, async (req: AuthRequest, res) => {
    const parsed = z
      .object({
        invoiceId: z.number().int().positive(),
        memberNumber: z.string().max(64).optional(),
        icd10Codes: z.array(z.string().max(24)).optional(),
      })
      .safeParse(req.body);
    if (!parsed.success) {
      res.status(400).json({error: 'Invoice ID is required to submit claim.'});
      return;
    }
    try {
      const actor = await resolveActor(req);
      const claim = await submitRcmClaim({
        ...parsed.data,
        actorName: actor.name,
        actorEmail: actor.email,
      });
      res.status(201).json({claim});
    } catch (err) {
      res.status(400).json({error: err instanceof Error ? err.message : 'Claim submission failed.'});
    }
  });

  router.patch('/api/v1/rcm/claims/:id/status', withSeed, requireAuth, async (req: AuthRequest, res) => {
    const id = Number(req.params['id']);
    const parsed = z
      .object({
        status: z.enum(['IN_REVIEW', 'APPROVED', 'PARTIAL', 'REJECTED', 'SETTLED']),
        approvedAmount: z.number().min(0).optional(),
        denialReason: z.string().max(300).optional(),
      })
      .safeParse(req.body);
    if (!Number.isInteger(id) || id <= 0 || !parsed.success) {
      res.status(400).json({error: 'Invalid claim adjudication payload.'});
      return;
    }
    try {
      const actor = await resolveActor(req);
      const claim = await adjudicateRcmClaim({
        id,
        ...parsed.data,
        actorName: actor.name,
        actorEmail: actor.email,
      });
      res.json({claim});
    } catch (err) {
      res.status(400).json({error: err instanceof Error ? err.message : 'Claim update failed.'});
    }
  });

  // ── Automated Daily Cashier Shift Closeout, Mobile Money & Z-Report ───────
  router.get('/api/v1/rcm/shifts', withSeed, requireAuth, async (req, res) => {
    try {
      const limit = Number(req.query['limit'] ?? 40);
      const data = await listCashierShiftsWithDailySummary(Number.isFinite(limit) ? limit : 40);
      res.json(data);
    } catch (err) {
      res.status(500).json({error: err instanceof Error ? err.message : 'Unable to load cashier shifts.'});
    }
  });

  router.post('/api/v1/rcm/shifts/open', withSeed, requireAuth, async (req: AuthRequest, res) => {
    const parsed = z
      .object({
        shiftPeriod: z.enum(['MORNING', 'AFTERNOON', 'NIGHT', 'FULL_DAY']).default('MORNING'),
        registerName: z.string().min(2).max(120).default('Main Cashier Desk'),
        currency: z.string().max(8).default('XAF'),
        openingFloat: z.number().min(0).max(100_000_000).default(0),
        notes: z.string().max(500).optional(),
      })
      .safeParse(req.body);
    if (!parsed.success) {
      res.status(400).json({error: 'Invalid shift open payload.'});
      return;
    }
    try {
      const actor = await resolveActor(req);
      const shift = await openCashierShift({
        ...parsed.data,
        actorName: actor.name,
        actorEmail: actor.email,
      });
      res.status(201).json({shift});
    } catch (err) {
      res.status(400).json({error: err instanceof Error ? err.message : 'Unable to open shift.'});
    }
  });

  router.post('/api/v1/rcm/shifts/:id/transaction', withSeed, requireAuth, async (req: AuthRequest, res) => {
    const id = Number(req.params['id']);
    const parsed = z
      .object({
        channel: z.enum(['CASH', 'MTN_MOMO', 'ORANGE_MONEY', 'CARD_BANK', 'INSURANCE', 'REFUND']),
        amount: z.number().positive().max(100_000_000),
        reference: z.string().max(100).optional(),
        patientName: z.string().max(140).optional(),
        patientMrn: z.string().max(64).optional(),
        receiptNumber: z.string().max(64).optional(),
        note: z.string().max(240).optional(),
      })
      .safeParse(req.body);
    if (!Number.isInteger(id) || id <= 0 || !parsed.success) {
      res.status(400).json({error: 'Invalid shift transaction payload.'});
      return;
    }
    try {
      const actor = await resolveActor(req);
      const shift = await recordCashierShiftTransaction({
        shiftId: id,
        ...parsed.data,
        actorName: actor.name,
        actorEmail: actor.email,
      });
      res.json({shift});
    } catch (err) {
      res.status(400).json({error: err instanceof Error ? err.message : 'Unable to record shift transaction.'});
    }
  });

  router.post('/api/v1/rcm/shifts/:id/close', withSeed, requireAuth, async (req: AuthRequest, res) => {
    const id = Number(req.params['id']);
    const parsed = z
      .object({
        countedCash: z.number().min(0).max(500_000_000),
        notes: z.string().max(600).optional(),
      })
      .safeParse(req.body);
    if (!Number.isInteger(id) || id <= 0 || !parsed.success) {
      res.status(400).json({error: 'Valid counted cash amount is required to close shift.'});
      return;
    }
    try {
      const actor = await resolveActor(req);
      const shift = await closeCashierShift({
        shiftId: id,
        countedCash: parsed.data.countedCash,
        notes: parsed.data.notes,
        actorName: actor.name,
        actorEmail: actor.email,
      });
      res.json({shift});
    } catch (err) {
      res.status(400).json({error: err instanceof Error ? err.message : 'Unable to close shift.'});
    }
  });

  // ═══════════════════════════════════════════════════════════════════════════
  // 9. THERMAL ZPL-II & ESC/POS LABELS (WRISTBAND, SPECIMEN, PHARMACY)
  // ═══════════════════════════════════════════════════════════════════════════
  router.post('/api/v1/labels/generate', withSeed, requireAuth, async (req, res) => {
    const parsed = z
      .object({
        labelType: z.enum(['WRISTBAND', 'SPECIMEN', 'PHARMACY']),
        patientName: z.string().min(1).max(120),
        patientMrn: z.string().min(1).max(64),
        patientDob: z.string().max(32).optional(),
        patientSex: z.string().max(16).optional(),
        wardRoom: z.string().max(64).optional(),
        specimenType: z.string().max(64).optional(),
        collectionTime: z.string().max(40).optional(),
        orderNumber: z.string().max(64).optional(),
        medicationName: z.string().max(120).optional(),
        dosageInstructions: z.string().max(180).optional(),
        prescriberName: z.string().max(120).optional(),
        verificationCode: z.string().max(64).optional(),
      })
      .safeParse(req.body);
    if (!parsed.success) {
      res.status(400).json({error: 'Invalid thermal label parameters.'});
      return;
    }
    const branding = await getHospitalBranding();
    const label = generateThermalLabel({
      ...parsed.data,
      hospitalName: branding.hospitalName,
    });
    res.json({label});
  });

  // ═══════════════════════════════════════════════════════════════════════════
  // 10. DURABLE POSTGRESQL BACKGROUND JOB QUEUE (ADMIN)
  // ═══════════════════════════════════════════════════════════════════════════
  router.get('/api/v1/admin/jobs', withSeed, requireAuth, async (req: AuthRequest, res) => {
    const actor = await resolveActor(req);
    if (!isAdminRole(actor.role)) {
      res.status(403).json({error: 'Admin role required to inspect background job queue.'});
      return;
    }
    const jobs = await listBackgroundJobs(60);
    res.json({jobs});
  });

  router.post('/api/v1/admin/jobs/trigger', withSeed, requireAuth, async (req: AuthRequest, res) => {
    const actor = await resolveActor(req);
    if (!isAdminRole(actor.role)) {
      res.status(403).json({error: 'Admin role required to trigger background jobs.'});
      return;
    }
    const parsed = z
      .object({
        jobType: z.enum(['WATCHED_FOLDER_INGEST', 'SLA_ESCALATION_SWEEP', 'SCHEDULED_BACKUP', 'DHIS2_SYNC']),
        runImmediately: z.boolean().optional(),
      })
      .safeParse(req.body);
    if (!parsed.success) {
      res.status(400).json({error: 'Invalid job type.'});
      return;
    }
    const enq = await enqueueBackgroundJob({
      jobType: parsed.data.jobType,
      payload: parsed.data.jobType === 'SCHEDULED_BACKUP' ? {force: true} : {},
    });
    const runResult = parsed.data.runImmediately ? await processPendingJobBatch(`admin-${actor.email}`, 3) : null;
    res.json({enqueued: enq.enqueued, job: enq.job ?? enq.existing, runResult});
  });

  router.post('/api/v1/admin/jobs/:id/retry', withSeed, requireAuth, async (req: AuthRequest, res) => {
    const actor = await resolveActor(req);
    if (!isAdminRole(actor.role)) {
      res.status(403).json({error: 'Admin role required to retry failed jobs.'});
      return;
    }
    const id = Number(req.params['id']);
    if (!Number.isInteger(id) || id <= 0) {
      res.status(400).json({error: 'Invalid job ID.'});
      return;
    }
    const job = await retryBackgroundJob(id);
    if (!job) {
      res.status(404).json({error: 'Background job not found.'});
      return;
    }
    res.json({job});
  });

  return router;
}
