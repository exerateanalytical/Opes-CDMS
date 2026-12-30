import {createHash, randomBytes, scryptSync, timingSafeEqual} from 'node:crypto';
import {and, asc, desc, eq, ilike, isNull, or, sql} from 'drizzle-orm';
import {db} from '../db/index.ts';
import {appendChainedAuditEvent} from './audit-chain.ts';
import {
  approvalSteps,
  contracts,
  documentInstances,
  documentShareLinks,
  documentTemplates,
  documentVersions,
  hospitalBranding,
  opsSettings,
  users,
  vendors,
} from '../db/schema.ts';
import {
  ADMIN_OPS_DEPARTMENTS,
  DEFAULT_BRANDING,
  type ApprovalStep,
  type ContractRecord,
  type DocumentShareLink,
  type OpsApprovalConfig,
  type StaffMentionUser,
  type VendorRecord,
  type WorkflowStage,
} from '../shared/types.ts';
import {
  canAccessSensitiveDept,
  canApproveStep,
  getRequiredApproverHint,
} from '../shared/permissions.ts';
import {
  computeDocumentHash,
  generateDocumentUid,
  generateVerificationCode,
} from './hash.ts';

let opsSeeded = false;
let opsSeedPromise: Promise<void> | null = null;

function hashShareToken(token: string): string {
  return createHash('sha256').update(token).digest('hex');
}

export function hashSharePasscode(passcode: string): string {
  const clean = passcode.trim();
  if (!clean) return '';
  const salt = randomBytes(16).toString('hex');
  const derived = scryptSync(clean, salt, 32).toString('hex');
  return `${salt}:${derived}`;
}

export function verifySharePasscode(passcode: string, storedHash: string): boolean {
  if (!storedHash) return true;
  const clean = passcode.trim();
  if (!clean) return false;
  const [salt, keyHex] = storedHash.split(':');
  if (!salt || !keyHex) return false;
  try {
    const derived = scryptSync(clean, salt, 32);
    const expected = Buffer.from(keyHex, 'hex');
    if (derived.length !== expected.length) return false;
    return timingSafeEqual(derived, expected);
  } catch {
    return false;
  }
}

function addDaysIso(days: number): string {
  const d = new Date();
  d.setDate(d.getDate() + days);
  return d.toISOString().slice(0, 10);
}

function computeContractStatus(
  rawStatus: string,
  endDate: string,
  renewalNoticeDays: number,
): ContractRecord['status'] {
  if (rawStatus === 'TERMINATED' || rawStatus === 'DRAFT') return rawStatus;
  if (!endDate) return (rawStatus as ContractRecord['status']) || 'ACTIVE';
  const todayMs = new Date().setHours(0, 0, 0, 0);
  const endMs = new Date(`${endDate}T00:00:00`).getTime();
  if (Number.isNaN(endMs)) return (rawStatus as ContractRecord['status']) || 'ACTIVE';
  const diffDays = Math.ceil((endMs - todayMs) / (1000 * 60 * 60 * 24));
  if (diffDays < 0) return 'EXPIRED';
  if (diffDays <= Math.max(renewalNoticeDays || 60, 30)) return 'EXPIRING_SOON';
  return 'ACTIVE';
}

export async function ensureOpsSeeded(): Promise<void> {
  if (opsSeeded) return;
  if (!opsSeedPromise) {
    opsSeedPromise = runOpsSeed()
      .then(() => {
        opsSeeded = true;
      })
      .catch((err) => {
        opsSeedPromise = null;
        throw err;
      });
  }
  return opsSeedPromise;
}

async function runOpsSeed(): Promise<void> {
  const existing = await db.select({count: sql<number>`count(*)::int`}).from(vendors);
  if ((existing[0]?.count ?? 0) > 0) return;

  const seedVendors = [
    {
      code: 'VND-PHM-01',
      name: 'NovaMed Pharma Wholesale Ltd.',
      category: 'PHARMACEUTICAL',
      contactName: 'Claire Bennett',
      contactEmail: 'orders@novamedpharma.example',
      contactPhone: '+1 (800) 555-0211',
      taxId: 'TX-4409128',
      paymentTerms: 'Net 45',
      status: 'PREFERRED',
      rating: 5,
      contractExpiryDate: addDaysIso(18),
      notes: 'Primary licensed wholesaler for antibiotics, IV fluids, and cold-chain biologics.',
    },
    {
      code: 'VND-SUP-02',
      name: 'Apex Surgical & PPE Supplies',
      category: 'MEDICAL_SUPPLIES',
      contactName: 'David Okafor',
      contactEmail: 'supply@apexsurgical.example',
      contactPhone: '+1 (800) 555-0234',
      taxId: 'TX-8834201',
      paymentTerms: 'Net 30',
      status: 'ACTIVE',
      rating: 4,
      contractExpiryDate: addDaysIso(140),
      notes: 'Gloves, drapes, sutures, sterilization wraps, and single-use theatre kits.',
    },
    {
      code: 'VND-BIO-03',
      name: 'Helios Biomed Engineering',
      category: 'EQUIPMENT',
      contactName: 'Sandra Patel',
      contactEmail: 'service@heliosbiomed.example',
      contactPhone: '+1 (800) 555-0278',
      taxId: 'TX-6120944',
      paymentTerms: 'Net 30',
      status: 'PREFERRED',
      rating: 5,
      contractExpiryDate: addDaysIso(26),
      notes: 'Annual PM calibration SLA for ventilators, defibrillators, and patient monitors.',
    },
    {
      code: 'VND-GAS-04',
      name: 'PraxAir Medical Gases Inc.',
      category: 'FACILITIES',
      contactName: 'Robert Chen',
      contactEmail: 'dispatch@praxairmed.example',
      contactPhone: '+1 (800) 555-0299',
      taxId: 'TX-3194420',
      paymentTerms: 'Net 30',
      status: 'ACTIVE',
      rating: 4,
      contractExpiryDate: addDaysIso(210),
      notes: 'Bulk liquid oxygen tank refills and emergency manifold cylinders.',
    },
    {
      code: 'VND-IT-05',
      name: 'CloudVault Health Systems',
      category: 'IT_SOFTWARE',
      contactName: 'Maya Alvarez',
      contactEmail: 'sla@cloudvaulthealth.example',
      contactPhone: '+1 (800) 555-0345',
      taxId: 'TX-9045123',
      paymentTerms: 'Annual Prepay',
      status: 'ACTIVE',
      rating: 5,
      contractExpiryDate: addDaysIso(42),
      notes: 'Off-site encrypted backup & HL7/FHIR interface gateway SLA.',
    },
    {
      code: 'VND-FAC-06',
      name: 'BioClean Waste & Hygiene Services',
      category: 'SERVICES',
      contactName: 'Samuel Mensah',
      contactEmail: 'compliance@biocleanwaste.example',
      contactPhone: '+1 (800) 555-0388',
      taxId: 'TX-7752109',
      paymentTerms: 'Net 30',
      status: 'ACTIVE',
      rating: 4,
      contractExpiryDate: addDaysIso(195),
      notes: 'Certified sharps, pharmaceutical, and infectious biohazard waste disposal.',
    },
  ];

  const insertedVendors = await db.insert(vendors).values(seedVendors).onConflictDoNothing().returning();
  const byCode = new Map(insertedVendors.map((v) => [v.code, v]));

  const seedContracts = [
    {
      contractCode: 'CON-2026-001',
      title: 'Master Pharmaceutical Wholesale Supply Agreement',
      vendorId: byCode.get('VND-PHM-01')?.id ?? null,
      vendorName: 'NovaMed Pharma Wholesale Ltd.',
      category: 'PHARMACEUTICAL',
      departmentCode: 'PHARM',
      valueAmount: '480,000',
      currency: 'USD',
      startDate: addDaysIso(-347),
      endDate: addDaysIso(18),
      renewalNoticeDays: 60,
      autoRenew: false,
      status: 'ACTIVE',
      ownerName: 'Chief Pharmacist',
      notes: 'Annual formulary pricing lock; cold-chain penalty clause included. Renewal quote requested.',
    },
    {
      contractCode: 'CON-2026-002',
      title: 'Biomedical Equipment Preventive Maintenance SLA',
      vendorId: byCode.get('VND-BIO-03')?.id ?? null,
      vendorName: 'Helios Biomed Engineering',
      category: 'SLA',
      departmentCode: 'FAC',
      valueAmount: '92,500',
      currency: 'USD',
      startDate: addDaysIso(-339),
      endDate: addDaysIso(26),
      renewalNoticeDays: 45,
      autoRenew: true,
      status: 'ACTIVE',
      ownerName: 'Facilities Manager',
      notes: 'Covers 24/7 ICU ventilator support with 4-hour on-site response SLA.',
    },
    {
      contractCode: 'CON-2026-003',
      title: 'Encrypted Cloud Backup & Integration SLA',
      vendorId: byCode.get('VND-IT-05')?.id ?? null,
      vendorName: 'CloudVault Health Systems',
      category: 'SLA',
      departmentCode: 'IT',
      valueAmount: '64,000',
      currency: 'USD',
      startDate: addDaysIso(-323),
      endDate: addDaysIso(42),
      renewalNoticeDays: 60,
      autoRenew: false,
      status: 'ACTIVE',
      ownerName: 'IT Director',
      notes: '99.95% uptime SLA with quarterly disaster-recovery restore test.',
    },
    {
      contractCode: 'CON-2026-004',
      title: 'Surgical Consumables & PPE Blanket Contract',
      vendorId: byCode.get('VND-SUP-02')?.id ?? null,
      vendorName: 'Apex Surgical & PPE Supplies',
      category: 'SUPPLY',
      departmentCode: 'INV',
      valueAmount: '215,000',
      currency: 'USD',
      startDate: addDaysIso(-225),
      endDate: addDaysIso(140),
      renewalNoticeDays: 60,
      autoRenew: false,
      status: 'ACTIVE',
      ownerName: 'Supply Chain Lead',
      notes: 'Monthly blanket releases with fixed unit prices.',
    },
    {
      contractCode: 'CON-2026-005',
      title: 'Bulk Medical Oxygen & Gas Supply Agreement',
      vendorId: byCode.get('VND-GAS-04')?.id ?? null,
      vendorName: 'PraxAir Medical Gases Inc.',
      category: 'SUPPLY',
      departmentCode: 'FAC',
      valueAmount: '138,000',
      currency: 'USD',
      startDate: addDaysIso(-155),
      endDate: addDaysIso(210),
      renewalNoticeDays: 60,
      autoRenew: true,
      status: 'ACTIVE',
      ownerName: 'Chief Engineer',
      notes: 'Automated telemetry refill trigger at 30% bulk tank level.',
    },
    {
      contractCode: 'CON-2026-006',
      title: 'Regulated Biohazard Waste Disposal Contract',
      vendorId: byCode.get('VND-FAC-06')?.id ?? null,
      vendorName: 'BioClean Waste & Hygiene Services',
      category: 'SERVICE',
      departmentCode: 'FAC',
      valueAmount: '46,800',
      currency: 'USD',
      startDate: addDaysIso(-170),
      endDate: addDaysIso(195),
      renewalNoticeDays: 45,
      autoRenew: false,
      status: 'ACTIVE',
      ownerName: 'Infection Control Officer',
      notes: 'Includes manifest tracking certificates for statutory inspections.',
    },
  ];

  await db.insert(contracts).values(seedContracts).onConflictDoNothing();
}

function mapVendor(row: typeof vendors.$inferSelect): VendorRecord {
  return {
    id: row.id,
    code: row.code,
    name: row.name,
    category: row.category,
    contactName: row.contactName,
    contactEmail: row.contactEmail,
    contactPhone: row.contactPhone,
    taxId: row.taxId,
    paymentTerms: row.paymentTerms,
    status: row.status as VendorRecord['status'],
    rating: row.rating,
    contractExpiryDate: row.contractExpiryDate,
    notes: row.notes,
    createdByEmail: row.createdByEmail,
    createdAt: row.createdAt.toISOString(),
    updatedAt: row.updatedAt.toISOString(),
  };
}

function mapContract(row: typeof contracts.$inferSelect): ContractRecord {
  return {
    id: row.id,
    contractCode: row.contractCode,
    title: row.title,
    vendorId: row.vendorId ?? null,
    vendorName: row.vendorName,
    category: row.category,
    departmentCode: row.departmentCode,
    valueAmount: row.valueAmount,
    currency: row.currency,
    startDate: row.startDate,
    endDate: row.endDate,
    renewalNoticeDays: row.renewalNoticeDays,
    autoRenew: row.autoRenew,
    status: computeContractStatus(row.status, row.endDate, row.renewalNoticeDays),
    ownerName: row.ownerName,
    documentId: row.documentId ?? null,
    notes: row.notes,
    createdByEmail: row.createdByEmail,
    createdAt: row.createdAt.toISOString(),
    updatedAt: row.updatedAt.toISOString(),
  };
}

function mapApprovalStep(row: typeof approvalSteps.$inferSelect): ApprovalStep {
  return {
    id: row.id,
    documentId: row.documentId,
    stepOrder: row.stepOrder,
    roleLabel: row.roleLabel,
    requiredRole: row.requiredRole,
    status: row.status as ApprovalStep['status'],
    approverName: row.approverName,
    approverEmail: row.approverEmail,
    decisionNote: row.decisionNote,
    decidedAt: row.decidedAt ? row.decidedAt.toISOString() : null,
    createdAt: row.createdAt.toISOString(),
  };
}

export async function listVendors(q?: string): Promise<VendorRecord[]> {
  await ensureOpsSeeded();
  const rows = await db.select().from(vendors).orderBy(asc(vendors.name));
  const needle = (q ?? '').trim().toLowerCase();
  return rows
    .filter((v) =>
      needle
        ? `${v.code} ${v.name} ${v.category} ${v.contactName} ${v.contactEmail}`.toLowerCase().includes(needle)
        : true,
    )
    .map(mapVendor);
}

export async function createVendor(
  input: Omit<VendorRecord, 'id' | 'createdAt' | 'updatedAt' | 'createdByEmail'>,
  actorEmail: string,
): Promise<VendorRecord> {
  await ensureOpsSeeded();
  const [row] = await db
    .insert(vendors)
    .values({
      code: input.code.trim().toUpperCase(),
      name: input.name.trim(),
      category: input.category,
      contactName: input.contactName.trim(),
      contactEmail: input.contactEmail.trim(),
      contactPhone: input.contactPhone.trim(),
      taxId: input.taxId.trim(),
      paymentTerms: input.paymentTerms.trim() || 'Net 30',
      status: input.status,
      rating: Math.min(5, Math.max(1, Number(input.rating) || 4)),
      contractExpiryDate: input.contractExpiryDate.trim(),
      notes: input.notes.trim(),
      createdByEmail: actorEmail,
    })
    .returning();
  return mapVendor(row);
}

export async function updateVendor(
  id: number,
  input: Partial<Omit<VendorRecord, 'id' | 'createdAt' | 'updatedAt' | 'createdByEmail'>>,
): Promise<VendorRecord | null> {
  const [row] = await db
    .update(vendors)
    .set({
      ...(input.code !== undefined ? {code: input.code.trim().toUpperCase()} : {}),
      ...(input.name !== undefined ? {name: input.name.trim()} : {}),
      ...(input.category !== undefined ? {category: input.category} : {}),
      ...(input.contactName !== undefined ? {contactName: input.contactName.trim()} : {}),
      ...(input.contactEmail !== undefined ? {contactEmail: input.contactEmail.trim()} : {}),
      ...(input.contactPhone !== undefined ? {contactPhone: input.contactPhone.trim()} : {}),
      ...(input.taxId !== undefined ? {taxId: input.taxId.trim()} : {}),
      ...(input.paymentTerms !== undefined ? {paymentTerms: input.paymentTerms.trim()} : {}),
      ...(input.status !== undefined ? {status: input.status} : {}),
      ...(input.rating !== undefined ? {rating: Math.min(5, Math.max(1, Number(input.rating) || 4))} : {}),
      ...(input.contractExpiryDate !== undefined ? {contractExpiryDate: input.contractExpiryDate.trim()} : {}),
      ...(input.notes !== undefined ? {notes: input.notes.trim()} : {}),
      updatedAt: new Date(),
    })
    .where(eq(vendors.id, id))
    .returning();
  return row ? mapVendor(row) : null;
}

export async function deleteVendor(id: number): Promise<boolean> {
  const rows = await db.delete(vendors).where(eq(vendors.id, id)).returning({id: vendors.id});
  return rows.length > 0;
}

export async function listContracts(q?: string): Promise<ContractRecord[]> {
  await ensureOpsSeeded();
  const rows = await db.select().from(contracts).orderBy(asc(contracts.endDate), desc(contracts.createdAt));
  const needle = (q ?? '').trim().toLowerCase();
  return rows
    .filter((c) =>
      needle
        ? `${c.contractCode} ${c.title} ${c.vendorName} ${c.category} ${c.departmentCode}`.toLowerCase().includes(needle)
        : true,
    )
    .map(mapContract);
}

export async function createContract(
  input: Omit<ContractRecord, 'id' | 'createdAt' | 'updatedAt' | 'createdByEmail'>,
  actorEmail: string,
): Promise<ContractRecord> {
  await ensureOpsSeeded();
  const [row] = await db
    .insert(contracts)
    .values({
      contractCode: input.contractCode.trim().toUpperCase(),
      title: input.title.trim(),
      vendorId: input.vendorId ?? null,
      vendorName: input.vendorName.trim(),
      category: input.category,
      departmentCode: input.departmentCode.trim().toUpperCase() || 'FIN',
      valueAmount: input.valueAmount.trim(),
      currency: input.currency.trim().toUpperCase() || 'USD',
      startDate: input.startDate.trim(),
      endDate: input.endDate.trim(),
      renewalNoticeDays: Math.min(365, Math.max(7, Number(input.renewalNoticeDays) || 60)),
      autoRenew: Boolean(input.autoRenew),
      status: input.status,
      ownerName: input.ownerName.trim(),
      documentId: input.documentId ?? null,
      notes: input.notes.trim(),
      createdByEmail: actorEmail,
    })
    .returning();
  return mapContract(row);
}

export async function updateContract(
  id: number,
  input: Partial<Omit<ContractRecord, 'id' | 'createdAt' | 'updatedAt' | 'createdByEmail'>>,
): Promise<ContractRecord | null> {
  const [row] = await db
    .update(contracts)
    .set({
      ...(input.contractCode !== undefined ? {contractCode: input.contractCode.trim().toUpperCase()} : {}),
      ...(input.title !== undefined ? {title: input.title.trim()} : {}),
      ...(input.vendorId !== undefined ? {vendorId: input.vendorId} : {}),
      ...(input.vendorName !== undefined ? {vendorName: input.vendorName.trim()} : {}),
      ...(input.category !== undefined ? {category: input.category} : {}),
      ...(input.departmentCode !== undefined ? {departmentCode: input.departmentCode.trim().toUpperCase()} : {}),
      ...(input.valueAmount !== undefined ? {valueAmount: input.valueAmount.trim()} : {}),
      ...(input.currency !== undefined ? {currency: input.currency.trim().toUpperCase()} : {}),
      ...(input.startDate !== undefined ? {startDate: input.startDate.trim()} : {}),
      ...(input.endDate !== undefined ? {endDate: input.endDate.trim()} : {}),
      ...(input.renewalNoticeDays !== undefined
        ? {renewalNoticeDays: Math.min(365, Math.max(7, Number(input.renewalNoticeDays) || 60))}
        : {}),
      ...(input.autoRenew !== undefined ? {autoRenew: Boolean(input.autoRenew)} : {}),
      ...(input.status !== undefined ? {status: input.status} : {}),
      ...(input.ownerName !== undefined ? {ownerName: input.ownerName.trim()} : {}),
      ...(input.documentId !== undefined ? {documentId: input.documentId} : {}),
      ...(input.notes !== undefined ? {notes: input.notes.trim()} : {}),
      updatedAt: new Date(),
    })
    .where(eq(contracts.id, id))
    .returning();
  return row ? mapContract(row) : null;
}

export async function deleteContract(id: number): Promise<boolean> {
  const rows = await db.delete(contracts).where(eq(contracts.id, id)).returning({id: contracts.id});
  return rows.length > 0;
}

// ---------------- Ops Approval & Access Settings ----------------

export async function getOpsSettings(): Promise<OpsApprovalConfig> {
  const rows = await db.select().from(opsSettings).where(eq(opsSettings.slug, 'default')).limit(1);
  if (rows[0]) {
    return {
      ceoThresholdAmount: rows[0].ceoThresholdAmount,
      financeThresholdAmount: rows[0].financeThresholdAmount,
      defaultCurrency: rows[0].defaultCurrency,
      restrictHrFinance: rows[0].restrictHrFinance,
      updatedByEmail: rows[0].updatedByEmail,
      updatedAt: rows[0].updatedAt.toISOString(),
    };
  }
  const [inserted] = await db
    .insert(opsSettings)
    .values({
      slug: 'default',
      ceoThresholdAmount: 5000,
      financeThresholdAmount: 500,
      defaultCurrency: 'USD',
      restrictHrFinance: true,
      updatedByEmail: 'system',
    })
    .onConflictDoNothing()
    .returning();
  if (inserted) {
    return {
      ceoThresholdAmount: inserted.ceoThresholdAmount,
      financeThresholdAmount: inserted.financeThresholdAmount,
      defaultCurrency: inserted.defaultCurrency,
      restrictHrFinance: inserted.restrictHrFinance,
      updatedByEmail: inserted.updatedByEmail,
      updatedAt: inserted.updatedAt.toISOString(),
    };
  }
  return {
    ceoThresholdAmount: 5000,
    financeThresholdAmount: 500,
    defaultCurrency: 'USD',
    restrictHrFinance: true,
  };
}

export async function updateOpsSettings(
  input: Partial<Pick<OpsApprovalConfig, 'ceoThresholdAmount' | 'financeThresholdAmount' | 'defaultCurrency' | 'restrictHrFinance'>>,
  actorEmail: string,
): Promise<OpsApprovalConfig> {
  const current = await getOpsSettings();
  const ceoThresholdAmount =
    input.ceoThresholdAmount !== undefined && Number.isFinite(Number(input.ceoThresholdAmount))
      ? Math.max(0, Math.min(100_000_000, Math.round(Number(input.ceoThresholdAmount))))
      : current.ceoThresholdAmount;
  const financeThresholdAmount =
    input.financeThresholdAmount !== undefined && Number.isFinite(Number(input.financeThresholdAmount))
      ? Math.max(0, Math.min(100_000_000, Math.round(Number(input.financeThresholdAmount))))
      : current.financeThresholdAmount;
  const defaultCurrency =
    typeof input.defaultCurrency === 'string' && input.defaultCurrency.trim().length >= 3
      ? input.defaultCurrency.trim().toUpperCase().slice(0, 6)
      : current.defaultCurrency;
  const restrictHrFinance =
    input.restrictHrFinance !== undefined ? Boolean(input.restrictHrFinance) : current.restrictHrFinance;

  const [row] = await db
    .insert(opsSettings)
    .values({
      slug: 'default',
      ceoThresholdAmount,
      financeThresholdAmount,
      defaultCurrency,
      restrictHrFinance,
      updatedByEmail: actorEmail,
      updatedAt: new Date(),
    })
    .onConflictDoUpdate({
      target: opsSettings.slug,
      set: {
        ceoThresholdAmount,
        financeThresholdAmount,
        defaultCurrency,
        restrictHrFinance,
        updatedByEmail: actorEmail,
        updatedAt: new Date(),
      },
    })
    .returning();

  return {
    ceoThresholdAmount: row.ceoThresholdAmount,
    financeThresholdAmount: row.financeThresholdAmount,
    defaultCurrency: row.defaultCurrency,
    restrictHrFinance: row.restrictHrFinance,
    updatedByEmail: row.updatedByEmail,
    updatedAt: row.updatedAt.toISOString(),
  };
}

function parseMoneyNumber(val: unknown): number {
  if (typeof val === 'number' && Number.isFinite(val)) return val;
  if (typeof val !== 'string') return 0;
  const cleaned = val.replace(/[^0-9.-]/g, '');
  const n = Number(cleaned);
  return Number.isFinite(n) ? n : 0;
}

export function computeDocumentTotalAmount(
  formData: Record<string, unknown>,
  fallbackCurrency = 'USD',
): {estimatedAmount: number; currency: string} {
  const currency =
    typeof formData['org_currency'] === 'string' && formData['org_currency'].trim()
      ? formData['org_currency'].trim().toUpperCase()
      : fallbackCurrency;

  let subtotal = 0;
  const lineKeys = ['line_items', 'drug_line_items', 'invoice_lines', 'capex_items', 'inv_items'];
  for (const key of lineKeys) {
    const raw = formData[key];
    if (!Array.isArray(raw)) continue;
    for (const row of raw) {
      if (!row || typeof row !== 'object') continue;
      const r = row as Record<string, unknown>;
      const qty = parseMoneyNumber(r['col2']);
      const unitPrice = parseMoneyNumber(r['col3']);
      const lineTotal = parseMoneyNumber(r['col4']);
      if (qty > 0 && unitPrice > 0) {
        subtotal += qty * unitPrice;
      } else if (lineTotal > 0) {
        subtotal += lineTotal;
      }
    }
  }

  if (subtotal > 0) {
    const taxRate = Math.max(0, Math.min(100, parseMoneyNumber(formData['tax_rate'])));
    const grandTotal = Math.round(subtotal * (1 + taxRate / 100) * 100) / 100;
    return {estimatedAmount: grandTotal, currency};
  }

  for (const scalarKey of ['contract_value', 'capex_amount', 'total_amount', 'value_amount', 'annual_salary', 'base_salary']) {
    const n = parseMoneyNumber(formData[scalarKey]);
    if (n > 0) return {estimatedAmount: Math.round(n * 100) / 100, currency};
  }

  return {estimatedAmount: 0, currency};
}

// ---------------- Multi-Step Approval Routing ----------------

const BASE_APPROVAL_CHAIN = [
  {stepOrder: 1, roleLabel: 'Department Manager', requiredRole: 'MANAGER'},
  {stepOrder: 2, roleLabel: 'Finance / Procurement', requiredRole: 'FINANCE'},
  {stepOrder: 3, roleLabel: 'Executive / CEO', requiredRole: 'CEO'},
] as const;

export async function getApprovalSteps(documentId: number): Promise<ApprovalStep[]> {
  const rows = await db
    .select()
    .from(approvalSteps)
    .where(eq(approvalSteps.documentId, documentId))
    .orderBy(asc(approvalSteps.stepOrder));
  return rows.map(mapApprovalStep);
}

export async function initiateApprovalChain(
  documentId: number,
  actor: {name: string; email: string},
): Promise<{
  steps: ApprovalStep[];
  workflowStage: WorkflowStage;
  approvalMeta: {
    estimatedAmount: number;
    ceoThresholdAmount: number;
    ceoSkipped: boolean;
    currency: string;
  };
}> {
  const [[doc], settings] = await Promise.all([
    db.select().from(documentInstances).where(eq(documentInstances.id, documentId)).limit(1),
    getOpsSettings(),
  ]);

  const formData = ((doc?.formData ?? {}) as Record<string, unknown>);
  const {estimatedAmount, currency} = computeDocumentTotalAmount(formData, settings.defaultCurrency);
  const executiveMandatory = doc ? ['ADM-CON-101', 'FIN-CAP-101'].includes(doc.templateCode) : false;
  const includeCeo = executiveMandatory || estimatedAmount >= settings.ceoThresholdAmount;
  const ceoSkipped = !includeCeo;

  const chosenChain = includeCeo
    ? BASE_APPROVAL_CHAIN
    : BASE_APPROVAL_CHAIN.filter((s) => s.requiredRole !== 'CEO');

  const approvalMeta = {
    estimatedAmount,
    ceoThresholdAmount: settings.ceoThresholdAmount,
    ceoSkipped,
    currency,
  };

  await db.delete(approvalSteps).where(eq(approvalSteps.documentId, documentId));
  const inserted = await db
    .insert(approvalSteps)
    .values(
      chosenChain.map((step) => ({
        documentId,
        stepOrder: step.stepOrder,
        roleLabel: step.roleLabel,
        requiredRole: step.requiredRole,
        status: 'PENDING',
      })),
    )
    .returning();

  await db
    .update(documentInstances)
    .set({
      workflowStage: 'PENDING_MANAGER',
      status: 'IN_REVIEW',
      approvalMeta,
      updatedAt: new Date(),
    })
    .where(eq(documentInstances.id, documentId));

  await appendChainedAuditEvent({
    documentId,
    action: 'APPROVAL_CHAIN_STARTED',
    actorName: actor.name,
    actorEmail: actor.email,
    details: {
      stages: chosenChain.map((s) => s.roleLabel),
      estimatedAmount,
      ceoThresholdAmount: settings.ceoThresholdAmount,
      ceoSkipped,
      currency,
    },
  });

  return {
    steps: inserted.sort((a, b) => a.stepOrder - b.stepOrder).map(mapApprovalStep),
    workflowStage: 'PENDING_MANAGER',
    approvalMeta,
  };
}

export async function decideApprovalStep(input: {
  documentId: number;
  stepId: number;
  decision: 'APPROVED' | 'REJECTED';
  note: string;
  actor: {name: string; email: string; role: string};
}): Promise<
  | {steps: ApprovalStep[]; workflowStage: WorkflowStage}
  | {forbidden: true; message: string}
  | null
> {
  const existing = await db
    .select()
    .from(approvalSteps)
    .where(and(eq(approvalSteps.documentId, input.documentId), eq(approvalSteps.id, input.stepId)));
  if (!existing[0]) return null;

  if (!canApproveStep(input.actor.role, existing[0].requiredRole)) {
    return {
      forbidden: true,
      message: `Role restriction: Only ${getRequiredApproverHint(existing[0].requiredRole)} can decide the "${existing[0].roleLabel}" step.`,
    };
  }

  await db
    .update(approvalSteps)
    .set({
      status: input.decision,
      approverName: input.actor.name,
      approverEmail: input.actor.email,
      decisionNote: input.note.trim(),
      decidedAt: new Date(),
    })
    .where(eq(approvalSteps.id, input.stepId));

  const allSteps = await db
    .select()
    .from(approvalSteps)
    .where(eq(approvalSteps.documentId, input.documentId))
    .orderBy(asc(approvalSteps.stepOrder));

  let nextStage: WorkflowStage = 'APPROVED';
  if (input.decision === 'REJECTED') {
    nextStage = 'REJECTED';
  } else {
    const nextPending = allSteps.find((s) => s.status === 'PENDING');
    if (nextPending?.requiredRole === 'MANAGER') nextStage = 'PENDING_MANAGER';
    else if (nextPending?.requiredRole === 'FINANCE') nextStage = 'PENDING_FINANCE';
    else if (nextPending?.requiredRole === 'CEO') nextStage = 'PENDING_CEO';
    else nextStage = 'APPROVED';
  }

  await db
    .update(documentInstances)
    .set({
      workflowStage: nextStage,
      status: nextStage === 'REJECTED' ? 'DRAFT' : nextStage === 'APPROVED' ? 'FINALIZED' : 'IN_REVIEW',
      updatedAt: new Date(),
    })
    .where(eq(documentInstances.id, input.documentId));

  await appendChainedAuditEvent({
    documentId: input.documentId,
    action: input.decision === 'APPROVED' ? 'APPROVAL_STEP_APPROVED' : 'APPROVAL_STEP_REJECTED',
    actorName: input.actor.name,
    actorEmail: input.actor.email,
    details: {step: existing[0].roleLabel, requiredRole: existing[0].requiredRole, note: input.note.trim(), nextStage},
  });

  return {steps: allSteps.map(mapApprovalStep), workflowStage: nextStage};
}

export async function executeApprovedDocument(
  documentId: number,
  actor: {name: string; email: string},
): Promise<{workflowStage: WorkflowStage; lockedAt: string} | null> {
  const [doc] = await db.select().from(documentInstances).where(eq(documentInstances.id, documentId));
  if (!doc) return null;
  const now = new Date();
  await db
    .update(documentInstances)
    .set({
      workflowStage: 'EXECUTED',
      status: 'FINALIZED',
      lockedAt: doc.lockedAt ?? now,
      updatedAt: now,
    })
    .where(eq(documentInstances.id, documentId));

  await appendChainedAuditEvent({
    documentId,
    action: 'DOCUMENT_EXECUTED',
    actorName: actor.name,
    actorEmail: actor.email,
    details: {uid: doc.uid, title: doc.title},
  });

  return {workflowStage: 'EXECUTED', lockedAt: (doc.lockedAt ?? now).toISOString()};
}

// ---------------- External Shareable Links & Counterparty E-Signature ----------------

export async function listDocumentShareLinks(documentId: number): Promise<DocumentShareLink[]> {
  const rows = await db
    .select()
    .from(documentShareLinks)
    .where(eq(documentShareLinks.documentId, documentId))
    .orderBy(desc(documentShareLinks.createdAt));
  return rows.map((r) => ({
    id: r.id,
    documentId: r.documentId,
    recipientLabel: r.recipientLabel,
    recipientEmail: r.recipientEmail,
    allowSign: r.allowSign,
    allowDownload: r.allowDownload,
    hasPasscode: Boolean(r.passcodeHash),
    maxViews: r.maxViews ?? null,
    signedAt: r.signedAt ? r.signedAt.toISOString() : null,
    signerName: r.signerName,
    signerTitle: r.signerTitle,
    signerEmail: r.signerEmail,
    signatureHash: r.signatureHash,
    signerNote: r.signerNote,
    expiresAt: r.expiresAt.toISOString(),
    revokedAt: r.revokedAt ? r.revokedAt.toISOString() : null,
    viewCount: r.viewCount,
    createdByName: r.createdByName,
    createdAt: r.createdAt.toISOString(),
  }));
}

export async function createDocumentShareLink(input: {
  documentId: number;
  recipientLabel: string;
  recipientEmail: string;
  expiresInDays: number;
  allowSign?: boolean;
  allowDownload?: boolean;
  passcode?: string;
  maxViews?: number | null;
  actor: {name: string; email: string};
}): Promise<{link: DocumentShareLink; token: string}> {
  const token = randomBytes(24).toString('base64url');
  const tokenHash = hashShareToken(token);
  const days = Math.min(90, Math.max(1, Number(input.expiresInDays) || 7));
  const expiresAt = new Date(Date.now() + days * 24 * 60 * 60 * 1000);
  const allowSign = Boolean(input.allowSign);
  const allowDownload = input.allowDownload !== false;
  const passcodeHash = input.passcode?.trim() ? hashSharePasscode(input.passcode.trim()) : '';
  const maxViews =
    typeof input.maxViews === 'number' && Number.isInteger(input.maxViews) && input.maxViews > 0
      ? Math.min(1000, input.maxViews)
      : null;

  const [row] = await db
    .insert(documentShareLinks)
    .values({
      documentId: input.documentId,
      tokenHash,
      recipientLabel: input.recipientLabel.trim() || 'External Recipient',
      recipientEmail: input.recipientEmail.trim(),
      allowSign,
      allowDownload,
      passcodeHash,
      maxViews,
      expiresAt,
      createdByName: input.actor.name,
      createdByEmail: input.actor.email,
    })
    .returning();

  await appendChainedAuditEvent({
    documentId: input.documentId,
    action: 'SHARE_LINK_CREATED',
    actorName: input.actor.name,
    actorEmail: input.actor.email,
    details: {
      recipientLabel: row.recipientLabel,
      allowSign,
      allowDownload,
      hasPasscode: Boolean(passcodeHash),
      maxViews,
      expiresAt: expiresAt.toISOString(),
    },
  });

  return {
    token,
    link: {
      id: row.id,
      documentId: row.documentId,
      recipientLabel: row.recipientLabel,
      recipientEmail: row.recipientEmail,
      allowSign: row.allowSign,
      allowDownload: row.allowDownload,
      hasPasscode: Boolean(row.passcodeHash),
      maxViews: row.maxViews ?? null,
      signedAt: null,
      signerName: '',
      signerTitle: '',
      signerEmail: '',
      signatureHash: '',
      signerNote: '',
      expiresAt: row.expiresAt.toISOString(),
      revokedAt: null,
      viewCount: row.viewCount,
      createdByName: row.createdByName,
      createdAt: row.createdAt.toISOString(),
    },
  };
}

export async function revokeDocumentShareLink(documentId: number, shareId: number): Promise<boolean> {
  const rows = await db
    .update(documentShareLinks)
    .set({revokedAt: new Date()})
    .where(
      and(
        eq(documentShareLinks.id, shareId),
        eq(documentShareLinks.documentId, documentId),
        isNull(documentShareLinks.revokedAt),
      ),
    )
    .returning({id: documentShareLinks.id});
  return rows.length > 0;
}

export async function resolvePublicShareLink(rawToken: string, passcode?: string) {
  const clean = rawToken.trim();
  if (!clean || clean.length < 16 || clean.length > 128) return null;
  const tokenHash = hashShareToken(clean);
  const [link] = await db
    .select()
    .from(documentShareLinks)
    .where(eq(documentShareLinks.tokenHash, tokenHash));
  if (!link) return null;
  if (link.revokedAt) return {error: 'REVOKED' as const};
  if (link.expiresAt.getTime() < Date.now()) return {error: 'EXPIRED' as const};
  if (link.maxViews && link.maxViews > 0 && link.viewCount >= link.maxViews) {
    return {error: 'LIMIT_REACHED' as const};
  }
  if (link.passcodeHash) {
    if (!passcode?.trim()) {
      return {
        error: 'PASSCODE_REQUIRED' as const,
        recipientLabel: link.recipientLabel,
        expiresAt: link.expiresAt.toISOString(),
      };
    }
    if (!verifySharePasscode(passcode, link.passcodeHash)) {
      return {
        error: 'INVALID_PASSCODE' as const,
        recipientLabel: link.recipientLabel,
        expiresAt: link.expiresAt.toISOString(),
      };
    }
  }

  const [doc] = await db.select().from(documentInstances).where(eq(documentInstances.id, link.documentId));
  if (!doc) return null;
  const [tpl] = await db.select().from(documentTemplates).where(eq(documentTemplates.id, doc.templateId));
  const [brand] = await db.select().from(hospitalBranding).where(eq(hospitalBranding.slug, 'default'));
  const steps = await getApprovalSteps(doc.id);

  await db
    .update(documentShareLinks)
    .set({viewCount: sql`${documentShareLinks.viewCount} + 1`})
    .where(eq(documentShareLinks.id, link.id));

  return {
    document: {
      uid: doc.uid,
      title: doc.title,
      departmentCode: doc.departmentCode,
      documentType: doc.documentType,
      status: doc.status,
      workflowStage: doc.workflowStage,
      versionNumber: doc.versionNumber,
      contentHash: doc.contentHash,
      verificationCode: doc.verificationCode,
      formData: doc.formData,
      authorName: doc.authorName,
      updatedAt: doc.updatedAt.toISOString(),
    },
    template: tpl
      ? {
          code: tpl.code,
          title: tpl.title,
          documentType: tpl.documentType,
          schemaJson: tpl.schemaJson,
          pageSize: tpl.pageSize,
          orientation: tpl.orientation,
        }
      : null,
    branding: brand ?? DEFAULT_BRANDING,
    approvals: steps,
    shareMeta: {
      recipientLabel: link.recipientLabel,
      recipientEmail: link.recipientEmail,
      allowSign: link.allowSign,
      allowDownload: link.allowDownload,
      hasPasscode: Boolean(link.passcodeHash),
      maxViews: link.maxViews ?? null,
      signedAt: link.signedAt ? link.signedAt.toISOString() : null,
      signerName: link.signerName,
      signerTitle: link.signerTitle,
      signerEmail: link.signerEmail,
      signatureDataUrl: link.signatureDataUrl,
      signatureHash: link.signatureHash,
      signerNote: link.signerNote,
      expiresAt: link.expiresAt.toISOString(),
      viewCount: link.viewCount + 1,
    },
  };
}

function findCounterpartySignatureKey(schemaJson: unknown): string {
  const preferred = ['vendor_sig', 'candidate_sig', 'employee_sig', 'party_b_sig', 'counterparty_sig'];
  const schema = schemaJson as {sections?: Array<{fields?: Array<{key?: string; type?: string}>}>} | null;
  const sigKeys: string[] = [];
  for (const sec of schema?.sections ?? []) {
    for (const f of sec.fields ?? []) {
      if (f.type === 'signature' && f.key) sigKeys.push(f.key);
    }
  }
  for (const pref of preferred) {
    if (sigKeys.includes(pref)) return pref;
  }
  return 'external_e_signature';
}

export async function signPublicShareLink(
  rawToken: string,
  input: {
    signerName: string;
    signerTitle: string;
    signerEmail: string;
    signatureDataUrl: string;
    signerNote: string;
    passcode?: string;
  },
): Promise<
  | {
      documentId: number;
      documentUid: string;
      signedAt: string;
      signerName: string;
      signerTitle: string;
      signerEmail: string;
      signatureHash: string;
      signerNote: string;
      signatureFieldKey: string;
    }
  | {
      error:
        | 'NOT_FOUND'
        | 'REVOKED'
        | 'EXPIRED'
        | 'SIGNING_DISABLED'
        | 'ALREADY_SIGNED'
        | 'INVALID_SIGNATURE'
        | 'PASSCODE_REQUIRED'
        | 'INVALID_PASSCODE';
    }
> {
  const clean = rawToken.trim();
  if (!clean || clean.length < 16 || clean.length > 128) return {error: 'NOT_FOUND'};
  const sigUrl = input.signatureDataUrl.trim();
  if (!sigUrl.startsWith('data:image/png;base64,') || sigUrl.length > 300_000) {
    return {error: 'INVALID_SIGNATURE'};
  }

  const tokenHash = hashShareToken(clean);
  const [link] = await db
    .select()
    .from(documentShareLinks)
    .where(eq(documentShareLinks.tokenHash, tokenHash));
  if (!link) return {error: 'NOT_FOUND'};
  if (link.revokedAt) return {error: 'REVOKED'};
  if (link.expiresAt.getTime() < Date.now()) return {error: 'EXPIRED'};
  if (link.passcodeHash) {
    if (!input.passcode?.trim()) return {error: 'PASSCODE_REQUIRED'};
    if (!verifySharePasscode(input.passcode, link.passcodeHash)) return {error: 'INVALID_PASSCODE'};
  }
  if (!link.allowSign) return {error: 'SIGNING_DISABLED'};
  if (link.signedAt) return {error: 'ALREADY_SIGNED'};

  const [doc] = await db.select().from(documentInstances).where(eq(documentInstances.id, link.documentId));
  if (!doc) return {error: 'NOT_FOUND'};
  const [tpl] = await db.select().from(documentTemplates).where(eq(documentTemplates.id, doc.templateId));

  const now = new Date();
  const signerName = input.signerName.trim().slice(0, 120);
  const signerTitle = input.signerTitle.trim().slice(0, 120);
  const signerEmail = input.signerEmail.trim().slice(0, 160);
  const signerNote = input.signerNote.trim().slice(0, 400);
  const signatureHash = createHash('sha256')
    .update(`${doc.uid}|${doc.contentHash}|${signerName}|${signerEmail}|${now.toISOString()}|${sigUrl.slice(0, 128)}`)
    .digest('hex');

  await db
    .update(documentShareLinks)
    .set({
      signedAt: now,
      signerName,
      signerTitle,
      signerEmail,
      signatureDataUrl: sigUrl,
      signatureHash,
      signerNote,
    })
    .where(eq(documentShareLinks.id, link.id));

  const signatureFieldKey = findCounterpartySignatureKey(tpl?.schemaJson ?? null);
  const currentForm = ((doc.formData ?? {}) as Record<string, unknown>);
  const nextFormData: Record<string, unknown> = {
    ...currentForm,
    [signatureFieldKey]: sigUrl,
    _externalCounterpartySign: {
      signerName,
      signerTitle,
      signerEmail,
      signedAt: now.toISOString(),
      signatureHash,
      signerNote,
    },
  };
  const nextHash = computeDocumentHash({
    templateCode: doc.templateCode,
    templateVersion: doc.templateVersion,
    patientName: doc.patientName,
    patientMrn: doc.patientMrn,
    patientDob: doc.patientDob,
    formData: nextFormData,
  });

  await db
    .update(documentInstances)
    .set({
      formData: nextFormData,
      contentHash: nextHash,
      updatedAt: now,
    })
    .where(eq(documentInstances.id, doc.id));

  await appendChainedAuditEvent({
    documentId: doc.id,
    templateCode: doc.templateCode,
    action: 'EXTERNAL_ESIGNED',
    actorName: signerName,
    actorEmail: signerEmail,
    details: {
      uid: doc.uid,
      title: doc.title,
      signerName,
      signerTitle,
      signerEmail,
      signatureHash: signatureHash.slice(0, 16),
      recipientLabel: link.recipientLabel,
    },
  });

  return {
    documentId: doc.id,
    documentUid: doc.uid,
    signedAt: now.toISOString(),
    signerName,
    signerTitle,
    signerEmail,
    signatureHash,
    signerNote,
    signatureFieldKey,
  };
}

// ---------------- One-Click PO Conversion -> GRN or 3-Way Invoice Match ----------------

export async function convertPurchaseOrder(
  documentId: number,
  target: 'GRN' | 'INVOICE',
  actor: {userId: number; name: string; email: string},
) {
  const [source] = await db
    .select()
    .from(documentInstances)
    .where(eq(documentInstances.id, documentId));
  if (!source) return {error: 'SOURCE_NOT_FOUND' as const};

  const targetTemplates =
    target === 'INVOICE'
      ? await db.select().from(documentTemplates).where(eq(documentTemplates.code, 'FIN-INV-101')).limit(1)
      : await db
          .select()
          .from(documentTemplates)
          .where(or(eq(documentTemplates.code, 'INV-FOR-507'), ilike(documentTemplates.title, '%Goods Received%')))
          .limit(1);

  const tpl = targetTemplates[0];
  if (!tpl) return {error: 'TARGET_TEMPLATE_NOT_FOUND' as const};

  const srcForm = (source.formData ?? {}) as Record<string, unknown>;
  const todayIso = new Date().toISOString().slice(0, 10);
  const vendorName = String(srcForm['vendor_name'] ?? srcForm['supplier_name'] ?? '').trim();
  const rawLines = (srcForm['line_items'] ?? srcForm['drug_line_items'] ?? srcForm['invoice_lines'] ?? []) as unknown[];
  const normalizedLines = Array.isArray(rawLines)
    ? rawLines.map((row) => {
        if (!row || typeof row !== 'object') return {col0: '', col1: '', col2: '', col3: '', col4: ''};
        const r = row as Record<string, unknown>;
        return {
          col0: String(r['col0'] ?? ''),
          col1: String(r['col1'] ?? ''),
          col2: String(r['col2'] ?? ''),
          col3: String(r['col3'] ?? ''),
          col4: String(r['col4'] ?? ''),
        };
      })
    : [];

  const targetFormData: Record<string, unknown> =
    target === 'INVOICE'
      ? {
          org_ref_no: `AP-${new Date().getFullYear()}-${String(Date.now()).slice(-4)}`,
          org_date: todayIso,
          org_department: String(srcForm['org_department'] ?? 'Finance & Accounts Payable'),
          org_cost_center: String(srcForm['org_cost_center'] ?? ''),
          org_prepared_by: actor.name,
          org_currency: String(srcForm['org_currency'] ?? 'USD'),
          org_priority: String(srcForm['org_priority'] ?? 'Routine'),
          vendor_name: vendorName,
          po_ref: source.uid,
          invoice_date: todayIso,
          tax_rate: String(srcForm['tax_rate'] ?? '0'),
          match_status: 'Exact Match — Clear to Pay',
          invoice_lines: normalizedLines,
          variance_note: `Auto-converted from Purchase Order ${source.uid} (${source.title}).`,
        }
      : {
          org_ref_no: `GRN-${new Date().getFullYear()}-${String(Date.now()).slice(-4)}`,
          org_date: todayIso,
          org_department: String(srcForm['org_department'] ?? 'Central Medical Stores'),
          org_prepared_by: actor.name,
          org_cost_center: String(srcForm['org_cost_center'] ?? ''),
          vendor_name: vendorName,
          supplier_name: vendorName,
          po_ref: source.uid,
          inv_ref_no: source.uid,
          inv_supplier: vendorName,
          inv_date: todayIso,
          inv_items: normalizedLines,
          inv_remarks: `Goods Received Note auto-generated from Purchase Order ${source.uid}.`,
        };

  const uid = generateDocumentUid();
  const verificationCode = generateVerificationCode();
  const contentHash = computeDocumentHash({
    templateCode: tpl.code,
    templateVersion: tpl.currentVersion,
    patientName: '',
    patientMrn: '',
    patientDob: '',
    formData: targetFormData,
  });
  const title =
    target === 'INVOICE'
      ? `3-Way Invoice Match · ${vendorName || source.uid}`
      : `Goods Received Note (GRN) · ${vendorName || source.uid}`;

  const [created] = await db
    .insert(documentInstances)
    .values({
      uid,
      templateId: tpl.id,
      templateCode: tpl.code,
      templateVersion: tpl.currentVersion,
      title,
      departmentCode: tpl.departmentCode,
      documentType: tpl.documentType,
      status: 'DRAFT',
      workflowStage: 'DRAFT',
      versionNumber: 1,
      formData: targetFormData,
      verificationCode,
      contentHash,
      authorUserId: actor.userId,
      authorName: actor.name,
      authorEmail: actor.email,
      requiresCosign: tpl.requiresCosign,
      parentDocumentId: source.id,
      parentUid: source.uid,
      amendmentReason: `Converted from PO ${source.uid} into ${target === 'INVOICE' ? '3-Way Invoice Match' : 'Goods Received Note'}`,
    })
    .returning();

  await db.insert(documentVersions).values({
    documentId: created.id,
    versionNumber: 1,
    summary: `Converted from ${source.uid} (${target})`,
    status: 'DRAFT',
    formData: targetFormData,
    contentHash,
    editedByUserId: actor.userId,
    editedByName: actor.name,
  });

  await appendChainedAuditEvent({
    documentId: created.id,
    templateCode: tpl.code,
    action: 'PO_CONVERTED',
    actorName: actor.name,
    actorEmail: actor.email,
    details: {
      sourceDocumentId: source.id,
      sourceUid: source.uid,
      target,
      newUid: created.uid,
      lineCount: normalizedLines.length,
    },
  });

  return {document: created};
}

// ---------------- Staff Mentions & Operations Hub Summary ----------------

export async function listStaffMentions(): Promise<StaffMentionUser[]> {
  const rows = await db
    .select({
      displayName: users.displayName,
      email: users.email,
      role: users.role,
      departmentCode: users.departmentCode,
    })
    .from(users)
    .orderBy(asc(users.displayName))
    .limit(100);
  return rows.map((u) => ({
    name: u.displayName || u.email.split('@')[0] || 'Staff',
    email: u.email,
    role: u.role,
    departmentCode: u.departmentCode ?? null,
  }));
}

export async function getOpsHubSummary(viewer?: {role?: string; email?: string}) {
  await ensureOpsSeeded();
  const [vendorRows, contractRows, opsDocs, tplCounts, settings] = await Promise.all([
    db.select().from(vendors),
    db.select().from(contracts),
    db
      .select()
      .from(documentInstances)
      .orderBy(desc(documentInstances.updatedAt))
      .limit(150),
    db
      .select({
        departmentCode: documentTemplates.departmentCode,
        count: sql<number>`count(*)::int`,
      })
      .from(documentTemplates)
      .groupBy(documentTemplates.departmentCode),
    getOpsSettings(),
  ]);

  const viewerEmail = (viewer?.email ?? '').toLowerCase();
  const visibleDocs = settings.restrictHrFinance && viewer?.role
    ? opsDocs.filter((d) =>
        canAccessSensitiveDept(
          viewer.role,
          d.departmentCode,
          Boolean(viewerEmail && d.authorEmail.toLowerCase() === viewerEmail),
        ),
      )
    : opsDocs;

  const mappedContracts = contractRows.map(mapContract);
  const expiringSoon = mappedContracts.filter((c) => c.status === 'EXPIRING_SOON' || c.status === 'EXPIRED');
  const pendingApprovals = visibleDocs.filter((d) =>
    ['PENDING_MANAGER', 'PENDING_FINANCE', 'PENDING_CEO'].includes(d.workflowStage),
  );
  const executedCount = visibleDocs.filter((d) => d.workflowStage === 'EXECUTED').length;

  const opsDepts = new Set<string>(ADMIN_OPS_DEPARTMENTS);
  const adminTemplatesTotal = tplCounts
    .filter((t) => opsDepts.has(t.departmentCode))
    .reduce((sum, t) => sum + Number(t.count), 0);

  return {
    settings,
    kpis: {
      adminTemplatesTotal,
      activeVendors: vendorRows.filter((v) => v.status !== 'INACTIVE').length,
      activeContracts: mappedContracts.filter((c) => c.status !== 'TERMINATED').length,
      expiringContracts: expiringSoon.length,
      pendingApprovals: pendingApprovals.length,
      executedDocs: executedCount,
    },
    expiringContracts: expiringSoon.slice(0, 6),
    pendingApprovals: pendingApprovals.slice(0, 12).map((d) => ({
      id: d.id,
      uid: d.uid,
      title: d.title,
      departmentCode: d.departmentCode,
      documentType: d.documentType,
      workflowStage: d.workflowStage,
      authorName: d.authorName,
      updatedAt: d.updatedAt.toISOString(),
    })),
    templateCountsByDept: Object.fromEntries(
      tplCounts.filter((t) => opsDepts.has(t.departmentCode)).map((t) => [t.departmentCode, Number(t.count)]),
    ),
  };
}

