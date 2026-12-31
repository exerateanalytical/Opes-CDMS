/**
 * @module shared/i18n-v160
 *
 * Unified EN / FR clinical dictionary for OPES CDMS v1.5.0 & v1.6.0 tabs:
 * Specialty Units, Diagnostics & Critical Care, Ambulance QR Referrals,
 * Infection Control, Mortuary, Workforce, Civil Registry, Scheduled Reports,
 * General Ledger, Payroll, Insurance Claim Batches, and Supplier Invoice Match.
 */

export type V160Lang = 'en' | 'fr';

const DICT = {
  // Diagnostics & Critical Care
  radQueue: {en: 'Radiology RIS Queue', fr: 'File RIS Radiologie'},
  icuBundles: {en: 'ICU & Ventilator Bundles', fr: 'Réanimation & Respirateur'},
  ambulanceReferrals: {en: 'Ambulance & QR Referrals', fr: 'Ambulance & Références QR'},
  infectionControl: {en: 'Infection Control (HAI)', fr: 'Hygiène & Infections (IAS)'},
  mortuary: {en: 'Mortuary Cold-Room', fr: 'Chambre Froide / Morgue'},
  refresh: {en: 'Refresh', fr: 'Actualiser'},
  printSummary: {en: 'Print Transfer Packet', fr: 'Imprimer Fiche Transfert'},
  qrTransferTitle: {en: 'Inter-Hospital Referral Transfer Packet', fr: 'Dossier de Transfert Inter-Hospitalier'},
  criticalAlert: {en: 'CRITICAL', fr: 'CRITIQUE'},
  addOrder: {en: 'Create Imaging Order', fr: 'Créer Examen Imagerie'},
  logIcu: {en: 'Log ICU Bundle Check', fr: 'Enregistrer Check Réanimation'},
  dispatchAmb: {en: 'Create Referral / Dispatch', fr: 'Créer Transfert / Ambulance'},
  logAudit: {en: 'Log IPC / HAI Record', fr: 'Enregistrer Audit Hygiène'},
  assignBay: {en: 'Update Mortuary Bay', fr: 'Mettre à jour Cellule'},

  // Finance ERP
  generalLedger: {en: 'General Ledger & P&L', fr: 'Grand Livre & Résultat'},
  payroll: {en: 'Payroll & Overtime', fr: 'Paie & Heures Sup.'},
  claimBatches: {en: 'e-Claim Batches & Appeals', fr: 'Lots Assurance & Recours'},
  supplierInvoices: {en: 'Supplier Invoice Match', fr: 'Rapprochement Factures'},
  totalRevenue: {en: 'Total Revenue', fr: 'Revenus Totaux'},
  totalExpenses: {en: 'Total Expenses', fr: 'Dépenses Totales'},
  netSurplus: {en: 'Net Surplus / (Deficit)', fr: 'Résultat Net'},
  generatePayroll: {en: 'Sync from Roster Attendance', fr: 'Générer depuis Planning'},
  postVoucher: {en: 'Post Ledger Voucher', fr: 'Enregistrer Pièce Comptable'},
  submitBatch: {en: 'Create Claim Batch', fr: 'Créer Lot Assurance'},
  recordInvoice: {en: 'Match Supplier Invoice', fr: 'Rapprocher Facture Fournisseur'},

  // Scheduled Reports & Governance
  scheduledReports: {en: 'Scheduled Reports', fr: 'Rapports Programmés'},
  sendNow: {en: 'Send / Log Now', fr: 'Envoyer / Journaliser'},
  addSchedule: {en: 'Add Report Schedule', fr: 'Programmer Rapport'},
  langToggle: {en: 'FR', fr: 'EN'},

  // Specialty Units (v1.5.0 parity)
  orBoard: {en: 'OR & WHO Checklist', fr: 'Bloc Opératoire & OMS'},
  bloodBank: {en: 'Blood Bank', fr: 'Banque de Sang'},
  partograph: {en: 'Partograph & APGAR', fr: 'Partogramme & APGAR'},
  pediatrics: {en: 'Pediatrics & EPI', fr: 'Pédiatrie & PEV'},
  biomed: {en: 'Biomed Assets', fr: 'Actifs Biomédicaux'},
  roster: {en: 'Duty Roster & Attendance', fr: 'Planning & Présences'},
  credentials: {en: 'Licenses & Credentials', fr: 'Licences & Diplômes'},
  civilRegistry: {en: 'Birth & Death Registry', fr: 'État Civil Naissance/Décès'},
  accreditation: {en: 'Accreditation Evidence Pack', fr: 'Dossier d’Accréditation'},
} as const;

export type V160Key = keyof typeof DICT;

export function trV160(key: V160Key, lang: V160Lang): string {
  return DICT[key][lang];
}

export function normalizeV160Lang(raw: string | undefined | null): V160Lang {
  return String(raw || '').toLowerCase().startsWith('fr') ? 'fr' : 'en';
}
