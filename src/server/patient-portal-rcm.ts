import crypto from 'node:crypto';
import {and, desc, eq, gt, isNull, or} from 'drizzle-orm';
import {db} from '../db/index.ts';
import {
  dicomStudyLinks,
  documentInstances,
  hospitalBranding,
  patientOtpChallenges,
  patients,
  rcmClaims,
  rcmInvoices,
} from '../db/schema.ts';
import {appendChainedAuditEvent} from './audit-chain.ts';
import {assertTenantRecordAccess, getCurrentTenantId} from './tenant-context.ts';

let ephemeralPatientSecret: Buffer | null = null;

function getPatientPortalSecret(): Buffer {
  const configured = process.env['STAFF_SESSION_SECRET']?.trim();
  const base = configured && configured.length >= 16 ? configured : undefined;
  if (base) {
    // Domain separation so patient tokens can never verify as staff tokens and vice versa
    return crypto.createHash('sha256').update(`patient-portal-domain-v1:${base}`).digest();
  }
  if (!ephemeralPatientSecret) {
    ephemeralPatientSecret = crypto.randomBytes(32);
  }
  return ephemeralPatientSecret;
}

export interface PatientPortalTokenPayload {
  sub: 'patient';
  mrn: string;
  opesHealthId: string;
  fullName: string;
  iat: number;
  exp: number;
}

export function createPatientPortalToken(input: {
  mrn: string;
  opesHealthId?: string;
  fullName: string;
  ttlSeconds?: number;
}): string {
  const nowSec = Math.floor(Date.now() / 1000);
  const payload: PatientPortalTokenPayload = {
    sub: 'patient',
    mrn: input.mrn.trim().toUpperCase(),
    opesHealthId: (input.opesHealthId || '').trim().toUpperCase(),
    fullName: input.fullName,
    iat: nowSec,
    exp: nowSec + (input.ttlSeconds ?? 4 * 60 * 60),
  };
  const encoded = Buffer.from(JSON.stringify(payload), 'utf8').toString('base64url');
  const sig = crypto
    .createHmac('sha256', getPatientPortalSecret())
    .update(`pat1:${encoded}`)
    .digest('base64url');
  return `opespat1.${encoded}.${sig}`;
}

export function verifyPatientPortalToken(token: string): PatientPortalTokenPayload | null {
  if (!token || !token.startsWith('opespat1.')) return null;
  const parts = token.split('.');
  if (parts.length !== 3) return null;
  const [, encoded, providedSig] = parts;
  if (!encoded || !providedSig) return null;
  try {
    const expected = crypto
      .createHmac('sha256', getPatientPortalSecret())
      .update(`pat1:${encoded}`)
      .digest('base64url');
    const a = Buffer.from(providedSig, 'utf8');
    const b = Buffer.from(expected, 'utf8');
    if (a.length !== b.length || !crypto.timingSafeEqual(a, b)) return null;
    const decoded = JSON.parse(Buffer.from(encoded, 'base64url').toString('utf8')) as PatientPortalTokenPayload;
    const nowSec = Math.floor(Date.now() / 1000);
    if (decoded.sub !== 'patient' || !decoded.mrn || decoded.exp < nowSec) return null;
    return decoded;
  } catch {
    return null;
  }
}

function hashOtp(otp: string, challengeUid: string): string {
  return crypto.createHash('sha256').update(`${challengeUid}:${otp.trim()}`).digest('hex');
}

function maskContact(email: string, phone: string): string {
  if (email && email.includes('@')) {
    const [u, d] = email.split('@');
    return `${(u || '').slice(0, 2)}***@${d}`;
  }
  if (phone && phone.length >= 4) {
    return `***-***-${phone.slice(-4)}`;
  }
  return 'Registered patient chart';
}

export async function requestPatientPortalOtp(params: {
  identifier: string; // MRN or OPES Health ID
  dateOfBirth: string;
}) {
  const cleanId = params.identifier.trim().toUpperCase();
  const cleanDob = params.dateOfBirth.trim();
  const [patient] = await db
    .select()
    .from(patients)
    .where(or(eq(patients.mrn, cleanId), eq(patients.opesHealthId, cleanId)))
    .limit(1);

  if (!patient) {
    throw new Error('No patient record matches that MRN or OPES Health ID.');
  }
  if (patient.dateOfBirth && cleanDob && patient.dateOfBirth.trim() !== cleanDob) {
    throw new Error('Date of birth does not match the patient record.');
  }

  const otpCode = String(crypto.randomInt(100000, 999999));
  const challengeUid = `POTP-${crypto.randomBytes(4).toString('hex').toUpperCase()}`;
  const otpHash = hashOtp(otpCode, challengeUid);
  const expiresAt = new Date(Date.now() + 10 * 60 * 1000);
  const contactHint = maskContact('', patient.phone);

  await db.insert(patientOtpChallenges).values({
    challengeUid,
    patientMrn: patient.mrn,
    opesHealthId: patient.opesHealthId,
    contactHint,
    otpHash,
    expiresAt,
  });

  const demoAllowed = (process.env['ALLOW_DEMO_LOGIN'] ?? 'true').toLowerCase() !== 'false';
  const smtpConfigured = Boolean(process.env['DMS_SMTP_HOST'] && process.env['DMS_SMTP_FROM']);

  return {
    challengeUid,
    patientName: patient.fullName,
    contactHint,
    expiresInSeconds: 600,
    ...(demoAllowed && !smtpConfigured ? {demoOtpPreview: otpCode} : {}),
  };
}

export async function verifyPatientPortalOtp(params: {challengeUid: string; otpCode: string}) {
  const [ch] = await db
    .select()
    .from(patientOtpChallenges)
    .where(
      and(
        eq(patientOtpChallenges.challengeUid, params.challengeUid.trim()),
        isNull(patientOtpChallenges.verifiedAt),
        gt(patientOtpChallenges.expiresAt, new Date()),
      ),
    )
    .limit(1);

  if (!ch) {
    throw new Error('OTP challenge expired or invalid.');
  }
  if (ch.attempts >= 5) {
    throw new Error('Too many failed verification attempts. Request a new code.');
  }

  const candidateHash = hashOtp(params.otpCode, ch.challengeUid);
  if (!crypto.timingSafeEqual(Buffer.from(candidateHash), Buffer.from(ch.otpHash))) {
    await db
      .update(patientOtpChallenges)
      .set({attempts: ch.attempts + 1})
      .where(eq(patientOtpChallenges.id, ch.id));
    throw new Error('Invalid 6-digit verification code.');
  }

  await db
    .update(patientOtpChallenges)
    .set({verifiedAt: new Date()})
    .where(eq(patientOtpChallenges.id, ch.id));

  const [patient] = await db
    .select()
    .from(patients)
    .where(eq(patients.mrn, ch.patientMrn))
    .limit(1);
  if (!patient) throw new Error('Patient record not found.');

  const token = createPatientPortalToken({
    mrn: patient.mrn,
    opesHealthId: patient.opesHealthId,
    fullName: patient.fullName,
  });

  await appendChainedAuditEvent({
    action: 'PATIENT_PORTAL_LOGIN',
    actorName: patient.fullName,
    actorEmail: patient.mrn,
    details: {patientMrn: patient.mrn, challengeUid: ch.challengeUid},
  });

  return {token, patient: {mrn: patient.mrn, fullName: patient.fullName, opesHealthId: patient.opesHealthId}};
}

export async function getPatientPortalDashboard(mrn: string) {
  const [patient] = await db
    .select()
    .from(patients)
    .where(eq(patients.mrn, mrn))
    .limit(1);
  if (!patient) throw new Error('Patient profile unavailable.');

  const [branding] = await db.select().from(hospitalBranding).limit(1);
  const docs = await db
    .select()
    .from(documentInstances)
    .where(eq(documentInstances.patientMrn, mrn))
    .orderBy(desc(documentInstances.updatedAt))
    .limit(50);

  const visibleDocs = docs
    .filter((d) => d.status !== 'VOIDED')
    .map((d) => ({
      uid: d.uid,
      title: d.title,
      templateCode: d.templateCode,
      departmentCode: d.departmentCode,
      documentType: d.documentType,
      status: d.status,
      verificationCode: d.verificationCode,
      authorName: d.authorName,
      updatedAt: d.updatedAt.toISOString(),
      createdAt: d.createdAt.toISOString(),
    }));

  const imaging = await db
    .select()
    .from(dicomStudyLinks)
    .where(eq(dicomStudyLinks.patientMrn, mrn))
    .orderBy(desc(dicomStudyLinks.createdAt))
    .limit(20);

  const invoices = await db
    .select()
    .from(rcmInvoices)
    .where(eq(rcmInvoices.patientMrn, mrn))
    .orderBy(desc(rcmInvoices.createdAt))
    .limit(25);

  return {
    hospitalName: branding?.hospitalName || 'OPES CDMS Hospital',
    patient: {
      mrn: patient.mrn,
      opesHealthId: patient.opesHealthId,
      fullName: patient.fullName,
      dateOfBirth: patient.dateOfBirth,
      sex: patient.sex,
      bloodGroup: patient.bloodGroup,
      allergies: patient.allergies,
      phone: patient.phone,
      email: '',
      insuranceProvider: invoices.find((i) => i.payerType === 'INSURANCE')?.payerName || '',
      insuranceMemberNo: '',
    },
    documents: visibleDocs,
    imagingStudies: imaging.map((s) => ({
      studyCode: s.studyCode,
      modality: s.modality,
      studyDescription: s.studyDescription,
      radiologistFindings: s.radiologistFindings,
      studyDate: s.studyDate,
      viewerLaunchUrl: s.viewerLaunchUrl,
    })),
    invoices: invoices.map((inv) => ({
      invoiceNumber: inv.invoiceNumber,
      payerType: inv.payerType,
      payerName: inv.payerName,
      currency: inv.currency,
      subtotalAmount: inv.subtotalAmount,
      insuranceCoveredAmount: inv.insuranceCoveredAmount,
      patientDueAmount: inv.patientDueAmount,
      paidAmount: inv.paidAmount,
      status: inv.status,
      createdAt: inv.createdAt.toISOString(),
    })),
  };
}

export async function exportPatientPortalDocument(mrn: string, uid: string) {
  const [doc] = await db
    .select()
    .from(documentInstances)
    .where(and(eq(documentInstances.patientMrn, mrn), eq(documentInstances.uid, uid.trim().toUpperCase())))
    .limit(1);
  if (!doc || doc.status === 'VOIDED') return null;
  return {
    uid: doc.uid,
    title: doc.title,
    templateCode: doc.templateCode,
    departmentCode: doc.departmentCode,
    status: doc.status,
    verificationCode: doc.verificationCode,
    contentHash: doc.contentHash,
    authorName: doc.authorName,
    cosignedByName: doc.cosignedByName,
    formData: doc.formData,
    updatedAt: doc.updatedAt.toISOString(),
  };
}

// ─── Hospital Revenue Cycle Management (RCM), Invoices & Claims ──────────────

export async function listRcmInvoices(statusFilter?: string) {
  const tenantId = getCurrentTenantId();
  const rows = await db
    .select()
    .from(rcmInvoices)
    .where(statusFilter ? eq(rcmInvoices.status, statusFilter.toUpperCase()) : undefined)
    .orderBy(desc(rcmInvoices.createdAt))
    .limit(120);

  return rows
    .filter((r) => tenantId === null || r.tenantId === null || r.tenantId === tenantId)
    .map((r) => ({
      ...r,
      paidAt: r.paidAt?.toISOString() ?? null,
      createdAt: r.createdAt.toISOString(),
      updatedAt: r.updatedAt.toISOString(),
    }));
}

export async function createRcmInvoice(params: {
  patientMrn: string;
  patientName: string;
  encounterNumber?: string;
  departmentCode?: string;
  documentId?: number;
  payerType: string;
  payerName?: string;
  currency?: string;
  insuranceCoverageRatio?: number; // 0..1
  lineItems: Array<{code: string; description: string; qty: number; unitPrice: number}>;
  actorName: string;
  actorEmail: string;
}) {
  const tenantId = getCurrentTenantId();
  const normalizedItems = params.lineItems.map((it) => ({
    code: it.code.trim() || 'SVC',
    description: it.description.trim(),
    qty: Math.max(1, Math.round(it.qty)),
    unitPrice: Math.max(0, Math.round(it.unitPrice)),
    total: Math.max(1, Math.round(it.qty)) * Math.max(0, Math.round(it.unitPrice)),
  }));
  const subtotalAmount = normalizedItems.reduce((sum, i) => sum + i.total, 0);
  const ratio = Math.min(1, Math.max(0, params.insuranceCoverageRatio ?? (params.payerType === 'CASH' || params.payerType === 'MTN_MOMO' ? 0 : 0.7)));
  const insuranceCoveredAmount = Math.round(subtotalAmount * ratio);
  const patientDueAmount = Math.max(0, subtotalAmount - insuranceCoveredAmount);
  const invoiceNumber = `INV-${new Date().getFullYear()}-${crypto.randomBytes(3).toString('hex').toUpperCase()}`;

  const [created] = await db
    .insert(rcmInvoices)
    .values({
      invoiceNumber,
      tenantId,
      documentId: params.documentId ?? null,
      patientMrn: params.patientMrn.trim(),
      patientName: params.patientName.trim(),
      encounterNumber: (params.encounterNumber ?? '').trim(),
      departmentCode: (params.departmentCode ?? 'GEN').trim().toUpperCase(),
      payerType: params.payerType.trim().toUpperCase(),
      payerName: (params.payerName ?? params.payerType).trim(),
      currency: (params.currency ?? 'XAF').trim().toUpperCase(),
      subtotalAmount,
      insuranceCoveredAmount,
      patientDueAmount,
      paidAmount: 0,
      status: 'ISSUED',
      lineItemsJson: normalizedItems,
      issuedByEmail: params.actorEmail,
    })
    .returning();

  await appendChainedAuditEvent({
    action: 'RCM_INVOICE_ISSUED',
    actorName: params.actorName,
    actorEmail: params.actorEmail,
    details: {
      invoiceNumber: created!.invoiceNumber,
      patientMrn: created!.patientMrn,
      subtotalAmount,
      currency: created!.currency,
      payerType: created!.payerType,
    },
  });

  return {
    ...created!,
    paidAt: null,
    createdAt: created!.createdAt.toISOString(),
    updatedAt: created!.updatedAt.toISOString(),
  };
}

export async function recordRcmInvoicePayment(params: {
  id: number;
  amount: number;
  actorName: string;
  actorEmail: string;
}) {
  const [inv] = await db.select().from(rcmInvoices).where(eq(rcmInvoices.id, params.id)).limit(1);
  if (!inv) throw new Error('Invoice not found.');
  assertTenantRecordAccess(inv.tenantId);

  const nextPaid = inv.paidAmount + Math.max(0, Math.round(params.amount));
  const nextStatus = nextPaid >= inv.patientDueAmount ? 'PAID' : nextPaid > 0 ? 'PARTIALLY_PAID' : inv.status;
  const [updated] = await db
    .update(rcmInvoices)
    .set({
      paidAmount: nextPaid,
      status: nextStatus,
      paidAt: nextStatus === 'PAID' ? new Date() : inv.paidAt,
      updatedAt: new Date(),
    })
    .where(eq(rcmInvoices.id, inv.id))
    .returning();

  await appendChainedAuditEvent({
    action: 'RCM_PAYMENT_RECORDED',
    actorName: params.actorName,
    actorEmail: params.actorEmail,
    details: {invoiceNumber: inv.invoiceNumber, paymentAmount: params.amount, totalPaid: nextPaid, status: nextStatus},
  });

  return {
    ...updated!,
    paidAt: updated!.paidAt?.toISOString() ?? null,
    createdAt: updated!.createdAt.toISOString(),
    updatedAt: updated!.updatedAt.toISOString(),
  };
}

export async function listRcmClaims() {
  const tenantId = getCurrentTenantId();
  const rows = await db.select().from(rcmClaims).orderBy(desc(rcmClaims.createdAt)).limit(120);
  return rows
    .filter((r) => tenantId === null || r.tenantId === null || r.tenantId === tenantId)
    .map((r) => ({
      ...r,
      adjudicatedAt: r.adjudicatedAt?.toISOString() ?? null,
      createdAt: r.createdAt.toISOString(),
      updatedAt: r.updatedAt.toISOString(),
    }));
}

export async function submitRcmClaim(params: {
  invoiceId: number;
  memberNumber?: string;
  icd10Codes?: string[];
  actorName: string;
  actorEmail: string;
}) {
  const [inv] = await db.select().from(rcmInvoices).where(eq(rcmInvoices.id, params.invoiceId)).limit(1);
  if (!inv) throw new Error('Invoice not found for claim submission.');
  assertTenantRecordAccess(inv.tenantId);

  const claimNumber = `CLM-${new Date().getFullYear()}-${crypto.randomBytes(3).toString('hex').toUpperCase()}`;
  const claimedAmount = inv.insuranceCoveredAmount > 0 ? inv.insuranceCoveredAmount : inv.subtotalAmount;

  const [created] = await db
    .insert(rcmClaims)
    .values({
      claimNumber,
      tenantId: inv.tenantId,
      invoiceId: inv.id,
      invoiceNumber: inv.invoiceNumber,
      patientMrn: inv.patientMrn,
      patientName: inv.patientName,
      payerName: inv.payerName,
      memberNumber: (params.memberNumber ?? '').trim(),
      icd10CodesJson: params.icd10Codes ?? [],
      claimedAmount,
      approvedAmount: 0,
      currency: inv.currency,
      status: 'SUBMITTED',
      submittedByEmail: params.actorEmail,
    })
    .returning();

  await db
    .update(rcmInvoices)
    .set({status: inv.status === 'PAID' ? 'PAID' : 'CLAIMED', updatedAt: new Date()})
    .where(eq(rcmInvoices.id, inv.id));

  await appendChainedAuditEvent({
    action: 'RCM_CLAIM_SUBMITTED',
    actorName: params.actorName,
    actorEmail: params.actorEmail,
    details: {claimNumber, invoiceNumber: inv.invoiceNumber, payerName: inv.payerName, claimedAmount},
  });

  return {
    ...created!,
    adjudicatedAt: null,
    createdAt: created!.createdAt.toISOString(),
    updatedAt: created!.updatedAt.toISOString(),
  };
}

export async function adjudicateRcmClaim(params: {
  id: number;
  status: 'IN_REVIEW' | 'APPROVED' | 'PARTIAL' | 'REJECTED' | 'SETTLED';
  approvedAmount?: number;
  denialReason?: string;
  actorName: string;
  actorEmail: string;
}) {
  const [claim] = await db.select().from(rcmClaims).where(eq(rcmClaims.id, params.id)).limit(1);
  if (!claim) throw new Error('Claim not found.');
  assertTenantRecordAccess(claim.tenantId);

  const [updated] = await db
    .update(rcmClaims)
    .set({
      status: params.status,
      approvedAmount:
        params.approvedAmount !== undefined
          ? Math.max(0, Math.round(params.approvedAmount))
          : params.status === 'APPROVED' || params.status === 'SETTLED'
            ? claim.claimedAmount
            : claim.approvedAmount,
      denialReason: (params.denialReason ?? '').trim(),
      adjudicatedAt: ['APPROVED', 'PARTIAL', 'REJECTED', 'SETTLED'].includes(params.status) ? new Date() : claim.adjudicatedAt,
      updatedAt: new Date(),
    })
    .where(eq(rcmClaims.id, claim.id))
    .returning();

  await appendChainedAuditEvent({
    action: 'RCM_CLAIM_ADJUDICATED',
    actorName: params.actorName,
    actorEmail: params.actorEmail,
    details: {claimNumber: claim.claimNumber, status: params.status, approvedAmount: updated!.approvedAmount},
  });

  return {
    ...updated!,
    adjudicatedAt: updated!.adjudicatedAt?.toISOString() ?? null,
    createdAt: updated!.createdAt.toISOString(),
    updatedAt: updated!.updatedAt.toISOString(),
  };
}

export async function getRcmSummary() {
  const invoices = await listRcmInvoices();
  const claims = await listRcmClaims();

  const totalBilled = invoices.reduce((s, i) => s + i.subtotalAmount, 0);
  const totalCollected = invoices.reduce((s, i) => s + i.paidAmount, 0);
  const totalInsuranceClaimed = claims.reduce((s, c) => s + c.claimedAmount, 0);
  const totalInsuranceApproved = claims.reduce((s, c) => s + c.approvedAmount, 0);

  const byPayer: Record<string, {count: number; billed: number; collected: number}> = {};
  for (const inv of invoices) {
    const key = inv.payerType || 'CASH';
    const cur = byPayer[key] || {count: 0, billed: 0, collected: 0};
    cur.count += 1;
    cur.billed += inv.subtotalAmount;
    cur.collected += inv.paidAmount;
    byPayer[key] = cur;
  }

  return {
    invoiceCount: invoices.length,
    claimCount: claims.length,
    totalBilled,
    totalCollected,
    totalInsuranceClaimed,
    totalInsuranceApproved,
    collectionRatePct: totalBilled > 0 ? Math.round(((totalCollected + totalInsuranceApproved) / totalBilled) * 100) : 0,
    byPayer,
  };
}
