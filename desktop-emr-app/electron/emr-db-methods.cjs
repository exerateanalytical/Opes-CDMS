'use strict';
/**
 * OPES EMR Desktop — Extracted EMR Data Methods (ADR-007)
 * Patients & Longitudinal Chart Timeline, Cashier Shifts POS/Z-Reports,
 * Pharmacy Dispensing & Stock, Lab Results / LIS, LAN Ward Alerts, Specialty Records.
 * Isolated from OPES CDMS Desktop (uses separate opes-emr.sqlite).
 */

const crypto = require('crypto');

class EmrMethods {
  // 1. Offline Patient Directory & Longitudinal Chart Timeline
  listOfflinePatients(query = '') {
    const map = this._readJsonMeta('offline_patients_v1', {});
    const q = String(query || '').trim().toLowerCase();
    return Object.values(map)
      .filter((p) => {
        if (!q) return true;
        return (
          String(p.mrn || '').toLowerCase().includes(q) ||
          String(p.fullName || '').toLowerCase().includes(q) ||
          String(p.phone || '').toLowerCase().includes(q) ||
          String(p.bloodGroup || '').toLowerCase().includes(q) ||
          String(p.wardUnit || '').toLowerCase().includes(q)
        );
      })
      .sort((a, b) => String(b.updatedAt || '').localeCompare(String(a.updatedAt || '')));
  }

  upsertOfflinePatient(input = {}, actor = 'offline@local') {
    const fullName = String(input.fullName || '').trim();
    if (!fullName || fullName.length < 2) throw new Error('Patient full name is required.');
    const now = new Date().toISOString();
    const rawMrn = String(input.mrn || '').trim().toUpperCase();
    const mrn = rawMrn || `MRN-${String(Date.now()).slice(-6)}`;
    const map = this._readJsonMeta('offline_patients_v1', {});
    const existing = map[mrn];
    const record = {
      mrn,
      fullName: fullName.slice(0, 140),
      dateOfBirth: String(input.dateOfBirth || input.dob || '').trim().slice(0, 24),
      sex: String(input.sex || 'Unknown').trim().slice(0, 20),
      phone: String(input.phone || '').trim().slice(0, 40),
      bloodGroup: String(input.bloodGroup || '').trim().toUpperCase().slice(0, 12),
      allergies: String(input.allergies || '').trim().slice(0, 300),
      emergencyContact: String(input.emergencyContact || '').trim().slice(0, 160),
      wardUnit: String(input.wardUnit || '').trim().slice(0, 80),
      notes: String(input.notes || '').trim().slice(0, 500),
      createdAt: existing ? existing.createdAt : now,
      updatedAt: now,
    };
    map[mrn] = record;
    this._writeJsonMeta('offline_patients_v1', map);
    this.appendAudit('OFFLINE_PATIENT_UPSERTED', String(actor || 'offline@local'), {mrn, fullName: record.fullName});
    return record;
  }

  getPatientTimeline(mrn) {
    const cleanMrn = String(mrn || '').trim().toUpperCase();
    if (!cleanMrn) return {patient: null, events: []};
    const map = this._readJsonMeta('offline_patients_v1', {});
    const patient = map[cleanMrn] || null;
    const events = [];

    // Clinical forms & saved records
    const docs = this.listLocalDocuments(300) || [];
    for (const d of docs) {
      if (String(d.patient_mrn || '').trim().toUpperCase() === cleanMrn) {
        events.push({
          type: 'DOCUMENT',
          id: d.uid,
          title: d.title || d.template_code,
          subtitle: `${d.template_code} · ${d.department_code || 'GEN'} · ${d.status || 'DRAFT'} (v${d.version_number || 1})`,
          at: d.updated_at || d.created_at || '',
          uid: d.uid,
        });
      }
    }

    // Lab results
    const labs = this.listLabResults('');
    for (const l of labs) {
      if (String(l.patientMrn || '').trim().toUpperCase() === cleanMrn) {
        events.push({
          type: 'LAB',
          id: l.id,
          title: `Lab: ${l.panelName}`,
          subtitle: `${l.orderCode} · ${l.hasCritical ? 'CRITICAL FLAG' : l.hasAbnormal ? 'Abnormal' : 'Normal'} · ${(l.analytes || []).length} analyte(s)`,
          at: l.updatedAt || l.createdAt || '',
        });
      }
    }

    // Pharmacy dispensations
    const disps = this.listPharmacyDispensations(300);
    for (const rx of disps) {
      if (String(rx.patientMrn || '').trim().toUpperCase() === cleanMrn) {
        events.push({
          type: 'PHARMACY',
          id: rx.id,
          title: `Dispensed: ${rx.drugName} × ${rx.quantity}`,
          subtitle: `${rx.dispenseCode} · ${rx.dosage || 'As directed'} · By ${rx.dispensedBy}`,
          at: rx.dispensedAt || '',
        });
      }
    }

    // Cashier receipts / shift transactions
    const {shifts} = this.listCashierShifts();
    for (const sh of shifts) {
      for (const tx of sh.transactions || []) {
        if (String(tx.patientMrn || '').trim().toUpperCase() === cleanMrn) {
          events.push({
            type: 'BILLING',
            id: tx.id,
            title: `Payment (${tx.channel}): ${Number(tx.amount || 0).toLocaleString()} ${sh.currency}`,
            subtitle: `Shift ${sh.shiftCode}${tx.receiptNumber ? ` · Receipt ${tx.receiptNumber}` : ''}${tx.reference ? ` · Ref ${tx.reference}` : ''}`,
            at: tx.recordedAt || '',
          });
        }
      }
    }

    events.sort((a, b) => String(b.at || '').localeCompare(String(a.at || '')));
    return {patient, events};
  }

  // 2. Offline Cashier Shift Closeout, Mobile Money & Daily Z-Report
  _recalcShiftRow(shift) {
    let cashTotal = 0;
    let mtnMomoTotal = 0;
    let mtnMomoCount = 0;
    let orangeMoneyTotal = 0;
    let orangeMoneyCount = 0;
    let cardBankTotal = 0;
    let insuranceTotal = 0;
    let refundsTotal = 0;
    for (const tx of shift.transactions || []) {
      const amt = Math.max(0, Math.round(Number(tx.amount) || 0));
      if (tx.channel === 'CASH') cashTotal += amt;
      else if (tx.channel === 'MTN_MOMO') {
        mtnMomoTotal += amt;
        mtnMomoCount += 1;
      } else if (tx.channel === 'ORANGE_MONEY') {
        orangeMoneyTotal += amt;
        orangeMoneyCount += 1;
      } else if (tx.channel === 'CARD_BANK') cardBankTotal += amt;
      else if (tx.channel === 'INSURANCE') insuranceTotal += amt;
      else if (tx.channel === 'REFUND') refundsTotal += amt;
    }
    const openingFloat = Math.max(0, Math.round(Number(shift.openingFloat) || 0));
    const expectedCash = Math.max(0, openingFloat + cashTotal - refundsTotal);
    return {
      ...shift,
      openingFloat,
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

  listCashierShifts() {
    const rawList = this._readJsonMeta('offline_cashier_shifts_v1', []);
    const shifts = (Array.isArray(rawList) ? rawList : [])
      .map((s) => this._recalcShiftRow(s))
      .sort((a, b) => String(b.openedAt || '').localeCompare(String(a.openedAt || '')));
    const todayPrefix = new Date().toISOString().slice(0, 10);
    const dailySummary = {
      dateIso: todayPrefix,
      currency: (shifts[0] && shifts[0].currency) || 'XAF',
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
    for (const s of shifts) {
      const openedDay = String(s.openedAt || '').slice(0, 10);
      const closedDay = String(s.closedAt || '').slice(0, 10);
      if (openedDay !== todayPrefix && closedDay !== todayPrefix && s.status !== 'OPEN') continue;
      dailySummary.totalCash += s.cashTotal;
      dailySummary.totalMtnMomo += s.mtnMomoTotal;
      dailySummary.mtnMomoCount += s.mtnMomoCount;
      dailySummary.totalOrangeMoney += s.orangeMoneyTotal;
      dailySummary.orangeMoneyCount += s.orangeMoneyCount;
      dailySummary.totalCardBank += s.cardBankTotal;
      dailySummary.totalInsurance += s.insuranceTotal;
      dailySummary.totalRefunds += s.refundsTotal;
      if (s.status === 'OPEN') dailySummary.openShiftsCount += 1;
      else {
        dailySummary.closedShiftsCount += 1;
        dailySummary.totalVariance += Number(s.variance || 0);
      }
    }
    dailySummary.netCollected =
      dailySummary.totalCash +
      dailySummary.totalMtnMomo +
      dailySummary.totalOrangeMoney +
      dailySummary.totalCardBank +
      dailySummary.totalInsurance -
      dailySummary.totalRefunds;
    return {shifts, dailySummary};
  }

  openCashierShift(input = {}, actor = 'offline@local') {
    const list = this._readJsonMeta('offline_cashier_shifts_v1', []);
    const now = new Date();
    const y = now.getUTCFullYear();
    const m = String(now.getUTCMonth() + 1).padStart(2, '0');
    const d = String(now.getUTCDate()).padStart(2, '0');
    const shiftCode = `Z-${y}${m}${d}-${crypto.randomInt(100, 999)}`;
    const shift = this._recalcShiftRow({
      id: `SHF-${crypto.randomBytes(6).toString('hex').toUpperCase()}`,
      shiftCode,
      shiftPeriod: String(input.shiftPeriod || 'MORNING').toUpperCase(),
      registerName: String(input.registerName || 'Main Cashier Desk').trim().slice(0, 100),
      cashierName: String(input.cashierName || actor || 'Cashier').trim().slice(0, 100),
      currency: String(input.currency || 'XAF').trim().toUpperCase().slice(0, 8),
      openingFloat: Math.max(0, Math.round(Number(input.openingFloat) || 0)),
      countedCash: null,
      variance: 0,
      transactions: [],
      notes: String(input.notes || '').trim().slice(0, 400),
      status: 'OPEN',
      openedAt: now.toISOString(),
      closedAt: '',
      closedBy: '',
    });
    list.unshift(shift);
    this._writeJsonMeta('offline_cashier_shifts_v1', list.slice(0, 100));
    this.appendAudit('OFFLINE_CASHIER_SHIFT_OPENED', String(actor || 'offline@local'), {
      shiftCode,
      registerName: shift.registerName,
      openingFloat: shift.openingFloat,
    });
    return shift;
  }

  recordCashierTransaction(shiftId, txInput = {}, actor = 'offline@local') {
    const list = this._readJsonMeta('offline_cashier_shifts_v1', []);
    const idx = list.findIndex((s) => s.id === shiftId);
    if (idx === -1) throw new Error('Cashier shift not found.');
    if (list[idx].status !== 'OPEN') throw new Error('Cannot post transactions to a closed shift.');
    const allowed = new Set(['CASH', 'MTN_MOMO', 'ORANGE_MONEY', 'CARD_BANK', 'INSURANCE', 'REFUND']);
    const channel = String(txInput.channel || 'CASH').toUpperCase();
    if (!allowed.has(channel)) throw new Error('Invalid payment channel.');
    const amount = Math.round(Number(txInput.amount) || 0);
    if (!Number.isFinite(amount) || amount <= 0) throw new Error('Transaction amount must be positive.');
    const tx = {
      id: `TX-${Date.now()}-${crypto.randomBytes(2).toString('hex').toUpperCase()}`,
      channel,
      amount,
      reference: String(txInput.reference || '').trim().slice(0, 80),
      patientName: String(txInput.patientName || '').trim().slice(0, 120),
      patientMrn: String(txInput.patientMrn || '').trim().toUpperCase().slice(0, 48),
      receiptNumber: String(txInput.receiptNumber || '').trim().slice(0, 48),
      note: String(txInput.note || '').trim().slice(0, 200),
      recordedBy: String(actor || 'offline@local'),
      recordedAt: new Date().toISOString(),
    };
    list[idx].transactions = Array.isArray(list[idx].transactions) ? list[idx].transactions : [];
    list[idx].transactions.push(tx);
    list[idx] = this._recalcShiftRow(list[idx]);
    this._writeJsonMeta('offline_cashier_shifts_v1', list);
    this.appendAudit('OFFLINE_CASHIER_TX_RECORDED', String(actor || 'offline@local'), {
      shiftCode: list[idx].shiftCode,
      channel,
      amount,
      reference: tx.reference,
    });
    return list[idx];
  }

  closeCashierShift(shiftId, {countedCash, notes = ''} = {}, actor = 'offline@local') {
    const list = this._readJsonMeta('offline_cashier_shifts_v1', []);
    const idx = list.findIndex((s) => s.id === shiftId);
    if (idx === -1) throw new Error('Cashier shift not found.');
    if (list[idx].status !== 'OPEN') throw new Error('Shift is already closed.');
    const recalc = this._recalcShiftRow(list[idx]);
    const counted = Math.max(0, Math.round(Number(countedCash ?? recalc.expectedCash) || 0));
    recalc.countedCash = counted;
    recalc.variance = counted - recalc.expectedCash;
    recalc.notes = String(notes || recalc.notes || '').trim().slice(0, 500);
    recalc.status = 'CLOSED';
    recalc.closedAt = new Date().toISOString();
    recalc.closedBy = String(actor || 'offline@local');
    list[idx] = recalc;
    this._writeJsonMeta('offline_cashier_shifts_v1', list);
    this.appendAudit('OFFLINE_CASHIER_SHIFT_CLOSED', String(actor || 'offline@local'), {
      shiftCode: recalc.shiftCode,
      expectedCash: recalc.expectedCash,
      countedCash: counted,
      variance: recalc.variance,
    });
    return recalc;
  }

  // 3. Offline Pharmacy Dispensing Queue & Automatic Stock Deduction
  _ensureSeededPharmacyInventory() {
    let items = this._readJsonMeta('offline_pharmacy_inventory_v1', null);
    if (Array.isArray(items) && items.length > 0) return items;
    const now = new Date().toISOString();
    items = [
      {sku: 'AMOX-500', name: 'Amoxicillin 500mg Capsules', form: 'Capsule', unit: 'Caps', qtyOnHand: 240, reorderLevel: 50, unitPrice: 150, batchNo: 'AMX-26A', updatedAt: now},
      {sku: 'ARTEM-80', name: 'Artemether/Lumefantrine 80/480mg', form: 'Tablet', unit: 'Packs', qtyOnHand: 85, reorderLevel: 20, unitPrice: 1800, batchNo: 'ACT-26B', updatedAt: now},
      {sku: 'PARA-500', name: 'Paracetamol 500mg Tablets', form: 'Tablet', unit: 'Tabs', qtyOnHand: 500, reorderLevel: 100, unitPrice: 50, batchNo: 'PCM-26C', updatedAt: now},
      {sku: 'CEFT-1G', name: 'Ceftriaxone 1g IV/IM Vial', form: 'Injection', unit: 'Vials', qtyOnHand: 42, reorderLevel: 15, unitPrice: 2500, batchNo: 'CFT-26A', updatedAt: now},
      {sku: 'METF-500', name: 'Metformin 500mg Tablets', form: 'Tablet', unit: 'Tabs', qtyOnHand: 180, reorderLevel: 40, unitPrice: 100, batchNo: 'MTF-26D', updatedAt: now},
      {sku: 'AMLO-5', name: 'Amlodipine 5mg Tablets', form: 'Tablet', unit: 'Tabs', qtyOnHand: 150, reorderLevel: 30, unitPrice: 120, batchNo: 'AML-26B', updatedAt: now},
      {sku: 'ORS-SACH', name: 'Oral Rehydration Salts (WHO)', form: 'Sachet', unit: 'Sachets', qtyOnHand: 110, reorderLevel: 30, unitPrice: 300, batchNo: 'ORS-26A', updatedAt: now},
      {sku: 'IBUP-400', name: 'Ibuprofen 400mg Tablets', form: 'Tablet', unit: 'Tabs', qtyOnHand: 220, reorderLevel: 50, unitPrice: 75, batchNo: 'IBU-26C', updatedAt: now},
      {sku: 'OMEP-20', name: 'Omeprazole 20mg Capsules', form: 'Capsule', unit: 'Caps', qtyOnHand: 130, reorderLevel: 30, unitPrice: 150, batchNo: 'OMP-26A', updatedAt: now},
      {sku: 'SALB-INH', name: 'Salbutamol 100mcg Inhaler', form: 'Inhaler', unit: 'Units', qtyOnHand: 18, reorderLevel: 8, unitPrice: 3200, batchNo: 'SLB-26A', updatedAt: now},
    ];
    this._writeJsonMeta('offline_pharmacy_inventory_v1', items);
    return items;
  }

  listPharmacyInventory(query = '') {
    const items = this._ensureSeededPharmacyInventory();
    const q = String(query || '').trim().toLowerCase();
    return items
      .filter((it) => {
        if (!q) return true;
        return (
          String(it.sku || '').toLowerCase().includes(q) ||
          String(it.name || '').toLowerCase().includes(q) ||
          String(it.form || '').toLowerCase().includes(q)
        );
      })
      .map((it) => ({
        ...it,
        lowStock: Number(it.qtyOnHand || 0) <= Number(it.reorderLevel || 0),
      }))
      .sort((a, b) => Number(b.lowStock) - Number(a.lowStock) || String(a.name).localeCompare(String(b.name)));
  }

  upsertPharmacyItem(input = {}, actor = 'offline@local') {
    const items = this._ensureSeededPharmacyInventory();
    const name = String(input.name || '').trim();
    if (!name) throw new Error('Medication name is required.');
    const sku = String(input.sku || name.replace(/[^a-zA-Z0-9]/g, '').slice(0, 8)).toUpperCase();
    const now = new Date().toISOString();
    const idx = items.findIndex((it) => it.sku === sku);
    const next = {
      sku,
      name: name.slice(0, 140),
      form: String(input.form || 'Tablet').trim().slice(0, 40),
      unit: String(input.unit || 'Units').trim().slice(0, 24),
      qtyOnHand: Math.max(0, Math.round(Number(input.qtyOnHand) || 0)),
      reorderLevel: Math.max(0, Math.round(Number(input.reorderLevel) || 10)),
      unitPrice: Math.max(0, Math.round(Number(input.unitPrice) || 0)),
      batchNo: String(input.batchNo || '').trim().slice(0, 40),
      updatedAt: now,
    };
    if (idx >= 0) {
      if (input.addStock) {
        next.qtyOnHand = Math.max(0, Number(items[idx].qtyOnHand || 0) + Math.round(Number(input.addStock) || 0));
      }
      items[idx] = {...items[idx], ...next};
    } else {
      items.push(next);
    }
    this._writeJsonMeta('offline_pharmacy_inventory_v1', items);
    this.appendAudit('OFFLINE_PHARMACY_STOCK_UPDATED', String(actor || 'offline@local'), {
      sku,
      qtyOnHand: next.qtyOnHand,
    });
    return {...next, lowStock: next.qtyOnHand <= next.reorderLevel};
  }

  listPharmacyDispensations(limit = 80) {
    const list = this._readJsonMeta('offline_pharmacy_dispensations_v1', []);
    return (Array.isArray(list) ? list : []).slice(0, limit);
  }

  dispensePharmacyPrescription(input = {}, actor = 'offline@local') {
    const items = this._ensureSeededPharmacyInventory();
    const sku = String(input.sku || '').trim().toUpperCase();
    const idx = items.findIndex((it) => it.sku === sku);
    if (idx === -1) throw new Error('Selected medication not found in local formulary.');
    const qty = Math.round(Number(input.quantity) || 0);
    if (!Number.isFinite(qty) || qty <= 0) throw new Error('Dispense quantity must be greater than zero.');
    const currentQty = Number(items[idx].qtyOnHand || 0);
    if (qty > currentQty) {
      throw new Error(`Insufficient stock for ${items[idx].name} (only ${currentQty} ${items[idx].unit} on hand).`);
    }
    const patientName = String(input.patientName || '').trim();
    if (!patientName) throw new Error('Patient name is required to dispense.');
    const now = new Date().toISOString();
    items[idx].qtyOnHand = currentQty - qty;
    items[idx].updatedAt = now;
    this._writeJsonMeta('offline_pharmacy_inventory_v1', items);

    const lowStockTriggered = items[idx].qtyOnHand <= Number(items[idx].reorderLevel || 0);
    const disp = {
      id: `DSP-${crypto.randomBytes(5).toString('hex').toUpperCase()}`,
      dispenseCode: `RX-${String(Date.now()).slice(-6)}`,
      sku: items[idx].sku,
      drugName: items[idx].name,
      unit: items[idx].unit,
      quantity: qty,
      totalCost: qty * Number(items[idx].unitPrice || 0),
      remainingStock: items[idx].qtyOnHand,
      lowStockTriggered,
      patientName: patientName.slice(0, 120),
      patientMrn: String(input.patientMrn || '').trim().toUpperCase().slice(0, 48),
      dosage: String(input.dosage || '1 tab twice daily').trim().slice(0, 160),
      prescriber: String(input.prescriber || '').trim().slice(0, 100),
      dispensedBy: String(actor || 'offline@local'),
      dispensedAt: now,
    };
    const log = this._readJsonMeta('offline_pharmacy_dispensations_v1', []);
    log.unshift(disp);
    this._writeJsonMeta('offline_pharmacy_dispensations_v1', log.slice(0, 300));
    this.appendAudit('OFFLINE_PHARMACY_DISPENSED', String(actor || 'offline@local'), {
      dispenseCode: disp.dispenseCode,
      sku: disp.sku,
      quantity: qty,
      remainingStock: disp.remainingStock,
    });
    return {dispensation: disp, item: {...items[idx], lowStock: lowStockTriggered}};
  }

  // 4. Offline Lab Result Entry with Automatic Reference-Range Flags
  evaluateLabAnalyteFlag(rawValue, refLow, refHigh, critLow, critHigh) {
    const str = String(rawValue ?? '').trim();
    if (!str) return 'PENDING';
    const num = Number(str.replace(/,/g, ''));
    if (!Number.isFinite(num)) {
      if (/\b(positive|reactive|detected|abnormal|critical)\b/i.test(str) && !/\b(non[\s-]?reactive|negative|not\s+detected)\b/i.test(str)) {
        return 'ABNORMAL';
      }
      return 'NORMAL';
    }
    const cLow = critLow !== '' && critLow !== null && critLow !== undefined ? Number(critLow) : NaN;
    const cHigh = critHigh !== '' && critHigh !== null && critHigh !== undefined ? Number(critHigh) : NaN;
    const rLow = refLow !== '' && refLow !== null && refLow !== undefined ? Number(refLow) : NaN;
    const rHigh = refHigh !== '' && refHigh !== null && refHigh !== undefined ? Number(refHigh) : NaN;
    if (Number.isFinite(cLow) && num <= cLow) return 'CRITICAL_LOW';
    if (Number.isFinite(cHigh) && num >= cHigh) return 'CRITICAL_HIGH';
    if (Number.isFinite(rLow) && num < rLow) return 'LOW';
    if (Number.isFinite(rHigh) && num > rHigh) return 'HIGH';
    return 'NORMAL';
  }

  listLabResults(query = '') {
    const list = this._readJsonMeta('offline_lab_results_v1', []);
    const q = String(query || '').trim().toLowerCase();
    return (Array.isArray(list) ? list : [])
      .filter((r) => {
        if (!q) return true;
        return (
          String(r.orderCode || '').toLowerCase().includes(q) ||
          String(r.patientName || '').toLowerCase().includes(q) ||
          String(r.patientMrn || '').toLowerCase().includes(q) ||
          String(r.panelName || '').toLowerCase().includes(q)
        );
      })
      .sort((a, b) => String(b.updatedAt || '').localeCompare(String(a.updatedAt || '')));
  }

  saveLabResult(input = {}, actor = 'offline@local') {
    const patientName = String(input.patientName || '').trim();
    const panelName = String(input.panelName || '').trim();
    if (!patientName || !panelName) throw new Error('Patient name and Lab Panel name are required.');
    const list = this._readJsonMeta('offline_lab_results_v1', []);
    const now = new Date().toISOString();
    const id = input.id || `LAB-${crypto.randomBytes(5).toString('hex').toUpperCase()}`;
    const rawAnalytes = Array.isArray(input.analytes) ? input.analytes : [];
    const analytes = rawAnalytes
      .filter((a) => a && String(a.name || '').trim())
      .map((a) => {
        const flag = this.evaluateLabAnalyteFlag(a.value, a.refLow, a.refHigh, a.critLow, a.critHigh);
        return {
          name: String(a.name).trim().slice(0, 100),
          value: String(a.value ?? '').trim().slice(0, 48),
          unit: String(a.unit || '').trim().slice(0, 32),
          refLow: a.refLow !== undefined && a.refLow !== null ? String(a.refLow).trim() : '',
          refHigh: a.refHigh !== undefined && a.refHigh !== null ? String(a.refHigh).trim() : '',
          critLow: a.critLow !== undefined && a.critLow !== null ? String(a.critLow).trim() : '',
          critHigh: a.critHigh !== undefined && a.critHigh !== null ? String(a.critHigh).trim() : '',
          flag,
        };
      });
    const hasCritical = analytes.some((a) => a.flag === 'CRITICAL_LOW' || a.flag === 'CRITICAL_HIGH');
    const hasAbnormal = hasCritical || analytes.some((a) => a.flag === 'LOW' || a.flag === 'HIGH' || a.flag === 'ABNORMAL');

    const idx = list.findIndex((r) => r.id === id);
    const record = {
      id,
      orderCode: (idx >= 0 && list[idx].orderCode) || String(input.orderCode || `LAB-${String(Date.now()).slice(-6)}`),
      patientName: patientName.slice(0, 140),
      patientMrn: String(input.patientMrn || '').trim().toUpperCase().slice(0, 48),
      panelName: panelName.slice(0, 140),
      specimenType: String(input.specimenType || 'Whole Blood').trim().slice(0, 60),
      orderedBy: String(input.orderedBy || '').trim().slice(0, 100),
      verifiedBy: String(input.verifiedBy || actor || 'Lab Scientist').trim().slice(0, 100),
      status: String(input.status || (analytes.length ? 'VERIFIED' : 'PENDING')).toUpperCase(),
      notes: String(input.notes || '').trim().slice(0, 500),
      analytes,
      hasCritical,
      hasAbnormal,
      createdAt: idx >= 0 ? list[idx].createdAt : now,
      updatedAt: now,
    };
    if (idx >= 0) list[idx] = record;
    else list.unshift(record);
    this._writeJsonMeta('offline_lab_results_v1', list.slice(0, 250));
    this.appendAudit('OFFLINE_LAB_RESULT_SAVED', String(actor || 'offline@local'), {
      orderCode: record.orderCode,
      panelName: record.panelName,
      hasCritical,
      hasAbnormal,
    });
    return record;
  }

  // 5. LAN Real-Time Instant Messaging & Urgent Ward Alerts
  listLanMessages(channel = 'ALL', limit = 120) {
    const list = this._readJsonMeta('offline_lan_messages_v1', []);
    const cleanCh = String(channel || 'ALL').toUpperCase();
    return (Array.isArray(list) ? list : [])
      .filter((m) => cleanCh === 'ALL' || String(m.channel || 'ALL_WARDS').toUpperCase() === cleanCh)
      .slice(0, limit);
  }

  saveLanMessage(input = {}) {
    const text = String(input.text || '').trim();
    if (!text) throw new Error('Message text is required.');
    const list = this._readJsonMeta('offline_lan_messages_v1', []);
    const id = String(input.id || `MSG-${Date.now()}-${crypto.randomBytes(3).toString('hex').toUpperCase()}`);
    const existing = list.find((m) => m.id === id);
    if (existing) return existing;
    const priority = ['NORMAL', 'URGENT', 'STAT'].includes(String(input.priority || 'NORMAL').toUpperCase())
      ? String(input.priority).toUpperCase()
      : 'NORMAL';
    const msg = {
      id,
      channel: String(input.channel || 'ALL_WARDS').toUpperCase().slice(0, 40),
      priority,
      text: text.slice(0, 800),
      senderName: String(input.senderName || 'Staff').slice(0, 100),
      senderRole: String(input.senderRole || 'STAFF').slice(0, 40),
      senderComputer: String(input.senderComputer || '').slice(0, 100),
      patientMrn: String(input.patientMrn || '').trim().toUpperCase().slice(0, 48),
      acknowledgedBy: String(input.acknowledgedBy || ''),
      acknowledgedAt: String(input.acknowledgedAt || ''),
      createdAt: String(input.createdAt || new Date().toISOString()),
    };
    list.unshift(msg);
    this._writeJsonMeta('offline_lan_messages_v1', list.slice(0, 300));
    this.appendAudit(priority === 'NORMAL' ? 'LAN_CHAT_MESSAGE' : 'LAN_URGENT_WARD_ALERT', msg.senderName, {
      id: msg.id,
      channel: msg.channel,
      priority: msg.priority,
    });
    return msg;
  }

  acknowledgeLanMessage(id, actor = 'offline@local') {
    const list = this._readJsonMeta('offline_lan_messages_v1', []);
    const idx = list.findIndex((m) => m.id === id);
    if (idx === -1) throw new Error('Message not found.');
    list[idx].acknowledgedBy = String(actor || 'Staff');
    list[idx].acknowledgedAt = new Date().toISOString();
    this._writeJsonMeta('offline_lan_messages_v1', list);
    return list[idx];
  }

  // ─── v1.3.0 Local Duplicate Patient Detection & Bidirectional Ops Sync ─────
  _phoneticSoundex(raw) {
    const clean = String(raw || '').toUpperCase().replace(/[^A-Z]/g, '');
    if (!clean) return '';
    const map = {
      B: '1', F: '1', P: '1', V: '1',
      C: '2', G: '2', J: '2', K: '2', Q: '2', S: '2', X: '2', Z: '2',
      D: '3', T: '3',
      L: '4',
      M: '5', N: '5',
      R: '6',
    };
    let out = clean[0];
    let prev = map[clean[0]] || '';
    for (let i = 1; i < clean.length && out.length < 4; i += 1) {
      const code = map[clean[i]] || '';
      if (code && code !== prev) out += code;
      prev = code;
    }
    return out.padEnd(4, '0');
  }

  findLocalDuplicatePatients(input = {}) {
    const mrn = String(input.mrn || '').trim().toUpperCase();
    const fullName = String(input.fullName || '').trim().toLowerCase();
    const nameTokens = fullName.split(/\s+/).filter((t) => t.length >= 2);
    const firstSdx = nameTokens[0] ? this._phoneticSoundex(nameTokens[0]) : '';
    const lastSdx = nameTokens.length > 1 ? this._phoneticSoundex(nameTokens[nameTokens.length - 1]) : firstSdx;
    const dob = String(input.dateOfBirth || input.dob || '').trim();
    const phoneDigits = String(input.phone || '').replace(/\D+/g, '');

    if (!mrn && nameTokens.length === 0 && phoneDigits.length < 7) return [];

    const map = this._readJsonMeta('offline_patients_v1', {});
    const matches = [];
    for (const p of Object.values(map)) {
      let score = 0;
      const reasons = [];

      const pMrn = String(p.mrn || '').trim().toUpperCase();
      if (mrn && pMrn === mrn) {
        score += 100;
        reasons.push('Exact MRN match');
      }

      const pPhoneDigits = String(p.phone || '').replace(/\D+/g, '');
      if (phoneDigits.length >= 7 && pPhoneDigits.length >= 7) {
        if (phoneDigits === pPhoneDigits || pPhoneDigits.endsWith(phoneDigits.slice(-8))) {
          score += 50;
          reasons.push('Matching phone number');
        }
      }

      const pName = String(p.fullName || '').trim().toLowerCase();
      if (fullName && pName === fullName) {
        score += 65;
        reasons.push('Exact name match');
      } else if (nameTokens.length > 0 && pName) {
        const pTokens = pName.split(/\s+/).filter((t) => t.length >= 2);
        const pFirstSdx = pTokens[0] ? this._phoneticSoundex(pTokens[0]) : '';
        const pLastSdx = pTokens.length > 1 ? this._phoneticSoundex(pTokens[pTokens.length - 1]) : pFirstSdx;
        if (
          (firstSdx && firstSdx === pFirstSdx && lastSdx && lastSdx === pLastSdx) ||
          (firstSdx && firstSdx === pLastSdx && lastSdx && lastSdx === pFirstSdx)
        ) {
          score += 40;
          reasons.push('Similar phonetic name');
        }
      }

      const pDob = String(p.dateOfBirth || '').trim();
      if (dob && pDob && dob === pDob) {
        score += 30;
        reasons.push('Same date of birth');
      }

      if (score >= 45) {
        matches.push({
          mrn: p.mrn,
          fullName: p.fullName,
          dateOfBirth: p.dateOfBirth || '',
          phone: p.phone || '',
          score: Math.min(100, score),
          reasons,
        });
      }
    }

    return matches
      .sort((a, b) => b.score - a.score || String(a.fullName).localeCompare(String(b.fullName)))
      .slice(0, 5);
  }

  getOpsSyncConflicts() {
    const list = this._readJsonMeta('ops_sync_conflicts_v1', []);
    return Array.isArray(list) ? list : [];
  }

  applyOpsSyncServerDelta(serverDelta = {}, conflicts = [], actor = 'cloud-sync@opescdms.com') {
    const safeConflicts = Array.isArray(conflicts) ? conflicts : [];
    const conflictKeys = new Set(
      safeConflicts
        .filter((c) => c && c.entityType && c.key)
        .map((c) => `${String(c.entityType).toUpperCase()}:${String(c.key).toUpperCase()}`),
    );
    const applied = {patients: 0, shifts: 0, pharmacy: 0, labs: 0};
    const now = new Date().toISOString();

    // Patients
    if (Array.isArray(serverDelta.patients) && serverDelta.patients.length > 0) {
      const map = this._readJsonMeta('offline_patients_v1', {});
      for (const sp of serverDelta.patients) {
        const mrn = String(sp && sp.mrn || '').trim().toUpperCase();
        if (!mrn || conflictKeys.has(`PATIENT:${mrn}`)) continue;
        const existing = map[mrn];
        map[mrn] = {
          mrn,
          fullName: String(sp.fullName || (existing && existing.fullName) || mrn).trim().slice(0, 140),
          dateOfBirth: String(sp.dateOfBirth || sp.dob || (existing && existing.dateOfBirth) || '').trim().slice(0, 24),
          sex: String(sp.sex || (existing && existing.sex) || 'Unknown').trim().slice(0, 20),
          phone: String(sp.phone !== undefined ? sp.phone : (existing && existing.phone) || '').trim().slice(0, 40),
          bloodGroup: String(sp.bloodGroup !== undefined ? sp.bloodGroup : (existing && existing.bloodGroup) || '')
            .trim()
            .toUpperCase()
            .slice(0, 12),
          allergies: String(sp.allergies !== undefined ? sp.allergies : (existing && existing.allergies) || '')
            .trim()
            .slice(0, 300),
          emergencyContact: String(
            sp.emergencyContact !== undefined ? sp.emergencyContact : (existing && existing.emergencyContact) || '',
          )
            .trim()
            .slice(0, 160),
          wardUnit: String(sp.wardUnit !== undefined ? sp.wardUnit : (existing && existing.wardUnit) || '')
            .trim()
            .slice(0, 80),
          notes: String(sp.notes !== undefined ? sp.notes : (existing && existing.notes) || '').trim().slice(0, 500),
          createdAt: (existing && existing.createdAt) || sp.createdAt || now,
          updatedAt: String(sp.updatedAt || now),
        };
        applied.patients += 1;
      }
      this._writeJsonMeta('offline_patients_v1', map);
    }

    // Pharmacy Inventory
    if (Array.isArray(serverDelta.pharmacyInventory) && serverDelta.pharmacyInventory.length > 0) {
      const items = this._ensureSeededPharmacyInventory();
      for (const si of serverDelta.pharmacyInventory) {
        const sku = String(si && si.sku || '').trim().toUpperCase();
        if (!sku || conflictKeys.has(`PHARMACY:${sku}`)) continue;
        const idx = items.findIndex((it) => String(it.sku || '').toUpperCase() === sku);
        const existing = idx >= 0 ? items[idx] : null;
        const nextItem = {
          sku,
          name: String(si.name || (existing && existing.name) || sku).trim().slice(0, 140),
          form: String(si.form || (existing && existing.form) || 'Tablet').trim().slice(0, 40),
          unit: String(si.unit || (existing && existing.unit) || 'Units').trim().slice(0, 24),
          qtyOnHand: Math.max(0, Math.round(Number(si.qtyOnHand !== undefined ? si.qtyOnHand : (existing && existing.qtyOnHand) || 0))),
          reorderLevel: Math.max(
            0,
            Math.round(Number(si.reorderLevel !== undefined ? si.reorderLevel : (existing && existing.reorderLevel) || 10)),
          ),
          unitPrice: Math.max(
            0,
            Math.round(Number(si.unitPrice !== undefined ? si.unitPrice : (existing && existing.unitPrice) || 0)),
          ),
          batchNo: String(si.batchNo !== undefined ? si.batchNo : (existing && existing.batchNo) || '').trim().slice(0, 40),
          updatedAt: String(si.updatedAt || now),
        };
        if (idx >= 0) items[idx] = {...existing, ...nextItem};
        else items.push(nextItem);
        applied.pharmacy += 1;
      }
      this._writeJsonMeta('offline_pharmacy_inventory_v1', items);
    }

    // Lab Results
    if (Array.isArray(serverDelta.labResults) && serverDelta.labResults.length > 0) {
      const list = this._readJsonMeta('offline_lab_results_v1', []);
      for (const sl of serverDelta.labResults) {
        const orderCode = String(sl && sl.orderCode || '').trim().toUpperCase();
        if (!orderCode) continue;
        const idx = list.findIndex((l) => String(l.orderCode || '').toUpperCase() === orderCode);
        const existing = idx >= 0 ? list[idx] : null;
        const record = {
          id: (existing && existing.id) || `LAB-${orderCode}`,
          orderCode,
          patientName: String(sl.patientName || (existing && existing.patientName) || 'Patient').trim().slice(0, 140),
          patientMrn: String(sl.patientMrn || (existing && existing.patientMrn) || '').trim().toUpperCase().slice(0, 48),
          panelName: String(sl.panelName || (existing && existing.panelName) || 'Lab Panel').trim().slice(0, 140),
          specimenType: String(sl.specimenType || (existing && existing.specimenType) || 'Whole Blood').trim().slice(0, 60),
          orderedBy: String(sl.orderedBy || (existing && existing.orderedBy) || '').trim().slice(0, 100),
          verifiedBy: String(sl.verifiedBy || (existing && existing.verifiedBy) || 'Web Server').trim().slice(0, 100),
          status: String(sl.status || (existing && existing.status) || 'VERIFIED').toUpperCase(),
          notes: String(sl.summary || sl.notes || (existing && existing.notes) || '').trim().slice(0, 500),
          analytes: Array.isArray(existing && existing.analytes) ? existing.analytes : [],
          hasCritical: Boolean(sl.hasCritical || (existing && existing.hasCritical)),
          hasAbnormal: Boolean(sl.hasAbnormal || (existing && existing.hasAbnormal)),
          createdAt: (existing && existing.createdAt) || sl.createdAt || now,
          updatedAt: String(sl.updatedAt || now),
        };
        if (idx >= 0) list[idx] = record;
        else list.unshift(record);
        applied.labs += 1;
      }
      this._writeJsonMeta('offline_lab_results_v1', list.slice(0, 250));
    }

    // Cashier Shifts
    if (Array.isArray(serverDelta.cashierShifts) && serverDelta.cashierShifts.length > 0) {
      const list = this._readJsonMeta('offline_cashier_shifts_v1', []);
      for (const ss of serverDelta.cashierShifts) {
        const shiftCode = String(ss && ss.shiftCode || '').trim();
        if (!shiftCode) continue;
        const idx = list.findIndex((s) => String(s.shiftCode || '') === shiftCode);
        const existing = idx >= 0 ? list[idx] : null;
        const txs = Array.isArray(ss.transactions)
          ? ss.transactions
          : existing && Array.isArray(existing.transactions)
            ? existing.transactions
            : [];
        const merged = this._recalcShiftRow({
          id: (existing && existing.id) || `SHF-${crypto.randomBytes(6).toString('hex').toUpperCase()}`,
          shiftCode,
          shiftPeriod: String(ss.shiftPeriod || (existing && existing.shiftPeriod) || 'MORNING').toUpperCase(),
          registerName: String(ss.registerName || (existing && existing.registerName) || 'Main Cashier Desk').trim().slice(0, 100),
          cashierName: String(ss.cashierName || (existing && existing.cashierName) || 'Cashier').trim().slice(0, 100),
          currency: String(ss.currency || (existing && existing.currency) || 'XAF').trim().toUpperCase().slice(0, 8),
          openingFloat: Math.max(0, Math.round(Number(ss.openingFloat !== undefined ? ss.openingFloat : (existing && existing.openingFloat) || 0))),
          countedCash:
            ss.countedCash !== null && ss.countedCash !== undefined
              ? Math.round(Number(ss.countedCash))
              : existing
                ? existing.countedCash
                : null,
          variance: Math.round(Number(ss.variance !== undefined ? ss.variance : (existing && existing.variance) || 0)),
          transactions: txs,
          notes: String(ss.notes !== undefined ? ss.notes : (existing && existing.notes) || '').trim().slice(0, 400),
          status: String(ss.status || (existing && existing.status) || 'OPEN').toUpperCase() === 'CLOSED' ? 'CLOSED' : 'OPEN',
          openedAt: String(ss.openedAt || (existing && existing.openedAt) || now),
          closedAt: String(ss.closedAt || (existing && existing.closedAt) || ''),
          closedBy: String(ss.closedBy || (existing && existing.closedBy) || ''),
        });
        if (idx >= 0) list[idx] = merged;
        else list.unshift(merged);
        applied.shifts += 1;
      }
      this._writeJsonMeta('offline_cashier_shifts_v1', list.slice(0, 100));
    }

    this._writeJsonMeta('ops_sync_conflicts_v1', safeConflicts);
    this.appendAudit('DESKTOP_OPS_CLOUD_SYNC_MERGED', String(actor || 'cloud-sync@opescdms.com'), {
      applied,
      conflictCount: safeConflicts.length,
    });
    return {applied, conflictCount: safeConflicts.length, conflicts: safeConflicts};
  }

  // v1.6.0 Offline Specialty & Diagnostics Parity (OR, Blood, Maternity, Peds, Biomed, Roster, Civil Registry, RIS, Referrals)
  listSpecialtyRecords(domain = 'ALL') {
    const allowed = new Set([
      'OR_CASE',
      'BLOOD_UNIT',
      'PARTOGRAPH',
      'PEDIATRICS',
      'BIOMED_ASSET',
      'ROSTER_SHIFT',
      'CREDENTIAL',
      'CIVIL_CERT',
      'RADIOLOGY',
      'REFERRAL',
      'MORTUARY',
    ]);
    const all = this._readJsonMeta('offline_specialty_records_v1', []);
    const safe = Array.isArray(all) ? all : [];
    const key = String(domain || 'ALL').toUpperCase();
    if (key === 'ALL' || !allowed.has(key)) return safe;
    return safe.filter((r) => String(r.domain || '').toUpperCase() === key);
  }

  upsertSpecialtyRecord(domain, payload = {}, actor = 'offline@local') {
    const key = String(domain || 'OR_CASE').toUpperCase();
    const list = this._readJsonMeta('offline_specialty_records_v1', []);
    const safe = Array.isArray(list) ? list : [];
    const now = new Date().toISOString();
    const id = String(payload.id || `${key}-${Date.now()}-${crypto.randomBytes(2).toString('hex').toUpperCase()}`);
    const idx = safe.findIndex((r) => r.id === id);
    const next = {
      ...(idx >= 0 ? safe[idx] : {}),
      ...payload,
      id,
      domain: key,
      updatedBy: String(actor || 'offline@local'),
      updatedAt: now,
      createdAt: idx >= 0 ? safe[idx].createdAt : now,
    };
    if (idx >= 0) safe[idx] = next;
    else safe.unshift(next);
    this._writeJsonMeta('offline_specialty_records_v1', safe.slice(0, 600));
    this.appendAudit('OFFLINE_SPECIALTY_SAVED', String(actor || 'offline@local'), {domain: key, id});
    return next;
  }
}

function attachEmrMethods(proto) {
  for (const name of Object.getOwnPropertyNames(EmrMethods.prototype)) {
    if (name === 'constructor') continue;
    const desc = Object.getOwnPropertyDescriptor(EmrMethods.prototype, name);
    if (desc) Object.defineProperty(proto, name, desc);
  }
}

module.exports = {attachEmrMethods};
