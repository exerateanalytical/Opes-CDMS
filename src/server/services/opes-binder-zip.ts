/**
 * @module server/services/opes-binder-zip
 *
 * Generates real downloadable binary `.zip` Accreditation & Audit Defense
 * Bundles using `jszip` and `pdf-lib`, stamped with an Ed25519 TSA timestamp.
 */
import JSZip from 'jszip';
import {PDFDocument, StandardFonts, rgb} from 'pdf-lib';
import {desc, eq, inArray} from 'drizzle-orm';
import {db} from '../../db/index.ts';
import {
  accreditationBinders,
  auditEvents,
  documentInstances,
  documentShareLinks,
  documentVersions,
} from '../../db/schema.ts';
import {issueTimestampToken} from './opes-tsa-service.ts';

function safeWinAnsi(input: string): string {
  return String(input || '').replace(/[^\x20-\x7E]/g, ' ');
}

function escapeCsvCell(val: unknown): string {
  const s = String(val ?? '');
  return `"${s.replace(/"/g, '""')}"`;
}

function computeFormDataDiff(
  prev: Record<string, unknown>,
  curr: Record<string, unknown>,
): Array<{field: string; before: string; after: string}> {
  const keys = Array.from(new Set([...Object.keys(prev), ...Object.keys(curr)]));
  const diffs: Array<{field: string; before: string; after: string}> = [];
  for (const key of keys) {
    const a = prev[key] === undefined || prev[key] === null ? '' : typeof prev[key] === 'object' ? JSON.stringify(prev[key]) : String(prev[key]);
    const b = curr[key] === undefined || curr[key] === null ? '' : typeof curr[key] === 'object' ? JSON.stringify(curr[key]) : String(curr[key]);
    if (a !== b) {
      diffs.push({field: key, before: a.slice(0, 140), after: b.slice(0, 140)});
    }
  }
  return diffs;
}

async function renderSummaryPdf(title: string, subtitle: string, lines: string[]): Promise<Uint8Array> {
  const pdf = await PDFDocument.create();
  const font = await pdf.embedFont(StandardFonts.Helvetica);
  const bold = await pdf.embedFont(StandardFonts.HelveticaBold);
  let page = pdf.addPage([595.28, 841.89]); // A4
  let y = 790;

  page.drawRectangle({x: 0, y: 760, width: 595.28, height: 81.89, color: rgb(0.05, 0.16, 0.27)});
  page.drawText('OPES CDMS - ACCREDITATION & AUDIT DEFENSE', {x: 40, y: 805, size: 10, font: bold, color: rgb(0.65, 0.9, 0.85)});
  page.drawText(safeWinAnsi(title).slice(0, 72), {x: 40, y: 782, size: 15, font: bold, color: rgb(1, 1, 1)});
  y = 735;

  page.drawText(safeWinAnsi(subtitle).slice(0, 96), {x: 40, y, size: 10, font, color: rgb(0.3, 0.35, 0.42)});
  y -= 24;

  for (const raw of lines) {
    if (y < 60) {
      page = pdf.addPage([595.28, 841.89]);
      y = 790;
    }
    const clean = safeWinAnsi(raw);
    const chunks = clean.match(/.{1,92}/g) ?? [''];
    for (const chunk of chunks) {
      if (y < 60) {
        page = pdf.addPage([595.28, 841.89]);
        y = 790;
      }
      page.drawText(chunk, {x: 40, y, size: 9, font, color: rgb(0.12, 0.16, 0.22)});
      y -= 13;
    }
    y -= 2;
  }

  return pdf.save();
}

export async function buildAccreditationBinderZip(binderId: number): Promise<{filename: string; buffer: Buffer} | null> {
  const [binder] = await db
    .select()
    .from(accreditationBinders)
    .where(eq(accreditationBinders.id, binderId))
    .limit(1);
  if (!binder) return null;

  const summary = (binder.summaryJson ?? {}) as {
    frameworkLabel?: string;
    requiredSections?: string[];
    finalizedCount?: number;
    draftCount?: number;
    documents?: Array<{
      id?: number;
      uid: string;
      title: string;
      templateCode: string;
      departmentCode: string;
      status: string;
      contentHash: string;
      verificationCode: string;
      legalHold: boolean;
      cosignedByName: string | null;
      updatedAt: string;
    }>;
    recentAudits?: Array<{
      action: string;
      actorName: string;
      actorEmail: string;
      entryHash: string;
      createdAt: string;
    }>;
  };

  // Resolve numeric document IDs (from summaryJson or by UID lookup for older binders)
  let docIds: number[] = (summary.documents ?? [])
    .map((d) => d.id)
    .filter((id): id is number => typeof id === 'number' && id > 0);
  const uidById = new Map<number, string>();
  for (const d of summary.documents ?? []) {
    if (typeof d.id === 'number' && d.id > 0) uidById.set(d.id, d.uid);
  }
  if (docIds.length === 0 && (summary.documents ?? []).length > 0) {
    const uids = (summary.documents ?? []).map((d) => d.uid).slice(0, 200);
    const resolved = await db
      .select({id: documentInstances.id, uid: documentInstances.uid})
      .from(documentInstances)
      .where(inArray(documentInstances.uid, uids));
    docIds = resolved.map((r) => r.id);
    for (const r of resolved) uidById.set(r.id, r.uid);
  }

  const [versions, shareLinks, accessAudits] =
    docIds.length > 0
      ? await Promise.all([
          db
            .select()
            .from(documentVersions)
            .where(inArray(documentVersions.documentId, docIds))
            .orderBy(documentVersions.documentId, documentVersions.versionNumber)
            .limit(800),
          db
            .select()
            .from(documentShareLinks)
            .where(inArray(documentShareLinks.documentId, docIds))
            .orderBy(desc(documentShareLinks.createdAt))
            .limit(400),
          db
            .select()
            .from(auditEvents)
            .where(inArray(auditEvents.documentId, docIds))
            .orderBy(desc(auditEvents.createdAt))
            .limit(600),
        ])
      : [[], [], []];

  // Build version-by-version visual diffs per document
  const versionsByDoc = new Map<number, typeof versions>();
  for (const v of versions) {
    const list = versionsByDoc.get(v.documentId) ?? [];
    list.push(v);
    versionsByDoc.set(v.documentId, list);
  }

  const versionDiffEntries: Array<{
    documentUid: string;
    fromVersion: number;
    toVersion: number;
    editedBy: string;
    timestamp: string;
    summary: string;
    changedFields: Array<{field: string; before: string; after: string}>;
  }> = [];

  for (const [docId, docVersions] of versionsByDoc.entries()) {
    const docUid = uidById.get(docId) || `DOC-${docId}`;
    for (let i = 0; i < docVersions.length; i++) {
      const curr = docVersions[i]!;
      const prev = i > 0 ? docVersions[i - 1]! : null;
      const changedFields = computeFormDataDiff(
        ((prev?.formData ?? {}) as Record<string, unknown>),
        ((curr.formData ?? {}) as Record<string, unknown>),
      );
      versionDiffEntries.push({
        documentUid: docUid,
        fromVersion: prev ? prev.versionNumber : 0,
        toVersion: curr.versionNumber,
        editedBy: curr.editedByName || 'Unknown',
        timestamp: curr.createdAt.toISOString(),
        summary: curr.summary,
        changedFields,
      });
    }
  }

  const shareAndViewRows = [
    ...shareLinks.map((s) => ({
      source: 'EXTERNAL_SHARE_LINK',
      documentUid: uidById.get(s.documentId) || `DOC-${s.documentId}`,
      actorOrRecipient: s.recipientEmail ? `${s.recipientLabel} <${s.recipientEmail}>` : s.recipientLabel,
      action: s.revokedAt ? 'SHARE_REVOKED' : s.signedAt ? 'SHARE_SIGNED' : 'SHARE_ACTIVE',
      viewCount: s.viewCount,
      allowDownload: s.allowDownload ? 'YES' : 'NO',
      timestamp: (s.signedAt || s.createdAt).toISOString(),
      detail: s.signedAt ? `Signed by ${s.signerName}` : `Expires ${s.expiresAt.toISOString()}`,
    })),
    ...accessAudits
      .filter((a) => /VIEW|SHARE|PRINT|DOWNLOAD|EXPORT|READ|ACCESS|SIGN/i.test(a.action))
      .map((a) => ({
        source: 'AUDIT_ACCESS_LOG',
        documentUid: a.documentId ? uidById.get(a.documentId) || `DOC-${a.documentId}` : 'SYSTEM',
        actorOrRecipient: a.actorEmail ? `${a.actorName} <${a.actorEmail}>` : a.actorName,
        action: a.action,
        viewCount: 1,
        allowDownload: 'LOGGED',
        timestamp: a.createdAt.toISOString(),
        detail: `Chain hash ${a.entryHash.slice(0, 16)}...`,
      })),
  ].sort((a, b) => b.timestamp.localeCompare(a.timestamp));

  const tsa = await issueTimestampToken({
    subjectType: 'BINDER',
    subjectRef: binder.binderCode,
    digestHex: binder.manifestHash,
    issuedByEmail: binder.createdByEmail || 'system',
  });

  const zip = new JSZip();

  // 00: Manifest + Ed25519 TSA Proof
  zip.file(
    '00_MANIFEST_AND_TSA_CERTIFICATE.json',
    JSON.stringify(
      {
        schema: 'opes.accreditation_binder_bundle.v3',
        binderCode: binder.binderCode,
        framework: binder.framework,
        title: binder.title,
        departmentCode: binder.departmentCode,
        dateFrom: binder.dateFrom,
        dateTo: binder.dateTo,
        documentCount: binder.documentCount,
        auditEventCount: binder.auditEventCount,
        legalHoldCount: binder.legalHoldCount,
        versionDiffCount: versionDiffEntries.length,
        shareAndViewLogCount: shareAndViewRows.length,
        manifestSha256: binder.manifestHash,
        tsaTimestamp: {
          serialNumber: tsa.serialNumber,
          keyId: tsa.keyId,
          algorithm: tsa.algorithm,
          issuedAt: tsa.issuedAt.toISOString(),
          signatureB64: tsa.signatureB64,
          tokenHash: tsa.tokenHash,
          publicKeyPem: tsa.publicKeyPem,
        },
      },
      null,
      2,
    ),
  );

  // 01: Formatted Cover Sheet PDF
  const coverPdf = await renderSummaryPdf(
    `${binder.binderCode} - ${binder.title}`,
    `Framework: ${summary.frameworkLabel || binder.framework} | Dept: ${binder.departmentCode}`,
    [
      `Generated By: ${binder.createdByName || binder.createdByEmail}`,
      `Generated At: ${binder.createdAt.toISOString()}`,
      `Total Documents: ${binder.documentCount} (Finalized: ${summary.finalizedCount ?? 0}, Open/Draft: ${summary.draftCount ?? 0})`,
      `Audit Chain Events Included: ${binder.auditEventCount}`,
      `Version Diff Transitions Included: ${versionDiffEntries.length}`,
      `External Share & Access Log Rows: ${shareAndViewRows.length}`,
      `Active Legal Holds: ${binder.legalHoldCount}`,
      `Manifest SHA-256: ${binder.manifestHash}`,
      `TSA Serial Number: ${tsa.serialNumber} (${tsa.algorithm})`,
      `TSA Key ID: ${tsa.keyId}`,
      '----------------------------------------------------------------------------------------',
      'Bundle Contents:',
      '  00_MANIFEST_AND_TSA_CERTIFICATE.json  - Signed manifest & Ed25519 public key proof',
      '  01_COVER_SHEET.pdf                    - This accreditation cover summary',
      '  02_AUDIT_TRAIL.csv                    - Chronological tamper-evident audit chain',
      '  03_DOCUMENTS/*.pdf                    - Individual document verification PDFs',
      '  04_LEGAL_HOLDS.json                   - Active legal hold protection index',
      '  05_VERSION_DIFFS.json & .pdf          - Field-level version change history',
      '  06_SHARE_AND_VIEW_LOGS.csv            - External share links, views, prints & downloads',
      '----------------------------------------------------------------------------------------',
      'Required Accreditation Sections Covered:',
      ...(summary.requiredSections ?? []).map((s, idx) => `  ${idx + 1}. ${s}`),
    ],
  );
  zip.file('01_COVER_SHEET.pdf', coverPdf);

  // 02: Chronological Audit Trail CSV
  const auditLines = [
    ['Action', 'Actor Name', 'Actor Email', 'Chain Entry Hash', 'Timestamp'].map(escapeCsvCell).join(','),
    ...(summary.recentAudits ?? []).map((a) =>
      [a.action, a.actorName, a.actorEmail, a.entryHash, a.createdAt].map(escapeCsvCell).join(','),
    ),
  ];
  zip.file('02_AUDIT_TRAIL.csv', auditLines.join('\n'));

  // 03: Individual Document Summary PDFs (up to 60 for snappy bundle size)
  const docFolder = zip.folder('03_DOCUMENTS');
  const docs = (summary.documents ?? []).slice(0, 60);
  for (const d of docs) {
    const docPdf = await renderSummaryPdf(
      `${d.uid} - ${d.title}`,
      `Template: ${d.templateCode} | Dept: ${d.departmentCode} | Status: ${d.status}`,
      [
        `Verification Code: ${d.verificationCode}`,
        `Document SHA-256: ${d.contentHash}`,
        `Legal Hold Status: ${d.legalHold ? 'ACTIVE LEGAL HOLD - PROTECTED' : 'Standard Retention'}`,
        `Co-Signed By: ${d.cosignedByName || 'Pending / Single Signer'}`,
        `Last Updated: ${d.updatedAt}`,
        `Included in Binder: ${binder.binderCode} (TSA ${tsa.serialNumber})`,
      ],
    );
    const safeName = d.uid.replace(/[^a-zA-Z0-9_-]/g, '_');
    docFolder?.file(`${safeName}.pdf`, docPdf);
  }

  // 04: Legal Holds Index
  const holds = (summary.documents ?? []).filter((d) => d.legalHold);
  zip.file('04_LEGAL_HOLDS.json', JSON.stringify({count: holds.length, items: holds}, null, 2));

  // 05: Visual Version Diffs (structured JSON + readable PDF report)
  zip.file('05_VERSION_DIFFS.json', JSON.stringify({count: versionDiffEntries.length, diffs: versionDiffEntries}, null, 2));
  const diffPdfLines: string[] =
    versionDiffEntries.length === 0
      ? ['No version transitions recorded for documents in this binder.']
      : versionDiffEntries.slice(0, 80).flatMap((entry) => [
          `[${entry.documentUid}] v${entry.fromVersion} -> v${entry.toVersion} by ${entry.editedBy} (${entry.timestamp})`,
          `  Summary: ${entry.summary}`,
          ...entry.changedFields.slice(0, 12).map((cf) => `    * ${cf.field}: "${cf.before}" -> "${cf.after}"`),
          '',
        ]);
  const diffsPdf = await renderSummaryPdf(
    `${binder.binderCode} - Field-Level Version Diffs`,
    `${versionDiffEntries.length} version transition(s) tracked across binder documents`,
    diffPdfLines,
  );
  zip.file('05_VERSION_DIFFS.pdf', diffsPdf);

  // 06: Share & View Access Logs CSV
  const shareLines = [
    ['Source', 'Document UID', 'Actor / Recipient', 'Action', 'Views', 'Download Allowed', 'Timestamp', 'Details']
      .map(escapeCsvCell)
      .join(','),
    ...shareAndViewRows.map((r) =>
      [r.source, r.documentUid, r.actorOrRecipient, r.action, r.viewCount, r.allowDownload, r.timestamp, r.detail]
        .map(escapeCsvCell)
        .join(','),
    ),
  ];
  zip.file('06_SHARE_AND_VIEW_LOGS.csv', shareLines.join('\n'));

  const buffer = await zip.generateAsync({type: 'nodebuffer', compression: 'DEFLATE'});
  return {
    filename: `${binder.binderCode}_${binder.framework}.zip`,
    buffer,
  };
}

