/**
 * HTTPS delta sync client for OPES CDMS Desktop.
 * Synchronizes local offline SQLite records bidirectionally with https://opescdms.com
 * (or any custom HTTPS endpoint configured by the hospital).
 */
async function performAccountSync({syncEndpoint, bearerToken, localDb, deviceId}) {
  const baseUrl = String(syncEndpoint || 'https://opescdms.com').replace(/\/+$/, '');
  if (!/^https:\/\//i.test(baseUrl) && !/^http:\/\/(localhost|127\.0\.0\.1)(:\d+)?$/i.test(baseUrl)) {
    throw new Error('Sync endpoint must use HTTPS (or localhost for local development).');
  }
  if (!bearerToken) {
    throw new Error('Sign in to your opescdms.com account before syncing.');
  }

  const headers = {
    'Content-Type': 'application/json',
    Authorization: `Bearer ${bearerToken}`,
  };

  // 1. Push pending offline documents
  const pending = localDb.getPendingSyncDocuments();
  let pushResult = {accepted: [], conflicts: []};
  if (pending.length > 0) {
    const pushRes = await fetch(`${baseUrl}/api/v1/desktop/sync/push`, {
      method: 'POST',
      headers,
      body: JSON.stringify({
        deviceId: deviceId || 'opes-desktop-v1',
        documents: pending,
      }),
    });
    if (!pushRes.ok) {
      const errBody = await pushRes.json().catch(() => ({}));
      throw new Error(errBody.error || `Sync push failed (HTTP ${pushRes.status}).`);
    }
    pushResult = await pushRes.json();
    if (Array.isArray(pushResult.accepted) && pushResult.accepted.length > 0) {
      localDb.markDocumentsSynced(pushResult.accepted);
    }
    if (
      Array.isArray(pushResult.conflicts) &&
      pushResult.conflicts.length > 0 &&
      typeof localDb.markDocumentsConflict === 'function'
    ) {
      localDb.markDocumentsConflict(pushResult.conflicts);
    }
  }

  // 2. Pull remote updates since last sync cursor and persist into local SQLite
  const lastSyncAt = localDb.getMeta('last_sync_at') || '';
  const pullUrl = lastSyncAt
    ? `${baseUrl}/api/v1/desktop/sync/pull?since=${encodeURIComponent(lastSyncAt)}`
    : `${baseUrl}/api/v1/desktop/sync/pull`;
  const pullRes = await fetch(pullUrl, {method: 'GET', headers});
  if (!pullRes.ok) {
    const errBody = await pullRes.json().catch(() => ({}));
    throw new Error(errBody.error || `Sync pull failed (HTTP ${pullRes.status}).`);
  }
  const pullData = await pullRes.json();

  let pulledApplied = {accepted: [], conflicts: []};
  if (Array.isArray(pullData.documents) && pullData.documents.length > 0) {
    pulledApplied = localDb.applyRemotePeerDocuments(pullData.documents, 'SYNCED');
  }

  let appliedTemplateCount = 0;
  if (Array.isArray(pullData.templates) && pullData.templates.length > 0) {
    const fullTemplates = pullData.templates.filter(
      (t) => t && t.code && t.schemaJson && typeof t.schemaJson === 'object',
    );
    if (fullTemplates.length > 0 && typeof localDb.upsertCatalogDelta === 'function') {
      const deltaRes = localDb.upsertCatalogDelta([], fullTemplates);
      appliedTemplateCount = deltaRes.templates || fullTemplates.length;
    } else {
      appliedTemplateCount = pullData.templates.length;
    }
  }

  const sharedPulledCount = Array.isArray(pullData.documents)
    ? pullData.documents.filter((d) => d && d.isSharedWithMe).length
    : 0;

  if (pullData.serverTime) {
    localDb.setMeta('last_sync_at', pullData.serverTime);
  }
  localDb.appendAudit('ACCOUNT_SYNC_COMPLETED', 'desktop-user', {
    endpoint: baseUrl,
    pushed: (pushResult.accepted || []).length,
    pushConflicts: (pushResult.conflicts || []).length,
    pulledDocs: pulledApplied.accepted.length,
    sharedPulled: sharedPulledCount,
    pulledTemplates: appliedTemplateCount,
    pullConflicts: pulledApplied.conflicts.length,
  });

  return {
    syncEndpoint: baseUrl,
    serverTime: pullData.serverTime || new Date().toISOString(),
    pushedCount: (pushResult.accepted || []).length,
    conflictCount: (pushResult.conflicts || []).length + pulledApplied.conflicts.length,
    conflicts: [...(pushResult.conflicts || []), ...pulledApplied.conflicts],
    pulledDocumentCount: pulledApplied.accepted.length,
    sharedPulledCount,
    pulledTemplateCount: appliedTemplateCount,
  };
}

/**
 * Bidirectional v1.3.0 clinical operations sync (Patients, Cashier Shifts, Pharmacy Stock, Lab Results)
 * with explicit KEEP_LOCAL / ACCEPT_SERVER conflict resolution.
 */
async function performOpsSync({syncEndpoint, bearerToken, localDb, deviceId, resolutions = []}) {
  const baseUrl = String(syncEndpoint || 'https://opescdms.com').replace(/\/+$/, '');
  if (!/^https:\/\//i.test(baseUrl) && !/^http:\/\/(localhost|127\.0\.0\.1)(:\d+)?$/i.test(baseUrl)) {
    throw new Error('Sync endpoint must use HTTPS (or localhost for local development).');
  }
  if (!bearerToken) {
    throw new Error('Sign in to your opescdms.com account before syncing clinical operations.');
  }

  const lastSyncAt = localDb.getMeta('last_ops_sync_at') || '';
  const patients = (localDb.listOfflinePatients('') || []).slice(0, 200).map((p) => ({
    mrn: String(p.mrn || '').trim().toUpperCase(),
    fullName: String(p.fullName || '').trim(),
    dob: String(p.dateOfBirth || '').trim(),
    sex: String(p.sex || '').trim(),
    phone: String(p.phone || '').trim(),
    bloodGroup: String(p.bloodGroup || '').trim(),
    allergies: String(p.allergies || '').trim(),
    notes: String(p.notes || '').trim(),
    updatedAt: String(p.updatedAt || new Date().toISOString()),
  }));

  const shiftsObj = localDb.listCashierShifts() || {shifts: []};
  const cashierShifts = (Array.isArray(shiftsObj.shifts) ? shiftsObj.shifts : []).slice(0, 60).map((s) => ({
    shiftCode: String(s.shiftCode || '').trim(),
    shiftPeriod: String(s.shiftPeriod || 'MORNING'),
    registerName: String(s.registerName || 'Main Cashier Desk'),
    cashierName: String(s.cashierName || 'Cashier'),
    currency: String(s.currency || 'XAF'),
    openingFloat: Math.max(0, Number(s.openingFloat) || 0),
    cashTotal: Math.max(0, Number(s.cashTotal) || 0),
    mtnMomoTotal: Math.max(0, Number(s.mtnMomoTotal) || 0),
    mtnMomoCount: Math.max(0, Math.round(Number(s.mtnMomoCount) || 0)),
    orangeMoneyTotal: Math.max(0, Number(s.orangeMoneyTotal) || 0),
    orangeMoneyCount: Math.max(0, Math.round(Number(s.orangeMoneyCount) || 0)),
    cardBankTotal: Math.max(0, Number(s.cardBankTotal) || 0),
    insuranceTotal: Math.max(0, Number(s.insuranceTotal) || 0),
    refundsTotal: Math.max(0, Number(s.refundsTotal) || 0),
    expectedCash: Math.max(0, Number(s.expectedCash) || 0),
    countedCash: s.countedCash !== null && s.countedCash !== undefined ? Number(s.countedCash) : null,
    variance: Number(s.variance) || 0,
    status: String(s.status || 'OPEN').toUpperCase() === 'CLOSED' ? 'CLOSED' : 'OPEN',
    notes: String(s.notes || ''),
    openedAt: String(s.openedAt || ''),
    closedAt: String(s.closedAt || ''),
    closedBy: String(s.closedBy || ''),
    transactions: Array.isArray(s.transactions) ? s.transactions.slice(0, 300) : [],
  }));

  const pharmacyInventory = (localDb.listPharmacyInventory('') || []).slice(0, 200).map((it) => ({
    sku: String(it.sku || '').trim().toUpperCase(),
    name: String(it.name || '').trim(),
    form: String(it.form || ''),
    unit: String(it.unit || 'Units'),
    qtyOnHand: Math.max(0, Math.round(Number(it.qtyOnHand) || 0)),
    reorderLevel: Math.max(0, Math.round(Number(it.reorderLevel) || 0)),
    batchNo: String(it.batchNo || ''),
    updatedAt: String(it.updatedAt || new Date().toISOString()),
  }));

  const labResults = (localDb.listLabResults('') || []).slice(0, 150).map((l) => {
    const analyteSummary = Array.isArray(l.analytes) && l.analytes.length > 0
      ? l.analytes
          .map((a) => `${a.name}: ${a.value}${a.unit ? ` ${a.unit}` : ''}${a.flag && a.flag !== 'NORMAL' ? ` [${a.flag}]` : ''}`)
          .join('; ')
      : '';
    return {
      orderCode: String(l.orderCode || '').trim(),
      patientMrn: String(l.patientMrn || '').trim().toUpperCase(),
      patientName: String(l.patientName || 'Patient').trim(),
      panelName: String(l.panelName || 'Lab Panel').trim(),
      specimenType: String(l.specimenType || ''),
      status: String(l.status || 'PENDING'),
      hasCritical: Boolean(l.hasCritical),
      summary: String(l.notes || analyteSummary || '').slice(0, 1000),
      updatedAt: String(l.updatedAt || new Date().toISOString()),
    };
  });

  const safeResolutions = Array.isArray(resolutions)
    ? resolutions
        .filter(
          (r) =>
            r &&
            (r.entityType === 'PATIENT' || r.entityType === 'PHARMACY') &&
            r.key &&
            (r.choice === 'KEEP_LOCAL' || r.choice === 'ACCEPT_SERVER'),
        )
        .slice(0, 100)
    : [];

  const res = await fetch(`${baseUrl}/api/v1/desktop/sync/ops`, {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      Authorization: `Bearer ${bearerToken}`,
    },
    body: JSON.stringify({
      deviceId: deviceId || 'opes-desktop-v1',
      lastSyncAt,
      patients,
      cashierShifts,
      pharmacyInventory,
      labResults,
      resolutions: safeResolutions,
    }),
  });

  if (!res.ok) {
    const errBody = await res.json().catch(() => ({}));
    throw new Error(errBody.error || `Clinical operations sync failed (HTTP ${res.status}).`);
  }

  const data = await res.json();
  const merged = localDb.applyOpsSyncServerDelta(data.serverDelta || {}, data.conflicts || [], 'cloud-sync@opescdms.com');
  if (data.serverTime) {
    localDb.setMeta('last_ops_sync_at', data.serverTime);
  }

  return {
    ok: true,
    syncEndpoint: baseUrl,
    serverTime: data.serverTime || new Date().toISOString(),
    pushed: data.pushed || {patients: 0, shifts: 0, pharmacy: 0, labs: 0},
    applied: merged.applied,
    conflictCount: merged.conflictCount,
    conflicts: merged.conflicts,
  };
}

module.exports = {performAccountSync, performOpsSync};
