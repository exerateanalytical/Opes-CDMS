/**
 * @module server/services/opes-executive-digest
 *
 * Self-hosted Executive Compliance Digest generator. Builds a formatted PDF
 * summary sealed with an Ed25519 TSA token and delivers a notification snapshot
 * directly into `notification_outbox` — no external email service required.
 */
import crypto from 'node:crypto';
import {PDFDocument, StandardFonts, rgb} from 'pdf-lib';
import {and, desc, eq, gte, isNull} from 'drizzle-orm';
import {db} from '../../db/index.ts';
import {
  documentInstances,
  notificationOutbox,
  redactionRecords,
  referralPackets,
  roiRequests,
  tsaTimestamps,
} from '../../db/schema.ts';
import {computePaperAndHoursSaved} from '../../shared/cdms-leadership.ts';
import {dispatchNativeNotification} from './opes-dispatch-service.ts';
import {issueTimestampToken} from './opes-tsa-service.ts';

function safeWinAnsi(input: string): string {
  return String(input || '').replace(/[^\x20-\x7E]/g, ' ');
}

export interface ExecutiveDigestSnapshot {
  digestCode: string;
  periodLabel: string;
  generatedAt: string;
  totalDocuments: number;
  finalizedDocuments: number;
  unsignedConsents: number;
  pendingCosigns: number;
  activeLegalHolds: number;
  archivedRecords: number;
  openRoiRequests: number;
  redactionArtifacts: number;
  referralsSent: number;
  tsaSealsTotal: number;
  paperPagesSaved: number;
  adminHoursSaved: number;
  estimatedCostSavedUsd: number;
  tsaSerialNumber: string;
  digestHash: string;
}

export async function generateExecutiveComplianceDigest(input: {
  periodLabel?: string;
  actorEmail?: string;
  actorName?: string;
  recipient?: string;
}): Promise<{snapshot: ExecutiveDigestSnapshot; messageCode: string}> {
  const now = new Date();
  const weekAgo = new Date(now.getTime() - 7 * 24 * 3_600_000);
  const periodLabel = input.periodLabel || `Rolling 7-Day Report (${weekAgo.toISOString().slice(0, 10)} to ${now.toISOString().slice(0, 10)})`;
  const actorEmail = input.actorEmail || 'system-digest@opeshealthsystems.org';

  const [docs, roiRows, referrals, redactions, tsaRows] = await Promise.all([
    db
      .select({
        id: documentInstances.id,
        documentType: documentInstances.documentType,
        status: documentInstances.status,
        requiresCosign: documentInstances.requiresCosign,
        cosignedAt: documentInstances.cosignedAt,
        legalHold: documentInstances.legalHold,
        archivedAt: documentInstances.archivedAt,
        createdAt: documentInstances.createdAt,
      })
      .from(documentInstances)
      .limit(5000),
    db.select({status: roiRequests.status}).from(roiRequests).limit(1000),
    db.select({id: referralPackets.id}).from(referralPackets).where(gte(referralPackets.createdAt, weekAgo)).limit(1000),
    db.select({id: redactionRecords.id}).from(redactionRecords).limit(1000),
    db.select({id: tsaTimestamps.id}).from(tsaTimestamps).limit(5000),
  ]);

  const totalDocuments = docs.length;
  const finalizedDocuments = docs.filter((d) => d.status === 'FINALIZED').length;
  const unsignedConsents = docs.filter(
    (d) => /consent/i.test(d.documentType) && d.status !== 'FINALIZED' && d.status !== 'VOID',
  ).length;
  const pendingCosigns = docs.filter(
    (d) => d.requiresCosign && !d.cosignedAt && d.status !== 'VOID',
  ).length;
  const activeLegalHolds = docs.filter((d) => d.legalHold).length;
  const archivedRecords = docs.filter((d) => Boolean(d.archivedAt)).length;
  const openRoiRequests = roiRows.filter(
    (r) => !['RELEASED', 'DELIVERED', 'DENIED', 'CLOSED'].includes(r.status),
  ).length;
  const fulfilledRoi = roiRows.filter((r) => ['RELEASED', 'DELIVERED'].includes(r.status)).length;

  const impact = computePaperAndHoursSaved({
    digitalDocuments: totalDocuments,
    finalizedDocuments,
    referralPackets: referrals.length,
    roiFulfilled: fulfilledRoi,
  });

  const digestCode = `DIG-${now.getUTCFullYear()}-${crypto.randomBytes(3).toString('hex').toUpperCase()}`;
  const digestHash = crypto
    .createHash('sha256')
    .update(
      JSON.stringify({
        digestCode,
        periodLabel,
        totalDocuments,
        finalizedDocuments,
        unsignedConsents,
        pendingCosigns,
        activeLegalHolds,
        archivedRecords,
        openRoiRequests,
        redactions: redactions.length,
      }),
    )
    .digest('hex');

  const tsa = await issueTimestampToken({
    subjectType: 'EXECUTIVE_DIGEST',
    subjectRef: digestCode,
    digestHex: digestHash,
    issuedByEmail: actorEmail,
  });

  const snapshot: ExecutiveDigestSnapshot = {
    digestCode,
    periodLabel,
    generatedAt: now.toISOString(),
    totalDocuments,
    finalizedDocuments,
    unsignedConsents,
    pendingCosigns,
    activeLegalHolds,
    archivedRecords,
    openRoiRequests,
    redactionArtifacts: redactions.length,
    referralsSent: referrals.length,
    tsaSealsTotal: tsaRows.length + 1,
    paperPagesSaved: impact.paperPagesSaved,
    adminHoursSaved: impact.adminHoursSaved,
    estimatedCostSavedUsd: impact.estimatedCostSavedUsd,
    tsaSerialNumber: tsa.serialNumber,
    digestHash,
  };

  const msg = await dispatchNativeNotification({
    channel: 'IN_APP',
    category: 'GENERAL',
    recipient: input.recipient || 'executives@facility',
    subject: `Executive Compliance Digest · ${digestCode}`,
    body: `${periodLabel}: ${finalizedDocuments}/${totalDocuments} finalized, ${unsignedConsents} unsigned consent(s), ${pendingCosigns} pending co-sign(s), ${activeLegalHolds} active legal hold(s), ${impact.paperPagesSaved} paper pages saved ($${impact.estimatedCostSavedUsd}).`,
    referenceCode: digestCode,
    metadata: {digestSnapshot: snapshot, kind: 'EXECUTIVE_DIGEST'},
  });

  return {snapshot, messageCode: msg.messageCode};
}

export async function listExecutiveDigests(limit = 12): Promise<ExecutiveDigestSnapshot[]> {
  const rows = await db
    .select()
    .from(notificationOutbox)
    .where(eq(notificationOutbox.category, 'GENERAL'))
    .orderBy(desc(notificationOutbox.createdAt))
    .limit(80);

  const digests: ExecutiveDigestSnapshot[] = [];
  for (const row of rows) {
    const meta = (row.metadataJson ?? {}) as {kind?: string; digestSnapshot?: ExecutiveDigestSnapshot};
    if (meta.kind === 'EXECUTIVE_DIGEST' && meta.digestSnapshot) {
      digests.push(meta.digestSnapshot);
      if (digests.length >= limit) break;
    }
  }
  return digests;
}

export async function renderExecutiveDigestPdf(snapshot: ExecutiveDigestSnapshot): Promise<Buffer> {
  const pdf = await PDFDocument.create();
  const font = await pdf.embedFont(StandardFonts.Helvetica);
  const bold = await pdf.embedFont(StandardFonts.HelveticaBold);
  const page = pdf.addPage([595.28, 841.89]);

  page.drawRectangle({x: 0, y: 745, width: 595.28, height: 96.89, color: rgb(0.05, 0.16, 0.27)});
  page.drawText('OPES CDMS · EXECUTIVE COMPLIANCE DIGEST', {x: 40, y: 805, size: 10, font: bold, color: rgb(0.62, 0.91, 0.85)});
  page.drawText(safeWinAnsi(snapshot.digestCode), {x: 40, y: 780, size: 20, font: bold, color: rgb(1, 1, 1)});
  page.drawText(safeWinAnsi(snapshot.periodLabel), {x: 40, y: 760, size: 10, font, color: rgb(0.82, 0.88, 0.93)});

  const rows: Array<[string, string]> = [
    ['Generated At (UTC)', snapshot.generatedAt],
    ['Total Managed Clinical Documents', String(snapshot.totalDocuments)],
    ['Finalized & Locked Records', String(snapshot.finalizedDocuments)],
    ['Unsigned Consents (Action Needed)', String(snapshot.unsignedConsents)],
    ['Pending Attending Co-Signatures', String(snapshot.pendingCosigns)],
    ['Active Legal Holds (Protected)', String(snapshot.activeLegalHolds)],
    ['Cold-Archived Expired Records', String(snapshot.archivedRecords)],
    ['Open Release of Information (ROI)', String(snapshot.openRoiRequests)],
    ['Redacted PDF Artifacts Produced', String(snapshot.redactionArtifacts)],
    ['Referral Packets Sent (7d)', String(snapshot.referralsSent)],
    ['Ed25519 TSA Timestamp Seals Issued', String(snapshot.tsaSealsTotal)],
    ['Paper Pages Saved (Est.)', `${snapshot.paperPagesSaved} pages`],
    ['Admin & Clinician Hours Reclaimed', `${snapshot.adminHoursSaved} hrs`],
    ['Estimated Operational Savings', `$${snapshot.estimatedCostSavedUsd}`],
  ];

  let y = 710;
  for (const [label, value] of rows) {
    page.drawRectangle({x: 40, y: y - 6, width: 515, height: 24, color: y % 48 === 0 ? rgb(0.96, 0.98, 0.99) : rgb(1, 1, 1)});
    page.drawText(safeWinAnsi(label), {x: 50, y: y + 2, size: 10, font, color: rgb(0.2, 0.27, 0.34)});
    page.drawText(safeWinAnsi(value), {x: 380, y: y + 2, size: 10, font: bold, color: rgb(0.06, 0.16, 0.26)});
    y -= 28;
  }

  y -= 20;
  page.drawRectangle({x: 40, y: y - 58, width: 515, height: 68, color: rgb(0.93, 0.98, 0.97)});
  page.drawText('CRYPTOGRAPHIC INTEGRITY PROOF', {x: 52, y: y - 8, size: 9, font: bold, color: rgb(0.06, 0.46, 0.43)});
  page.drawText(`TSA Serial: ${safeWinAnsi(snapshot.tsaSerialNumber)} (Ed25519-SHA256)`, {x: 52, y: y - 26, size: 9, font, color: rgb(0.12, 0.16, 0.22)});
  page.drawText(`SHA-256: ${safeWinAnsi(snapshot.digestHash)}`, {x: 52, y: y - 42, size: 8, font, color: rgb(0.25, 0.31, 0.38)});

  return Buffer.from(await pdf.save());
}
