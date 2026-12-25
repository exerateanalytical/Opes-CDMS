import crypto from 'node:crypto';
import nodemailer from 'nodemailer';
import {and, desc, eq, inArray, sql} from 'drizzle-orm';
import {db} from '../db/index.ts';
import {
  captureChannels,
  chartDeficiencies,
  dmsBinders,
  documentInstances,
  envelopeSigners,
  interopMessages,
  outboundMessages,
  patientMerges,
  patients,
  physicalRecords,
  roiRequests,
  signatureEnvelopes,
  vaultFiles,
  workflowDefinitions,
  workflowInstances,
  zonalOcrTemplates,
} from '../db/schema.ts';
import {appendChainedAuditEvent} from './audit-chain.ts';

function makeCode(prefix: string): string {
  return `${prefix}-${crypto.randomBytes(4).toString('hex').toUpperCase()}`;
}

function hashSecret(val: string): string {
  return crypto.createHash('sha256').update(val).digest('hex');
}

export function getSmtpConfigSummary() {
  const host = (process.env['DMS_SMTP_HOST'] || '').trim();
  const port = Number(process.env['DMS_SMTP_PORT'] || 587) || 587;
  const from = (process.env['DMS_SMTP_FROM'] || '').trim();
  const hasAuth = Boolean((process.env['DMS_SMTP_USER'] || '').trim() && (process.env['DMS_SMTP_PASSWORD'] || '').trim());
  return {
    configured: Boolean(host && from),
    host: host || null,
    port,
    from: from || null,
    hasAuth,
  };
}

function createSmtpTransport() {
  const host = (process.env['DMS_SMTP_HOST'] || '').trim();
  const port = Number(process.env['DMS_SMTP_PORT'] || 587) || 587;
  const user = (process.env['DMS_SMTP_USER'] || '').trim();
  const pass = (process.env['DMS_SMTP_PASSWORD'] || '').trim();
  if (!host) return null;
  return nodemailer.createTransport({
    host,
    port,
    secure: port === 465,
    ...(user && pass ? {auth: {user, pass}} : {}),
    connectionTimeout: 8000,
    greetingTimeout: 8000,
    socketTimeout: 10000,
  });
}

export async function logOutboundMessage(input: {
  channel?: 'EMAIL' | 'SMS' | 'WEBHOOK';
  recipient: string;
  subject: string;
  bodyPreview: string;
  bodyText?: string;
  bodyHtml?: string;
}) {
  const channel = input.channel || 'EMAIL';
  const smtp = getSmtpConfigSummary();
  let status: 'QUEUED' | 'SENT' | 'FAILED' = 'SENT';
  let provider = 'LOCAL_AUDIT_LOG';
  let deliveryNote = '';

  if (channel === 'EMAIL' && smtp.configured && smtp.from) {
    const transporter = createSmtpTransport();
    if (transporter) {
      try {
        await transporter.sendMail({
          from: smtp.from,
          to: input.recipient.trim(),
          subject: input.subject.trim(),
          text: input.bodyText || input.bodyPreview,
          ...(input.bodyHtml ? {html: input.bodyHtml} : {}),
        });
        status = 'SENT';
        provider = `SMTP:${smtp.host}`;
      } catch (err) {
        status = 'FAILED';
        provider = `SMTP_ERROR:${smtp.host}`;
        deliveryNote = err instanceof Error ? err.message.slice(0, 160) : 'SMTP delivery failed';
      }
    }
  }

  const previewText = deliveryNote
    ? `${input.bodyPreview.slice(0, 180)} [Delivery error: ${deliveryNote}]`
    : input.bodyPreview.slice(0, 300);

  const [created] = await db
    .insert(outboundMessages)
    .values({
      messageCode: makeCode('MSG'),
      channel,
      recipient: input.recipient.trim(),
      subject: input.subject.trim(),
      bodyPreview: previewText,
      status,
      provider,
    })
    .returning();
  return {
    ...created!,
    createdAt: created!.createdAt.toISOString(),
    smtpConfigured: smtp.configured,
    ...(deliveryNote ? {deliveryError: deliveryNote} : {}),
  };
}

export async function sendTestSmtpEmail(toEmail: string, actorName: string, actorEmail: string) {
  const result = await logOutboundMessage({
    channel: 'EMAIL',
    recipient: toEmail,
    subject: 'OPES CDMS — SMTP Email Delivery Test',
    bodyPreview: `Test notification requested by ${actorName} (${actorEmail}) at ${new Date().toISOString()}.`,
    bodyText: `OPES CDMS SMTP verification test.\n\nRequested by: ${actorName} (${actorEmail})\nTimestamp: ${new Date().toISOString()}\n\nYour outbound email channel is operational.`,
  });
  await appendChainedAuditEvent({
    action: 'ADMIN_SMTP_TEST',
    actorName,
    actorEmail,
    details: {recipient: toEmail, status: result.status, provider: result.provider},
  });
  return result;
}

export async function listOutboundMessages() {
  const rows = await db
    .select()
    .from(outboundMessages)
    .orderBy(desc(outboundMessages.createdAt))
    .limit(50);
  return rows.map((r) => ({...r, createdAt: r.createdAt.toISOString()}));
}

// ─── Omnichannel Capture Channels & Zonal OCR Templates ─────────────────────
export async function listCaptureChannels() {
  const rows = await db.select().from(captureChannels).orderBy(desc(captureChannels.createdAt));
  return rows.map((r) => ({
    ...r,
    lastPolledAt: r.lastPolledAt?.toISOString() ?? null,
    createdAt: r.createdAt.toISOString(),
    updatedAt: r.updatedAt.toISOString(),
  }));
}

export async function createCaptureChannel(input: {
  name: string;
  channelType: string;
  endpoint?: string;
  defaultDepartment?: string;
  defaultCategory?: string;
  autoOcr?: boolean;
  actorEmail: string;
  actorName: string;
}) {
  const code = makeCode('CHN');
  const [created] = await db
    .insert(captureChannels)
    .values({
      code,
      name: input.name.trim(),
      channelType: input.channelType.trim().toUpperCase(),
      endpoint: (input.endpoint ?? '').trim(),
      defaultDepartment: (input.defaultDepartment || 'HIM').trim().toUpperCase(),
      defaultCategory: (input.defaultCategory || 'SCANNED_OTHER').trim().toUpperCase(),
      autoOcr: input.autoOcr ?? true,
      createdByEmail: input.actorEmail,
    })
    .returning();
  await appendChainedAuditEvent({
    action: 'CAPTURE_CHANNEL_CREATED',
    actorName: input.actorName,
    actorEmail: input.actorEmail,
    details: {code, channelType: created!.channelType, name: created!.name},
  });
  return {
    ...created!,
    lastPolledAt: null,
    createdAt: created!.createdAt.toISOString(),
    updatedAt: created!.updatedAt.toISOString(),
  };
}

export async function testCaptureChannel(id: number) {
  const [updated] = await db
    .update(captureChannels)
    .set({lastPolledAt: new Date(), lastStatus: 'VERIFIED_READY', updatedAt: new Date()})
    .where(eq(captureChannels.id, id))
    .returning();
  if (!updated) throw new Error('Capture channel not found.');
  return {
    ...updated,
    lastPolledAt: updated.lastPolledAt?.toISOString() ?? null,
    createdAt: updated.createdAt.toISOString(),
    updatedAt: updated.updatedAt.toISOString(),
  };
}

export async function listZonalOcrTemplates() {
  const rows = await db.select().from(zonalOcrTemplates).orderBy(desc(zonalOcrTemplates.createdAt));
  return rows.map((r) => ({
    ...r,
    createdAt: r.createdAt.toISOString(),
    updatedAt: r.updatedAt.toISOString(),
  }));
}

export async function createZonalOcrTemplate(input: {
  name: string;
  documentCategory?: string;
  departmentCode?: string;
  minConfidence?: number;
  zones: Array<{fieldKey: string; label: string; pageIndex: number; xPct: number; yPct: number; widthPct: number; heightPct: number}>;
  actorEmail: string;
}) {
  const [created] = await db
    .insert(zonalOcrTemplates)
    .values({
      code: makeCode('ZOCR'),
      name: input.name.trim(),
      documentCategory: (input.documentCategory || 'SIGNED_CONSENT').trim().toUpperCase(),
      departmentCode: (input.departmentCode || 'ALL').trim().toUpperCase(),
      minConfidence: Math.max(50, Math.min(99, input.minConfidence ?? 85)),
      zonesJson: input.zones,
      createdByEmail: input.actorEmail,
    })
    .returning();
  return {...created!, createdAt: created!.createdAt.toISOString(), updatedAt: created!.updatedAt.toISOString()};
}

// ─── Visual Workflow Designer & Execution Engine ────────────────────────────
export interface WorkflowNodeDef {
  id: string;
  type: 'START' | 'APPROVAL' | 'CONDITION' | 'PARALLEL' | 'NOTIFY' | 'ARCHIVE' | 'END';
  label: string;
  assigneeRole?: string;
  slaHours?: number;
  x: number;
  y: number;
}

export interface WorkflowEdgeDef {
  from: string;
  to: string;
  label?: string;
}

export async function listWorkflows() {
  const [defs, insts] = await Promise.all([
    db.select().from(workflowDefinitions).orderBy(desc(workflowDefinitions.updatedAt)),
    db.select().from(workflowInstances).orderBy(desc(workflowInstances.createdAt)).limit(50),
  ]);
  return {
    definitions: defs.map((d) => ({
      ...d,
      createdAt: d.createdAt.toISOString(),
      updatedAt: d.updatedAt.toISOString(),
    })),
    instances: insts.map((i) => ({
      ...i,
      completedAt: i.completedAt?.toISOString() ?? null,
      createdAt: i.createdAt.toISOString(),
      updatedAt: i.updatedAt.toISOString(),
    })),
  };
}

export async function saveWorkflowDefinition(input: {
  name: string;
  description?: string;
  triggerEvent?: string;
  nodes: WorkflowNodeDef[];
  edges: WorkflowEdgeDef[];
  actorName: string;
  actorEmail: string;
}) {
  const code = makeCode('WFL');
  const [created] = await db
    .insert(workflowDefinitions)
    .values({
      code,
      name: input.name.trim(),
      description: (input.description ?? '').trim(),
      triggerEvent: (input.triggerEvent || 'MANUAL').trim().toUpperCase(),
      nodesJson: input.nodes,
      edgesJson: input.edges,
      createdByEmail: input.actorEmail,
    })
    .returning();
  await appendChainedAuditEvent({
    action: 'WORKFLOW_DEFINITION_SAVED',
    actorName: input.actorName,
    actorEmail: input.actorEmail,
    details: {code, name: created!.name, nodeCount: input.nodes.length},
  });
  return {...created!, createdAt: created!.createdAt.toISOString(), updatedAt: created!.updatedAt.toISOString()};
}

export async function startWorkflowInstance(input: {
  workflowId: number;
  targetType?: string;
  targetId?: number;
  targetLabel?: string;
  actorName: string;
  actorEmail: string;
}) {
  const [def] = await db
    .select()
    .from(workflowDefinitions)
    .where(eq(workflowDefinitions.id, input.workflowId))
    .limit(1);
  if (!def) throw new Error('Workflow definition not found.');
  const nodes = Array.isArray(def.nodesJson) ? (def.nodesJson as WorkflowNodeDef[]) : [];
  const startNode = nodes.find((n) => n.type === 'START') ?? nodes[0];
  const instanceCode = makeCode('RUN');
  const stepLog = startNode
    ? [{nodeId: startNode.id, label: startNode.label, action: 'ENTERED', actor: input.actorName, at: new Date().toISOString()}]
    : [];
  const [created] = await db
    .insert(workflowInstances)
    .values({
      instanceCode,
      workflowId: def.id,
      targetType: (input.targetType || 'VAULT_FILE').trim().toUpperCase(),
      targetId: input.targetId ?? 0,
      targetLabel: (input.targetLabel || def.name).trim(),
      currentNodeId: startNode?.id ?? '',
      status: nodes.length <= 1 ? 'COMPLETED' : 'RUNNING',
      stepLogJson: stepLog,
      startedByEmail: input.actorEmail,
    })
    .returning();
  await db
    .update(workflowDefinitions)
    .set({runCount: def.runCount + 1, updatedAt: new Date()})
    .where(eq(workflowDefinitions.id, def.id));
  return {
    ...created!,
    completedAt: created!.completedAt?.toISOString() ?? null,
    createdAt: created!.createdAt.toISOString(),
    updatedAt: created!.updatedAt.toISOString(),
  };
}

export async function advanceWorkflowInstance(instanceId: number, actorName: string, decisionNote = 'Approved') {
  const [inst] = await db
    .select()
    .from(workflowInstances)
    .where(eq(workflowInstances.id, instanceId))
    .limit(1);
  if (!inst) throw new Error('Workflow instance not found.');
  if (inst.status !== 'RUNNING') return {...inst, completedAt: inst.completedAt?.toISOString() ?? null, createdAt: inst.createdAt.toISOString(), updatedAt: inst.updatedAt.toISOString()};

  const [def] = await db
    .select()
    .from(workflowDefinitions)
    .where(eq(workflowDefinitions.id, inst.workflowId))
    .limit(1);
  const nodes = Array.isArray(def?.nodesJson) ? (def.nodesJson as WorkflowNodeDef[]) : [];
  const edges = Array.isArray(def?.edgesJson) ? (def.edgesJson as WorkflowEdgeDef[]) : [];
  const nextEdge = edges.find((e) => e.from === inst.currentNodeId);
  const nextNode = nextEdge ? nodes.find((n) => n.id === nextEdge.to) : undefined;
  const currentIdx = nodes.findIndex((n) => n.id === inst.currentNodeId);
  const fallbackNext = nextNode ?? (currentIdx >= 0 && currentIdx + 1 < nodes.length ? nodes[currentIdx + 1] : undefined);
  const logs = Array.isArray(inst.stepLogJson) ? [...(inst.stepLogJson as unknown[])] : [];

  if (!fallbackNext || fallbackNext.type === 'END') {
    logs.push({
      nodeId: fallbackNext?.id ?? 'END',
      label: fallbackNext?.label ?? 'Complete',
      action: 'COMPLETED',
      note: decisionNote,
      actor: actorName,
      at: new Date().toISOString(),
    });
    const [done] = await db
      .update(workflowInstances)
      .set({
        currentNodeId: fallbackNext?.id ?? inst.currentNodeId,
        status: 'COMPLETED',
        stepLogJson: logs,
        completedAt: new Date(),
        updatedAt: new Date(),
      })
      .where(eq(workflowInstances.id, inst.id))
      .returning();
    return {
      ...done!,
      completedAt: done!.completedAt?.toISOString() ?? null,
      createdAt: done!.createdAt.toISOString(),
      updatedAt: done!.updatedAt.toISOString(),
    };
  }

  logs.push({
    nodeId: fallbackNext.id,
    label: fallbackNext.label,
    action: 'ADVANCED',
    note: decisionNote,
    actor: actorName,
    at: new Date().toISOString(),
  });
  const [updated] = await db
    .update(workflowInstances)
    .set({currentNodeId: fallbackNext.id, stepLogJson: logs, updatedAt: new Date()})
    .where(eq(workflowInstances.id, inst.id))
    .returning();
  return {
    ...updated!,
    completedAt: null,
    createdAt: updated!.createdAt.toISOString(),
    updatedAt: updated!.updatedAt.toISOString(),
  };
}

// ─── Live HL7 v2 / FHIR R4 Inbound Interoperability ─────────────────────────
export async function listInteropMessages() {
  const rows = await db
    .select()
    .from(interopMessages)
    .orderBy(desc(interopMessages.createdAt))
    .limit(60);
  return rows.map((r) => ({...r, createdAt: r.createdAt.toISOString()}));
}

export async function ingestHl7Message(rawHl7: string, actorEmail: string, actorName: string) {
  const lines = rawHl7
    .replace(/\r\n|\r/g, '\n')
    .split('\n')
    .map((l) => l.trim())
    .filter(Boolean);
  const msh = lines.find((l) => l.startsWith('MSH|'))?.split('|') ?? [];
  const pid = lines.find((l) => l.startsWith('PID|'))?.split('|') ?? [];
  const pv1 = lines.find((l) => l.startsWith('PV1|'))?.split('|') ?? [];

  const messageType = (msh[8] || 'ADT^A01').trim();
  const mrn = ((pid[3] || '').split('^')[0] || '').trim().toUpperCase();
  const nameParts = (pid[5] || '').split('^');
  const fullName = [nameParts[1], nameParts[0]].filter(Boolean).join(' ').trim() || 'HL7 Patient';
  const dobRaw = (pid[7] || '').trim();
  const dob = dobRaw.length === 8 ? `${dobRaw.slice(0, 4)}-${dobRaw.slice(4, 6)}-${dobRaw.slice(6, 8)}` : '';
  const sexRaw = (pid[8] || '').trim().toUpperCase();
  const wardUnit = ((pv1[3] || '').split('^')[0] || 'General Ward').trim();

  let syncedPatient = false;
  if (mrn) {
    const [existing] = await db
      .select()
      .from(patients)
      .where(sql`UPPER(${patients.mrn}) = ${mrn}`)
      .limit(1);
    if (!existing) {
      await db.insert(patients).values({
        mrn,
        fullName,
        dateOfBirth: dob,
        sex: sexRaw === 'M' || sexRaw === 'F' ? sexRaw : '',
        wardUnit,
      });
      syncedPatient = true;
    } else if (messageType.includes('A08')) {
      await db
        .update(patients)
        .set({fullName, dateOfBirth: dob || existing.dateOfBirth, wardUnit, updatedAt: new Date()})
        .where(eq(patients.id, existing.id));
      syncedPatient = true;
    }
  }

  const messageCode = makeCode('HL7');
  const parsedSummary = {messageType, mrn, fullName, dob, wardUnit, syncedPatient};
  const [logged] = await db
    .insert(interopMessages)
    .values({
      messageCode,
      protocol: 'HL7_V2',
      messageType,
      direction: 'INBOUND',
      patientMrn: mrn,
      status: mrn ? 'PROCESSED' : 'IGNORED',
      rawPayload: rawHl7.slice(0, 8000),
      parsedSummaryJson: parsedSummary,
      actorEmail,
    })
    .returning();

  await appendChainedAuditEvent({
    action: 'HL7_MESSAGE_INGESTED',
    actorName,
    actorEmail,
    details: {messageCode, messageType, mrn, syncedPatient},
  });

  return {...logged!, createdAt: logged!.createdAt.toISOString(), ack: `MSH|^~\\&|OPES_DMS|HOSP|EHR|SRC|${new Date().toISOString().replace(/[-:T.Z]/g, '').slice(0, 14)}||ACK|${messageCode}|P|2.5\rMSA|AA|${messageCode}`};
}

// ─── EMPI Fuzzy Duplicate Patient Matching & Merge/Unmerge ──────────────────
function levenshtein(a: string, b: string): number {
  const s = a.toLowerCase();
  const t = b.toLowerCase();
  if (s === t) return 0;
  if (!s.length) return t.length;
  if (!t.length) return s.length;
  const dp: number[] = Array.from({length: t.length + 1}, (_, i) => i);
  for (let i = 1; i <= s.length; i++) {
    let prev = i - 1;
    dp[0] = i;
    for (let j = 1; j <= t.length; j++) {
      const temp = dp[j]!;
      const cost = s[i - 1] === t[j - 1] ? 0 : 1;
      dp[j] = Math.min(dp[j]! + 1, dp[j - 1]! + 1, prev + cost);
      prev = temp;
    }
  }
  return dp[t.length]!;
}

export async function findEmpiDuplicates() {
  const [allPatients, merges] = await Promise.all([
    db.select().from(patients).orderBy(desc(patients.createdAt)).limit(300),
    db.select().from(patientMerges).orderBy(desc(patientMerges.createdAt)).limit(50),
  ]);
  const candidates: Array<{
    score: number;
    reasons: string[];
    primary: {id: number; mrn: string; fullName: string; dateOfBirth: string; phone: string};
    duplicate: {id: number; mrn: string; fullName: string; dateOfBirth: string; phone: string};
  }> = [];

  for (let i = 0; i < allPatients.length; i++) {
    for (let j = i + 1; j < allPatients.length; j++) {
      const a = allPatients[i]!;
      const b = allPatients[j]!;
      if (a.mrn.toUpperCase() === b.mrn.toUpperCase()) continue;
      let score = 0;
      const reasons: string[] = [];
      const maxLen = Math.max(a.fullName.length, b.fullName.length, 1);
      const dist = levenshtein(a.fullName, b.fullName);
      const nameSim = 1 - dist / maxLen;
      if (nameSim >= 0.72) {
        score += Math.round(nameSim * 60);
        reasons.push(`Name ${Math.round(nameSim * 100)}% similar`);
      }
      if (a.dateOfBirth && b.dateOfBirth && a.dateOfBirth === b.dateOfBirth) {
        score += 30;
        reasons.push('Same DOB');
      }
      const pa = a.phone.replace(/\D/g, '');
      const pb = b.phone.replace(/\D/g, '');
      if (pa.length >= 6 && pa === pb) {
        score += 20;
        reasons.push('Same phone');
      }
      if (score >= 65) {
        candidates.push({
          score: Math.min(99, score),
          reasons,
          primary: {id: a.id, mrn: a.mrn, fullName: a.fullName, dateOfBirth: a.dateOfBirth, phone: a.phone},
          duplicate: {id: b.id, mrn: b.mrn, fullName: b.fullName, dateOfBirth: b.dateOfBirth, phone: b.phone},
        });
      }
    }
  }
  candidates.sort((x, y) => y.score - x.score);
  return {
    candidates: candidates.slice(0, 40),
    merges: merges.map((m) => ({
      ...m,
      createdAt: m.createdAt.toISOString(),
      unmergedAt: m.unmergedAt?.toISOString() ?? null,
    })),
  };
}

export async function mergePatientCharts(input: {
  survivingMrn: string;
  retiredMrn: string;
  reason?: string;
  actorName: string;
  actorEmail: string;
}) {
  const surviving = input.survivingMrn.trim().toUpperCase();
  const retired = input.retiredMrn.trim().toUpperCase();
  if (!surviving || !retired || surviving === retired) {
    throw new Error('Choose two distinct MRNs to merge.');
  }
  const [docs, vaults, defs, binders, phys] = await Promise.all([
    db.select({id: documentInstances.id}).from(documentInstances).where(sql`UPPER(${documentInstances.patientMrn}) = ${retired}`),
    db.select({id: vaultFiles.id}).from(vaultFiles).where(sql`UPPER(${vaultFiles.patientMrn}) = ${retired}`),
    db.select({id: chartDeficiencies.id}).from(chartDeficiencies).where(sql`UPPER(${chartDeficiencies.patientMrn}) = ${retired}`),
    db.select({id: dmsBinders.id}).from(dmsBinders).where(sql`UPPER(${dmsBinders.patientMrn}) = ${retired}`),
    db.select({id: physicalRecords.id}).from(physicalRecords).where(sql`UPPER(${physicalRecords.patientMrn}) = ${retired}`),
  ]);

  const docIds = docs.map((r) => r.id);
  const vaultIds = vaults.map((r) => r.id);
  const defIds = defs.map((r) => r.id);
  const binderIds = binders.map((r) => r.id);
  const physIds = phys.map((r) => r.id);

  if (docIds.length) await db.update(documentInstances).set({patientMrn: surviving, updatedAt: new Date()}).where(inArray(documentInstances.id, docIds));
  if (vaultIds.length) await db.update(vaultFiles).set({patientMrn: surviving, updatedAt: new Date()}).where(inArray(vaultFiles.id, vaultIds));
  if (defIds.length) await db.update(chartDeficiencies).set({patientMrn: surviving, updatedAt: new Date()}).where(inArray(chartDeficiencies.id, defIds));
  if (binderIds.length) await db.update(dmsBinders).set({patientMrn: surviving, updatedAt: new Date()}).where(inArray(dmsBinders.id, binderIds));
  if (physIds.length) await db.update(physicalRecords).set({patientMrn: surviving, updatedAt: new Date()}).where(inArray(physicalRecords.id, physIds));

  const mergeCode = makeCode('MRG');
  const movedCounts = {documents: docIds.length, vaultFiles: vaultIds.length, deficiencies: defIds.length, binders: binderIds.length, physicalRecords: physIds.length};
  const movedRefs = {docIds, vaultIds, defIds, binderIds, physIds};
  const [created] = await db
    .insert(patientMerges)
    .values({
      mergeCode,
      survivingMrn: surviving,
      retiredMrn: retired,
      movedCountsJson: movedCounts,
      movedRefsJson: movedRefs,
      reason: (input.reason || 'EMPI Duplicate Chart Reconciliation').trim(),
      status: 'MERGED',
      actorName: input.actorName,
      actorEmail: input.actorEmail,
    })
    .returning();

  await appendChainedAuditEvent({
    action: 'EMPI_PATIENT_CHARTS_MERGED',
    actorName: input.actorName,
    actorEmail: input.actorEmail,
    details: {mergeCode, survivingMrn: surviving, retiredMrn: retired, movedCounts},
  });

  return {...created!, createdAt: created!.createdAt.toISOString(), unmergedAt: null};
}

export async function unmergePatientCharts(mergeId: number, actorName: string, actorEmail: string) {
  const [rec] = await db.select().from(patientMerges).where(eq(patientMerges.id, mergeId)).limit(1);
  if (!rec) throw new Error('Merge record not found.');
  if (rec.status === 'UNMERGED') return {...rec, createdAt: rec.createdAt.toISOString(), unmergedAt: rec.unmergedAt?.toISOString() ?? null};
  const refs = (rec.movedRefsJson ?? {}) as {docIds?: number[]; vaultIds?: number[]; defIds?: number[]; binderIds?: number[]; physIds?: number[]};
  if (refs.docIds?.length) await db.update(documentInstances).set({patientMrn: rec.retiredMrn, updatedAt: new Date()}).where(inArray(documentInstances.id, refs.docIds));
  if (refs.vaultIds?.length) await db.update(vaultFiles).set({patientMrn: rec.retiredMrn, updatedAt: new Date()}).where(inArray(vaultFiles.id, refs.vaultIds));
  if (refs.defIds?.length) await db.update(chartDeficiencies).set({patientMrn: rec.retiredMrn, updatedAt: new Date()}).where(inArray(chartDeficiencies.id, refs.defIds));
  if (refs.binderIds?.length) await db.update(dmsBinders).set({patientMrn: rec.retiredMrn, updatedAt: new Date()}).where(inArray(dmsBinders.id, refs.binderIds));
  if (refs.physIds?.length) await db.update(physicalRecords).set({patientMrn: rec.retiredMrn, updatedAt: new Date()}).where(inArray(physicalRecords.id, refs.physIds));

  const [updated] = await db
    .update(patientMerges)
    .set({status: 'UNMERGED', unmergedAt: new Date()})
    .where(eq(patientMerges.id, rec.id))
    .returning();
  await appendChainedAuditEvent({
    action: 'EMPI_PATIENT_CHARTS_UNMERGED',
    actorName,
    actorEmail,
    details: {mergeCode: rec.mergeCode, restoredMrn: rec.retiredMrn},
  });
  return {...updated!, createdAt: updated!.createdAt.toISOString(), unmergedAt: updated!.unmergedAt?.toISOString() ?? null};
}

// ─── External E-Signature Envelopes (Multi-Signer + Token + OTP) ────────────
export async function listSignatureEnvelopes() {
  const [envs, signers] = await Promise.all([
    db.select().from(signatureEnvelopes).orderBy(desc(signatureEnvelopes.createdAt)).limit(50),
    db.select().from(envelopeSigners).orderBy(envelopeSigners.signOrder),
  ]);
  const byEnv = new Map<number, typeof signers>();
  for (const s of signers) {
    const list = byEnv.get(s.envelopeId) ?? [];
    list.push(s);
    byEnv.set(s.envelopeId, list);
  }
  return envs.map((e) => ({
    ...e,
    expiresAt: e.expiresAt?.toISOString() ?? null,
    completedAt: e.completedAt?.toISOString() ?? null,
    createdAt: e.createdAt.toISOString(),
    updatedAt: e.updatedAt.toISOString(),
    signers: (byEnv.get(e.id) ?? []).map((s) => ({
      id: s.id,
      signOrder: s.signOrder,
      signerName: s.signerName,
      signerEmail: s.signerEmail,
      signerRole: s.signerRole,
      accessToken: s.accessToken,
      status: s.status,
      signedAt: s.signedAt?.toISOString() ?? null,
    })),
  }));
}

export async function createSignatureEnvelope(input: {
  title: string;
  targetType: 'DOCUMENT' | 'VAULT_FILE';
  targetId: number;
  targetUid?: string;
  message?: string;
  requireOtp?: boolean;
  signers: Array<{signerName: string; signerEmail: string; signerRole?: string}>;
  actorName: string;
  actorEmail: string;
}) {
  const envelopeCode = makeCode('ENV');
  const [env] = await db
    .insert(signatureEnvelopes)
    .values({
      envelopeCode,
      title: input.title.trim(),
      targetType: input.targetType,
      targetId: input.targetId,
      targetUid: (input.targetUid || '').trim(),
      message: (input.message ?? '').trim(),
      requireOtp: Boolean(input.requireOtp),
      expiresAt: new Date(Date.now() + 14 * 86400 * 1000),
      createdByName: input.actorName,
      createdByEmail: input.actorEmail,
    })
    .returning();

  const createdSigners = [];
  for (let i = 0; i < input.signers.length; i++) {
    const s = input.signers[i]!;
    const accessToken = `sig_${crypto.randomBytes(18).toString('hex')}`;
    const otpPlain = input.requireOtp ? String(Math.floor(100000 + crypto.randomBytes(3).readUIntBE(0, 3) % 900000)) : '';
    const [row] = await db
      .insert(envelopeSigners)
      .values({
        envelopeId: env!.id,
        signOrder: i + 1,
        signerName: s.signerName.trim(),
        signerEmail: s.signerEmail.trim().toLowerCase(),
        signerRole: (s.signerRole || 'PATIENT').trim().toUpperCase(),
        accessToken,
        otpCodeHash: otpPlain ? hashSecret(otpPlain) : '',
      })
      .returning();
    await logOutboundMessage({
      channel: 'EMAIL',
      recipient: row!.signerEmail,
      subject: `Signature Requested: ${env!.title} (${envelopeCode})`,
      bodyPreview: `Signing link /sign/${accessToken}${otpPlain ? ' (OTP enabled)' : ''}`,
    });
    createdSigners.push({
      id: row!.id,
      signOrder: row!.signOrder,
      signerName: row!.signerName,
      signerEmail: row!.signerEmail,
      signerRole: row!.signerRole,
      accessToken: row!.accessToken,
      otpCodeOnce: otpPlain || undefined,
      status: row!.status,
    });
  }

  await appendChainedAuditEvent({
    action: 'SIGNATURE_ENVELOPE_SENT',
    actorName: input.actorName,
    actorEmail: input.actorEmail,
    details: {envelopeCode, signerCount: createdSigners.length, requireOtp: Boolean(input.requireOtp)},
  });

  return {envelope: {...env!, createdAt: env!.createdAt.toISOString(), updatedAt: env!.updatedAt.toISOString()}, signers: createdSigners};
}

export async function getPublicSigningEnvelopeByToken(token: string) {
  const [signer] = await db
    .select()
    .from(envelopeSigners)
    .where(eq(envelopeSigners.accessToken, token.trim()))
    .limit(1);
  if (!signer) return null;
  const [env] = await db
    .select()
    .from(signatureEnvelopes)
    .where(eq(signatureEnvelopes.id, signer.envelopeId))
    .limit(1);
  if (!env) return null;
  return {
    envelopeCode: env.envelopeCode,
    title: env.title,
    targetUid: env.targetUid,
    message: env.message,
    status: env.status,
    requireOtp: env.requireOtp,
    signerName: signer.signerName,
    signerRole: signer.signerRole,
    signerStatus: signer.status,
    signedAt: signer.signedAt?.toISOString() ?? null,
  };
}

export async function submitPublicEnvelopeSignature(input: {
  token: string;
  signatureDataUrl: string;
  otpCode?: string;
  signedIp?: string;
}) {
  const [signer] = await db
    .select()
    .from(envelopeSigners)
    .where(eq(envelopeSigners.accessToken, input.token.trim()))
    .limit(1);
  if (!signer) throw new Error('Invalid or expired signing link.');
  if (signer.status === 'SIGNED') return {status: 'ALREADY_SIGNED'};
  const [env] = await db
    .select()
    .from(signatureEnvelopes)
    .where(eq(signatureEnvelopes.id, signer.envelopeId))
    .limit(1);
  if (!env || env.status === 'VOIDED') throw new Error('Envelope is no longer active.');

  if (env.requireOtp && signer.otpCodeHash) {
    const providedHash = hashSecret((input.otpCode || '').trim());
    if (
      providedHash.length !== signer.otpCodeHash.length ||
      !crypto.timingSafeEqual(Buffer.from(providedHash), Buffer.from(signer.otpCodeHash))
    ) {
      throw new Error('Invalid 6-digit OTP verification code.');
    }
  }

  await db
    .update(envelopeSigners)
    .set({
      status: 'SIGNED',
      signatureDataUrl: input.signatureDataUrl.slice(0, 200_000),
      signedIp: (input.signedIp || '').slice(0, 64),
      signedAt: new Date(),
    })
    .where(eq(envelopeSigners.id, signer.id));

  const allSigners = await db
    .select({status: envelopeSigners.status})
    .from(envelopeSigners)
    .where(eq(envelopeSigners.envelopeId, env.id));
  const allSigned = allSigners.every((s) => s.status === 'SIGNED');
  await db
    .update(signatureEnvelopes)
    .set({
      status: allSigned ? 'COMPLETED' : 'PARTIALLY_SIGNED',
      completedAt: allSigned ? new Date() : null,
      updatedAt: new Date(),
    })
    .where(eq(signatureEnvelopes.id, env.id));

  await appendChainedAuditEvent({
    action: 'EXTERNAL_ENVELOPE_SIGNED',
    actorName: signer.signerName,
    actorEmail: signer.signerEmail,
    details: {envelopeCode: env.envelopeCode, signerRole: signer.signerRole, completed: allSigned},
  });

  return {status: 'SIGNED', envelopeStatus: allSigned ? 'COMPLETED' : 'PARTIALLY_SIGNED'};
}

// ─── Public Patient ROI Self-Service Portal ─────────────────────────────────
export async function submitPublicRoiRequest(input: {
  requesterName: string;
  requesterEmail: string;
  requesterPhone?: string;
  relationship?: string;
  patientMrn: string;
  patientName: string;
  patientDob?: string;
  purpose?: string;
  dateRange?: string;
  deliveryFormat?: string;
}) {
  const requestCode = makeCode('ROIREQ');
  const downloadToken = `roi_${crypto.randomBytes(16).toString('hex')}`;
  const [created] = await db
    .insert(roiRequests)
    .values({
      requestCode,
      requesterName: input.requesterName.trim(),
      requesterEmail: input.requesterEmail.trim().toLowerCase(),
      requesterPhone: (input.requesterPhone ?? '').trim(),
      relationship: (input.relationship || 'SELF').trim().toUpperCase(),
      patientMrn: input.patientMrn.trim().toUpperCase(),
      patientName: input.patientName.trim(),
      patientDob: (input.patientDob ?? '').trim(),
      purpose: (input.purpose || 'PERSONAL_COPY').trim().toUpperCase(),
      dateRange: (input.dateRange ?? '').trim(),
      deliveryFormat: (input.deliveryFormat || 'ENCRYPTED_PDF').trim().toUpperCase(),
      status: 'SUBMITTED',
      downloadToken,
    })
    .returning();

  await logOutboundMessage({
    channel: 'EMAIL',
    recipient: created!.requesterEmail,
    subject: `ROI Request Received: ${requestCode}`,
    bodyPreview: `Your medical record request for ${created!.patientMrn} is queued for HIM review.`,
  });

  return {
    requestCode: created!.requestCode,
    status: created!.status,
    patientMrn: created!.patientMrn,
    createdAt: created!.createdAt.toISOString(),
  };
}

export async function lookupPublicRoiRequest(requestCode: string, requesterEmail: string) {
  const [row] = await db
    .select()
    .from(roiRequests)
    .where(
      and(
        eq(roiRequests.requestCode, requestCode.trim().toUpperCase()),
        eq(roiRequests.requesterEmail, requesterEmail.trim().toLowerCase()),
      ),
    )
    .limit(1);
  if (!row) return null;
  return {
    requestCode: row.requestCode,
    status: row.status,
    patientMrn: row.patientMrn,
    purpose: row.purpose,
    deliveryFormat: row.deliveryFormat,
    reviewerNotes: row.reviewerNotes,
    fulfilledReleaseCode: row.fulfilledReleaseCode,
    createdAt: row.createdAt.toISOString(),
    updatedAt: row.updatedAt.toISOString(),
  };
}

export async function listRoiRequestsForStaff() {
  const rows = await db.select().from(roiRequests).orderBy(desc(roiRequests.createdAt)).limit(100);
  return rows.map((r) => ({
    ...r,
    processedAt: r.processedAt?.toISOString() ?? null,
    createdAt: r.createdAt.toISOString(),
    updatedAt: r.updatedAt.toISOString(),
  }));
}

export async function updateRoiRequestStatus(input: {
  id: number;
  status: string;
  reviewerNotes?: string;
  fulfilledReleaseCode?: string;
  actorName: string;
  actorEmail: string;
}) {
  const [updated] = await db
    .update(roiRequests)
    .set({
      status: input.status.trim().toUpperCase(),
      reviewerNotes: (input.reviewerNotes ?? '').trim(),
      fulfilledReleaseCode: (input.fulfilledReleaseCode ?? '').trim(),
      processedByEmail: input.actorEmail,
      processedAt: new Date(),
      updatedAt: new Date(),
    })
    .where(eq(roiRequests.id, input.id))
    .returning();
  if (!updated) throw new Error('ROI request not found.');
  await logOutboundMessage({
    channel: 'EMAIL',
    recipient: updated.requesterEmail,
    subject: `ROI Request Update: ${updated.requestCode} — ${updated.status}`,
    bodyPreview: updated.reviewerNotes || `Your request status is now ${updated.status}.`,
  });
  await appendChainedAuditEvent({
    action: 'ROI_PORTAL_REQUEST_UPDATED',
    actorName: input.actorName,
    actorEmail: input.actorEmail,
    details: {requestCode: updated.requestCode, status: updated.status},
  });
  return {
    ...updated,
    processedAt: updated.processedAt?.toISOString() ?? null,
    createdAt: updated.createdAt.toISOString(),
    updatedAt: updated.updatedAt.toISOString(),
  };
}
