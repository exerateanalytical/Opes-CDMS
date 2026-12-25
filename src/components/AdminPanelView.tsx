import {useCallback, useEffect, useState} from 'react';
import {
  Activity,
  Building2,
  CheckCircle2,
  CreditCard,
  ExternalLink,
  FileText,
  KeyRound,
  LayoutDashboard,
  Mail,
  Newspaper,
  Plus,
  RefreshCw,
  Search,
  Server,
  ShieldAlert,
  ShieldCheck,
  Trash2,
  Users,
  X,
} from 'lucide-react';
import {apiFetch} from '../lib/api.ts';
import {ROLE_LABELS, ROLE_OPTIONS, type StaffRole} from '../shared/permissions.ts';
import type {Department} from '../shared/types.ts';
import {useLanguage} from '../contexts/LanguageContext.tsx';
import {AdminOpsConsoleSection} from './AdminOpsConsoleSection.tsx';

type AdminSection = 'overview' | 'forms' | 'users' | 'institutions' | 'blog' | 'billing' | 'ops';

interface AdminPanelViewProps {
  departments: Department[];
  currentUserEmail: string;
  onOpenTemplatePreview?: (code: string) => void;
  onOpenTemplateBuilder?: (code: string) => void;
  onOpenPublicBlog?: (slug?: string) => void;
  onInstitutionsChanged?: () => void;
  onDepartmentOverridesChanged?: () => void;
}

interface PlatformSettingsData {
  slug: string;
  billingEnabled: boolean;
  freeTierNotice: string;
  enabledDemoRoles: string[];
  deletedDemoEmails: string[];
  paypalMode: 'sandbox' | 'live';
  mtnMomoEnvironment: string;
  billingPlans: Array<{
    code: string;
    name: string;
    monthlyUsdCents: number;
    monthlyXaf: number;
    description: string;
    features: string[];
  }>;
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
  authorName: string;
  seoDescription: string;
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
];

export function AdminPanelView({
  departments,
  currentUserEmail,
  onOpenTemplatePreview,
  onOpenTemplateBuilder,
  onOpenPublicBlog,
  onInstitutionsChanged,
  onDepartmentOverridesChanged,
}: AdminPanelViewProps) {
  const {t, dir} = useLanguage();
  const [section, setSection] = useState<AdminSection>('overview');
  const [notice, setNotice] = useState<{tone: 'ok' | 'err'; text: string} | null>(null);

  // Overview state
  const [overview, setOverview] = useState<AdminOverviewData | null>(null);
  const [overviewLoading, setOverviewLoading] = useState(true);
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
  const [confirmDeleteInstId, setConfirmDeleteInstId] = useState<number | null>(null);

  // Blog state
  const [blogPosts, setBlogPosts] = useState<BlogPostRow[]>([]);
  const [blogLoading, setBlogLoading] = useState(false);
  const [editingPost, setEditingPost] = useState<Partial<BlogPostRow> | null>(null);
  const [confirmDeleteBlogId, setConfirmDeleteBlogId] = useState<number | null>(null);

  // Billing state
  const [paymentsData, setPaymentsData] = useState<{
    billingEnabled: boolean;
    freeTierNotice: string;
    paypalMode: 'sandbox' | 'live';
    mtnMomoEnvironment: string;
    plans: PlatformSettingsData['billingPlans'];
    readiness: {paypalConfigured: boolean; mtnMomoConfigured: boolean; mtnMomoCallbackUrl: string | null};
    transactions: PaymentTxRow[];
  } | null>(null);
  const [billingLoading, setBillingLoading] = useState(false);
  const [testPlanCode, setTestPlanCode] = useState('MULTI_CAMPUS_PRO');
  const [testMsisdn, setTestMsisdn] = useState('237670000000');
  const [paymentBusy, setPaymentBusy] = useState(false);

  const flash = (tone: 'ok' | 'err', text: string) => {
    setNotice({tone, text});
  };

  const loadOverview = useCallback(async () => {
    setOverviewLoading(true);
    try {
      const data = await apiFetch<AdminOverviewData>('/api/v1/admin/overview');
      setOverview(data);
    } catch (err) {
      flash('err', err instanceof Error ? err.message : 'Unable to load admin overview.');
    } finally {
      setOverviewLoading(false);
    }
  }, []);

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
  }, [formsQ, formsDept, formsStatus, formsPage]);

  const loadUsers = useCallback(async () => {
    setUsersLoading(true);
    try {
      const data = await apiFetch<{users: AdminUserRow[]}>('/api/v1/admin/staff');
      setUsersList(data.users);
    } catch (err) {
      flash('err', err instanceof Error ? err.message : 'Failed to load staff users.');
    } finally {
      setUsersLoading(false);
    }
  }, []);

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
  }, []);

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
  }, []);

  const loadBilling = useCallback(async () => {
    setBillingLoading(true);
    try {
      const data = await apiFetch<NonNullable<typeof paymentsData>>('/api/v1/admin/payments');
      setPaymentsData(data);
    } catch (err) {
      flash('err', err instanceof Error ? err.message : 'Failed to load billing settings.');
    } finally {
      setBillingLoading(false);
    }
  }, []);

  useEffect(() => {
    if (section === 'overview') void loadOverview();
    if (section === 'forms') void loadForms();
    if (section === 'users') void loadUsers();
    if (section === 'institutions') void loadInstitutions();
    if (section === 'blog') void loadBlog();
    if (section === 'billing') void loadBilling();
  }, [section, loadOverview, loadForms, loadUsers, loadInstitutions, loadBlog, loadBilling]);

  // Live AJAX search debounce for Forms tab
  useEffect(() => {
    if (section !== 'forms') return;
    const t = setTimeout(() => {
      void loadForms();
    }, 180);
    return () => clearTimeout(t);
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
        seoDescription: editingPost.seoDescription || editingPost.summary || '',
        status: editingPost.status || 'DRAFT',
      };
      if (editingPost.id) {
        await apiFetch(`/api/v1/admin/blog/${editingPost.id}`, {
          method: 'PUT',
          body: JSON.stringify(payload),
        });
        flash('ok', 'Blog article updated.');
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

  const sidebarItems: Array<{id: AdminSection; label: string; icon: typeof LayoutDashboard; color: string}> = [
    {id: 'overview', label: t('adm.tabOverview'), icon: LayoutDashboard, color: 'text-blue-600'},
    {id: 'forms', label: t('adm.tabForms'), icon: FileText, color: 'text-indigo-600'},
    {id: 'users', label: t('adm.tabUsers'), icon: Users, color: 'text-teal-600'},
    {id: 'institutions', label: t('adm.tabInstitutions'), icon: Building2, color: 'text-emerald-600'},
    {id: 'blog', label: t('adm.tabBlog'), icon: Newspaper, color: 'text-amber-600'},
    {id: 'billing', label: t('adm.tabBilling'), icon: CreditCard, color: 'text-violet-600'},
    {id: 'ops', label: t('adm.tabOps'), icon: Server, color: 'text-sky-600'},
  ];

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

  return (
    <div dir={dir} className="bg-[#F8FAFC] min-h-[calc(100vh-4rem)] flex flex-col lg:flex-row">
      {/* Dedicated Left Sidebar (Desktop 256px fixed, Mobile horizontal strip) */}
      <aside className="lg:w-[256px] lg:shrink-0 bg-white border-b lg:border-b-0 lg:border-e border-slate-200">
        <div className="px-4 py-4 border-b border-slate-200">
          <div className="text-xs font-semibold uppercase tracking-wider text-slate-400">
            System Governance
          </div>
          <h1 className="font-display text-base font-bold text-[#0F2942] mt-0.5">
            Admin Control Panel
          </h1>
        </div>
        <nav
          aria-label="Admin sections"
          className="flex lg:flex-col overflow-x-auto lg:overflow-x-visible p-2 gap-1"
        >
          {sidebarItems.map((item) => {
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
                className={`shrink-0 lg:w-full flex items-center gap-2.5 px-3 py-2.5 min-h-[44px] rounded-md text-sm font-medium transition-colors cursor-pointer whitespace-nowrap ${
                  active
                    ? 'bg-[#0F2942] text-white font-semibold'
                    : 'text-slate-700 hover:bg-slate-100'
                }`}
              >
                <Icon className={`w-4 h-4 shrink-0 ${active ? 'text-white' : item.color}`} />
                <span>{item.label}</span>
              </button>
            );
          })}
        </nav>
      </aside>

      {/* Main Admin Workspace */}
      <div className="flex-1 min-w-0 p-4 sm:p-6 lg:p-8 space-y-6 max-w-[1280px]">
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
                <CheckCircle2 className="w-4 h-4 text-emerald-600 shrink-0" />
              ) : (
                <ShieldAlert className="w-4 h-4 text-red-600 shrink-0" />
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

        {/* ── 1. OVERVIEW & DEMO ACCOUNTS ─────────────────────────────────── */}
        {section === 'overview' && (
          <div className="space-y-6">
            <div className="flex flex-wrap items-center justify-between gap-3">
              <div>
                <h2 className="font-display text-xl font-bold text-[#0F2942]">
                  Platform Overview &amp; Launch Controls
                </h2>
                <p className="text-xs text-slate-600 mt-0.5">
                  Manage Quick Demo Login visibility, SMTP email delivery, and live server readiness before production launch.
                </p>
              </div>
              <button
                type="button"
                onClick={() => void loadOverview()}
                className="inline-flex items-center gap-1.5 h-10 px-3 rounded-md border border-slate-300 bg-white text-xs font-medium text-slate-700 hover:border-[#0F2942] cursor-pointer"
              >
                <RefreshCw className={`w-3.5 h-3.5 ${overviewLoading ? 'animate-spin' : ''}`} />
                {t('adm.refresh')}
              </button>
            </div>

            {overview && (
              <>
                <div className="grid grid-cols-2 lg:grid-cols-4 gap-3 sm:gap-4">
                  {[
                    {label: 'Active Forms', value: overview.counts.templates, icon: FileText, color: 'text-indigo-600'},
                    {label: 'Staff Accounts', value: `${overview.counts.activeUsers}/${overview.counts.users}`, icon: Users, color: 'text-teal-600'},
                    {label: 'Institutions', value: overview.counts.institutions, icon: Building2, color: 'text-emerald-600'},
                    {label: 'Published Articles', value: `${overview.counts.publishedBlogs}/${overview.counts.totalBlogs}`, icon: Newspaper, color: 'text-amber-600'},
                  ].map((stat) => {
                    const Icon = stat.icon;
                    return (
                      <div key={stat.label} className="bg-white border border-slate-200 rounded-md p-4">
                        <div className="flex items-center justify-between">
                          <span className="text-xs font-medium text-slate-500">{stat.label}</span>
                          <Icon className={`w-4 h-4 ${stat.color}`} />
                        </div>
                        <div className="mt-2 font-display text-2xl font-bold text-[#0F2942] tabular-nums">
                          {stat.value}
                        </div>
                      </div>
                    );
                  })}
                </div>

                {/* Quick Demo Accounts Manager */}
                <section className="bg-white border border-slate-200 rounded-md p-5 space-y-4">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <div>
                      <h3 className="text-sm font-bold text-[#0F2942]">Quick Demo Login Accounts</h3>
                      <p className="text-xs text-slate-600 mt-0.5">
                        Keep reviewer demo logins visible during onboarding, hide them anytime, or permanently delete demo accounts from PostgreSQL.
                      </p>
                    </div>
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
                            <div className="text-sm font-semibold text-[#0F2942]">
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
                                className="h-9 px-3 rounded-md border border-slate-300 bg-white text-xs font-medium text-[#0F2942] hover:border-[#0F2942] cursor-pointer"
                              >
                                Restore Demo
                              </button>
                            ) : (
                              <>
                                <button
                                  type="button"
                                  onClick={() => void toggleDemoRole(demo.role)}
                                  className="h-9 px-3 rounded-md border border-slate-300 bg-white text-xs font-medium text-slate-700 hover:border-[#0F2942] cursor-pointer"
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
                      <Activity className="w-4 h-4 text-emerald-600" />
                      <h3 className="text-sm font-bold text-[#0F2942]">Production Readiness (/readyz)</h3>
                    </div>
                    <dl className="grid grid-cols-2 gap-y-2 text-xs">
                      <dt className="text-slate-500">Overall Status</dt>
                      <dd className="font-semibold text-emerald-700 uppercase">{overview.readiness.status}</dd>
                      <dt className="text-slate-500">PostgreSQL Tables</dt>
                      <dd className="font-mono font-semibold text-[#0F2942] tabular-nums">
                        {overview.readiness.tablesPresent} tables ({overview.readiness.database})
                      </dd>
                      <dt className="text-slate-500">Vault Disk Storage</dt>
                      <dd className="font-semibold text-[#0F2942] uppercase">{overview.readiness.storage}</dd>
                      <dt className="text-slate-500">Billing Posture</dt>
                      <dd className="font-semibold text-[#0F2942]">
                        {overview.settings.billingEnabled ? 'Paid Billing Enabled' : '100% Free Mode'}
                      </dd>
                      <dt className="text-slate-500">SMTP Mail Relay</dt>
                      <dd className="font-semibold text-[#0F2942]">
                        {overview.smtp.configured ? `${overview.smtp.host}:${overview.smtp.port}` : 'Audit Log Fallback (set DMS_SMTP_HOST)'}
                      </dd>
                    </dl>
                  </section>

                  <section className="bg-white border border-slate-200 rounded-md p-5 space-y-3">
                    <div className="flex items-center gap-2">
                      <Mail className="w-4 h-4 text-blue-600" />
                      <h3 className="text-sm font-bold text-[#0F2942]">Test SMTP Email Delivery</h3>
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
                        className="flex-1 h-10 rounded-md border border-slate-300 px-3 text-xs text-slate-900 focus:border-[#0F2942] focus:outline-none"
                      />
                      <button
                        type="submit"
                        disabled={smtpBusy}
                        className="h-10 px-4 rounded-md bg-[#0F2942] text-white text-xs font-semibold hover:bg-[#173A5C] disabled:opacity-50 cursor-pointer shrink-0"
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
                <h2 className="font-display text-xl font-bold text-[#0F2942]">
                  Forms Catalog Manager
                </h2>
                <p className="text-xs text-slate-600 mt-0.5 tabular-nums">
                  {formsData.total.toLocaleString()} matching clinical forms across all 29 departments.
                </p>
              </div>
              {onOpenTemplateBuilder && (
                <button
                  type="button"
                  onClick={() => onOpenTemplateBuilder('NEW')}
                  className="h-10 px-4 rounded-md bg-[#0F2942] text-white text-xs font-semibold hover:bg-[#173A5C] inline-flex items-center gap-1.5 cursor-pointer"
                >
                  <Plus className="w-4 h-4" />
                  New Form Template
                </button>
              )}
            </div>

            <div className="bg-white border border-slate-200 rounded-md p-3 flex flex-col sm:flex-row gap-2.5">
              <div className="relative flex-1">
                <Search className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
                <input
                  type="search"
                  value={formsQ}
                  onChange={(e) => {
                    setFormsQ(e.target.value);
                    setFormsPage(1);
                  }}
                  placeholder="Live search forms by code, title, category, or department..."
                  className="w-full h-10 pl-9 pr-3 rounded-md border border-slate-300 text-xs text-slate-900 focus:border-[#0F2942] focus:outline-none"
                />
              </div>
              <select
                value={formsDept}
                onChange={(e) => {
                  setFormsDept(e.target.value);
                  setFormsPage(1);
                }}
                className="h-10 rounded-md border border-slate-300 bg-white px-3 text-xs text-slate-800"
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
                className="h-10 rounded-md border border-slate-300 bg-white px-3 text-xs text-slate-800"
              >
                <option value="ALL">All Statuses</option>
                <option value="ACTIVE">Active</option>
                <option value="DRAFT">Draft</option>
                <option value="RETIRED">Retired</option>
              </select>
            </div>

            <div className="bg-white border border-slate-200 rounded-md overflow-x-auto">
              <table className="w-full text-left text-xs">
                <thead className="bg-slate-50 border-b border-slate-200 text-xs font-semibold text-slate-600 uppercase">
                  <tr>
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
                      <td colSpan={6} className="py-8 text-center text-slate-500">
                        Loading forms catalog…
                      </td>
                    </tr>
                  ) : formsData.items.length === 0 ? (
                    <tr>
                      <td colSpan={6} className="py-8 text-center text-slate-500">
                        No forms match your search filter.
                      </td>
                    </tr>
                  ) : (
                    formsData.items.map((f) => (
                      <tr key={f.code} className="hover:bg-slate-50">
                        <td className="py-2.5 px-3 font-mono font-semibold text-[#0F2942] whitespace-nowrap">
                          {f.code}
                        </td>
                        <td className="py-2.5 px-3 text-slate-900 font-medium max-w-[320px] truncate">
                          {f.title}
                        </td>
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
                          <div className="inline-flex items-center gap-1.5">
                            {onOpenTemplatePreview && (
                              <button
                                type="button"
                                onClick={() => onOpenTemplatePreview(f.code)}
                                className="px-2 py-1 rounded border border-slate-200 text-slate-700 hover:border-[#0F2942] cursor-pointer"
                              >
                                Open
                              </button>
                            )}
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
                    ))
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

        {/* ── 3. USERS & 14 ROLES MANAGER ─────────────────────────────────── */}
        {section === 'users' && (
          <div className="space-y-4">
            <div className="flex flex-wrap items-center justify-between gap-3">
              <div>
                <h2 className="font-display text-xl font-bold text-[#0F2942]">
                  Users &amp; Staff Accounts (All 14 Roles)
                </h2>
                <p className="text-xs text-slate-600 mt-0.5">
                  Create clinicians, assign roles across all 14 hospital account types, reset MFA, or deactivate/delete accounts.
                </p>
              </div>
              <button
                type="button"
                onClick={() => setShowNewUserForm((v) => !v)}
                className="h-10 px-4 rounded-md bg-[#0F2942] text-white text-xs font-semibold hover:bg-[#173A5C] inline-flex items-center gap-1.5 cursor-pointer"
              >
                <Plus className="w-4 h-4" />
                Add Staff Account
              </button>
            </div>

            {showNewUserForm && (
              <form
                onSubmit={(e) => void handleCreateUser(e)}
                className="bg-white border border-slate-200 rounded-md p-4 grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3"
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
                    <option key={d.code} value={d.code}>
                      {d.name}
                    </option>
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
                <div className="sm:col-span-2 lg:col-span-4 flex justify-end gap-2">
                  <button
                    type="button"
                    onClick={() => setShowNewUserForm(false)}
                    className="h-9 px-3 rounded-md border border-slate-300 text-xs text-slate-600 cursor-pointer"
                  >
                    Cancel
                  </button>
                  <button
                    type="submit"
                    className="h-9 px-4 rounded-md bg-[#0F2942] text-white text-xs font-semibold cursor-pointer"
                  >
                    Create Account
                  </button>
                </div>
              </form>
            )}

            <div className="bg-white border border-slate-200 rounded-md p-3 flex flex-col sm:flex-row gap-2.5">
              <div className="relative flex-1">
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
                className="h-10 rounded-md border border-slate-300 bg-white px-3 text-xs"
              >
                <option value="ALL">All 14 Account Types</option>
                {ROLE_OPTIONS.map((r) => (
                  <option key={r} value={r}>
                    {ROLE_LABELS[r]}
                  </option>
                ))}
              </select>
            </div>

            <div className="bg-white border border-slate-200 rounded-md overflow-x-auto">
              <table className="w-full text-left text-xs">
                <thead className="bg-slate-50 border-b border-slate-200 text-xs font-semibold text-slate-600 uppercase">
                  <tr>
                    <th className="py-2.5 px-3">Staff Member</th>
                    <th className="py-2.5 px-3">Role</th>
                    <th className="py-2.5 px-3">Security</th>
                    <th className="py-2.5 px-3">Status</th>
                    <th className="py-2.5 px-3 text-right">Actions</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  {usersLoading && filteredUsers.length === 0 ? (
                    <tr>
                      <td colSpan={5} className="py-8 text-center text-slate-500">
                        Loading staff accounts…
                      </td>
                    </tr>
                  ) : (
                    filteredUsers.map((u) => (
                      <tr key={u.id} className="hover:bg-slate-50">
                        <td className="py-2.5 px-3">
                          <div className="font-semibold text-[#0F2942]">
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
                              <option key={r} value={r}>
                                {ROLE_LABELS[r]}
                              </option>
                            ))}
                          </select>
                        </td>
                        <td className="py-2.5 px-3 text-xs text-slate-600 whitespace-nowrap">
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
                            {u.mfaEnabled && (
                              <button
                                type="button"
                                onClick={() => void handleResetUserMfa(u.id)}
                                className="px-2 py-1 rounded border border-slate-200 text-slate-700 hover:border-[#0F2942] inline-flex items-center gap-1 cursor-pointer"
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
                              className="px-2 py-1 rounded border border-slate-200 text-slate-700 hover:border-[#0F2942] cursor-pointer"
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
          </div>
        )}

        {/* ── 4. INSTITUTIONS & CAMPUSES MANAGER ──────────────────────────── */}
        {section === 'institutions' && (
          <div className="space-y-4">
            <div className="flex flex-wrap items-center justify-between gap-3">
              <div>
                <h2 className="font-display text-xl font-bold text-[#0F2942]">
                  Institutions &amp; Hospital Campuses
                </h2>
                <p className="text-xs text-slate-600 mt-0.5">
                  Configure multiple hospital campuses or clinics. When 2+ campuses are active, clinicians get a Campus Switcher in the workspace header.
                </p>
              </div>
              <button
                type="button"
                onClick={() => setShowNewInst((v) => !v)}
                className="h-10 px-4 rounded-md bg-[#0F2942] text-white text-xs font-semibold hover:bg-[#173A5C] inline-flex items-center gap-1.5 cursor-pointer"
              >
                <Plus className="w-4 h-4" />
                Add Institution
              </button>
            </div>

            {showNewInst && (
              <form
                onSubmit={(e) => void handleCreateInstitution(e)}
                className="bg-white border border-slate-200 rounded-md p-4 grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3"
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
                <div className="sm:col-span-2 lg:col-span-4 flex items-center justify-between">
                  <label className="inline-flex items-center gap-2 text-xs text-slate-700 cursor-pointer">
                    <input
                      type="checkbox"
                      checked={newInst.isPrimary}
                      onChange={(e) => setNewInst({...newInst, isPrimary: e.target.checked})}
                    />
                    Set as Primary Institution
                  </label>
                  <div className="flex gap-2">
                    <button
                      type="button"
                      onClick={() => setShowNewInst(false)}
                      className="h-9 px-3 rounded-md border border-slate-300 text-xs text-slate-600 cursor-pointer"
                    >
                      Cancel
                    </button>
                    <button
                      type="submit"
                      className="h-9 px-4 rounded-md bg-[#0F2942] text-white text-xs font-semibold cursor-pointer"
                    >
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
                        <h3 className="text-sm font-bold text-[#0F2942]">{inst.name}</h3>
                        <p className="text-xs text-slate-500 mt-0.5">
                          {inst.region} · {inst.complianceProfile} · {inst.retentionDefaultYears} yr retention
                        </p>
                      </div>
                      <span className="text-xs font-semibold text-emerald-700">
                        {inst.isPrimary ? 'Primary' : inst.isActive ? 'Active' : 'Inactive'}
                      </span>
                    </div>
                    <div className="flex flex-wrap items-center gap-2 pt-2 border-t border-slate-100">
                      {!inst.isPrimary && (
                        <button
                          type="button"
                          onClick={() =>
                            void handleUpdateInstitution(inst.id, {isPrimary: true, isActive: true}, `${inst.name} set as primary campus.`)
                          }
                          className="h-8 px-2.5 rounded border border-slate-300 text-xs text-slate-700 hover:border-[#0F2942] cursor-pointer"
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
                        className="h-8 px-2.5 rounded border border-slate-300 text-xs text-slate-700 hover:border-[#0F2942] cursor-pointer"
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
          </div>
        )}

        {/* ── 5. BLOG & ARTICLES CMS ──────────────────────────────────────── */}
        {section === 'blog' && (
          <div className="space-y-4">
            <div className="flex flex-wrap items-center justify-between gap-3">
              <div>
                <h2 className="font-display text-xl font-bold text-[#0F2942]">
                  Blog &amp; Public Editorial Manager
                </h2>
                <p className="text-xs text-slate-600 mt-0.5">
                  Published posts appear immediately on <code className="font-mono text-xs">/blog</code> and are automatically indexed in <code className="font-mono text-xs">/sitemap.xml</code>.
                </p>
              </div>
              <div className="flex items-center gap-2">
                {onOpenPublicBlog && (
                  <button
                    type="button"
                    onClick={() => onOpenPublicBlog()}
                    className="h-10 px-3 rounded-md border border-slate-300 bg-white text-xs font-medium text-slate-700 hover:border-[#0F2942] inline-flex items-center gap-1.5 cursor-pointer"
                  >
                    <ExternalLink className="w-3.5 h-3.5" /> View Public Blog
                  </button>
                )}
                <button
                  type="button"
                  onClick={() =>
                    setEditingPost({
                      title: '',
                      slug: '',
                      category: 'Clinical Governance',
                      summary: '',
                      content: '',
                      seoDescription: '',
                      status: 'PUBLISHED',
                    })
                  }
                  className="h-10 px-4 rounded-md bg-[#0F2942] text-white text-xs font-semibold hover:bg-[#173A5C] inline-flex items-center gap-1.5 cursor-pointer"
                >
                  <Plus className="w-4 h-4" />
                  New Blog Post
                </button>
              </div>
            </div>

            {editingPost && (
              <form
                onSubmit={(e) => void handleSaveBlogPost(e)}
                className="bg-white border border-slate-200 rounded-md p-5 space-y-3"
              >
                <div className="flex items-center justify-between">
                  <h3 className="text-sm font-bold text-[#0F2942]">
                    {editingPost.id ? 'Edit Blog Article' : 'Write New Blog Article'}
                  </h3>
                  <button
                    type="button"
                    onClick={() => setEditingPost(null)}
                    className="text-slate-500 hover:text-slate-800 cursor-pointer"
                  >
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
                <textarea
                  required
                  rows={8}
                  placeholder="Article body (supports ## section headings and clean paragraphs)..."
                  value={editingPost.content || ''}
                  onChange={(e) => setEditingPost({...editingPost, content: e.target.value})}
                  className="w-full rounded-md border border-slate-300 p-3 text-xs leading-relaxed"
                />
                <div className="flex justify-end gap-2">
                  <button
                    type="button"
                    onClick={() => setEditingPost(null)}
                    className="h-9 px-3 rounded-md border border-slate-300 text-xs text-slate-600 cursor-pointer"
                  >
                    Cancel
                  </button>
                  <button
                    type="submit"
                    className="h-9 px-4 rounded-md bg-[#0F2942] text-white text-xs font-semibold cursor-pointer"
                  >
                    {editingPost.id ? 'Update Article' : 'Save Article'}
                  </button>
                </div>
              </form>
            )}

            <div className="bg-white border border-slate-200 rounded-md divide-y divide-slate-100">
              {blogLoading && blogPosts.length === 0 ? (
                <div className="p-8 text-center text-xs text-slate-500">Loading blog articles…</div>
              ) : blogPosts.length === 0 ? (
                <div className="p-8 text-center text-xs text-slate-500">No blog posts yet.</div>
              ) : (
                blogPosts.map((post) => (
                  <div
                    key={post.id}
                    className="p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-3"
                  >
                    <div className="min-w-0">
                      <div className="flex items-center gap-2 text-xs">
                        <span
                          className={`font-semibold ${
                            post.status === 'PUBLISHED' ? 'text-emerald-700' : 'text-amber-700'
                          }`}
                        >
                          {post.status}
                        </span>
                        <span className="text-slate-400">·</span>
                        <span className="text-slate-600">{post.category}</span>
                        <span className="text-slate-400">·</span>
                        <span className="font-mono text-slate-400 truncate">/blog/{post.slug}</span>
                      </div>
                      <h3 className="text-sm font-bold text-[#0F2942] mt-0.5">{post.title}</h3>
                      <p className="text-xs text-slate-600 line-clamp-1 mt-0.5">{post.summary}</p>
                    </div>
                    <div className="flex items-center gap-1.5 shrink-0">
                      {post.status === 'PUBLISHED' && onOpenPublicBlog && (
                        <button
                          type="button"
                          onClick={() => onOpenPublicBlog(post.slug)}
                          className="h-8 px-2.5 rounded border border-slate-200 text-xs text-slate-700 hover:border-[#0F2942] cursor-pointer"
                        >
                          Read
                        </button>
                      )}
                      <button
                        type="button"
                        onClick={() => setEditingPost(post)}
                        className="h-8 px-2.5 rounded border border-slate-200 text-xs text-slate-700 hover:border-[#0F2942] cursor-pointer"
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
          </div>
        )}

        {/* ── 6. BILLING & PAYMENTS (PAYPAL + MTN MOMO) ───────────────────── */}
        {section === 'billing' && (
          <div className="space-y-5">
            <div className="flex flex-wrap items-center justify-between gap-3">
              <div>
                <h2 className="font-display text-xl font-bold text-[#0F2942]">
                  Billing &amp; Payment Gateways (PayPal + MTN MoMo)
                </h2>
                <p className="text-xs text-slate-600 mt-0.5">
                  OPES CDMS runs 100% Free today. PayPal REST v2 and MTN MoMo Collections are fully wired for when you decide to activate institutional subscriptions.
                </p>
              </div>
            </div>

            {billingLoading || !paymentsData ? (
              <div className="text-xs text-slate-500 py-8">Loading billing &amp; payment gateways…</div>
            ) : (
              <>
                {/* Free Mode Toggle Banner */}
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
                        ? 'border border-slate-300 bg-white text-slate-800 hover:border-[#0F2942]'
                        : 'bg-[#0F2942] text-white hover:bg-[#173A5C]'
                    }`}
                  >
                    {paymentsData.billingEnabled ? 'Switch Back to Free Mode' : 'Enable Future Paid Billing'}
                  </button>
                </section>

                {/* Gateway Configuration Cards */}
                <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
                  {/* PayPal REST v2 */}
                  <section className="bg-white border border-slate-200 rounded-md p-5 space-y-3">
                    <div className="flex items-center justify-between">
                      <h3 className="text-sm font-bold text-[#0F2942]">PayPal REST v2 Checkout</h3>
                      <span
                        className={`text-xs font-semibold ${
                          paymentsData.readiness.paypalConfigured ? 'text-emerald-700' : 'text-amber-700'
                        }`}
                      >
                        {paymentsData.readiness.paypalConfigured ? 'Credentials Ready' : 'Awaiting .env Keys'}
                      </span>
                    </div>
                    <p className="text-xs text-slate-600">
                      Server-side OAuth2 + Orders v2 Capture + Webhook at <code className="font-mono text-xs">/api/v1/payments/paypal/webhook</code>. Set <code className="font-mono text-xs">PAYPAL_CLIENT_ID</code> and <code className="font-mono text-xs">PAYPAL_CLIENT_SECRET</code> in <code className="font-mono text-xs">.env</code>.
                    </p>
                    <div className="flex items-center gap-2">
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
                        className="h-9 px-3 rounded-md border border-[#0F2942] text-xs font-semibold text-[#0F2942] hover:bg-slate-50 cursor-pointer ml-auto"
                      >
                        Test PayPal Order
                      </button>
                    </div>
                  </section>

                  {/* MTN MoMo Collections */}
                  <section className="bg-white border border-slate-200 rounded-md p-5 space-y-3">
                    <div className="flex items-center justify-between">
                      <h3 className="text-sm font-bold text-[#0F2942]">MTN MoMo Collections API</h3>
                      <span
                        className={`text-xs font-semibold ${
                          paymentsData.readiness.mtnMomoConfigured ? 'text-emerald-700' : 'text-amber-700'
                        }`}
                      >
                        {paymentsData.readiness.mtnMomoConfigured ? 'Credentials Ready' : 'Awaiting .env Keys'}
                      </span>
                    </div>
                    <p className="text-xs text-slate-600">
                      Server-side Request-to-Pay + Status Polling + Callback at <code className="font-mono text-xs">/api/v1/payments/mtn-momo/callback</code>. Set <code className="font-mono text-xs">MTN_MOMO_SUBSCRIPTION_KEY</code>, <code className="font-mono text-xs">MTN_MOMO_API_USER</code>, and <code className="font-mono text-xs">MTN_MOMO_API_KEY</code>.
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
                        className="h-9 px-3 rounded-md border border-[#0F2942] text-xs font-semibold text-[#0F2942] hover:bg-slate-50 cursor-pointer"
                      >
                        Test MoMo
                      </button>
                    </div>
                  </section>
                </div>

                {/* Plans Preview */}
                <section className="space-y-2">
                  <div className="flex items-center justify-between">
                    <h3 className="text-sm font-bold text-[#0F2942]">Future Subscription Tiers</h3>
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
                  </div>
                  <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
                    {paymentsData.plans.map((plan) => (
                      <div key={plan.code} className="bg-white border border-slate-200 rounded-md p-4 space-y-2">
                        <div className="text-sm font-bold text-[#0F2942]">{plan.name}</div>
                        <div className="font-display text-lg font-bold text-[#0F2942] tabular-nums">
                          {plan.monthlyUsdCents === 0
                            ? 'Free ($0 / 0 XAF)'
                            : `$${(plan.monthlyUsdCents / 100).toFixed(0)}/mo · ${plan.monthlyXaf.toLocaleString()} XAF/mo`}
                        </div>
                        <p className="text-xs text-slate-600">{plan.description}</p>
                      </div>
                    ))}
                  </div>
                </section>

                {/* Payment Transactions Ledger */}
                <section className="bg-white border border-slate-200 rounded-md overflow-x-auto">
                  <div className="px-4 py-3 border-b border-slate-200 text-xs font-bold text-[#0F2942]">
                    Payment Transactions Ledger ({paymentsData.transactions.length})
                  </div>
                  <table className="w-full text-left text-xs">
                    <thead className="bg-slate-50 border-b border-slate-200 text-xs font-semibold text-slate-600 uppercase">
                      <tr>
                        <th className="py-2 px-3">Reference</th>
                        <th className="py-2 px-3">Provider</th>
                        <th className="py-2 px-3">Plan</th>
                        <th className="py-2 px-3">Amount</th>
                        <th className="py-2 px-3">Payer</th>
                        <th className="py-2 px-3">Status</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-slate-100">
                      {paymentsData.transactions.length === 0 ? (
                        <tr>
                          <td colSpan={6} className="py-6 text-center text-slate-500">
                            No payment transactions recorded yet (platform is running in Free Mode).
                          </td>
                        </tr>
                      ) : (
                        paymentsData.transactions.map((tx) => (
                          <tr key={tx.id}>
                            <td className="py-2 px-3 font-mono text-xs text-[#0F2942]">{tx.reference}</td>
                            <td className="py-2 px-3 font-semibold">{tx.provider}</td>
                            <td className="py-2 px-3">{tx.planCode}</td>
                            <td className="py-2 px-3 font-mono tabular-nums">
                              {(tx.amountCents / 100).toFixed(2)} {tx.currency}
                            </td>
                            <td className="py-2 px-3 text-slate-600">{tx.payerIdentifier}</td>
                            <td className="py-2 px-3 font-semibold">{tx.status}</td>
                          </tr>
                        ))
                      )}
                    </tbody>
                  </table>
                </section>
              </>
            )}
          </div>
        )}

        {/* ── 7. BACKUPS, HEALTH MONITOR, ONBOARDING & DEPT SLA ─────────── */}
        {section === 'ops' && (
          <AdminOpsConsoleSection
            departments={departments}
            currentUserEmail={currentUserEmail}
            onNotice={(tone, text) => setNotice({tone, text})}
            onInstitutionsChanged={onInstitutionsChanged}
            onDepartmentOverridesChanged={onDepartmentOverridesChanged}
          />
        )}
      </div>
    </div>
  );
}
