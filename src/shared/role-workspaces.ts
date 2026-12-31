/**
 * @module shared/role-workspaces
 *
 * Role-focused workspace profiles for OPES CDMS Web & Desktop.
 * Hides unrelated hospital modules by default so every clinician, nurse,
 * cashier, pharmacist, lab scientist, and director sees a calm, focused desk
 * with a one-click toggle to reveal all modules whenever needed.
 */
import type {NavGroupKey} from '../lib/workspace-helpers.ts';

export type WorkspaceActionKey =
  | 'templates'
  | 'patients'
  | 'rcm-billing'
  | 'cashier-shift'
  | 'ward-ops'
  | 'pharmacy'
  | 'lab-lis'
  | 'queue'
  | 'records'
  | 'messaging'
  | 'desktop-app'
  | 'branding'
  | 'analytics'
  | 'schedule'
  | 'admin-panel';

export interface RoleWorkspaceAction {
  key: WorkspaceActionKey;
  label: string;
  description: string;
  primary?: boolean;
}

export interface RoleWorkspaceProfile {
  id: string;
  deskTitle: string;
  deskSubtitle: string;
  sidebarStageTitle: string;
  primaryNavKeys: string[];
  allowedGroupKeys: NavGroupKey[];
  quickActions: RoleWorkspaceAction[];
}

export function resolveRoleWorkspaceProfile(roleRaw: string | undefined | null): RoleWorkspaceProfile {
  const role = String(roleRaw || '').trim().toUpperCase();

  if (['CASHIER', 'FINANCE', 'FINANCE_BILLING', 'BILLING', 'ACCOUNTANT', 'REVENUE'].includes(role)) {
    return {
      id: 'cashier',
      deskTitle: 'Cashier & Revenue Desk',
      deskSubtitle: 'Invoices, Mobile Money (MTN MoMo & Orange Money), daily shift closeout, and receipts.',
      sidebarStageTitle: 'Cashier & Billing',
      primaryNavKeys: ['dashboard', 'rcm-billing', 'templates', 'patients', 'records'],
      allowedGroupKeys: ['clinical'],
      quickActions: [
        {key: 'cashier-shift', label: 'Shift Closeout & Mobile Money', description: 'Track Cash, MTN MoMo, Orange Money & Z-Report', primary: true},
        {key: 'rcm-billing', label: 'Issue Invoice / Collect', description: 'Create encounter invoices & settle payments'},
        {key: 'templates', label: 'Receipts & Proforma Forms', description: '80mm/58mm receipts, quotes & billing forms'},
        {key: 'patients', label: 'Patient Billing Lookup', description: 'Find patient MRN & account history'},
      ],
    };
  }

  if (['PHARMACIST', 'PHARMACY', 'PHARMACY_TECH'].includes(role)) {
    return {
      id: 'pharmacy',
      deskTitle: 'Pharmacy Dispensing Desk',
      deskSubtitle: 'Active prescriptions, medication dispensing queue, stock deduction, and patient profiles.',
      sidebarStageTitle: 'Pharmacy Shift',
      primaryNavKeys: ['dashboard', 'pharmacy', 'patients', 'templates', 'records', 'messaging'],
      allowedGroupKeys: ['clinical'],
      quickActions: [
        {key: 'pharmacy', label: 'Open Dispensing Queue', description: 'Verify orders, dispense & deduct stock', primary: true},
        {key: 'patients', label: 'Patient Medication Charts', description: 'Check allergies & longitudinal history'},
        {key: 'templates', label: 'Pharmacy Forms & Labels', description: 'Dispensing logs, stock sheets & counseling'},
        {key: 'messaging', label: 'Ward & Prescriber Messages', description: 'Clarify dosages with physicians & nurses'},
      ],
    };
  }

  if (['LAB_TECH', 'LAB_SCIENTIST', 'LABORATORY', 'PATHOLOGIST'].includes(role)) {
    return {
      id: 'laboratory',
      deskTitle: 'Laboratory & Diagnostics Desk',
      deskSubtitle: 'Specimen requisitions, structured reference-range entry, critical flags, and lab reports.',
      sidebarStageTitle: 'Lab & LIS Shift',
      primaryNavKeys: ['dashboard', 'lab-lis', 'patients', 'templates', 'records', 'messaging'],
      allowedGroupKeys: ['clinical'],
      quickActions: [
        {key: 'lab-lis', label: 'Open Lab LIS Queue', description: 'Enter results & flag abnormal ranges', primary: true},
        {key: 'patients', label: 'Patient Lab History', description: 'Review prior results & specimen records'},
        {key: 'templates', label: 'Lab Report Templates', description: 'CBC, Malaria, Biochemistry & Serology'},
        {key: 'messaging', label: 'Critical Value Alerts', description: 'Notify ordering clinicians immediately'},
      ],
    };
  }

  if (['NURSE', 'HEAD_NURSE', 'MIDWIFE', 'WARD_NURSE', 'TRIAGE_NURSE'].includes(role)) {
    return {
      id: 'nursing',
      deskTitle: 'Nursing & Ward Operations Desk',
      deskSubtitle: 'Bed board, SBAR shift handovers, vital signs, eMAR rounds, and bedside forms.',
      sidebarStageTitle: 'Nursing & Wards',
      primaryNavKeys: ['dashboard', 'ward-ops', 'patients', 'templates', 'records', 'messaging'],
      allowedGroupKeys: ['clinical'],
      quickActions: [
        {key: 'ward-ops', label: 'Ward Board & SBAR Handover', description: 'Beds, vitals, triage & shift handoff', primary: true},
        {key: 'patients', label: 'Admitted Patients', description: 'Open patient chart & vital trends'},
        {key: 'templates', label: 'Nursing & Triage Forms', description: 'Charts, checklists & vital sign sheets'},
        {key: 'messaging', label: 'Team & Urgent Ward Alerts', description: 'Coordinate directly with physicians & lab'},
      ],
    };
  }

  if (['PHYSICIAN', 'DOCTOR', 'SURGEON', 'CLINICIAN', 'SPECIALIST', 'RESIDENT', 'MEDICAL_OFFICER'].includes(role)) {
    return {
      id: 'physician',
      deskTitle: 'Clinician & Consultation Desk',
      deskSubtitle: 'Patient charts, consultations, clinical forms, diagnostic orders, and co-sign queue.',
      sidebarStageTitle: 'Clinical Desk',
      primaryNavKeys: ['dashboard', 'patients', 'templates', 'queue', 'records', 'ward-ops', 'schedule'],
      allowedGroupKeys: ['clinical'],
      quickActions: [
        {key: 'patients', label: 'Open Patient Chart', description: 'Longitudinal notes, vitals, labs & Rx', primary: true},
        {key: 'templates', label: 'Clinical Forms Library', description: 'Browse by specialty or instant AJAX search'},
        {key: 'queue', label: 'Review & Sign-Off Queue', description: 'Approve pending notes & requisitions'},
        {key: 'schedule', label: 'Clinic Schedule', description: 'Today’s appointments & follow-ups'},
      ],
    };
  }

  if (['DIRECTOR', 'MEDICAL_DIRECTOR', 'EXECUTIVE', 'CMO', 'CEO'].includes(role)) {
    return {
      id: 'director',
      deskTitle: 'Directorate & Hospital Governance Desk',
      deskSubtitle: 'Director sign-offs, revenue & shift closeout oversight, branding & seal, and workstation fleet.',
      sidebarStageTitle: 'Directorate Desk',
      primaryNavKeys: ['dashboard', 'queue', 'rcm-billing', 'analytics', 'desktop-app', 'branding', 'records'],
      allowedGroupKeys: ['clinical', 'records'],
      quickActions: [
        {key: 'queue', label: 'Director Sign-Off Inbox', description: 'Review & stamp pending documents', primary: true},
        {key: 'cashier-shift', label: 'Daily Revenue & Z-Reports', description: 'Inspect Cash, MTN MoMo & Orange Money totals'},
        {key: 'desktop-app', label: 'Desktop Fleet Control', description: 'Approve, lock & push policies to PCs'},
        {key: 'branding', label: 'Hospital Seal & Letterhead', description: 'Manage colors, crest & Director signature'},
      ],
    };
  }

  if (['RECEPTIONIST', 'FRONT_DESK', 'SECRETARY', 'RECORDS', 'RECORDS_OFFICER', 'HIM'].includes(role)) {
    return {
      id: 'front-desk',
      deskTitle: 'Front Desk, Registration & Records',
      deskSubtitle: 'Patient intake, appointments, admissions, discharge certificates, and cashier handoff.',
      sidebarStageTitle: 'Front Desk & Records',
      primaryNavKeys: ['dashboard', 'patients', 'schedule', 'templates', 'records', 'rcm-billing'],
      allowedGroupKeys: ['clinical'],
      quickActions: [
        {key: 'patients', label: 'Register / Find Patient', description: 'Search MRN or register a new arrival', primary: true},
        {key: 'schedule', label: 'Appointments & Visits', description: 'Check in patients & route to clinics'},
        {key: 'templates', label: 'Registration & Consent Forms', description: 'Admission, consent & referral packets'},
        {key: 'cashier-shift', label: 'Billing & Cashier Desk', description: 'Direct patients to invoice & receipt payment'},
      ],
    };
  }

  if (['PRINCIPAL_INVESTIGATOR', 'CRA_MONITOR', 'DATA_MANAGER', 'REGULATORY_INSPECTOR'].includes(role)) {
    return {
      id: 'research',
      deskTitle: 'Clinical Research & eTMF Workbench',
      deskSubtitle: 'Electronic data capture (EDC), data queries, study subjects, and regulatory binders.',
      sidebarStageTitle: 'Trials Workbench',
      primaryNavKeys: ['research-suite', 'dashboard', 'patients', 'records', 'queue'],
      allowedGroupKeys: ['clinical', 'records'],
      quickActions: [
        {key: 'templates', label: 'CRF & Trial Templates', description: 'Open standardized study forms', primary: true},
        {key: 'patients', label: 'Study Subjects', description: 'Review enrolled subject records'},
        {key: 'queue', label: 'Query & Sign-Off Queue', description: 'Resolve open verification tasks'},
        {key: 'records', label: 'Signed Trial Records', description: 'Audit-ready sealed documents'},
      ],
    };
  }

  if (['ADMIN', 'SUPER_ADMIN', 'HOSPITAL_ADMIN', 'IT_ADMIN'].includes(role)) {
    return {
      id: 'admin',
      deskTitle: 'Hospital Administration & Fleet Desk',
      deskSubtitle: 'Focused command view for clinical forms, revenue & shifts, desktop fleet control, and governance.',
      sidebarStageTitle: 'Hospital Command',
      primaryNavKeys: ['dashboard', 'templates', 'patients', 'rcm-billing', 'queue', 'desktop-app', 'branding', 'admin-panel'],
      allowedGroupKeys: ['clinical', 'system'],
      quickActions: [
        {key: 'cashier-shift', label: 'Cashier Shifts & Mobile Money', description: 'Daily Z-reports, Cash, MTN MoMo & Orange Money', primary: true},
        {key: 'desktop-app', label: 'Desktop Fleet Control', description: 'Manage installed PCs, locks & branding push'},
        {key: 'templates', label: 'Categorized Forms Library', description: 'Browse 1,560 clinical & admin templates'},
        {key: 'admin-panel', label: 'Hospital Admin Console', description: 'Staff roles, campuses & security controls'},
      ],
    };
  }

  return {
    id: 'general',
    deskTitle: 'Clinical Document Workspace',
    deskSubtitle: 'Focused workspace for clinical forms, patient charts, cashier billing, and saved records.',
    sidebarStageTitle: 'Clinical Workspace',
    primaryNavKeys: ['dashboard', 'patients', 'templates', 'records', 'queue', 'rcm-billing'],
    allowedGroupKeys: ['clinical'],
    quickActions: [
      {key: 'templates', label: 'Clinical Forms Library', description: 'Search or browse forms by category', primary: true},
      {key: 'patients', label: 'Patient Charts', description: 'Find patient MRN & longitudinal timeline'},
      {key: 'cashier-shift', label: 'Cashier & Mobile Money', description: 'Shift closeout, Z-reports & invoices'},
      {key: 'records', label: 'Saved Documents', description: 'Open drafts & finalized Ed25519 records'},
    ],
  };
}
