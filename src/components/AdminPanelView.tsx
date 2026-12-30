import {lazy, Suspense, useCallback, useEffect, useState} from 'react';
import {
  Activity,
  ArrowLeft,
  BookOpen,
  Building2,
  CheckCircle2,
  ChevronDown,
  ChevronRight,
  Copy,
  CreditCard,
  Download,
  ExternalLink,
  FileText,
  History,
  Inbox,
  KeyRound,
  Layers,
  LayoutDashboard,
  Lightbulb,
  Lock,
  Mail,
  Menu,
  Newspaper,
  Palette,
  Pencil,
  Plus,
  RefreshCw,
  ScrollText,
  Search,
  Server,
  ShieldAlert,
  ShieldCheck,
  Trash2,
  Upload,
  Users,
  X,
} from 'lucide-react';
import {apiFetch} from '../lib/api.ts';
import {authFetch} from '../lib/firebase.ts';
import {ROLE_LABELS, ROLE_OPTIONS, type StaffRole} from '../shared/permissions.ts';
import type {Department, HospitalBranding, UserProfile} from '../shared/types.ts';
import {useLanguage} from '../contexts/LanguageContext.tsx';
import {AdminOpsConsoleSection} from './AdminOpsConsoleSection.tsx';
import {AdminCpanelDeepSection} from './AdminCpanelDeepSection.tsx';
import {AdminContentCmsSection} from './AdminContentCmsSection.tsx';
import {AdminPlatformAuditSection} from './AdminPlatformAuditSection.tsx';
import {AdminBillingCharts, AdminOverviewCharts} from './AdminOverviewCharts.tsx';
import {CsvImportModal} from './CsvImportModal.tsx';
import {
  AdminBlogModerationSubtab,
  AdminBlogRevisionsModal,
  AdminDepartmentsSection,
  AdminInboxSection,
  AdminSuggestionsSection,
} from './AdminInboxAndTriageSections.tsx';

const AuditView = lazy(() => import('./AuditView.tsx').then((m) => ({default: m.AuditView})));
const BrandingView = lazy(() => import('./BrandingView.tsx').then((m) => ({default: m.BrandingView})));
const EnterpriseSuiteView = lazy(() =>
  import('./EnterpriseSuiteView.tsx').then((m) => ({default: m.EnterpriseSuiteView})),
);

type AdminSection =
  | 'overview'
  | 'forms'
  | 'departments'
  | 'users'
  | 'institutions'
  | 'inbox'
  | 'suggestions'
  | 'blog'
  | 'billing'
  | 'audit'
  | 'branding'
  | 'security'
  | 'platform-audit'
  | 'cpanel-deep'
  | 'content-cms'
  | 'ops';

interface AdminPanelViewProps {
  departments: Department[];
  currentUserEmail: string;
  currentUser?: UserProfile | null;
  branding?: HospitalBranding;
  onSaveBranding?: (next: HospitalBranding) => Promise<void>;
  onToast?: (msg: string) => void;
  onOpenTemplatePreview?: (code: string) => void;
  onOpenTemplateBuilder?: (code: string) => void;
  onOpenPublicBlog?: (slug?: string) => void;
  onInstitutionsChanged?: () => void;
  onDepartmentsChanged?: () => void;
  onDepartmentOverridesChanged?: () => void;
  onBackToWorkspace?: () => void;
}

interface BillingPlanRow {
  code: string;
  name: string;
  monthlyUsdCents: number;
  monthlyXaf: number;
  description: string;
  features: string[];
}

interface PlatformSettingsData {
  slug: string;
  billingEnabled: boolean;
  freeTierNotice: string;
  enabledDemoRoles: string[];
  deletedDemoEmails: string[];
  paypalMode: 'sandbox' | 'live';
  mtnMomoEnvironment: string;
  billingPlans: BillingPlanRow[];
  updatedByEmail: string;
  updatedAt: string;
}

interface AdminOverviewData {
  settings: PlatformSettingsData;
  readiness: {
    status: string;
    database: string;
    tablesPresent: number;
    templatesSeeded: number;
    storage: string;
    smtpConfigured: boolean;
    payments: {paypalConfigured: boolean; mtnMomoConfigured: boolean; mtnMomoCallbackUrl: string | null};
  };
  smtp: {configured: boolean; host: string | null; port: number; from: string | null; hasAuth: boolean};
  counts: {
    templates: number;
    users: number;
    activeUsers: number;
    institutions: number;
    publishedBlogs: number;
    totalBlogs: number;
    transactions: number;
    contactQueued?: number;
    pendingSuggestions?: number;
    totalVisibleComments?: number;
  };
}

interface AdminFormRow {
  id: number;
  code: string;
  title: string;
  departmentCode: string;
  documentType: string;
  category: string;
  currentVersion: string;
  status: string;
  pageSize: string;
  isCustom: boolean;
  downloadCount: number;
  updatedAt: string;
}

interface AdminUserRow {
  id: number;
  uid: string;
  email: string;
  displayName: string;
  role: string;
  departmentCode: string | null;
  jobTitle: string;
  facility: string;
  staffId: string;
  isActive: boolean;
  defaultTenantId: number | null;
  hasPin: boolean;
  hasPassword: boolean;
  mfaEnabled: boolean;
  isDemoAccount: boolean;
  createdAt: string;
}

interface InstitutionRow {
  id: number;
  slug: string;
  name: string;
  region: string;
  complianceProfile: string;
  retentionDefaultYears: number;
  isPrimary: boolean;
  isActive: boolean;
}

interface BlogPostRow {
  id: number;
  slug: string;
  title: string;
  category: string;
  summary: string;
  content: string;
  coverImageUrl?: string;
  authorName: string;
  seoDescription: string;
  seoKeywords?: string;
  featured?: boolean;
  versionNumber?: number;
  status: 'DRAFT' | 'PUBLISHED';
  publishedAt: string | null;
  updatedAt: string;
}

interface PaymentTxRow {
  id: number;
  reference: string;
  provider: string;
  planCode: string;
  amountCents: number;
  currency: string;
  payerIdentifier: string;
  externalId: string;
  status: string;
  createdAt: string;
}

const DEMO_ROLES = [
  {role: 'ADMIN', label: 'Hospital Admin', email: 'admin@opeshealth.demo', staffId: 'STF-101'},
  {role: 'PHYSICIAN', label: 'Attending Physician', email: 'dr.mensah@opeshealth.demo', staffId: 'STF-104'},
  {role: 'NURSE', label: 'Ward Charge Nurse', email: 'nurse.ada@opeshealth.demo', staffId: 'STF-208'},
  {role: 'EXECUTIVE', label: 'Medical Director', email: 'director@opeshealth.demo', staffId: 'STF-102'},
  {role: 'PRINCIPAL_INVESTIGATOR', label: 'Principal Investigator (EDC)', email: 'pi@opeshealth.demo', staffId: 'RES-301'},
  {role: 'CRA_MONITOR', label: 'CRA Monitor & eTMF QA', email: 'cra@opeshealth.demo', staffId: 'RES-302'},
  {role: 'DATA_MANAGER', label: 'Clinical Data Manager (EDC)', email: 'dm@opeshealth.demo', staffId: 'RES-303'},
  {role: 'REGULATORY_INSPECTOR', label: 'Regulatory Inspector (Read-Only)', email: 'inspector@opeshealth.demo', staffId: 'INS-401'},
  {role: 'API_DEVELOPER', label: 'EMR / IHIS API Developer', email: 'developer@opeshealth.demo', staffId: 'DEV-501'},
];

async function downloadAuthenticatedCsv(url: string, fallbackName: string): Promise<void> {
  const res = await authFetch(url);
  if (!res.ok) throw new Error(`Export failed (${res.status}).`);
  const blob = await res.blob();
  const objectUrl = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = objectUrl;
  a.download = fallbackName;
  document.body.appendChild(a);
  a.click();
  a.remove();
  URL.revokeObjectURL(objectUrl);
}

function downloadLocalCsv(filename: string, headers: string[], rows: Array<Array<string | number>>) {
  const escape = (v: string | number) => {
    const raw = String(v ?? '');
    const safe = /^[=+\-@\t\r]/.test(raw) ? `'${raw}` : raw;
    return `"${safe.replace(/"/g, '""')}"`;
  };
  const csv = [headers.join(','), ...rows.map((r) => r.map(escape).join(','))].join('\n');
  const blob = new Blob([csv], {type: 'text/csv;charset=utf-8;'});
  const objectUrl = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = objectUrl;
  a.download = filename;
  document.body.appendChild(a);
  a.click();
  a.remove();
  URL.revokeObjectURL(objectUrl);
}

export function AdminPanelView({
  departments,
  currentUserEmail,
  currentUser,
  branding,
  onSaveBranding,
  onToast,
  onOpenTemplatePreview,
  onOpenTemplateBuilder,
  onOpenPublicBlog,
  onInstitutionsChanged,
  onDepartmentsChanged,
  onDepartmentOverridesChanged,
  onBackToWorkspace,
}: AdminPanelViewProps) {
  const {t, dir} = useLanguage();
  const [section, setSection] = useState<AdminSection>('overview');
  const [mobileNavOpen, setMobileNavOpen] = useState(false);
  const [sidebarQuery, setSidebarQuery] = useState('');
  const [openAdminGroups, setOpenAdminGroups] = useState<Record<string, boolean>>({
    Core: true,
    'Content & Inbox': true,
    'Governance & cPanel': false,
    System: false,
  });
  const [csvImportMode, setCsvImportMode] = useState<'staff' | 'patients' | null>(null);
  const [notice, setNotice] = useState<{tone: 'ok' | 'err'; text: string} | null>(null);

  // Overview state
  const [overview, setOverview] = useState<AdminOverviewData | null>(null);
  const [overviewLoading, setOverviewLoading] = useState(true);
  const [overviewError, setOverviewError] = useState<string | null>(null);
  const [chartsRefreshSignal, setChartsRefreshSignal] = useState(0);
  const [smtpTo, setSmtpTo] = useState(currentUserEmail || '');
  const [smtpBusy, setSmtpBusy] = useState(false);
  const [confirmDeleteDemo, setConfirmDeleteDemo] = useState<string | null>(null);

  // Forms state
  const [formsQ, setFormsQ] = useState('');
  const [formsDept, setFormsDept] = useState('ALL');
  const [formsStatus, setFormsStatus] = useState('ALL');
  const [formsPage, setFormsPage] = useState(1);
  const [formsData, setFormsData] = useState<{total: number; items: AdminFormRow[]}>({total: 0, items: []});
  const [formsLoading, setFormsLoading] = useState(false);
  const [selectedFormCodes, setSelectedFormCodes] = useState<string[]>([]);
  const [confirmDeleteForm, setConfirmDeleteForm] = useState<string | null>(null);

  // Users state
  const [usersList, setUsersList] = useState<AdminUserRow[]>([]);
  const [usersQ, setUsersQ] = useState('');
  const [usersRoleFilter, setUsersRoleFilter] = useState('ALL');
  const [usersLoading, setUsersLoading] = useState(false);
  const [showNewUserForm, setShowNewUserForm] = useState(false);
  const [newUser, setNewUser] = useState({
    displayName: '',
    email: '',
    staffId: '',
    role: 'PHYSICIAN' as StaffRole,
    departmentCode: 'IM',
    jobTitle: '',
    password: '',
    pin: '',
  });
  const [editingUser, setEditingUser] = useState<{
    id: number;
    email: string;
    displayName: string;
    role: StaffRole;
    departmentCode: string;
    jobTitle: string;
    facility: string;
    defaultTenantId: string;
    isActive: boolean;
    password: string;
    pin: string;
  } | null>(null);
  const [confirmDeleteUserId, setConfirmDeleteUserId] = useState<number | null>(null);

  // Institutions state
  const [institutions, setInstitutions] = useState<InstitutionRow[]>([]);
  const [instLoading, setInstLoading] = useState(false);
  const [showNewInst, setShowNewInst] = useState(false);
  const [newInst, setNewInst] = useState({
    name: '',
    region: '',
    complianceProfile: 'HIPAA_ISO15489',
    retentionDefaultYears: 7,
    isPrimary: false,
  });
  const [editingInst, setEditingInst] = useState<InstitutionRow | null>(null);
  const [confirmDeleteInstId, setConfirmDeleteInstId] = useState<number | null>(null);

  // Blog state
  const [blogSubtab, setBlogSubtab] = useState<'articles' | 'comments'>('articles');
  const [blogPosts, setBlogPosts] = useState<BlogPostRow[]>([]);
  const [blogQ, setBlogQ] = useState('');
  const [blogLoading, setBlogLoading] = useState(false);
  const [editingPost, setEditingPost] = useState<(Partial<BlogPostRow> & {changeSummary?: string}) | null>(null);
  const [revisionsPost, setRevisionsPost] = useState<{id: number; title: string} | null>(null);
  const [confirmDeleteBlogId, setConfirmDeleteBlogId] = useState<number | null>(null);

  // Billing state
  const [paymentsData, setPaymentsData] = useState<{
    billingEnabled: boolean;
    freeTierNotice: string;
    paypalMode: 'sandbox' | 'live';
    mtnMomoEnvironment: string;
    plans: BillingPlanRow[];
    readiness: {paypalConfigured: boolean; mtnMomoConfigured: boolean; mtnMomoCallbackUrl: string | null};
    transactions: PaymentTxRow[];
  } | null>(null);
  const [billingLoading, setBillingLoading] = useState(false);
  const [txStatusFilter, setTxStatusFilter] = useState('ALL');
  const [draftFreeNotice, setDraftFreeNotice] = useState('');
  const [draftPlans, setDraftPlans] = useState<BillingPlanRow[]>([]);
  const [editingPlans, setEditingPlans] = useState(false);
  const [testPlanCode, setTestPlanCode] = useState('MULTI_CAMPUS_PRO');
  const [testMsisdn, setTestMsisdn] = useState('237670000000');
  const [paymentBusy, setPaymentBusy] = useState(false);

  const flash = useCallback((tone: 'ok' | 'err', text: string) => {
    setNotice({tone, text});
  }, []);

  const loadOverview = useCallback(async () => {
    setOverviewLoading(true);
    setOverviewError(null);
    try {
      const data = await apiFetch<AdminOverviewData>('/api/v1/admin/overview');
      setOverview(data);
    } catch (err) {
      const message = err instanceof Error ? err.message : 'Unable to load admin overview.';
      setOverviewError(message);
      flash('err', message);
    } finally {
      setOverviewLoading(false);
    }
  }, [flash]);

  const loadForms = useCallback(async () => {
    setFormsLoading(true);
    try {
      const params = new URLSearchParams({
        page: String(formsPage),
        limit: '25',
      });
      if (formsQ.trim()) params.set('q', formsQ.trim());
      if (formsDept !== 'ALL') params.set('department', formsDept);
      if (formsStatus !== 'ALL') params.set('status', formsStatus);
      const data = await apiFetch<{total: number; items: AdminFormRow[]}>(`/api/v1/admin/forms?${params.toString()}`);
      setFormsData(data);
    } catch (err) {
      flash('err', err instanceof Error ? err.message : 'Failed to load forms catalog.');
    } finally {
      setFormsLoading(false);
    }
  }, [formsQ, formsDept, formsStatus, formsPage, flash]);

  const loadUsers = useCallback(async () => {
    setUsersLoading(true);
    try {
      const [staffRes, instRes] = await Promise.all([
        apiFetch<{users: AdminUserRow[]}>('/api/v1/admin/staff'),
        apiFetch<{institutions: InstitutionRow[]}>('/api/v1/admin/institutions').catch(() => ({institutions: []})),
      ]);
      setUsersList(staffRes.users);
      if (instRes.institutions.length > 0) setInstitutions(instRes.institutions);
    } catch (err) {
      flash('err', err instanceof Error ? err.message : 'Failed to load staff users.');
    } finally {
      setUsersLoading(false);
    }
  }, [flash]);

  const loadInstitutions = useCallback(async () => {
    setInstLoading(true);
    try {
      const data = await apiFetch<{institutions: InstitutionRow[]}>('/api/v1/admin/institutions');
      setInstitutions(data.institutions);
    } catch (err) {
      flash('err', err instanceof Error ? err.message : 'Failed to load institutions.');
    } finally {
      setInstLoading(false);
    }
  }, [flash]);

  const loadBlog = useCallback(async () => {
    setBlogLoading(true);
    try {
      const data = await apiFetch<{posts: BlogPostRow[]}>('/api/v1/admin/blog');
      setBlogPosts(data.posts);
    } catch (err) {
      flash('err', err instanceof Error ? err.message : 'Failed to load blog articles.');
    } finally {
      setBlogLoading(false);
    }
  }, [flash]);

  const loadBilling = useCallback(async () => {
    setBillingLoading(true);
    try {
      const data = await apiFetch<NonNullable<typeof paymentsData>>('/api/v1/admin/payments');
      setPaymentsData(data);
      setDraftFreeNotice(data.freeTierNotice);
      setDraftPlans(data.plans.map((p) => ({...p, features: [...(p.features || [])]})));
    } catch (err) {
      flash('err', err instanceof Error ? err.message : 'Failed to load billing settings.');
    } finally {
      setBillingLoading(false);
    }
  }, [flash]);

  useEffect(() => {
    void loadOverview();
  }, [loadOverview]);

  useEffect(() => {
    if (section === 'overview') void loadOverview();
    if (section === 'forms') void loadForms();
    if (section === 'users') void loadUsers();
    if (section === 'institutions') void loadInstitutions();
    if (section === 'blog') void loadBlog();
    if (section === 'billing') void loadBilling();
  }, [section, loadOverview, loadForms, loadUsers, loadInstitutions, loadBlog, loadBilling]);

  useEffect(() => {
    if (section !== 'forms') return;
    const timer = setTimeout(() => {
      void loadForms();
    }, 180);
    return () => clearTimeout(timer);
  }, [formsQ, formsDept, formsStatus, formsPage, section, loadForms]);

  // ── Actions ───────────────────────────────────────────────────────────────

  const toggleDemoRole = async (role: string) => {
    if (!overview) return;
    const enabled = overview.settings.enabledDemoRoles;
    const next = enabled.includes(role) ? enabled.filter((r) => r !== role) : [...enabled, role];
    try {
      const res = await apiFetch<{settings: PlatformSettingsData}>('/api/v1/admin/settings', {
        method: 'PUT',
        body: JSON.stringify({enabledDemoRoles: next}),
      });
      setOverview((prev) => (prev ? {...prev, settings: res.settings} : prev));
      flash('ok', `Demo login for ${role} ${next.includes(role) ? 'enabled' : 'hidden'} on the sign-in screen.`);
    } catch (err) {
      flash('err', err instanceof Error ? err.message : 'Failed to update demo login setting.');
    }
  };

  const handleDeleteDemoRole = async (role: string) => {
    try {
      const res = await apiFetch<{settings: PlatformSettingsData}>(`/api/v1/admin/demo-accounts/${role}`, {
        method: 'DELETE',
      });
      setOverview((prev) => (prev ? {...prev, settings: res.settings} : prev));
      setConfirmDeleteDemo(null);
      flash('ok', `Demo ${role} account permanently deleted from database and removed from login screen.`);
    } catch (err) {
      flash('err', err instanceof Error ? err.message : 'Could not delete demo account.');
    }
  };

  const handleRestoreDemoRole = async (role: string) => {
    try {
      const res = await apiFetch<{settings: PlatformSettingsData}>(`/api/v1/admin/demo-accounts/${role}/restore`, {
        method: 'POST',
      });
      setOverview((prev) => (prev ? {...prev, settings: res.settings} : prev));
      flash('ok', `Demo ${role} account restored and re-enabled.`);
    } catch (err) {
      flash('err', err instanceof Error ? err.message : 'Could not restore demo account.');
    }
  };

  const handleSendTestSmtp = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!smtpTo.trim()) return;
    setSmtpBusy(true);
    try {
      const res = await apiFetch<{result: {status: string; provider: string; deliveryError?: string}}>(
        '/api/v1/admin/smtp/test',
        {method: 'POST', body: JSON.stringify({toEmail: smtpTo.trim()})},
      );
      if (res.result.status === 'FAILED') {
        flash('err', `SMTP delivery failed (${res.result.provider}): ${res.result.deliveryError || 'Check credentials.'}`);
      } else {
        flash('ok', `Test email logged/sent via ${res.result.provider} (Status: ${res.result.status}).`);
      }
    } catch (err) {
      flash('err', err instanceof Error ? err.message : 'SMTP test failed.');
    } finally {
      setSmtpBusy(false);
    }
  };

  const handleFormStatusChange = async (code: string, status: 'ACTIVE' | 'DRAFT' | 'RETIRED') => {
    try {
      await apiFetch(`/api/v1/admin/forms/${encodeURIComponent(code)}/status`, {
        method: 'PATCH',
        body: JSON.stringify({status}),
      });
      flash('ok', `Form ${code} status set to ${status}.`);
      void loadForms();
    } catch (err) {
      flash('err', err instanceof Error ? err.message : 'Unable to update form status.');
    }
  };

  const handleCloneForm = async (code: string) => {
    try {
      const res = await apiFetch<{template: {code: string}}>(`/api/v1/admin/forms/${encodeURIComponent(code)}/clone`, {
        method: 'POST',
      });
      flash('ok', `Cloned ${code} into draft template ${res.template.code}.`);
      void loadForms();
    } catch (err) {
      flash('err', err instanceof Error ? err.message : 'Unable to clone form.');
    }
  };

  const handleBulkFormStatus = async (status: 'ACTIVE' | 'DRAFT' | 'RETIRED') => {
    if (selectedFormCodes.length === 0) return;
    try {
      const res = await apiFetch<{updatedCount: number}>('/api/v1/admin/forms/bulk-status', {
        method: 'POST',
        body: JSON.stringify({codes: selectedFormCodes, status}),
      });
      setSelectedFormCodes([]);
      flash('ok', `Updated ${res.updatedCount} selected form(s) to ${status}.`);
      void loadForms();
    } catch (err) {
      flash('err', err instanceof Error ? err.message : 'Bulk status update failed.');
    }
  };

  const handleFormDelete = async (code: string) => {
    try {
      const res = await apiFetch<{deleted: boolean; retiredInstead?: boolean; message?: string}>(
        `/api/v1/admin/forms/${encodeURIComponent(code)}`,
        {method: 'DELETE'},
      );
      setConfirmDeleteForm(null);
      flash('ok', res.retiredInstead ? res.message || `${code} retired safely.` : `Form ${code} permanently deleted.`);
      void loadForms();
    } catch (err) {
      flash('err', err instanceof Error ? err.message : 'Unable to delete form.');
    }
  };

  const handleCreateUser = async (e: React.FormEvent) => {
    e.preventDefault();
    try {
      await apiFetch('/api/v1/admin/staff', {
        method: 'POST',
        body: JSON.stringify(newUser),
      });
      setShowNewUserForm(false);
      setNewUser({
        displayName: '',
        email: '',
        staffId: '',
        role: 'PHYSICIAN',
        departmentCode: 'IM',
        jobTitle: '',
        password: '',
        pin: '',
      });
      flash('ok', 'Staff account created and ready for Password / PIN sign-in.');
      void loadUsers();
    } catch (err) {
      flash('err', err instanceof Error ? err.message : 'Failed to create staff account.');
    }
  };

  const handleUpdateUserField = async (id: number, patch: Record<string, unknown>, label: string) => {
    try {
      await apiFetch(`/api/v1/admin/users/${id}`, {
        method: 'PATCH',
        body: JSON.stringify(patch),
      });
      flash('ok', label);
      void loadUsers();
    } catch (err) {
      flash('err', err instanceof Error ? err.message : 'Failed to update user.');
    }
  };

  const handleSaveUserEdit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!editingUser) return;
    try {
      const patch: Record<string, unknown> = {
        displayName: editingUser.displayName,
        role: editingUser.role,
        departmentCode: editingUser.departmentCode || null,
        jobTitle: editingUser.jobTitle,
        facility: editingUser.facility,
        defaultTenantId: editingUser.defaultTenantId ? Number(editingUser.defaultTenantId) : null,
        isActive: editingUser.isActive,
      };
      if (editingUser.password.trim()) patch['password'] = editingUser.password.trim();
      if (editingUser.pin.trim()) patch['pin'] = editingUser.pin.trim();
      await apiFetch(`/api/v1/admin/users/${editingUser.id}`, {
        method: 'PATCH',
        body: JSON.stringify(patch),
      });
      setEditingUser(null);
      flash('ok', 'Staff account updated successfully.');
      void loadUsers();
    } catch (err) {
      flash('err', err instanceof Error ? err.message : 'Failed to save staff account changes.');
    }
  };

  const handleResetUserMfa = async (id: number) => {
    try {
      await apiFetch(`/api/v1/admin/users/${id}/reset-mfa`, {method: 'POST'});
      flash('ok', 'Authenticator MFA reset for staff member.');
      void loadUsers();
    } catch (err) {
      flash('err', err instanceof Error ? err.message : 'Failed to reset MFA.');
    }
  };

  const handleDeleteUser = async (id: number) => {
    try {
      await apiFetch(`/api/v1/admin/users/${id}`, {method: 'DELETE'});
      setConfirmDeleteUserId(null);
      flash('ok', 'Staff account removed.');
      void loadUsers();
    } catch (err) {
      flash('err', err instanceof Error ? err.message : 'Could not delete staff account.');
    }
  };

  const handleCreateInstitution = async (e: React.FormEvent) => {
    e.preventDefault();
    try {
      await apiFetch('/api/v1/admin/institutions', {
        method: 'POST',
        body: JSON.stringify(newInst),
      });
      setShowNewInst(false);
      setNewInst({name: '', region: '', complianceProfile: 'HIPAA_ISO15489', retentionDefaultYears: 7, isPrimary: false});
      flash('ok', 'Hospital institution / campus added.');
      void loadInstitutions();
      onInstitutionsChanged?.();
    } catch (err) {
      flash('err', err instanceof Error ? err.message : 'Failed to create institution.');
    }
  };

  const handleUpdateInstitution = async (id: number, patch: Record<string, unknown>, label: string) => {
    try {
      await apiFetch(`/api/v1/admin/institutions/${id}`, {
        method: 'PATCH',
        body: JSON.stringify(patch),
      });
      flash('ok', label);
      void loadInstitutions();
      onInstitutionsChanged?.();
    } catch (err) {
      flash('err', err instanceof Error ? err.message : 'Failed to update institution.');
    }
  };

  const handleSaveInstEdit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!editingInst) return;
    try {
      await apiFetch(`/api/v1/admin/institutions/${editingInst.id}`, {
        method: 'PATCH',
        body: JSON.stringify({
          name: editingInst.name,
          region: editingInst.region,
          complianceProfile: editingInst.complianceProfile,
          retentionDefaultYears: Number(editingInst.retentionDefaultYears) || 7,
          isPrimary: editingInst.isPrimary,
          isActive: editingInst.isActive,
        }),
      });
      setEditingInst(null);
      flash('ok', 'Institution details updated.');
      void loadInstitutions();
      onInstitutionsChanged?.();
    } catch (err) {
      flash('err', err instanceof Error ? err.message : 'Failed to save institution changes.');
    }
  };

  const handleDeleteInstitution = async (id: number) => {
    try {
      await apiFetch(`/api/v1/admin/institutions/${id}`, {method: 'DELETE'});
      setConfirmDeleteInstId(null);
      flash('ok', 'Institution deleted.');
      void loadInstitutions();
      onInstitutionsChanged?.();
    } catch (err) {
      flash('err', err instanceof Error ? err.message : 'Unable to delete institution.');
    }
  };

  const handleSaveBlogPost = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!editingPost) return;
    try {
      const payload = {
        title: editingPost.title || '',
        slug: editingPost.slug || undefined,
        category: editingPost.category || 'Clinical Governance',
        summary: editingPost.summary || '',
        content: editingPost.content || '',
        coverImageUrl: editingPost.coverImageUrl || '',
        seoDescription: editingPost.seoDescription || editingPost.summary || '',
        seoKeywords: editingPost.seoKeywords || '',
        featured: Boolean(editingPost.featured),
        changeSummary: editingPost.changeSummary || undefined,
        status: editingPost.status || 'DRAFT',
      };
      if (editingPost.id) {
        await apiFetch(`/api/v1/admin/blog/${editingPost.id}`, {
          method: 'PUT',
          body: JSON.stringify(payload),
        });
        flash('ok', 'Blog article updated and new revision recorded.');
      } else {
        await apiFetch('/api/v1/admin/blog', {
          method: 'POST',
          body: JSON.stringify(payload),
        });
        flash('ok', 'Blog article published/saved.');
      }
      setEditingPost(null);
      void loadBlog();
    } catch (err) {
      flash('err', err instanceof Error ? err.message : 'Unable to save blog article.');
    }
  };

  const handleDeleteBlogPost = async (id: number) => {
    try {
      await apiFetch(`/api/v1/admin/blog/${id}`, {method: 'DELETE'});
      setConfirmDeleteBlogId(null);
      flash('ok', 'Blog article deleted.');
      void loadBlog();
    } catch (err) {
      flash('err', err instanceof Error ? err.message : 'Failed to delete blog article.');
    }
  };

  const handleUpdateBillingSettings = async (patch: Record<string, unknown>, label: string) => {
    try {
      await apiFetch('/api/v1/admin/settings', {
        method: 'PUT',
        body: JSON.stringify(patch),
      });
      flash('ok', label);
      void loadBilling();
    } catch (err) {
      flash('err', err instanceof Error ? err.message : 'Failed to update billing configuration.');
    }
  };

  const handleSavePlansAndNotice = async () => {
    await handleUpdateBillingSettings(
      {
        freeTierNotice: draftFreeNotice.trim(),
        billingPlans: draftPlans,
      },
      'Subscription plans and public billing notice saved.',
    );
    setEditingPlans(false);
  };

  const handleUpdateTxStatus = async (id: number, status: string) => {
    try {
      await apiFetch(`/api/v1/admin/payments/${id}/status`, {
        method: 'PATCH',
        body: JSON.stringify({status}),
      });
      flash('ok', `Transaction updated to ${status}.`);
      void loadBilling();
    } catch (err) {
      flash('err', err instanceof Error ? err.message : 'Failed to update transaction status.');
    }
  };

  const handleTestPayPalOrder = async () => {
    setPaymentBusy(true);
    try {
      const res = await apiFetch<{orderId: string; approveUrl: string | null}>('/api/v1/payments/paypal/create-order', {
        method: 'POST',
        body: JSON.stringify({planCode: testPlanCode, currency: 'USD'}),
      });
      flash('ok', `PayPal Order ${res.orderId} created cleanly. Check transaction ledger below.`);
      void loadBilling();
    } catch (err) {
      flash('err', err instanceof Error ? err.message : 'PayPal order test failed.');
    } finally {
      setPaymentBusy(false);
    }
  };

  const handleTestMtnMomo = async () => {
    setPaymentBusy(true);
    try {
      const res = await apiFetch<{reference: string}>('/api/v1/payments/mtn-momo/request-to-pay', {
        method: 'POST',
        body: JSON.stringify({planCode: testPlanCode, msisdn: testMsisdn, currency: 'XAF'}),
      });
      flash('ok', `MTN MoMo Request-to-Pay submitted (Ref: ${res.reference}).`);
      void loadBilling();
    } catch (err) {
      flash('err', err instanceof Error ? err.message : 'MTN MoMo request failed.');
    } finally {
      setPaymentBusy(false);
    }
  };

  const sidebarGroups: Array<{
    heading: string;
    items: Array<{id: AdminSection; label: string; icon: typeof LayoutDashboard; color: string; badge?: number}>;
  }> = [
    {
      heading: 'Core',
      items: [
        {id: 'overview', label: t('adm.tabOverview'), icon: LayoutDashboard, color: 'text-navy'},
        {id: 'forms', label: t('adm.tabForms'), icon: FileText, color: 'text-navy'},
        {id: 'departments', label: 'Departments', icon: Layers, color: 'text-navy'},
        {id: 'users', label: t('adm.tabUsers'), icon: Users, color: 'text-navy'},
        {id: 'institutions', label: t('adm.tabInstitutions'), icon: Building2, color: 'text-navy'},
      ],
    },
    {
      heading: 'Content & Inbox',
      items: [
        {
          id: 'inbox',
          label: 'Inbox & Messages',
          icon: Inbox,
          color: 'text-teal-clinical',
          badge: overview?.counts.contactQueued || 0,
        },
        {
          id: 'suggestions',
          label: 'Suggestions Queue',
          icon: Lightbulb,
          color: 'text-teal-clinical',
          badge: overview?.counts.pendingSuggestions || 0,
        },
        {id: 'blog', label: t('adm.tabBlog'), icon: Newspaper, color: 'text-navy'},
      ],
    },
    {
      heading: 'Governance & cPanel',
      items: [
        {id: 'billing', label: t('adm.tabBilling'), icon: CreditCard, color: 'text-navy'},
        {id: 'audit', label: 'Audit & Hash Chain', icon: ScrollText, color: 'text-navy'},
        ...(branding && onSaveBranding
          ? [{id: 'branding' as AdminSection, label: 'Branding & Seals', icon: Palette, color: 'text-navy'}]
          : []),
        ...(currentUser
          ? [{id: 'security' as AdminSection, label: 'Security & Enterprise', icon: Lock, color: 'text-teal-clinical'}]
          : []),
      ],
    },
    {
      heading: 'System',
      items: [
        {id: 'platform-audit', label: 'Platform Audit', icon: ShieldCheck, color: 'text-teal-clinical'},
        {id: 'content-cms', label: 'FAQ & How-To CMS', icon: BookOpen, color: 'text-navy'},
        {id: 'cpanel-deep', label: 'Sessions, Flags & Logs', icon: KeyRound, color: 'text-navy'},
        {id: 'ops', label: t('adm.tabOps'), icon: Server, color: 'text-navy'},
      ],
    },
  ];

  const toggleAdminGroup = (heading: string) => {
    setOpenAdminGroups((prev) => ({...prev, [heading]: !prev[heading]}));
  };

  const filteredUsers = usersList.filter((u) => {
    if (usersRoleFilter !== 'ALL' && u.role !== usersRoleFilter) return false;
    if (!usersQ.trim()) return true;
    const q = usersQ.toLowerCase();
    return (
      u.displayName.toLowerCase().includes(q) ||
      u.email.toLowerCase().includes(q) ||
      u.staffId.toLowerCase().includes(q) ||
      u.role.toLowerCase().includes(q)
    );
  });

  const filteredBlogPosts = blogPosts.filter((p) => {
    if (!blogQ.trim()) return true;
    const q = blogQ.toLowerCase();
    return (
      p.title.toLowerCase().includes(q) ||
      p.slug.toLowerCase().includes(q) ||
      p.category.toLowerCase().includes(q)
    );
  });

  const filteredTransactions = (paymentsData?.transactions ?? []).filter(
    (tx) => txStatusFilter === 'ALL' || tx.status === txStatusFilter,
  );

  const allPageFormsSelected =
    formsData.items.length > 0 && formsData.items.every((f) => selectedFormCodes.includes(f.code));

  const activeGroup =
    sidebarGroups.find((g) => g.items.some((item) => item.id === section)) ?? sidebarGroups[0];
  const activeNavItem =
    activeGroup.items.find((item) => item.id === section) ?? sidebarGroups[0].items[0];
  const ActiveNavIcon = activeNavItem.icon;

  const trimmedNavQuery = sidebarQuery.trim().toLowerCase();
  const filteredSidebarGroups = trimmedNavQuery
    ? sidebarGroups
        .map((group) => ({
          ...group,
          items: group.items.filter(
            (item) =>
              item.label.toLowerCase().includes(trimmedNavQuery) ||
              group.heading.toLowerCase().includes(trimmedNavQuery),
          ),
        }))
        .filter((group) => group.items.length > 0)
    : sidebarGroups;

  const handleSidebarSearchKeyDown = (e: React.KeyboardEvent<HTMLInputElement>) => {
    if (e.key === 'Enter') {
      const firstMatch = filteredSidebarGroups[0]?.items[0];
      if (firstMatch) {
        setSection(firstMatch.id);
        setNotice(null);
        setMobileNavOpen(false);
      }
    } else if (e.key === 'Escape') {
      setSidebarQuery('');
    }
  };

  return (
    <div dir={dir} className="bg-slate-50/60 min-h-[calc(100vh-3.5rem)] flex flex-col lg:flex-row">
      {/* Mobile / Tablet Compact Section Picker */}
      <div className="lg:hidden bg-white border-b border-slate-200">
        <div className="px-3 sm:px-5 py-2.5 flex items-center justify-between gap-3">
          <div className="flex items-center gap-2.5 min-w-0">
            <ActiveNavIcon className={`w-4 h-4 shrink-0 ${activeNavItem.color}`} />
            <div className="min-w-0">
              <div className="text-[11px] text-slate-500 truncate">
                Platform cPanel · {activeGroup.heading}
              </div>
              <div className="text-sm font-bold text-navy truncate">{activeNavItem.label}</div>
            </div>
          </div>
          <button
            type="button"
            onClick={() => setMobileNavOpen((prev) => !prev)}
            aria-expanded={mobileNavOpen}
            aria-controls="admin-mobile-nav-drawer"
            className="inline-flex items-center gap-1.5 h-9 px-3 rounded-md border border-slate-300 bg-white text-xs font-semibold text-navy hover:border-navy shrink-0 cursor-pointer whitespace-nowrap"
          >
            {mobileNavOpen ? <X className="w-3.5 h-3.5" /> : <Menu className="w-3.5 h-3.5" />}
            Sections
            <ChevronDown className={`w-3.5 h-3.5 transition-transform ${mobileNavOpen ? 'rotate-180' : ''}`} />
          </button>
        </div>

        {mobileNavOpen && (
          <nav
            id="admin-mobile-nav-drawer"
            aria-label="Admin sections mobile menu"
            className="border-t border-slate-200 bg-slate-50 p-3 max-h-[72vh] overflow-y-auto space-y-2.5"
          >
            <div className="relative">
              <Search className="w-3.5 h-3.5 text-slate-400 absolute start-2.5 top-1/2 -translate-y-1/2 pointer-events-none" />
              <input
                type="text"
                value={sidebarQuery}
                onChange={(e) => setSidebarQuery(e.target.value)}
                onKeyDown={handleSidebarSearchKeyDown}
                placeholder="Jump to admin section…"
                aria-label="Filter admin sections"
                className="w-full h-9 ps-8 pe-8 rounded-md border border-slate-300 bg-white text-xs text-slate-900 placeholder:text-slate-400 focus:border-navy focus:outline-none"
              />
              {sidebarQuery && (
                <button
                  type="button"
                  onClick={() => setSidebarQuery('')}
                  aria-label="Clear section search"
                  className="p-1 text-slate-400 hover:text-navy absolute end-1.5 top-1/2 -translate-y-1/2 cursor-pointer"
                >
                  <X className="w-3.5 h-3.5" />
                </button>
              )}
            </div>
            {filteredSidebarGroups.length === 0 ? (
              <div className="text-xs text-slate-500 px-2 py-3">
                No sections match &ldquo;{sidebarQuery}&rdquo;.
              </div>
            ) : (
              <div className="space-y-1.5">
                {filteredSidebarGroups.map((group) => {
                  const hasActive = group.items.some((item) => item.id === section);
                  const isOpen = Boolean(trimmedNavQuery) || hasActive || Boolean(openAdminGroups[group.heading]);
                  return (
                    <div key={group.heading} className="rounded-md border border-slate-200 bg-white overflow-hidden">
                      <button
                        type="button"
                        onClick={() => toggleAdminGroup(group.heading)}
                        aria-expanded={isOpen}
                        className="w-full px-3 py-2 flex items-center justify-between text-xs font-semibold text-navy hover:bg-slate-50 cursor-pointer"
                      >
                        <span>{group.heading}</span>
                        <span className="inline-flex items-center gap-1.5 text-[11px] font-mono text-slate-400">
                          {group.items.length}
                          <ChevronDown className={`w-3.5 h-3.5 transition-transform ${isOpen ? 'rotate-180' : ''}`} />
                        </span>
                      </button>
                      {isOpen && (
                        <div className="border-t border-slate-100 p-1.5 space-y-0.5">
                          {group.items.map((item) => {
                            const Icon = item.icon;
                            const active = section === item.id;
                            return (
                              <button
                                key={item.id}
                                type="button"
                                onClick={() => {
                                  setSection(item.id);
                                  setNotice(null);
                                  setMobileNavOpen(false);
                                }}
                                className={`w-full flex items-center justify-between gap-2 px-2.5 py-2 min-h-[40px] rounded-md text-xs font-medium transition-colors cursor-pointer ${
                                  active
                                    ? 'bg-navy text-white font-semibold'
                                    : 'text-slate-700 hover:bg-slate-50'
                                }`}
                              >
                                <span className="flex items-center gap-2 min-w-0">
                                  <Icon className={`w-4 h-4 shrink-0 ${active ? 'text-white' : item.color}`} />
                                  <span className="truncate">{item.label}</span>
                                </span>
                                {typeof item.badge === 'number' && item.badge > 0 && (
                                  <span
                                    className={`text-[11px] font-mono font-bold tabular-nums ${
                                      active ? 'text-white/90' : 'text-teal-clinical'
                                    }`}
                                  >
                                    {item.badge}
                                  </span>
                                )}
                              </button>
                            );
                          })}
                        </div>
                      )}
                    </div>
                  );
                })}
              </div>
            )}
            {onBackToWorkspace && (
              <div className="pt-2 border-t border-slate-200">
                <button
                  type="button"
                  onClick={() => {
                    setMobileNavOpen(false);
                    onBackToWorkspace();
                  }}
                  className="inline-flex items-center gap-1.5 h-9 px-3 rounded-md border border-slate-300 bg-white text-xs font-semibold text-navy hover:border-navy cursor-pointer whitespace-nowrap"
                >
                  <ArrowLeft className="w-3.5 h-3.5 rtl:rotate-180" />
                  Back to Workspace
                </button>
              </div>
            )}
          </nav>
        )}
      </div>

      {/* Dedicated Sticky Left cPanel Sidebar (Desktop) */}
      <aside className="hidden lg:flex lg:flex-col lg:w-[248px] xl:w-[260px] lg:shrink-0 lg:sticky lg:top-14 lg:h-[calc(100vh-3.5rem)] bg-white border-e border-slate-200">
        <div className="px-4 py-4 border-b border-slate-200 shrink-0 space-y-3">
          <div>
            <div className="text-[11px] font-medium text-slate-500">
              Unified Platform cPanel
            </div>
            <h1 className="font-display text-base font-bold text-navy mt-0.5">
              Admin Control Panel
            </h1>
          </div>
          <div className="relative">
            <Search className="w-3.5 h-3.5 text-slate-400 absolute start-2.5 top-1/2 -translate-y-1/2 pointer-events-none" />
            <input
              type="text"
              value={sidebarQuery}
              onChange={(e) => setSidebarQuery(e.target.value)}
              onKeyDown={handleSidebarSearchKeyDown}
              placeholder="Search sections (Enter to jump)"
              aria-label="Filter admin sections"
              className="w-full h-8 ps-8 pe-7 rounded-md border border-slate-200 bg-slate-50 text-xs text-slate-900 placeholder:text-slate-400 focus:bg-white focus:border-navy focus:outline-none"
            />
            {sidebarQuery && (
              <button
                type="button"
                onClick={() => setSidebarQuery('')}
                aria-label="Clear section search"
                className="p-0.5 text-slate-400 hover:text-navy absolute end-1.5 top-1/2 -translate-y-1/2 cursor-pointer"
              >
                <X className="w-3.5 h-3.5" />
              </button>
            )}
          </div>
        </div>
        <nav
          aria-label="Admin sections"
          className="flex-1 overflow-y-auto p-2.5 space-y-4"
        >
          {filteredSidebarGroups.length === 0 ? (
            <div className="px-3 py-6 text-center text-xs text-slate-500">
              No sections match &ldquo;{sidebarQuery}&rdquo;.
            </div>
          ) : filteredSidebarGroups.map((group) => {
            const hasActive = group.items.some((item) => item.id === section);
            const isOpen = Boolean(trimmedNavQuery) || hasActive || Boolean(openAdminGroups[group.heading]);
            return (
              <div key={group.heading} className="space-y-0.5">
                <button
                  type="button"
                  onClick={() => toggleAdminGroup(group.heading)}
                  aria-expanded={isOpen}
                  className="w-full px-3 py-1.5 flex items-center justify-between text-[11px] font-semibold text-slate-500 hover:text-navy rounded-md cursor-pointer"
                >
                  <span>{group.heading}</span>
                  <ChevronDown className={`w-3.5 h-3.5 text-slate-400 transition-transform ${isOpen ? 'rotate-180' : ''}`} />
                </button>
                {isOpen && group.items.map((item) => {
                  const Icon = item.icon;
                  const active = section === item.id;
                  return (
                    <button
                      key={item.id}
                      type="button"
                      onClick={() => {
                        setSection(item.id);
                        setNotice(null);
                      }}
                      className={`w-full flex items-center justify-between gap-2 px-3 py-2 min-h-[38px] rounded-md text-[13px] font-medium transition-colors cursor-pointer whitespace-nowrap ${
                        active ? 'bg-navy text-white font-semibold' : 'text-slate-700 hover:bg-slate-100'
                      }`}
                    >
                      <span className="flex items-center gap-2.5 min-w-0">
                        <Icon className={`w-4 h-4 shrink-0 ${active ? 'text-white' : item.color}`} />
                        <span className="truncate">{item.label}</span>
                      </span>
                      {typeof item.badge === 'number' && item.badge > 0 && (
                        <span
                          className={`text-[11px] font-mono font-bold tabular-nums ${
                            active ? 'text-white/90' : 'text-teal-clinical'
                          }`}
                        >
                          {item.badge}
                        </span>
                      )}
                    </button>
                  );
                })}
              </div>
            );
          })}
        </nav>
        <div className="px-4 py-3 border-t border-slate-200 text-[11px] text-slate-500 shrink-0 truncate">
          Signed in as <span className="font-medium text-navy">{currentUserEmail}</span>
        </div>
      </aside>

      {/* Main Admin Workspace */}
      <div className="flex-1 min-w-0 w-full max-w-[1680px] p-3 sm:p-5 lg:p-6 xl:p-7 space-y-5">
        {/* Contextual Workspace Breadcrumb */}
        <div className="hidden sm:flex items-center justify-between gap-3 pb-3 border-b border-slate-200 text-xs text-slate-500">
          <div className="flex items-center gap-1.5 min-w-0">
            <span className="truncate">Platform cPanel</span>
            <ChevronRight className="w-3.5 h-3.5 text-slate-400 shrink-0" />
            <span className="truncate">{activeGroup.heading}</span>
            <ChevronRight className="w-3.5 h-3.5 text-slate-400 shrink-0" />
            <span className="font-semibold text-navy truncate">{activeNavItem.label}</span>
          </div>
          {overview && (
            <div className="flex items-center gap-2 shrink-0 text-[11px] text-slate-500 tabular-nums whitespace-nowrap">
              <span>{overview.readiness.tablesPresent} DB tables</span>
              <span aria-hidden="true">·</span>
              <span className={overview.settings.billingEnabled ? 'text-navy font-medium' : 'text-emerald-700 font-medium'}>
                {overview.settings.billingEnabled ? 'Billing active' : 'Free tier mode'}
              </span>
            </div>
          )}
        </div>

        {notice && (
          <div
            className={`flex items-center justify-between gap-3 rounded-md border px-4 py-3 text-xs ${
              notice.tone === 'ok'
                ? 'border-emerald-200 bg-emerald-50 text-emerald-900'
                : 'border-red-200 bg-red-50 text-red-900'
            }`}
          >
            <div className="flex items-center gap-2 min-w-0">
              {notice.tone === 'ok' ? (
                <CheckCircle2 className="w-4 h-4 text-slate-700 shrink-0" />
              ) : (
                <ShieldAlert className="w-4 h-4 text-slate-700 shrink-0" />
              )}
              <span className="break-words">{notice.text}</span>
            </div>
            <button
              type="button"
              onClick={() => setNotice(null)}
              className="text-slate-500 hover:text-slate-800 cursor-pointer shrink-0"
              aria-label="Dismiss message"
            >
              <X className="w-4 h-4" />
            </button>
          </div>
        )}

        {/* ── 1. OVERVIEW & LAUNCH CONTROLS ─────────────────────────────────── */}
        {section === 'overview' && (
          <div className="space-y-6">
            <div className="flex flex-wrap items-center justify-between gap-3">
              <div>
                <h2 className="font-display text-xl sm:text-2xl font-bold text-navy tracking-tight">
                  Platform Overview &amp; Launch Controls
                </h2>
                <p className="text-xs sm:text-sm text-slate-600 mt-0.5">
                  Central command for forms, departments, users, inbox, blog moderation, security telemetry, backups, and live readiness.
                </p>
              </div>
              <button
                type="button"
                onClick={() => {
                  void loadOverview();
                  setChartsRefreshSignal((n) => n + 1);
                }}
                className="inline-flex items-center gap-1.5 h-10 px-4 rounded-md border border-slate-300 bg-white text-xs font-semibold text-navy hover:border-navy cursor-pointer whitespace-nowrap shrink-0"
              >
                <RefreshCw className={`w-3.5 h-3.5 ${overviewLoading ? 'animate-spin' : ''}`} />
                {t('adm.refresh')}
              </button>
            </div>

            {overviewError && !overview && (
              <div className="rounded-md border border-red-200 bg-red-50 px-5 py-4 flex flex-wrap items-center justify-between gap-3 text-xs text-red-900">
                <div className="flex items-center gap-2">
                  <ShieldAlert className="w-4 h-4 text-slate-700 shrink-0" />
                  <span>{overviewError}</span>
                </div>
                <button
                  type="button"
                  onClick={() => void loadOverview()}
                  className="h-9 px-3 rounded-md border border-red-300 bg-white text-xs font-semibold text-red-800 hover:bg-red-100 cursor-pointer shrink-0"
                >
                  Retry Overview
                </button>
              </div>
            )}

            {overviewLoading && !overview && (
              <div className="grid grid-cols-1 sm:grid-cols-2 md:grid-cols-3 2xl:grid-cols-6 gap-3.5">
                {Array.from({length: 6}).map((_, i) => (
                  <div
                    key={i}
                    className="h-[112px] rounded-md border border-slate-200 bg-white p-4 space-y-3 animate-pulse"
                  >
                    <div className="h-3 w-24 rounded bg-slate-200" />
                    <div className="h-7 w-16 rounded bg-slate-200" />
                    <div className="h-2.5 w-20 rounded bg-slate-100" />
                  </div>
                ))}
              </div>
            )}

            {overview && (
              <>
                <div className="grid grid-cols-1 sm:grid-cols-2 md:grid-cols-3 2xl:grid-cols-6 gap-3.5">
                  {[
                    {
                      label: 'Active Forms',
                      value: overview.counts.templates.toLocaleString(),
                      meta: `${departments.length} departments`,
                      icon: FileText,
                      color: 'text-indigo-600 bg-indigo-50',
                      go: 'forms' as AdminSection,
                    },
                    {
                      label: 'Staff Accounts',
                      value: `${overview.counts.activeUsers}/${overview.counts.users}`,
                      meta:
                        overview.counts.users > 0
                          ? `${Math.round((overview.counts.activeUsers / overview.counts.users) * 100)}% active`
                          : 'No accounts',
                      icon: Users,
                      color: 'text-teal-700 bg-teal-50',
                      go: 'users' as AdminSection,
                    },
                    {
                      label: 'Institutions',
                      value: overview.counts.institutions.toLocaleString(),
                      meta: 'Hospital campuses',
                      icon: Building2,
                      color: 'text-emerald-700 bg-emerald-50',
                      go: 'institutions' as AdminSection,
                    },
                    {
                      label: 'Published Articles',
                      value: `${overview.counts.publishedBlogs}/${overview.counts.totalBlogs}`,
                      meta: `${Math.max(0, overview.counts.totalBlogs - overview.counts.publishedBlogs)} draft or archived`,
                      icon: Newspaper,
                      color: 'text-amber-700 bg-amber-50',
                      go: 'blog' as AdminSection,
                    },
                    {
                      label: 'Unread Inquiries',
                      value: (overview.counts.contactQueued ?? 0).toLocaleString(),
                      meta: 'Contact queue',
                      icon: Inbox,
                      color: 'text-rose-700 bg-rose-50',
                      go: 'inbox' as AdminSection,
                    },
                    {
                      label: 'Pending Suggestions',
                      value: (overview.counts.pendingSuggestions ?? 0).toLocaleString(),
                      meta: 'Awaiting review',
                      icon: Lightbulb,
                      color: 'text-amber-700 bg-amber-50',
                      go: 'suggestions' as AdminSection,
                    },
                  ].map((stat) => {
                    const Icon = stat.icon;
                    return (
                      <button
                        key={stat.label}
                        type="button"
                        onClick={() => setSection(stat.go)}
                        className="text-left bg-white border border-slate-200 hover:border-navy rounded-md p-4 min-w-0 cursor-pointer transition-colors group"
                      >
                        <div className="flex items-center justify-between gap-2">
                          <span className="text-xs font-medium text-slate-600 truncate">{stat.label}</span>
                          <span className={`w-7 h-7 rounded-md inline-flex items-center justify-center shrink-0 ${stat.color}`}>
                            <Icon className="w-3.5 h-3.5" />
                          </span>
                        </div>
                        <div className="mt-2 font-display text-2xl font-bold text-navy tabular-nums">
                          {stat.value}
                        </div>
                        <div className="mt-1 text-[11px] text-slate-500 truncate group-hover:text-navy transition-colors">
                          {stat.meta}
                        </div>
                      </button>
                    );
                  })}
                </div>

                {/* Live PostgreSQL Analytics Charts */}
                <AdminOverviewCharts
                  refreshSignal={chartsRefreshSignal}
                  onNavigate={(target) => {
                    setSection(target);
                    setNotice(null);
                  }}
                />

                {/* Quick Demo Accounts Manager */}
                <section className="bg-white border border-slate-200 rounded-md p-5 space-y-4">
                  <div>
                    <h3 className="text-sm font-bold text-navy">Quick Demo Login Accounts</h3>
                    <p className="text-xs text-slate-600 mt-0.5">
                      Keep reviewer demo logins visible during onboarding, hide them anytime, or permanently delete demo accounts from PostgreSQL.
                    </p>
                  </div>
                  <div className="divide-y divide-slate-100 border border-slate-200 rounded-md">
                    {DEMO_ROLES.map((demo) => {
                      const isDeleted = overview.settings.deletedDemoEmails.includes(demo.email.toLowerCase());
                      const isEnabled = !isDeleted && overview.settings.enabledDemoRoles.includes(demo.role);
                      return (
                        <div
                          key={demo.role}
                          className="p-3.5 flex flex-col sm:flex-row sm:items-center justify-between gap-3"
                        >
                          <div className="min-w-0">
                            <div className="text-sm font-semibold text-navy">
                              {demo.label}{' '}
                              <span className="font-mono text-xs font-normal text-slate-500">({demo.staffId})</span>
                            </div>
                            <div className="text-xs text-slate-500 truncate">{demo.email}</div>
                            <div className="text-xs mt-0.5 font-medium">
                              {isDeleted ? (
                                <span className="text-red-700">Deleted from database</span>
                              ) : isEnabled ? (
                                <span className="text-emerald-700">Visible on Sign-In screen</span>
                              ) : (
                                <span className="text-amber-700">Hidden from Sign-In screen</span>
                              )}
                            </div>
                          </div>
                          <div className="flex flex-wrap items-center gap-2 shrink-0">
                            {isDeleted ? (
                              <button
                                type="button"
                                onClick={() => void handleRestoreDemoRole(demo.role)}
                                className="h-9 px-3 rounded-md border border-slate-300 bg-white text-xs font-medium text-navy hover:border-navy cursor-pointer"
                              >
                                Restore Demo
                              </button>
                            ) : (
                              <>
                                <button
                                  type="button"
                                  onClick={() => void toggleDemoRole(demo.role)}
                                  className="h-9 px-3 rounded-md border border-slate-300 bg-white text-xs font-medium text-slate-700 hover:border-navy cursor-pointer"
                                >
                                  {isEnabled ? 'Hide Button' : 'Show Button'}
                                </button>
                                {confirmDeleteDemo === demo.role ? (
                                  <div className="inline-flex items-center gap-1.5">
                                    <button
                                      type="button"
                                      onClick={() => void handleDeleteDemoRole(demo.role)}
                                      className="h-9 px-3 rounded-md bg-red-600 text-white text-xs font-semibold hover:bg-red-700 cursor-pointer"
                                    >
                                      Confirm Delete
                                    </button>
                                    <button
                                      type="button"
                                      onClick={() => setConfirmDeleteDemo(null)}
                                      className="h-9 px-2.5 rounded-md border border-slate-300 text-xs text-slate-600 cursor-pointer"
                                    >
                                      Cancel
                                    </button>
                                  </div>
                                ) : (
                                  <button
                                    type="button"
                                    onClick={() => setConfirmDeleteDemo(demo.role)}
                                    className="h-9 px-3 rounded-md border border-red-200 bg-white text-xs font-medium text-red-700 hover:bg-red-50 inline-flex items-center gap-1 cursor-pointer"
                                  >
                                    <Trash2 className="w-3.5 h-3.5" />
                                    Delete
                                  </button>
                                )}
                              </>
                            )}
                          </div>
                        </div>
                      );
                    })}
                  </div>
                </section>

                {/* Readiness & SMTP Diagnostics */}
                <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
                  <section className="bg-white border border-slate-200 rounded-md p-5 space-y-3">
                    <div className="flex items-center gap-2">
                      <Activity className="w-4 h-4 text-slate-700" />
                      <h3 className="text-sm font-bold text-navy">Production Readiness (/readyz)</h3>
                    </div>
                    <dl className="grid grid-cols-1 sm:grid-cols-[150px_1fr] gap-x-4 gap-y-1.5 sm:gap-y-2.5 text-xs">
                      <dt className="text-slate-500">Overall Status</dt>
                      <dd className="font-semibold text-emerald-700 uppercase">{overview.readiness.status}</dd>
                      <dt className="text-slate-500">PostgreSQL Tables</dt>
                      <dd className="font-mono font-semibold text-navy tabular-nums">
                        {overview.readiness.tablesPresent} tables ({overview.readiness.database})
                      </dd>
                      <dt className="text-slate-500">Vault Disk Storage</dt>
                      <dd className="font-semibold text-navy uppercase">{overview.readiness.storage}</dd>
                      <dt className="text-slate-500">Billing Posture</dt>
                      <dd className="font-semibold text-navy">
                        {overview.settings.billingEnabled ? 'Paid Billing Enabled' : '100% Free Mode'}
                      </dd>
                      <dt className="text-slate-500">SMTP Mail Relay</dt>
                      <dd className="font-semibold text-navy">
                        {overview.smtp.configured ? `${overview.smtp.host}:${overview.smtp.port}` : 'Audit Log Fallback (set DMS_SMTP_HOST)'}
                      </dd>
                    </dl>
                  </section>

                  <section className="bg-white border border-slate-200 rounded-md p-5 space-y-3">
                    <div className="flex items-center gap-2">
                      <Mail className="w-4 h-4 text-slate-700" />
                      <h3 className="text-sm font-bold text-navy">Test SMTP Email Delivery</h3>
                    </div>
                    <p className="text-xs text-slate-600">
                      Sends a live email via <code className="font-mono text-xs">nodemailer</code> when <code className="font-mono text-xs">DMS_SMTP_HOST</code> and <code className="font-mono text-xs">DMS_SMTP_FROM</code> are set in <code className="font-mono text-xs">.env</code>.
                    </p>
                    <form onSubmit={(e) => void handleSendTestSmtp(e)} className="flex flex-col sm:flex-row gap-2">
                      <input
                        type="email"
                        required
                        value={smtpTo}
                        onChange={(e) => setSmtpTo(e.target.value)}
                        placeholder="admin@hospital.org"
                        className="flex-1 h-10 rounded-md border border-slate-300 px-3 text-xs text-slate-900 focus:border-navy focus:outline-none"
                      />
                      <button
                        type="submit"
                        disabled={smtpBusy}
                        className="h-10 px-4 rounded-md bg-navy text-white text-xs font-semibold hover:bg-navy-hover disabled:opacity-50 cursor-pointer shrink-0"
                      >
                        {smtpBusy ? 'Sending…' : 'Send Test Email'}
                      </button>
                    </form>
                  </section>
                </div>
              </>
            )}
          </div>
        )}

        {/* ── 2. FORMS CATALOG MANAGER ────────────────────────────────────── */}
        {section === 'forms' && (
          <div className="space-y-4">
            <div className="flex flex-wrap items-center justify-between gap-3">
              <div>
                <h2 className="font-display text-xl font-bold text-navy tracking-tight">Forms Catalog Manager</h2>
                <p className="text-xs text-slate-600 mt-0.5 tabular-nums">
                  {formsData.total.toLocaleString()} matching clinical forms across all departments.
                </p>
              </div>
              <div className="flex flex-wrap items-center gap-2">
                <button
                  type="button"
                  onClick={() =>
                    void downloadAuthenticatedCsv(
                      '/api/v1/admin/forms/export.csv',
                      `opes-forms-catalog-${new Date().toISOString().slice(0, 10)}.csv`,
                    )
                      .then(() => flash('ok', 'Forms catalog CSV downloaded.'))
                      .catch((err) => flash('err', err instanceof Error ? err.message : 'Export failed.'))
                  }
                  className="h-10 px-3 rounded-md border border-slate-300 bg-white text-xs font-medium text-slate-700 hover:border-navy inline-flex items-center gap-1.5 cursor-pointer"
                >
                  <Download className="w-3.5 h-3.5" /> Export CSV
                </button>
                {onOpenTemplateBuilder && (
                  <button
                    type="button"
                    onClick={() => onOpenTemplateBuilder('NEW')}
                    className="h-10 px-4 rounded-md bg-navy text-white text-xs font-semibold hover:bg-navy-hover inline-flex items-center gap-1.5 cursor-pointer"
                  >
                    <Plus className="w-4 h-4" />
                    New Form Template
                  </button>
                )}
              </div>
            </div>

            <div className="bg-white border border-slate-200 rounded-md p-3 grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-[1fr_220px_150px] gap-2.5">
              <div className="relative sm:col-span-2 lg:col-span-1">
                <Search className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
                <input
                  type="search"
                  value={formsQ}
                  onChange={(e) => {
                    setFormsQ(e.target.value);
                    setFormsPage(1);
                  }}
                  placeholder="Live search forms by code, title, category, or department..."
                  className="w-full h-10 pl-9 pr-3 rounded-md border border-slate-300 text-xs text-slate-900 focus:border-navy focus:outline-none"
                />
              </div>
              <select
                value={formsDept}
                onChange={(e) => {
                  setFormsDept(e.target.value);
                  setFormsPage(1);
                }}
                className="w-full h-10 rounded-md border border-slate-300 bg-white px-3 text-xs text-slate-800"
              >
                <option value="ALL">All Departments</option>
                {departments.map((d) => (
                  <option key={d.code} value={d.code}>
                    {d.name} ({d.code})
                  </option>
                ))}
              </select>
              <select
                value={formsStatus}
                onChange={(e) => {
                  setFormsStatus(e.target.value);
                  setFormsPage(1);
                }}
                className="w-full h-10 rounded-md border border-slate-300 bg-white px-3 text-xs text-slate-800"
              >
                <option value="ALL">All Statuses</option>
                <option value="ACTIVE">Active</option>
                <option value="DRAFT">Draft</option>
                <option value="RETIRED">Retired</option>
              </select>
            </div>

            {selectedFormCodes.length > 0 && (
              <div className="rounded-md border border-navy/20 bg-slate-50 px-4 py-2.5 flex flex-wrap items-center justify-between gap-2 text-xs">
                <span className="font-semibold text-navy tabular-nums">
                  {selectedFormCodes.length} form(s) selected
                </span>
                <div className="flex flex-wrap items-center gap-2">
                  <button
                    type="button"
                    onClick={() => void handleBulkFormStatus('ACTIVE')}
                    className="h-8 px-3 rounded border border-emerald-300 bg-white text-emerald-800 font-semibold cursor-pointer"
                  >
                    Bulk Activate
                  </button>
                  <button
                    type="button"
                    onClick={() => void handleBulkFormStatus('DRAFT')}
                    className="h-8 px-3 rounded border border-amber-300 bg-white text-amber-800 font-semibold cursor-pointer"
                  >
                    Set Draft
                  </button>
                  <button
                    type="button"
                    onClick={() => void handleBulkFormStatus('RETIRED')}
                    className="h-8 px-3 rounded border border-red-300 bg-white text-red-700 font-semibold cursor-pointer"
                  >
                    Bulk Retire
                  </button>
                  <button
                    type="button"
                    onClick={() => setSelectedFormCodes([])}
                    className="h-8 px-2.5 text-slate-600 cursor-pointer"
                  >
                    Clear
                  </button>
                </div>
              </div>
            )}

            <div className="bg-white border border-slate-200 rounded-md overflow-x-auto">
              <table className="w-full text-left text-xs">
                <thead className="bg-slate-50 border-b border-slate-200 text-[11px] font-semibold text-slate-500 uppercase tracking-wider">
                  <tr>
                    <th className="py-2.5 px-3 w-9">
                      <input
                        type="checkbox"
                        checked={allPageFormsSelected}
                        onChange={(e) => {
                          if (e.target.checked) {
                            setSelectedFormCodes(Array.from(new Set([...selectedFormCodes, ...formsData.items.map((f) => f.code)])));
                          } else {
                            const pageCodes = new Set(formsData.items.map((f) => f.code));
                            setSelectedFormCodes(selectedFormCodes.filter((c) => !pageCodes.has(c)));
                          }
                        }}
                        aria-label="Select all forms on this page"
                      />
                    </th>
                    <th className="py-2.5 px-3">Code</th>
                    <th className="py-2.5 px-3">Form Title</th>
                    <th className="py-2.5 px-3">Dept</th>
                    <th className="py-2.5 px-3">Status</th>
                    <th className="py-2.5 px-3 text-right">Downloads</th>
                    <th className="py-2.5 px-3 text-right">Actions</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  {formsLoading && formsData.items.length === 0 ? (
                    <tr>
                      <td colSpan={7} className="py-8 text-center text-slate-500">Loading forms catalog…</td>
                    </tr>
                  ) : formsData.items.length === 0 ? (
                    <tr>
                      <td colSpan={7} className="py-8 text-center text-slate-500">No forms match your search filter.</td>
                    </tr>
                  ) : (
                    formsData.items.map((f) => {
                      const checked = selectedFormCodes.includes(f.code);
                      return (
                        <tr key={f.code} className="hover:bg-slate-50">
                          <td className="py-2.5 px-3">
                            <input
                              type="checkbox"
                              checked={checked}
                              onChange={(e) => {
                                setSelectedFormCodes((prev) =>
                                  e.target.checked ? [...prev, f.code] : prev.filter((c) => c !== f.code),
                                );
                              }}
                              aria-label={`Select ${f.code}`}
                            />
                          </td>
                          <td className="py-2.5 px-3 font-mono font-semibold text-navy whitespace-nowrap">{f.code}</td>
                          <td className="py-2.5 px-3 text-slate-900 font-medium max-w-[300px] truncate">{f.title}</td>
                          <td className="py-2.5 px-3 font-mono text-slate-600">{f.departmentCode}</td>
                          <td className="py-2.5 px-3">
                            <span
                              className={`text-xs font-semibold ${
                                f.status === 'ACTIVE'
                                  ? 'text-emerald-700'
                                  : f.status === 'RETIRED'
                                    ? 'text-red-700'
                                    : 'text-amber-700'
                              }`}
                            >
                              {f.status}
                            </span>
                          </td>
                          <td className="py-2.5 px-3 text-right font-mono tabular-nums text-slate-600">
                            {f.downloadCount}
                          </td>
                          <td className="py-2.5 px-3 text-right whitespace-nowrap">
                            <div className="inline-flex items-center gap-1">
                              {onOpenTemplatePreview && (
                                <button
                                  type="button"
                                  onClick={() => onOpenTemplatePreview(f.code)}
                                  className="px-2 py-1 rounded border border-slate-200 text-slate-700 hover:border-navy cursor-pointer"
                                >
                                  Open
                                </button>
                              )}
                              {onOpenTemplateBuilder && (
                                <button
                                  type="button"
                                  onClick={() => onOpenTemplateBuilder(f.code)}
                                  className="px-2 py-1 rounded border border-slate-200 text-navy hover:border-navy inline-flex items-center gap-1 cursor-pointer"
                                >
                                  <Pencil className="w-3 h-3" /> Edit
                                </button>
                              )}
                              <button
                                type="button"
                                onClick={() => void handleCloneForm(f.code)}
                                className="px-2 py-1 rounded border border-slate-200 text-slate-700 hover:border-navy inline-flex items-center gap-1 cursor-pointer"
                              >
                                <Copy className="w-3 h-3" /> Clone
                              </button>
                              {f.status === 'ACTIVE' ? (
                                <button
                                  type="button"
                                  onClick={() => void handleFormStatusChange(f.code, 'RETIRED')}
                                  className="px-2 py-1 rounded border border-amber-200 text-amber-800 hover:bg-amber-50 cursor-pointer"
                                >
                                  Retire
                                </button>
                              ) : (
                                <button
                                  type="button"
                                  onClick={() => void handleFormStatusChange(f.code, 'ACTIVE')}
                                  className="px-2 py-1 rounded border border-emerald-200 text-emerald-800 hover:bg-emerald-50 cursor-pointer"
                                >
                                  Activate
                                </button>
                              )}
                              {confirmDeleteForm === f.code ? (
                                <>
                                  <button
                                    type="button"
                                    onClick={() => void handleFormDelete(f.code)}
                                    className="px-2 py-1 rounded bg-red-600 text-white font-semibold cursor-pointer"
                                  >
                                    Confirm
                                  </button>
                                  <button
                                    type="button"
                                    onClick={() => setConfirmDeleteForm(null)}
                                    className="px-2 py-1 rounded border border-slate-200 text-slate-600 cursor-pointer"
                                  >
                                    No
                                  </button>
                                </>
                              ) : (
                                <button
                                  type="button"
                                  onClick={() => setConfirmDeleteForm(f.code)}
                                  className="px-2 py-1 rounded border border-red-200 text-red-700 hover:bg-red-50 cursor-pointer"
                                >
                                  Delete
                                </button>
                              )}
                            </div>
                          </td>
                        </tr>
                      );
                    })
                  )}
                </tbody>
              </table>
            </div>

            {formsData.total > 25 && (
              <div className="flex items-center justify-between text-xs text-slate-600">
                <span className="tabular-nums">
                  Page {formsPage} of {Math.ceil(formsData.total / 25)}
                </span>
                <div className="flex gap-2">
                  <button
                    type="button"
                    disabled={formsPage <= 1}
                    onClick={() => setFormsPage((p) => Math.max(1, p - 1))}
                    className="h-9 px-3 rounded-md border border-slate-300 bg-white disabled:opacity-40 cursor-pointer"
                  >
                    Previous
                  </button>
                  <button
                    type="button"
                    disabled={formsPage >= Math.ceil(formsData.total / 25)}
                    onClick={() => setFormsPage((p) => p + 1)}
                    className="h-9 px-3 rounded-md border border-slate-300 bg-white disabled:opacity-40 cursor-pointer"
                  >
                    Next
                  </button>
                </div>
              </div>
            )}
          </div>
        )}

        {/* ── 3. DEPARTMENTS FULL CRUD ────────────────────────────────────── */}
        {section === 'departments' && (
          <AdminDepartmentsSection
            onNotice={flash}
            onDepartmentsChanged={onDepartmentsChanged}
          />
        )}

        {/* ── 4. USERS & 14 ROLES MANAGER ─────────────────────────────────── */}
        {section === 'users' && (
          <div className="space-y-4">
            <div className="flex flex-wrap items-center justify-between gap-3">
              <div>
                <h2 className="font-display text-xl font-bold text-navy tracking-tight">
                  Users &amp; Staff Accounts (All 14 Roles)
                </h2>
                <p className="text-xs text-slate-600 mt-0.5">
                  Create clinicians, edit profile/department/campus, reset passwords/PINs/MFA, or export the staff directory.
                </p>
              </div>
              <div className="flex flex-wrap items-center gap-2">
                <button
                  type="button"
                  onClick={() => setCsvImportMode('staff')}
                  className="h-9 px-3 rounded-md border border-slate-300 bg-white text-xs font-medium text-slate-700 hover:border-navy inline-flex items-center gap-1.5 cursor-pointer whitespace-nowrap"
                >
                  <Upload className="w-3.5 h-3.5" /> Import Staff CSV
                </button>
                <button
                  type="button"
                  onClick={() => setCsvImportMode('patients')}
                  className="h-9 px-3 rounded-md border border-slate-300 bg-white text-xs font-medium text-slate-700 hover:border-navy inline-flex items-center gap-1.5 cursor-pointer whitespace-nowrap"
                >
                  <Upload className="w-3.5 h-3.5" /> Import Patients CSV
                </button>
                <button
                  type="button"
                  onClick={() =>
                    void downloadAuthenticatedCsv(
                      '/api/v1/admin/users/export.csv',
                      `opes-staff-directory-${new Date().toISOString().slice(0, 10)}.csv`,
                    )
                      .then(() => flash('ok', 'Staff directory CSV downloaded (credentials excluded).'))
                      .catch((err) => flash('err', err instanceof Error ? err.message : 'Export failed.'))
                  }
                  className="h-9 px-3 rounded-md border border-slate-300 bg-white text-xs font-medium text-slate-700 hover:border-navy inline-flex items-center gap-1.5 cursor-pointer whitespace-nowrap"
                >
                  <Download className="w-3.5 h-3.5" /> Export CSV
                </button>
                <button
                  type="button"
                  onClick={() => setShowNewUserForm((v) => !v)}
                  className="h-9 px-4 rounded-md bg-navy text-white text-xs font-semibold hover:bg-navy-hover inline-flex items-center gap-1.5 cursor-pointer whitespace-nowrap"
                >
                  <Plus className="w-4 h-4" />
                  Add Staff Account
                </button>
              </div>
            </div>

            {showNewUserForm && (
              <form
                onSubmit={(e) => void handleCreateUser(e)}
                className="bg-white border border-slate-200 rounded-md p-4 grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-4 gap-3"
              >
                <input
                  required
                  placeholder="Full Name (e.g. Dr. Fatima Bello)"
                  value={newUser.displayName}
                  onChange={(e) => setNewUser({...newUser, displayName: e.target.value})}
                  className="h-10 rounded-md border border-slate-300 px-3 text-xs"
                />
                <input
                  required
                  type="email"
                  placeholder="Work Email"
                  value={newUser.email}
                  onChange={(e) => setNewUser({...newUser, email: e.target.value})}
                  className="h-10 rounded-md border border-slate-300 px-3 text-xs"
                />
                <input
                  required
                  placeholder="Staff ID (e.g. STF-310)"
                  value={newUser.staffId}
                  onChange={(e) => setNewUser({...newUser, staffId: e.target.value})}
                  className="h-10 rounded-md border border-slate-300 px-3 text-xs font-mono"
                />
                <select
                  value={newUser.role}
                  onChange={(e) => setNewUser({...newUser, role: e.target.value as StaffRole})}
                  className="h-10 rounded-md border border-slate-300 bg-white px-3 text-xs"
                >
                  {ROLE_OPTIONS.map((r) => (
                    <option key={r} value={r}>
                      {ROLE_LABELS[r]} ({r})
                    </option>
                  ))}
                </select>
                <select
                  value={newUser.departmentCode}
                  onChange={(e) => setNewUser({...newUser, departmentCode: e.target.value})}
                  className="h-10 rounded-md border border-slate-300 bg-white px-3 text-xs"
                >
                  {departments.map((d) => (
                    <option key={d.code} value={d.code}>{d.name}</option>
                  ))}
                </select>
                <input
                  placeholder="Job Title"
                  value={newUser.jobTitle}
                  onChange={(e) => setNewUser({...newUser, jobTitle: e.target.value})}
                  className="h-10 rounded-md border border-slate-300 px-3 text-xs"
                />
                <input
                  type="password"
                  placeholder="Password (min 6 chars)"
                  value={newUser.password}
                  onChange={(e) => setNewUser({...newUser, password: e.target.value})}
                  className="h-10 rounded-md border border-slate-300 px-3 text-xs"
                />
                <input
                  placeholder="Ward PIN (4–6 digits)"
                  maxLength={6}
                  value={newUser.pin}
                  onChange={(e) => setNewUser({...newUser, pin: e.target.value.replace(/\D/g, '').slice(0, 6)})}
                  className="h-10 rounded-md border border-slate-300 px-3 text-xs font-mono"
                />
                <div className="sm:col-span-2 xl:col-span-4 flex justify-end gap-2">
                  <button type="button" onClick={() => setShowNewUserForm(false)} className="h-9 px-3 rounded-md border border-slate-300 text-xs text-slate-600 cursor-pointer">
                    Cancel
                  </button>
                  <button type="submit" className="h-9 px-4 rounded-md bg-navy text-white text-xs font-semibold cursor-pointer">
                    Create Account
                  </button>
                </div>
              </form>
            )}

            <div className="bg-white border border-slate-200 rounded-md p-3 grid grid-cols-1 sm:grid-cols-[1fr_230px] gap-2.5">
              <div className="relative min-w-0">
                <Search className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
                <input
                  type="search"
                  value={usersQ}
                  onChange={(e) => setUsersQ(e.target.value)}
                  placeholder="Search staff by name, email, Staff ID, or role..."
                  className="w-full h-10 pl-9 pr-3 rounded-md border border-slate-300 text-xs"
                />
              </div>
              <select
                value={usersRoleFilter}
                onChange={(e) => setUsersRoleFilter(e.target.value)}
                className="w-full h-10 rounded-md border border-slate-300 bg-white px-3 text-xs"
              >
                <option value="ALL">All 14 Account Types</option>
                {ROLE_OPTIONS.map((r) => (
                  <option key={r} value={r}>{ROLE_LABELS[r]}</option>
                ))}
              </select>
            </div>

            <div className="bg-white border border-slate-200 rounded-md overflow-x-auto">
              <table className="w-full text-left text-xs">
                <thead className="bg-slate-50 border-b border-slate-200 text-[11px] font-semibold text-slate-500 uppercase tracking-wider">
                  <tr>
                    <th className="py-2.5 px-3">Staff Member</th>
                    <th className="py-2.5 px-3">Role</th>
                    <th className="py-2.5 px-3">Dept / Security</th>
                    <th className="py-2.5 px-3">Status</th>
                    <th className="py-2.5 px-3 text-right">Actions</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  {usersLoading && filteredUsers.length === 0 ? (
                    <tr>
                      <td colSpan={5} className="py-8 text-center text-slate-500">Loading staff accounts…</td>
                    </tr>
                  ) : (
                    filteredUsers.map((u) => (
                      <tr key={u.id} className="hover:bg-slate-50">
                        <td className="py-2.5 px-3">
                          <div className="font-semibold text-navy">
                            {u.displayName || u.email}{' '}
                            {u.staffId && <span className="font-mono font-normal text-slate-500">({u.staffId})</span>}
                          </div>
                          <div className="text-xs text-slate-500">
                            {u.email} {u.isDemoAccount ? '· Demo Account' : ''}
                          </div>
                        </td>
                        <td className="py-2.5 px-3">
                          <select
                            value={u.role}
                            onChange={(e) =>
                              void handleUpdateUserField(u.id, {role: e.target.value}, `Updated ${u.displayName}'s role to ${e.target.value}.`)
                            }
                            className="h-8 rounded border border-slate-300 bg-white px-2 text-xs text-slate-800"
                          >
                            {ROLE_OPTIONS.map((r) => (
                              <option key={r} value={r}>{ROLE_LABELS[r]}</option>
                            ))}
                          </select>
                        </td>
                        <td className="py-2.5 px-3 text-xs text-slate-600 whitespace-nowrap">
                          {u.departmentCode && <span className="font-mono text-navy mr-2">{u.departmentCode}</span>}
                          {u.mfaEnabled ? (
                            <span className="text-emerald-700 font-semibold inline-flex items-center gap-1">
                              <ShieldCheck className="w-3.5 h-3.5" /> MFA Active
                            </span>
                          ) : (
                            <span>Password{u.hasPin ? ' + PIN' : ''}</span>
                          )}
                        </td>
                        <td className="py-2.5 px-3">
                          <span className={`text-xs font-semibold ${u.isActive ? 'text-emerald-700' : 'text-red-700'}`}>
                            {u.isActive ? 'Active' : 'Disabled'}
                          </span>
                        </td>
                        <td className="py-2.5 px-3 text-right whitespace-nowrap">
                          <div className="inline-flex items-center gap-1.5">
                            <button
                              type="button"
                              onClick={() =>
                                setEditingUser({
                                  id: u.id,
                                  email: u.email,
                                  displayName: u.displayName || '',
                                  role: (ROLE_OPTIONS.includes(u.role as StaffRole) ? u.role : 'PHYSICIAN') as StaffRole,
                                  departmentCode: u.departmentCode || '',
                                  jobTitle: u.jobTitle || '',
                                  facility: u.facility || '',
                                  defaultTenantId: u.defaultTenantId ? String(u.defaultTenantId) : '',
                                  isActive: u.isActive,
                                  password: '',
                                  pin: '',
                                })
                              }
                              className="px-2 py-1 rounded border border-slate-200 text-navy hover:border-navy inline-flex items-center gap-1 cursor-pointer"
                            >
                              <Pencil className="w-3 h-3" /> Edit
                            </button>
                            {u.mfaEnabled && (
                              <button
                                type="button"
                                onClick={() => void handleResetUserMfa(u.id)}
                                className="px-2 py-1 rounded border border-slate-200 text-slate-700 hover:border-navy inline-flex items-center gap-1 cursor-pointer"
                              >
                                <KeyRound className="w-3 h-3" /> Reset MFA
                              </button>
                            )}
                            <button
                              type="button"
                              onClick={() =>
                                void handleUpdateUserField(
                                  u.id,
                                  {isActive: !u.isActive},
                                  `${u.displayName || u.email} ${!u.isActive ? 'activated' : 'disabled'}.`,
                                )
                              }
                              className="px-2 py-1 rounded border border-slate-200 text-slate-700 hover:border-navy cursor-pointer"
                            >
                              {u.isActive ? 'Disable' : 'Activate'}
                            </button>
                            {confirmDeleteUserId === u.id ? (
                              <>
                                <button
                                  type="button"
                                  onClick={() => void handleDeleteUser(u.id)}
                                  className="px-2 py-1 rounded bg-red-600 text-white font-semibold cursor-pointer"
                                >
                                  Confirm
                                </button>
                                <button
                                  type="button"
                                  onClick={() => setConfirmDeleteUserId(null)}
                                  className="px-2 py-1 rounded border border-slate-200 text-slate-600 cursor-pointer"
                                >
                                  No
                                </button>
                              </>
                            ) : (
                              <button
                                type="button"
                                disabled={u.email.toLowerCase() === currentUserEmail.toLowerCase()}
                                onClick={() => setConfirmDeleteUserId(u.id)}
                                className="px-2 py-1 rounded border border-red-200 text-red-700 hover:bg-red-50 disabled:opacity-35 cursor-pointer"
                              >
                                Delete
                              </button>
                            )}
                          </div>
                        </td>
                      </tr>
                    ))
                  )}
                </tbody>
              </table>
            </div>

            {editingUser && (
              <div className="fixed inset-0 z-50 bg-slate-900/50 flex items-center justify-center p-4">
                <form
                  onSubmit={(e) => void handleSaveUserEdit(e)}
                  className="bg-white border border-slate-200 rounded-md w-full max-w-xl max-h-[90vh] overflow-y-auto p-5 space-y-3"
                >
                  <div className="flex items-center justify-between border-b border-slate-200 pb-2.5">
                    <div>
                      <h3 className="text-sm font-bold text-navy">Edit Staff Account</h3>
                      <p className="text-xs text-slate-500">{editingUser.email}</p>
                    </div>
                    <button type="button" onClick={() => setEditingUser(null)} className="text-slate-500 cursor-pointer">
                      <X className="w-4 h-4" />
                    </button>
                  </div>
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                    <label className="block space-y-1">
                      <span className="text-xs font-semibold text-slate-700">Display Name</span>
                      <input
                        required
                        value={editingUser.displayName}
                        onChange={(e) => setEditingUser({...editingUser, displayName: e.target.value})}
                        className="w-full h-10 rounded-md border border-slate-300 px-3 text-xs"
                      />
                    </label>
                    <label className="block space-y-1">
                      <span className="text-xs font-semibold text-slate-700">Role</span>
                      <select
                        value={editingUser.role}
                        onChange={(e) => setEditingUser({...editingUser, role: e.target.value as StaffRole})}
                        className="w-full h-10 rounded-md border border-slate-300 bg-white px-3 text-xs"
                      >
                        {ROLE_OPTIONS.map((r) => (
                          <option key={r} value={r}>{ROLE_LABELS[r]}</option>
                        ))}
                      </select>
                    </label>
                    <label className="block space-y-1">
                      <span className="text-xs font-semibold text-slate-700">Department</span>
                      <select
                        value={editingUser.departmentCode}
                        onChange={(e) => setEditingUser({...editingUser, departmentCode: e.target.value})}
                        className="w-full h-10 rounded-md border border-slate-300 bg-white px-3 text-xs"
                      >
                        <option value="">Unassigned</option>
                        {departments.map((d) => (
                          <option key={d.code} value={d.code}>{d.name} ({d.code})</option>
                        ))}
                      </select>
                    </label>
                    <label className="block space-y-1">
                      <span className="text-xs font-semibold text-slate-700">Default Campus</span>
                      <select
                        value={editingUser.defaultTenantId}
                        onChange={(e) => setEditingUser({...editingUser, defaultTenantId: e.target.value})}
                        className="w-full h-10 rounded-md border border-slate-300 bg-white px-3 text-xs"
                      >
                        <option value="">Primary / Any</option>
                        {institutions.map((inst) => (
                          <option key={inst.id} value={String(inst.id)}>{inst.name}</option>
                        ))}
                      </select>
                    </label>
                    <label className="block space-y-1">
                      <span className="text-xs font-semibold text-slate-700">Job Title</span>
                      <input
                        value={editingUser.jobTitle}
                        onChange={(e) => setEditingUser({...editingUser, jobTitle: e.target.value})}
                        className="w-full h-10 rounded-md border border-slate-300 px-3 text-xs"
                      />
                    </label>
                    <label className="block space-y-1">
                      <span className="text-xs font-semibold text-slate-700">Facility</span>
                      <input
                        value={editingUser.facility}
                        onChange={(e) => setEditingUser({...editingUser, facility: e.target.value})}
                        className="w-full h-10 rounded-md border border-slate-300 px-3 text-xs"
                      />
                    </label>
                    <label className="block space-y-1">
                      <span className="text-xs font-semibold text-slate-700">Reset Password (optional)</span>
                      <input
                        type="password"
                        placeholder="Leave blank to keep current"
                        value={editingUser.password}
                        onChange={(e) => setEditingUser({...editingUser, password: e.target.value})}
                        className="w-full h-10 rounded-md border border-slate-300 px-3 text-xs"
                      />
                    </label>
                    <label className="block space-y-1">
                      <span className="text-xs font-semibold text-slate-700">Reset Ward PIN (optional)</span>
                      <input
                        placeholder="4–6 digits, leave blank to keep"
                        maxLength={6}
                        value={editingUser.pin}
                        onChange={(e) => setEditingUser({...editingUser, pin: e.target.value.replace(/\D/g, '').slice(0, 6)})}
                        className="w-full h-10 rounded-md border border-slate-300 px-3 text-xs font-mono"
                      />
                    </label>
                  </div>
                  <label className="inline-flex items-center gap-2 text-xs text-slate-700 cursor-pointer pt-1">
                    <input
                      type="checkbox"
                      checked={editingUser.isActive}
                      onChange={(e) => setEditingUser({...editingUser, isActive: e.target.checked})}
                    />
                    Account Active (allow sign-in)
                  </label>
                  <div className="flex justify-end gap-2 pt-2">
                    <button type="button" onClick={() => setEditingUser(null)} className="h-9 px-3 rounded-md border border-slate-300 text-xs text-slate-600 cursor-pointer">
                      Cancel
                    </button>
                    <button type="submit" className="h-9 px-4 rounded-md bg-navy text-white text-xs font-semibold cursor-pointer">
                      Save Staff Account
                    </button>
                  </div>
                </form>
              </div>
            )}
          </div>
        )}

        {/* ── 5. INSTITUTIONS & CAMPUSES MANAGER ──────────────────────────── */}
        {section === 'institutions' && (
          <div className="space-y-4">
            <div className="flex flex-wrap items-center justify-between gap-3">
              <div>
                <h2 className="font-display text-xl font-bold text-navy tracking-tight">
                  Institutions &amp; Hospital Campuses
                </h2>
                <p className="text-xs text-slate-600 mt-0.5">
                  Configure multiple hospital campuses, compliance profiles, and default record retention periods.
                </p>
              </div>
              <button
                type="button"
                onClick={() => setShowNewInst((v) => !v)}
                className="h-10 px-4 rounded-md bg-navy text-white text-xs font-semibold hover:bg-navy-hover inline-flex items-center gap-1.5 cursor-pointer"
              >
                <Plus className="w-4 h-4" />
                Add Institution
              </button>
            </div>

            {showNewInst && (
              <form
                onSubmit={(e) => void handleCreateInstitution(e)}
                className="bg-white border border-slate-200 rounded-md p-4 grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-4 gap-3"
              >
                <input
                  required
                  placeholder="Hospital / Campus Name"
                  value={newInst.name}
                  onChange={(e) => setNewInst({...newInst, name: e.target.value})}
                  className="h-10 rounded-md border border-slate-300 px-3 text-xs sm:col-span-2"
                />
                <input
                  placeholder="City / Region"
                  value={newInst.region}
                  onChange={(e) => setNewInst({...newInst, region: e.target.value})}
                  className="h-10 rounded-md border border-slate-300 px-3 text-xs"
                />
                <input
                  type="number"
                  min={1}
                  max={50}
                  value={newInst.retentionDefaultYears}
                  onChange={(e) => setNewInst({...newInst, retentionDefaultYears: Number(e.target.value) || 7})}
                  className="h-10 rounded-md border border-slate-300 px-3 text-xs"
                  placeholder="Retention years"
                />
                <div className="sm:col-span-2 xl:col-span-4 flex flex-wrap items-center justify-between gap-2">
                  <label className="inline-flex items-center gap-2 text-xs text-slate-700 cursor-pointer">
                    <input
                      type="checkbox"
                      checked={newInst.isPrimary}
                      onChange={(e) => setNewInst({...newInst, isPrimary: e.target.checked})}
                    />
                    Set as Primary Institution
                  </label>
                  <div className="flex gap-2">
                    <button type="button" onClick={() => setShowNewInst(false)} className="h-9 px-3 rounded-md border border-slate-300 text-xs text-slate-600 cursor-pointer">
                      Cancel
                    </button>
                    <button type="submit" className="h-9 px-4 rounded-md bg-navy text-white text-xs font-semibold cursor-pointer">
                      Save Campus
                    </button>
                  </div>
                </div>
              </form>
            )}

            <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
              {instLoading && institutions.length === 0 ? (
                <div className="text-xs text-slate-500 py-8">Loading institutions…</div>
              ) : (
                institutions.map((inst) => (
                  <div key={inst.id} className="bg-white border border-slate-200 rounded-md p-4 space-y-3">
                    <div className="flex items-start justify-between gap-2">
                      <div>
                        <h3 className="text-sm font-bold text-navy">{inst.name}</h3>
                        <p className="text-xs text-slate-500 mt-0.5">
                          {inst.region} · {inst.complianceProfile} · {inst.retentionDefaultYears} yr retention
                        </p>
                      </div>
                      <span className={`text-xs font-semibold ${inst.isPrimary || inst.isActive ? 'text-emerald-700' : 'text-slate-500'}`}>
                        {inst.isPrimary ? 'Primary' : inst.isActive ? 'Active' : 'Inactive'}
                      </span>
                    </div>
                    <div className="flex flex-wrap items-center gap-2 pt-2 border-t border-slate-100">
                      <button
                        type="button"
                        onClick={() => setEditingInst({...inst})}
                        className="h-8 px-2.5 rounded border border-slate-300 text-xs text-navy hover:border-navy inline-flex items-center gap-1 cursor-pointer"
                      >
                        <Pencil className="w-3 h-3" /> Edit
                      </button>
                      {!inst.isPrimary && (
                        <button
                          type="button"
                          onClick={() =>
                            void handleUpdateInstitution(inst.id, {isPrimary: true, isActive: true}, `${inst.name} set as primary campus.`)
                          }
                          className="h-8 px-2.5 rounded border border-slate-300 text-xs text-slate-700 hover:border-navy cursor-pointer"
                        >
                          Make Primary
                        </button>
                      )}
                      <button
                        type="button"
                        onClick={() =>
                          void handleUpdateInstitution(
                            inst.id,
                            {isActive: !inst.isActive},
                            `${inst.name} ${!inst.isActive ? 'activated' : 'deactivated'}.`,
                          )
                        }
                        className="h-8 px-2.5 rounded border border-slate-300 text-xs text-slate-700 hover:border-navy cursor-pointer"
                      >
                        {inst.isActive ? 'Deactivate' : 'Activate'}
                      </button>
                      {!inst.isPrimary &&
                        (confirmDeleteInstId === inst.id ? (
                          <>
                            <button
                              type="button"
                              onClick={() => void handleDeleteInstitution(inst.id)}
                              className="h-8 px-2.5 rounded bg-red-600 text-white text-xs font-semibold cursor-pointer"
                            >
                              Confirm Delete
                            </button>
                            <button
                              type="button"
                              onClick={() => setConfirmDeleteInstId(null)}
                              className="h-8 px-2 rounded border border-slate-300 text-xs text-slate-600 cursor-pointer"
                            >
                              Cancel
                            </button>
                          </>
                        ) : (
                          <button
                            type="button"
                            onClick={() => setConfirmDeleteInstId(inst.id)}
                            className="h-8 px-2.5 rounded border border-red-200 text-xs text-red-700 hover:bg-red-50 cursor-pointer"
                          >
                            Delete
                          </button>
                        ))}
                    </div>
                  </div>
                ))
              )}
            </div>

            {editingInst && (
              <div className="fixed inset-0 z-50 bg-slate-900/50 flex items-center justify-center p-4">
                <form
                  onSubmit={(e) => void handleSaveInstEdit(e)}
                  className="bg-white border border-slate-200 rounded-md w-full max-w-lg max-h-[90vh] overflow-y-auto p-5 space-y-3"
                >
                  <div className="flex items-center justify-between border-b border-slate-200 pb-2.5">
                    <h3 className="text-sm font-bold text-navy">Edit Institution</h3>
                    <button type="button" onClick={() => setEditingInst(null)} className="text-slate-500 cursor-pointer">
                      <X className="w-4 h-4" />
                    </button>
                  </div>
                  <label className="block space-y-1">
                    <span className="text-xs font-semibold text-slate-700">Campus Name</span>
                    <input
                      required
                      value={editingInst.name}
                      onChange={(e) => setEditingInst({...editingInst, name: e.target.value})}
                      className="w-full h-10 rounded-md border border-slate-300 px-3 text-xs"
                    />
                  </label>
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                    <label className="block space-y-1">
                      <span className="text-xs font-semibold text-slate-700">Region / City</span>
                      <input
                        value={editingInst.region}
                        onChange={(e) => setEditingInst({...editingInst, region: e.target.value})}
                        className="w-full h-10 rounded-md border border-slate-300 px-3 text-xs"
                      />
                    </label>
                    <label className="block space-y-1">
                      <span className="text-xs font-semibold text-slate-700">Default Retention (Years)</span>
                      <input
                        type="number"
                        min={1}
                        max={50}
                        value={editingInst.retentionDefaultYears}
                        onChange={(e) => setEditingInst({...editingInst, retentionDefaultYears: Number(e.target.value) || 7})}
                        className="w-full h-10 rounded-md border border-slate-300 px-3 text-xs tabular-nums"
                      />
                    </label>
                  </div>
                  <label className="block space-y-1">
                    <span className="text-xs font-semibold text-slate-700">Compliance Profile</span>
                    <select
                      value={editingInst.complianceProfile}
                      onChange={(e) => setEditingInst({...editingInst, complianceProfile: e.target.value})}
                      className="w-full h-10 rounded-md border border-slate-300 bg-white px-3 text-xs"
                    >
                      <option value="HIPAA_ISO15489">HIPAA + ISO 15489</option>
                      <option value="GDPR_ISO27001">GDPR + ISO 27001</option>
                      <option value="MINSANTE_NATIONAL">MINSANTE National Standard</option>
                      <option value="NHS_DTAC">NHS DTAC / Clinical Safety</option>
                      <option value="CUSTOM">Custom Institutional Policy</option>
                    </select>
                  </label>
                  <div className="flex flex-wrap items-center gap-5 pt-1 text-xs text-slate-700">
                    <label className="inline-flex items-center gap-2 cursor-pointer">
                      <input
                        type="checkbox"
                        checked={editingInst.isPrimary}
                        onChange={(e) => setEditingInst({...editingInst, isPrimary: e.target.checked})}
                      />
                      Primary Institution
                    </label>
                    <label className="inline-flex items-center gap-2 cursor-pointer">
                      <input
                        type="checkbox"
                        checked={editingInst.isActive}
                        onChange={(e) => setEditingInst({...editingInst, isActive: e.target.checked})}
                      />
                      Active
                    </label>
                  </div>
                  <div className="flex justify-end gap-2 pt-2">
                    <button type="button" onClick={() => setEditingInst(null)} className="h-9 px-3 rounded-md border border-slate-300 text-xs text-slate-600 cursor-pointer">
                      Cancel
                    </button>
                    <button type="submit" className="h-9 px-4 rounded-md bg-navy text-white text-xs font-semibold cursor-pointer">
                      Save Institution
                    </button>
                  </div>
                </form>
              </div>
            )}
          </div>
        )}

        {/* ── 6. CONTACT INBOX & OUTBOUND DISPATCH LOG ────────────────────── */}
        {section === 'inbox' && <AdminInboxSection onNotice={flash} />}

        {/* ── 7. FORM SUGGESTIONS TRIAGE QUEUE ────────────────────────────── */}
        {section === 'suggestions' && <AdminSuggestionsSection onNotice={flash} />}

        {/* ── 8. BLOG CMS, SEO FIELDS, REVISIONS & COMMENT MODERATION ─────── */}
        {section === 'blog' && (
          <div className="space-y-4">
            <div className="flex flex-wrap items-center justify-between gap-3">
              <div>
                <h2 className="font-display text-xl font-bold text-navy tracking-tight">
                  Blog, Revisions &amp; Reader Moderation
                </h2>
                <p className="text-xs text-slate-600 mt-0.5">
                  Published posts appear immediately on <code className="font-mono text-xs">/blog</code> and <code className="font-mono text-xs">/sitemap.xml</code>.
                </p>
              </div>
              <div className="flex flex-wrap items-center gap-2">
                {onOpenPublicBlog && (
                  <button
                    type="button"
                    onClick={() => onOpenPublicBlog()}
                    className="h-10 px-3 rounded-md border border-slate-300 bg-white text-xs font-medium text-slate-700 hover:border-navy inline-flex items-center gap-1.5 cursor-pointer"
                  >
                    <ExternalLink className="w-3.5 h-3.5" /> View Public Blog
                  </button>
                )}
                <button
                  type="button"
                  onClick={() => {
                    setBlogSubtab('articles');
                    setEditingPost({
                      title: '',
                      slug: '',
                      category: 'Clinical Governance',
                      summary: '',
                      content: '',
                      coverImageUrl: '',
                      seoDescription: '',
                      seoKeywords: '',
                      featured: false,
                      changeSummary: 'Initial publication',
                      status: 'PUBLISHED',
                    });
                  }}
                  className="h-10 px-4 rounded-md bg-navy text-white text-xs font-semibold hover:bg-navy-hover inline-flex items-center gap-1.5 cursor-pointer"
                >
                  <Plus className="w-4 h-4" />
                  New Blog Post
                </button>
              </div>
            </div>

            <div className="flex items-center gap-2 border-b border-slate-200">
              <button
                type="button"
                onClick={() => setBlogSubtab('articles')}
                className={`px-3 py-2 text-xs font-semibold border-b-2 cursor-pointer ${
                  blogSubtab === 'articles' ? 'border-navy text-navy' : 'border-transparent text-slate-500 hover:text-slate-800'
                }`}
              >
                Articles ({blogPosts.length})
              </button>
              <button
                type="button"
                onClick={() => setBlogSubtab('comments')}
                className={`px-3 py-2 text-xs font-semibold border-b-2 cursor-pointer ${
                  blogSubtab === 'comments' ? 'border-navy text-navy' : 'border-transparent text-slate-500 hover:text-slate-800'
                }`}
              >
                Comments Moderation
              </button>
            </div>

            {blogSubtab === 'comments' ? (
              <AdminBlogModerationSubtab onNotice={flash} onOpenPublicBlog={onOpenPublicBlog} />
            ) : (
              <>
                {editingPost && (
                  <form
                    onSubmit={(e) => void handleSaveBlogPost(e)}
                    className="bg-white border border-slate-200 rounded-md p-5 space-y-3"
                  >
                    <div className="flex items-center justify-between">
                      <h3 className="text-sm font-bold text-navy">
                        {editingPost.id ? `Edit Blog Article (v${editingPost.versionNumber ?? 1})` : 'Write New Blog Article'}
                      </h3>
                      <button type="button" onClick={() => setEditingPost(null)} className="text-slate-500 hover:text-slate-800 cursor-pointer">
                        <X className="w-4 h-4" />
                      </button>
                    </div>
                    <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                      <input
                        required
                        placeholder="Article Title"
                        value={editingPost.title || ''}
                        onChange={(e) => setEditingPost({...editingPost, title: e.target.value})}
                        className="h-10 rounded-md border border-slate-300 px-3 text-xs sm:col-span-2"
                      />
                      <select
                        value={editingPost.category || 'Clinical Governance'}
                        onChange={(e) => setEditingPost({...editingPost, category: e.target.value})}
                        className="h-10 rounded-md border border-slate-300 bg-white px-3 text-xs"
                      >
                        <option value="Clinical Governance">Clinical Governance</option>
                        <option value="Patient Experience">Patient Experience</option>
                        <option value="Compliance & Security">Compliance &amp; Security</option>
                        <option value="Hospital Operations">Hospital Operations</option>
                        <option value="Product Updates">Product Updates</option>
                      </select>
                    </div>
                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                      <input
                        placeholder="URL Slug (auto-generated if blank)"
                        value={editingPost.slug || ''}
                        onChange={(e) => setEditingPost({...editingPost, slug: e.target.value})}
                        className="h-10 rounded-md border border-slate-300 px-3 text-xs font-mono"
                      />
                      <select
                        value={editingPost.status || 'PUBLISHED'}
                        onChange={(e) =>
                          setEditingPost({...editingPost, status: e.target.value as 'DRAFT' | 'PUBLISHED'})
                        }
                        className="h-10 rounded-md border border-slate-300 bg-white px-3 text-xs"
                      >
                        <option value="PUBLISHED">Published (Live on /blog)</option>
                        <option value="DRAFT">Draft (Hidden from public)</option>
                      </select>
                    </div>
                    <input
                      required
                      placeholder="Short Summary (shown on blog cards)"
                      value={editingPost.summary || ''}
                      onChange={(e) => setEditingPost({...editingPost, summary: e.target.value})}
                      className="w-full h-10 rounded-md border border-slate-300 px-3 text-xs"
                    />
                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                      <input
                        placeholder="SEO Meta Description (max 160 chars)"
                        maxLength={200}
                        value={editingPost.seoDescription || ''}
                        onChange={(e) => setEditingPost({...editingPost, seoDescription: e.target.value})}
                        className="h-10 rounded-md border border-slate-300 px-3 text-xs"
                      />
                      <input
                        placeholder="SEO Keywords (comma-separated)"
                        value={editingPost.seoKeywords || ''}
                        onChange={(e) => setEditingPost({...editingPost, seoKeywords: e.target.value})}
                        className="h-10 rounded-md border border-slate-300 px-3 text-xs"
                      />
                    </div>
                    <div className="grid grid-cols-1 sm:grid-cols-3 gap-3 items-center">
                      <input
                        placeholder="Cover Image URL (https:// or /assets/...)"
                        value={editingPost.coverImageUrl || ''}
                        onChange={(e) => setEditingPost({...editingPost, coverImageUrl: e.target.value})}
                        className="h-10 rounded-md border border-slate-300 px-3 text-xs sm:col-span-2"
                      />
                      <label className="inline-flex items-center gap-2 text-xs text-slate-700 cursor-pointer px-1">
                        <input
                          type="checkbox"
                          checked={Boolean(editingPost.featured)}
                          onChange={(e) => setEditingPost({...editingPost, featured: e.target.checked})}
                        />
                        Featured Article
                      </label>
                    </div>
                    <input
                      placeholder="Revision Change Summary (e.g. Updated NEWS2 scoring guidance)"
                      value={editingPost.changeSummary || ''}
                      onChange={(e) => setEditingPost({...editingPost, changeSummary: e.target.value})}
                      className="w-full h-10 rounded-md border border-slate-300 px-3 text-xs"
                    />
                    <textarea
                      required
                      rows={8}
                      placeholder="Article body (supports ## section headings and clean paragraphs)..."
                      value={editingPost.content || ''}
                      onChange={(e) => setEditingPost({...editingPost, content: e.target.value})}
                      className="w-full rounded-md border border-slate-300 p-3 text-xs leading-relaxed"
                    />
                    <div className="flex justify-end gap-2">
                      <button type="button" onClick={() => setEditingPost(null)} className="h-9 px-3 rounded-md border border-slate-300 text-xs text-slate-600 cursor-pointer">
                        Cancel
                      </button>
                      <button type="submit" className="h-9 px-4 rounded-md bg-navy text-white text-xs font-semibold cursor-pointer">
                        {editingPost.id ? 'Update Article' : 'Save Article'}
                      </button>
                    </div>
                  </form>
                )}

                <div className="bg-white border border-slate-200 rounded-md p-3">
                  <div className="relative">
                    <Search className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
                    <input
                      type="search"
                      value={blogQ}
                      onChange={(e) => setBlogQ(e.target.value)}
                      placeholder="Filter articles by title, slug, or category..."
                      className="w-full h-10 pl-9 pr-3 rounded-md border border-slate-300 text-xs"
                    />
                  </div>
                </div>

                <div className="bg-white border border-slate-200 rounded-md divide-y divide-slate-100">
                  {blogLoading && filteredBlogPosts.length === 0 ? (
                    <div className="p-8 text-center text-xs text-slate-500">Loading blog articles…</div>
                  ) : filteredBlogPosts.length === 0 ? (
                    <div className="p-8 text-center text-xs text-slate-500">No matching blog posts.</div>
                  ) : (
                    filteredBlogPosts.map((post) => (
                      <div key={post.id} className="p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                        <div className="min-w-0">
                          <div className="flex flex-wrap items-center gap-2 text-xs">
                            <span className={`font-semibold ${post.status === 'PUBLISHED' ? 'text-emerald-700' : 'text-amber-700'}`}>
                              {post.status}
                            </span>
                            {post.featured && <span className="font-semibold text-indigo-700">Featured</span>}
                            <span className="text-slate-400">·</span>
                            <span className="text-slate-600">{post.category}</span>
                            <span className="text-slate-400">·</span>
                            <span className="font-mono text-slate-400 truncate">/blog/{post.slug}</span>
                          </div>
                          <h3 className="text-sm font-bold text-navy mt-0.5">{post.title}</h3>
                          <p className="text-xs text-slate-600 line-clamp-1 mt-0.5">{post.summary}</p>
                        </div>
                        <div className="flex flex-wrap items-center gap-1.5 shrink-0">
                          {post.status === 'PUBLISHED' && onOpenPublicBlog && (
                            <button
                              type="button"
                              onClick={() => onOpenPublicBlog(post.slug)}
                              className="h-8 px-2.5 rounded border border-slate-200 text-xs text-slate-700 hover:border-navy cursor-pointer"
                            >
                              Read
                            </button>
                          )}
                          <button
                            type="button"
                            onClick={() => setRevisionsPost({id: post.id, title: post.title})}
                            className="h-8 px-2.5 rounded border border-slate-200 text-xs text-slate-700 hover:border-navy inline-flex items-center gap-1 cursor-pointer"
                          >
                            <History className="w-3 h-3" /> History
                          </button>
                          <button
                            type="button"
                            onClick={() => setEditingPost({...post, changeSummary: ''})}
                            className="h-8 px-2.5 rounded border border-slate-200 text-xs text-slate-700 hover:border-navy cursor-pointer"
                          >
                            Edit
                          </button>
                          {confirmDeleteBlogId === post.id ? (
                            <>
                              <button
                                type="button"
                                onClick={() => void handleDeleteBlogPost(post.id)}
                                className="h-8 px-2.5 rounded bg-red-600 text-white text-xs font-semibold cursor-pointer"
                              >
                                Confirm
                              </button>
                              <button
                                type="button"
                                onClick={() => setConfirmDeleteBlogId(null)}
                                className="h-8 px-2 rounded border border-slate-200 text-xs text-slate-600 cursor-pointer"
                              >
                                No
                              </button>
                            </>
                          ) : (
                            <button
                              type="button"
                              onClick={() => setConfirmDeleteBlogId(post.id)}
                              className="h-8 px-2.5 rounded border border-red-200 text-xs text-red-700 hover:bg-red-50 cursor-pointer"
                            >
                              Delete
                            </button>
                          )}
                        </div>
                      </div>
                    ))
                  )}
                </div>
              </>
            )}

            {revisionsPost && (
              <AdminBlogRevisionsModal
                postId={revisionsPost.id}
                postTitle={revisionsPost.title}
                onClose={() => setRevisionsPost(null)}
                onRestored={() => void loadBlog()}
                onNotice={flash}
              />
            )}
          </div>
        )}

        {/* ── 9. BILLING, PLANS EDITOR & PAYMENTS LEDGER ──────────────────── */}
        {section === 'billing' && (
          <div className="space-y-5">
            <div>
              <h2 className="font-display text-xl font-bold text-navy tracking-tight">
                Billing, Plans &amp; Payment Gateways (PayPal + MTN MoMo)
              </h2>
              <p className="text-xs text-slate-600 mt-0.5">
                Configure free-mode posture, edit subscription pricing/copy, test gateways, and manage payment transaction statuses.
              </p>
            </div>

            {billingLoading || !paymentsData ? (
              <div className="space-y-4">
                <div className="h-20 rounded-md border border-slate-200 bg-white animate-pulse" />
                <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
                  <div className="h-36 rounded-md border border-slate-200 bg-white animate-pulse" />
                  <div className="h-36 rounded-md border border-slate-200 bg-white animate-pulse" />
                </div>
              </div>
            ) : (
              <>
                <section className="bg-white border border-slate-200 rounded-md p-5 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
                  <div className="space-y-1">
                    <div className="text-xs font-bold uppercase tracking-wider text-emerald-700">
                      {paymentsData.billingEnabled ? 'Paid Billing Active' : '100% Free Mode Active'}
                    </div>
                    <p className="text-xs text-slate-600 max-w-2xl">{paymentsData.freeTierNotice}</p>
                  </div>
                  <button
                    type="button"
                    onClick={() =>
                      void handleUpdateBillingSettings(
                        {billingEnabled: !paymentsData.billingEnabled},
                        !paymentsData.billingEnabled
                          ? 'Paid Billing enabled. PayPal & MTN MoMo plans are now active.'
                          : 'Platform switched back to 100% Free Mode.',
                      )
                    }
                    className={`h-10 px-4 rounded-md text-xs font-semibold shrink-0 cursor-pointer ${
                      paymentsData.billingEnabled
                        ? 'border border-slate-300 bg-white text-slate-800 hover:border-navy'
                        : 'bg-navy text-white hover:bg-navy-hover'
                    }`}
                  >
                    {paymentsData.billingEnabled ? 'Switch Back to Free Mode' : 'Enable Future Paid Billing'}
                  </button>
                </section>

                <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
                  <section className="bg-white border border-slate-200 rounded-md p-5 space-y-3">
                    <div className="flex items-center justify-between">
                      <h3 className="text-sm font-bold text-navy">PayPal REST v2 Checkout</h3>
                      <span className={`text-xs font-semibold ${paymentsData.readiness.paypalConfigured ? 'text-emerald-700' : 'text-amber-700'}`}>
                        {paymentsData.readiness.paypalConfigured ? 'Credentials Ready' : 'Awaiting .env Keys'}
                      </span>
                    </div>
                    <p className="text-xs text-slate-600">
                      Webhook: <code className="font-mono text-xs">/api/v1/payments/paypal/webhook</code>. Set <code className="font-mono text-xs">PAYPAL_CLIENT_ID</code> and <code className="font-mono text-xs">PAYPAL_CLIENT_SECRET</code> in <code className="font-mono text-xs">.env</code>.
                    </p>
                    <div className="flex flex-wrap items-center gap-2">
                      <label className="text-xs text-slate-600">Mode:</label>
                      <select
                        value={paymentsData.paypalMode}
                        onChange={(e) =>
                          void handleUpdateBillingSettings(
                            {paypalMode: e.target.value as 'sandbox' | 'live'},
                            `PayPal mode updated to ${e.target.value}.`,
                          )
                        }
                        className="h-9 rounded-md border border-slate-300 bg-white px-2.5 text-xs"
                      >
                        <option value="sandbox">Sandbox (Testing)</option>
                        <option value="live">Live Production</option>
                      </select>
                      <button
                        type="button"
                        disabled={paymentBusy}
                        onClick={() => void handleTestPayPalOrder()}
                        className="h-9 px-3 rounded-md border border-navy text-xs font-semibold text-navy hover:bg-slate-50 cursor-pointer ms-auto"
                      >
                        Test PayPal Order
                      </button>
                    </div>
                  </section>

                  <section className="bg-white border border-slate-200 rounded-md p-5 space-y-3">
                    <div className="flex items-center justify-between">
                      <h3 className="text-sm font-bold text-navy">MTN MoMo Collections API</h3>
                      <span className={`text-xs font-semibold ${paymentsData.readiness.mtnMomoConfigured ? 'text-emerald-700' : 'text-amber-700'}`}>
                        {paymentsData.readiness.mtnMomoConfigured ? 'Credentials Ready' : 'Awaiting .env Keys'}
                      </span>
                    </div>
                    <p className="text-xs text-slate-600">
                      Callback: <code className="font-mono text-xs">/api/v1/payments/mtn-momo/callback</code>. Set <code className="font-mono text-xs">MTN_MOMO_SUBSCRIPTION_KEY</code>, <code className="font-mono text-xs">MTN_MOMO_API_USER</code>, and <code className="font-mono text-xs">MTN_MOMO_API_KEY</code>.
                    </p>
                    <div className="flex flex-wrap items-center gap-2">
                      <select
                        value={paymentsData.mtnMomoEnvironment}
                        onChange={(e) =>
                          void handleUpdateBillingSettings(
                            {mtnMomoEnvironment: e.target.value},
                            `MTN MoMo environment set to ${e.target.value}.`,
                          )
                        }
                        className="h-9 rounded-md border border-slate-300 bg-white px-2.5 text-xs"
                      >
                        <option value="sandbox">sandbox (EUR)</option>
                        <option value="mtncameroon">mtncameroon (XAF)</option>
                        <option value="mtncongo">mtncongo (XAF)</option>
                        <option value="mtnuganda">mtnuganda</option>
                        <option value="mtnghana">mtnghana</option>
                        <option value="mtnivorycoast">mtnivorycoast</option>
                        <option value="mtnrwanda">mtnrwanda</option>
                      </select>
                      <input
                        value={testMsisdn}
                        onChange={(e) => setTestMsisdn(e.target.value)}
                        placeholder="MSISDN (e.g. 237670000000)"
                        className="h-9 flex-1 min-w-[140px] rounded-md border border-slate-300 px-2.5 text-xs font-mono"
                      />
                      <button
                        type="button"
                        disabled={paymentBusy}
                        onClick={() => void handleTestMtnMomo()}
                        className="h-9 px-3 rounded-md border border-navy text-xs font-semibold text-navy hover:bg-slate-50 cursor-pointer"
                      >
                        Test MoMo
                      </button>
                    </div>
                  </section>
                </div>

                {/* Editable Plans & Free-Tier Notice */}
                <section className="space-y-3">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <h3 className="text-sm font-bold text-navy">Subscription Tiers &amp; Public Notice</h3>
                    <div className="flex items-center gap-2">
                      <select
                        value={testPlanCode}
                        onChange={(e) => setTestPlanCode(e.target.value)}
                        className="h-8 rounded border border-slate-300 bg-white px-2 text-xs"
                      >
                        {paymentsData.plans
                          .filter((p) => p.monthlyUsdCents > 0)
                          .map((p) => (
                            <option key={p.code} value={p.code}>
                              Test Plan: {p.name}
                            </option>
                          ))}
                      </select>
                      <button
                        type="button"
                        onClick={() => setEditingPlans((v) => !v)}
                        className="h-8 px-3 rounded border border-slate-300 bg-white text-xs font-semibold text-navy hover:border-navy inline-flex items-center gap-1 cursor-pointer"
                      >
                        <Pencil className="w-3 h-3" /> {editingPlans ? 'Close Editor' : 'Edit Plans & Notice'}
                      </button>
                    </div>
                  </div>

                  {editingPlans ? (
                    <div className="bg-white border border-slate-200 rounded-md p-4 space-y-4">
                      <label className="block space-y-1">
                        <span className="text-xs font-semibold text-slate-700">Public Free-Tier Notice</span>
                        <input
                          value={draftFreeNotice}
                          onChange={(e) => setDraftFreeNotice(e.target.value)}
                          className="w-full h-10 rounded-md border border-slate-300 px-3 text-xs"
                        />
                      </label>
                      <div className="grid grid-cols-1 lg:grid-cols-3 gap-4">
                        {draftPlans.map((plan, idx) => (
                          <div key={plan.code} className="border border-slate-200 rounded-md p-3 space-y-2">
                            <div className="font-mono text-[11px] text-slate-500">{plan.code}</div>
                            <input
                              value={plan.name}
                              onChange={(e) => {
                                const next = [...draftPlans];
                                next[idx] = {...plan, name: e.target.value};
                                setDraftPlans(next);
                              }}
                              className="w-full h-9 rounded border border-slate-300 px-2.5 text-xs font-semibold"
                            />
                            <div className="grid grid-cols-2 gap-2">
                              <label className="block space-y-0.5">
                                <span className="text-[10px] text-slate-500">USD / mo</span>
                                <input
                                  type="number"
                                  min={0}
                                  value={Math.round(plan.monthlyUsdCents / 100)}
                                  onChange={(e) => {
                                    const next = [...draftPlans];
                                    next[idx] = {...plan, monthlyUsdCents: Math.max(0, Number(e.target.value) || 0) * 100};
                                    setDraftPlans(next);
                                  }}
                                  className="w-full h-9 rounded border border-slate-300 px-2 text-xs tabular-nums"
                                />
                              </label>
                              <label className="block space-y-0.5">
                                <span className="text-[10px] text-slate-500">XAF / mo</span>
                                <input
                                  type="number"
                                  min={0}
                                  value={plan.monthlyXaf}
                                  onChange={(e) => {
                                    const next = [...draftPlans];
                                    next[idx] = {...plan, monthlyXaf: Math.max(0, Number(e.target.value) || 0)};
                                    setDraftPlans(next);
                                  }}
                                  className="w-full h-9 rounded border border-slate-300 px-2 text-xs tabular-nums"
                                />
                              </label>
                            </div>
                            <textarea
                              rows={2}
                              value={plan.description}
                              onChange={(e) => {
                                const next = [...draftPlans];
                                next[idx] = {...plan, description: e.target.value};
                                setDraftPlans(next);
                              }}
                              className="w-full rounded border border-slate-300 p-2 text-xs"
                            />
                          </div>
                        ))}
                      </div>
                      <div className="flex justify-end gap-2">
                        <button type="button" onClick={() => setEditingPlans(false)} className="h-9 px-3 rounded border border-slate-300 text-xs text-slate-600 cursor-pointer">
                          Cancel
                        </button>
                        <button type="button" onClick={() => void handleSavePlansAndNotice()} className="h-9 px-4 rounded bg-navy text-white text-xs font-semibold cursor-pointer">
                          Save Plans &amp; Notice
                        </button>
                      </div>
                    </div>
                  ) : (
                    <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
                      {paymentsData.plans.map((plan) => (
                        <div key={plan.code} className="bg-white border border-slate-200 rounded-md p-4 space-y-2">
                          <div className="text-sm font-bold text-navy">{plan.name}</div>
                          <div className="font-display text-lg font-bold text-navy tabular-nums">
                            {plan.monthlyUsdCents === 0
                              ? 'Free ($0 / 0 XAF)'
                              : `$${(plan.monthlyUsdCents / 100).toFixed(0)}/mo · ${plan.monthlyXaf.toLocaleString()} XAF/mo`}
                          </div>
                          <p className="text-xs text-slate-600">{plan.description}</p>
                        </div>
                      ))}
                    </div>
                  )}
                </section>

                {/* Billing Analytics Charts */}
                <AdminBillingCharts transactions={paymentsData.transactions} />

                {/* Payment Transactions Ledger */}
                <section className="bg-white border border-slate-200 rounded-md overflow-hidden">
                  <div className="px-4 py-3 border-b border-slate-200 flex flex-wrap items-center justify-between gap-2 text-xs">
                    <span className="font-bold text-navy">
                      Payment Transactions Ledger ({filteredTransactions.length})
                    </span>
                    <div className="flex flex-wrap items-center gap-2">
                      <select
                        value={txStatusFilter}
                        onChange={(e) => setTxStatusFilter(e.target.value)}
                        className="h-8 rounded border border-slate-300 bg-white px-2 text-xs"
                      >
                        <option value="ALL">All Statuses</option>
                        <option value="PENDING">Pending</option>
                        <option value="COMPLETED">Completed</option>
                        <option value="FAILED">Failed</option>
                        <option value="CANCELLED">Cancelled</option>
                        <option value="REFUNDED">Refunded</option>
                      </select>
                      <button
                        type="button"
                        onClick={() =>
                          downloadLocalCsv(
                            `opes-payments-${new Date().toISOString().slice(0, 10)}.csv`,
                            ['Reference', 'Provider', 'Plan', 'Amount', 'Currency', 'Payer', 'Status', 'CreatedAt'],
                            filteredTransactions.map((tx) => [
                              tx.reference,
                              tx.provider,
                              tx.planCode,
                              (tx.amountCents / 100).toFixed(2),
                              tx.currency,
                              tx.payerIdentifier,
                              tx.status,
                              tx.createdAt,
                            ]),
                          )
                        }
                        className="h-8 px-2.5 rounded border border-slate-300 text-xs text-slate-700 hover:border-navy inline-flex items-center gap-1 cursor-pointer whitespace-nowrap"
                      >
                        <Download className="w-3 h-3" /> CSV
                      </button>
                    </div>
                  </div>
                  <div className="overflow-x-auto">
                  <table className="w-full text-left text-xs">
                    <thead className="bg-slate-50 border-b border-slate-200 text-[11px] font-semibold text-slate-500 uppercase tracking-wider">
                      <tr>
                        <th className="py-2 px-3">Reference</th>
                        <th className="py-2 px-3">Provider</th>
                        <th className="py-2 px-3">Plan</th>
                        <th className="py-2 px-3">Amount</th>
                        <th className="py-2 px-3">Payer</th>
                        <th className="py-2 px-3">Status</th>
                        <th className="py-2 px-3 text-right">Invoice</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-slate-100">
                      {filteredTransactions.length === 0 ? (
                        <tr>
                          <td colSpan={7} className="py-6 text-center text-slate-500">
                            No payment transactions match this filter.
                          </td>
                        </tr>
                      ) : (
                        filteredTransactions.map((tx) => (
                          <tr key={tx.id}>
                            <td className="py-2 px-3 font-mono text-xs text-navy">{tx.reference}</td>
                            <td className="py-2 px-3 font-semibold">{tx.provider}</td>
                            <td className="py-2 px-3">{tx.planCode}</td>
                            <td className="py-2 px-3 font-mono tabular-nums">
                              {(tx.amountCents / 100).toFixed(2)} {tx.currency}
                            </td>
                            <td className="py-2 px-3 text-slate-600">{tx.payerIdentifier}</td>
                            <td className="py-2 px-3">
                              <select
                                value={tx.status}
                                onChange={(e) => void handleUpdateTxStatus(tx.id, e.target.value)}
                                className="h-8 rounded-md border border-slate-300 bg-white px-2 text-xs font-semibold"
                              >
                                <option value="PENDING">PENDING</option>
                                <option value="COMPLETED">COMPLETED</option>
                                <option value="FAILED">FAILED</option>
                                <option value="CANCELLED">CANCELLED</option>
                                <option value="REFUNDED">REFUNDED</option>
                              </select>
                            </td>
                            <td className="py-2 px-3 text-right">
                              <button
                                type="button"
                                onClick={async () => {
                                  try {
                                    const resp = await authFetch(`/api/v1/admin/cpanel/invoices/${tx.id}/pdf`);
                                    if (!resp.ok) throw new Error('Unable to generate invoice PDF');
                                    const blob = await resp.blob();
                                    const url = URL.createObjectURL(blob);
                                    const a = document.createElement('a');
                                    a.href = url;
                                    a.download = `OPES-Invoice-${tx.reference}.pdf`;
                                    a.click();
                                    URL.revokeObjectURL(url);
                                  } catch (err) {
                                    flash('err', err instanceof Error ? err.message : 'Invoice download failed.');
                                  }
                                }}
                                className="inline-flex items-center gap-1 px-2 py-1 rounded border border-slate-300 bg-white text-[11px] font-semibold text-navy hover:border-navy cursor-pointer whitespace-nowrap"
                              >
                                <Download className="w-3 h-3" /> PDF
                              </button>
                            </td>
                          </tr>
                        ))
                      )}
                    </tbody>
                  </table>
                  </div>
                </section>
              </>
            )}
          </div>
        )}

        {/* ── 10. EMBEDDED AUDIT LOG & HASH-CHAIN VERIFIER ────────────────── */}
        {section === 'audit' && (
          <Suspense fallback={<div className="p-8 text-xs text-slate-500">Loading audit ledger…</div>}>
            <AuditView embedded />
          </Suspense>
        )}

        {/* ── 11. EMBEDDED HOSPITAL BRANDING & SEAL STUDIO ────────────────── */}
        {section === 'branding' && branding && onSaveBranding && (
          <Suspense fallback={<div className="p-8 text-xs text-slate-500">Loading branding studio…</div>}>
            <BrandingView branding={branding} onSave={onSaveBranding} canEdit embedded />
          </Suspense>
        )}

        {/* ── 12. EMBEDDED SECURITY, SSO, MFA & ENTERPRISE SUITE ──────────── */}
        {section === 'security' && currentUser && (
          <Suspense fallback={<div className="p-8 text-xs text-slate-500">Loading security &amp; enterprise controls…</div>}>
            <EnterpriseSuiteView
              currentUser={currentUser}
              onToast={(msg) => {
                flash('ok', msg);
                onToast?.(msg);
              }}
            />
          </Suspense>
        )}

        {/* ── 13. LIVE FULL-PLATFORM AUDIT & INTEGRITY CONSOLE ────────────── */}
        {section === 'platform-audit' && (
          <AdminPlatformAuditSection
            onToast={(msg) => {
              flash('ok', msg);
              onToast?.(msg);
            }}
          />
        )}

        {/* ── 14. FAQ & HOW-TO CMS EDITORS ────────────────────────────────── */}
        {section === 'content-cms' && <AdminContentCmsSection onNotice={flash} />}

        {/* ── 15. ACTIVE SESSIONS, FAILED LOGINS, MAINTENANCE, BACKUPS & WEBHOOKS */}
        {section === 'cpanel-deep' && <AdminCpanelDeepSection onNotice={flash} />}

        {/* ── 16. OPS, BACKUPS/RESTORE, HEALTH MONITOR, ONBOARDING & SEO ──── */}
        {section === 'ops' && (
          <AdminOpsConsoleSection
            departments={departments}
            currentUserEmail={currentUserEmail}
            onNotice={flash}
            onInstitutionsChanged={onInstitutionsChanged}
            onDepartmentOverridesChanged={onDepartmentOverridesChanged}
          />
        )}
      </div>

      {csvImportMode && (
        <CsvImportModal
          mode={csvImportMode}
          onClose={() => setCsvImportMode(null)}
          onImported={(message) => {
            flash('ok', message);
            onToast?.(message);
            if (csvImportMode === 'staff') {
              void loadUsers();
            }
          }}
        />
      )}
    </div>
  );
}
