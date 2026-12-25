import {jsPDF} from 'jspdf';
import QRCode from 'qrcode';
import type {DispositionRequest, HospitalBranding} from '../shared/types.ts';

export function downloadBase64Pdf(base64: string, fileName: string) {
  const clean = base64.replace(/^data:[^;]+;base64,/, '').trim();
  const binary = atob(clean);
  const bytes = new Uint8Array(binary.length);
  for (let i = 0; i < binary.length; i++) {
    bytes[i] = binary.charCodeAt(i);
  }
  const blob = new Blob([bytes], {type: 'application/pdf'});
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = fileName;
  document.body.appendChild(a);
  a.click();
  a.remove();
  window.setTimeout(() => URL.revokeObjectURL(url), 1500);
}

export async function downloadCertificateOfDestructionPdf(
  req: DispositionRequest,
  branding: HospitalBranding,
) {
  const doc = new jsPDF({orientation: 'portrait', unit: 'mm', format: 'a4'});
  const pageW = 210;

  doc.setFillColor(15, 41, 66);
  doc.rect(0, 0, pageW, 30, 'F');
  doc.setTextColor(255, 255, 255);
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(15);
  doc.text('CERTIFICATE OF RECORDS DESTRUCTION', 16, 14);
  doc.setFont('helvetica', 'normal');
  doc.setFontSize(9.5);
  doc.text(
    `${branding.hospitalName || 'OPES CDMS'}  |  Health Information Management & Compliance`,
    16,
    22,
  );

  const qrPayload = JSON.stringify({
    certificateCode: req.certificateCode,
    dispositionCode: req.dispositionCode,
    targetUid: req.targetUid,
    hash: req.certificateHash.slice(0, 24),
  });
  const qrDataUrl = await QRCode.toDataURL(qrPayload, {width: 140, margin: 1});
  doc.addImage(qrDataUrl, 'PNG', pageW - 42, 36, 26, 26);

  doc.setTextColor(15, 23, 42);
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(11);
  doc.text(`Certificate Number: ${req.certificateCode}`, 16, 44);
  doc.setFont('helvetica', 'normal');
  doc.setFontSize(9.5);
  doc.text(`Disposition Batch ID: ${req.dispositionCode}`, 16, 51);
  doc.text(
    `Destruction Timestamp (UTC): ${req.destroyedAt ? new Date(req.destroyedAt).toISOString() : 'N/A'}`,
    16,
    58,
  );

  doc.setDrawColor(203, 213, 225);
  doc.line(16, 68, pageW - 16, 68);

  const rows: Array<[string, string]> = [
    ['Disposed Record Type', req.targetType === 'VAULT_FILE' ? 'Vault Binary File & Versions' : 'Structured Clinical Record'],
    ['Record Identifier (UID)', req.targetUid],
    ['Record Title', req.targetTitle],
    ['Department', req.departmentCode],
    ['Scheduled Retention Expiry', req.retentionUntil ? req.retentionUntil.slice(0, 10) : 'Manual / Early Authorization'],
    ['Disposition Basis / Reason', req.reason],
    ['Destruction Method', 'Permanent Cryptographic Purge of Object Storage Binary & PHI Scrubbing'],
    ['Legal Hold Verification', 'Verified NO Active Legal/Litigation Hold at Time of Destruction'],
    ['1st Approver (4-Eyes Step 1)', `${req.firstApproverName} (${req.firstApproverEmail}) — ${req.firstApprovedAt?.slice(0, 19) ?? ''}`],
    ['2nd Approver (4-Eyes Final)', `${req.secondApproverName} (${req.secondApproverEmail}) — ${req.secondApprovedAt?.slice(0, 19) ?? ''}`],
    ['Immutable SHA-256 Proof Hash', req.certificateHash],
  ];

  let y = 78;
  for (const [label, value] of rows) {
    doc.setFont('helvetica', 'bold');
    doc.setFontSize(8.5);
    doc.setTextColor(71, 85, 105);
    doc.text(label, 16, y);
    doc.setFont('helvetica', 'normal');
    doc.setFontSize(9);
    doc.setTextColor(15, 23, 42);
    const wrapped = doc.splitTextToSize(value || '—', 120);
    doc.text(wrapped, 72, y);
    y += Math.max(8, wrapped.length * 4.8 + 3);
  }

  doc.setDrawColor(203, 213, 225);
  doc.rect(16, y + 6, pageW - 32, 26);
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(8.5);
  doc.text('ATTESTATION STATEMENT', 20, y + 13);
  doc.setFont('helvetica', 'normal');
  doc.setFontSize(8);
  const attest = doc.splitTextToSize(
    'This certifies that the record identified above was permanently purged in strict accordance with institutional retention schedules, dual-officer (4-eyes) sign-off policy, and regulatory privacy requirements. This certificate is permanently logged in the cryptographic hash-chained audit trail.',
    pageW - 40,
  );
  doc.text(attest, 20, y + 19);

  doc.setFontSize(7.5);
  doc.setTextColor(100, 116, 139);
  doc.text(
    `${branding.hospitalName} · License ${branding.licenseNumber} · ${branding.address}`,
    16,
    286,
  );

  doc.save(`${req.certificateCode || req.dispositionCode}-Certificate-of-Destruction.pdf`);
}

export async function downloadBarcodeSeparatorSheetPdf(input: {
  departmentCode: string;
  category: string;
  patientMrn: string;
  label?: string;
  branding: HospitalBranding;
}) {
  const dept = (input.departmentCode || 'ADMIN').trim().toUpperCase();
  const cat = (input.category || 'SCANNED_CONSENT').trim().toUpperCase();
  const mrn = (input.patientMrn || '').trim().toUpperCase();
  const marker = `OPES-SEP|${dept}|${cat}|${mrn}`;

  const doc = new jsPDF({orientation: 'portrait', unit: 'mm', format: 'a4'});
  const pageW = 210;

  doc.setFillColor(15, 41, 66);
  doc.rect(0, 0, pageW, 24, 'F');
  doc.setTextColor(255, 255, 255);
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(13);
  doc.text('BATCH SCAN DOCUMENT SEPARATOR SHEET', 16, 15);

  doc.setTextColor(15, 23, 42);
  doc.setFontSize(10);
  doc.setFont('helvetica', 'normal');
  doc.text(
    `${input.branding.hospitalName || 'OPES CDMS'} — Place this cover sheet before each patient document stack when batch scanning.`,
    16,
    36,
  );

  const qrUrl = await QRCode.toDataURL(marker, {width: 320, margin: 2});
  doc.addImage(qrUrl, 'PNG', (pageW - 76) / 2, 50, 76, 76);

  doc.setDrawColor(15, 41, 66);
  doc.setLineWidth(0.6);
  doc.rect(24, 136, pageW - 48, 34);
  doc.setFont('courier', 'bold');
  doc.setFontSize(13);
  doc.text(marker, pageW / 2, 150, {align: 'center'});
  doc.setFont('helvetica', 'normal');
  doc.setFontSize(9.5);
  doc.text(
    `Department: ${dept}   |   Category: ${cat}   |   MRN: ${mrn || 'Assign in Indexing Queue'}`,
    pageW / 2,
    161,
    {align: 'center'},
  );

  if (input.label) {
    doc.setFont('helvetica', 'bold');
    doc.setFontSize(11);
    doc.text(input.label, pageW / 2, 184, {align: 'center'});
  }

  doc.setFont('helvetica', 'normal');
  doc.setFontSize(8.5);
  doc.setTextColor(100, 116, 139);
  doc.text(
    'Machine-readable separator marker embedded for automatic batch splitting in OPES CDMS Capture Queue.',
    pageW / 2,
    275,
    {align: 'center'},
  );

  doc.save(`OPES-Separator-${dept}-${cat}${mrn ? `-${mrn}` : ''}.pdf`);
}
