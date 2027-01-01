'use strict';

/**
 * OPES EMR Desktop — Extracted IPC Handlers (ADR-007)
 * Hosted exclusively inside desktop-emr-app/, never in OPES CDMS Desktop.
 */
function registerEmrIpcHandlers({ipcMain, emrDb, os, getActiveActorId, getActiveActorRole, getActiveFullName, lanPeer}) {
  ipcMain.handle('opes:patients-list', (_evt, query = '') => emrDb.listOfflinePatients(query));
  ipcMain.handle('opes:patients-duplicates', (_evt, payload = {}) =>
    emrDb.findLocalDuplicatePatients(payload || {}),
  );
  ipcMain.handle('opes:patients-upsert', (_evt, payload = {}) =>
    emrDb.upsertOfflinePatient(payload, getActiveActorId()),
  );
  ipcMain.handle('opes:patients-timeline', (_evt, mrn) => emrDb.getPatientTimeline(mrn));
  ipcMain.handle('opes:list-ops-conflicts', () => emrDb.getOpsSyncConflicts());

  ipcMain.handle('opes:cashier-shifts-list', () => emrDb.listCashierShifts());
  ipcMain.handle('opes:cashier-shift-open', (_evt, payload = {}) =>
    emrDb.openCashierShift(
      {...payload, cashierName: payload.cashierName || getActiveFullName() || getActiveActorId()},
      getActiveActorId(),
    ),
  );
  ipcMain.handle('opes:cashier-shift-tx', (_evt, payload = {}) =>
    emrDb.recordCashierTransaction(payload.shiftId, payload, getActiveActorId()),
  );
  ipcMain.handle('opes:cashier-shift-close', (_evt, payload = {}) =>
    emrDb.closeCashierShift(payload.shiftId, payload, getActiveActorId()),
  );

  ipcMain.handle('opes:pharmacy-inventory-list', (_evt, query = '') => emrDb.listPharmacyInventory(query));
  ipcMain.handle('opes:pharmacy-item-upsert', (_evt, payload = {}) =>
    emrDb.upsertPharmacyItem(payload, getActiveActorId()),
  );
  ipcMain.handle('opes:pharmacy-dispensations-list', (_evt, limit = 80) =>
    emrDb.listPharmacyDispensations(limit),
  );
  ipcMain.handle('opes:pharmacy-dispense', (_evt, payload = {}) =>
    emrDb.dispensePharmacyPrescription(payload, getActiveFullName() || getActiveActorId()),
  );

  ipcMain.handle('opes:lab-results-list', (_evt, query = '') => emrDb.listLabResults(query));
  ipcMain.handle('opes:lab-result-save', (_evt, payload = {}) =>
    emrDb.saveLabResult(payload, getActiveFullName() || getActiveActorId()),
  );

  ipcMain.handle('opes:lan-chat-list', (_evt, channel = 'ALL') => emrDb.listLanMessages(channel));
  ipcMain.handle('opes:lan-chat-send', async (_evt, payload = {}) => {
    const saved = emrDb.saveLanMessage({
      ...payload,
      senderName: payload.senderName || getActiveFullName() || getActiveActorId(),
      senderRole: payload.senderRole || getActiveActorRole(),
      senderComputer: os.hostname(),
    });
    let broadcast = {delivered: 0, totalPeers: 0};
    if (lanPeer && lanPeer.running && typeof lanPeer.broadcastLanMessage === 'function') {
      try {
        broadcast = await lanPeer.broadcastLanMessage(saved);
      } catch {
        // Offline local save already persisted
      }
    }
    return {message: saved, broadcast};
  });
  ipcMain.handle('opes:lan-chat-ack', (_evt, id) =>
    emrDb.acknowledgeLanMessage(id, getActiveFullName() || getActiveActorId()),
  );

  ipcMain.handle('opes:specialty-list', (_evt, domain = 'ALL') => emrDb.listSpecialtyRecords(domain));
  ipcMain.handle('opes:specialty-upsert', (_evt, payload = {}) =>
    emrDb.upsertSpecialtyRecord(
      payload && payload.domain,
      (payload && payload.record) || payload || {},
      getActiveFullName() || getActiveActorId(),
    ),
  );
}

module.exports = {registerEmrIpcHandlers};
