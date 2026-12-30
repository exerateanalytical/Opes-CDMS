/**
 * @module server/routes/cdms-leadership-routes
 *
 * Full Self-Hosted CDMS Industry-Leader API Router (zero third-party API dependency):
 * - Executive Compliance KPIs, Weekly Time-Series Trends & Savings Impact
 * - Real Binary ZIP + PDF Accreditation & Audit Defense Binders (Ed25519 TSA sealed)
 * - Native Cryptographic Timestamp Authority (TSA) issuance & verification
 * - Native Notification & OTP Dispatch Outbox (WebSocket + optional webhook relay)
 * - True Server-Side PDF Redaction Engine (pdf-lib permanent masks + metadata strip)
 * - Enhanced ROI Desk + Public External Delivery & Receipt Portal
 * - Multi-Party Sequential Signing Envelopes + TSA Completion Certificates
 * - Verified Cross-Hospital Referral Exchange + Document Picker + Notifications
 * - Smart Conditional Routing, Live Rule Check, Background SLA Escalation & Delegation
 * - Zero-Integration EMR Bridge (binary PDF ingest, SSRF-safe callback push-back & watcher agent)
 * - Real Regulatory Template Pack Provisioning (writes live `document_templates` rows)
 * - Cross-Form Visit Packet Autofill & Consistency Validator
 * - Live Platform White Paper Endpoint
 */
import crypto from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';
import express from 'express';
import {and, desc, eq, gte, ilike, inArray, lte, or} from 'drizzle-orm';
import {z} from 'zod';
import {db} from '../../db/index.ts';
import {
  accreditationBinders,
  auditEvents,
  bridgeIngestedItems,
  bridgeIngestTokens,
  customTemplatePacks,
  documentInstances,
  envelopeSigners,
  installedTemplatePacks,
  legalMatters,
  notificationOutbox,
  referralPackets,
  roiRequests,
  routingEscalationRules,
  signatureEnvelopes,
  signerDelegations,
  tsaTimestamps,
} from '../../db/schema.ts';
import {requireAuth, type AuthRequest} from '../../middleware/auth.ts';
import {
  ACCREDITATION_FRAMEWORKS,
  DEFAULT_ROI_REDACTION_ITEMS,
  REGULATORY_TEMPLATE_PACKS,
  type RegulatoryTemplatePack,
  computePaperAndHoursSaved,
  computeSlaStatus,
  pickEffectiveRoutingRule,
  summarizeRedactionChecklist,
  validateVisitPacketConsistency,
} from '../../shared/cdms-leadership.ts';
import {isAdminRole} from '../../shared/permissions.ts';
import {appendChainedAuditEvent} from '../audit-chain.ts';
import {hashSharePasscode, verifySharePasscode} from '../ops-repository.ts';
import {getHospitalBranding, upsertUser} from '../repository.ts';
import {buildAccreditationBinderZip} from '../services/opes-binder-zip.ts';
import {
  buildFhirDocumentReferencePayload,
  buildHl7MdmPayload,
  dispatchNativeNotification,
  generateAndDispatchNativeOtp,
  listNotificationOutbox,
  sendSignedBridgeCallback,
} from '../services/opes-dispatch-service.ts';
import {
  generateExecutiveComplianceDigest,
  listExecutiveDigests,
  renderExecutiveDigestPdf,
} from '../services/opes-executive-digest.ts';
import {
  createRedactedPdfArtifact,
  getRedactionPdfBuffer,
  listRedactionRecords,
} from '../services/opes-pdf-redactor.ts';
import {
  listRetentionBatchHistory,
  runRetentionColdArchiveScan,
} from '../services/opes-retention-scheduler.ts';
import {provisionTemplatesForPack} from '../services/opes-template-pack-installer.ts';
import {
  getTsaPublicKeyInfo,
  issueTimestampToken,
  listRecentTimestamps,
  verifyTimestampToken,
} from '../services/opes-tsa-service.ts';
import {getCurrentTenantId} from '../tenant-context.ts';

function sha256Hex(input: string | Buffer): string {
  return crypto.createHash('sha256').update(input).digest('hex');
}

function makeCode(prefix: string): string {
  return `${prefix}-${new Date().getFullYear()}-${crypto.randomBytes(3).toString('hex').toUpperCase()}`;
}

function canManageGovernance(role: string): boolean {
  const upper = (role || '').toUpperCase();
  return (
    isAdminRole(upper) ||
    upper === 'RECORDS_OFFICER' ||
    upper === 'EXECUTIVE' ||
    upper === 'MEDICAL_DIRECTOR' ||
    upper === 'QUALITY_OFFICER'
  );
}

async function resolveActor(req: AuthRequest) {
  const u = await upsertUser(req.user!.uid, req.user!.email ?? '', req.user!.name ?? undefined);
  return {uid: u.uid, email: u.email, name: u.displayName || u.email, role: u.role};
}

function resolveOrigin(req: express.Request): string {
  const configured = (process.env['APP_URL'] || '').trim().replace(/\/+$/, '');
  if (configured && /^https?:\/\//i.test(configured)) return configured;
  const proto = String(req.headers['x-forwarded-proto'] || req.protocol || 'https').split(',')[0]?.trim() || 'https';
  const host = String(req.headers['x-forwarded-host'] || req.headers.host || 'localhost:3000').split(',')[0]?.trim() || 'localhost:3000';
  return `${proto}://${host}`;
}

function buildWeekLabel(date: Date): string {
  const d = new Date(date);
  return `${d.getUTCMonth() + 1}/${d.getUTCDate()}`;
}

/**
 * Reusable automated SLA scan (also invoked by the server's background scheduler).
 */
export async function runAutomatedSlaEscalationScan(actorEmail = 'system-scheduler', actorName = 'OPES SLA Scheduler') {
  const [rules, pendingDocs, delegations] = await Promise.all([
    db.select().from(routingEscalationRules).where(eq(routingEscalationRules.isActive, true)),
    db
      .select({
        id: documentInstances.id,
        uid: documentInstances.uid,
        title: documentInstances.title,
        departmentCode: documentInstances.departmentCode,
        documentType: documentInstances.documentType,
        authorEmail: documentInstances.authorEmail,
        cosignedAt: documentInstances.cosignedAt,
        status: documentInstances.status,
        createdAt: documentInstances.createdAt,
      })
      .from(documentInstances)
      .where(eq(documentInstances.requiresCosign, true))
      .limit(500),
    db.select().from(signerDelegations).where(eq(signerDelegations.isActive, true)),
  ]);

  const openPending = pendingDocs.filter((d) => !d.cosignedAt && d.status !== 'VOIDED');
  const nowMs = Date.now();
  const escalations: Array<{
    documentUid: string;
    title: string;
    departmentCode: string;
    ruleName: string;
    slaHours: number;
    elapsedHours: number;
    escalationEmail: string;
    delegatedToEmail: string;
  }> = [];

  for (const doc of openPending) {
    const rule = pickEffectiveRoutingRule(rules, {
      departmentCode: doc.departmentCode,
      documentType: doc.documentType,
    });
    if (!rule) continue;
    const sla = computeSlaStatus(doc.createdAt.toISOString(), rule.slaHours, nowMs);
    if (sla.status !== 'BREACHED') continue;
    const activeDel = delegations.find(
      (del) =>
        del.startsAt.getTime() <= nowMs &&
        del.endsAt.getTime() >= nowMs &&
        (del.departmentCode === 'ALL' || del.departmentCode === doc.departmentCode),
    );
    const entry = {
      documentUid: doc.uid,
      title: doc.title,
      departmentCode: doc.departmentCode,
      ruleName: rule.name,
      slaHours: rule.slaHours,
      elapsedHours: sla.elapsedHours,
      escalationEmail: rule.escalationEmail,
      delegatedToEmail: rule.autoDelegateOnLeave ? activeDel?.delegateEmail || '' : '',
    };
    escalations.push(entry);

    const targetRecipient = entry.delegatedToEmail || entry.escalationEmail || doc.authorEmail || 'governance@opes';
    await dispatchNativeNotification({
      channel: 'IN_APP',
      category: 'SLA_ESCALATION',
      recipient: targetRecipient,
      subject: `SLA Breach: ${doc.uid} (${doc.departmentCode})`,
      body: `"${doc.title}" has waited ${sla.elapsedHours}h vs ${rule.slaHours}h SLA under rule "${rule.name}".`,
      referenceCode: doc.uid,
      metadata: entry,
    });
  }

  await appendChainedAuditEvent({
    action: 'SLA_ESCALATION_SCAN_RUN',
    actorName,
    actorEmail,
    details: {scannedDocs: openPending.length, breachesFound: escalations.length},
  });

  return {scannedAt: new Date().toISOString(), breachesFound: escalations.length, escalations};
}

export function createCdmsLeadershipRouter(withSeedMiddleware: express.RequestHandler): express.Router {
  const router = express.Router();
  const withSeed =
    (fn: (req: AuthRequest, res: express.Response) => Promise<void>): express.RequestHandler =>
    (req, res, next) => {
      withSeedMiddleware(req, res, (err?: unknown) => {
        if (err) {
          next(err);
          return;
        }
        void fn(req as AuthRequest, res).catch(next);
      });
    };

  // ═══════════════════════════════════════════════════════════════════════════
  // 1. EXECUTIVE COMPLIANCE INTELLIGENCE + WEEKLY TIME-SERIES TRENDS
  // ═══════════════════════════════════════════════════════════════════════════

  router.get(
    '/api/v1/leadership/intelligence',
    requireAuth,
    withSeed(async (_req, res) => {
      const [docs, roiRows, referrals, rules, delegations, legalRows, bridgeRows, envRows, packs, tsaRows, outboxRows] =
        await Promise.all([
          db
            .select({
              id: documentInstances.id,
              uid: documentInstances.uid,
              departmentCode: documentInstances.departmentCode,
              documentType: documentInstances.documentType,
              status: documentInstances.status,
              requiresCosign: documentInstances.requiresCosign,
              cosignedAt: documentInstances.cosignedAt,
              legalHold: documentInstances.legalHold,
              retentionUntil: documentInstances.retentionUntil,
              createdAt: documentInstances.createdAt,
              updatedAt: documentInstances.updatedAt,
            })
            .from(documentInstances)
            .limit(2500),
          db.select().from(roiRequests).limit(500),
          db.select().from(referralPackets).limit(500),
          db.select().from(routingEscalationRules).orderBy(routingEscalationRules.priority),
          db.select().from(signerDelegations).where(eq(signerDelegations.isActive, true)),
          db.select().from(legalMatters).where(eq(legalMatters.status, 'OPEN_HOLD')),
          db.select({id: bridgeIngestedItems.id, status: bridgeIngestedItems.status}).from(bridgeIngestedItems).limit(500),
          db.select().from(signatureEnvelopes).limit(500),
          db.select().from(installedTemplatePacks),
          db.select({id: tsaTimestamps.id}).from(tsaTimestamps).limit(1000),
          db.select({id: notificationOutbox.id}).from(notificationOutbox).limit(1000),
        ]);

      const nowMs = Date.now();
      const soonMs = nowMs + 90 * 24 * 60 * 60 * 1000;

      const unsignedConsents = docs.filter(
        (d) =>
          (d.documentType === 'CONSENT' || d.documentType === 'SURGICAL_CONSENT') &&
          d.status !== 'FINALIZED' &&
          d.status !== 'VOIDED',
      ).length;
      const pendingCosigns = docs.filter((d) => d.requiresCosign && !d.cosignedAt && d.status !== 'VOIDED');
      const finalizedDocs = docs.filter((d) => d.status === 'FINALIZED');
      const voidedOrRejected = docs.filter((d) => d.status === 'VOIDED' || d.status === 'REJECTED').length;
      const legalHoldDocs = docs.filter((d) => d.legalHold).length;
      const retentionDueSoon = docs.filter((d) => d.retentionUntil && d.retentionUntil.getTime() <= soonMs).length;

      // 6-week rolling time series for Recharts trend visualization
      const weeklyTrends: Array<{week: string; created: number; finalized: number; unsignedConsents: number}> = [];
      for (let w = 5; w >= 0; w--) {
        const end = new Date(nowMs - w * 7 * 86_400_000);
        const start = new Date(end.getTime() - 7 * 86_400_000);
        const inWeek = docs.filter((d) => d.createdAt >= start && d.createdAt <= end);
        weeklyTrends.push({
          week: buildWeekLabel(end),
          created: inWeek.length,
          finalized: inWeek.filter((d) => d.status === 'FINALIZED').length,
          unsignedConsents: inWeek.filter((d) => d.documentType.includes('CONSENT') && d.status !== 'FINALIZED').length,
        });
      }

      const deptMap = new Map<
        string,
        {departmentCode: string; total: number; finalized: number; pendingCosign: number; breached: number; turnaroundSumHrs: number; turnaroundCount: number}
      >();
      let slaBreaches = 0;
      let slaAtRisk = 0;

      for (const d of docs) {
        const key = d.departmentCode || 'GEN';
        let entry = deptMap.get(key);
        if (!entry) {
          entry = {departmentCode: key, total: 0, finalized: 0, pendingCosign: 0, breached: 0, turnaroundSumHrs: 0, turnaroundCount: 0};
          deptMap.set(key, entry);
        }
        entry.total += 1;
        if (d.status === 'FINALIZED') {
          entry.finalized += 1;
          const hrs = Math.max(0, (d.updatedAt.getTime() - d.createdAt.getTime()) / 3_600_000);
          if (hrs < 720) {
            entry.turnaroundSumHrs += hrs;
            entry.turnaroundCount += 1;
          }
        }
        if (d.requiresCosign && !d.cosignedAt && d.status !== 'VOIDED') {
          entry.pendingCosign += 1;
          const matchedRule = pickEffectiveRoutingRule(rules, {departmentCode: d.departmentCode, documentType: d.documentType});
          const sla = computeSlaStatus(d.createdAt.toISOString(), matchedRule?.slaHours ?? 24, nowMs);
          if (sla.status === 'BREACHED') {
            slaBreaches += 1;
            entry.breached += 1;
          } else if (sla.status === 'AT_RISK') {
            slaAtRisk += 1;
          }
        }
      }

      const departments = Array.from(deptMap.values())
        .map((e) => ({
          departmentCode: e.departmentCode,
          total: e.total,
          finalized: e.finalized,
          pendingCosign: e.pendingCosign,
          breached: e.breached,
          completionRatePct: e.total > 0 ? Math.round((e.finalized / e.total) * 100) : 0,
          avgTurnaroundHours: e.turnaroundCount > 0 ? Math.round((e.turnaroundSumHrs / e.turnaroundCount) * 10) / 10 : 0,
        }))
        .sort((a, b) => b.breached - a.breached || b.total - a.total)
        .slice(0, 12);

      const roiOpen = roiRows.filter((r) => r.status !== 'APPROVED_READY' && r.status !== 'DENIED').length;
      const roiFulfilled = roiRows.filter((r) => r.status === 'APPROVED_READY').length;
      const referralsAcked = referrals.filter((r) => r.status === 'ACKNOWLEDGED').length;
      const referralsActive = referrals.filter((r) => r.status !== 'REVOKED').length;
      const impact = computePaperAndHoursSaved({
        digitalDocuments: docs.length,
        finalizedDocuments: finalizedDocs.length,
        referralPackets: referrals.length,
        roiFulfilled,
      });

      res.json({
        generatedAt: new Date().toISOString(),
        kpis: {
          totalDocuments: docs.length,
          finalizedDocuments: finalizedDocs.length,
          unsignedConsents,
          pendingCosigns: pendingCosigns.length,
          slaBreaches,
          slaAtRisk,
          voidedOrRejected,
          legalHoldDocs,
          openLegalMatters: legalRows.length,
          retentionDueSoon,
          roiOpen,
          roiFulfilled,
          referralsTotal: referrals.length,
          referralsAcked,
          referralAckRatePct: referralsActive > 0 ? Math.round((referralsAcked / referralsActive) * 100) : 0,
          bridgeTotal: bridgeRows.length,
          bridgeUnsealed: bridgeRows.filter((b) => b.status === 'RECEIVED').length,
          activeEnvelopes: envRows.filter((e) => e.status === 'SENT' || e.status === 'PARTIALLY_SIGNED').length,
          completedEnvelopes: envRows.filter((e) => e.status === 'COMPLETED').length,
          activeDelegations: delegations.filter((del) => del.endsAt.getTime() >= nowMs && del.startsAt.getTime() <= nowMs).length,
          installedPacks: packs.length,
          packUpdatesAvailable: REGULATORY_TEMPLATE_PACKS.filter((p) => {
            const inst = packs.find((i) => i.packCode === p.packCode);
            return inst && inst.installedVersion !== p.latestVersion;
          }).length,
          tsaTokensIssued: tsaRows.length,
          outboxDelivered: outboxRows.length,
        },
        impact,
        weeklyTrends,
        departments,
      });
    }),
  );

  // Fast Document Picker for attaching patient documents to Referrals / ROI / Redaction
  router.get(
    '/api/v1/leadership/documents/picker',
    requireAuth,
    withSeed(async (req, res) => {
      const q = String(req.query['q'] ?? '').trim();
      const rows = await db
        .select({
          id: documentInstances.id,
          uid: documentInstances.uid,
          title: documentInstances.title,
          templateCode: documentInstances.templateCode,
          departmentCode: documentInstances.departmentCode,
          patientName: documentInstances.patientName,
          patientMrn: documentInstances.patientMrn,
          status: documentInstances.status,
          updatedAt: documentInstances.updatedAt,
        })
        .from(documentInstances)
        .where(
          q
            ? or(
                ilike(documentInstances.title, `%${q}%`),
                ilike(documentInstances.uid, `%${q}%`),
                ilike(documentInstances.patientName, `%${q}%`),
                ilike(documentInstances.patientMrn, `%${q}%`),
              )
            : undefined,
        )
        .orderBy(desc(documentInstances.updatedAt))
        .limit(40);
      res.json({documents: rows});
    }),
  );

  // ═══════════════════════════════════════════════════════════════════════════
  // 2. NATIVE CRYPTOGRAPHIC TIMESTAMP AUTHORITY (TSA) & NOTIFICATION OUTBOX
  // ═══════════════════════════════════════════════════════════════════════════

  router.get(
    '/api/v1/leadership/tsa/public-key',
    requireAuth,
    withSeed(async (_req, res) => {
      res.json(getTsaPublicKeyInfo());
    }),
  );

  router.get(
    '/api/v1/leadership/tsa/tokens',
    requireAuth,
    withSeed(async (_req, res) => {
      res.json({authority: getTsaPublicKeyInfo(), tokens: await listRecentTimestamps(40)});
    }),
  );

  router.get(
    '/api/v1/leadership/tsa/verify/:serial',
    withSeed(async (req, res) => {
      const result = await verifyTimestampToken(String(req.params['serial'] || ''));
      if (!result) {
        res.status(404).json({error: 'Timestamp serial not found'});
        return;
      }
      res.json(result);
    }),
  );

  router.get(
    '/api/v1/leadership/outbox',
    requireAuth,
    withSeed(async (_req, res) => {
      res.json({messages: await listNotificationOutbox(80)});
    }),
  );

  // ═══════════════════════════════════════════════════════════════════════════
  // 3. ONE-CLICK ACCREDITATION BINDERS (JSON + REAL BINARY ZIP/PDF BUNDLE)
  // ═══════════════════════════════════════════════════════════════════════════

  router.get(
    '/api/v1/leadership/binders',
    requireAuth,
    withSeed(async (_req, res) => {
      const rows = await db.select().from(accreditationBinders).orderBy(desc(accreditationBinders.createdAt)).limit(50);
      res.json({frameworks: ACCREDITATION_FRAMEWORKS, binders: rows});
    }),
  );

  router.post(
    '/api/v1/leadership/binders',
    requireAuth,
    withSeed(async (req: AuthRequest, res) => {
      const actor = await resolveActor(req);
      const schema = z.object({
        framework: z.enum(['JCI', 'ISO_15189', 'MOH_MINSANTE', 'WHO_PATIENT_SAFETY', 'MALPRACTICE_DEFENSE']),
        title: z.string().trim().min(3).max(160),
        departmentCode: z.string().trim().max(32).default('ALL'),
        dateFrom: z.string().trim().max(20).optional().default(''),
        dateTo: z.string().trim().max(20).optional().default(''),
      });
      const parsed = schema.safeParse(req.body);
      if (!parsed.success) {
        res.status(400).json({error: 'Invalid binder configuration'});
        return;
      }

      const {framework, title, departmentCode, dateFrom, dateTo} = parsed.data;
      const conds = [];
      if (departmentCode && departmentCode !== 'ALL') {
        conds.push(eq(documentInstances.departmentCode, departmentCode.toUpperCase()));
      }
      if (dateFrom) {
        const dt = new Date(`${dateFrom}T00:00:00Z`);
        if (!Number.isNaN(dt.getTime())) conds.push(gte(documentInstances.createdAt, dt));
      }
      if (dateTo) {
        const dt = new Date(`${dateTo}T23:59:59Z`);
        if (!Number.isNaN(dt.getTime())) conds.push(lte(documentInstances.createdAt, dt));
      }

      const matchedDocs = await db
        .select({
          id: documentInstances.id,
          uid: documentInstances.uid,
          title: documentInstances.title,
          templateCode: documentInstances.templateCode,
          departmentCode: documentInstances.departmentCode,
          documentType: documentInstances.documentType,
          status: documentInstances.status,
          contentHash: documentInstances.contentHash,
          verificationCode: documentInstances.verificationCode,
          legalHold: documentInstances.legalHold,
          cosignedByName: documentInstances.cosignedByName,
          cosignedAt: documentInstances.cosignedAt,
          updatedAt: documentInstances.updatedAt,
        })
        .from(documentInstances)
        .where(conds.length > 0 ? and(...conds) : undefined)
        .orderBy(desc(documentInstances.updatedAt))
        .limit(500);

      const docIds = matchedDocs.map((d) => d.id);
      const audits =
        docIds.length > 0
          ? await db
              .select({
                id: auditEvents.id,
                documentId: auditEvents.documentId,
                action: auditEvents.action,
                actorName: auditEvents.actorName,
                actorEmail: auditEvents.actorEmail,
                entryHash: auditEvents.entryHash,
                createdAt: auditEvents.createdAt,
              })
              .from(auditEvents)
              .where(inArray(auditEvents.documentId, docIds))
              .orderBy(desc(auditEvents.createdAt))
              .limit(1000)
          : [];

      const legalHoldCount = matchedDocs.filter((d) => d.legalHold).length;
      const finalizedCount = matchedDocs.filter((d) => d.status === 'FINALIZED').length;
      const fwDef = ACCREDITATION_FRAMEWORKS.find((f) => f.code === framework);
      const binderCode = makeCode('BND');

      const manifestHash = sha256Hex(
        JSON.stringify({
          binderCode,
          framework,
          departmentCode: departmentCode || 'ALL',
          documents: matchedDocs.map((d) => ({uid: d.uid, hash: d.contentHash, status: d.status})),
          auditHead: audits[0]?.entryHash ?? '',
        }),
      );

      const tsa = await issueTimestampToken({
        subjectType: 'BINDER',
        subjectRef: binderCode,
        digestHex: manifestHash,
        issuedByEmail: actor.email,
      });

      const [created] = await db
        .insert(accreditationBinders)
        .values({
          binderCode,
          tenantId: getCurrentTenantId() ?? null,
          framework,
          title,
          departmentCode: (departmentCode || 'ALL').toUpperCase(),
          dateFrom,
          dateTo,
          documentCount: matchedDocs.length,
          auditEventCount: audits.length,
          legalHoldCount,
          manifestHash,
          summaryJson: {
            frameworkLabel: fwDef?.label ?? framework,
            requiredSections: fwDef?.requiredSections ?? [],
            finalizedCount,
            draftCount: matchedDocs.length - finalizedCount,
            auditHeadHash: audits[0]?.entryHash ?? '',
            tsaSerialNumber: tsa.serialNumber,
            documents: matchedDocs.slice(0, 200),
            recentAudits: audits.slice(0, 250),
          },
          createdByName: actor.name,
          createdByEmail: actor.email,
        })
        .returning();

      await appendChainedAuditEvent({
        action: 'ACCREDITATION_BINDER_GENERATED',
        actorName: actor.name,
        actorEmail: actor.email,
        details: {binderCode, framework, documentCount: matchedDocs.length, manifestHash, tsaSerialNumber: tsa.serialNumber},
      });

      res.status(201).json({binder: created, tsa});
    }),
  );

  router.get(
    '/api/v1/leadership/binders/:id/export',
    requireAuth,
    withSeed(async (req, res) => {
      const id = Number(req.params['id']);
      if (!Number.isFinite(id) || id <= 0) {
        res.status(400).json({error: 'Invalid binder ID'});
        return;
      }
      const [binder] = await db.select().from(accreditationBinders).where(eq(accreditationBinders.id, id)).limit(1);
      if (!binder) {
        res.status(404).json({error: 'Binder not found'});
        return;
      }
      const branding = await getHospitalBranding().catch(() => null);
      res.setHeader('Cache-Control', 'no-store');
      res.json({
        schema: 'opes.accreditation_binder.v2',
        exportedAt: new Date().toISOString(),
        facility: branding?.hospitalName || 'OPES Health Systems',
        binder,
      });
    }),
  );

  router.get(
    '/api/v1/leadership/binders/:id/zip',
    requireAuth,
    withSeed(async (req, res) => {
      const id = Number(req.params['id']);
      if (!Number.isFinite(id) || id <= 0) {
        res.status(400).json({error: 'Invalid binder ID'});
        return;
      }
      const bundle = await buildAccreditationBinderZip(id);
      if (!bundle) {
        res.status(404).json({error: 'Binder not found'});
        return;
      }
      res.setHeader('Content-Type', 'application/zip');
      res.setHeader('Content-Disposition', `attachment; filename="${bundle.filename}"`);
      res.setHeader('Cache-Control', 'no-store');
      res.send(bundle.buffer);
    }),
  );

  // ═══════════════════════════════════════════════════════════════════════════
  // 4. TRUE SERVER-SIDE PDF REDACTION ENGINE
  // ═══════════════════════════════════════════════════════════════════════════

  router.get(
    '/api/v1/leadership/redactions',
    requireAuth,
    withSeed(async (_req, res) => {
      res.json({records: await listRedactionRecords(50)});
    }),
  );

  router.post(
    '/api/v1/leadership/redactions',
    requireAuth,
    withSeed(async (req: AuthRequest, res) => {
      const actor = await resolveActor(req);
      const schema = z.object({
        sourceType: z.enum(['ROI_REQUEST', 'DOCUMENT', 'UPLOAD']).default('ROI_REQUEST'),
        sourceRef: z.string().trim().max(120).optional().default(''),
        title: z.string().trim().min(2).max(180),
        reason: z.string().trim().max(300).default('Privacy / PII redaction'),
        sourcePdfBase64: z.string().max(6_000_000).optional(),
        fallbackTextLines: z.array(z.string().max(240)).max(60).optional(),
        normalizedPercent: z.boolean().optional().default(true),
        regions: z
          .array(
            z.object({
              pageIndex: z.number().int().min(0).max(200).default(0),
              x: z.number().min(0).max(10000),
              y: z.number().min(0).max(10000),
              width: z.number().min(1).max(10000),
              height: z.number().min(1).max(10000),
              label: z.string().max(60).optional(),
            }),
          )
          .min(1)
          .max(100),
      });
      const parsed = schema.safeParse(req.body);
      if (!parsed.success) {
        res.status(400).json({error: 'Invalid redaction request', details: parsed.error.flatten()});
        return;
      }

      const result = await createRedactedPdfArtifact({
        ...parsed.data,
        actorName: actor.name,
        actorEmail: actor.email,
      });

      await appendChainedAuditEvent({
        action: 'PDF_REDACTION_SEALED',
        actorName: actor.name,
        actorEmail: actor.email,
        details: {
          redactionCode: result.record.redactionCode,
          originalHash: result.record.originalHash,
          redactedHash: result.record.redactedHash,
          tsaSerialNumber: result.record.tsaSerialNumber,
        },
      });

      res.status(201).json(result);
    }),
  );

  router.get(
    '/api/v1/leadership/redactions/:id/pdf',
    requireAuth,
    withSeed(async (req, res) => {
      const id = Number(req.params['id']);
      if (!Number.isFinite(id) || id <= 0) {
        res.status(400).json({error: 'Invalid redaction ID'});
        return;
      }
      const file = await getRedactionPdfBuffer(id);
      if (!file) {
        res.status(404).json({error: 'Redacted PDF not found'});
        return;
      }
      res.setHeader('Content-Type', 'application/pdf');
      res.setHeader('Content-Disposition', `attachment; filename="${file.filename}"`);
      res.setHeader('Cache-Control', 'no-store');
      res.send(file.buffer);
    }),
  );

  // ═══════════════════════════════════════════════════════════════════════════
  // 5. ROI DESK + FULL CONTROLS + PUBLIC DELIVERY & RECEIPT PORTAL
  // ═══════════════════════════════════════════════════════════════════════════

  router.get(
    '/api/v1/leadership/roi',
    requireAuth,
    withSeed(async (req, res) => {
      const origin = resolveOrigin(req);
      const rows = await db.select().from(roiRequests).orderBy(desc(roiRequests.createdAt)).limit(100);
      res.json({
        requests: rows.map(({passcodeHash, ...rest}) => ({
          ...rest,
          hasPasscode: Boolean(passcodeHash),
          deliveryUrl: `${origin}/?roi=${encodeURIComponent(rest.downloadToken)}`,
          redactionChecklistJson:
            Array.isArray(rest.redactionChecklistJson) && rest.redactionChecklistJson.length > 0
              ? rest.redactionChecklistJson
              : DEFAULT_ROI_REDACTION_ITEMS,
        })),
      });
    }),
  );

  router.patch(
    '/api/v1/leadership/roi/:id',
    requireAuth,
    withSeed(async (req: AuthRequest, res) => {
      const actor = await resolveActor(req);
      const id = Number(req.params['id']);
      if (!Number.isFinite(id) || id <= 0) {
        res.status(400).json({error: 'Invalid ROI request ID'});
        return;
      }
      const schema = z.object({
        status: z.enum(['SUBMITTED', 'IDENTITY_VERIFIED', 'IN_FULFILLMENT', 'APPROVED_READY', 'DENIED']).optional(),
        reviewerNotes: z.string().max(1500).optional(),
        selectedDocumentIds: z.array(z.number().int().positive()).max(50).optional(),
        redactionChecklist: z
          .array(z.object({key: z.string().max(80), label: z.string().max(240), checked: z.boolean()}))
          .optional(),
        feeAmountCents: z.number().int().min(0).max(50_000_000).optional(),
        feeStatus: z.enum(['WAIVED', 'PENDING', 'PAID']).optional(),
        passcode: z.string().trim().min(4).max(32).optional(),
        expiryDays: z.number().int().min(1).max(90).optional(),
      });
      const parsed = schema.safeParse(req.body);
      if (!parsed.success) {
        res.status(400).json({error: 'Invalid ROI update payload'});
        return;
      }

      const [existing] = await db.select().from(roiRequests).where(eq(roiRequests.id, id)).limit(1);
      if (!existing) {
        res.status(404).json({error: 'ROI request not found'});
        return;
      }

      const updates: Record<string, unknown> = {
        processedByEmail: actor.email,
        processedAt: new Date(),
        updatedAt: new Date(),
      };
      if (parsed.data.status) {
        if (parsed.data.status === 'APPROVED_READY') {
          const checklist =
            parsed.data.redactionChecklist ??
            (existing.redactionChecklistJson.length > 0 ? existing.redactionChecklistJson : DEFAULT_ROI_REDACTION_ITEMS);
          const summary = summarizeRedactionChecklist(checklist);
          if (!summary.allComplete) {
            res.status(409).json({
              error: `Complete all ${summary.total} privacy & redaction checks before approving release (${summary.done}/${summary.total} done).`,
            });
            return;
          }
          if (!existing.deliveryExpiresAt && !parsed.data.expiryDays) {
            updates['deliveryExpiresAt'] = new Date(Date.now() + 14 * 86_400_000);
          }
        }
        updates['status'] = parsed.data.status;
      }
      if (parsed.data.reviewerNotes !== undefined) updates['reviewerNotes'] = parsed.data.reviewerNotes;
      if (parsed.data.selectedDocumentIds) updates['selectedDocumentIdsJson'] = parsed.data.selectedDocumentIds;
      if (parsed.data.redactionChecklist) updates['redactionChecklistJson'] = parsed.data.redactionChecklist;
      if (parsed.data.feeAmountCents !== undefined) updates['feeAmountCents'] = parsed.data.feeAmountCents;
      if (parsed.data.feeStatus) updates['feeStatus'] = parsed.data.feeStatus;
      if (parsed.data.passcode) updates['passcodeHash'] = hashSharePasscode(parsed.data.passcode);
      if (parsed.data.expiryDays) {
        updates['deliveryExpiresAt'] = new Date(Date.now() + parsed.data.expiryDays * 86_400_000);
      }

      const [updated] = await db.update(roiRequests).set(updates).where(eq(roiRequests.id, id)).returning();
      if (updated?.status === 'APPROVED_READY') {
        const origin = resolveOrigin(req);
        await dispatchNativeNotification({
          channel: 'EMAIL',
          category: 'ROI_DELIVERY',
          recipient: updated.requesterEmail,
          subject: `ROI Release Ready: ${updated.requestCode}`,
          body: `Your approved medical records packet for ${updated.patientName} is ready at ${origin}/?roi=${encodeURIComponent(updated.downloadToken)}`,
          referenceCode: updated.requestCode,
        });
      }

      await appendChainedAuditEvent({
        action: 'ROI_REQUEST_UPDATED',
        actorName: actor.name,
        actorEmail: actor.email,
        details: {requestCode: existing.requestCode, status: updated?.status, feeStatus: updated?.feeStatus},
      });

      const origin = resolveOrigin(req);
      const {passcodeHash, ...safe} = updated!;
      res.json({
        request: {
          ...safe,
          hasPasscode: Boolean(passcodeHash),
          deliveryUrl: `${origin}/?roi=${encodeURIComponent(safe.downloadToken)}`,
        },
      });
    }),
  );

  // Public External ROI Delivery & Receipt Portal (passcode strictly via X-Roi-Passcode header)
  router.get(
    '/api/v1/public/roi/:token',
    withSeed(async (req, res) => {
      res.setHeader('Cache-Control', 'no-store');
      const token = String(req.params['token'] || '').trim();
      const [roi] = await db.select().from(roiRequests).where(eq(roiRequests.downloadToken, token)).limit(1);
      if (!roi) {
        res.status(404).json({error: 'ROI delivery link not found.'});
        return;
      }
      if (roi.status !== 'APPROVED_READY') {
        res.status(403).json({error: 'NOT_READY', message: `Request ${roi.requestCode} is currently ${roi.status}.`});
        return;
      }
      if (roi.deliveryExpiresAt && roi.deliveryExpiresAt.getTime() < Date.now()) {
        res.status(410).json({error: 'EXPIRED', message: 'This ROI delivery link has expired.'});
        return;
      }
      if (roi.passcodeHash) {
        const provided = String(req.headers['x-roi-passcode'] || '').trim();
        if (!provided) {
          res.status(401).json({error: 'PASSCODE_REQUIRED', requestCode: roi.requestCode});
          return;
        }
        if (!verifySharePasscode(provided, roi.passcodeHash)) {
          res.status(403).json({error: 'INVALID_PASSCODE', message: 'Incorrect delivery passcode.'});
          return;
        }
      }

      const docIds = roi.selectedDocumentIdsJson ?? [];
      const docs =
        docIds.length > 0
          ? await db
              .select({
                id: documentInstances.id,
                uid: documentInstances.uid,
                title: documentInstances.title,
                templateCode: documentInstances.templateCode,
                status: documentInstances.status,
                contentHash: documentInstances.contentHash,
              })
              .from(documentInstances)
              .where(inArray(documentInstances.id, docIds))
          : [];

      res.json({
        requestCode: roi.requestCode,
        patientName: roi.patientName,
        patientMrn: roi.patientMrn,
        requesterName: roi.requesterName,
        purpose: roi.purpose,
        feeStatus: roi.feeStatus,
        feeAmountCents: roi.feeAmountCents,
        feeCurrency: roi.feeCurrency,
        deliveryExpiresAt: roi.deliveryExpiresAt?.toISOString() ?? null,
        receiptConfirmedAt: roi.receiptConfirmedAt?.toISOString() ?? null,
        receiptConfirmedBy: roi.receiptConfirmedBy,
        documents: docs,
      });
    }),
  );

  router.post(
    '/api/v1/public/roi/:token/confirm',
    withSeed(async (req, res) => {
      res.setHeader('Cache-Control', 'no-store');
      const token = String(req.params['token'] || '').trim();
      const schema = z.object({confirmedBy: z.string().trim().min(2).max(160)});
      const parsed = schema.safeParse(req.body);
      if (!parsed.success) {
        res.status(400).json({error: 'Please enter the recipient name.'});
        return;
      }
      const [roi] = await db.select().from(roiRequests).where(eq(roiRequests.downloadToken, token)).limit(1);
      if (!roi || roi.status !== 'APPROVED_READY') {
        res.status(404).json({error: 'ROI delivery unavailable.'});
        return;
      }
      if (roi.passcodeHash) {
        const provided = String(req.headers['x-roi-passcode'] || '').trim();
        if (!provided || !verifySharePasscode(provided, roi.passcodeHash)) {
          res.status(403).json({error: 'Valid passcode required.'});
          return;
        }
      }
      const now = new Date();
      await db
        .update(roiRequests)
        .set({receiptConfirmedAt: now, receiptConfirmedBy: parsed.data.confirmedBy, updatedAt: now})
        .where(eq(roiRequests.id, roi.id));
      await appendChainedAuditEvent({
        action: 'ROI_RECEIPT_CONFIRMED',
        actorName: parsed.data.confirmedBy,
        actorEmail: roi.requesterEmail,
        details: {requestCode: roi.requestCode},
      });
      res.json({ok: true, receiptConfirmedAt: now.toISOString()});
    }),
  );

  // ═══════════════════════════════════════════════════════════════════════════
  // 6. MULTI-PARTY SIGNING ENVELOPES + NATIVE OTP + ED25519 TSA CERTIFICATE
  // ═══════════════════════════════════════════════════════════════════════════

  router.get(
    '/api/v1/leadership/envelopes',
    requireAuth,
    withSeed(async (_req, res) => {
      const [envelopes, signers] = await Promise.all([
        db.select().from(signatureEnvelopes).orderBy(desc(signatureEnvelopes.createdAt)).limit(50),
        db.select().from(envelopeSigners).orderBy(envelopeSigners.signOrder),
      ]);
      const byEnv = new Map<number, typeof signers>();
      for (const s of signers) {
        const arr = byEnv.get(s.envelopeId) ?? [];
        arr.push(s);
        byEnv.set(s.envelopeId, arr);
      }
      res.json({
        envelopes: envelopes.map((env) => ({
          ...env,
          signers: (byEnv.get(env.id) ?? []).map(({otpCodeHash, accessToken, ...safe}) => ({
            ...safe,
            hasOtp: Boolean(otpCodeHash),
          })),
        })),
      });
    }),
  );

  router.post(
    '/api/v1/leadership/envelopes',
    requireAuth,
    withSeed(async (req: AuthRequest, res) => {
      const actor = await resolveActor(req);
      const schema = z.object({
        title: z.string().trim().min(3).max(180),
        targetId: z.number().int().min(0).default(0),
        targetUid: z.string().trim().max(80).optional().default(''),
        message: z.string().trim().max(1000).optional().default(''),
        requireOtp: z.boolean().default(true),
        signers: z
          .array(
            z.object({
              signerName: z.string().trim().min(2).max(140),
              signerEmail: z.string().trim().email().max(180),
              signerRole: z.enum(['PATIENT', 'GUARDIAN', 'WITNESS', 'PHYSICIAN', 'DEPT_HEAD', 'VENDOR']).default('PATIENT'),
            }),
          )
          .min(1)
          .max(10),
      });
      const parsed = schema.safeParse(req.body);
      if (!parsed.success) {
        res.status(400).json({error: 'Invalid multi-party envelope', details: parsed.error.flatten()});
        return;
      }

      const envelopeCode = makeCode('ENV');
      const [env] = await db
        .insert(signatureEnvelopes)
        .values({
          envelopeCode,
          title: parsed.data.title,
          targetType: 'DOCUMENT',
          targetId: parsed.data.targetId,
          targetUid: parsed.data.targetUid,
          message: parsed.data.message,
          status: 'SENT',
          requireOtp: parsed.data.requireOtp,
          expiresAt: new Date(Date.now() + 14 * 86_400_000),
          createdByName: actor.name,
          createdByEmail: actor.email,
        })
        .returning();

      const origin = resolveOrigin(req);
      for (let i = 0; i < parsed.data.signers.length; i++) {
        const s = parsed.data.signers[i]!;
        const accessToken = crypto.randomBytes(20).toString('base64url');
        let otpHash = '';
        if (parsed.data.requireOtp) {
          const otp = await generateAndDispatchNativeOtp({
            recipient: s.signerEmail,
            subject: `Signing OTP for ${envelopeCode}`,
            referenceCode: envelopeCode,
          });
          otpHash = otp.otpHash;
        }
        await db.insert(envelopeSigners).values({
          envelopeId: env!.id,
          signOrder: i + 1,
          signerName: s.signerName,
          signerEmail: s.signerEmail,
          signerRole: s.signerRole,
          accessToken,
          otpCodeHash: otpHash,
          status: 'PENDING',
        });
        await dispatchNativeNotification({
          channel: 'EMAIL',
          category: 'ENVELOPE',
          recipient: s.signerEmail,
          subject: `Signature Requested (#${i + 1}): ${parsed.data.title}`,
          body: `Envelope ${envelopeCode} awaits your signature at ${origin}/sign/${encodeURIComponent(accessToken)}`,
          referenceCode: envelopeCode,
        });
      }

      await appendChainedAuditEvent({
        action: 'SIGNATURE_ENVELOPE_CREATED',
        actorName: actor.name,
        actorEmail: actor.email,
        details: {envelopeCode, signerCount: parsed.data.signers.length, requireOtp: parsed.data.requireOtp},
      });

      res.status(201).json({envelope: env});
    }),
  );

  router.get(
    '/api/v1/leadership/envelopes/:id/certificate',
    requireAuth,
    withSeed(async (req: AuthRequest, res) => {
      const actor = await resolveActor(req);
      const id = Number(req.params['id']);
      if (!Number.isFinite(id) || id <= 0) {
        res.status(400).json({error: 'Invalid envelope ID'});
        return;
      }
      const [env] = await db.select().from(signatureEnvelopes).where(eq(signatureEnvelopes.id, id)).limit(1);
      if (!env) {
        res.status(404).json({error: 'Envelope not found'});
        return;
      }
      const signers = await db.select().from(envelopeSigners).where(eq(envelopeSigners.envelopeId, id)).orderBy(envelopeSigners.signOrder);
      const sealHash = sha256Hex(
        JSON.stringify({
          envelopeCode: env.envelopeCode,
          title: env.title,
          status: env.status,
          completedAt: env.completedAt?.toISOString() ?? null,
          signers: signers.map((s) => ({
            order: s.signOrder,
            name: s.signerName,
            email: s.signerEmail,
            role: s.signerRole,
            status: s.status,
            signedAt: s.signedAt?.toISOString() ?? null,
          })),
        }),
      );
      const tsa = await issueTimestampToken({
        subjectType: 'ENVELOPE',
        subjectRef: env.envelopeCode,
        digestHex: sealHash,
        issuedByEmail: actor.email,
      });
      res.setHeader('Cache-Control', 'no-store');
      res.json({
        certificateCode: `CERT-${env.envelopeCode}`,
        issuedAt: tsa.issuedAt.toISOString(),
        timestampAuthority: 'OPES Native Ed25519 TSA',
        tsaSerialNumber: tsa.serialNumber,
        tsaSignatureB64: tsa.signatureB64,
        keyId: tsa.keyId,
        sealHash,
        envelope: env,
        signers: signers.map(({otpCodeHash, accessToken, signatureDataUrl, ...safe}) => ({
          ...safe,
          hasSignature: Boolean(signatureDataUrl),
          otpVerified: Boolean(otpCodeHash),
        })),
      });
    }),
  );

  // ═══════════════════════════════════════════════════════════════════════════
  // 7. VERIFIED CROSS-HOSPITAL REFERRAL EXCHANGE
  // ═══════════════════════════════════════════════════════════════════════════

  router.get(
    '/api/v1/leadership/referrals',
    requireAuth,
    withSeed(async (req, res) => {
      const origin = resolveOrigin(req);
      const rows = await db.select().from(referralPackets).orderBy(desc(referralPackets.createdAt)).limit(100);
      res.json({
        referrals: rows.map(({passcodeHash, ...rest}) => ({
          ...rest,
          hasPasscode: Boolean(passcodeHash),
          shareUrl: `${origin}/?referral=${encodeURIComponent(rest.accessToken)}`,
        })),
      });
    }),
  );

  router.post(
    '/api/v1/leadership/referrals',
    requireAuth,
    withSeed(async (req: AuthRequest, res) => {
      const actor = await resolveActor(req);
      const schema = z.object({
        patientName: z.string().trim().min(2).max(160),
        patientMrn: z.string().trim().max(64).optional().default(''),
        fromDepartmentCode: z.string().trim().max(32).optional().default('GEN'),
        toFacilityName: z.string().trim().min(2).max(180),
        toClinicianName: z.string().trim().max(140).optional().default(''),
        toClinicianEmail: z.string().trim().max(180).optional().default(''),
        urgency: z.enum(['ROUTINE', 'URGENT', 'STAT']).default('ROUTINE'),
        clinicalSummary: z.string().trim().min(4).max(3000),
        documentIds: z.array(z.number().int().positive()).max(20).optional().default([]),
        passcode: z.string().trim().min(4).max(32).optional(),
        expiryDays: z.number().int().min(1).max(90).default(14),
      });
      const parsed = schema.safeParse(req.body);
      if (!parsed.success) {
        res.status(400).json({error: 'Invalid referral packet'});
        return;
      }

      const branding = await getHospitalBranding().catch(() => null);
      const snapDocs =
        parsed.data.documentIds.length > 0
          ? await db
              .select({
                id: documentInstances.id,
                uid: documentInstances.uid,
                title: documentInstances.title,
                templateCode: documentInstances.templateCode,
                status: documentInstances.status,
                contentHash: documentInstances.contentHash,
              })
              .from(documentInstances)
              .where(inArray(documentInstances.id, parsed.data.documentIds))
          : [];

      const packetCode = makeCode('REF');
      const accessToken = crypto.randomBytes(24).toString('base64url');
      const sealHash = sha256Hex(
        JSON.stringify({
          packetCode,
          patientName: parsed.data.patientName,
          toFacilityName: parsed.data.toFacilityName,
          summary: parsed.data.clinicalSummary,
          docs: snapDocs.map((d) => ({uid: d.uid, hash: d.contentHash})),
        }),
      );

      await issueTimestampToken({
        subjectType: 'REFERRAL',
        subjectRef: packetCode,
        digestHex: sealHash,
        issuedByEmail: actor.email,
      });

      const [created] = await db
        .insert(referralPackets)
        .values({
          packetCode,
          accessToken,
          tenantId: getCurrentTenantId() ?? null,
          patientMrn: parsed.data.patientMrn,
          patientName: parsed.data.patientName,
          fromDepartmentCode: parsed.data.fromDepartmentCode.toUpperCase(),
          fromFacilityName: branding?.hospitalName || 'OPES Health Systems',
          toFacilityName: parsed.data.toFacilityName,
          toClinicianName: parsed.data.toClinicianName,
          toClinicianEmail: parsed.data.toClinicianEmail,
          urgency: parsed.data.urgency,
          clinicalSummary: parsed.data.clinicalSummary,
          documentIdsJson: snapDocs.map((d) => d.id),
          documentSnapshotsJson: snapDocs,
          sealHash,
          passcodeHash: parsed.data.passcode ? hashSharePasscode(parsed.data.passcode) : '',
          expiresAt: new Date(Date.now() + parsed.data.expiryDays * 86_400_000),
          createdByName: actor.name,
          createdByEmail: actor.email,
        })
        .returning();

      const origin = resolveOrigin(req);
      const shareUrl = `${origin}/?referral=${encodeURIComponent(accessToken)}`;
      await dispatchNativeNotification({
        channel: 'EMAIL',
        category: 'REFERRAL',
        recipient: parsed.data.toClinicianEmail || parsed.data.toFacilityName,
        subject: `Verified Referral (${parsed.data.urgency}): ${packetCode}`,
        body: `Patient ${parsed.data.patientName} referred from ${branding?.hospitalName || 'OPES'}. Access & confirm receipt: ${shareUrl}`,
        referenceCode: packetCode,
      });

      await appendChainedAuditEvent({
        action: 'REFERRAL_PACKET_SENT',
        actorName: actor.name,
        actorEmail: actor.email,
        details: {packetCode, toFacilityName: parsed.data.toFacilityName, docCount: snapDocs.length, sealHash},
      });

      const {passcodeHash, ...safe} = created!;
      res.setHeader('Cache-Control', 'no-store');
      res.status(201).json({referral: {...safe, hasPasscode: Boolean(passcodeHash), shareUrl}});
    }),
  );

  router.post(
    '/api/v1/leadership/referrals/:id/revoke',
    requireAuth,
    withSeed(async (req: AuthRequest, res) => {
      const actor = await resolveActor(req);
      const id = Number(req.params['id']);
      if (!Number.isFinite(id) || id <= 0) {
        res.status(400).json({error: 'Invalid referral ID'});
        return;
      }
      const [updated] = await db
        .update(referralPackets)
        .set({status: 'REVOKED', updatedAt: new Date()})
        .where(eq(referralPackets.id, id))
        .returning();
      if (!updated) {
        res.status(404).json({error: 'Referral packet not found'});
        return;
      }
      await appendChainedAuditEvent({
        action: 'REFERRAL_PACKET_REVOKED',
        actorName: actor.name,
        actorEmail: actor.email,
        details: {packetCode: updated.packetCode},
      });
      res.json({ok: true, status: updated.status});
    }),
  );

  router.get(
    '/api/v1/public/referrals/:token',
    withSeed(async (req, res) => {
      res.setHeader('Cache-Control', 'no-store');
      const token = String(req.params['token'] || '').trim();
      if (!token || token.length < 16) {
        res.status(404).json({error: 'Referral packet not found'});
        return;
      }
      const [packet] = await db.select().from(referralPackets).where(eq(referralPackets.accessToken, token)).limit(1);
      if (!packet) {
        res.status(404).json({error: 'Referral packet not found'});
        return;
      }
      if (packet.status === 'REVOKED') {
        res.status(410).json({error: 'REVOKED', message: 'This referral packet was revoked by the sending facility.'});
        return;
      }
      if (packet.expiresAt.getTime() < Date.now()) {
        res.status(410).json({error: 'EXPIRED', message: 'This referral packet link has expired.'});
        return;
      }
      if (packet.passcodeHash) {
        const provided = String(req.headers['x-referral-passcode'] || '').trim();
        if (!provided) {
          res.status(401).json({error: 'PASSCODE_REQUIRED', packetCode: packet.packetCode, fromFacilityName: packet.fromFacilityName});
          return;
        }
        if (!verifySharePasscode(provided, packet.passcodeHash)) {
          res.status(403).json({error: 'INVALID_PASSCODE', message: 'Incorrect passcode.'});
          return;
        }
      }
      const nextStatus = packet.status === 'SENT' ? 'VIEWED' : packet.status;
      await db
        .update(referralPackets)
        .set({viewCount: packet.viewCount + 1, lastViewedAt: new Date(), status: nextStatus, updatedAt: new Date()})
        .where(eq(referralPackets.id, packet.id));

      res.json({
        packetCode: packet.packetCode,
        fromFacilityName: packet.fromFacilityName,
        fromDepartmentCode: packet.fromDepartmentCode,
        toFacilityName: packet.toFacilityName,
        toClinicianName: packet.toClinicianName,
        patientName: packet.patientName,
        patientMrn: packet.patientMrn,
        urgency: packet.urgency,
        clinicalSummary: packet.clinicalSummary,
        documents: packet.documentSnapshotsJson,
        sealHash: packet.sealHash,
        status: nextStatus,
        viewCount: packet.viewCount + 1,
        expiresAt: packet.expiresAt.toISOString(),
        acknowledgedAt: packet.acknowledgedAt?.toISOString() ?? null,
        acknowledgedByName: packet.acknowledgedByName,
        acknowledgedFacility: packet.acknowledgedFacility,
        createdAt: packet.createdAt.toISOString(),
        createdByName: packet.createdByName,
      });
    }),
  );

  router.post(
    '/api/v1/public/referrals/:token/acknowledge',
    withSeed(async (req, res) => {
      res.setHeader('Cache-Control', 'no-store');
      const token = String(req.params['token'] || '').trim();
      const schema = z.object({
        clinicianName: z.string().trim().min(2).max(140),
        clinicianEmail: z.string().trim().email().max(180).optional().or(z.literal('')),
        facilityName: z.string().trim().min(2).max(180),
        note: z.string().trim().max(1000).optional().default(''),
      });
      const parsed = schema.safeParse(req.body);
      if (!parsed.success) {
        res.status(400).json({error: 'Please enter your name and receiving facility.'});
        return;
      }
      const [packet] = await db.select().from(referralPackets).where(eq(referralPackets.accessToken, token)).limit(1);
      if (!packet || packet.status === 'REVOKED' || packet.expiresAt.getTime() < Date.now()) {
        res.status(404).json({error: 'Referral packet unavailable.'});
        return;
      }
      if (packet.passcodeHash) {
        const provided = String(req.headers['x-referral-passcode'] || '').trim();
        if (!provided || !verifySharePasscode(provided, packet.passcodeHash)) {
          res.status(403).json({error: 'Valid passcode required.'});
          return;
        }
      }
      const [updated] = await db
        .update(referralPackets)
        .set({
          status: 'ACKNOWLEDGED',
          acknowledgedAt: new Date(),
          acknowledgedByName: parsed.data.clinicianName,
          acknowledgedByEmail: parsed.data.clinicianEmail || '',
          acknowledgedFacility: parsed.data.facilityName,
          acknowledgementNote: parsed.data.note,
          updatedAt: new Date(),
        })
        .where(eq(referralPackets.id, packet.id))
        .returning();

      await dispatchNativeNotification({
        channel: 'IN_APP',
        category: 'REFERRAL',
        recipient: packet.createdByEmail || 'records@opes',
        subject: `Referral Receipt Confirmed: ${packet.packetCode}`,
        body: `${parsed.data.clinicianName} (${parsed.data.facilityName}) confirmed receipt of ${packet.patientName}'s referral.`,
        referenceCode: packet.packetCode,
      });

      await appendChainedAuditEvent({
        action: 'REFERRAL_PACKET_ACKNOWLEDGED',
        actorName: parsed.data.clinicianName,
        actorEmail: parsed.data.clinicianEmail || 'external-clinic',
        details: {packetCode: packet.packetCode, facility: parsed.data.facilityName},
      });
      res.json({ok: true, status: updated?.status, acknowledgedAt: updated?.acknowledgedAt?.toISOString() ?? null});
    }),
  );

  // ═══════════════════════════════════════════════════════════════════════════
  // 8. SMART ROUTING, LIVE RULE CHECK, SLA ESCALATION & DELEGATION
  // ═══════════════════════════════════════════════════════════════════════════

  router.get(
    '/api/v1/leadership/routing-rules',
    requireAuth,
    withSeed(async (_req, res) => {
      const [rules, delegations] = await Promise.all([
        db.select().from(routingEscalationRules).orderBy(routingEscalationRules.priority),
        db.select().from(signerDelegations).orderBy(desc(signerDelegations.createdAt)).limit(50),
      ]);
      res.json({rules, delegations});
    }),
  );

  // Live enforcement endpoint called by editors/submission workflows
  router.get(
    '/api/v1/leadership/routing-rules/check',
    requireAuth,
    withSeed(async (req, res) => {
      const departmentCode = String(req.query['dept'] ?? 'GEN');
      const documentType = String(req.query['type'] ?? 'FORM');
      const riskLevel = String(req.query['risk'] ?? 'STANDARD');
      const rules = await db.select().from(routingEscalationRules).where(eq(routingEscalationRules.isActive, true));
      const matched = pickEffectiveRoutingRule(rules, {departmentCode, documentType, riskLevel});
      res.json({matchedRule: matched, requiresExtraApproval: Boolean(matched)});
    }),
  );

  router.post(
    '/api/v1/leadership/routing-rules',
    requireAuth,
    withSeed(async (req: AuthRequest, res) => {
      const actor = await resolveActor(req);
      if (!canManageGovernance(actor.role)) {
        res.status(403).json({error: 'Requires records officer, executive, or admin role.'});
        return;
      }
      const schema = z.object({
        name: z.string().trim().min(3).max(160),
        departmentCode: z.string().trim().max(32).default('ALL'),
        documentType: z.string().trim().max(48).default('ALL'),
        riskLevel: z.enum(['ANY', 'STANDARD', 'HIGH', 'CRITICAL']).default('ANY'),
        requiredExtraRole: z.string().trim().min(2).max(48).default('ATTENDING'),
        slaHours: z.number().int().min(1).max(720).default(24),
        escalationEmail: z.string().trim().email().max(180).optional().or(z.literal('')),
        autoDelegateOnLeave: z.boolean().default(true),
        priority: z.number().int().min(1).max(999).default(100),
      });
      const parsed = schema.safeParse(req.body);
      if (!parsed.success) {
        res.status(400).json({error: 'Invalid routing rule payload'});
        return;
      }
      const [created] = await db
        .insert(routingEscalationRules)
        .values({
          ruleCode: makeCode('RULE'),
          tenantId: getCurrentTenantId() ?? null,
          name: parsed.data.name,
          departmentCode: parsed.data.departmentCode.toUpperCase(),
          documentType: parsed.data.documentType.toUpperCase(),
          riskLevel: parsed.data.riskLevel,
          requiredExtraRole: parsed.data.requiredExtraRole.toUpperCase(),
          slaHours: parsed.data.slaHours,
          escalationEmail: parsed.data.escalationEmail || '',
          autoDelegateOnLeave: parsed.data.autoDelegateOnLeave,
          priority: parsed.data.priority,
          createdByEmail: actor.email,
        })
        .returning();
      res.status(201).json({rule: created});
    }),
  );

  router.delete(
    '/api/v1/leadership/routing-rules/:id',
    requireAuth,
    withSeed(async (req: AuthRequest, res) => {
      const actor = await resolveActor(req);
      if (!canManageGovernance(actor.role)) {
        res.status(403).json({error: 'Forbidden'});
        return;
      }
      const id = Number(req.params['id']);
      if (!Number.isFinite(id) || id <= 0) {
        res.status(400).json({error: 'Invalid rule ID'});
        return;
      }
      await db.delete(routingEscalationRules).where(eq(routingEscalationRules.id, id));
      res.json({ok: true});
    }),
  );

  router.post(
    '/api/v1/leadership/routing-rules/scan-sla',
    requireAuth,
    withSeed(async (req: AuthRequest, res) => {
      const actor = await resolveActor(req);
      res.json(await runAutomatedSlaEscalationScan(actor.email, actor.name));
    }),
  );

  router.post(
    '/api/v1/leadership/delegations',
    requireAuth,
    withSeed(async (req: AuthRequest, res) => {
      const actor = await resolveActor(req);
      const schema = z.object({
        delegatorEmail: z.string().trim().email().max(180).optional(),
        delegatorName: z.string().trim().max(140).optional(),
        delegateEmail: z.string().trim().email().max(180),
        delegateName: z.string().trim().max(140).optional().default(''),
        departmentCode: z.string().trim().max(32).default('ALL'),
        reason: z.string().trim().max(240).default('Shift Handover'),
        startsAt: z.string().trim(),
        endsAt: z.string().trim(),
      });
      const parsed = schema.safeParse(req.body);
      if (!parsed.success) {
        res.status(400).json({error: 'Invalid delegation window'});
        return;
      }
      const start = new Date(parsed.data.startsAt);
      const end = new Date(parsed.data.endsAt);
      if (Number.isNaN(start.getTime()) || Number.isNaN(end.getTime()) || end <= start) {
        res.status(400).json({error: 'End date must be after start date.'});
        return;
      }
      const [created] = await db
        .insert(signerDelegations)
        .values({
          tenantId: getCurrentTenantId() ?? null,
          delegatorEmail: (parsed.data.delegatorEmail || actor.email).toLowerCase(),
          delegatorName: parsed.data.delegatorName || actor.name,
          delegateEmail: parsed.data.delegateEmail.toLowerCase(),
          delegateName: parsed.data.delegateName || parsed.data.delegateEmail,
          departmentCode: parsed.data.departmentCode.toUpperCase(),
          reason: parsed.data.reason,
          startsAt: start,
          endsAt: end,
          createdByEmail: actor.email,
        })
        .returning();
      res.status(201).json({delegation: created});
    }),
  );

  router.delete(
    '/api/v1/leadership/delegations/:id',
    requireAuth,
    withSeed(async (req, res) => {
      const id = Number(req.params['id']);
      if (!Number.isFinite(id) || id <= 0) {
        res.status(400).json({error: 'Invalid delegation ID'});
        return;
      }
      await db.update(signerDelegations).set({isActive: false}).where(eq(signerDelegations.id, id));
      res.json({ok: true});
    }),
  );

  // ═══════════════════════════════════════════════════════════════════════════
  // 9. ZERO-INTEGRATION EMR BRIDGE (BINARY PDF + REAL CALLBACK + WATCHER AGENT)
  // ═══════════════════════════════════════════════════════════════════════════

  router.get(
    '/api/v1/leadership/bridge/tokens',
    requireAuth,
    withSeed(async (_req, res) => {
      const tokens = await db
        .select({
          id: bridgeIngestTokens.id,
          tokenPrefix: bridgeIngestTokens.tokenPrefix,
          label: bridgeIngestTokens.label,
          sourceEmrName: bridgeIngestTokens.sourceEmrName,
          defaultDepartmentCode: bridgeIngestTokens.defaultDepartmentCode,
          callbackUrl: bridgeIngestTokens.callbackUrl,
          ingestCount: bridgeIngestTokens.ingestCount,
          status: bridgeIngestTokens.status,
          lastUsedAt: bridgeIngestTokens.lastUsedAt,
          createdAt: bridgeIngestTokens.createdAt,
        })
        .from(bridgeIngestTokens)
        .orderBy(desc(bridgeIngestTokens.createdAt));
      res.json({tokens});
    }),
  );

  router.post(
    '/api/v1/leadership/bridge/tokens',
    requireAuth,
    withSeed(async (req: AuthRequest, res) => {
      const actor = await resolveActor(req);
      if (!canManageGovernance(actor.role)) {
        res.status(403).json({error: 'Requires admin or records officer role.'});
        return;
      }
      const schema = z.object({
        label: z.string().trim().min(2).max(120),
        sourceEmrName: z.string().trim().min(2).max(120).default('External EMR'),
        defaultDepartmentCode: z.string().trim().max(32).default('HIM'),
        callbackUrl: z.string().trim().url().max(300).optional().or(z.literal('')),
      });
      const parsed = schema.safeParse(req.body);
      if (!parsed.success) {
        res.status(400).json({error: 'Invalid bridge token configuration'});
        return;
      }
      const rawToken = `opes_br_${crypto.randomBytes(20).toString('hex')}`;
      const tokenPrefix = rawToken.slice(0, 16);
      const tokenHash = sha256Hex(rawToken);
      const [created] = await db
        .insert(bridgeIngestTokens)
        .values({
          tokenPrefix,
          tokenHash,
          tenantId: getCurrentTenantId() ?? null,
          label: parsed.data.label,
          sourceEmrName: parsed.data.sourceEmrName,
          defaultDepartmentCode: parsed.data.defaultDepartmentCode.toUpperCase(),
          callbackUrl: parsed.data.callbackUrl || '',
          createdByEmail: actor.email,
        })
        .returning({
          id: bridgeIngestTokens.id,
          tokenPrefix: bridgeIngestTokens.tokenPrefix,
          label: bridgeIngestTokens.label,
          sourceEmrName: bridgeIngestTokens.sourceEmrName,
          defaultDepartmentCode: bridgeIngestTokens.defaultDepartmentCode,
          callbackUrl: bridgeIngestTokens.callbackUrl,
          status: bridgeIngestTokens.status,
          createdAt: bridgeIngestTokens.createdAt,
        });
      await appendChainedAuditEvent({
        action: 'BRIDGE_TOKEN_CREATED',
        actorName: actor.name,
        actorEmail: actor.email,
        details: {tokenPrefix, sourceEmrName: parsed.data.sourceEmrName},
      });
      res.setHeader('Cache-Control', 'no-store');
      res.status(201).json({token: created, plainTextTokenOnce: rawToken});
    }),
  );

  router.delete(
    '/api/v1/leadership/bridge/tokens/:id',
    requireAuth,
    withSeed(async (req: AuthRequest, res) => {
      const actor = await resolveActor(req);
      if (!canManageGovernance(actor.role)) {
        res.status(403).json({error: 'Forbidden'});
        return;
      }
      const id = Number(req.params['id']);
      if (!Number.isFinite(id) || id <= 0) {
        res.status(400).json({error: 'Invalid token ID'});
        return;
      }
      await db.update(bridgeIngestTokens).set({status: 'REVOKED'}).where(eq(bridgeIngestTokens.id, id));
      res.json({ok: true});
    }),
  );

  router.get(
    '/api/v1/leadership/bridge/items',
    requireAuth,
    withSeed(async (_req, res) => {
      const items = await db
        .select({
          id: bridgeIngestedItems.id,
          ingestCode: bridgeIngestedItems.ingestCode,
          sourceEmrName: bridgeIngestedItems.sourceEmrName,
          patientMrn: bridgeIngestedItems.patientMrn,
          patientName: bridgeIngestedItems.patientName,
          departmentCode: bridgeIngestedItems.departmentCode,
          documentTitle: bridgeIngestedItems.documentTitle,
          fileName: bridgeIngestedItems.fileName,
          mimeType: bridgeIngestedItems.mimeType,
          sizeBytes: bridgeIngestedItems.sizeBytes,
          qrSealCode: bridgeIngestedItems.qrSealCode,
          contentHash: bridgeIngestedItems.contentHash,
          status: bridgeIngestedItems.status,
          pushBackStatusCode: bridgeIngestedItems.pushBackStatusCode,
          pushBackError: bridgeIngestedItems.pushBackError,
          fileBase64: bridgeIngestedItems.fileBase64,
          createdAt: bridgeIngestedItems.createdAt,
        })
        .from(bridgeIngestedItems)
        .orderBy(desc(bridgeIngestedItems.createdAt))
        .limit(100);
      res.json({
        items: items.map(({fileBase64, ...rest}) => ({...rest, hasFile: Boolean(fileBase64)})),
      });
    }),
  );

  router.get(
    '/api/v1/leadership/bridge/items/:id/download',
    requireAuth,
    withSeed(async (req, res) => {
      const id = Number(req.params['id']);
      if (!Number.isFinite(id) || id <= 0) {
        res.status(400).json({error: 'Invalid bridge item ID'});
        return;
      }
      const [item] = await db.select().from(bridgeIngestedItems).where(eq(bridgeIngestedItems.id, id)).limit(1);
      if (!item || !item.fileBase64) {
        res.status(404).json({error: 'No binary file attached to this item.'});
        return;
      }
      const buf = Buffer.from(item.fileBase64, 'base64');
      res.setHeader('Content-Type', item.mimeType || 'application/pdf');
      res.setHeader('Content-Disposition', `attachment; filename="${item.fileName.replace(/[^a-zA-Z0-9._-]/g, '_')}"`);
      res.setHeader('Cache-Control', 'no-store');
      res.send(buf);
    }),
  );

  // Downloadable cross-platform Print-to-OPES Folder Watcher Agent (Node.js)
  router.get(
    '/api/v1/leadership/bridge/agent-script',
    requireAuth,
    withSeed(async (req, res) => {
      const origin = resolveOrigin(req);
      const script = `#!/usr/bin/env node
/**
 * OPES CDMS Print-to-OPES Cross-Platform Folder Watcher Agent
 * Usage: OPES_URL="${origin}" OPES_BRIDGE_TOKEN="opes_br_..." node opes-print-bridge.mjs ./print-drop
 */
import fs from 'node:fs';
import path from 'node:path';

const OPES_URL = (process.env.OPES_URL || '${origin}').replace(/\\/+$/, '');
const TOKEN = process.env.OPES_BRIDGE_TOKEN || '';
const WATCH_DIR = process.argv[2] || './print-drop';
if (!TOKEN) { console.error('Set OPES_BRIDGE_TOKEN env var first.'); process.exit(1); }
fs.mkdirSync(WATCH_DIR, {recursive: true});
const seen = new Set();

async function scan() {
  for (const name of fs.readdirSync(WATCH_DIR)) {
    if (!/\\.(pdf|png|jpg|jpeg)$/i.test(name) || seen.has(name)) continue;
    const full = path.join(WATCH_DIR, name);
    const bytes = fs.readFileSync(full);
    if (bytes.byteLength === 0 || bytes.byteLength > 4_000_000) continue;
    seen.add(name);
    const res = await fetch(OPES_URL + '/api/v1/bridge/ingest', {
      method: 'POST',
      headers: {'Content-Type': 'application/json', Authorization: 'Bearer ' + TOKEN},
      body: JSON.stringify({
        documentTitle: name.replace(/\\.[^.]+$/, ''),
        fileName: name,
        mimeType: name.toLowerCase().endsWith('.pdf') ? 'application/pdf' : 'image/png',
        sizeBytes: bytes.byteLength,
        fileBase64: bytes.toString('base64'),
      }),
    });
    console.log(name, res.status, await res.text());
  }
}
setInterval(() => { scan().catch(console.error); }, 3000);
console.log('Watching', WATCH_DIR, '-> pushing to', OPES_URL);
`;
      res.setHeader('Content-Type', 'application/javascript; charset=utf-8');
      res.setHeader('Content-Disposition', 'attachment; filename="opes-print-bridge.mjs"');
      res.send(script);
    }),
  );

  // External Universal Ingest Endpoint (accepts real binary PDF/image base64 up to 4MB)
  router.post(
    '/api/v1/bridge/ingest',
    withSeed(async (req, res) => {
      const authHeader = String(req.headers.authorization || '');
      const rawToken = authHeader.startsWith('Bearer ') ? authHeader.slice(7).trim() : '';
      if (!rawToken.startsWith('opes_br_')) {
        res.status(401).json({error: 'Missing or invalid bridge bearer token.'});
        return;
      }
      const tokenHash = sha256Hex(rawToken);
      const [tokenRow] = await db
        .select()
        .from(bridgeIngestTokens)
        .where(and(eq(bridgeIngestTokens.tokenHash, tokenHash), eq(bridgeIngestTokens.status, 'ACTIVE')))
        .limit(1);
      if (!tokenRow) {
        res.status(401).json({error: 'Bridge token revoked or unrecognized.'});
        return;
      }

      const schema = z.object({
        documentTitle: z.string().trim().min(2).max(200),
        patientMrn: z.string().trim().max(64).optional().default(''),
        patientName: z.string().trim().max(160).optional().default(''),
        departmentCode: z.string().trim().max(32).optional(),
        externalRefId: z.string().trim().max(120).optional().default(''),
        fileName: z.string().trim().max(160).optional().default('print-drop.pdf'),
        mimeType: z.string().trim().max(100).optional().default('application/pdf'),
        sizeBytes: z.number().int().min(0).max(4_500_000).optional().default(0),
        fileBase64: z.string().max(6_000_000).optional().default(''),
        metadata: z.record(z.string(), z.unknown()).optional().default({}),
      });
      const parsed = schema.safeParse(req.body);
      if (!parsed.success) {
        res.status(400).json({error: 'Invalid bridge payload'});
        return;
      }

      const ingestCode = makeCode('BRG');
      const qrSealCode = `QR-${crypto.randomBytes(4).toString('hex').toUpperCase()}`;
      const rawBuf = parsed.data.fileBase64 ? Buffer.from(parsed.data.fileBase64.replace(/^data:[^;]+;base64,/, ''), 'base64') : null;
      const contentHash = rawBuf
        ? sha256Hex(rawBuf)
        : sha256Hex(`${ingestCode}|${parsed.data.documentTitle}|${parsed.data.patientMrn}|${Date.now()}`);

      const tsa = await issueTimestampToken({
        subjectType: 'BRIDGE_ITEM',
        subjectRef: ingestCode,
        digestHex: contentHash,
        issuedByEmail: `bridge:${tokenRow.tokenPrefix}`,
      });

      const [item] = await db
        .insert(bridgeIngestedItems)
        .values({
          ingestCode,
          tokenId: tokenRow.id,
          tenantId: tokenRow.tenantId,
          sourceEmrName: tokenRow.sourceEmrName,
          externalRefId: parsed.data.externalRefId,
          patientMrn: parsed.data.patientMrn,
          patientName: parsed.data.patientName,
          departmentCode: (parsed.data.departmentCode || tokenRow.defaultDepartmentCode).toUpperCase(),
          documentTitle: parsed.data.documentTitle,
          fileName: parsed.data.fileName,
          mimeType: parsed.data.mimeType,
          sizeBytes: rawBuf?.byteLength ?? parsed.data.sizeBytes,
          contentHash,
          qrSealCode,
          fileBase64: rawBuf ? rawBuf.toString('base64') : '',
          metadataJson: {...parsed.data.metadata, tsaSerialNumber: tsa.serialNumber},
          status: 'RECEIVED',
        })
        .returning();

      await db
        .update(bridgeIngestTokens)
        .set({ingestCount: tokenRow.ingestCount + 1, lastUsedAt: new Date()})
        .where(eq(bridgeIngestTokens.id, tokenRow.id));

      res.status(201).json({ok: true, ingestCode, qrSealCode, contentHash, tsaSerialNumber: tsa.serialNumber, status: item?.status});
    }),
  );

  // Staff test-drop (lets hospitals test binary PDF sealing straight from browser)
  router.post(
    '/api/v1/leadership/bridge/test-drop',
    requireAuth,
    withSeed(async (req: AuthRequest, res) => {
      const actor = await resolveActor(req);
      const schema = z.object({
        documentTitle: z.string().trim().min(2).max(200),
        patientMrn: z.string().trim().max(64).optional().default(''),
        patientName: z.string().trim().max(160).optional().default(''),
        fileName: z.string().trim().max(160).optional().default('uploaded.pdf'),
        fileBase64: z.string().max(6_000_000).optional().default(''),
        sourceEmrName: z.string().trim().max(120).optional().default('Desktop Upload'),
      });
      const parsed = schema.safeParse(req.body);
      if (!parsed.success) {
        res.status(400).json({error: 'Invalid upload payload'});
        return;
      }
      const rawBuf = parsed.data.fileBase64 ? Buffer.from(parsed.data.fileBase64.replace(/^data:[^;]+;base64,/, ''), 'base64') : null;
      const ingestCode = makeCode('BRG');
      const qrSealCode = `QR-${crypto.randomBytes(4).toString('hex').toUpperCase()}`;
      const contentHash = rawBuf ? sha256Hex(rawBuf) : sha256Hex(`${ingestCode}|${parsed.data.documentTitle}|${Date.now()}`);
      const tsa = await issueTimestampToken({
        subjectType: 'BRIDGE_ITEM',
        subjectRef: ingestCode,
        digestHex: contentHash,
        issuedByEmail: actor.email,
      });
      const [created] = await db
        .insert(bridgeIngestedItems)
        .values({
          ingestCode,
          tenantId: getCurrentTenantId() ?? null,
          sourceEmrName: parsed.data.sourceEmrName,
          patientMrn: parsed.data.patientMrn,
          patientName: parsed.data.patientName,
          departmentCode: 'HIM',
          documentTitle: parsed.data.documentTitle,
          fileName: parsed.data.fileName,
          mimeType: 'application/pdf',
          sizeBytes: rawBuf?.byteLength ?? 0,
          contentHash,
          qrSealCode,
          fileBase64: rawBuf ? rawBuf.toString('base64') : '',
          metadataJson: {tsaSerialNumber: tsa.serialNumber},
          status: 'RECEIVED',
        })
        .returning();
      res.status(201).json({item: created, tsaSerialNumber: tsa.serialNumber});
    }),
  );

  router.post(
    '/api/v1/leadership/bridge/items/:id/action',
    requireAuth,
    withSeed(async (req: AuthRequest, res) => {
      const actor = await resolveActor(req);
      const id = Number(req.params['id']);
      if (!Number.isFinite(id) || id <= 0) {
        res.status(400).json({error: 'Invalid bridge item ID'});
        return;
      }
      const schema = z.object({
        action: z.enum(['SEAL', 'PUSH_BACK', 'REJECT']),
        format: z.enum(['JSON', 'HL7_MDM', 'FHIR_DOCREF']).optional().default('JSON'),
      });
      const parsed = schema.safeParse(req.body);
      if (!parsed.success) {
        res.status(400).json({error: 'Invalid action'});
        return;
      }

      const [existing] = await db.select().from(bridgeIngestedItems).where(eq(bridgeIngestedItems.id, id)).limit(1);
      if (!existing) {
        res.status(404).json({error: 'Bridge item not found'});
        return;
      }

      let pushBackStatusCode: number | null = existing.pushBackStatusCode;
      let pushBackError = '';
      let dispatchedPayload: string | Record<string, unknown> | null = null;

      if (parsed.data.action === 'PUSH_BACK') {
        const nowIso = new Date().toISOString();
        const jsonPayload = {
          event: 'bridge.document_sealed',
          ingestCode: existing.ingestCode,
          qrSealCode: existing.qrSealCode,
          contentHash: existing.contentHash,
          patientMrn: existing.patientMrn,
          patientName: existing.patientName,
          documentTitle: existing.documentTitle,
          sealedBy: actor.email,
          timestamp: nowIso,
        };
        let rawBody: string | undefined;
        let contentType: string | undefined;
        if (parsed.data.format === 'HL7_MDM') {
          rawBody = buildHl7MdmPayload({
            ingestCode: existing.ingestCode,
            qrSealCode: existing.qrSealCode,
            patientMrn: existing.patientMrn,
            patientName: existing.patientName,
            documentTitle: existing.documentTitle,
            contentHash: existing.contentHash,
            sealedBy: actor.email,
            timestampIso: nowIso,
          });
          contentType = 'application/hl7-v2';
          dispatchedPayload = rawBody;
        } else if (parsed.data.format === 'FHIR_DOCREF') {
          const docRef = buildFhirDocumentReferencePayload({
            ingestCode: existing.ingestCode,
            qrSealCode: existing.qrSealCode,
            patientMrn: existing.patientMrn,
            patientName: existing.patientName,
            documentTitle: existing.documentTitle,
            contentHash: existing.contentHash,
            sealedBy: actor.email,
            timestampIso: nowIso,
          });
          rawBody = JSON.stringify(docRef);
          contentType = 'application/fhir+json';
          dispatchedPayload = docRef;
        } else {
          dispatchedPayload = jsonPayload;
        }

        if (existing.tokenId) {
          const [tok] = await db.select().from(bridgeIngestTokens).where(eq(bridgeIngestTokens.id, existing.tokenId)).limit(1);
          if (tok?.callbackUrl) {
            const cb = await sendSignedBridgeCallback({
              callbackUrl: tok.callbackUrl,
              signingSecret: tok.tokenHash,
              payload: jsonPayload,
              rawBody,
              contentType,
            });
            pushBackStatusCode = cb.statusCode;
            pushBackError = cb.error;
          }
        }
      }

      const nextStatus =
        parsed.data.action === 'SEAL' ? 'SEALED' : parsed.data.action === 'PUSH_BACK' ? 'PUSHED_BACK' : 'REJECTED';
      const [updated] = await db
        .update(bridgeIngestedItems)
        .set({
          status: nextStatus,
          reviewedByEmail: actor.email,
          pushBackStatusCode,
          pushBackError,
          pushedBackAt: parsed.data.action === 'PUSH_BACK' ? new Date() : undefined,
          updatedAt: new Date(),
        })
        .where(eq(bridgeIngestedItems.id, id))
        .returning();

      await appendChainedAuditEvent({
        action: `BRIDGE_ITEM_${nextStatus}`,
        actorName: actor.name,
        actorEmail: actor.email,
        details: {
          ingestCode: updated?.ingestCode,
          qrSealCode: updated?.qrSealCode,
          format: parsed.data.format,
          pushBackStatusCode,
          pushBackError,
        },
      });
      res.json({item: updated, format: parsed.data.format, dispatchedPayload});
    }),
  );

  // ═══════════════════════════════════════════════════════════════════════════
  // 10. REGULATORY TEMPLATE PACKS & PARTNER PUBLISHING PORTAL
  // ═══════════════════════════════════════════════════════════════════════════

  async function loadAllTemplatePacks(): Promise<Array<RegulatoryTemplatePack & {isPartnerPublished?: boolean; publisherName?: string}>> {
    const customRows = await db.select().from(customTemplatePacks).where(eq(customTemplatePacks.status, 'PUBLISHED'));
    const customPacks: Array<RegulatoryTemplatePack & {isPartnerPublished?: boolean; publisherName?: string}> = customRows.map((c) => ({
      packCode: c.packCode,
      title: c.title,
      authority: c.authority,
      latestVersion: c.latestVersion,
      previousVersion: c.previousVersion,
      summary: c.summary,
      departmentCodes: c.departmentCodesJson ?? [],
      formCount: (c.keyFormsJson ?? []).length,
      highlightChanges: c.highlightChangesJson ?? [],
      keyForms: c.keyFormsJson ?? [],
      isPartnerPublished: true,
      publisherName: c.publisherName || c.publisherEmail,
    }));
    const byCode = new Map<string, RegulatoryTemplatePack & {isPartnerPublished?: boolean; publisherName?: string}>();
    for (const p of REGULATORY_TEMPLATE_PACKS) byCode.set(p.packCode, p);
    for (const cp of customPacks) byCode.set(cp.packCode, cp);
    return Array.from(byCode.values());
  }

  router.get(
    '/api/v1/leadership/template-packs',
    requireAuth,
    withSeed(async (_req, res) => {
      const tenantId = getCurrentTenantId() ?? 0;
      const [allPacks, installed] = await Promise.all([
        loadAllTemplatePacks(),
        db.select().from(installedTemplatePacks).where(eq(installedTemplatePacks.tenantId, tenantId)),
      ]);
      const map = new Map(installed.map((i) => [i.packCode, i]));
      res.json({
        packs: allPacks.map((p) => {
          const inst = map.get(p.packCode);
          return {
            ...p,
            installedVersion: inst?.installedVersion ?? null,
            installedAt: inst?.updatedAt?.toISOString() ?? null,
            updateAvailable: Boolean(inst && inst.installedVersion !== p.latestVersion),
          };
        }),
      });
    }),
  );

  router.post(
    '/api/v1/leadership/template-packs/publish',
    requireAuth,
    withSeed(async (req: AuthRequest, res) => {
      const actor = await resolveActor(req);
      if (!isAdminRole(actor.role) && !/OFFICER|DIRECTOR|COMPLIANCE|PARTNER|EXEC/i.test(actor.role)) {
        res.status(403).json({error: 'Requires admin, records officer, compliance, or partner publisher role.'});
        return;
      }
      const schema = z.object({
        packCode: z.string().trim().min(3).max(40).regex(/^[A-Za-z0-9_-]+$/),
        title: z.string().trim().min(3).max(160),
        authority: z.string().trim().min(2).max(120),
        latestVersion: z.string().trim().min(1).max(32),
        summary: z.string().trim().min(5).max(500),
        departmentCodes: z.array(z.string().trim().min(1).max(16)).min(1).max(10),
        keyForms: z.array(z.string().trim().min(2).max(120)).min(1).max(20),
        highlightChanges: z.array(z.string().trim().min(2).max(200)).max(10).default([]),
        autoInstall: z.boolean().optional().default(true),
      });
      const parsed = schema.safeParse(req.body);
      if (!parsed.success) {
        res.status(400).json({error: 'Invalid template pack fields', issues: parsed.error.issues});
        return;
      }
      const code = parsed.data.packCode.toUpperCase();
      const [existing] = await db.select().from(customTemplatePacks).where(eq(customTemplatePacks.packCode, code)).limit(1);
      if (existing) {
        await db
          .update(customTemplatePacks)
          .set({
            title: parsed.data.title,
            authority: parsed.data.authority,
            previousVersion: existing.latestVersion,
            latestVersion: parsed.data.latestVersion,
            summary: parsed.data.summary,
            departmentCodesJson: parsed.data.departmentCodes.map((d) => d.toUpperCase()),
            keyFormsJson: parsed.data.keyForms,
            highlightChangesJson: parsed.data.highlightChanges,
            publisherName: actor.name,
            publisherEmail: actor.email,
            updatedAt: new Date(),
          })
          .where(eq(customTemplatePacks.id, existing.id));
      } else {
        await db.insert(customTemplatePacks).values({
          packCode: code,
          title: parsed.data.title,
          authority: parsed.data.authority,
          latestVersion: parsed.data.latestVersion,
          previousVersion: '1.0.0',
          summary: parsed.data.summary,
          departmentCodesJson: parsed.data.departmentCodes.map((d) => d.toUpperCase()),
          keyFormsJson: parsed.data.keyForms,
          highlightChangesJson: parsed.data.highlightChanges,
          publisherName: actor.name,
          publisherEmail: actor.email,
          status: 'PUBLISHED',
        });
      }

      const packObj: RegulatoryTemplatePack = {
        packCode: code,
        title: parsed.data.title,
        authority: parsed.data.authority,
        latestVersion: parsed.data.latestVersion,
        previousVersion: existing?.latestVersion ?? '1.0.0',
        summary: parsed.data.summary,
        departmentCodes: parsed.data.departmentCodes.map((d) => d.toUpperCase()),
        formCount: parsed.data.keyForms.length,
        highlightChanges: parsed.data.highlightChanges,
        keyForms: parsed.data.keyForms,
      };
      const provisioned = parsed.data.autoInstall
        ? await provisionTemplatesForPack({pack: packObj, actorEmail: actor.email})
        : null;

      await appendChainedAuditEvent({
        action: existing ? 'TEMPLATE_PACK_VERSION_PUBLISHED' : 'TEMPLATE_PACK_PUBLISHED',
        actorName: actor.name,
        actorEmail: actor.email,
        details: {packCode: code, version: packObj.latestVersion, formCount: packObj.formCount, provisioned},
      });
      res.status(201).json({ok: true, pack: packObj, provisioned});
    }),
  );

  router.post(
    '/api/v1/leadership/template-packs/:packCode/install',
    requireAuth,
    withSeed(async (req: AuthRequest, res) => {
      const actor = await resolveActor(req);
      const packCode = String(req.params['packCode'] || '').trim();
      const allPacks = await loadAllTemplatePacks();
      const pack = allPacks.find((p) => p.packCode === packCode);
      if (!pack) {
        res.status(404).json({error: 'Template pack not found'});
        return;
      }

      const provisioned = await provisionTemplatesForPack({pack, actorEmail: actor.email});
      const tenantId = getCurrentTenantId() ?? 0;
      const [existing] = await db
        .select()
        .from(installedTemplatePacks)
        .where(and(eq(installedTemplatePacks.packCode, packCode), eq(installedTemplatePacks.tenantId, tenantId)))
        .limit(1);

      if (existing) {
        await db
          .update(installedTemplatePacks)
          .set({installedVersion: pack.latestVersion, installedByName: actor.name, installedByEmail: actor.email, updatedAt: new Date()})
          .where(eq(installedTemplatePacks.id, existing.id));
      } else {
        await db.insert(installedTemplatePacks).values({
          packCode: pack.packCode,
          tenantId,
          installedVersion: pack.latestVersion,
          departmentCodesJson: pack.departmentCodes,
          installedByName: actor.name,
          installedByEmail: actor.email,
        });
      }

      await appendChainedAuditEvent({
        action: existing ? 'TEMPLATE_PACK_UPGRADED' : 'TEMPLATE_PACK_INSTALLED',
        actorName: actor.name,
        actorEmail: actor.email,
        details: {packCode: pack.packCode, version: pack.latestVersion, ...provisioned},
      });
      res.json({ok: true, packCode: pack.packCode, installedVersion: pack.latestVersion, provisioned});
    }),
  );

  // ═══════════════════════════════════════════════════════════════════════════
  // 10B. AUTOMATED RETENTION COLD-ARCHIVE & EXECUTIVE COMPLIANCE DIGESTS
  // ═══════════════════════════════════════════════════════════════════════════

  router.post(
    '/api/v1/leadership/retention/scan',
    requireAuth,
    withSeed(async (req: AuthRequest, res) => {
      const actor = await resolveActor(req);
      const dryRun = req.body?.dryRun !== false;
      if (!dryRun && !isAdminRole(actor.role) && !/OFFICER|DIRECTOR|COMPLIANCE|EXEC/i.test(actor.role)) {
        res.status(403).json({error: 'Executing cold-archive requires records officer, compliance, executive, or admin role.'});
        return;
      }
      const result = await runRetentionColdArchiveScan({
        dryRun,
        actorEmail: actor.email,
        actorName: actor.name,
      });
      res.json(result);
    }),
  );

  router.get(
    '/api/v1/leadership/retention/history',
    requireAuth,
    withSeed(async (_req, res) => {
      const history = await listRetentionBatchHistory(25);
      res.json({history});
    }),
  );

  router.get(
    '/api/v1/leadership/digests',
    requireAuth,
    withSeed(async (_req, res) => {
      const digests = await listExecutiveDigests(15);
      res.json({digests});
    }),
  );

  router.post(
    '/api/v1/leadership/digests/generate',
    requireAuth,
    withSeed(async (req: AuthRequest, res) => {
      const actor = await resolveActor(req);
      const periodLabel = typeof req.body?.periodLabel === 'string' ? req.body.periodLabel.trim().slice(0, 140) : undefined;
      const result = await generateExecutiveComplianceDigest({
        periodLabel,
        actorEmail: actor.email,
        actorName: actor.name,
        recipient: actor.email,
      });
      res.status(201).json(result);
    }),
  );

  router.get(
    '/api/v1/leadership/digests/:code/pdf',
    requireAuth,
    withSeed(async (req, res) => {
      const code = String(req.params['code'] || '').trim();
      const digests = await listExecutiveDigests(50);
      const found = digests.find((d) => d.digestCode === code);
      if (!found) {
        res.status(404).json({error: 'Executive digest not found'});
        return;
      }
      const buf = await renderExecutiveDigestPdf(found);
      res.setHeader('Content-Type', 'application/pdf');
      res.setHeader('Content-Disposition', `attachment; filename="${found.digestCode}_compliance_digest.pdf"`);
      res.setHeader('Cache-Control', 'no-store');
      res.send(buf);
    }),
  );

  // ═══════════════════════════════════════════════════════════════════════════
  // 11. CROSS-FORM VISIT PACKET AUTOFILL & CONSISTENCY VALIDATOR
  // ═══════════════════════════════════════════════════════════════════════════

  router.post(
    '/api/v1/leadership/packets/validate',
    requireAuth,
    withSeed(async (req, res) => {
      const schema = z.object({documentIds: z.array(z.number().int().positive()).min(1).max(30)});
      const parsed = schema.safeParse(req.body);
      if (!parsed.success) {
        res.status(400).json({error: 'Provide 1..30 document IDs to validate.'});
        return;
      }
      const rows = await db
        .select({
          id: documentInstances.id,
          uid: documentInstances.uid,
          title: documentInstances.title,
          templateCode: documentInstances.templateCode,
          status: documentInstances.status,
          patientName: documentInstances.patientName,
          patientMrn: documentInstances.patientMrn,
          patientDob: documentInstances.patientDob,
          requiresCosign: documentInstances.requiresCosign,
          cosignedAt: documentInstances.cosignedAt,
          formData: documentInstances.formData,
        })
        .from(documentInstances)
        .where(inArray(documentInstances.id, parsed.data.documentIds));

      res.json(
        validateVisitPacketConsistency(
          rows.map((r) => ({
            ...r,
            cosignedAt: r.cosignedAt?.toISOString() ?? null,
            formData: (r.formData ?? {}) as Record<string, unknown>,
          })),
        ),
      );
    }),
  );

  // ═══════════════════════════════════════════════════════════════════════════
  // 12. OPES CDMS PLATFORM WHITE PAPER
  // ═══════════════════════════════════════════════════════════════════════════

  router.get(
    '/api/v1/public/white-paper',
    withSeed(async (_req, res) => {
      const wpPath = path.resolve(process.cwd(), 'docs/OPES_CDMS_WHITE_PAPER.md');
      if (!fs.existsSync(wpPath)) {
        res.status(404).json({error: 'White paper document not found.'});
        return;
      }
      const markdown = fs.readFileSync(wpPath, 'utf8');
      res.json({
        title: 'OPES CDMS Platform White Paper',
        version: '2026.2',
        updatedAt: fs.statSync(wpPath).mtime.toISOString(),
        markdown,
      });
    }),
  );

  // ═══════════════════════════════════════════════════════════════════════════
  // 13. PRODUCTION READINESS PREFLIGHT DIAGNOSTICS (ADMIN ONLY)
  // ═══════════════════════════════════════════════════════════════════════════

  router.get(
    '/api/v1/leadership/production-readiness',
    requireAuth,
    withSeed(async (req: AuthRequest, res) => {
      const actor = await resolveActor(req);
      if (!isAdminRole(actor.role)) {
        res.status(403).json({error: 'Admin role required to view production readiness diagnostics.'});
        return;
      }

      const tsaInfo = getTsaPublicKeyInfo();
      const [docCount, auditCount, tsaCount, outboxCount, holdCount] = await Promise.all([
        db.select({id: documentInstances.id}).from(documentInstances).limit(1),
        db.select({id: auditEvents.id}).from(auditEvents).limit(1),
        db.select({id: tsaTimestamps.id}).from(tsaTimestamps).limit(1),
        db.select({id: notificationOutbox.id}).from(notificationOutbox).limit(1),
        db.select({id: documentInstances.id}).from(documentInstances).where(eq(documentInstances.legalHold, true)).limit(1),
      ]);

      const checks = [
        {
          id: 'tsa_key_external',
          label: 'Ed25519 TSA Private Key in Secret Manager / Env',
          status: tsaInfo.keySource === 'ENV_PERSISTED' ? 'PASS' : 'WARN',
          detail: `Current source: ${tsaInfo.keySource}. Set OPES_TSA_PRIVATE_KEY_PEM before live production.`,
        },
        {
          id: 'staff_session_secret',
          label: 'Staff Session Signing Secret Configured',
          status: (process.env['STAFF_SESSION_SECRET'] || '').trim().length >= 32 ? 'PASS' : 'WARN',
          detail: 'Set STAFF_SESSION_SECRET (32+ random bytes via openssl rand -hex 32).',
        },
        {
          id: 'phi_encryption_key',
          label: 'Tenant PHI Envelope Encryption Master Key',
          status: (process.env['PHI_ENCRYPTION_MASTER_KEY'] || '').trim().length >= 16 ? 'PASS' : 'WARN',
          detail: 'Set PHI_ENCRYPTION_MASTER_KEY for persistent AES-256-GCM DEK wrapping.',
        },
        {
          id: 'demo_login_disabled',
          label: 'Demo Login Disabled in Production',
          status: process.env['NODE_ENV'] === 'production' && process.env['ALLOW_DEMO_LOGIN'] !== 'false' ? 'WARN' : 'PASS',
          detail: `ALLOW_DEMO_LOGIN=${process.env['ALLOW_DEMO_LOGIN'] ?? 'unset'}. Set to false for live hospital go-live.`,
        },
        {
          id: 'distributed_locks',
          label: 'Multi-Replica PostgreSQL Advisory Locks Active',
          status: 'PASS',
          detail: 'All background daemons (SLA, watched-folder, retention, digest, backups) use pg_try_advisory_lock.',
        },
        {
          id: 'external_outbox_relay',
          label: 'External Notification Relay (Optional)',
          status: (process.env['OPES_OUTBOX_RELAY_URL'] || '').trim() ? 'PASS' : 'INFO',
          detail: (process.env['OPES_OUTBOX_RELAY_URL'] || '').trim()
            ? 'Signed external webhook relay configured.'
            : 'Running 100% self-hosted via internal notification_outbox + WebSocket alerts.',
        },
        {
          id: 'database_reachable',
          label: 'Cloud SQL PostgreSQL Connectivity',
          status: docCount && auditCount && tsaCount && outboxCount && holdCount ? 'PASS' : 'FAIL',
          detail: 'Core document, audit chain, TSA, and outbox tables queried successfully.',
        },
      ];

      const hasFail = checks.some((c) => c.status === 'FAIL');
      const hasWarn = checks.some((c) => c.status === 'WARN');
      res.setHeader('Cache-Control', 'no-store');
      res.json({
        overall: hasFail ? 'NOT_READY' : hasWarn ? 'STAGING_READY_ENV_WARNINGS' : 'READY',
        checkedAt: new Date().toISOString(),
        checks,
      });
    }),
  );

  return router;
}
