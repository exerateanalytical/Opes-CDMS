import express from 'express';
import {z} from 'zod';
import {requireAuth, type AuthRequest} from '../middleware/auth.ts';
import {
  dispatchSyncItem,
  getHealthNetworkConfigSummary,
  getSyncQueuePayload,
  listSyncQueue,
  queueFhirPushForDocument,
  retryPendingOrFailedSyncs,
  saveHealthNetworkConfig,
  testHealthNetworkConnection,
  updatePatientHealthId,
} from './health-network-service.ts';
import {upsertUser} from './repository.ts';

function isAdminRole(role?: string | null): boolean {
  return String(role || '').toUpperCase() === 'ADMIN';
}

function isClinicianOrAdmin(role?: string | null): boolean {
  const r = String(role || '').toUpperCase();
  return ['ADMIN', 'EXECUTIVE', 'PHYSICIAN', 'SURGEON', 'CLINICIAN', 'NURSE', 'PHARMACIST'].includes(r);
}

function extractRequestedTenantIdSafe(req: express.Request): number | null {
  const fromQuery = typeof req.query['tenantId'] === 'string' ? Number(req.query['tenantId']) : NaN;
  if (Number.isInteger(fromQuery) && fromQuery > 0) return fromQuery;
  const fromHeader = Number(req.headers['x-opes-tenant-id']);
  if (Number.isInteger(fromHeader) && fromHeader > 0) return fromHeader;
  return null;
}

export function createDoctorHealthRouter(withSeed: express.RequestHandler): express.Router {
  const router = express.Router();

  // ── OPES Health Network FHIR Document Delivery Config ──────────────────────
  router.get('/api/v1/health-network/config', withSeed, requireAuth, async (_req: AuthRequest, res) => {
    try {
      const config = await getHealthNetworkConfigSummary();
      res.json({config});
    } catch (err) {
      res.status(500).json({error: err instanceof Error ? err.message : 'Unable to load Health Network config'});
    }
  });

  router.put('/api/v1/health-network/config', withSeed, requireAuth, async (req: AuthRequest, res) => {
    const actor = await upsertUser(req.user!.uid, req.user!.email ?? '', req.user!.name ?? undefined);
    if (!isAdminRole(actor.role)) {
      res.status(403).json({error: 'Only Administrators can modify OPES Health Network settings.'});
      return;
    }
    const parsed = z
      .object({
        enabled: z.boolean(),
        baseUrl: z.string().trim().min(8).max(200),
        pushPath: z.string().trim().min(1).max(200),
        apiKey: z.string().max(400).optional(),
        clearApiKey: z.boolean().optional(),
        autoPushOnFinalize: z.boolean().default(true),
        environment: z.enum(['SANDBOX', 'PRODUCTION']).default('SANDBOX'),
        facilityNetworkId: z.string().max(120).optional().default(''),
      })
      .safeParse(req.body);
    if (!parsed.success) {
      res.status(400).json({error: 'Please check the endpoint URL, path, and settings.'});
      return;
    }
    try {
      const config = await saveHealthNetworkConfig(parsed.data, {
        name: actor.displayName,
        email: actor.email,
        role: actor.role,
      });
      res.json({config});
    } catch (err) {
      res.status(400).json({error: err instanceof Error ? err.message : 'Unable to save configuration'});
    }
  });

  router.post('/api/v1/health-network/test', withSeed, requireAuth, async (req: AuthRequest, res) => {
    const actor = await upsertUser(req.user!.uid, req.user!.email ?? '', req.user!.name ?? undefined);
    if (!isAdminRole(actor.role)) {
      res.status(403).json({error: 'Only Administrators can test the OPES Health Network connection.'});
      return;
    }
    try {
      const result = await testHealthNetworkConnection({
        name: actor.displayName,
        email: actor.email,
        role: actor.role,
      });
      res.json(result);
    } catch (err) {
      res.status(500).json({error: err instanceof Error ? err.message : 'Connection test failed'});
    }
  });

  router.get('/api/v1/health-network/queue', withSeed, requireAuth, async (req: AuthRequest, res) => {
    const actor = await upsertUser(req.user!.uid, req.user!.email ?? '', req.user!.name ?? undefined);
    if (!isClinicianOrAdmin(actor.role)) {
      res.status(403).json({error: 'Insufficient permissions to inspect Health Network sync queue.'});
      return;
    }
    try {
      const status = typeof req.query['status'] === 'string' ? req.query['status'] : 'ALL';
      const limit = req.query['limit'] ? Number(req.query['limit']) : 60;
      const items = await listSyncQueue({
        status,
        tenantId: extractRequestedTenantIdSafe(req),
        limit,
      });
      res.json({items});
    } catch (err) {
      res.status(500).json({error: err instanceof Error ? err.message : 'Unable to load sync queue'});
    }
  });

  router.get('/api/v1/health-network/queue/:id', withSeed, requireAuth, async (req: AuthRequest, res) => {
    const actor = await upsertUser(req.user!.uid, req.user!.email ?? '', req.user!.name ?? undefined);
    if (!isClinicianOrAdmin(actor.role)) {
      res.status(403).json({error: 'Insufficient permissions.'});
      return;
    }
    const id = Number(req.params['id']);
    if (!Number.isInteger(id) || id <= 0) {
      res.status(400).json({error: 'Invalid sync item ID.'});
      return;
    }
    try {
      const item = await getSyncQueuePayload(id);
      if (!item) {
        res.status(404).json({error: 'Sync item not found.'});
        return;
      }
      res.json({item});
    } catch (err) {
      res.status(500).json({error: err instanceof Error ? err.message : 'Unable to load FHIR payload'});
    }
  });

  router.post('/api/v1/health-network/queue/:id/retry', withSeed, requireAuth, async (req: AuthRequest, res) => {
    const actor = await upsertUser(req.user!.uid, req.user!.email ?? '', req.user!.name ?? undefined);
    if (!isAdminRole(actor.role)) {
      res.status(403).json({error: 'Only Administrators can retry Health Network deliveries.'});
      return;
    }
    const id = Number(req.params['id']);
    if (!Number.isInteger(id) || id <= 0) {
      res.status(400).json({error: 'Invalid sync item ID.'});
      return;
    }
    try {
      const outcome = await dispatchSyncItem(id);
      res.json(outcome);
    } catch (err) {
      res.status(400).json({error: err instanceof Error ? err.message : 'Retry failed'});
    }
  });

  router.post('/api/v1/health-network/retry-all', withSeed, requireAuth, async (req: AuthRequest, res) => {
    const actor = await upsertUser(req.user!.uid, req.user!.email ?? '', req.user!.name ?? undefined);
    if (!isAdminRole(actor.role)) {
      res.status(403).json({error: 'Only Administrators can flush the sync queue.'});
      return;
    }
    try {
      const result = await retryPendingOrFailedSyncs(30, {
        name: actor.displayName,
        email: actor.email,
        role: actor.role,
      });
      res.json(result);
    } catch (err) {
      res.status(500).json({error: err instanceof Error ? err.message : 'Queue retry failed'});
    }
  });

  router.post('/api/v1/health-network/documents/:id/push', withSeed, requireAuth, async (req: AuthRequest, res) => {
    const actor = await upsertUser(req.user!.uid, req.user!.email ?? '', req.user!.name ?? undefined);
    if (!isClinicianOrAdmin(actor.role)) {
      res.status(403).json({error: 'Only clinicians or administrators can push records to Health ID.'});
      return;
    }
    const id = Number(req.params['id']);
    if (!Number.isInteger(id) || id <= 0) {
      res.status(400).json({error: 'Invalid document ID.'});
      return;
    }
    try {
      const result = await queueFhirPushForDocument(
        id,
        {name: actor.displayName, email: actor.email, role: actor.role},
        {manual: true},
      );
      if (!result.queued) {
        res.status(400).json({error: result.reason || 'Document cannot be pushed.', reason: result.reason});
        return;
      }
      res.json({queued: true, syncItem: result.syncItem});
    } catch (err) {
      res.status(500).json({error: err instanceof Error ? err.message : 'Unable to queue Health ID push'});
    }
  });

  // ── Patient Health ID & Consent Update ────────────────────────────────────
  router.patch('/api/v1/patients/:mrn/health-id', withSeed, requireAuth, async (req: AuthRequest, res) => {
    const actor = await upsertUser(req.user!.uid, req.user!.email ?? '', req.user!.name ?? undefined);
    if (!isClinicianOrAdmin(actor.role)) {
      res.status(403).json({error: 'Insufficient permissions to update Health ID.'});
      return;
    }
    const parsed = z
      .object({
        opesHealthId: z.string().trim().max(80),
        healthIdConsent: z.boolean(),
      })
      .safeParse(req.body);
    if (!parsed.success) {
      res.status(400).json({error: 'Invalid Health ID details.'});
      return;
    }
    try {
      const updated = await updatePatientHealthId(req.params['mrn'] ?? '', parsed.data, {
        name: actor.displayName,
        email: actor.email,
        role: actor.role,
      });
      if (!updated) {
        res.status(404).json({error: 'Patient not found.'});
        return;
      }
      res.json({patient: updated});
    } catch (err) {
      res.status(500).json({error: err instanceof Error ? err.message : 'Unable to update Health ID'});
    }
  });

  return router;
}
