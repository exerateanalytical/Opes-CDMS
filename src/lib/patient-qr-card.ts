import {jsPDF} from 'jspdf';
import QRCode from 'qrcode';
import {DEFAULT_BRANDING, type HospitalBranding} from '../shared/types.ts';

export interface PatientCardInput {
  mrn: string;
  fullName: string;
  dateOfBirth?: string;
  sex?: string;
  bloodGroup?: string;
  allergies?: string;
  wardUnit?: string;
  bedLabel?: string;
}

function safeFileName(raw: string): string {
  return raw
    .replace(/[^a-zA-Z0-9._-]+/g, '-')
    .replace(/-+/g, '-')
    .replace(/^-|-$/g, '')
    .slice(0, 64);
}

function hasCriticalAllergy(allergies?: string): boolean {
  const clean = (allergies ?? '').trim().toLowerCase();
  if (!clean) return false;
  if (clean === 'nkda' || clean.startsWith('nkda ') || clean === 'none' || clean === 'no known allergies') {
    return false;
  }
  return true;
}

async function buildPatientQrDataUrl(patient: PatientCardInput): Promise<string> {
  const payload = JSON.stringify({
    system: 'OPES',
    mrn: patient.mrn.toUpperCase(),
    name: patient.fullName,
    dob: patient.dateOfBirth || '',
    ward: patient.wardUnit || 'General Ward',
    bed: patient.bedLabel || '',
  });
  return QRCode.toDataURL(payload, {
    margin: 1,
    width: 300,
    errorCorrectionLevel: 'M',
    color: {dark: '#0F2942', light: '#FFFFFF'},
  });
}

export async function exportPatientBedsideCardPdf(
  patient: PatientCardInput,
  branding: HospitalBranding = DEFAULT_BRANDING,
): Promise<string> {
  const pdf = new jsPDF({orientation: 'landscape', unit: 'mm', format: 'a6', compress: true});
  const w = pdf.internal.pageSize.getWidth(); // 148mm
  const h = pdf.internal.pageSize.getHeight(); // 105mm
  const allergyAlert = hasCriticalAllergy(patient.allergies);
  const qrDataUrl = await buildPatientQrDataUrl(patient);

  // Header band
  pdf.setFillColor(15, 41, 66);
  pdf.rect(0, 0, w, 18, 'F');
  pdf.setTextColor(255, 255, 255);
  pdf.setFont('helvetica', 'bold');
  pdf.setFontSize(12);
  pdf.text(branding.hospitalName || 'OPES CDMS', 8, 8.5);
  pdf.setFont('helvetica', 'normal');
  pdf.setFontSize(7.5);
  pdf.text('BEDSIDE PATIENT IDENTIFICATION CARD', 8, 13.8);

  pdf.setFont('helvetica', 'bold');
  pdf.setFontSize(9.5);
  const loc = [patient.wardUnit || 'General Ward', patient.bedLabel].filter(Boolean).join(' · ');
  pdf.text(loc, w - 8, 10.8, {align: 'right'});

  // Main patient identity block
  pdf.setTextColor(15, 41, 66);
  pdf.setFont('helvetica', 'bold');
  pdf.setFontSize(20);
  const nameLines = pdf.splitTextToSize(patient.fullName, w - 58);
  pdf.text(nameLines.slice(0, 2), 8, 30);

  const infoY = nameLines.length > 1 ? 45 : 39;
  pdf.setFont('courier', 'bold');
  pdf.setFontSize(12);
  pdf.text(`MRN: ${patient.mrn.toUpperCase()}`, 8, infoY);

  pdf.setFont('helvetica', 'normal');
  pdf.setFontSize(9.5);
  pdf.setTextColor(51, 65, 85);
  pdf.text(`DOB: ${patient.dateOfBirth || '—'}   Sex: ${patient.sex || '—'}`, 8, infoY + 8);
  pdf.text(`Blood Group: ${patient.bloodGroup || '—'}`, 8, infoY + 14.5);

  // QR code block on right
  pdf.setDrawColor(203, 213, 225);
  pdf.roundedRect(w - 44, 23, 36, 40, 2, 2);
  pdf.addImage(qrDataUrl, 'PNG', w - 42, 25, 32, 32);
  pdf.setFont('helvetica', 'bold');
  pdf.setFontSize(6.5);
  pdf.setTextColor(71, 85, 105);
  pdf.text('SCAN FOR CHART ID', w - 26, 60.5, {align: 'center'});

  // Allergy strip
  if (allergyAlert) {
    pdf.setFillColor(185, 28, 28);
    pdf.roundedRect(8, 69, w - 16, 17, 1.5, 1.5, 'F');
    pdf.setTextColor(255, 255, 255);
    pdf.setFont('helvetica', 'bold');
    pdf.setFontSize(8.5);
    pdf.text('ALLERGY ALERT', 12, 75);
    pdf.setFont('helvetica', 'normal');
    pdf.setFontSize(9);
    const algLines = pdf.splitTextToSize(patient.allergies || '', w - 26);
    pdf.text(algLines.slice(0, 2), 12, 81);
  } else {
    pdf.setFillColor(241, 245, 249);
    pdf.setDrawColor(203, 213, 225);
    pdf.roundedRect(8, 69, w - 16, 14, 1.5, 1.5, 'FD');
    pdf.setTextColor(15, 41, 66);
    pdf.setFont('helvetica', 'bold');
    pdf.setFontSize(8.5);
    pdf.text(`ALLERGIES: ${patient.allergies || 'No known drug allergies recorded (NKDA)'}`, 12, 77.5);
  }

  // Footer
  pdf.setDrawColor(226, 232, 240);
  pdf.line(8, h - 10, w - 8, h - 10);
  pdf.setTextColor(100, 116, 139);
  pdf.setFont('helvetica', 'normal');
  pdf.setFontSize(7);
  pdf.text('Powered by OPES CDMS', 8, h - 5.5);
  pdf.text(`Printed ${new Date().toLocaleString()}`, w - 8, h - 5.5, {align: 'right'});

  const fileName = `${safeFileName(patient.mrn)}-bedside-qr-card.pdf`;
  pdf.save(fileName);
  return fileName;
}

export async function exportPatientWristbandPdf(
  patient: PatientCardInput,
  branding: HospitalBranding = DEFAULT_BRANDING,
): Promise<string> {
  // Adult thermal wristband strip (250mm x 28mm)
  const pdf = new jsPDF({orientation: 'landscape', unit: 'mm', format: [250, 28], compress: true});
  const allergyAlert = hasCriticalAllergy(patient.allergies);
  const qrDataUrl = await buildPatientQrDataUrl(patient);

  // Outer border
  pdf.setDrawColor(15, 41, 66);
  pdf.setLineWidth(0.4);
  pdf.rect(1.5, 1.5, 247, 25);

  // Left navy tab
  pdf.setFillColor(15, 41, 66);
  pdf.rect(1.5, 1.5, 16, 25, 'F');
  pdf.setTextColor(255, 255, 255);
  pdf.setFont('helvetica', 'bold');
  pdf.setFontSize(7.5);
  pdf.text('OPES', 9.5, 11.5, {align: 'center'});
  pdf.setFont('helvetica', 'normal');
  pdf.setFontSize(5.5);
  pdf.text('PATIENT', 9.5, 15.5, {align: 'center'});
  pdf.text('ID BAND', 9.5, 18.8, {align: 'center'});

  // QR code
  pdf.addImage(qrDataUrl, 'PNG', 21, 3.5, 21, 21);

  // Text block
  pdf.setTextColor(15, 41, 66);
  pdf.setFont('helvetica', 'bold');
  pdf.setFontSize(12);
  pdf.text(patient.fullName.slice(0, 38), 46, 10);

  pdf.setFont('courier', 'bold');
  pdf.setFontSize(8.5);
  pdf.text(`MRN: ${patient.mrn.toUpperCase()}`, 46, 15.5);

  pdf.setFont('helvetica', 'normal');
  pdf.setFontSize(7.5);
  pdf.setTextColor(51, 65, 85);
  const meta = [
    `DOB: ${patient.dateOfBirth || '—'}`,
    `Sex: ${patient.sex || '—'}`,
    `Blood: ${patient.bloodGroup || '—'}`,
    `${patient.wardUnit || 'General Ward'}${patient.bedLabel ? ` / ${patient.bedLabel}` : ''}`,
  ].join('   |   ');
  pdf.text(meta, 46, 21.5);

  // Right allergy badge / tab
  if (allergyAlert) {
    pdf.setFillColor(185, 28, 28);
    pdf.rect(198, 1.5, 50.5, 25, 'F');
    pdf.setTextColor(255, 255, 255);
    pdf.setFont('helvetica', 'bold');
    pdf.setFontSize(7.5);
    pdf.text('ALLERGY', 223, 8.5, {align: 'center'});
    pdf.setFont('helvetica', 'normal');
    pdf.setFontSize(6.5);
    const algLines = pdf.splitTextToSize(patient.allergies || '', 44);
    pdf.text(algLines.slice(0, 3), 223, 13.5, {align: 'center'});
  } else {
    pdf.setDrawColor(203, 213, 225);
    pdf.line(198, 1.5, 198, 26.5);
    pdf.setTextColor(71, 85, 105);
    pdf.setFont('helvetica', 'bold');
    pdf.setFontSize(6.5);
    pdf.text(branding.hospitalName || 'OPES CDMS', 223, 12, {align: 'center'});
    pdf.setFont('helvetica', 'normal');
    pdf.setFontSize(6);
    pdf.text('Allergies: NKDA', 223, 17, {align: 'center'});
  }

  const fileName = `${safeFileName(patient.mrn)}-wristband.pdf`;
  pdf.save(fileName);
  return fileName;
}
