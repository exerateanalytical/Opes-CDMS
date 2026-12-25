export const ROLE_OPTIONS = [
  'ADMIN',
  'EXECUTIVE',
  'FINANCE_OFFICER',
  'HR_MANAGER',
  'PROCUREMENT_MANAGER',
  'PHYSICIAN',
  'SURGEON',
  'PHARMACIST',
  'CASHIER',
  'NURSE',
  'LAB_TECH',
  'RADIOLOGIST',
  'CLINICIAN',
  'STAFF',
] as const;

export type StaffRole = (typeof ROLE_OPTIONS)[number];

export const ROLE_LABELS: Record<string, string> = {
  ADMIN: 'Hospital Administrator',
  EXECUTIVE: 'CEO / Medical Director',
  FINANCE_OFFICER: 'Finance & Accounts Officer',
  HR_MANAGER: 'HR & Staffing Manager',
  PROCUREMENT_MANAGER: 'Procurement & Supply Manager',
  PHYSICIAN: 'Attending Physician',
  SURGEON: 'Attending Surgeon',
  PHARMACIST: 'Licensed Pharmacist',
  CASHIER: 'Cashier / Billing Officer',
  NURSE: 'Registered Nurse',
  LAB_TECH: 'Laboratory Scientist',
  RADIOLOGIST: 'Radiologist',
  CLINICIAN: 'Clinician',
  STAFF: 'Administrative Staff',
};

const ROLE_LABELS_FR: Record<string, string> = {
  ADMIN: 'Administrateur Hôpital',
  EXECUTIVE: 'Directeur Général / Médical',
  FINANCE_OFFICER: 'Responsable Finances & Comptes',
  HR_MANAGER: 'Responsable RH & Personnel',
  PROCUREMENT_MANAGER: 'Responsable Achats & Stocks',
  PHYSICIAN: 'Médecin Traitant',
  SURGEON: 'Chirurgien',
  PHARMACIST: 'Pharmacien Diplômé',
  CASHIER: 'Caissier / Facturation',
  NURSE: 'Infirmier(ère) Diplômé(e)',
  LAB_TECH: 'Technicien de Laboratoire',
  RADIOLOGIST: 'Radiologue',
  CLINICIAN: 'Clinicien',
  STAFF: 'Personnel Administratif',
};

export function normalizeRole(role?: string | null): string {
  return (role || 'CLINICIAN').trim().toUpperCase();
}

export function getRoleLabel(role?: string | null, lang: 'en' | 'fr' = 'en'): string {
  const r = normalizeRole(role);
  if (lang === 'fr') return ROLE_LABELS_FR[r] ?? ROLE_LABELS[r] ?? r;
  return ROLE_LABELS[r] ?? r;
}

export function canEditBranding(role?: string | null): boolean {
  return normalizeRole(role) === 'ADMIN';
}

export function isAdminRole(role?: string | null): boolean {
  return normalizeRole(role) === 'ADMIN';
}

export function canManageRoles(role?: string | null): boolean {
  return normalizeRole(role) === 'ADMIN';
}

export function canFinalizeDocument(role?: string | null): boolean {
  const r = normalizeRole(role);
  return (
    r === 'ADMIN' ||
    r === 'EXECUTIVE' ||
    r === 'PHYSICIAN' ||
    r === 'SURGEON' ||
    r === 'PHARMACIST' ||
    r === 'FINANCE_OFFICER' ||
    r === 'HR_MANAGER' ||
    r === 'PROCUREMENT_MANAGER'
  );
}

export function canCosignDocument(role?: string | null, isAuthor = false): boolean {
  if (isAuthor) return false;
  const r = normalizeRole(role);
  return r === 'ADMIN' || r === 'EXECUTIVE' || r === 'PHYSICIAN' || r === 'SURGEON';
}

export function canVoidDocument(role?: string | null): boolean {
  const r = normalizeRole(role);
  return r === 'ADMIN' || r === 'EXECUTIVE' || r === 'PHYSICIAN' || r === 'SURGEON';
}

export function canDeleteDraft(role?: string | null, isAuthor = false): boolean {
  if (isAuthor) return true;
  const r = normalizeRole(role);
  return r === 'ADMIN' || r === 'EXECUTIVE' || r === 'PHYSICIAN' || r === 'SURGEON';
}

export function canIssueAddendum(role?: string | null): boolean {
  const r = normalizeRole(role);
  return r !== 'STAFF';
}

export function canCloneTemplate(role?: string | null): boolean {
  return Boolean(normalizeRole(role));
}

export function canPublishTemplate(role?: string | null): boolean {
  return normalizeRole(role) === 'ADMIN';
}

export function canRetireTemplate(role?: string | null): boolean {
  return normalizeRole(role) === 'ADMIN';
}

export function canEditTemplate(
  role?: string | null,
  options?: {isCustom?: boolean; status?: string; isAuthor?: boolean},
): boolean {
  if (normalizeRole(role) === 'ADMIN') return true;
  if (!options) return false;
  return Boolean(
    options.isCustom &&
      options.isAuthor &&
      (options.status || '').toUpperCase() === 'DRAFT',
  );
}


export function canConfigureOpsRules(role?: string | null): boolean {
  const r = normalizeRole(role);
  return r === 'ADMIN' || r === 'EXECUTIVE';
}

export function canAccessSensitiveDept(
  role?: string | null,
  departmentCode?: string | null,
  isAuthor = false,
): boolean {
  if (isAuthor) return true;
  const dept = (departmentCode || '').trim().toUpperCase();
  const r = normalizeRole(role);
  if (r === 'ADMIN' || r === 'EXECUTIVE') return true;
  if (dept === 'HR') return r === 'HR_MANAGER';
  if (dept === 'FIN') return r === 'FINANCE_OFFICER' || r === 'PROCUREMENT_MANAGER';
  return true;
}

export function canApproveStep(role?: string | null, requiredRole?: string | null): boolean {
  const r = normalizeRole(role);
  const req = (requiredRole || 'MANAGER').trim().toUpperCase();
  if (r === 'ADMIN') return true;
  if (req === 'CEO' || req === 'EXECUTIVE') {
    return r === 'EXECUTIVE';
  }
  if (req === 'FINANCE') {
    return r === 'FINANCE_OFFICER' || r === 'PROCUREMENT_MANAGER' || r === 'EXECUTIVE';
  }
  // MANAGER step
  return (
    r === 'EXECUTIVE' ||
    r === 'PROCUREMENT_MANAGER' ||
    r === 'HR_MANAGER' ||
    r === 'FINANCE_OFFICER' ||
    r === 'PHYSICIAN' ||
    r === 'SURGEON' ||
    r === 'PHARMACIST'
  );
}

export function getRequiredApproverHint(requiredRole: string): string {
  const req = requiredRole.trim().toUpperCase();
  if (req === 'CEO' || req === 'EXECUTIVE') return 'Executive / CEO or Hospital Admin';
  if (req === 'FINANCE') return 'Finance Officer, Procurement Manager, Executive, or Admin';
  return 'Department Manager, Lead Clinician, or Admin';
}

export function canManagePolicies(role?: string | null): boolean {
  const r = normalizeRole(role);
  return (
    r === 'ADMIN' ||
    r === 'EXECUTIVE' ||
    r === 'HR_MANAGER' ||
    r === 'PHYSICIAN' ||
    r === 'SURGEON'
  );
}

export function canManageLegalHold(role?: string | null): boolean {
  const r = normalizeRole(role);
  return r === 'ADMIN' || r === 'EXECUTIVE';
}

export function canManageRoiRelease(role?: string | null): boolean {
  const r = normalizeRole(role);
  return (
    r === 'ADMIN' ||
    r === 'EXECUTIVE' ||
    r === 'PHYSICIAN' ||
    r === 'SURGEON' ||
    r === 'HR_MANAGER' ||
    r === 'FINANCE_OFFICER'
  );
}

export function canForceCheckIn(role?: string | null): boolean {
  const r = normalizeRole(role);
  return r === 'ADMIN' || r === 'EXECUTIVE';
}

export function canIssueStaffCredentials(role?: string | null): boolean {
  return normalizeRole(role) === 'ADMIN';
}

export function canManageDeficiencies(role?: string | null): boolean {
  const r = normalizeRole(role);
  return (
    r === 'ADMIN' ||
    r === 'EXECUTIVE' ||
    r === 'PHYSICIAN' ||
    r === 'SURGEON' ||
    r === 'NURSE' ||
    r === 'CLINICIAN'
  );
}

export function canManageDeficiencyRules(role?: string | null): boolean {
  const r = normalizeRole(role);
  return r === 'ADMIN' || r === 'EXECUTIVE';
}

export function canManageBatchCapture(role?: string | null): boolean {
  const r = normalizeRole(role);
  return r !== '';
}

export function canApproveDisposition(role?: string | null): boolean {
  const r = normalizeRole(role);
  return r === 'ADMIN' || r === 'EXECUTIVE' || r === 'HR_MANAGER' || r === 'FINANCE_OFFICER';
}

export function canManageRoutingRules(role?: string | null): boolean {
  const r = normalizeRole(role);
  return r === 'ADMIN' || r === 'EXECUTIVE';
}

export function canManageResourceAcls(role?: string | null): boolean {
  const r = normalizeRole(role);
  return r === 'ADMIN' || r === 'EXECUTIVE' || r === 'HR_MANAGER' || r === 'FINANCE_OFFICER';
}

export function canSignPki(role?: string | null): boolean {
  const r = normalizeRole(role);
  return (
    r === 'ADMIN' ||
    r === 'EXECUTIVE' ||
    r === 'PHYSICIAN' ||
    r === 'SURGEON' ||
    r === 'PHARMACIST' ||
    r === 'HR_MANAGER' ||
    r === 'FINANCE_OFFICER'
  );
}

export type RoleLandingRoute = 'dashboard' | 'ops-hub' | 'doctor-workspace';

export function getDefaultRouteForRole(role?: string | null): RoleLandingRoute {
  const r = normalizeRole(role);
  if (r === 'HR_MANAGER' || r === 'PROCUREMENT_MANAGER' || r === 'FINANCE_OFFICER') return 'ops-hub';
  if (r === 'PHYSICIAN' || r === 'SURGEON' || r === 'CLINICIAN') return 'doctor-workspace';
  return 'dashboard';
}


