import crypto from 'node:crypto';
import {and, desc, eq} from 'drizzle-orm';
import {db} from '../db/index.ts';
import {cashierShifts, type CashierShiftTransaction} from '../db/schema.ts';
import {appendChainedAuditEvent} from './audit-chain.ts';
import {assertTenantRecordAccess, getCurrentTenantId} from './tenant-context.ts';

export type ShiftPaymentChannel =
  | 'CASH'
  | 'MTN_MOMO'
  | 'ORANGE_MONEY'
  | 'CARD_BANK'
  | 'INSURANCE'
  | 'REFUND';

export interface CashierShiftDailySummary {
  dateIso: string;
  currency: string;
  totalCash: number;
  totalMtnMomo: number;
  mtnMomoCount: number;
  totalOrangeMoney: number;
  orangeMoneyCount: number;
  totalCardBank: number;
  totalInsurance: number;
  totalRefunds: number;
  netCollected: number;
  totalVariance: number;
  openShiftsCount: number;
  closedShiftsCount: number;
}

function generateShiftCode(): string {
  const now = new Date();
  const y = now.getUTCFullYear();
  const m = String(now.getUTCMonth() + 1).padStart(2, '0');
  const d = String(now.getUTCDate()).padStart(2, '0');
  const rand = crypto.randomInt(100, 999);
  return `Z-${y}${m}${d}-${rand}`;
}

function recalcShiftTotals(openingFloat: number, txs: CashierShiftTransaction[]) {
  let cashTotal = 0;
  let mtnMomoTotal = 0;
  let mtnMomoCount = 0;
  let orangeMoneyTotal = 0;
  let orangeMoneyCount = 0;
  let cardBankTotal = 0;
  let insuranceTotal = 0;
  let refundsTotal = 0;

  for (const tx of txs) {
    const amt = Math.max(0, Math.round(Number(tx.amount) || 0));
    switch (tx.channel) {
      case 'CASH':
        cashTotal += amt;
        break;
      case 'MTN_MOMO':
        mtnMomoTotal += amt;
        mtnMomoCount += 1;
        break;
      case 'ORANGE_MONEY':
        orangeMoneyTotal += amt;
        orangeMoneyCount += 1;
        break;
      case 'CARD_BANK':
        cardBankTotal += amt;
        break;
      case 'INSURANCE':
        insuranceTotal += amt;
        break;
      case 'REFUND':
        refundsTotal += amt;
        break;
      default:
        break;
    }
  }

  const expectedCash = Math.max(0, Math.round(openingFloat) + cashTotal - refundsTotal);
  return {
    cashTotal,
    mtnMomoTotal,
    mtnMomoCount,
    orangeMoneyTotal,
    orangeMoneyCount,
    cardBankTotal,
    insuranceTotal,
    refundsTotal,
    expectedCash,
  };
}

export async function listCashierShiftsWithDailySummary(limit = 40) {
  const tenantId = getCurrentTenantId();
  const baseQuery = db.select().from(cashierShifts);
  const rows = await (tenantId !== null ? baseQuery.where(eq(cashierShifts.tenantId, tenantId)) : baseQuery)
    .orderBy(desc(cashierShifts.openedAt))
    .limit(Math.min(100, Math.max(1, limit)));

  const todayPrefix = new Date().toISOString().slice(0, 10);
  const dailySummary: CashierShiftDailySummary = {
    dateIso: todayPrefix,
    currency: rows[0]?.currency || 'XAF',
    totalCash: 0,
    totalMtnMomo: 0,
    mtnMomoCount: 0,
    totalOrangeMoney: 0,
    orangeMoneyCount: 0,
    totalCardBank: 0,
    totalInsurance: 0,
    totalRefunds: 0,
    netCollected: 0,
    totalVariance: 0,
    openShiftsCount: 0,
    closedShiftsCount: 0,
  };

  for (const row of rows) {
    const openedDay = row.openedAt ? new Date(row.openedAt).toISOString().slice(0, 10) : '';
    const closedDay = row.closedAt ? new Date(row.closedAt).toISOString().slice(0, 10) : '';
    const isToday = openedDay === todayPrefix || closedDay === todayPrefix || row.status === 'OPEN';
    if (!isToday) continue;

    dailySummary.totalCash += row.cashTotal || 0;
    dailySummary.totalMtnMomo += row.mtnMomoTotal || 0;
    dailySummary.mtnMomoCount += row.mtnMomoCount || 0;
    dailySummary.totalOrangeMoney += row.orangeMoneyTotal || 0;
    dailySummary.orangeMoneyCount += row.orangeMoneyCount || 0;
    dailySummary.totalCardBank += row.cardBankTotal || 0;
    dailySummary.totalInsurance += row.insuranceTotal || 0;
    dailySummary.totalRefunds += row.refundsTotal || 0;
    if (row.status === 'OPEN') {
      dailySummary.openShiftsCount += 1;
    } else {
      dailySummary.closedShiftsCount += 1;
      dailySummary.totalVariance += row.variance || 0;
    }
  }

  dailySummary.netCollected =
    dailySummary.totalCash +
    dailySummary.totalMtnMomo +
    dailySummary.totalOrangeMoney +
    dailySummary.totalCardBank +
    dailySummary.totalInsurance -
    dailySummary.totalRefunds;

  return {shifts: rows, dailySummary};
}

export async function openCashierShift(input: {
  shiftPeriod: 'MORNING' | 'AFTERNOON' | 'NIGHT' | 'FULL_DAY';
  registerName: string;
  currency?: string;
  openingFloat: number;
  notes?: string;
  actorName: string;
  actorEmail: string;
}) {
  const tenantId = getCurrentTenantId();
  const openingFloat = Math.max(0, Math.round(input.openingFloat));
  const shiftCode = generateShiftCode();

  const [created] = await db
    .insert(cashierShifts)
    .values({
      tenantId,
      shiftCode,
      shiftPeriod: input.shiftPeriod,
      registerName: input.registerName.trim() || 'Main Cashier Desk',
      cashierName: input.actorName,
      cashierEmail: input.actorEmail,
      currency: (input.currency || 'XAF').trim().toUpperCase(),
      openingFloat,
      cashTotal: 0,
      mtnMomoTotal: 0,
      mtnMomoCount: 0,
      orangeMoneyTotal: 0,
      orangeMoneyCount: 0,
      cardBankTotal: 0,
      insuranceTotal: 0,
      refundsTotal: 0,
      expectedCash: openingFloat,
      countedCash: null,
      variance: 0,
      transactionsJson: [],
      notes: (input.notes || '').trim(),
      status: 'OPEN',
      openedAt: new Date(),
    })
    .returning();

  await appendChainedAuditEvent({
    action: 'CASHIER_SHIFT_OPENED',
    actorName: input.actorName,
    actorEmail: input.actorEmail,
    details: {
      shiftCode,
      shiftPeriod: input.shiftPeriod,
      registerName: created.registerName,
      openingFloat,
      currency: created.currency,
      message: `Opened cashier shift ${shiftCode} (${input.shiftPeriod}) at ${created.registerName} with float ${openingFloat.toLocaleString()} ${created.currency}.`,
    },
  });

  return created;
}

export async function recordCashierShiftTransaction(input: {
  shiftId: number;
  channel: ShiftPaymentChannel;
  amount: number;
  reference?: string;
  patientName?: string;
  patientMrn?: string;
  receiptNumber?: string;
  note?: string;
  actorName: string;
  actorEmail: string;
}) {
  const tenantId = getCurrentTenantId();
  const [shift] = await db
    .select()
    .from(cashierShifts)
    .where(
      tenantId !== null
        ? and(eq(cashierShifts.id, input.shiftId), eq(cashierShifts.tenantId, tenantId))
        : eq(cashierShifts.id, input.shiftId),
    )
    .limit(1);

  if (!shift) {
    throw new Error('Cashier shift not found.');
  }
  assertTenantRecordAccess(shift.tenantId);
  if (shift.status !== 'OPEN') {
    throw new Error('Cannot record transactions on a closed cashier shift.');
  }

  const amount = Math.round(input.amount);
  if (!Number.isFinite(amount) || amount <= 0) {
    throw new Error('Transaction amount must be a positive number.');
  }

  const tx: CashierShiftTransaction = {
    id: `tx_${Date.now()}_${crypto.randomBytes(3).toString('hex')}`,
    timestamp: new Date().toISOString(),
    channel: input.channel,
    amount,
    reference: (input.reference || '').trim(),
    patientName: (input.patientName || '').trim(),
    patientMrn: (input.patientMrn || '').trim().toUpperCase(),
    receiptNumber: (input.receiptNumber || '').trim(),
    note: (input.note || '').trim(),
    recordedBy: input.actorName,
  };

  const nextTransactions: CashierShiftTransaction[] = [
    ...(Array.isArray(shift.transactionsJson) ? shift.transactionsJson : []),
    tx,
  ];
  const totals = recalcShiftTotals(shift.openingFloat, nextTransactions);

  const [updated] = await db
    .update(cashierShifts)
    .set({
      ...totals,
      transactionsJson: nextTransactions,
    })
    .where(
      tenantId !== null
        ? and(eq(cashierShifts.id, shift.id), eq(cashierShifts.tenantId, tenantId))
        : eq(cashierShifts.id, shift.id),
    )
    .returning();

  await appendChainedAuditEvent({
    action: 'CASHIER_SHIFT_TX_RECORDED',
    actorName: input.actorName,
    actorEmail: input.actorEmail,
    details: {
      shiftCode: shift.shiftCode,
      channel: input.channel,
      amount,
      currency: shift.currency,
      reference: tx.reference,
      message: `Shift ${shift.shiftCode}: recorded ${input.channel} ${amount.toLocaleString()} ${shift.currency}${tx.reference ? ` (Ref: ${tx.reference})` : ''}.`,
    },
  });

  return updated;
}

export async function closeCashierShift(input: {
  shiftId: number;
  countedCash: number;
  notes?: string;
  actorName: string;
  actorEmail: string;
}) {
  const tenantId = getCurrentTenantId();
  const [shift] = await db
    .select()
    .from(cashierShifts)
    .where(
      tenantId !== null
        ? and(eq(cashierShifts.id, input.shiftId), eq(cashierShifts.tenantId, tenantId))
        : eq(cashierShifts.id, input.shiftId),
    )
    .limit(1);

  if (!shift) {
    throw new Error('Cashier shift not found.');
  }
  assertTenantRecordAccess(shift.tenantId);
  if (shift.status !== 'OPEN') {
    throw new Error('This shift is already closed.');
  }

  const countedCash = Math.max(0, Math.round(input.countedCash));
  const txs = Array.isArray(shift.transactionsJson) ? shift.transactionsJson : [];
  const totals = recalcShiftTotals(shift.openingFloat, txs);
  const variance = countedCash - totals.expectedCash;

  const [closed] = await db
    .update(cashierShifts)
    .set({
      ...totals,
      countedCash,
      variance,
      notes: input.notes !== undefined ? input.notes.trim() : shift.notes,
      status: 'CLOSED',
      closedAt: new Date(),
      closedBy: input.actorName,
    })
    .where(
      tenantId !== null
        ? and(eq(cashierShifts.id, shift.id), eq(cashierShifts.tenantId, tenantId))
        : eq(cashierShifts.id, shift.id),
    )
    .returning();

  await appendChainedAuditEvent({
    action: 'CASHIER_SHIFT_CLOSED',
    actorName: input.actorName,
    actorEmail: input.actorEmail,
    details: {
      shiftCode: shift.shiftCode,
      expectedCash: totals.expectedCash,
      countedCash,
      variance,
      mtnMomoTotal: totals.mtnMomoTotal,
      orangeMoneyTotal: totals.orangeMoneyTotal,
      currency: shift.currency,
      message: `Closed Z-Report ${shift.shiftCode}: Expected cash ${totals.expectedCash.toLocaleString()}, Counted ${countedCash.toLocaleString()}, Variance ${variance.toLocaleString()} ${shift.currency}; MTN MoMo ${totals.mtnMomoTotal.toLocaleString()}, Orange Money ${totals.orangeMoneyTotal.toLocaleString()}.`,
    },
  });

  return closed;
}
