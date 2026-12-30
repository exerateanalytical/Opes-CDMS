export type MobileModuleKey =
  | 'rounds'
  | 'ward-ops'
  | 'patients'
  | 'inbox'
  | 'forms'
  | 'pharmacy'
  | 'lab-lis'
  | 'schedule'
  | 'billing'
  | 'messaging'
  | 'executive'
  | 'pilot-setup'
  | 'records'
  | 'vault'
  | 'verify';

export interface RoleHomeConfig {
  roleLabel: string;
  primaryModules: MobileModuleKey[];
  secondaryModules: MobileModuleKey[];
}

const ALL_PRIMARY: MobileModuleKey[] = [
  'rounds',
  'ward-ops',
  'patients',
  'inbox',
  'pharmacy',
  'lab-lis',
  'schedule',
  'billing',
];

const ALL_SECONDARY: MobileModuleKey[] = [
  'executive',
  'messaging',
  'pilot-setup',
  'forms',
  'records',
  'vault',
  'verify',
];

export interface MobileCareFlags {
  careWardOpsEnabled?: boolean;
  carePharmacyEnabled?: boolean;
  careLabLisEnabled?: boolean;
  careScheduleEnabled?: boolean;
  careMessagingEnabled?: boolean;
  careRcmBillingEnabled?: boolean;
}

export function isMobileModuleEnabled(mod: MobileModuleKey, flags?: MobileCareFlags | null): boolean {
  if (mod === 'ward-ops') return flags?.careWardOpsEnabled === true;
  if (mod === 'pharmacy') return flags?.carePharmacyEnabled === true;
  if (mod === 'lab-lis') return flags?.careLabLisEnabled === true;
  if (mod === 'schedule') return flags?.careScheduleEnabled === true;
  if (mod === 'messaging') return flags?.careMessagingEnabled === true;
  if (mod === 'billing') return flags?.careRcmBillingEnabled === true;
  return true;
}

export function resolveRoleHomeConfig(
  roleRaw?: string | null,
  careFlags?: MobileCareFlags | null,
): RoleHomeConfig {
  const role = String(roleRaw || 'CLINICIAN').toUpperCase();
  const filterEnabled = (mods: MobileModuleKey[]) =>
    mods.filter((m) => isMobileModuleEnabled(m, careFlags));

  let base: RoleHomeConfig;
  if (role.includes('NURSE') || role.includes('MIDWIFE')) {
    base = {
      roleLabel: 'Nursing Bedside View',
      primaryModules: ['rounds', 'patients', 'forms', 'inbox'],
      secondaryModules: ['ward-ops', 'pharmacy', 'messaging', 'records', 'verify'],
    };
  } else if (role.includes('PHARM')) {
    base = {
      roleLabel: 'Pharmacy & Forms View',
      primaryModules: ['patients', 'forms', 'records', 'inbox'],
      secondaryModules: ['pharmacy', 'ward-ops', 'messaging', 'verify'],
    };
  } else if (role.includes('LAB') || role.includes('PATH') || role.includes('RAD')) {
    base = {
      roleLabel: 'Lab & Documentation View',
      primaryModules: ['patients', 'forms', 'records', 'verify'],
      secondaryModules: ['lab-lis', 'messaging', 'vault'],
    };
  } else if (role.includes('BILL') || role.includes('FINANC') || role.includes('CASH') || role.includes('ACCOUNT')) {
    base = {
      roleLabel: 'Administration & Records View',
      primaryModules: ['patients', 'records', 'inbox', 'verify'],
      secondaryModules: ['billing', 'schedule', 'messaging', 'executive'],
    };
  } else if (role.includes('EXEC') || role.includes('DIRECTOR') || role.includes('CEO')) {
    base = {
      roleLabel: 'Hospital Executive View',
      primaryModules: ['executive', 'pilot-setup', 'inbox', 'records'],
      secondaryModules: ['billing', 'ward-ops', 'pharmacy', 'lab-lis', 'schedule'],
    };
  } else if (role.includes('PHYSICIAN') || role.includes('DOCTOR') || role.includes('CLINICIAN')) {
    base = {
      roleLabel: 'Physician Forms & Rounds View',
      primaryModules: ['rounds', 'inbox', 'patients', 'forms'],
      secondaryModules: ['records', 'vault', 'verify', 'schedule', 'lab-lis', 'ward-ops', 'messaging'],
    };
  } else {
    base = {
      roleLabel: role === 'ADMIN' ? 'Hospital Admin & Pilot View' : 'Full Clinical View',
      primaryModules: ALL_PRIMARY,
      secondaryModules: ALL_SECONDARY,
    };
  }

  return {
    roleLabel: base.roleLabel,
    primaryModules: filterEnabled(base.primaryModules),
    secondaryModules: filterEnabled(base.secondaryModules),
  };
}

export function getAllMobileModules(careFlags?: MobileCareFlags | null): {
  primaryModules: MobileModuleKey[];
  secondaryModules: MobileModuleKey[];
} {
  return {
    primaryModules: ALL_PRIMARY.filter((m) => isMobileModuleEnabled(m, careFlags)),
    secondaryModules: ALL_SECONDARY.filter((m) => isMobileModuleEnabled(m, careFlags)),
  };
}
