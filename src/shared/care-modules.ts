/**
 * @module shared/care-modules
 *
 * Canonical registry of optional Clinical Operations / EMR-style add-on modules.
 * All default to OFF (`false`) so OPES CDMS launches cleanly as a focused Clinical
 * Document Management System; hospitals without an existing EMR can opt in per module.
 */

export type CareModuleFlagKey =
  | 'careWardOpsEnabled'
  | 'carePharmacyEnabled'
  | 'careLabLisEnabled'
  | 'careScheduleEnabled'
  | 'careMessagingEnabled'
  | 'careRcmBillingEnabled';

export interface CareModuleDefinition {
  flagKey: CareModuleFlagKey;
  route: 'ward-ops' | 'pharmacy' | 'lab-lis' | 'schedule' | 'messaging' | 'rcm-billing';
  label: string;
  description: string;
}

export const CARE_MODULE_DEFINITIONS: ReadonlyArray<CareModuleDefinition> = [
  {
    flagKey: 'careWardOpsEnabled',
    route: 'ward-ops',
    label: 'Inpatient Care Hub (Beds & SBAR)',
    description: 'Optional ward bed status board, transfers, SBAR shift handovers, and eMAR tracking.',
  },
  {
    flagKey: 'carePharmacyEnabled',
    route: 'pharmacy',
    label: 'Pharmacy & Dispensing',
    description: 'Optional dispensing queue with allergy alerts, stock expiry tracking, and bottle labels.',
  },
  {
    flagKey: 'careLabLisEnabled',
    route: 'lab-lis',
    label: 'Lab Analyzer & LIS Workbench',
    description: 'Optional specimen collection, analyzer queue, critical read-back, and tube barcode labels.',
  },
  {
    flagKey: 'careScheduleEnabled',
    route: 'schedule',
    label: 'Doctor Schedule & Outpatient Calendar',
    description: 'Optional clinic appointment slots, check-in queue, and visit status tracking.',
  },
  {
    flagKey: 'careMessagingEnabled',
    route: 'messaging',
    label: 'Patient SMS & WhatsApp Hub',
    description: 'Optional patient appointment/result reminders with persisted delivery logs.',
  },
  {
    flagKey: 'careRcmBillingEnabled',
    route: 'rcm-billing',
    label: 'Hospital Billing & Claims (RCM)',
    description: 'Optional patient invoices, insurance claims, receipts, and payment balances.',
  },
];

export const DEFAULT_CARE_MODULE_FLAGS: Record<CareModuleFlagKey, boolean> = {
  careWardOpsEnabled: false,
  carePharmacyEnabled: false,
  careLabLisEnabled: false,
  careScheduleEnabled: false,
  careMessagingEnabled: false,
  careRcmBillingEnabled: false,
};

export function resolveCareModuleFlags(raw?: Record<string, boolean> | null): Record<CareModuleFlagKey, boolean> {
  return {
    careWardOpsEnabled: raw?.careWardOpsEnabled === true,
    carePharmacyEnabled: raw?.carePharmacyEnabled === true,
    careLabLisEnabled: raw?.careLabLisEnabled === true,
    careScheduleEnabled: raw?.careScheduleEnabled === true,
    careMessagingEnabled: raw?.careMessagingEnabled === true,
    careRcmBillingEnabled: raw?.careRcmBillingEnabled === true,
  };
}
