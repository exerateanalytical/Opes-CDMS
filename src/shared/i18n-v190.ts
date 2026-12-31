/**
 * @module shared/i18n-v190
 *
 * Lightweight EN/FR bilingual translation helper for OPES CDMS v1.7–v1.9 operational panels.
 */

export type V190Lang = 'en' | 'fr';

const DICT: Record<string, {en: string; fr: string}> = {
  langToggle: {en: 'FR', fr: 'EN'},
  refresh: {en: 'Refresh', fr: 'Actualiser'},
  printPdf: {en: 'Print / PDF', fr: 'Imprimer / PDF'},
  exportCsv: {en: 'Export CSV', fr: 'Exporter CSV'},
  seedDemo: {en: 'Load Sample Hospital Data', fr: 'Charger données démo'},
  seedV180: {en: 'Seed Demo Data', fr: 'Charger données démo'},
  seedV190: {en: 'Seed Demo Data', fr: 'Charger données démo'},
  wallboardTab: {en: 'Live Command Wallboard', fr: 'Tableau de bord en direct'},
  securityTab: {en: 'Security & Backups', fr: 'Sécurité et sauvegardes'},
  dhis2Tab: {en: 'DHIS2 Export & Bookings', fr: 'Export DHIS2 et RDV'},
  incidentsTab: {en: 'Incidents & Near-Miss', fr: 'Incidents et presque-accidents'},
  mmTab: {en: 'M&M Reviews', fr: 'Revues M&M'},
  cssdTab: {en: 'CSSD Sterile Trays', fr: 'Stérilisation CSSD'},
  dietaryTab: {en: 'Dietary & NPO Holds', fr: 'Diététique et à jeun'},
  housekeepingTab: {en: 'Housekeeping & Beds', fr: 'Hygiène et lits'},
  boardPackTab: {en: 'Executive Board Pack', fr: 'Rapport exécutif'},
  oxygenTab: {en: 'Oxygen & Manifold', fr: 'Oxygène et centrale'},
  fleetTab: {en: 'Ambulance Fleet', fr: 'Flotte ambulances'},
  amsTab: {en: 'Antibiotic Stewardship', fr: 'Bon usage antibiotiques'},
  cardioDermTab: {en: 'Cardiology & Derm', fr: 'Cardiologie et dermato'},
  nightMode: {en: 'Night Shift', fr: 'Mode nuit'},
  dayMode: {en: 'Day Mode', fr: 'Mode jour'},
};

export function trV190(key: keyof typeof DICT, lang: V190Lang): string {
  const entry = DICT[key];
  if (!entry) return String(key);
  return entry[lang] || entry.en;
}
