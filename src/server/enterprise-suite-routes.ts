import express from 'express';
import {z} from 'zod';
import {requireAuth, type AuthRequest} from '../middleware/auth.ts';
import {canAccessSensitiveDept, canApproveDisposition, isAdminRole} from '../shared/permissions.ts';
import {getVaultFileWithBinary} from './dms-repository.ts';
import {checkResourceAclAccess} from './enterprise-dms-repository.ts';
import {getOpsSettings} from './ops-repository.ts';
import {getDocumentById, upsertUser} from './repository.ts';
import {
  createBreakTheGlassGrant,
  createSsoProvider,
  disableMfa,
  generateRfc3161TimestampProof,
  getMfaStatus,
  getTsaDiagnostics,
  listBreakTheGlassGrants,
  listScimUsers,
  listSsoProviders,
  provisionScimUser,
  revokeBreakTheGlassGrant,
  startMfaEnrollment,
  verifyAndEnableMfa,
  verifyMfaChallenge,
  verifyScimBearerToken,
} from './enterprise-suite-identity.ts';
import {
  attachItemToLegalMatter,
  buildComplianceReadinessSnapshot,
  calculateEventRetentionDate,
  closeLegalMatter,
  createLegalMatter,
  createPhysicalLocation,
  createPhysicalRecord,
  createRetentionEventRule,
  createTenant,
  exportLegalMatterDiscoveryZip,
  listLegalMatters,
  listPhysicalCustodyEvents,
  listPhysicalLocations,
  listPhysicalRecords,
  listRetentionEventRules,
  listTenants,
  recordPhysicalCustodyAction,
} from './enterprise-suite-records.ts';
import {
  advanceWorkflowInstance,
  createCaptureChannel,
  createSignatureEnvelope,
  createZonalOcrTemplate,
  findEmpiDuplicates,
  getPublicSigningEnvelopeByToken,
  ingestHl7Message,
  listCaptureChannels,
  listInteropMessages,
  listOutboundMessages,
  listRoiRequestsForStaff,
  listSignatureEnvelopes,
  listWorkflows,
  listZonalOcrTemplates,
  lookupPublicRoiRequest,
  mergePatientCharts,
  saveWorkflowDefinition,
  startWorkflowInstance,
  submitPublicEnvelopeSignature,
  submitPublicRoiRequest,
  testCaptureChannel,
  unmergePatientCharts,
  updateRoiRequestStatus,
} from './enterprise-suite-automation.ts';

async function resolveActor(req: AuthRequest) {
  const user = await upsertUser(req.user!.uid, req.user!.email ?? '', req.user!.name ?? undefined);
  return {
    id: user.id,
    email: user.email,
    name: user.displayName || user.email,
    role: user.role,
  };
}

function createPortalLimiter(maxRequests: number, windowMs: number) {
  const hits = new Map<string, {count: number; resetAt: number}>();
  return (req: express.Request, res: express.Response, next: express.NextFunction) => {
    const now = Date.now();
    const key = req.ip || req.socket.remoteAddress || 'unknown';
    if (hits.size > 4000) {
      for (const [k, v] of hits.entries()) {
        if (v.resetAt <= now) hits.delete(k);
      }
    }
    const entry = hits.get(key);
    if (!entry || entry.resetAt <= now) {
      hits.set(key, {count: 1, resetAt: now + windowMs});
      next();
      return;
    }
    if (entry.count >= maxRequests) {
      res.setHeader('Retry-After', String(Math.ceil((entry.resetAt - now) / 1000)));
      res.status(429).json({error: 'Too many requests. Please wait a moment and retry.'});
      return;
    }
    entry.count += 1;
    next();
  };
}

async function authorizeEnterpriseTarget(
  actor: {email: string; role: string},
  targetType: string,
  targetId: number,
): Promise<{allowed: boolean; status?: number; error?: string}> {
  if (!Number.isInteger(targetId) || targetId <= 0) return {allowed: true};
  const norm = targetType.trim().toUpperCase();
  const settings = await getOpsSettings();
  if (norm === 'DOCUMENT') {
    const doc = await getDocumentById(targetId);
    if (!doc) return {allowed: false, status: 404, error: 'Target document not found.'};
    const isAuthor = Boolean(doc.authorEmail && doc.authorEmail.toLowerCase() === actor.email.toLowerCase());
    if (settings.restrictHrFinance && !canAccessSensitiveDept(actor.role, doc.departmentCode, isAuthor)) {
      return {allowed: false, status: 403, error: 'Restricted HR/Finance record.'};
    }
    const acl = await checkResourceAclAccess({
      resourceType: 'DOCUMENT',
      resourceId: doc.id,
      viewer: {email: actor.email, role: actor.role},
      requiredPermission: 'VIEW',
    });
    if (!acl.allowed) return {allowed: false, status: 403, error: acl.reason || 'Access denied by document ACL.'};
  } else if (norm === 'VAULT_FILE') {
    const file = await getVaultFileWithBinary(targetId);
    if (!file) return {allowed: false, status: 404, error: 'Target vault file not found.'};
    const isOwner = Boolean(
      file.uploadedByEmail && file.uploadedByEmail.toLowerCase() === actor.email.toLowerCase(),
    );
    if (settings.restrictHrFinance && !canAccessSensitiveDept(actor.role, file.departmentCode, isOwner)) {
      return {allowed: false, status: 403, error: 'Restricted HR/Finance file.'};
    }
    const acl = await checkResourceAclAccess({
      resourceType: 'VAULT_FILE',
      resourceId: file.id,
      viewer: {email: actor.email, role: actor.role},
      requiredPermission: 'VIEW',
    });
    if (!acl.allowed) return {allowed: false, status: 403, error: acl.reason || 'Access denied by Vault ACL.'};
  }
  return {allowed: true};
}

export function createEnterpriseSuiteRouter(withSeed: express.RequestHandler): express.Router {
  const router = express.Router();
  const publicPortalLimiter = createPortalLimiter(40, 60_000);

  // ═════════════════════════════════════════════════════════════════════════
  // 1. PUBLIC EXTERNAL PORTALS (Token-Gated Signing & Patient ROI Self-Service)
  // ═════════════════════════════════════════════════════════════════════════
  router.get('/api/v1/public/sign/:token', publicPortalLimiter, async (req, res) => {
    try {
      const token = String(req.params['token'] ?? '').trim();
      if (!token || token.length < 10) {
        res.status(400).json({error: 'Invalid signing link.'});
        return;
      }
      const envelope = await getPublicSigningEnvelopeByToken(token);
      if (!envelope) {
        res.status(404).json({error: 'Signing envelope not found or expired.'});
        return;
      }
      res.json({envelope});
    } catch (err) {
      console.error('Load signing link error:', err);
      res.status(500).json({error: 'Unable to load signing link.'});
    }
  });

  router.post('/api/v1/public/sign/:token', publicPortalLimiter, async (req, res) => {
    const parsed = z
      .object({
        signatureDataUrl: z
          .string()
          .min(20)
          .max(200_000)
          .refine(
            (val) => /^data:image\/(png|jpeg|jpg|webp|gif);base64,[A-Za-z0-9+/=]+$/i.test(val),
            'Signature must be a PNG, JPEG, WEBP, or GIF image.',
          ),
        otpCode: z.string().max(12).optional(),
      })
      .safeParse(req.body);
    if (!parsed.success) {
      res.status(400).json({error: 'Please draw or upload a valid PNG/JPEG signature image.'});
      return;
    }
    try {
      const result = await submitPublicEnvelopeSignature({
        token: String(req.params['token'] ?? ''),
        signatureDataUrl: parsed.data.signatureDataUrl,
        otpCode: parsed.data.otpCode,
        signedIp: req.ip,
      });
      res.json(result);
    } catch (err) {
      res.status(400).json({error: err instanceof Error ? err.message : 'Signature failed.'});
    }
  });

  router.post('/api/v1/public/roi-requests', publicPortalLimiter, async (req, res) => {
    const parsed = z
      .object({
        requesterName: z.string().min(2).max(120),
        requesterEmail: z.string().email().max(160),
        requesterPhone: z.string().max(40).optional(),
        relationship: z.enum(['SELF', 'LEGAL_GUARDIAN', 'ATTORNEY', 'INSURER', 'REFERRING_PROVIDER']).optional(),
        patientMrn: z.string().min(2).max(64),
        patientName: z.string().min(2).max(120),
        patientDob: z.string().max(32).optional(),
        purpose: z.string().max(80).optional(),
        dateRange: z.string().max(120).optional(),
        deliveryFormat: z.enum(['ENCRYPTED_PDF', 'PAPER_PICKUP', 'SECURE_LINK']).optional(),
      })
      .safeParse(req.body);
    if (!parsed.success) {
      res.status(400).json({error: 'Please complete all required patient ROI request fields.'});
      return;
    }
    try {
      const request = await submitPublicRoiRequest(parsed.data);
      res.status(201).json({request});
    } catch (err) {
      console.error('Submit public ROI request error:', err);
      res.status(500).json({error: 'Could not submit ROI request.'});
    }
  });

  router.get('/api/v1/public/roi-requests/status', publicPortalLimiter, async (req, res) => {
    const code = String(req.query['code'] ?? '').trim();
    const email = String(req.query['email'] ?? '').trim();
    if (!code || !email) {
      res.status(400).json({error: 'Provide both tracking code and requester email.'});
      return;
    }
    try {
      const request = await lookupPublicRoiRequest(code, email);
      if (!request) {
        res.status(404).json({error: 'No matching ROI request found.'});
        return;
      }
      res.json({request});
    } catch (err) {
      console.error('Lookup ROI status error:', err);
      res.status(500).json({error: 'Lookup failed.'});
    }
  });

  // ═════════════════════════════════════════════════════════════════════════
  // 2. SCIM 2.0 AUTOMATED DIRECTORY PROVISIONING (Dedicated Bearer Token)
  // ═════════════════════════════════════════════════════════════════════════
  const requireScimAuth: express.RequestHandler = async (req, res, next) => {
    const authHeader = String(req.headers['authorization'] ?? '');
    const token = authHeader.startsWith('Bearer ') ? authHeader.slice(7) : '';
    const ok = await verifyScimBearerToken(token);
    if (!ok) {
      res.status(401).json({schemas: ['urn:ietf:params:scim:api:messages:2.0:Error'], detail: 'Unauthorized SCIM bearer token.', status: '401'});
      return;
    }
    next();
  };

  router.get('/api/scim/v2/Users', withSeed, requireScimAuth, async (_req, res) => {
    res.json(await listScimUsers());
  });

  router.post('/api/scim/v2/Users', withSeed, requireScimAuth, async (req, res) => {
    const parsed = z
      .object({
        userName: z.string().email(),
        displayName: z.string().min(1).max(120).optional(),
        title: z.string().max(80).optional(),
        active: z.boolean().optional(),
        roles: z.array(z.object({value: z.string()})).optional(),
      })
      .safeParse(req.body);
    if (!parsed.success) {
      res.status(400).json({detail: 'Invalid SCIM User payload'});
      return;
    }
    const created = await provisionScimUser({
      email: parsed.data.userName,
      displayName: parsed.data.displayName || parsed.data.userName,
      role: parsed.data.roles?.[0]?.value,
      jobTitle: parsed.data.title,
      active: parsed.data.active,
    });
    res.status(201).json({
      schemas: ['urn:ietf:params:scim:schemas:core:2.0:User'],
      id: String(created.id),
      userName: created.email,
      displayName: created.displayName,
      active: created.isActive,
    });
  });

  // ═════════════════════════════════════════════════════════════════════════
  // 3. IDENTITY: TOTP MFA, SSO / SCIM PROVIDERS, BREAK-THE-GLASS, RFC 3161 TSA
  // ═════════════════════════════════════════════════════════════════════════
  router.get('/api/v1/enterprise/mfa/status', withSeed, requireAuth, async (req: AuthRequest, res) => {
    const actor = await resolveActor(req);
    res.json({mfa: await getMfaStatus(actor.email)});
  });

  router.post('/api/v1/enterprise/mfa/enroll', withSeed, requireAuth, async (req: AuthRequest, res) => {
    const actor = await resolveActor(req);
    res.json(await startMfaEnrollment(actor.email));
  });

  router.post('/api/v1/enterprise/mfa/enable', withSeed, requireAuth, async (req: AuthRequest, res) => {
    const parsed = z.object({code: z.string().min(6).max(16)}).safeParse(req.body);
    if (!parsed.success) {
      res.status(400).json({error: 'Enter the 6-digit authenticator code.'});
      return;
    }
    try {
      const actor = await resolveActor(req);
      res.json(await verifyAndEnableMfa(actor.email, parsed.data.code, actor.name));
    } catch (err) {
      res.status(400).json({error: err instanceof Error ? err.message : 'MFA activation failed.'});
    }
  });

  router.post('/api/v1/enterprise/mfa/verify', withSeed, requireAuth, async (req: AuthRequest, res) => {
    const parsed = z.object({code: z.string().min(4).max(20)}).safeParse(req.body);
    if (!parsed.success) {
      res.status(400).json({error: 'Enter a valid verification or recovery code.'});
      return;
    }
    const actor = await resolveActor(req);
    res.json(await verifyMfaChallenge(actor.email, parsed.data.code));
  });

  router.post('/api/v1/enterprise/mfa/disable', withSeed, requireAuth, async (req: AuthRequest, res) => {
    const actor = await resolveActor(req);
    res.json(await disableMfa(actor.email, actor.name));
  });

  router.get('/api/v1/enterprise/sso/providers', withSeed, requireAuth, async (req: AuthRequest, res) => {
    const actor = await resolveActor(req);
    if (!isAdminRole(actor.role)) {
      res.status(403).json({error: 'Administrator role required to view SSO/SCIM providers.'});
      return;
    }
    res.json({providers: await listSsoProviders()});
  });

  router.post('/api/v1/enterprise/sso/providers', withSeed, requireAuth, async (req: AuthRequest, res) => {
    const actor = await resolveActor(req);
    if (!isAdminRole(actor.role)) {
      res.status(403).json({error: 'Administrator role required.'});
      return;
    }
    const parsed = z
      .object({
        name: z.string().min(2).max(120),
        protocol: z.enum(['OIDC', 'SAML2', 'LDAP', 'SCIM2']),
        issuerUrl: z.string().max(300).default(''),
        metadataUrl: z.string().max(300).optional(),
        clientId: z.string().max(160).optional(),
        scimEnabled: z.boolean().optional(),
      })
      .safeParse(req.body);
    if (!parsed.success) {
      res.status(400).json({error: 'Invalid SSO provider payload.'});
      return;
    }
    res.status(201).json(await createSsoProvider({...parsed.data, actorName: actor.name, actorEmail: actor.email}));
  });

  router.get('/api/v1/enterprise/break-the-glass', withSeed, requireAuth, async (req: AuthRequest, res) => {
    await resolveActor(req);
    res.json({grants: await listBreakTheGlassGrants()});
  });

  router.post('/api/v1/enterprise/break-the-glass', withSeed, requireAuth, async (req: AuthRequest, res) => {
    const parsed = z
      .object({
        targetType: z.enum(['DOCUMENT', 'VAULT_FILE', 'PATIENT_MRN']),
        targetRef: z.string().min(1).max(80),
        justification: z.string().min(8).max(400),
        emergencyCode: z.string().max(40).optional(),
        durationMinutes: z.number().int().min(5).max(240).optional(),
      })
      .safeParse(req.body);
    if (!parsed.success) {
      res.status(400).json({error: 'Justification (min 8 chars) and target reference are required.'});
      return;
    }
    const actor = await resolveActor(req);
    const grant = await createBreakTheGlassGrant({
      ...parsed.data,
      userEmail: actor.email,
      userName: actor.name,
      userRole: actor.role,
    });
    res.status(201).json({grant});
  });

  router.post('/api/v1/enterprise/break-the-glass/:id/revoke', withSeed, requireAuth, async (req: AuthRequest, res) => {
    const actor = await resolveActor(req);
    if (!canApproveDisposition(actor.role)) {
      res.status(403).json({error: 'Only Administrators, Executives, or Privacy Officers can revoke overrides.'});
      return;
    }
    const updated = await revokeBreakTheGlassGrant(Number(req.params['id']), actor.email, actor.name);
    if (!updated) {
      res.status(404).json({error: 'Grant not found.'});
      return;
    }
    res.json({grant: updated});
  });

  router.get('/api/v1/enterprise/diagnostics', withSeed, requireAuth, async (req: AuthRequest, res) => {
    await resolveActor(req);
    res.json({diagnostics: getTsaDiagnostics()});
  });

  router.post('/api/v1/enterprise/tsa/timestamp', withSeed, requireAuth, async (req: AuthRequest, res) => {
    const parsed = z.object({documentHash: z.string().regex(/^[a-fA-F0-9]{64}$/)}).safeParse(req.body);
    if (!parsed.success) {
      res.status(400).json({error: 'Provide a valid 64-char SHA-256 hex digest.'});
      return;
    }
    await resolveActor(req);
    res.json({timestampProof: await generateRfc3161TimestampProof(parsed.data.documentHash.toLowerCase())});
  });

  // ═════════════════════════════════════════════════════════════════════════
  // 4. PHYSICAL RECORDS MANAGEMENT (Locations, Boxes, Barcodes, Custody Log)
  // ═════════════════════════════════════════════════════════════════════════
  router.get('/api/v1/enterprise/physical/locations', withSeed, requireAuth, async (_req, res) => {
    res.json({locations: await listPhysicalLocations()});
  });

  router.post('/api/v1/enterprise/physical/locations', withSeed, requireAuth, async (req: AuthRequest, res) => {
    const actor = await resolveActor(req);
    if (!canApproveDisposition(actor.role)) {
      res.status(403).json({error: 'HIM Admin or Executive role required.'});
      return;
    }
    const parsed = z
      .object({
        code: z.string().min(2).max(40),
        facility: z.string().min(2).max(120),
        room: z.string().min(1).max(80),
        aisle: z.string().max(40).optional(),
        rackShelf: z.string().max(40).optional(),
        storageType: z.enum(['ONSITE_ARCHIVE', 'OFFSITE_WAREHOUSE', 'CLINIC_FILING', 'COLD_STORAGE']).optional(),
        capacity: z.number().int().min(1).max(50000).optional(),
        notes: z.string().max(300).optional(),
      })
      .safeParse(req.body);
    if (!parsed.success) {
      res.status(400).json({error: 'Invalid storage location payload.'});
      return;
    }
    try {
      res.status(201).json({location: await createPhysicalLocation(parsed.data)});
    } catch (err) {
      res.status(400).json({error: err instanceof Error ? err.message : 'Failed to create location.'});
    }
  });

  router.get('/api/v1/enterprise/physical/records', withSeed, requireAuth, async (_req, res) => {
    res.json({records: await listPhysicalRecords()});
  });

  router.post('/api/v1/enterprise/physical/records', withSeed, requireAuth, async (req: AuthRequest, res) => {
    const parsed = z
      .object({
        title: z.string().min(2).max(180),
        recordType: z.enum(['CHART', 'BOX', 'MICROFILM', 'MEDIA', 'LEDGER']).default('CHART'),
        patientMrn: z.string().max(64).optional(),
        departmentCode: z.string().min(1).max(20).default('HIM'),
        locationId: z.number().int().positive().nullable().optional(),
        retentionYears: z.number().int().min(1).max(100).optional(),
        notes: z.string().max(400).optional(),
      })
      .safeParse(req.body);
    if (!parsed.success) {
      res.status(400).json({error: 'Invalid physical record payload.'});
      return;
    }
    const actor = await resolveActor(req);
    const record = await createPhysicalRecord({...parsed.data, actorName: actor.name, actorEmail: actor.email});
    res.status(201).json({record});
  });

  router.post('/api/v1/enterprise/physical/records/:id/custody', withSeed, requireAuth, async (req: AuthRequest, res) => {
    const parsed = z
      .object({
        action: z.enum(['CHECK_OUT', 'CHECK_IN', 'TRANSFER', 'TOGGLE_HOLD']),
        custodianName: z.string().max(120).optional(),
        custodianEmail: z.string().max(160).optional(),
        dueDays: z.number().int().min(1).max(365).optional(),
        locationId: z.number().int().positive().nullable().optional(),
        notes: z.string().max(300).optional(),
      })
      .safeParse(req.body);
    if (!parsed.success) {
      res.status(400).json({error: 'Invalid custody action payload.'});
      return;
    }
    try {
      const actor = await resolveActor(req);
      const record = await recordPhysicalCustodyAction({
        recordId: Number(req.params['id']),
        ...parsed.data,
        actorName: actor.name,
        actorEmail: actor.email,
      });
      res.json({record});
    } catch (err) {
      res.status(400).json({error: err instanceof Error ? err.message : 'Custody action failed.'});
    }
  });

  router.get('/api/v1/enterprise/physical/records/:id/events', withSeed, requireAuth, async (req, res) => {
    res.json({events: await listPhysicalCustodyEvents(Number(req.params['id']))});
  });

  // ═════════════════════════════════════════════════════════════════════════
  // 5. EVENT-BASED RETENTION & LEGAL MATTERS / eDISCOVERY
  // ═════════════════════════════════════════════════════════════════════════
  router.get('/api/v1/enterprise/retention-events', withSeed, requireAuth, async (_req, res) => {
    res.json({rules: await listRetentionEventRules()});
  });

  router.post('/api/v1/enterprise/retention-events', withSeed, requireAuth, async (req: AuthRequest, res) => {
    const actor = await resolveActor(req);
    if (!canApproveDisposition(actor.role)) {
      res.status(403).json({error: 'Records Officer or Admin role required.'});
      return;
    }
    const parsed = z
      .object({
        name: z.string().min(2).max(160),
        departmentCode: z.string().max(20).optional(),
        recordCategory: z.string().max(40).optional(),
        triggerEvent: z.enum(['DISCHARGE_DATE', 'AGE_21', 'EMPLOYMENT_END', 'CONTRACT_EXPIRY', 'CASE_CLOSED']),
        yearsAfterEvent: z.number().int().min(1).max(100),
        dispositionAction: z.enum(['FOUR_EYES_REVIEW', 'ARCHIVE_COLD', 'PERMANENT_KEEP']).optional(),
        authorityCitation: z.string().max(180).optional(),
      })
      .safeParse(req.body);
    if (!parsed.success) {
      res.status(400).json({error: 'Invalid event retention rule.'});
      return;
    }
    res.status(201).json({rule: await createRetentionEventRule({...parsed.data, actorName: actor.name, actorEmail: actor.email})});
  });

  router.post('/api/v1/enterprise/retention-events/calculate', withSeed, requireAuth, async (req, res) => {
    const parsed = z.object({eventDate: z.string().min(4), yearsAfterEvent: z.number().int().min(1).max(100)}).safeParse(req.body);
    if (!parsed.success) {
      res.status(400).json({error: 'Invalid calculation inputs.'});
      return;
    }
    try {
      res.json({calculation: calculateEventRetentionDate(parsed.data.eventDate, parsed.data.yearsAfterEvent)});
    } catch (err) {
      res.status(400).json({error: err instanceof Error ? err.message : 'Calculation failed.'});
    }
  });

  router.get('/api/v1/enterprise/legal-matters', withSeed, requireAuth, async (_req, res) => {
    res.json({matters: await listLegalMatters()});
  });

  router.post('/api/v1/enterprise/legal-matters', withSeed, requireAuth, async (req: AuthRequest, res) => {
    const actor = await resolveActor(req);
    if (!canApproveDisposition(actor.role)) {
      res.status(403).json({error: 'Legal/Records Officer or Admin role required.'});
      return;
    }
    const parsed = z
      .object({
        title: z.string().min(2).max(180),
        docketNumber: z.string().max(80).optional(),
        leadCounsel: z.string().max(120).optional(),
        custodians: z.array(z.string().max(120)).optional(),
        description: z.string().max(500).optional(),
      })
      .safeParse(req.body);
    if (!parsed.success) {
      res.status(400).json({error: 'Invalid legal matter payload.'});
      return;
    }
    res.status(201).json({matter: await createLegalMatter({...parsed.data, actorName: actor.name, actorEmail: actor.email})});
  });

  router.post('/api/v1/enterprise/legal-matters/:id/items', withSeed, requireAuth, async (req: AuthRequest, res) => {
    const actor = await resolveActor(req);
    if (!canApproveDisposition(actor.role)) {
      res.status(403).json({error: 'Legal/Records Officer or Admin role required.'});
      return;
    }
    const parsed = z
      .object({
        targetType: z.enum(['DOCUMENT', 'VAULT_FILE', 'PHYSICAL_RECORD']),
        targetId: z.number().int().positive(),
      })
      .safeParse(req.body);
    if (!parsed.success) {
      res.status(400).json({error: 'Invalid matter item payload.'});
      return;
    }
    try {
      res.status(201).json(
        await attachItemToLegalMatter({
          matterId: Number(req.params['id']),
          ...parsed.data,
          actorName: actor.name,
          actorEmail: actor.email,
        }),
      );
    } catch (err) {
      res.status(400).json({error: err instanceof Error ? err.message : 'Attach failed.'});
    }
  });

  router.get('/api/v1/enterprise/legal-matters/:id/export', withSeed, requireAuth, async (req: AuthRequest, res) => {
    const actor = await resolveActor(req);
    if (!canApproveDisposition(actor.role)) {
      res.status(403).json({error: 'Legal/Records Officer or Admin role required.'});
      return;
    }
    try {
      const {fileName, buffer} = await exportLegalMatterDiscoveryZip(Number(req.params['id']), actor.name, actor.email);
      res.setHeader('Content-Type', 'application/zip');
      res.setHeader('Content-Disposition', `attachment; filename="${fileName.replace(/[^a-zA-Z0-9._-]/g, '_')}"`);
      res.send(buffer);
    } catch (err) {
      res.status(400).json({error: err instanceof Error ? err.message : 'Export failed.'});
    }
  });

  router.post('/api/v1/enterprise/legal-matters/:id/close', withSeed, requireAuth, async (req: AuthRequest, res) => {
    const actor = await resolveActor(req);
    if (!canApproveDisposition(actor.role)) {
      res.status(403).json({error: 'Legal/Records Officer or Admin role required.'});
      return;
    }
    try {
      res.json({matter: await closeLegalMatter(Number(req.params['id']), actor.name, actor.email)});
    } catch (err) {
      res.status(400).json({error: err instanceof Error ? err.message : 'Close failed.'});
    }
  });

  // ═════════════════════════════════════════════════════════════════════════
  // 6. CAPTURE CHANNELS, ZONAL OCR, VISUAL WORKFLOWS, HL7 INTEROP & EMPI
  // ═════════════════════════════════════════════════════════════════════════
  router.get('/api/v1/enterprise/capture/channels', withSeed, requireAuth, async (_req, res) => {
    res.json({channels: await listCaptureChannels(), zonalTemplates: await listZonalOcrTemplates()});
  });

  router.post('/api/v1/enterprise/capture/channels', withSeed, requireAuth, async (req: AuthRequest, res) => {
    const parsed = z
      .object({
        name: z.string().min(2).max(120),
        channelType: z.enum(['EMAIL_IMAP', 'EFAX', 'GRAPH_API', 'WATCHED_FOLDER', 'TWAIN_BRIDGE', 'MOBILE_SCAN']),
        endpoint: z.string().max(240).optional(),
        defaultDepartment: z.string().max(20).optional(),
        defaultCategory: z.string().max(40).optional(),
        autoOcr: z.boolean().optional(),
      })
      .safeParse(req.body);
    if (!parsed.success) {
      res.status(400).json({error: 'Invalid capture channel payload.'});
      return;
    }
    const actor = await resolveActor(req);
    res.status(201).json({channel: await createCaptureChannel({...parsed.data, actorName: actor.name, actorEmail: actor.email})});
  });

  router.post('/api/v1/enterprise/capture/channels/:id/test', withSeed, requireAuth, async (req, res) => {
    try {
      res.json({channel: await testCaptureChannel(Number(req.params['id']))});
    } catch (err) {
      res.status(404).json({error: err instanceof Error ? err.message : 'Channel not found.'});
    }
  });

  router.post('/api/v1/enterprise/capture/zonal-templates', withSeed, requireAuth, async (req: AuthRequest, res) => {
    const parsed = z
      .object({
        name: z.string().min(2).max(120),
        documentCategory: z.string().max(40).optional(),
        departmentCode: z.string().max(20).optional(),
        minConfidence: z.number().int().min(50).max(99).optional(),
        zones: z.array(
          z.object({
            fieldKey: z.string().min(1).max(60),
            label: z.string().min(1).max(80),
            pageIndex: z.number().int().min(0).default(0),
            xPct: z.number().min(0).max(100),
            yPct: z.number().min(0).max(100),
            widthPct: z.number().min(1).max(100),
            heightPct: z.number().min(1).max(100),
          }),
        ),
      })
      .safeParse(req.body);
    if (!parsed.success) {
      res.status(400).json({error: 'Invalid zonal OCR template.'});
      return;
    }
    const actor = await resolveActor(req);
    res.status(201).json({template: await createZonalOcrTemplate({...parsed.data, actorEmail: actor.email})});
  });

  router.get('/api/v1/enterprise/workflows', withSeed, requireAuth, async (_req, res) => {
    res.json(await listWorkflows());
  });

  router.post('/api/v1/enterprise/workflows', withSeed, requireAuth, async (req: AuthRequest, res) => {
    const parsed = z
      .object({
        name: z.string().min(2).max(160),
        description: z.string().max(300).optional(),
        triggerEvent: z.enum(['MANUAL', 'DOCUMENT_CREATED', 'VAULT_UPLOAD', 'ROI_REQUEST', 'DEFICIENCY_OPENED']).optional(),
        nodes: z.array(
          z.object({
            id: z.string().min(1),
            type: z.enum(['START', 'APPROVAL', 'CONDITION', 'PARALLEL', 'NOTIFY', 'ARCHIVE', 'END']),
            label: z.string().min(1).max(80),
            assigneeRole: z.string().max(40).optional(),
            slaHours: z.number().int().min(1).max(720).optional(),
            x: z.number(),
            y: z.number(),
          }),
        ).min(2),
        edges: z.array(z.object({from: z.string(), to: z.string(), label: z.string().optional()})),
      })
      .safeParse(req.body);
    if (!parsed.success) {
      res.status(400).json({error: 'Invalid workflow graph definition.'});
      return;
    }
    const actor = await resolveActor(req);
    res.status(201).json({workflow: await saveWorkflowDefinition({...parsed.data, actorName: actor.name, actorEmail: actor.email})});
  });

  router.post('/api/v1/enterprise/workflows/:id/run', withSeed, requireAuth, async (req: AuthRequest, res) => {
    const actor = await resolveActor(req);
    try {
      const targetType = typeof req.body?.targetType === 'string' ? req.body.targetType : 'VAULT_FILE';
      const targetId = Number(req.body?.targetId) || 0;
      const access = await authorizeEnterpriseTarget(actor, targetType, targetId);
      if (!access.allowed) {
        res.status(access.status ?? 403).json({error: access.error ?? 'Access denied.'});
        return;
      }
      const instance = await startWorkflowInstance({
        workflowId: Number(req.params['id']),
        targetType,
        targetId,
        targetLabel: typeof req.body?.targetLabel === 'string' ? req.body.targetLabel : undefined,
        actorName: actor.name,
        actorEmail: actor.email,
      });
      res.status(201).json({instance});
    } catch (err) {
      res.status(400).json({error: err instanceof Error ? err.message : 'Could not start workflow.'});
    }
  });

  router.post('/api/v1/enterprise/workflows/instances/:id/advance', withSeed, requireAuth, async (req: AuthRequest, res) => {
    const actor = await resolveActor(req);
    try {
      const note = typeof req.body?.note === 'string' ? req.body.note : 'Approved';
      res.json({instance: await advanceWorkflowInstance(Number(req.params['id']), actor.name, note)});
    } catch (err) {
      res.status(400).json({error: err instanceof Error ? err.message : 'Could not advance workflow.'});
    }
  });

  router.get('/api/v1/enterprise/interop/messages', withSeed, requireAuth, async (_req, res) => {
    res.json({messages: await listInteropMessages()});
  });

  router.post('/api/v1/enterprise/interop/hl7/ingest', withSeed, requireAuth, async (req: AuthRequest, res) => {
    const parsed = z.object({rawHl7: z.string().min(10).max(16_000)}).safeParse(req.body);
    if (!parsed.success) {
      res.status(400).json({error: 'Provide a valid HL7 v2 message starting with MSH|.'});
      return;
    }
    const actor = await resolveActor(req);
    res.status(201).json({message: await ingestHl7Message(parsed.data.rawHl7, actor.email, actor.name)});
  });

  router.get('/api/v1/enterprise/empi/duplicates', withSeed, requireAuth, async (_req, res) => {
    res.json(await findEmpiDuplicates());
  });

  router.post('/api/v1/enterprise/empi/merge', withSeed, requireAuth, async (req: AuthRequest, res) => {
    const actor = await resolveActor(req);
    if (!canApproveDisposition(actor.role)) {
      res.status(403).json({error: 'HIM Admin or Records Officer role required to merge patient charts.'});
      return;
    }
    const parsed = z
      .object({survivingMrn: z.string().min(1).max(64), retiredMrn: z.string().min(1).max(64), reason: z.string().max(300).optional()})
      .safeParse(req.body);
    if (!parsed.success) {
      res.status(400).json({error: 'Provide surviving and retired MRNs.'});
      return;
    }
    try {
      res.status(201).json({merge: await mergePatientCharts({...parsed.data, actorName: actor.name, actorEmail: actor.email})});
    } catch (err) {
      res.status(400).json({error: err instanceof Error ? err.message : 'Chart merge failed.'});
    }
  });

  router.post('/api/v1/enterprise/empi/merges/:id/unmerge', withSeed, requireAuth, async (req: AuthRequest, res) => {
    const actor = await resolveActor(req);
    if (!canApproveDisposition(actor.role)) {
      res.status(403).json({error: 'HIM Admin or Records Officer role required.'});
      return;
    }
    try {
      res.json({merge: await unmergePatientCharts(Number(req.params['id']), actor.name, actor.email)});
    } catch (err) {
      res.status(400).json({error: err instanceof Error ? err.message : 'Unmerge failed.'});
    }
  });

  // ═════════════════════════════════════════════════════════════════════════
  // 7. E-SIGNATURE ENVELOPES, STAFF ROI PORTAL TRIAGE & MULTI-TENANCY
  // ═════════════════════════════════════════════════════════════════════════
  router.get('/api/v1/enterprise/envelopes', withSeed, requireAuth, async (_req, res) => {
    res.json({envelopes: await listSignatureEnvelopes(), outbound: await listOutboundMessages()});
  });

  router.post('/api/v1/enterprise/envelopes', withSeed, requireAuth, async (req: AuthRequest, res) => {
    const parsed = z
      .object({
        title: z.string().min(2).max(180),
        targetType: z.enum(['DOCUMENT', 'VAULT_FILE']).default('VAULT_FILE'),
        targetId: z.number().int().positive(),
        targetUid: z.string().max(64).optional(),
        message: z.string().max(400).optional(),
        requireOtp: z.boolean().optional(),
        signers: z.array(z.object({signerName: z.string().min(2).max(120), signerEmail: z.string().email(), signerRole: z.string().max(30).optional()})).min(1).max(10),
      })
      .safeParse(req.body);
    if (!parsed.success) {
      res.status(400).json({error: 'Invalid signature envelope payload.'});
      return;
    }
    const actor = await resolveActor(req);
    const access = await authorizeEnterpriseTarget(actor, parsed.data.targetType, parsed.data.targetId);
    if (!access.allowed) {
      res.status(access.status ?? 403).json({error: access.error ?? 'Access denied.'});
      return;
    }
    res.status(201).json(await createSignatureEnvelope({...parsed.data, actorName: actor.name, actorEmail: actor.email}));
  });

  router.get('/api/v1/enterprise/roi-requests', withSeed, requireAuth, async (_req, res) => {
    res.json({requests: await listRoiRequestsForStaff()});
  });

  router.patch('/api/v1/enterprise/roi-requests/:id', withSeed, requireAuth, async (req: AuthRequest, res) => {
    const parsed = z
      .object({
        status: z.enum(['SUBMITTED', 'IDENTITY_VERIFIED', 'IN_FULFILLMENT', 'APPROVED_READY', 'DENIED']),
        reviewerNotes: z.string().max(400).optional(),
        fulfilledReleaseCode: z.string().max(64).optional(),
      })
      .safeParse(req.body);
    if (!parsed.success) {
      res.status(400).json({error: 'Invalid ROI request update.'});
      return;
    }
    const actor = await resolveActor(req);
    try {
      res.json({request: await updateRoiRequestStatus({id: Number(req.params['id']), ...parsed.data, actorName: actor.name, actorEmail: actor.email})});
    } catch (err) {
      res.status(404).json({error: err instanceof Error ? err.message : 'Request not found.'});
    }
  });

  router.get('/api/v1/enterprise/tenants', withSeed, requireAuth, async (_req, res) => {
    res.json({tenants: await listTenants()});
  });

  router.post('/api/v1/enterprise/tenants', withSeed, requireAuth, async (req: AuthRequest, res) => {
    const actor = await resolveActor(req);
    if (!isAdminRole(actor.role)) {
      res.status(403).json({error: 'Administrator role required to provision hospital tenants.'});
      return;
    }
    const parsed = z
      .object({
        slug: z.string().min(2).max(40),
        name: z.string().min(2).max(160),
        region: z.string().max(40).optional(),
        retentionDefaultYears: z.number().int().min(1).max(100).optional(),
        complianceProfile: z.string().max(60).optional(),
      })
      .safeParse(req.body);
    if (!parsed.success) {
      res.status(400).json({error: 'Invalid tenant payload.'});
      return;
    }
    try {
      res.status(201).json({tenant: await createTenant({...parsed.data, actorName: actor.name, actorEmail: actor.email})});
    } catch (err) {
      res.status(400).json({error: err instanceof Error ? err.message : 'Failed to provision tenant.'});
    }
  });

  router.get('/api/v1/enterprise/compliance-snapshot', withSeed, requireAuth, async (req: AuthRequest, res) => {
    const actor = await resolveActor(req);
    if (!canApproveDisposition(actor.role)) {
      res.status(403).json({error: 'Administrator or Executive role required.'});
      return;
    }
    res.json({snapshot: await buildComplianceReadinessSnapshot()});
  });

  return router;
}
