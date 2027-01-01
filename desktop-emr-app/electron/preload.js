'use strict';

const {contextBridge, ipcRenderer} = require('electron');

contextBridge.exposeInMainWorld('opesEmr', {
  listOfflinePatients: (query) => ipcRenderer.invoke('opes:patients-list', query),
  checkDuplicatePatients: (payload) => ipcRenderer.invoke('opes:patients-duplicates', payload),
  upsertOfflinePatient: (payload) => ipcRenderer.invoke('opes:patients-upsert', payload),
  getPatientTimeline: (mrn) => ipcRenderer.invoke('opes:patients-timeline', mrn),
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
  specialtyList: (domain = 'ALL') => ipcRenderer.invoke('opes:specialty-list', domain),
  specialtyUpsert: (domain, record) => ipcRenderer.invoke('opes:specialty-upsert', {domain, record}),
});
