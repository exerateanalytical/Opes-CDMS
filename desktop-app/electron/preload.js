'use strict';

const {contextBridge, ipcRenderer} = require('electron');

contextBridge.exposeInMainWorld('opesDesktop', {
  getBootstrap: () => ipcRenderer.invoke('opes:bootstrap'),
  setLanguage: (lang) => ipcRenderer.invoke('opes:set-language', lang),
  setSyncEndpoint: (url) => ipcRenderer.invoke('opes:set-sync-endpoint', url),
  completeOnboarding: (payload) => ipcRenderer.invoke('opes:complete-onboarding', payload),
  getDashboardSummary: () => ipcRenderer.invoke('opes:dashboard-summary'),
  getReportsAnalytics: () => ipcRenderer.invoke('opes:reports-analytics'),
  listLocalStaff: () => ipcRenderer.invoke('opes:list-staff'),
  listStaffDirectory: () => ipcRenderer.invoke('opes:list-staff-directory'),
  createLocalStaffPin: (payload) => ipcRenderer.invoke('opes:create-staff-pin', payload),
  resetLocalStaffPin: (payload) => ipcRenderer.invoke('opes:reset-staff-pin', payload),
  changeOwnStaffPin: (payload) => ipcRenderer.invoke('opes:change-own-pin', payload),
  deleteLocalStaff: (staffId) => ipcRenderer.invoke('opes:delete-staff', staffId),
  signInOfflinePin: (payload) => ipcRenderer.invoke('opes:verify-staff-pin', payload),
  signUpLocalStaff: (payload) => ipcRenderer.invoke('opes:sign-up-staff', payload),
  signInStaffPassword: (payload) => ipcRenderer.invoke('opes:sign-in-staff-password', payload),
  getStaffProfile: (username) => ipcRenderer.invoke('opes:get-staff-profile', username),
  saveStaffSignature: (payload) => ipcRenderer.invoke('opes:save-staff-signature', payload),
  getHospitalBranding: () => ipcRenderer.invoke('opes:get-branding'),
  saveHospitalBranding: (patch) => ipcRenderer.invoke('opes:save-branding', patch),
  syncHospitalBranding: (payload) => ipcRenderer.invoke('opes:sync-branding', payload),
  getFleetState: () => ipcRenderer.invoke('opes:get-fleet-state'),
  refreshFleetHeartbeat: (payload) => ipcRenderer.invoke('opes:refresh-fleet-heartbeat', payload),
  listDocumentVersions: (uid) => ipcRenderer.invoke('opes:list-document-versions', uid),
  listDocumentComments: (uid) => ipcRenderer.invoke('opes:list-document-comments', uid),
  addDocumentComment: (payload) => ipcRenderer.invoke('opes:add-document-comment', payload),
  applyDirectorSignature: (payload) => ipcRenderer.invoke('opes:apply-director-signature', payload),
  updateSharedLifecycle: (payload) => ipcRenderer.invoke('opes:shared-lifecycle', payload),
  lockWorkstation: () => ipcRenderer.invoke('opes:lock-workstation'),
  getLanStatus: () => ipcRenderer.invoke('opes:lan-status'),
  setLanAutoSync: (enabled) => ipcRenderer.invoke('opes:lan-set-autosync', enabled),
  syncWithLanPeer: (payload) => ipcRenderer.invoke('opes:lan-sync-peer', payload),
  listDepartments: () => ipcRenderer.invoke('opes:list-departments'),
  searchTemplates: (payload) => ipcRenderer.invoke('opes:search-templates', payload),
  getTemplate: (code) => ipcRenderer.invoke('opes:get-template', code),
  listCustomTemplates: () => ipcRenderer.invoke('opes:list-custom-templates'),
  checkTemplateBundled: (code) => ipcRenderer.invoke('opes:is-bundled-template', code),
  saveLocalTemplate: (tpl) => ipcRenderer.invoke('opes:template-upsert', tpl),
  deleteLocalTemplate: (code) => ipcRenderer.invoke('opes:template-delete', code),
  reseedCatalog: () => ipcRenderer.invoke('opes:reseed-catalog'),
  getLocalDocument: (uid) => ipcRenderer.invoke('opes:get-document', uid),
  saveLocalDocument: (doc) => ipcRenderer.invoke('opes:save-document', doc),
  verifyLocalDocument: (uid) => ipcRenderer.invoke('opes:verify-document', uid),
  verifyExternalSignedFile: () => ipcRenderer.invoke('opes:verify-external-file'),
  verifyQrString: (qrText) => ipcRenderer.invoke('opes:verify-qr-string', qrText),
  deleteLocalDocument: (uid) => ipcRenderer.invoke('opes:delete-document', uid),
  listLocalDocuments: () => ipcRenderer.invoke('opes:list-documents'),
  generateQrDataUrl: (payload) => ipcRenderer.invoke('opes:generate-qr', payload),
  createMobileHandoff: (payload) => ipcRenderer.invoke('opes:create-mobile-handoff', payload),
  listSharedFolder: (filter) => ipcRenderer.invoke('opes:shared-list', filter),
  pickAndShareFile: (meta) => ipcRenderer.invoke('opes:shared-pick-file', meta),
  dropSharedFile: (payload) => ipcRenderer.invoke('opes:shared-drop-buffer', payload),
  shareClinicalDocument: (payload) => ipcRenderer.invoke('opes:shared-send-doc', payload),
  updateSharedStatus: (payload) => ipcRenderer.invoke('opes:shared-status', payload),
  returnSharedItem: (payload) => ipcRenderer.invoke('opes:shared-return', payload),
  addSharedComment: (payload) => ipcRenderer.invoke('opes:shared-comment', payload),
  openSharedFile: (id) => ipcRenderer.invoke('opes:shared-open', id),
  printSharedFile: (id) => ipcRenderer.invoke('opes:shared-print', id),
  saveSharedFileCopy: (id) => ipcRenderer.invoke('opes:shared-save-copy', id),
  verifySharedFile: (id) => ipcRenderer.invoke('opes:shared-verify', id),
  deleteSharedItem: (id) => ipcRenderer.invoke('opes:shared-delete', id),
  runAiAssist: (payload) => ipcRenderer.invoke('opes:ai-assist', payload),
  getAuditTrail: () => ipcRenderer.invoke('opes:audit-events'),
  exportOfflineBackup: () => ipcRenderer.invoke('opes:export-backup'),
  importOfflineBackup: () => ipcRenderer.invoke('opes:import-backup'),
  listEncryptedBackups: () => ipcRenderer.invoke('opes:enc-backups-list'),
  saveEncryptedBackupConfig: (patch) => ipcRenderer.invoke('opes:enc-backup-config-save', patch),
  createEncryptedBackupNow: () => ipcRenderer.invoke('opes:enc-backup-create-now'),
  restoreEncryptedBackup: (fileName) => ipcRenderer.invoke('opes:enc-backup-restore', fileName),
  exportDocumentPdf: (payload) => ipcRenderer.invoke('opes:export-document-pdf', payload),
  exportDocumentCsv: (payload) => ipcRenderer.invoke('opes:export-document-csv', payload),
  exportDocumentXlsx: (payload) => ipcRenderer.invoke('opes:export-document-xlsx', payload),
  exportDocumentJson: (uid) => ipcRenderer.invoke('opes:export-document-json', uid),
  printView: (opts) => ipcRenderer.invoke('opes:print-view', opts),
  importLicenseFile: () => ipcRenderer.invoke('opes:import-license'),
  signInOnline: (payload) => ipcRenderer.invoke('opes:sign-in-online', payload),
  verifyMfaOnline: (payload) => ipcRenderer.invoke('opes:verify-mfa', payload),
  signOutOnline: () => ipcRenderer.invoke('opes:sign-out'),
  syncNow: (payload) => ipcRenderer.invoke('opes:sync-now', payload),
  getUpdateState: () => ipcRenderer.invoke('opes:update-state'),
  checkForUpdates: (payload) => ipcRenderer.invoke('opes:check-updates', payload),
  installUpdate: () => ipcRenderer.invoke('opes:install-update'),
  applyCatalogUpdate: (payload) => ipcRenderer.invoke('opes:apply-catalog-update', payload),
  setAutoUpdate: (enabled) => ipcRenderer.invoke('opes:set-auto-update', enabled),
  // v1.2.0 + v1.3.0 Offline Clinical Operations, Bidirectional Sync & Duplicate Checks
  listOfflinePatients: (query) => ipcRenderer.invoke('opes:patients-list', query),
  checkDuplicatePatients: (payload) => ipcRenderer.invoke('opes:patients-duplicates', payload),
  upsertOfflinePatient: (payload) => ipcRenderer.invoke('opes:patients-upsert', payload),
  getPatientTimeline: (mrn) => ipcRenderer.invoke('opes:patients-timeline', mrn),
  syncClinicalOps: (payload) => ipcRenderer.invoke('opes:sync-ops', payload),
  listOpsSyncConflicts: () => ipcRenderer.invoke('opes:list-ops-conflicts'),
  listCashierShifts: () => ipcRenderer.invoke('opes:cashier-shifts-list'),
  openCashierShift: (payload) => ipcRenderer.invoke('opes:cashier-shift-open', payload),
  recordCashierTransaction: (payload) => ipcRenderer.invoke('opes:cashier-shift-tx', payload),
  closeCashierShift: (payload) => ipcRenderer.invoke('opes:cashier-shift-close', payload),
  listPharmacyInventory: (query) => ipcRenderer.invoke('opes:pharmacy-inventory-list', query),
  upsertPharmacyItem: (payload) => ipcRenderer.invoke('opes:pharmacy-item-upsert', payload),
  listPharmacyDispensations: (limit) => ipcRenderer.invoke('opes:pharmacy-dispensations-list', limit),
  dispensePharmacyPrescription: (payload) => ipcRenderer.invoke('opes:pharmacy-dispense', payload),
  listLabResults: (query) => ipcRenderer.invoke('opes:lab-results-list', query),
  saveLabResult: (payload) => ipcRenderer.invoke('opes:lab-result-save', payload),
  listLanMessages: (channel) => ipcRenderer.invoke('opes:lan-chat-list', channel),
  sendLanMessage: (payload) => ipcRenderer.invoke('opes:lan-chat-send', payload),
  acknowledgeLanMessage: (id) => ipcRenderer.invoke('opes:lan-chat-ack', id),
  openExternal: (url) => ipcRenderer.invoke('opes:open-external', url),
  onUpdateStatus: (cb) => {
    const listener = (_evt, state) => cb(state);
    ipcRenderer.on('opes:update-status', listener);
    return () => ipcRenderer.removeListener('opes:update-status', listener);
  },
  onMobileDocUpdated: (cb) => {
    const listener = (_evt, info) => cb(info);
    ipcRenderer.on('opes:mobile-doc-updated', listener);
    return () => ipcRenderer.removeListener('opes:mobile-doc-updated', listener);
  },
  onLanAutoSynced: (cb) => {
    const listener = (_evt, summary) => cb(summary);
    ipcRenderer.on('opes:lan-auto-synced', listener);
    return () => ipcRenderer.removeListener('opes:lan-auto-synced', listener);
  },
  onPeerEvent: (cb) => {
    const listener = (_evt, evt) => cb(evt);
    ipcRenderer.on('opes:peer-event', listener);
    return () => ipcRenderer.removeListener('opes:peer-event', listener);
  },
  onFleetState: (cb) => {
    const listener = (_evt, state) => cb(state);
    ipcRenderer.on('opes:fleet-state', listener);
    return () => ipcRenderer.removeListener('opes:fleet-state', listener);
  },
  onBrandingUpdated: (cb) => {
    const listener = (_evt, branding) => cb(branding);
    ipcRenderer.on('opes:branding-updated', listener);
    return () => ipcRenderer.removeListener('opes:branding-updated', listener);
  },
  onTriggerPrint: (cb) => {
    const listener = () => cb();
    ipcRenderer.on('opes:trigger-print', listener);
    return () => ipcRenderer.removeListener('opes:trigger-print', listener);
  },
  specialtyList: (domain = 'ALL') => ipcRenderer.invoke('opes:specialty-list', domain),
  specialtyUpsert: (domain, record) => ipcRenderer.invoke('opes:specialty-upsert', {domain, record}),
  onTriggerSave: (cb) => {
    const listener = () => cb();
    ipcRenderer.on('opes:trigger-save', listener);
    return () => ipcRenderer.removeListener('opes:trigger-save', listener);
  },
});
