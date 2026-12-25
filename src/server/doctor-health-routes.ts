import express from 'express';
import {and, desc, eq, inArray, or, sql} from 'drizzle-orm';
import {z} from 'zod';
import {db} from '../db/index.ts';
import {
  clinicalOrders,
  documentInstances,
  documentTemplates,
  healthNetworkSyncQueue,
  patients,
} from '../db/schema.ts';
import {requireAuth, type AuthRequest} from '../middleware/auth.ts';
import {canFinalizeDocument} from '../shared/permissions.ts';
import {createClinicalOrder, extractRequestedTenantIdSafe} from './doctor-health-helpers.ts';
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
import {createDocumentFromTemplate, finalizeDocument, upsertUser} from './repository.ts';

function isAdminRole(role?: string | null): boolean {
  return String(role || '').toUpperCase() === 'ADMIN';
}

function isClinicianOrAdmin(role?: string | null): boolean {
  const r = String(role || '').toUpperCase();
  return ['ADMIN', 'EXECUTIVE', 'PHYSICIAN', 'SURGEON', 'CLINICIAN', 'NURSE', 'PHARMACIST'].includes(r);
}

export function createDoctorHealthRouter(withSeed: express.RequestHandler): express.Router {
  const router = express.Router();

  // ── OPES Health Network Integration Config ────────────────────────────────
  router.get('/api/v1/health-network/config', withSeed, requireAuth, async (req: AuthRequest, res) => {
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

  // ── Guided Doctor's Notes Consultation Save (SOAP + Orders + Auto-Push) ───
  router.post('/api/v1/doctor/consultations', withSeed, requireAuth, async (req: AuthRequest, res) => {
    const actor = await upsertUser(req.user!.uid, req.user!.email ?? '', req.user!.name ?? undefined);
    if (!isClinicianOrAdmin(actor.role)) {
      res.status(403).json({error: 'Only clinical staff can save consultation notes.'});
      return;
    }
    const parsed = z
      .object({
        patientMrn: z.string().trim().max(64).optional().default(''),
        patientName: z.string().trim().min(2).max(160),
        patientDob: z.string().trim().max(32).optional().default(''),
        encounterNumber: z.string().trim().max(64).optional().default(''),
        departmentCode: z.string().trim().max(24).optional().default('IM'),
        chiefComplaint: z.string().trim().max(1000).optional().default(''),
        subjective: z.string().trim().max(4000).optional().default(''),
        objective: z.string().trim().max(4000).optional().default(''),
        assessment: z.string().trim().max(2000).optional().default(''),
        diagnosisCode: z.string().trim().max(64).optional().default(''),
        plan: z.string().trim().max(4000).optional().default(''),
        followUp: z.string().trim().max(600).optional().default(''),
        vitals: z
          .object({
            bp: z.string().max(32).optional().default(''),
            hr: z.string().max(16).optional().default(''),
            rr: z.string().max(16).optional().default(''),
            temp: z.string().max(16).optional().default(''),
            spo2: z.string().max(16).optional().default(''),
            weight: z.string().max(16).optional().default(''),
            height: z.string().max(16).optional().default(''),
            pain: z.string().max(16).optional().default(''),
          })
          .optional()
          .default({bp: '', hr: '', rr: '', temp: '', spo2: '', weight: '', height: '', pain: ''}),
        orders: z
          .array(
            z.object({
              orderType: z.enum(['LAB', 'PHARMACY', 'IMAGING']),
              itemName: z.string().trim().min(1).max(200),
              dosageOrSpecimen: z.string().trim().max(200).optional().default(''),
              clinicalIndication: z.string().trim().max(400).optional().default(''),
              priority: z.enum(['ROUTINE', 'URGENT', 'STAT']).optional().default('ROUTINE'),
            }),
          )
          .max(30)
          .optional()
          .default([]),
        finalize: z.boolean().optional().default(false),
        pushToHealthId: z.boolean().optional().default(true),
      })
      .safeParse(req.body);
    if (!parsed.success) {
      res.status(400).json({error: 'Please check patient name and consultation fields.'});
      return;
    }

    try {
      const tenantId = extractRequestedTenantIdSafe(req);
      // Locate an appropriate SOAP / consultation note template
      const templates = await db
        .select({code: documentTemplates.code, documentType: documentTemplates.documentType})
        .from(documentTemplates)
        .orderBy(desc(documentTemplates.id))
        .limit(300);

      const chosenTpl =
        templates.find((t) => /SOAP|CONSULT/i.test(t.code)) ||
        templates.find((t) => t.documentType === 'NOTE' || t.documentType === 'CONSULTATION') ||
        templates[0];
      if (!chosenTpl) {
        res.status(400).json({error: 'No clinical note template found in the system.'});
        return;
      }

      const d = parsed.data;
      const formData: Record<string, unknown> = {
        consultation_mode: 'GUIDED_DOCTORS_NOTE',
        chief_complaint: d.chiefComplaint,
        subjective_history: d.subjective,
        objective_exam: d.objective,
        assessment_diagnosis: d.assessment,
        diagnosis_code: d.diagnosisCode,
        care_plan: d.plan,
        follow_up_instructions: d.followUp,
        vital_bp: d.vitals.bp,
        vital_hr: d.vitals.hr,
        vital_rr: d.vitals.rr,
        vital_temp: d.vitals.temp,
        vital_spo2: d.vitals.spo2,
        vital_weight: d.vitals.weight,
        vital_height: d.vitals.height,
        vital_pain: d.vitals.pain,
        linked_orders: d.orders,
        department_code: d.departmentCode,
      };

      let savedDoc = await createDocumentFromTemplate({
        templateCode: chosenTpl.code,
        patientName: d.patientName,
        patientMrn: d.patientMrn.toUpperCase(),
        patientDob: d.patientDob,
        encounterNumber: d.encounterNumber || `OPD-${Date.now().toString().slice(-6)}`,
        formData,
        authorUserId: actor.id,
        authorName: actor.displayName,
        authorEmail: actor.email,
        tenantId,
      });
      if (!savedDoc) {
        res.status(500).json({error: 'Failed to save consultation note.'});
        return;
      }

      const createdOrders = [];
      for (const ord of d.orders) {
        const orderRow = await createClinicalOrder({
          tenantId,
          orderType: ord.orderType,
          patientMrn: d.patientMrn.toUpperCase(),
          patientName: d.patientName,
          documentId: savedDoc.id,
          itemName: ord.itemName,
          dosageOrSpecimen: ord.dosageOrSpecimen,
          clinicalIndication: ord.clinicalIndication || d.assessment || d.chiefComplaint,
          priority: ord.priority,
          actor: {name: actor.displayName, email: actor.email},
        });
        createdOrders.push(orderRow);
      }

      let healthNetworkResult: {queued: boolean; reason?: string; syncUid?: string; status?: string} = {
        queued: false,
        reason: 'not_requested',
      };

      if (d.finalize && canFinalizeDocument(actor.role)) {
        const finalized = await finalizeDocument({
          id: savedDoc.id,
          actorUserId: actor.id,
          actorName: actor.displayName,
          actorEmail: actor.email,
        });
        if (finalized) {
          savedDoc = finalized;
          if (d.pushToHealthId) {
            const hn = await queueFhirPushForDocument(savedDoc.id, {
              name: actor.displayName,
              email: actor.email,
              role: actor.role,
            });
            healthNetworkResult = {
              queued: hn.queued,
              reason: hn.reason,
              syncUid: hn.syncItem?.syncUid,
              status: hn.syncItem?.status,
            };
          }
        }
      }

      res.status(201).json({
        document: savedDoc,
        orders: createdOrders,
        healthNetwork: healthNetworkResult,
      });
    } catch (err) {
      res.status(500).json({error: err instanceof Error ? err.message : 'Unable to save consultation'});
    }
  });

  // ── Doctor's Workspace Summary Metrics ────────────────────────────────────
  router.get('/api/v1/doctor/workspace-summary', withSeed, requireAuth, async (req: AuthRequest, res) => {
    try {
      const tenantId = extractRequestedTenantIdSafe(req);
      const docScope =
        tenantId && tenantId > 0
          ? or(eq(documentInstances.tenantId, tenantId), sql`${documentInstances.tenantId} IS NULL`)
          : undefined;
      const ordScope =
        tenantId && tenantId > 0
          ? or(eq(clinicalOrders.tenantId, tenantId), sql`${clinicalOrders.tenantId} IS NULL`)
          : undefined;

      const [pendingCosignRows, draftRows, orderRows, syncRows, linkedPatients] = await Promise.all([
        db
          .select({count: sql<number>`count(*)::int`})
          .from(documentInstances)
          .where(
            docScope
              ? and(docScope, inArray(documentInstances.status, ['IN_REVIEW', 'SIGNED']))
              : inArray(documentInstances.status, ['IN_REVIEW', 'SIGNED']),
          ),
        db
          .select({count: sql<number>`count(*)::int`})
          .from(documentInstances)
          .where(
            docScope
              ? and(docScope, eq(documentInstances.status, 'DRAFT'))
              : eq(documentInstances.status, 'DRAFT'),
          ),
        db
          .select({
            orderType: clinicalOrders.orderType,
            status: clinicalOrders.status,
          })
          .from(clinicalOrders)
          .where(ordScope),
        db
          .select({status: healthNetworkSyncQueue.status})
          .from(healthNetworkSyncQueue),
        db
          .select({count: sql<number>`count(*)::int`})
          .from(patients)
          .where(and(sql`length(trim(${patients.opesHealthId})) > 0`, eq(patients.healthIdConsent, true))),
      ]);

      const activeOrders = orderRows.filter((o) => o.status === 'ORDERED' || o.status === 'IN_PROGRESS');
      const rxOpen = activeOrders.filter((o) => o.orderType === 'PHARMACY').length;
      const labOpen = activeOrders.filter((o) => o.orderType === 'LAB').length;
      const imgOpen = activeOrders.filter((o) => o.orderType === 'IMAGING').length;

      res.json({
        pendingCosigns: pendingCosignRows[0]?.count ?? 0,
        draftNotes: draftRows[0]?.count ?? 0,
        rxOpen,
        labOpen,
        imgOpen,
        healthNetworkSent: syncRows.filter((s) => s.status === 'SENT').length,
        healthNetworkPending: syncRows.filter((s) => s.status === 'PENDING').length,
        healthNetworkFailed: syncRows.filter((s) => s.status === 'FAILED').length,
        consentedHealthIds: linkedPatients[0]?.count ?? 0,
      });
    } catch (err) {
      res.status(500).json({error: err instanceof Error ? err.message : 'Unable to load workspace summary'});
    }
  });

  return router;
}
