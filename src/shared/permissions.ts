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
  'PRINCIPAL_INVESTIGATOR',
  'CRA_MONITOR',
  'DATA_MANAGER',
  'REGULATORY_INSPECTOR',
  'API_DEVELOPER',
] as const;

export type StaffRole = (typeof ROLE_OPTIONS)[number];

export const ALL_DEMO_ROLES = [
  'ADMIN',
  'PHYSICIAN',
  'NURSE',
  'EXECUTIVE',
  'PRINCIPAL_INVESTIGATOR',
  'CRA_MONITOR',
  'DATA_MANAGER',
  'REGULATORY_INSPECTOR',
  'API_DEVELOPER',
] as const;

export type DemoRoleName = (typeof ALL_DEMO_ROLES)[number];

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
  PRINCIPAL_INVESTIGATOR: 'Principal Investigator (EDC / Trials)',
  CRA_MONITOR: 'CRA Monitor & eTMF QA Lead',
  DATA_MANAGER: 'Clinical Data Manager (EDC / CDISC)',
  REGULATORY_INSPECTOR: 'Regulatory Inspector (Read-Only)',
  API_DEVELOPER: 'EMR / IHIS API Integrator',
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
  PRINCIPAL_INVESTIGATOR: 'Investigateur Principal (Essais / EDC)',
  CRA_MONITOR: 'Moniteur ARC & QA eTMF',
  DATA_MANAGER: 'Gestionnaire de Données Cliniques (EDC)',
  REGULATORY_INSPECTOR: 'Inspecteur Réglementaire (Lecture Seule)',
  API_DEVELOPER: 'Développeur API EMR / SIH',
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
    r === 'PROCUREMENT_MANAGER' ||
    r === 'PRINCIPAL_INVESTIGATOR'
  );
}

export function canCosignDocument(role?: string | null, isAuthor = false): boolean {
  if (isAuthor) return false;
  const r = normalizeRole(role);
  return (
    r === 'ADMIN' ||
    r === 'EXECUTIVE' ||
    r === 'PHYSICIAN' ||
    r === 'SURGEON' ||
    r === 'PRINCIPAL_INVESTIGATOR'
  );
}

export function canVoidDocument(role?: string | null): boolean {
  const r = normalizeRole(role);
  return r === 'ADMIN' || r === 'EXECUTIVE' || r === 'PHYSICIAN' || r === 'SURGEON';
}

export function canDeleteDraft(role?: string | null, isAuthor = false): boolean {
  const r = normalizeRole(role);
  if (r === 'REGULATORY_INSPECTOR') return false;
  if (isAuthor) return true;
  return r === 'ADMIN' || r === 'EXECUTIVE' || r === 'PHYSICIAN' || r === 'SURGEON';
}

export function canIssueAddendum(role?: string | null): boolean {
  const r = normalizeRole(role);
  return r !== 'STAFF' && r !== 'REGULATORY_INSPECTOR';
}

export function canCloneTemplate(role?: string | null): boolean {
  const r = normalizeRole(role);
  return Boolean(r) && r !== 'REGULATORY_INSPECTOR';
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

export type RoleLandingRoute = 'dashboard' | 'ops-hub' | 'research-suite' | 'api';

export function isResearchRole(role?: string | null): boolean {
  const r = normalizeRole(role);
  return (
    r === 'PRINCIPAL_INVESTIGATOR' ||
    r === 'CRA_MONITOR' ||
    r === 'DATA_MANAGER' ||
    r === 'REGULATORY_INSPECTOR'
  );
}

export function isReadOnlyInspectorRole(role?: string | null): boolean {
  return normalizeRole(role) === 'REGULATORY_INSPECTOR';
}

export function isApiDeveloperRole(role?: string | null): boolean {
  return normalizeRole(role) === 'API_DEVELOPER';
}

export type ResearchDefaultTab = 'overview' | 'edc' | 'queries' | 'etmf' | 'gaps' | 'templates';

export function getDefaultResearchTabForRole(role?: string | null): ResearchDefaultTab {
  const r = normalizeRole(role);
  if (r === 'CRA_MONITOR') return 'gaps';
  if (r === 'DATA_MANAGER') return 'queries';
  if (r === 'REGULATORY_INSPECTOR') return 'etmf';
  return 'overview';
}

export function getDefaultRouteForRole(role?: string | null): RoleLandingRoute {
  const r = normalizeRole(role);
  if (isResearchRole(r)) return 'research-suite';
  if (r === 'API_DEVELOPER') return 'api';
  if (r === 'HR_MANAGER' || r === 'PROCUREMENT_MANAGER' || r === 'FINANCE_OFFICER') return 'ops-hub';
  return 'dashboard';
}



