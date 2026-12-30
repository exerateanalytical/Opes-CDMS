/**
 * @module server/routes/ai-governance-routes
 *
 * Guarded server-side Document-Governance AI endpoints for OPES CDMS.
 *
 * Security & Governance Guarantees:
 * - Every route requires authenticated staff (`requireAuth`).
 * - Admin-controlled opt-in toggle (`aiAssistEnabled` in `platform_settings.feature_flags_json`).
 * - Server-side `@google/genai` Interactions API only (`gemini-helium`, `store: false`).
 * - Human-in-the-loop only: AI returns advisory drafts/proposals; never auto-signs,
 *   auto-redacts, auto-releases, or overwrites finalized records.
 * - Metadata-only chained audit trail (`AI_GOVERNANCE_ASSIST`): never logs raw PHI.
 */
import crypto from 'node:crypto';
import express from 'express';
import {and, desc, eq, ilike, or} from 'drizzle-orm';
import {z} from 'zod';
import {db} from '../../db/index.ts';
import {
  customTemplatePacks,
  departments,
  documentInstances,
  documentTemplates,
  policyDocuments,
  referralPackets,
} from '../../db/schema.ts';
import {requireAuth, type AuthRequest} from '../../middleware/auth.ts';
import {REGULATORY_TEMPLATE_PACKS} from '../../shared/cdms-leadership.ts';
import {isAdminRole} from '../../shared/permissions.ts';
import {appendChainedAuditEvent} from '../audit-chain.ts';
import {getCpanelOpsSettings, updateCpanelOpsSettings} from '../cpanel-ops-service.ts';
import {upsertUser} from '../repository.ts';
import {
  AI_GOVERNANCE_MODEL,
  AiGovernanceError,
  answerCitedPolicyQuestion,
  coachDocumentPreSign,
  detectPiiRedactionSuggestions,
  draftFormTemplateFromPrompt,
  explainClinicalDocumentPlainLanguage,
  explainRegulatoryPackDiff,
  isGeminiConfigured,
  summarizeReferralPacket,
} from '../services/opes-ai-governance.ts';
import {evaluateTenantRecordAccess} from '../tenant-context.ts';
import {aiSuggestLimiter} from './route-context.ts';

async function resolveActor(req: AuthRequest) {
  const u = await upsertUser(req.user!.uid, req.user!.email ?? '', req.user!.name ?? undefined);
  return {uid: u.uid, email: u.email, name: u.displayName || u.email, role: u.role};
}

function sendAiError(res: express.Response, err: unknown) {
  if (err instanceof AiGovernanceError) {
    res.status(err.statusCode).json({error: err.message, code: 'AI_GOVERNANCE_ERROR'});
    return;
  }
  const message = err instanceof Error ? err.message : 'AI governance request failed.';
  res.status(500).json({error: message, code: 'AI_GOVERNANCE_INTERNAL'});
}

async function auditAiInvocation(params: {
  actorName: string;
  actorEmail: string;
  feature: string;
  status: 'SUCCESS' | 'ERROR';
  durationMs: number;
  documentId?: number | null;
  meta?: Record<string, unknown>;
}) {
  try {
    await appendChainedAuditEvent({
      documentId: params.documentId ?? null,
      action: 'AI_GOVERNANCE_ASSIST',
      actorName: params.actorName,
      actorEmail: params.actorEmail,
      details: {
        feature: params.feature,
        model: AI_GOVERNANCE_MODEL,
        store: false,
        status: params.status,
        durationMs: params.durationMs,
        humanReviewRequired: true,
        ...(params.meta ?? {}),
      },
    });
  } catch {
    // Non-fatal: do not mask primary AI error if audit write transiently fails.
  }
}

async function requireAiAssistEnabled(
  _req: express.Request,
  res: express.Response,
  next: express.NextFunction,
) {
  try {
    const ops = await getCpanelOpsSettings();
    if (ops.featureFlags['aiAssistEnabled'] === false) {
      res.status(403).json({
        error: 'AI Assist is currently disabled by administrator policy.',
        code: 'AI_ASSIST_DISABLED',
      });
      return;
    }
    next();
  } catch {
    res.status(503).json({
      error: 'Unable to verify AI governance policy settings.',
      code: 'AI_SETTINGS_UNAVAILABLE',
    });
  }
}

export function createAiGovernanceRouter(
  withSeedMiddleware: express.RequestHandler,
): express.Router {
  const router = express.Router();

  // Status & policy visibility (authenticated staff)
  router.get('/api/v1/ai-governance/status', requireAuth, async (req: AuthRequest, res) => {
    try {
      const [ops, actor] = await Promise.all([getCpanelOpsSettings(), resolveActor(req)]);
      res.json({
        enabled: ops.featureFlags['aiAssistEnabled'] !== false,
        geminiConfigured: isGeminiConfigured(),
        model: AI_GOVERNANCE_MODEL,
        storeEnabled: false,
        humanReviewRequired: true,
        canManageSettings: isAdminRole(actor.role),
      });
    } catch (err) {
      sendAiError(res, err);
    }
  });

  // Lightweight database pickers for the AI Studio UI
  router.get('/api/v1/ai-governance/context', requireAuth, withSeedMiddleware, async (_req: AuthRequest, res) => {
    try {
      const [docs, referrals, policies, deptRows, customPacks] = await Promise.all([
        db
          .select({
            id: documentInstances.id,
            uid: documentInstances.uid,
            title: documentInstances.title,
            documentType: documentInstances.documentType,
            departmentCode: documentInstances.departmentCode,
            status: documentInstances.status,
            tenantId: documentInstances.tenantId,
          })
          .from(documentInstances)
          .orderBy(desc(documentInstances.updatedAt))
          .limit(80),
        db
          .select({
            id: referralPackets.id,
            packetCode: referralPackets.packetCode,
            toFacilityName: referralPackets.toFacilityName,
            urgency: referralPackets.urgency,
            status: referralPackets.status,
            tenantId: referralPackets.tenantId,
          })
          .from(referralPackets)
          .orderBy(desc(referralPackets.createdAt))
          .limit(80),
        db
          .select({id: policyDocuments.id})
          .from(policyDocuments)
          .where(eq(policyDocuments.status, 'PUBLISHED')),
        db
          .select({code: departments.code, name: departments.name})
          .from(departments),
        db
          .select()
          .from(customTemplatePacks)
          .orderBy(desc(customTemplatePacks.createdAt))
          .limit(30),
      ]);
      const scopedDocs = docs
        .filter((d) => evaluateTenantRecordAccess(d.tenantId).allowed)
        .slice(0, 40)
        .map(({tenantId: _t, ...rest}) => rest);
      const scopedReferrals = referrals
        .filter((r) => evaluateTenantRecordAccess(r.tenantId).allowed)
        .slice(0, 40)
        .map(({tenantId: _t, ...rest}) => rest);
      const builtInPacks = REGULATORY_TEMPLATE_PACKS.map((p) => ({
        packCode: p.packCode,
        title: p.title,
        authority: p.authority,
        previousVersion: p.previousVersion,
        latestVersion: p.latestVersion,
        highlightChanges: p.highlightChanges,
      }));
      const seenCodes = new Set(builtInPacks.map((p) => p.packCode));
      const mergedPacks = [
        ...builtInPacks,
        ...customPacks
          .filter((p) => !seenCodes.has(p.packCode))
          .map((p) => ({
            packCode: p.packCode,
            title: p.title,
            authority: p.authority,
            previousVersion: p.previousVersion,
            latestVersion: p.latestVersion,
            highlightChanges: p.highlightChangesJson || [],
          })),
      ];
      res.json({
        documents: scopedDocs,
        referrals: scopedReferrals,
        publishedPolicyCount: policies.length,
        departments: deptRows,
        regulatoryPacks: mergedPacks,
      });
    } catch (err) {
      sendAiError(res, err);
    }
  });

  // Admin opt-in/out toggle
  router.patch('/api/v1/ai-governance/settings', requireAuth, async (req: AuthRequest, res) => {
    try {
      const actor = await resolveActor(req);
      if (!isAdminRole(actor.role)) {
        res.status(403).json({error: 'Administrator privileges are required to change AI governance policy.'});
        return;
      }
      const parsed = z.object({aiAssistEnabled: z.boolean()}).safeParse(req.body);
      if (!parsed.success) {
        res.status(400).json({error: 'Provide aiAssistEnabled as a boolean.'});
        return;
      }
      await updateCpanelOpsSettings({
        featureFlags: {aiAssistEnabled: parsed.data.aiAssistEnabled},
        actorName: actor.name,
        actorEmail: actor.email,
      });
      await appendChainedAuditEvent({
        action: 'AI_GOVERNANCE_SETTINGS_UPDATED',
        actorName: actor.name,
        actorEmail: actor.email,
        details: {aiAssistEnabled: parsed.data.aiAssistEnabled},
      });
      res.json({enabled: parsed.data.aiAssistEnabled});
    } catch (err) {
      sendAiError(res, err);
    }
  });

  // 1. AI PII Detection for ROI Redaction Studio (proposals only)
  router.post(
    '/api/v1/ai-governance/pii-redaction-scan',
    requireAuth,
    aiSuggestLimiter,
    requireAiAssistEnabled,
    async (req: AuthRequest, res) => {
      const started = Date.now();
      const actor = await resolveActor(req);
      const parsed = z
        .object({
          text: z.string().max(24000).optional(),
          pdfBase64: z.string().max(14_000_000).optional(),
          reason: z.string().max(300).optional(),
        })
        .safeParse(req.body);
      if (!parsed.success) {
        res.status(400).json({error: 'Invalid PII scan request payload.'});
        return;
      }
      try {
        const result = await detectPiiRedactionSuggestions({
          text: parsed.data.text,
          pdfBase64: parsed.data.pdfBase64,
          reason: parsed.data.reason,
        });
        await auditAiInvocation({
          actorName: actor.name,
          actorEmail: actor.email,
          feature: 'PII_REDACTION_SCAN',
          status: 'SUCCESS',
          durationMs: Date.now() - started,
          meta: {
            sourceType: parsed.data.pdfBase64 ? 'PDF' : 'TEXT',
            findingsCount: result.findings.length,
          },
        });
        res.json(result);
      } catch (err) {
        await auditAiInvocation({
          actorName: actor.name,
          actorEmail: actor.email,
          feature: 'PII_REDACTION_SCAN',
          status: 'ERROR',
          durationMs: Date.now() - started,
        });
        sendAiError(res, err);
      }
    },
  );

  // 2. Pre-Sign Form Quality & Deficiency Coach
  router.post(
    '/api/v1/ai-governance/presign-coach',
    requireAuth,
    aiSuggestLimiter,
    requireAiAssistEnabled,
    async (req: AuthRequest, res) => {
      const started = Date.now();
      const actor = await resolveActor(req);
      const parsed = z
        .object({
          documentId: z.number().int().positive().optional(),
          title: z.string().max(200).optional(),
          documentType: z.string().max(40).optional(),
          departmentCode: z.string().max(20).optional(),
          formText: z.string().max(14000).optional(),
        })
        .safeParse(req.body);
      if (!parsed.success) {
        res.status(400).json({error: 'Invalid pre-sign coach payload.'});
        return;
      }
      try {
        let payload = {
          title: parsed.data.title || 'Draft Clinical Document',
          documentType: parsed.data.documentType || 'FORM',
          departmentCode: parsed.data.departmentCode || 'GEN',
          patientMrn: '',
          patientName: '',
          status: 'DRAFT',
          requiresCosign: false,
          hasCosign: false,
          formData: (parsed.data.formText ? {freeText: parsed.data.formText} : {}) as Record<string, unknown>,
        };
        if (parsed.data.documentId) {
          const [doc] = await db
            .select()
            .from(documentInstances)
            .where(eq(documentInstances.id, parsed.data.documentId))
            .limit(1);
          if (!doc) {
            res.status(404).json({error: 'Document not found.'});
            return;
          }
          if (!evaluateTenantRecordAccess(doc.tenantId).allowed) {
            res.status(403).json({error: 'Cross-tenant document access denied.'});
            return;
          }
          payload = {
            title: doc.title,
            documentType: doc.documentType,
            departmentCode: doc.departmentCode,
            patientMrn: doc.patientMrn,
            patientName: doc.patientName,
            status: doc.status,
            requiresCosign: doc.requiresCosign,
            hasCosign: Boolean(doc.cosignedAt),
            formData: (doc.formData || {}) as Record<string, unknown>,
          };
        } else if (!parsed.data.formText?.trim()) {
          res.status(400).json({error: 'Select a document or paste draft form content to review.'});
          return;
        }
        const result = await coachDocumentPreSign(payload);
        await auditAiInvocation({
          actorName: actor.name,
          actorEmail: actor.email,
          feature: 'PRESIGN_COACH',
          status: 'SUCCESS',
          durationMs: Date.now() - started,
          documentId: parsed.data.documentId ?? null,
          meta: {verdict: result.verdict, issuesCount: result.issues.length},
        });
        res.json(result);
      } catch (err) {
        await auditAiInvocation({
          actorName: actor.name,
          actorEmail: actor.email,
          feature: 'PRESIGN_COACH',
          status: 'ERROR',
          durationMs: Date.now() - started,
          documentId: parsed.data.documentId ?? null,
        });
        sendAiError(res, err);
      }
    },
  );

  // 3. Plain-Language Consent & Discharge Explainer (Multilingual)
  router.post(
    '/api/v1/ai-governance/plain-language',
    requireAuth,
    aiSuggestLimiter,
    requireAiAssistEnabled,
    async (req: AuthRequest, res) => {
      const started = Date.now();
      const actor = await resolveActor(req);
      const parsed = z
        .object({
          documentId: z.number().int().positive().optional(),
          title: z.string().max(200).optional(),
          documentType: z.string().max(40).optional(),
          language: z.string().min(2).max(60).default('English'),
          text: z.string().max(16000).optional(),
        })
        .safeParse(req.body);
      if (!parsed.success) {
        res.status(400).json({error: 'Invalid plain-language request payload.'});
        return;
      }
      try {
        let title = parsed.data.title || 'Clinical Document';
        let documentType = parsed.data.documentType || 'CONSENT';
        let formSummary = (parsed.data.text || '').trim();
        if (parsed.data.documentId) {
          const [doc] = await db
            .select()
            .from(documentInstances)
            .where(eq(documentInstances.id, parsed.data.documentId))
            .limit(1);
          if (!doc) {
            res.status(404).json({error: 'Document not found.'});
            return;
          }
          if (!evaluateTenantRecordAccess(doc.tenantId).allowed) {
            res.status(403).json({error: 'Cross-tenant document access denied.'});
            return;
          }
          title = doc.title;
          documentType = doc.documentType;
          formSummary = formSummary || JSON.stringify(doc.formData || {});
        }
        const result = await explainClinicalDocumentPlainLanguage({
          title,
          documentType,
          language: parsed.data.language,
          formSummary,
        });
        await auditAiInvocation({
          actorName: actor.name,
          actorEmail: actor.email,
          feature: 'PLAIN_LANGUAGE_EXPLAINER',
          status: 'SUCCESS',
          durationMs: Date.now() - started,
          documentId: parsed.data.documentId ?? null,
          meta: {language: result.language},
        });
        res.json(result);
      } catch (err) {
        await auditAiInvocation({
          actorName: actor.name,
          actorEmail: actor.email,
          feature: 'PLAIN_LANGUAGE_EXPLAINER',
          status: 'ERROR',
          durationMs: Date.now() - started,
          documentId: parsed.data.documentId ?? null,
        });
        sendAiError(res, err);
      }
    },
  );

  // 4. Referral Packet Auto-Summarizer
  router.post(
    '/api/v1/ai-governance/referral-summary',
    requireAuth,
    aiSuggestLimiter,
    requireAiAssistEnabled,
    async (req: AuthRequest, res) => {
      const started = Date.now();
      const actor = await resolveActor(req);
      const parsed = z
        .object({
          referralId: z.number().int().positive().optional(),
          packetCode: z.string().max(60).optional(),
          urgency: z.string().max(24).optional(),
          toFacilityName: z.string().max(160).optional(),
          clinicalSummary: z.string().max(12000).optional(),
        })
        .safeParse(req.body);
      if (!parsed.success) {
        res.status(400).json({error: 'Invalid referral summary request.'});
        return;
      }
      try {
        let packetCode = parsed.data.packetCode || 'DRAFT-REF';
        let urgency = parsed.data.urgency || 'ROUTINE';
        let toFacilityName = parsed.data.toFacilityName || 'Receiving Clinic';
        let clinicalSummary = parsed.data.clinicalSummary || '';
        let attachedDocs: Array<{title: string; templateCode: string; status: string}> = [];

        if (parsed.data.referralId) {
          const [ref] = await db
            .select()
            .from(referralPackets)
            .where(eq(referralPackets.id, parsed.data.referralId))
            .limit(1);
          if (!ref) {
            res.status(404).json({error: 'Referral packet not found.'});
            return;
          }
          if (!evaluateTenantRecordAccess(ref.tenantId).allowed) {
            res.status(403).json({error: 'Cross-tenant referral access denied.'});
            return;
          }
          packetCode = ref.packetCode;
          urgency = ref.urgency;
          toFacilityName = ref.toFacilityName;
          clinicalSummary = clinicalSummary || ref.clinicalSummary;
          attachedDocs = (ref.documentSnapshotsJson || []).map((d) => ({
            title: d.title,
            templateCode: d.templateCode,
            status: d.status,
          }));
        } else if (!clinicalSummary.trim()) {
          res.status(400).json({error: 'Select a referral packet or paste a clinical summary.'});
          return;
        }

        const result = await summarizeReferralPacket({
          packetCode,
          urgency,
          toFacilityName,
          clinicalSummary,
          attachedDocs,
        });
        await auditAiInvocation({
          actorName: actor.name,
          actorEmail: actor.email,
          feature: 'REFERRAL_SUMMARY',
          status: 'SUCCESS',
          durationMs: Date.now() - started,
          meta: {attachedDocCount: attachedDocs.length, urgency},
        });
        res.json(result);
      } catch (err) {
        await auditAiInvocation({
          actorName: actor.name,
          actorEmail: actor.email,
          feature: 'REFERRAL_SUMMARY',
          status: 'ERROR',
          durationMs: Date.now() - started,
        });
        sendAiError(res, err);
      }
    },
  );

  // 5A. AI Form Builder (Draft JSON only — never writes to DB until human approves)
  router.post(
    '/api/v1/ai-governance/draft-template',
    requireAuth,
    aiSuggestLimiter,
    requireAiAssistEnabled,
    async (req: AuthRequest, res) => {
      const started = Date.now();
      const actor = await resolveActor(req);
      const parsed = z
        .object({
          prompt: z.string().min(10).max(4000),
          departmentCode: z.string().max(16).default('GEN'),
        })
        .safeParse(req.body);
      if (!parsed.success) {
        res.status(400).json({error: 'Describe the form you want to draft (10–4000 characters).'});
        return;
      }
      try {
        const result = await draftFormTemplateFromPrompt(parsed.data);
        await auditAiInvocation({
          actorName: actor.name,
          actorEmail: actor.email,
          feature: 'DRAFT_FORM_TEMPLATE',
          status: 'SUCCESS',
          durationMs: Date.now() - started,
          meta: {
            departmentCode: result.departmentCode,
            sectionCount: result.schemaJson.sections.length,
          },
        });
        res.json(result);
      } catch (err) {
        await auditAiInvocation({
          actorName: actor.name,
          actorEmail: actor.email,
          feature: 'DRAFT_FORM_TEMPLATE',
          status: 'ERROR',
          durationMs: Date.now() - started,
        });
        sendAiError(res, err);
      }
    },
  );

  // 5A-Save. Explicit Human Approval Step: save reviewed AI-drafted template to catalog
  router.post(
    '/api/v1/ai-governance/draft-template/save',
    requireAuth,
    aiSuggestLimiter,
    async (req: AuthRequest, res) => {
      try {
        const actor = await resolveActor(req);
        const parsed = z
          .object({
            code: z.string().min(3).max(48),
            title: z.string().min(3).max(160),
            departmentCode: z.string().min(1).max(20),
            documentType: z.string().min(2).max(32),
            category: z.string().min(2).max(80),
            description: z.string().max(500).default(''),
            requiresCosign: z.boolean().default(false),
            schemaJson: z.object({
              sections: z.array(
                z.object({
                  id: z.string().min(1),
                  title: z.string().min(1),
                  fields: z.array(
                    z.object({
                      key: z.string().min(1),
                      label: z.string().min(1),
                      type: z.string().min(1),
                      required: z.boolean().optional(),
                      options: z.array(z.string()).optional(),
                      placeholder: z.string().optional(),
                      span: z.number().int().min(1).max(4).optional(),
                    }),
                  ),
                }),
              ),
            }),
          })
          .safeParse(req.body);
        if (!parsed.success) {
          res.status(400).json({error: 'Invalid template draft schema.'});
          return;
        }
        const [dept] = await db
          .select({code: departments.code})
          .from(departments)
          .where(eq(departments.code, parsed.data.departmentCode.toUpperCase()))
          .limit(1);
        if (!dept) {
          res.status(400).json({error: `Unknown department code: ${parsed.data.departmentCode}.`});
          return;
        }

        const baseCode = parsed.data.code
          .toUpperCase()
          .replace(/[^A-Z0-9-]+/g, '-')
          .replace(/^-+|-+$/g, '')
          .slice(0, 38) || 'AI-FORM';
        const existing = await db
          .select({id: documentTemplates.id})
          .from(documentTemplates)
          .where(eq(documentTemplates.code, baseCode))
          .limit(1);
        const finalCode =
          existing.length > 0
            ? `${baseCode}-${crypto.randomBytes(2).toString('hex').toUpperCase()}`
            : baseCode;

        const [created] = await db
          .insert(documentTemplates)
          .values({
            code: finalCode,
            title: parsed.data.title.trim(),
            departmentCode: dept.code,
            documentType: parsed.data.documentType.toUpperCase(),
            category: parsed.data.category.trim(),
            currentVersion: '1.0',
            status: 'ACTIVE',
            description: parsed.data.description.trim() || parsed.data.title.trim(),
            requiresCosign: parsed.data.requiresCosign,
            isCustom: true,
            createdByEmail: actor.email,
            schemaJson: parsed.data.schemaJson,
          })
          .returning();

        await appendChainedAuditEvent({
          templateCode: created!.code,
          action: 'AI_TEMPLATE_DRAFT_SAVED',
          actorName: actor.name,
          actorEmail: actor.email,
          details: {
            departmentCode: created!.departmentCode,
            sectionCount: parsed.data.schemaJson.sections.length,
          },
        });
        res.status(201).json({template: created});
      } catch (err) {
        sendAiError(res, err);
      }
    },
  );

  // 5B. Regulatory Pack Diff Explainer
  router.post(
    '/api/v1/ai-governance/pack-diff-explain',
    requireAuth,
    aiSuggestLimiter,
    requireAiAssistEnabled,
    async (req: AuthRequest, res) => {
      const started = Date.now();
      const actor = await resolveActor(req);
      const parsed = z
        .object({packCode: z.string().min(2).max(60)})
        .safeParse(req.body);
      if (!parsed.success) {
        res.status(400).json({error: 'Provide a valid regulatory packCode.'});
        return;
      }
      const builtInPack = REGULATORY_TEMPLATE_PACKS.find((p) => p.packCode === parsed.data.packCode);
      let pack:
        | {
            packCode: string;
            title: string;
            authority: string;
            previousVersion: string;
            latestVersion: string;
            highlightChanges: string[];
          }
        | undefined = builtInPack;
      if (!pack) {
        const [custom] = await db
          .select()
          .from(customTemplatePacks)
          .where(eq(customTemplatePacks.packCode, parsed.data.packCode))
          .limit(1);
        if (custom) {
          pack = {
            packCode: custom.packCode,
            title: custom.title,
            authority: custom.authority,
            previousVersion: custom.previousVersion,
            latestVersion: custom.latestVersion,
            highlightChanges: custom.highlightChangesJson || [],
          };
        }
      }
      if (!pack) {
        res.status(404).json({error: 'Regulatory template pack not found.'});
        return;
      }
      try {
        const result = await explainRegulatoryPackDiff({
          packCode: pack.packCode,
          title: pack.title,
          authority: pack.authority,
          previousVersion: pack.previousVersion,
          latestVersion: pack.latestVersion,
          highlightChanges: pack.highlightChanges,
        });
        await auditAiInvocation({
          actorName: actor.name,
          actorEmail: actor.email,
          feature: 'PACK_DIFF_EXPLAINER',
          status: 'SUCCESS',
          durationMs: Date.now() - started,
          meta: {packCode: pack.packCode, latestVersion: pack.latestVersion},
        });
        res.json(result);
      } catch (err) {
        await auditAiInvocation({
          actorName: actor.name,
          actorEmail: actor.email,
          feature: 'PACK_DIFF_EXPLAINER',
          status: 'ERROR',
          durationMs: Date.now() - started,
        });
        sendAiError(res, err);
      }
    },
  );

  // 6. Cited Policy & SOP Q&A (strictly grounded in PUBLISHED policy_documents)
  router.post(
    '/api/v1/ai-governance/policy-qa',
    requireAuth,
    aiSuggestLimiter,
    requireAiAssistEnabled,
    async (req: AuthRequest, res) => {
      const started = Date.now();
      const actor = await resolveActor(req);
      const parsed = z
        .object({question: z.string().min(4).max(1500)})
        .safeParse(req.body);
      if (!parsed.success) {
        res.status(400).json({error: 'Enter a policy or SOP question (4–1500 characters).'});
        return;
      }
      try {
        const keywords = parsed.data.question
          .split(/\W+/)
          .map((w) => w.trim())
          .filter((w) => w.length >= 4)
          .slice(0, 5);

        let matched = await db
          .select({
            policyCode: policyDocuments.policyCode,
            title: policyDocuments.title,
            version: policyDocuments.version,
            departmentCode: policyDocuments.departmentCode,
            summary: policyDocuments.summary,
            bodyMarkdown: policyDocuments.bodyMarkdown,
          })
          .from(policyDocuments)
          .where(
            keywords.length > 0
              ? and(
                  eq(policyDocuments.status, 'PUBLISHED'),
                  or(
                    ...keywords.flatMap((kw) => [
                      ilike(policyDocuments.title, `%${kw}%`),
                      ilike(policyDocuments.summary, `%${kw}%`),
                      ilike(policyDocuments.bodyMarkdown, `%${kw}%`),
                    ]),
                  ),
                )
              : eq(policyDocuments.status, 'PUBLISHED'),
          )
          .limit(18);

        const corpus =
          matched.length > 0
            ? matched
            : await db
                .select({
                  policyCode: policyDocuments.policyCode,
                  title: policyDocuments.title,
                  version: policyDocuments.version,
                  departmentCode: policyDocuments.departmentCode,
                  summary: policyDocuments.summary,
                  bodyMarkdown: policyDocuments.bodyMarkdown,
                })
                .from(policyDocuments)
                .where(eq(policyDocuments.status, 'PUBLISHED'))
                .orderBy(desc(policyDocuments.updatedAt))
                .limit(12);

        const result = await answerCitedPolicyQuestion({
          question: parsed.data.question,
          policies: corpus,
        });
        await auditAiInvocation({
          actorName: actor.name,
          actorEmail: actor.email,
          feature: 'POLICY_SOP_QA',
          status: 'SUCCESS',
          durationMs: Date.now() - started,
          meta: {
            corpusSize: corpus.length,
            citationCount: result.citations.length,
            grounded: result.groundedInApprovedPolicies,
          },
        });
        res.json(result);
      } catch (err) {
        await auditAiInvocation({
          actorName: actor.name,
          actorEmail: actor.email,
          feature: 'POLICY_SOP_QA',
          status: 'ERROR',
          durationMs: Date.now() - started,
        });
        sendAiError(res, err);
      }
    },
  );

  return router;
}
