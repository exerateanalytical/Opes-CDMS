import {jsPDF} from 'jspdf';
import {PDFDocument} from 'pdf-lib';
import QRCode from 'qrcode';
import {authFetch} from './firebase.ts';
import {generateClinicalPdfBlob} from './clinical-pdf.ts';
import type {DocumentInstance, DocumentTemplate, HospitalBranding} from '../shared/types.ts';
import {DEFAULT_BRANDING} from '../shared/types.ts';

interface RequisitionPacketPayload {
  packetId: string;
  meta: {
    packetId: string;
    priority: 'ROUTINE' | 'URGENT' | 'STAT';
    clinicalIndication: string;
    orderingDepartment: string;
    itemCount: number;
    createdAt: string;
    createdByName: string;
    createdByEmail: string;
  };
  documents: DocumentInstance[];
  templatesByCode: Record<string, DocumentTemplate>;
}

function safeFileName(raw: string): string {
  return raw
    .replace(/[^a-zA-Z0-9._-]+/g, '-')
    .replace(/-+/g, '-')
    .replace(/^-|-$/g, '')
    .slice(0, 80);
}

function hexToRgb(hex: string, fallback: [number, number, number] = [15, 41, 66]): [number, number, number] {
  const clean = (hex || '').replace('#', '').trim();
  if (clean.length === 6) {
    const r = parseInt(clean.slice(0, 2), 16);
    const g = parseInt(clean.slice(2, 4), 16);
    const b = parseInt(clean.slice(4, 6), 16);
    if (!Number.isNaN(r) && !Number.isNaN(g) && !Number.isNaN(b)) return [r, g, b];
  }
  return fallback;
}

async function computeSha256Hex(seed: string): Promise<string> {
  try {
    const encoded = new TextEncoder().encode(seed);
    const digest = await crypto.subtle.digest('SHA-256', encoded);
    return Array.from(new Uint8Array(digest))
      .map((b) => b.toString(16).padStart(2, '0'))
      .join('');
  } catch {
    return Array.from(seed)
      .reduce((acc, ch) => (acc * 31 + ch.charCodeAt(0)) >>> 0, 2166136261)
      .toString(16)
      .padStart(16, '0');
  }
}

async function loadCircularLogo(src: string): Promise<string | null> {
  if (!src) return null;
  try {
    const img = new Image();
    img.crossOrigin = 'anonymous';
    await new Promise<void>((resolve, reject) => {
      img.onload = () => resolve();
      img.onerror = () => reject(new Error('Logo load failed'));
      img.src = src;
    });
    const size = Math.min(img.naturalWidth || 256, img.naturalHeight || 256);
    const out = document.createElement('canvas');
    out.width = 256;
    out.height = 256;
    const ctx = out.getContext('2d');
    if (!ctx) return null;
    ctx.beginPath();
    ctx.arc(128, 128, 128, 0, Math.PI * 2);
    ctx.closePath();
    ctx.clip();
    const sx = ((img.naturalWidth || size) - size) / 2;
    const sy = ((img.naturalHeight || size) - size) / 2;
    ctx.drawImage(img, sx, sy, size, size, 0, 0, 256, 256);
    return out.toDataURL('image/png');
  } catch {
    return null;
  }
}

async function buildRequisitionCoverSheetBytes(params: {
  packet: RequisitionPacketPayload;
  branding: HospitalBranding;
  manifestHash: string;
  entries: Array<{doc: DocumentInstance; startPage: number; pageCount: number}>;
  totalPages: number;
}): Promise<ArrayBuffer> {
  const {packet, branding, manifestHash, entries, totalPages} = params;
  const pdf = new jsPDF({orientation: 'portrait', unit: 'mm', format: 'a4', compress: true});
  const pageW = pdf.internal.pageSize.getWidth();
  const pageH = pdf.internal.pageSize.getHeight();
  const marginX = 14;
  const contentW = pageW - marginX * 2;
  const primaryRgb = hexToRgb(branding.primaryColor || '#0F2942');

  const firstDoc = packet.documents[0];
  const verifyTarget = `${window.location.origin}/?verify=${encodeURIComponent(
    firstDoc?.verificationCode || packet.packetId,
  )}`;

  const [logoData, qrUrl] = await Promise.all([
    loadCircularLogo(branding.logoDataUrl || DEFAULT_BRANDING.logoDataUrl),
    QRCode.toDataURL(verifyTarget, {
      margin: 1,
      width: 220,
      color: {dark: '#0F2942', light: '#FFFFFF'},
    }).catch(() => ''),
  ]);

  let y = 14;

  // Header
  const logoSize = 18;
  if (logoData) {
    pdf.addImage(logoData, 'PNG', marginX, y, logoSize, logoSize);
  }
  const textX = marginX + (logoData ? logoSize + 4 : 0);
  pdf.setFont('helvetica', 'bold');
  pdf.setFontSize(11.5);
  pdf.setTextColor(...primaryRgb);
  pdf.text((branding.hospitalName || 'Opes Health DMS').toUpperCase(), textX, y + 5.2);
  pdf.setFont('helvetica', 'normal');
  pdf.setFontSize(7.8);
  pdf.setTextColor(71, 85, 105);
  if (branding.tagline) pdf.text(branding.tagline, textX, y + 9.2);
  if (branding.address) {
    pdf.text(pdf.splitTextToSize(branding.address, contentW - logoSize - 28)[0] ?? '', textX, y + 13);
  }
  if (qrUrl) {
    const qrSize = 20;
    pdf.addImage(qrUrl, 'PNG', pageW - marginX - qrSize, y - 1, qrSize, qrSize);
    pdf.setFont('courier', 'bold');
    pdf.setFontSize(5.5);
    pdf.setTextColor(100, 116, 139);
    pdf.text('SCAN TO VERIFY', pageW - marginX - qrSize / 2, y + qrSize + 2, {align: 'center'});
  }

  y += logoSize + 6;
  pdf.setDrawColor(...primaryRgb);
  pdf.setLineWidth(0.8);
  pdf.line(marginX, y, pageW - marginX, y);
  y += 6;

  // Priority Strip
  const priority = packet.meta.priority || 'ROUTINE';
  const stripRgb: [number, number, number] =
    priority === 'STAT'
      ? [185, 28, 28]
      : priority === 'URGENT'
        ? [217, 119, 6]
        : [13, 138, 114];
  pdf.setFillColor(...stripRgb);
  pdf.rect(marginX, y, contentW, 7.5, 'F');
  pdf.setFont('helvetica', 'bold');
  pdf.setFontSize(8.2);
  pdf.setTextColor(255, 255, 255);
  const priorityText =
    priority === 'STAT'
      ? 'PRIORITY: STAT / IMMEDIATE'
      : priority === 'URGENT'
        ? 'PRIORITY: URGENT'
        : 'PRIORITY: ROUTINE';
  pdf.text(priorityText, marginX + 3.5, y + 5.1);
  pdf.setFont('courier', 'bold');
  pdf.text(`PACKET ID: ${packet.packetId}`, pageW - marginX - 3.5, y + 5.1, {align: 'right'});
  y += 13;

  // Title
  pdf.setFont('helvetica', 'bold');
  pdf.setFontSize(16);
  pdf.setTextColor(...primaryRgb);
  pdf.text('Diagnostic Requisition Packet Cover Sheet', marginX, y);
  y += 5.5;
  pdf.setFont('helvetica', 'normal');
  pdf.setFontSize(8.2);
  pdf.setTextColor(71, 85, 105);
  pdf.text(
    `Combined QR-verified bundle of ${entries.length} linked diagnostic requisition form${entries.length === 1 ? '' : 's'}  ·  ${totalPages} total pages`,
    marginX,
    y,
  );
  y += 7;

  // Patient & Encounter Box
  const allergies = String((firstDoc?.formData as Record<string, unknown> | undefined)?.['allergies'] || '');
  const wardRoom = String((firstDoc?.formData as Record<string, unknown> | undefined)?.['ward_room'] || '');
  const boxH = 30;
  pdf.setFillColor(248, 250, 252);
  pdf.setDrawColor(203, 213, 225);
  pdf.setLineWidth(0.3);
  pdf.rect(marginX, y, contentW, boxH, 'FD');

  pdf.setFont('helvetica', 'bold');
  pdf.setFontSize(7.2);
  pdf.setTextColor(...primaryRgb);
  pdf.text('PATIENT & ENCOUNTER DETAILS', marginX + 4, y + 5.2);

  pdf.setFont('helvetica', 'normal');
  pdf.setFontSize(8.4);
  pdf.setTextColor(15, 23, 42);
  pdf.text(`Patient: ${firstDoc?.patientName || '—'}`, marginX + 4, y + 11.2);
  pdf.text(`MRN: ${firstDoc?.patientMrn || '—'}`, marginX + contentW * 0.56, y + 11.2);
  pdf.text(`DOB: ${firstDoc?.patientDob || '—'}`, marginX + 4, y + 16.8);
  pdf.text(`Encounter #: ${firstDoc?.encounterNumber || '—'}`, marginX + contentW * 0.56, y + 16.8);
  pdf.text(`Ward / Bed: ${wardRoom || '—'}`, marginX + 4, y + 22.4);
  pdf.text(`Ordering Dept: ${packet.meta.orderingDepartment || '—'}`, marginX + contentW * 0.56, y + 22.4);
  pdf.setFont('helvetica', 'bold');
  pdf.setTextColor(allergies ? 185 : 71, allergies ? 28 : 85, allergies ? 28 : 105);
  pdf.text(`Allergies / Alerts: ${allergies || 'None recorded'}`, marginX + 4, y + 27.5);
  y += boxH + 5;

  // Clinical Indication Box
  const indicationLines = pdf.splitTextToSize(
    packet.meta.clinicalIndication || 'See individual requisition forms enclosed.',
    contentW - 8,
  ) as string[];
  const indBoxH = 10 + indicationLines.length * 4.3;
  pdf.setFillColor(240, 253, 250);
  pdf.setDrawColor(13, 138, 114);
  pdf.setLineWidth(0.35);
  pdf.rect(marginX, y, contentW, indBoxH, 'FD');
  pdf.setFont('helvetica', 'bold');
  pdf.setFontSize(7.2);
  pdf.setTextColor(13, 138, 114);
  pdf.text('SHARED CLINICAL INDICATION', marginX + 4, y + 5.2);
  pdf.setFont('helvetica', 'normal');
  pdf.setFontSize(8.2);
  pdf.setTextColor(15, 23, 42);
  pdf.text(indicationLines, marginX + 4, y + 10.2);
  y += indBoxH + 7;

  // Manifest Table
  pdf.setFont('helvetica', 'bold');
  pdf.setFontSize(9.2);
  pdf.setTextColor(...primaryRgb);
  pdf.text('Enclosed Requisition Manifest', marginX, y);
  y += 3;

  const headH = 7;
  const rowH = 7.5;
  pdf.setFillColor(...primaryRgb);
  pdf.rect(marginX, y, contentW, headH, 'F');
  pdf.setFont('helvetica', 'bold');
  pdf.setFontSize(6.6);
  pdf.setTextColor(255, 255, 255);
  pdf.text('#', marginX + 2.5, y + 4.7);
  pdf.text('UID / CODE', marginX + 9, y + 4.7);
  pdf.text('DEPT', marginX + 44, y + 4.7);
  pdf.text('REQUISITION TITLE', marginX + 58, y + 4.7);
  pdf.text('STATUS', pageW - marginX - 38, y + 4.7);
  pdf.text('QR CODE', pageW - marginX - 22, y + 4.7);
  pdf.text('PAGES', pageW - marginX - 2.5, y + 4.7, {align: 'right'});
  y += headH;

  entries.forEach((entry, idx) => {
    if (y + rowH > pageH - 36) {
      pdf.addPage();
      y = 14;
    }
    if (idx % 2 === 1) {
      pdf.setFillColor(248, 250, 252);
      pdf.rect(marginX, y, contentW, rowH, 'F');
    }
    pdf.setDrawColor(226, 232, 240);
    pdf.setLineWidth(0.2);
    pdf.rect(marginX, y, contentW, rowH, 'S');

    pdf.setFont('courier', 'bold');
    pdf.setFontSize(6.3);
    pdf.setTextColor(71, 85, 105);
    pdf.text(String(idx + 1), marginX + 2.5, y + 4.8);
    pdf.setTextColor(...primaryRgb);
    pdf.text(entry.doc.templateCode, marginX + 9, y + 4.8);
    pdf.setFont('courier', 'normal');
    pdf.setTextColor(15, 23, 42);
    pdf.text(entry.doc.departmentCode, marginX + 44, y + 4.8);

    pdf.setFont('helvetica', 'normal');
    pdf.setFontSize(6.9);
    const maxTitleW = contentW - 101;
    const clipped = pdf.splitTextToSize(entry.doc.title, maxTitleW)[0] ?? entry.doc.title;
    pdf.text(clipped, marginX + 58, y + 4.8);

    pdf.setFont('helvetica', 'bold');
    pdf.setFontSize(5.9);
    pdf.setTextColor(71, 85, 105);
    pdf.text(entry.doc.status, pageW - marginX - 38, y + 4.8);

    pdf.setFont('courier', 'normal');
    pdf.setFontSize(5.8);
    pdf.text(entry.doc.verificationCode.slice(0, 10), pageW - marginX - 22, y + 4.8);

    const endPage = entry.startPage + entry.pageCount - 1;
    const pText = entry.pageCount === 1 ? `p. ${entry.startPage}` : `pp. ${entry.startPage}-${endPage}`;
    pdf.text(pText, pageW - marginX - 2.5, y + 4.8, {align: 'right'});
    y += rowH;
  });

  // Ordering Clinician & SHA-256 Integrity Block
  y += 7;
  if (y + 24 > pageH - 18) {
    pdf.addPage();
    y = 14;
  }
  pdf.setDrawColor(203, 213, 225);
  pdf.setFillColor(255, 255, 255);
  pdf.rect(marginX, y, contentW, 20, 'FD');
  pdf.setFont('helvetica', 'bold');
  pdf.setFontSize(7.2);
  pdf.setTextColor(...primaryRgb);
  pdf.text('REQUESTING CLINICIAN & INTEGRITY SEAL', marginX + 4, y + 5.2);
  pdf.setFont('helvetica', 'normal');
  pdf.setFontSize(8.0);
  pdf.setTextColor(15, 23, 42);
  pdf.text(
    `Requested By: ${packet.meta.createdByName || '—'}  ·  Created: ${new Date(
      packet.meta.createdAt || Date.now(),
    ).toLocaleString()}`,
    marginX + 4,
    y + 10.6,
  );
  pdf.setFont('courier', 'normal');
  pdf.setFontSize(6.4);
  pdf.setTextColor(71, 85, 105);
  pdf.text(`Packet SHA-256 Digest: ${manifestHash}`, marginX + 4, y + 15.8);

  // Footer
  const footerY = pageH - 9.5;
  pdf.setDrawColor(203, 213, 225);
  pdf.setLineWidth(0.25);
  pdf.line(marginX, footerY - 3.5, pageW - marginX, footerY - 3.5);
  pdf.setFont('helvetica', 'bold');
  pdf.setFontSize(6.8);
  pdf.setTextColor(...primaryRgb);
  pdf.text('Powered by OPES CDMS', marginX, footerY);
  pdf.setFont('courier', 'normal');
  pdf.setFontSize(5.9);
  pdf.setTextColor(100, 116, 139);
  pdf.text(
    `Diagnostic Requisition Packet · ${packet.packetId} · ${new Date().toLocaleDateString()}`,
    pageW - marginX,
    footerY,
    {align: 'right'},
  );

  return pdf.output('arraybuffer');
}

export async function downloadRequisitionPacketPdf(opts: {
  packetId: string;
  branding?: HospitalBranding;
  onProgress?: (msg: string) => void;
}): Promise<{fileName: string; docCount: number; pageCount: number}> {
  opts.onProgress?.('Loading requisition packet…');
  const res = await authFetch(
    `/api/v1/requisitions/packets/${encodeURIComponent(opts.packetId)}`,
  );
  if (!res.ok) {
    const body = (await res.json().catch(() => ({}))) as {error?: string};
    throw new Error(body.error || `Unable to load requisition packet (${res.status}).`);
  }
  const packet = (await res.json()) as RequisitionPacketPayload;
  if (!packet.documents || packet.documents.length === 0) {
    throw new Error('This requisition packet contains no accessible documents.');
  }

  const branding = opts.branding ?? DEFAULT_BRANDING;
  const renderedDocs: Array<{doc: DocumentInstance; pdfDoc: PDFDocument; pageCount: number}> = [];

  for (let i = 0; i < packet.documents.length; i += 1) {
    const doc = packet.documents[i];
    const template = packet.templatesByCode[doc.templateCode];
    if (!template) continue;
    opts.onProgress?.(`Rendering ${doc.templateCode} (${i + 1}/${packet.documents.length})…`);
    const {blob} = await generateClinicalPdfBlob({
      template,
      document: doc,
      formData: (doc.formData ?? {}) as Record<string, unknown>,
      mode: 'fill',
      branding,
      paperSize: 'A4',
    });
    const bytes = await blob.arrayBuffer();
    const loaded = await PDFDocument.load(bytes);
    renderedDocs.push({doc, pdfDoc: loaded, pageCount: loaded.getPageCount()});
  }

  if (renderedDocs.length === 0) {
    throw new Error('Could not render any templates inside this requisition packet.');
  }

  const manifestHash = await computeSha256Hex(
    JSON.stringify({
      packetId: packet.packetId,
      priority: packet.meta.priority,
      docs: renderedDocs.map((r) => ({
        uid: r.doc.uid,
        code: r.doc.templateCode,
        hash: r.doc.contentHash,
      })),
    }),
  );

  let cursorPage = 2;
  const entries = renderedDocs.map((item) => {
    const e = {doc: item.doc, startPage: cursorPage, pageCount: item.pageCount};
    cursorPage += item.pageCount;
    return e;
  });

  const totalPages = 1 + renderedDocs.reduce((sum, item) => sum + item.pageCount, 0);
  opts.onProgress?.('Building QR cover sheet & merging PDF…');
  const coverBytes = await buildRequisitionCoverSheetBytes({
    packet,
    branding,
    manifestHash,
    entries,
    totalPages,
  });

  const merged = await PDFDocument.create();
  merged.setTitle(`Diagnostic Requisition Packet ${packet.packetId}`);
  merged.setAuthor(branding.hospitalName || 'OPES CDMS');
  merged.setCreator('OPES CDMS Document Engine');

  const coverPdf = await PDFDocument.load(coverBytes);
  const coverPages = await merged.copyPages(coverPdf, coverPdf.getPageIndices());
  for (const p of coverPages) merged.addPage(p);

  for (const item of renderedDocs) {
    const pages = await merged.copyPages(item.pdfDoc, item.pdfDoc.getPageIndices());
    for (const p of pages) merged.addPage(p);
  }

  const finalBytes = await merged.save();
  const blob = new Blob([new Uint8Array(finalBytes)], {type: 'application/pdf'});
  const mrnPart = packet.documents[0]?.patientMrn
    ? `-${safeFileName(packet.documents[0].patientMrn)}`
    : '';
  const fileName = `Requisition-Packet-${safeFileName(packet.packetId)}${mrnPart}.pdf`;

  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = fileName;
  document.body.appendChild(a);
  a.click();
  a.remove();
  window.setTimeout(() => URL.revokeObjectURL(url), 1200);

  return {fileName, docCount: renderedDocs.length, pageCount: merged.getPageCount()};
}
