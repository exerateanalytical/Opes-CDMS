import {jsPDF} from 'jspdf';
import {PDFDocument} from 'pdf-lib';
import QRCode from 'qrcode';
import type {
  DocumentTemplate,
  HospitalBranding,
  PaperSize,
  PatientRecord,
  UserProfile,
} from '../shared/types.ts';
import {DEFAULT_BRANDING, DOCUMENT_TYPE_LABELS} from '../shared/types.ts';
import {generateClinicalPdfBlob} from './clinical-pdf.ts';

export interface ReferralPacketDetails {
  receivingFacility: string;
  receivingDepartment?: string;
  urgency: 'ROUTINE' | 'URGENT' | 'EMERGENCY';
  reasonForReferral: string;
  includeCounterReferralSlip: boolean;
  attachmentSummary?: string;
  clinicianSignatureDataUrl?: string;
}

export interface AttachedPacketFile {
  name: string;
  mimeType: string;
  dataUrl: string;
}

export interface VisitPacketOptions {
  packetTitle: string;
  encounterNumber: string;
  templates: DocumentTemplate[];
  mode: 'blank' | 'fill';
  paperSize: PaperSize;
  branding: HospitalBranding;
  includeCoverSheet: boolean;
  patient?: PatientRecord | null;
  includeClinicianCredentials?: boolean;
  clinicianProfile?: UserProfile | null;
  copyLabel?: string;
  referralDetails?: ReferralPacketDetails;
  attachedFiles?: AttachedPacketFile[];
  onProgress?: (progress: {current: number; total: number; label: string}) => void;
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

async function computePacketSha256(seed: string): Promise<string> {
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

function dataUrlToUint8Array(dataUrl: string): Uint8Array {
  const parts = dataUrl.split(',');
  const base64 = parts[1] ?? '';
  const binary = atob(base64);
  const bytes = new Uint8Array(binary.length);
  for (let i = 0; i < binary.length; i += 1) {
    bytes[i] = binary.charCodeAt(i);
  }
  return bytes;
}

async function loadLogoCircular(src: string): Promise<string | null> {
  try {
    const img = new Image();
    img.crossOrigin = 'anonymous';
    await new Promise<void>((resolve, reject) => {
      img.onload = () => resolve();
      img.onerror = () => reject(new Error('Logo load failed'));
      img.src = src;
    });
    const size = Math.min(img.naturalWidth || 256, img.naturalHeight || 256);
    const outSize = 256;
    const canvas = document.createElement('canvas');
    canvas.width = outSize;
    canvas.height = outSize;
    const ctx = canvas.getContext('2d');
    if (!ctx) return null;
    ctx.beginPath();
    ctx.arc(outSize / 2, outSize / 2, outSize / 2, 0, Math.PI * 2);
    ctx.closePath();
    ctx.clip();
    const sx = ((img.naturalWidth || size) - size) / 2;
    const sy = ((img.naturalHeight || size) - size) / 2;
    ctx.drawImage(img, sx, sy, size, size, 0, 0, outSize, outSize);
    return canvas.toDataURL('image/png');
  } catch {
    return null;
  }
}

export function buildPrefillFormData(
  patient?: PatientRecord | null,
  encounterNumber?: string,
  includeClinician?: boolean,
  clinician?: UserProfile | null,
): Record<string, unknown> {
  const data: Record<string, unknown> = {};
  if (patient) {
    data['patient_name'] = patient.fullName;
    data['patient_mrn'] = patient.mrn;
    if (patient.dateOfBirth) data['patient_dob'] = patient.dateOfBirth;
    if (patient.sex) {
      data['patient_sex'] = patient.sex;
      data['sex'] = patient.sex;
    }
    if (patient.phone) {
      data['patient_phone'] = patient.phone;
      data['phone'] = patient.phone;
    }
    if (patient.address) data['patient_address'] = patient.address;
    if (patient.bloodGroup) data['blood_group'] = patient.bloodGroup;
    if (patient.allergies) data['allergies'] = patient.allergies;
  }
  if (encounterNumber?.trim()) {
    data['encounter_no'] = encounterNumber.trim();
  }
  if (includeClinician && clinician) {
    if (clinician.displayName) {
      data['clinician_name'] = clinician.displayName;
      data['provider_name'] = clinician.displayName;
      data['author_name'] = clinician.displayName;
      data['physician_name'] = clinician.displayName;
      data['signed_by'] = clinician.displayName;
    }
    if (clinician.licenseNumber) {
      data['license_number'] = clinician.licenseNumber;
      data['clinician_license'] = clinician.licenseNumber;
      data['reg_number'] = clinician.licenseNumber;
    }
    if (clinician.jobTitle) {
      data['clinician_title'] = clinician.jobTitle;
      data['title_role'] = clinician.jobTitle;
    }
    if (clinician.departmentCode) data['department'] = clinician.departmentCode;
    if (clinician.phone) data['clinician_phone'] = clinician.phone;
    if (clinician.facility) data['facility'] = clinician.facility;
    if (clinician.signatureDataUrl) {
      data['clinician_signature'] = clinician.signatureDataUrl;
      data['provider_signature'] = clinician.signatureDataUrl;
      data['signature'] = clinician.signatureDataUrl;
    }
  }
  return data;
}

async function generateCoverSheetPdfBytes(params: {
  packetCode: string;
  packetHash: string;
  packetTitle: string;
  encounterNumber: string;
  paperSize: PaperSize;
  mode: 'blank' | 'fill';
  branding: HospitalBranding;
  patient?: PatientRecord | null;
  clinicianProfile?: UserProfile | null;
  referralDetails?: ReferralPacketDetails;
  attachedFiles?: AttachedPacketFile[];
  entries: Array<{template: DocumentTemplate; pageCount: number; startPage: number}>;
  totalPages: number;
}): Promise<ArrayBuffer> {
  const {
    packetCode,
    packetHash,
    packetTitle,
    encounterNumber,
    paperSize,
    mode,
    branding,
    patient,
    clinicianProfile,
    referralDetails,
    attachedFiles = [],
    entries,
    totalPages,
  } = params;

  const isA5 = paperSize === 'A5';
  const pdf = new jsPDF({
    orientation: 'portrait',
    unit: 'mm',
    format: isA5 ? 'a5' : 'a4',
    compress: true,
  });

  const pageW = pdf.internal.pageSize.getWidth();
  const pageH = pdf.internal.pageSize.getHeight();
  const marginX = isA5 ? 10 : 14;
  const contentW = pageW - marginX * 2;
  const primaryRgb = hexToRgb(branding.primaryColor || '#0F2942');

  const logoData = await loadLogoCircular(branding.logoDataUrl || DEFAULT_BRANDING.logoDataUrl);
  const qrUrl = await QRCode.toDataURL(
    `${window.location.origin}/?verify=${encodeURIComponent(packetCode)}`,
    {margin: 1, width: 200, color: {dark: '#0F2942', light: '#FFFFFF'}},
  ).catch(() => '');

  let y = isA5 ? 11 : 15;

  // Header
  const logoSize = isA5 ? 15 : 19;
  if (logoData) {
    pdf.addImage(logoData, 'PNG', marginX, y, logoSize, logoSize);
  }
  const textX = marginX + (logoData ? logoSize + 4 : 0);
  pdf.setFont('helvetica', 'bold');
  pdf.setFontSize(isA5 ? 9.5 : 11.5);
  pdf.setTextColor(...primaryRgb);
  pdf.text(branding.hospitalName.toUpperCase(), textX, y + 5.5);
  pdf.setFont('helvetica', 'normal');
  pdf.setFontSize(isA5 ? 6.5 : 7.8);
  pdf.setTextColor(71, 85, 105);
  if (branding.tagline) pdf.text(branding.tagline, textX, y + 9.5);
  if (branding.address) {
    pdf.text(pdf.splitTextToSize(branding.address, contentW - logoSize - 24)[0] ?? '', textX, y + 13.2);
  }
  if (qrUrl) {
    const qrSize = isA5 ? 15 : 18;
    pdf.addImage(qrUrl, 'PNG', pageW - marginX - qrSize, y, qrSize, qrSize);
  }

  y += logoSize + 5;
  pdf.setDrawColor(...primaryRgb);
  pdf.setLineWidth(0.8);
  pdf.line(marginX, y, pageW - marginX, y);
  y += isA5 ? 6 : 8;

  // Title Band
  pdf.setFont('courier', 'bold');
  pdf.setFontSize(isA5 ? 6.3 : 7.3);
  pdf.setTextColor(100, 116, 139);
  pdf.text(
    `${referralDetails ? 'SIGNED REFERRAL & COUNTER-REFERRAL PACKET' : 'MULTI-TEMPLATE VISIT PACKET'}  ·  ${packetCode}  ·  ${mode === 'blank' ? 'BLANK PRINT BUNDLE' : 'PRE-FILLED PACKET'}`,
    marginX,
    y,
  );
  y += isA5 ? 5.5 : 6.8;

  pdf.setFont('helvetica', 'bold');
  pdf.setFontSize(isA5 ? 13 : 17);
  pdf.setTextColor(...primaryRgb);
  const titleLines = pdf.splitTextToSize(packetTitle || 'Patient Visit Packet', contentW) as string[];
  pdf.text(titleLines, marginX, y);
  y += titleLines.length * (isA5 ? 5.4 : 6.8) + 3;

  // Patient / Packet Summary Box
  const boxH = patient ? (isA5 ? 24 : 28) : (isA5 ? 15 : 17);
  pdf.setFillColor(248, 250, 252);
  pdf.setDrawColor(203, 213, 225);
  pdf.setLineWidth(0.3);
  pdf.rect(marginX, y, contentW, boxH, 'FD');

  pdf.setFont('helvetica', 'bold');
  pdf.setFontSize(isA5 ? 6.4 : 7.2);
  pdf.setTextColor(...primaryRgb);
  pdf.text(patient ? 'PATIENT & ENCOUNTER SUMMARY' : 'PACKET METADATA', marginX + 4, y + 5.2);

  pdf.setFont('helvetica', 'normal');
  pdf.setFontSize(isA5 ? 7.0 : 8.2);
  pdf.setTextColor(15, 23, 42);
  if (patient) {
    pdf.text(`Patient: ${patient.fullName}`, marginX + 4, y + 10.5);
    pdf.text(`MRN: ${patient.mrn}`, marginX + contentW * 0.55, y + 10.5);
    pdf.text(`DOB: ${patient.dateOfBirth || '—'}   Sex: ${patient.sex || '—'}`, marginX + 4, y + 15.8);
    pdf.text(`Blood Group: ${patient.bloodGroup || '—'}`, marginX + contentW * 0.55, y + 15.8);
    pdf.text(`Allergies: ${patient.allergies || 'None recorded'}`, marginX + 4, y + 21.1);
    if (encounterNumber) {
      pdf.text(`Encounter: ${encounterNumber}`, marginX + contentW * 0.55, y + 21.1);
    }
  } else {
    pdf.text(`Prepared By: ${clinicianProfile?.displayName || 'Clinical Workstation'}`, marginX + 4, y + 10.8);
    pdf.text(
      `Generated: ${new Date().toLocaleString()}   ·   ${totalPages} Total Pages`,
      marginX + contentW * 0.45,
      y + 10.8,
    );
  }
  y += boxH + (isA5 ? 4.5 : 6);

  // Referral Dispatch & Clinical Transfer Box
  if (referralDetails) {
    const reasonLines = pdf.splitTextToSize(
      `Reason / Clinical Summary: ${referralDetails.reasonForReferral || 'See enclosed clinical summary.'}`,
      contentW - 8,
    ) as string[];
    const refBoxH = (isA5 ? 20 : 22) + reasonLines.length * (isA5 ? 3.5 : 4.2);
    pdf.setFillColor(240, 253, 250);
    pdf.setDrawColor(13, 138, 114);
    pdf.setLineWidth(0.45);
    pdf.rect(marginX, y, contentW, refBoxH, 'FD');

    pdf.setFont('helvetica', 'bold');
    pdf.setFontSize(isA5 ? 6.8 : 7.8);
    pdf.setTextColor(13, 138, 114);
    pdf.text(
      `REFERRAL DISPATCH · URGENCY: ${referralDetails.urgency}`,
      marginX + 4,
      y + 5.2,
    );
    pdf.setFont('helvetica', 'bold');
    pdf.setFontSize(isA5 ? 7.2 : 8.4);
    pdf.setTextColor(15, 23, 42);
    pdf.text(
      `Receiving Facility: ${referralDetails.receivingFacility}${referralDetails.receivingDepartment ? ` (${referralDetails.receivingDepartment})` : ''}`,
      marginX + 4,
      y + 10.6,
    );
    pdf.setFont('helvetica', 'normal');
    pdf.setFontSize(isA5 ? 6.8 : 7.8);
    pdf.text(reasonLines, marginX + 4, y + 15.6);
    if (referralDetails.attachmentSummary || attachedFiles.length > 0) {
      const attLabel =
        referralDetails.attachmentSummary ||
        `${attachedFiles.length} attached file(s): ${attachedFiles.map((f) => f.name).join(', ')}`;
      pdf.setFontSize(isA5 ? 6.2 : 7.0);
      pdf.setTextColor(71, 85, 105);
      pdf.text(
        pdf.splitTextToSize(`Attachments: ${attLabel}`, contentW - 8)[0] ?? '',
        marginX + 4,
        y + refBoxH - 3.5,
      );
    }
    y += refBoxH + (isA5 ? 4.5 : 6);
  }

  // Table of Contents
  pdf.setFont('helvetica', 'bold');
  pdf.setFontSize(isA5 ? 8.2 : 9.5);
  pdf.setTextColor(...primaryRgb);
  pdf.text(
    `Packet Contents (${entries.length} Forms${attachedFiles.length > 0 ? ` + ${attachedFiles.length} Attachments` : ''} · ${totalPages} Pages)`,
    marginX,
    y,
  );
  y += 3;

  const headH = isA5 ? 6 : 7;
  const rowH = isA5 ? 6.0 : 7.0;
  pdf.setFillColor(...primaryRgb);
  pdf.rect(marginX, y, contentW, headH, 'F');
  pdf.setFont('helvetica', 'bold');
  pdf.setFontSize(isA5 ? 6.2 : 7.0);
  pdf.setTextColor(255, 255, 255);
  pdf.text('#', marginX + 3, y + headH / 2 + 1.1);
  pdf.text('CODE', marginX + 10, y + headH / 2 + 1.1);
  pdf.text('FORM TITLE', marginX + 32, y + headH / 2 + 1.1);
  pdf.text('TYPE', pageW - marginX - 36, y + headH / 2 + 1.1);
  pdf.text('PAGES', pageW - marginX - 3, y + headH / 2 + 1.1, {align: 'right'});
  y += headH;

  entries.forEach((entry, idx) => {
    if (y + rowH > pageH - 32) {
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
    pdf.setFontSize(isA5 ? 6.2 : 7.0);
    pdf.setTextColor(71, 85, 105);
    pdf.text(String(idx + 1), marginX + 3, y + rowH / 2 + 1.1);
    pdf.setTextColor(...primaryRgb);
    pdf.text(entry.template.code, marginX + 10, y + rowH / 2 + 1.1);

    pdf.setFont('helvetica', 'normal');
    pdf.setFontSize(isA5 ? 6.4 : 7.2);
    pdf.setTextColor(15, 23, 42);
    const maxTitleW = contentW - 72;
    const clippedTitle = pdf.splitTextToSize(entry.template.title, maxTitleW)[0] ?? entry.template.title;
    pdf.text(clippedTitle, marginX + 32, y + rowH / 2 + 1.1);

    pdf.setFontSize(isA5 ? 5.6 : 6.4);
    pdf.setTextColor(100, 116, 139);
    const typeLabel = DOCUMENT_TYPE_LABELS[entry.template.documentType] ?? entry.template.documentType;
    pdf.text(pdf.splitTextToSize(typeLabel, 22)[0] ?? typeLabel, pageW - marginX - 36, y + rowH / 2 + 1.1);

    const endPage = entry.startPage + entry.pageCount - 1;
    const pageLabel = entry.pageCount === 1 ? `p. ${entry.startPage}` : `pp. ${entry.startPage}-${endPage}`;
    pdf.setFont('courier', 'normal');
    pdf.setTextColor(15, 23, 42);
    pdf.text(pageLabel, pageW - marginX - 3, y + rowH / 2 + 1.1, {align: 'right'});
    y += rowH;
  });

  // Clinician Signature & SHA-256 Verification Seal + Optional Counter-Referral Return Slip
  if (referralDetails) {
    y += 5;
    if (y + 38 > pageH - 16) {
      pdf.addPage();
      y = 14;
    }

    const sigBoxH = isA5 ? 24 : 28;
    pdf.setDrawColor(203, 213, 225);
    pdf.setFillColor(255, 255, 255);
    pdf.rect(marginX, y, contentW, sigBoxH, 'FD');

    pdf.setFont('helvetica', 'bold');
    pdf.setFontSize(isA5 ? 6.5 : 7.4);
    pdf.setTextColor(...primaryRgb);
    pdf.text('REFERRING CLINICIAN SIGNATURE & CRYPTOGRAPHIC SEAL', marginX + 4, y + 5.2);

    pdf.setFont('helvetica', 'normal');
    pdf.setFontSize(isA5 ? 6.6 : 7.6);
    pdf.setTextColor(15, 23, 42);
    const signerLabel = clinicianProfile
      ? `${clinicianProfile.displayName}${clinicianProfile.jobTitle ? ` · ${clinicianProfile.jobTitle}` : ''}${clinicianProfile.licenseNumber ? ` · Lic: ${clinicianProfile.licenseNumber}` : ''}`
      : 'Authorized Referring Clinician';
    pdf.text(signerLabel, marginX + 4, y + 10.5);
    pdf.setFont('courier', 'normal');
    pdf.setFontSize(isA5 ? 5.6 : 6.4);
    pdf.setTextColor(71, 85, 105);
    pdf.text(`SHA-256: ${packetHash.slice(0, 48)}…`, marginX + 4, y + 15.8);
    pdf.text(`Signed Timestamp: ${new Date().toISOString()}`, marginX + 4, y + 20.5);

    const sigDataUrl = referralDetails.clinicianSignatureDataUrl || clinicianProfile?.signatureDataUrl;
    if (sigDataUrl && sigDataUrl.startsWith('data:image')) {
      try {
        const sigFmt = sigDataUrl.includes('image/jpeg') ? 'JPEG' : 'PNG';
        pdf.addImage(sigDataUrl, sigFmt, pageW - marginX - 42, y + 4, 38, sigBoxH - 8);
      } catch {
        // ignore invalid signature image
      }
    }
    y += sigBoxH + 5;

    if (referralDetails.includeCounterReferralSlip) {
      const slipH = isA5 ? 42 : 48;
      if (y + slipH > pageH - 16) {
        pdf.addPage();
        y = 14;
      }
      pdf.setDrawColor(...primaryRgb);
      pdf.setLineDashPattern([2, 1.5], 0);
      pdf.rect(marginX, y, contentW, slipH, 'S');
      pdf.setLineDashPattern([], 0);

      pdf.setFont('helvetica', 'bold');
      pdf.setFontSize(isA5 ? 7.0 : 8.2);
      pdf.setTextColor(...primaryRgb);
      pdf.text('COUNTER-REFERRAL RETURN SLIP (FICHE DE CONTRE-RÉFÉRENCE)', marginX + 4, y + 5.8);
      pdf.setFont('helvetica', 'normal');
      pdf.setFontSize(isA5 ? 6.2 : 7.0);
      pdf.setTextColor(71, 85, 105);
      pdf.text(
        `Please complete and return to ${branding.hospitalName} (${patient?.mrn || packetCode}).`,
        marginX + 4,
        y + 10.6,
      );
      pdf.setTextColor(15, 23, 42);
      pdf.text('Receiving Specialist Assessment / Final Diagnosis: __________________________________________', marginX + 4, y + 17.8);
      pdf.text('Treatment Initiated & Follow-up Plan: ____________________________________________________', marginX + 4, y + 25.0);
      pdf.text('Date Seen: ___________________   Receiving Clinician Name & Stamp: _______________________', marginX + 4, y + 32.2);
      pdf.text('Return Transfer Clearance:  [ ] Fit for Follow-Up at Origin   [ ] Admit / Retain at Receiving Site', marginX + 4, y + 39.2);
    }
  }

  // Footer
  const footerY = pageH - (isA5 ? 8 : 10);
  pdf.setDrawColor(203, 213, 225);
  pdf.setLineWidth(0.25);
  pdf.line(marginX, footerY - 3.5, pageW - marginX, footerY - 3.5);
  pdf.setFont('helvetica', 'bold');
  pdf.setFontSize(isA5 ? 6.0 : 6.8);
  pdf.setTextColor(...primaryRgb);
  pdf.text('Powered by OPES CDMS', marginX, footerY);
  pdf.setFont('courier', 'normal');
  pdf.setFontSize(isA5 ? 5.2 : 5.8);
  pdf.setTextColor(100, 116, 139);
  pdf.text(`Cover Sheet · ${packetCode} · ${new Date().toLocaleDateString()}`, pageW - marginX, footerY, {
    align: 'right',
  });

  return pdf.output('arraybuffer');
}

export async function generateVisitPacketPdf(
  opts: VisitPacketOptions,
): Promise<{fileName: string; pageCount: number; docCount: number; packetHash: string}> {
  if (opts.templates.length === 0) {
    throw new Error('Select at least one template to build a visit packet.');
  }

  const formData =
    opts.mode === 'fill'
      ? buildPrefillFormData(
          opts.patient,
          opts.encounterNumber,
          opts.includeClinicianCredentials,
          opts.clinicianProfile,
        )
      : {};

  const attachedFiles = opts.attachedFiles ?? [];
  const totalSteps = opts.templates.length + attachedFiles.length + (opts.includeCoverSheet ? 1 : 0);
  const renderedDocs: Array<{template: DocumentTemplate; pdfDoc: PDFDocument; pageCount: number}> = [];

  for (let i = 0; i < opts.templates.length; i += 1) {
    const template = opts.templates[i];
    opts.onProgress?.({
      current: i + 1,
      total: totalSteps,
      label: `Rendering ${template.code} (${i + 1}/${opts.templates.length})…`,
    });
    const {blob} = await generateClinicalPdfBlob({
      template,
      formData,
      mode: opts.mode,
      branding: opts.branding,
      paperSize: opts.paperSize,
      copyLabel: opts.copyLabel,
    });
    const bytes = await blob.arrayBuffer();
    const pdfDoc = await PDFDocument.load(bytes);
    renderedDocs.push({template, pdfDoc, pageCount: pdfDoc.getPageCount()});
  }

  const attachmentDocs: PDFDocument[] = [];
  for (let i = 0; i < attachedFiles.length; i += 1) {
    const file = attachedFiles[i];
    opts.onProgress?.({
      current: opts.templates.length + i + 1,
      total: totalSteps,
      label: `Attaching ${file.name}…`,
    });
    try {
      const bytes = dataUrlToUint8Array(file.dataUrl);
      if (file.mimeType === 'application/pdf' || file.name.toLowerCase().endsWith('.pdf')) {
        const doc = await PDFDocument.load(bytes);
        attachmentDocs.push(doc);
      } else if (file.mimeType.startsWith('image/')) {
        const imgPdf = new jsPDF({
          orientation: 'portrait',
          unit: 'mm',
          format: opts.paperSize === 'A5' ? 'a5' : 'a4',
          compress: true,
        });
        const pw = imgPdf.internal.pageSize.getWidth();
        const ph = imgPdf.internal.pageSize.getHeight();
        imgPdf.setFont('helvetica', 'bold');
        imgPdf.setFontSize(9);
        imgPdf.setTextColor(15, 41, 66);
        imgPdf.text(`REFERRAL ATTACHMENT: ${file.name}`, 12, 12);
        const fmt = file.mimeType.includes('jpeg') || file.mimeType.includes('jpg') ? 'JPEG' : 'PNG';
        imgPdf.addImage(file.dataUrl, fmt, 12, 18, pw - 24, ph - 32, undefined, 'FAST');
        const loaded = await PDFDocument.load(imgPdf.output('arraybuffer'));
        attachmentDocs.push(loaded);
      }
    } catch {
      // skip corrupted attachment cleanly
    }
  }

  const merged = await PDFDocument.create();
  merged.setTitle(opts.packetTitle || 'OPES CDMS Visit Packet');
  merged.setAuthor(opts.branding.hospitalName || 'OPES CDMS');
  merged.setCreator('OPES CDMS Document Engine');

  const packetCode = `${opts.referralDetails ? 'REF' : 'PKT'}-${Date.now().toString(36).toUpperCase().slice(-6)}`;
  const packetHash = await computePacketSha256(
    JSON.stringify({
      packetCode,
      packetTitle: opts.packetTitle,
      patientMrn: opts.patient?.mrn ?? '',
      templates: opts.templates.map((t) => t.code),
      referralDetails: opts.referralDetails ?? null,
      attachments: attachedFiles.map((f) => f.name),
      ts: new Date().toISOString().slice(0, 16),
    }),
  );

  const formPagesTotal = renderedDocs.reduce((sum, item) => sum + item.pageCount, 0);
  const attachPagesTotal = attachmentDocs.reduce((sum, d) => sum + d.getPageCount(), 0);
  const coverOffset = opts.includeCoverSheet ? 1 : 0;

  if (opts.includeCoverSheet) {
    opts.onProgress?.({
      current: totalSteps,
      total: totalSteps,
      label: 'Generating signed cover sheet & merging…',
    });
    let cursorPage = 2;
    const entries = renderedDocs.map((item) => {
      const e = {
        template: item.template,
        pageCount: item.pageCount,
        startPage: cursorPage,
      };
      cursorPage += item.pageCount;
      return e;
    });
    const coverBytes = await generateCoverSheetPdfBytes({
      packetCode,
      packetHash,
      packetTitle: opts.packetTitle,
      encounterNumber: opts.encounterNumber,
      paperSize: opts.paperSize,
      mode: opts.mode,
      branding: opts.branding,
      patient: opts.patient,
      clinicianProfile: opts.clinicianProfile,
      referralDetails: opts.referralDetails,
      attachedFiles,
      entries,
      totalPages: formPagesTotal + attachPagesTotal + coverOffset,
    });
    const coverPdf = await PDFDocument.load(coverBytes);
    const coverPages = await merged.copyPages(coverPdf, coverPdf.getPageIndices());
    for (const p of coverPages) merged.addPage(p);
  }

  for (const item of renderedDocs) {
    const pages = await merged.copyPages(item.pdfDoc, item.pdfDoc.getPageIndices());
    for (const p of pages) merged.addPage(p);
  }

  for (const att of attachmentDocs) {
    const pages = await merged.copyPages(att, att.getPageIndices());
    for (const p of pages) merged.addPage(p);
  }

  const finalBytes = await merged.save();
  const blob = new Blob([new Uint8Array(finalBytes)], {type: 'application/pdf'});
  const nameParts = [
    safeFileName(opts.packetTitle || 'visit-packet'),
    opts.patient?.mrn ? safeFileName(opts.patient.mrn) : null,
    opts.paperSize,
  ].filter(Boolean);
  const fileName = `${nameParts.join('-')}.pdf`;

  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = fileName;
  document.body.appendChild(a);
  a.click();
  a.remove();
  window.setTimeout(() => URL.revokeObjectURL(url), 1200);

  return {
    fileName,
    pageCount: merged.getPageCount(),
    docCount: renderedDocs.length + attachmentDocs.length,
    packetHash,
  };
}

