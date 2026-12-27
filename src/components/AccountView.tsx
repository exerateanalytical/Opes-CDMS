import {useLanguage} from '../contexts/LanguageContext.tsx';
import {useCallback, useEffect, useRef, useState} from 'react';
import {
  Check,
  Download,
  FileText,
  PenTool,
  Printer,
  Upload,
  UserCheck,
} from 'lucide-react';
import {authFetch} from '../lib/firebase.ts';
import {canManageRoles, getRoleLabel, ROLE_OPTIONS} from '../shared/permissions.ts';
import type {
  Department,
  UserProfile,
  UserWorkSummary,
} from '../shared/types.ts';
import {DocumentStatusBadge} from './DocumentStatusBadge.tsx';
import {DocumentTypeIcon} from './DocumentTypeIcon.tsx';
import {SignaturePadModal} from './SignaturePadModal.tsx';

interface AccountViewProps {
  departments: Department[];
  onOpenDocument: (docId: number) => void;
  onProfileSaved?: (profile: UserProfile) => void;
}

type AccountTab = 'profile' | 'filed' | 'contributed' | 'printed' | 'downloaded' | 'staff';

interface StaffRow {
  id: number;
  email: string;
  displayName: string;
  role: string;
  departmentCode: string | null;
  jobTitle: string;
  licenseNumber: string;
  staffId?: string;
  hasPin?: boolean;
  hasPassword?: boolean;
  isActive?: boolean;
}

async function resizeSignature(file: File): Promise<string> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onerror = () => reject(new Error('Failed to read image.'));
    reader.onload = () => {
      const img = new Image();
      img.onerror = () => reject(new Error('Invalid image file.'));
      img.onload = () => {
        const scale = Math.min(1, 500 / Math.max(img.width, img.height));
        const w = Math.max(1, Math.round(img.width * scale));
        const h = Math.max(1, Math.round(img.height * scale));
        const canvas = document.createElement('canvas');
        canvas.width = w;
        canvas.height = h;
        const ctx = canvas.getContext('2d');
        if (!ctx) {
          reject(new Error('Canvas unavailable.'));
          return;
        }
        ctx.drawImage(img, 0, 0, w, h);
        resolve(canvas.toDataURL('image/png'));
      };
      img.src = String(reader.result);
    };
    reader.readAsDataURL(file);
  });
}

export function AccountView({
  departments,
  onOpenDocument,
  onProfileSaved,
}: AccountViewProps) {
  const {t} = useLanguage();
  const [tab, setTab] = useState<AccountTab>('profile');
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [summary, setSummary] = useState<UserWorkSummary | null>(null);
  const [saving, setSaving] = useState(false);
  const [savedNotice, setSavedNotice] = useState(false);
  const [staff, setStaff] = useState<StaffRow[]>([]);
  const [roleUpdatingId, setRoleUpdatingId] = useState<number | null>(null);
  const [credOpen, setCredOpen] = useState(false);
  const [credSaving, setCredSaving] = useState(false);
  const [credNotice, setCredNotice] = useState<string | null>(null);
  const [credForm, setCredForm] = useState({
    email: '',
    staffId: '',
    displayName: '',
    role: 'NURSE',
    departmentCode: '',
    jobTitle: '',
    password: '',
    pin: '',
    isActive: true,
  });
  const [ownPin, setOwnPin] = useState('');
  const [ownStaffId, setOwnStaffId] = useState('');
  const [savingPin, setSavingPin] = useState(false);
  const [sigPadOpen, setSigPadOpen] = useState(false);
  const sigInputRef = useRef<HTMLInputElement | null>(null);

  const [draft, setDraft] = useState({
    displayName: '',
    role: 'CLINICIAN',
    departmentCode: '',
    jobTitle: '',
    facility: 'OPES CDMS — Main Campus',
    education: '',
    licenseNumber: '',
    licensingBody: '',
    phone: '',
    signatureDataUrl: '',
  });

  const loadAccount = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const res = await authFetch('/api/v1/account');
      if (!res.ok) {
        const body = (await res.json().catch(() => ({}))) as {error?: string};
        throw new Error(body.error ?? 'Failed to load account profile.');
      }
      const data = (await res.json()) as UserWorkSummary;
      setSummary(data);
      setDraft({
        displayName: data.profile.displayName || '',
        role: data.profile.role || 'CLINICIAN',
        departmentCode: data.profile.departmentCode || '',
        jobTitle: data.profile.jobTitle || '',
        facility: data.profile.facility || 'OPES CDMS — Main Campus',
        education: data.profile.education || '',
        licenseNumber: data.profile.licenseNumber || '',
        licensingBody: data.profile.licensingBody || '',
        phone: data.profile.phone || '',
        signatureDataUrl: data.profile.signatureDataUrl || '',
      });
      setOwnStaffId(data.profile.staffId || '');
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to load account.');
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    void loadAccount();
  }, [loadAccount]);

  const isAdmin = canManageRoles(summary?.profile.role);

  useEffect(() => {
    if (!isAdmin || tab !== 'staff') return;
    void (async () => {
      try {
        const res = await authFetch('/api/v1/admin/users');
        if (res.ok) {
          const data = (await res.json()) as {users: StaffRow[]};
          setStaff(data.users);
        }
      } catch {
        // leave empty on failure
      }
    })();
  }, [isAdmin, tab]);

  const handleRoleChange = async (userId: number, role: string) => {
    setRoleUpdatingId(userId);
    setError(null);
    try {
      const res = await authFetch(`/api/v1/admin/users/${userId}/role`, {
        method: 'PUT',
        body: JSON.stringify({role}),
      });
      if (!res.ok) {
        const body = (await res.json().catch(() => ({}))) as {error?: string};
        throw new Error(body.error ?? 'Failed to update staff role.');
      }
      const data = (await res.json()) as {user: StaffRow};
      setStaff((prev) => prev.map((u) => (u.id === userId ? data.user : u)));
      if (summary?.profile.id === userId) {
        const nextProfile = {...summary.profile, role: data.user.role};
        setSummary((prev) => (prev ? {...prev, profile: nextProfile} : prev));
        setDraft((p) => ({...p, role: data.user.role}));
        onProfileSaved?.(nextProfile);
      }
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to update role.');
    } finally {
      setRoleUpdatingId(null);
    }
  };

  const handleSigUpload = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    if (!file.type.startsWith('image/')) {
      setError('Signature must be a PNG, JPG, WebP, or SVG image.');
      return;
    }
    try {
      const dataUrl = await resizeSignature(file);
      setDraft((prev) => ({...prev, signatureDataUrl: dataUrl}));
      setSavedNotice(false);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Could not process image.');
    } finally {
      e.target.value = '';
    }
  };

  const handleSaveProfile = async (e: React.FormEvent) => {
    e.preventDefault();
    setSaving(true);
    setError(null);
    setSavedNotice(false);
    try {
      const res = await authFetch('/api/v1/account', {
        method: 'PUT',
        body: JSON.stringify({
          ...draft,
          departmentCode: draft.departmentCode || null,
        }),
      });
      if (!res.ok) {
        const body = (await res.json().catch(() => ({}))) as {error?: string};
        throw new Error(body.error ?? 'Failed to save profile.');
      }
      const data = (await res.json()) as {profile: UserProfile};
      setSummary((prev) => (prev ? {...prev, profile: data.profile} : prev));
      setSavedNotice(true);
      onProfileSaved?.(data.profile);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Save failed.');
    } finally {
      setSaving(false);
    }
  };

  const handleSaveOwnPin = async () => {
    if (!/^\d{4,6}$/.test(ownPin.trim())) {
      setError('Ward PIN must be 4 to 6 digits.');
      return;
    }
    setSavingPin(true);
    setError(null);
    setCredNotice(null);
    try {
      const res = await authFetch('/api/v1/auth/pin', {
        method: 'POST',
        body: JSON.stringify({
          pin: ownPin.trim(),
          staffId: ownStaffId.trim() || undefined,
        }),
      });
      if (!res.ok) {
        const body = (await res.json().catch(() => ({}))) as {error?: string};
        throw new Error(body.error ?? 'Failed to save Ward PIN.');
      }
      const data = (await res.json()) as {profile: UserProfile};
      setSummary((prev) => (prev ? {...prev, profile: data.profile} : prev));
      setOwnPin('');
      setCredNotice('Ward PIN saved for rapid shared-workstation shift switching.');
      onProfileSaved?.(data.profile);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to save Ward PIN.');
    } finally {
      setSavingPin(false);
    }
  };

  const handleIssueCredential = async (e: React.FormEvent) => {
    e.preventDefault();
    setCredSaving(true);
    setError(null);
    setCredNotice(null);
    try {
      const res = await authFetch('/api/v1/staff/credentials', {
        method: 'POST',
        body: JSON.stringify({
          ...credForm,
          departmentCode: credForm.departmentCode || null,
        }),
      });
      if (!res.ok) {
        const body = (await res.json().catch(() => ({}))) as {error?: string};
        throw new Error(body.error ?? 'Unable to provision staff credentials.');
      }
      const data = (await res.json()) as {user: StaffRow};
      setStaff((prev) => {
        const exists = prev.some((u) => u.id === data.user.id);
        return exists ? prev.map((u) => (u.id === data.user.id ? data.user : u)) : [data.user, ...prev];
      });
      setCredNotice(`Provisioned ${data.user.displayName} (${data.user.staffId || data.user.email}).`);
      setCredForm({
        email: '',
        staffId: '',
        displayName: '',
        role: 'NURSE',
        departmentCode: '',
        jobTitle: '',
        password: '',
        pin: '',
        isActive: true,
      });
      setCredOpen(false);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Credential provisioning failed.');
    } finally {
      setCredSaving(false);
    }
  };

  const deptByCode = new Map(departments.map((d) => [d.code, d.name]));

  if (loading) {
    return (
      <div className="w-full max-w-[1600px] mx-auto px-3 sm:px-5 lg:px-6 xl:px-8 py-4 sm:py-6">
        <div className="h-32 bg-white border border-slate-200 rounded-md flex items-center justify-center text-xs text-slate-500">
          Loading account profile…
        </div>
      </div>
    );
  }

  const stats = summary?.stats ?? {
    filedCount: 0,
    contributedCount: 0,
    printedCount: 0,
    downloadedCount: 0,
  };

  const tabs: Array<{id: AccountTab; label: string; count?: number}> = [
    {id: 'profile', label: 'Profile & Credentials'},
    {id: 'filed', label: 'Forms Filed', count: stats.filedCount},
    {id: 'contributed', label: 'Contributed To', count: stats.contributedCount},
    {id: 'printed', label: 'Printed', count: stats.printedCount},
    {id: 'downloaded', label: 'Downloaded / Exported', count: stats.downloadedCount},
    ...(isAdmin ? [{id: 'staff' as AccountTab, label: 'Staff Roles (Admin)'}] : []),
  ];

  return (
    <div className="w-full max-w-[1600px] mx-auto px-3 sm:px-5 lg:px-6 xl:px-8 py-4 sm:py-6 space-y-5 sm:space-y-6">
      {/* Header */}
      <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-4 pb-5 border-b border-slate-200">
        <div>
          <h1 className="text-2xl font-bold text-navy tracking-tight">
            {draft.displayName || t('wsx.accountTitle')}
          </h1>
          <p className="text-sm text-slate-600 mt-1">
            {[
              draft.jobTitle || draft.role,
              draft.departmentCode ? deptByCode.get(draft.departmentCode) ?? draft.departmentCode : '',
              draft.facility,
            ]
              .filter(Boolean)
              .join(' · ')}
          </p>
          <p className="text-xs font-mono text-slate-500 mt-1">
            {[
              summary?.profile.email,
              draft.licenseNumber ? `License: ${draft.licenseNumber}` : '',
              draft.education,
            ]
              .filter(Boolean)
              .join(' · ')}
          </p>
        </div>
      </div>

      {/* Flat Stats Strip */}
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-px bg-slate-200 border border-slate-200 rounded-md overflow-hidden">
        <button
          type="button"
          onClick={() => setTab('filed')}
          className="bg-white p-4 text-left hover:bg-slate-50 transition-colors cursor-pointer"
        >
          <div className="flex items-center gap-1.5 text-xs text-slate-500">
            <FileText className="w-3.5 h-3.5 text-navy" />
            Forms Filed
          </div>
          <div className="mt-1 text-2xl font-bold font-mono tabular-nums text-navy">
            {stats.filedCount}
          </div>
        </button>

        <button
          type="button"
          onClick={() => setTab('contributed')}
          className="bg-white p-4 text-left hover:bg-slate-50 transition-colors cursor-pointer"
        >
          <div className="flex items-center gap-1.5 text-xs text-slate-500">
            <UserCheck className="w-3.5 h-3.5 text-navy" />
            Contributed To
          </div>
          <div className="mt-1 text-2xl font-bold font-mono tabular-nums text-navy">
            {stats.contributedCount}
          </div>
        </button>

        <button
          type="button"
          onClick={() => setTab('printed')}
          className="bg-white p-4 text-left hover:bg-slate-50 transition-colors cursor-pointer"
        >
          <div className="flex items-center gap-1.5 text-xs text-slate-500">
            <Printer className="w-3.5 h-3.5 text-navy" />
            Forms Printed
          </div>
          <div className="mt-1 text-2xl font-bold font-mono tabular-nums text-navy">
            {stats.printedCount}
          </div>
        </button>

        <button
          type="button"
          onClick={() => setTab('downloaded')}
          className="bg-white p-4 text-left hover:bg-slate-50 transition-colors cursor-pointer"
        >
          <div className="flex items-center gap-1.5 text-xs text-slate-500">
            <Download className="w-3.5 h-3.5 text-navy" />
            Downloaded / Exported
          </div>
          <div className="mt-1 text-2xl font-bold font-mono tabular-nums text-navy">
            {stats.downloadedCount}
          </div>
        </button>
      </div>

      {/* Tabs */}
      <div className="tab-strip flex items-center gap-1.5 overflow-x-auto pb-1 border-b border-slate-200">
        {tabs.map((item) => (
          <button
            key={item.id}
            type="button"
            onClick={() => setTab(item.id)}
            className={`px-3.5 py-2 text-xs font-semibold rounded-t-sm whitespace-nowrap cursor-pointer border-b-2 transition-colors ${
              tab === item.id
                ? 'border-navy text-navy'
                : 'border-transparent text-slate-600 hover:text-slate-900'
            }`}
          >
            {item.label}
            {typeof item.count === 'number' && (
              <span className="ml-1.5 font-mono text-xs text-slate-400">
                {item.count}
              </span>
            )}
          </button>
        ))}
      </div>

      {error && (
        <div className="rounded-md border border-red-200 bg-red-50 px-3 py-2 text-xs text-red-800">
          {error}
        </div>
      )}

      {/* Profile & Credentials Form */}
      {tab === 'profile' && (
        <form
          onSubmit={(e) => void handleSaveProfile(e)}
          className="bg-white border border-slate-200 rounded-md p-6 space-y-6"
        >
          <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
            <div>
              <label className="block text-xs font-semibold text-slate-700 mb-1">Full Name *</label>
              <input
                type="text"
                required
                value={draft.displayName}
                onChange={(e) => setDraft((p) => ({...p, displayName: e.target.value}))}
                className="w-full rounded-md border border-slate-300 px-3 py-2 text-sm focus:border-navy focus:outline-none"
              />
            </div>

            <div>
              <label className="block text-xs font-semibold text-slate-700 mb-1">
                Clinical Role {!isAdmin && <span className="font-normal text-slate-400">(Managed by Admin)</span>}
              </label>
              <select
                value={draft.role}
                disabled={!isAdmin}
                onChange={(e) => setDraft((p) => ({...p, role: e.target.value}))}
                className="w-full rounded-md border border-slate-300 px-3 py-2 text-sm bg-white disabled:bg-slate-50 disabled:text-slate-600 focus:border-navy focus:outline-none"
              >
                {ROLE_OPTIONS.map((r) => (
                  <option key={r} value={r}>
                    {getRoleLabel(r)}
                  </option>
                ))}
              </select>
            </div>

            <div>
              <label className="block text-xs font-semibold text-slate-700 mb-1">Job Title / Specialty</label>
              <input
                type="text"
                value={draft.jobTitle}
                onChange={(e) => setDraft((p) => ({...p, jobTitle: e.target.value}))}
                placeholder="e.g., Consultant Physician, Internal Medicine"
                className="w-full rounded-md border border-slate-300 px-3 py-2 text-sm focus:border-navy focus:outline-none"
              />
            </div>

            <div>
              <label className="block text-xs font-semibold text-slate-700 mb-1">Department</label>
              <select
                value={draft.departmentCode}
                onChange={(e) => setDraft((p) => ({...p, departmentCode: e.target.value}))}
                className="w-full rounded-md border border-slate-300 px-3 py-2 text-sm bg-white focus:border-navy focus:outline-none"
              >
                <option value="">Select department…</option>
                {departments.map((dept) => (
                  <option key={dept.code} value={dept.code}>
                    {dept.name} ({dept.code})
                  </option>
                ))}
              </select>
            </div>

            <div>
              <label className="block text-xs font-semibold text-slate-700 mb-1">Facility / Campus</label>
              <input
                type="text"
                value={draft.facility}
                onChange={(e) => setDraft((p) => ({...p, facility: e.target.value}))}
                placeholder="OPES CDMS — Main Campus"
                className="w-full rounded-md border border-slate-300 px-3 py-2 text-sm focus:border-navy focus:outline-none"
              />
            </div>

            <div>
              <label className="block text-xs font-semibold text-slate-700 mb-1">Education &amp; Qualifications</label>
              <input
                type="text"
                value={draft.education}
                onChange={(e) => setDraft((p) => ({...p, education: e.target.value}))}
                placeholder="e.g., MBChB, MD, FWACP"
                className="w-full rounded-md border border-slate-300 px-3 py-2 text-sm focus:border-navy focus:outline-none"
              />
            </div>

            <div>
              <label className="block text-xs font-semibold text-slate-700 mb-1">Medical / Professional License No.</label>
              <input
                type="text"
                value={draft.licenseNumber}
                onChange={(e) => setDraft((p) => ({...p, licenseNumber: e.target.value}))}
                placeholder="e.g., MDC-2026-88412"
                className="w-full rounded-md border border-slate-300 px-3 py-2 text-sm font-mono focus:border-navy focus:outline-none"
              />
            </div>

            <div>
              <label className="block text-xs font-semibold text-slate-700 mb-1">Licensing Board / Council</label>
              <input
                type="text"
                value={draft.licensingBody}
                onChange={(e) => setDraft((p) => ({...p, licensingBody: e.target.value}))}
                placeholder="e.g., Medical & Dental Council"
                className="w-full rounded-md border border-slate-300 px-3 py-2 text-sm focus:border-navy focus:outline-none"
              />
            </div>

            <div>
              <label className="block text-xs font-semibold text-slate-700 mb-1">Direct Phone / Extension</label>
              <input
                type="text"
                value={draft.phone}
                onChange={(e) => setDraft((p) => ({...p, phone: e.target.value}))}
                placeholder="e.g., Ext. 4120 / +1 555-0144"
                className="w-full rounded-md border border-slate-300 px-3 py-2 text-sm focus:border-navy focus:outline-none"
              />
            </div>

            <div>
              <label className="block text-xs font-semibold text-slate-700 mb-1">Personal Digital Signature</label>
              <div className="flex flex-wrap items-center gap-2.5">
                <div className="h-12 min-w-[160px] flex-1 border border-dashed border-slate-300 rounded-md bg-slate-50 flex items-center justify-center px-2">
                  {draft.signatureDataUrl ? (
                    <img
                      src={draft.signatureDataUrl}
                      alt="Personal signature"
                      className="max-h-10 object-contain"
                    />
                  ) : (
                    <span className="text-xs text-slate-400">No signature uploaded</span>
                  )}
                </div>
                <input
                  ref={sigInputRef}
                  type="file"
                  accept="image/png,image/jpeg,image/webp"
                  onChange={(e) => void handleSigUpload(e)}
                  className="hidden"
                />
                <button
                  type="button"
                  onClick={() => setSigPadOpen(true)}
                  className="inline-flex items-center gap-1.5 px-3 py-2 rounded-md bg-navy text-xs font-semibold text-white hover:bg-navy-hover cursor-pointer shrink-0"
                >
                  <PenTool className="w-3.5 h-3.5 text-white" />
                  Draw
                </button>
                <button
                  type="button"
                  onClick={() => sigInputRef.current?.click()}
                  className="inline-flex items-center gap-1.5 px-3 py-2 rounded-md bg-navy text-xs font-semibold text-white hover:bg-navy-hover cursor-pointer shrink-0"
                >
                  <Upload className="w-3.5 h-3.5 text-white" />
                  Upload
                </button>
              </div>
            </div>
          </div>

          <div className="pt-4 border-t border-slate-200 flex flex-wrap items-center justify-between gap-3">
            <div className="text-xs text-navy font-semibold">
              {savedNotice && (
                <span className="inline-flex items-center gap-1.5">
                  <Check className="w-3.5 h-3.5 text-navy" />
                  Account profile and credentials saved.
                </span>
              )}
            </div>
            <button
              type="submit"
              disabled={saving}
              className="px-5 py-2.5 rounded-md bg-navy text-xs font-semibold text-white hover:bg-navy-hover disabled:opacity-60 cursor-pointer"
            >
              {saving ? 'Saving…' : 'Save Account Profile'}
            </button>
          </div>

          <div className="pt-5 border-t border-slate-200 space-y-3">
            <div>
              <h3 className="text-xs font-bold uppercase tracking-wider text-navy">
                {t('wsx.accountWardPin')}
              </h3>
              <p className="text-xs text-slate-500 mt-0.5">
                Configure a 4–6 digit PIN to switch shifts quickly on ward or triage computers without re-typing full passwords.
                {summary?.profile.hasPin ? ' Status: PIN Configured.' : ' Status: Not set yet.'}
              </p>
            </div>
            {credNotice && (
              <div className="border border-emerald-200 bg-emerald-50 text-emerald-900 px-3 py-2 text-xs rounded-md">
                {credNotice}
              </div>
            )}
            <div className="grid grid-cols-1 sm:grid-cols-3 gap-3 items-end">
              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1">Staff ID Badge</label>
                <input
                  type="text"
                  value={ownStaffId}
                  onChange={(e) => setOwnStaffId(e.target.value.toUpperCase())}
                  placeholder="e.g., MD-001"
                  className="w-full rounded-md border border-slate-300 px-3 py-2 text-xs font-mono uppercase focus:border-navy focus:outline-none"
                />
              </div>
              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1">New 4–6 Digit Ward PIN</label>
                <input
                  type="password"
                  inputMode="numeric"
                  maxLength={6}
                  value={ownPin}
                  onChange={(e) => setOwnPin(e.target.value.replace(/\D/g, '').slice(0, 6))}
                  placeholder="••••"
                  className="w-full rounded-md border border-slate-300 px-3 py-2 text-xs font-mono focus:border-navy focus:outline-none"
                />
              </div>
              <div>
                <button
                  type="button"
                  disabled={savingPin}
                  onClick={() => void handleSaveOwnPin()}
                  className="w-full px-4 py-2 rounded-md bg-teal-clinical text-xs font-bold text-white hover:bg-[#0b7560] disabled:opacity-50 cursor-pointer"
                >
                  {savingPin ? 'Saving PIN…' : 'Set / Update Ward PIN'}
                </button>
              </div>
            </div>
          </div>
        </form>
      )}

      {/* Filed Forms */}
      {tab === 'filed' && (
        <div className="bg-white border border-slate-200 rounded-md overflow-x-auto">
          <table className="w-full text-left border-collapse">
            <thead>
              <tr className="bg-slate-50 border-b border-slate-200 text-xs font-semibold text-slate-600">
                <th className="py-2.5 px-3 sm:px-5">Document</th>
                <th className="py-2.5 px-3 hidden sm:table-cell">Patient / MRN</th>
                <th className="py-2.5 px-3 hidden md:table-cell">Status</th>
                <th className="py-2.5 px-3 text-right hidden lg:table-cell">Rev</th>
                <th className="py-2.5 px-3 hidden xl:table-cell">Updated</th>
                <th className="py-2.5 px-3 sm:px-5 text-right">Action</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-200 text-xs">
              {(summary?.authoredDocuments ?? []).length === 0 ? (
                <tr>
                  <td colSpan={6} className="py-10 text-center text-slate-500">
                    No forms filed under your account yet. Create a record from Templates to see it here.
                  </td>
                </tr>
              ) : (
                (summary?.authoredDocuments ?? []).map((doc) => (
                  <tr key={doc.id} className="hover:bg-slate-50/70">
                    <td className="py-3 px-3 sm:px-5">
                      <div className="flex items-start gap-2.5">
                        <DocumentTypeIcon type={doc.documentType} className="w-4 h-4 text-navy shrink-0 mt-0.5" />
                        <div className="min-w-0">
                          <div className="font-semibold text-slate-900">{doc.title}</div>
                          <div className="font-mono text-xs text-slate-500">
                            {doc.uid} · {doc.templateCode}
                          </div>
                        </div>
                      </div>
                    </td>
                    <td className="py-3 px-3 hidden sm:table-cell">
                      <div className="font-medium text-slate-800">{doc.patientName || 'Unassigned'}</div>
                      <div className="font-mono text-xs text-slate-500">{doc.patientMrn || '—'}</div>
                    </td>
                    <td className="py-3 px-3 hidden md:table-cell whitespace-nowrap">
                      <DocumentStatusBadge recordKey={doc.id} status={doc.status} />
                    </td>
                    <td className="py-3 px-3 text-right font-mono hidden lg:table-cell">v{doc.versionNumber}</td>
                    <td className="py-3 px-3 font-mono text-xs text-slate-500 hidden xl:table-cell">
                      {new Date(doc.updatedAt).toLocaleDateString()}
                    </td>
                    <td className="py-3 px-3 sm:px-5 text-right">
                      <button
                        type="button"
                        onClick={() => onOpenDocument(doc.id)}
                        className="px-2.5 py-1 rounded-md bg-navy text-xs font-semibold text-white hover:bg-navy-hover cursor-pointer"
                      >
                        Open
                      </button>
                    </td>
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </div>
      )}

      {/* Contributed Forms */}
      {tab === 'contributed' && (
        <div className="bg-white border border-slate-200 rounded-md overflow-x-auto">
          <table className="w-full text-left border-collapse">
            <thead>
              <tr className="bg-slate-50 border-b border-slate-200 text-xs font-semibold text-slate-600">
                <th className="py-2.5 px-3 sm:px-5">Document</th>
                <th className="py-2.5 px-3 hidden sm:table-cell">Contribution</th>
                <th className="py-2.5 px-3 hidden md:table-cell">Status</th>
                <th className="py-2.5 px-3 hidden lg:table-cell">Updated</th>
                <th className="py-2.5 px-3 sm:px-5 text-right">Action</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-200 text-xs">
              {(summary?.contributedDocuments ?? []).length === 0 ? (
                <tr>
                  <td colSpan={5} className="py-10 text-center text-slate-500">
                    No collaborative contributions yet. Edit versions, leave review comments, or co-sign forms to track them here.
                  </td>
                </tr>
              ) : (
                (summary?.contributedDocuments ?? []).map((doc) => (
                  <tr key={doc.id} className="hover:bg-slate-50/70">
                    <td className="py-3 px-3 sm:px-5">
                      <div className="flex items-start gap-2.5">
                        <DocumentTypeIcon type={doc.documentType} className="w-4 h-4 text-navy shrink-0 mt-0.5" />
                        <div className="min-w-0">
                          <div className="font-semibold text-slate-900">{doc.title}</div>
                          <div className="font-mono text-xs text-slate-500">
                            {doc.uid} · {doc.templateCode}
                          </div>
                        </div>
                      </div>
                    </td>
                    <td className="py-3 px-3 text-navy font-semibold hidden sm:table-cell">{doc.contributionRole}</td>
                    <td className="py-3 px-3 hidden md:table-cell whitespace-nowrap">
                      <DocumentStatusBadge recordKey={doc.id} status={doc.status} />
                    </td>
                    <td className="py-3 px-3 font-mono text-xs text-slate-500 hidden lg:table-cell">
                      {new Date(doc.updatedAt).toLocaleDateString()}
                    </td>
                    <td className="py-3 px-3 sm:px-5 text-right">
                      <button
                        type="button"
                        onClick={() => onOpenDocument(doc.id)}
                        className="px-2.5 py-1 rounded-md bg-navy text-xs font-semibold text-white hover:bg-navy-hover cursor-pointer"
                      >
                        Open
                      </button>
                    </td>
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </div>
      )}

      {/* Printed History */}
      {tab === 'printed' && (
        <div className="bg-white border border-slate-200 rounded-md overflow-x-auto">
          <table className="w-full text-left border-collapse">
            <thead>
              <tr className="bg-slate-50 border-b border-slate-200 text-xs font-semibold text-slate-600">
                <th className="py-2.5 px-5">Event</th>
                <th className="py-2.5 px-3">Template</th>
                <th className="py-2.5 px-3">Mode</th>
                <th className="py-2.5 px-5 w-44 text-right">Timestamp</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-200 text-xs">
              {(summary?.printedEvents ?? []).length === 0 ? (
                <tr>
                  <td colSpan={4} className="py-10 text-center text-slate-500">
                    No print events recorded under your account yet.
                  </td>
                </tr>
              ) : (
                (summary?.printedEvents ?? []).map((ev) => (
                  <tr key={ev.id} className="hover:bg-slate-50/70">
                    <td className="py-3 px-5 font-medium text-slate-900">{ev.action}</td>
                    <td className="py-3 px-3 font-mono text-slate-600">{ev.templateCode ?? '—'}</td>
                    <td className="py-3 px-3 text-slate-600">
                      {String(ev.details?.['mode'] ?? 'FILLED')}
                    </td>
                    <td className="py-3 px-5 text-right font-mono text-xs text-slate-500">
                      {new Date(ev.createdAt).toLocaleString()}
                    </td>
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </div>
      )}

      {/* Downloaded / Exported History */}
      {tab === 'downloaded' && (
        <div className="bg-white border border-slate-200 rounded-md overflow-x-auto">
          <table className="w-full text-left border-collapse">
            <thead>
              <tr className="bg-slate-50 border-b border-slate-200 text-xs font-semibold text-slate-600">
                <th className="py-2.5 px-5">Document Ref</th>
                <th className="py-2.5 px-3">Template</th>
                <th className="py-2.5 px-3">Format</th>
                <th className="py-2.5 px-5 w-44 text-right">Timestamp</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-200 text-xs">
              {(summary?.downloadedEvents ?? []).length === 0 ? (
                <tr>
                  <td colSpan={4} className="py-10 text-center text-slate-500">
                    No JSON, HL7 FHIR R4, or CSV exports recorded yet.
                  </td>
                </tr>
              ) : (
                (summary?.downloadedEvents ?? []).map((ev) => (
                  <tr key={ev.id} className="hover:bg-slate-50/70">
                    <td className="py-3 px-5 font-mono text-slate-900">
                      {String(ev.details?.['uid'] ?? ev.documentId ?? '—')}
                    </td>
                    <td className="py-3 px-3 font-mono text-slate-600">{ev.templateCode ?? '—'}</td>
                    <td className="py-3 px-3 font-mono font-semibold text-navy">
                      {String(ev.details?.['format'] ?? 'JSON')}
                    </td>
                    <td className="py-3 px-5 text-right font-mono text-xs text-slate-500">
                      {new Date(ev.createdAt).toLocaleString()}
                    </td>
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </div>
      )}

      {/* Admin Staff Roles Management */}
      {tab === 'staff' && isAdmin && (
        <div className="bg-white border border-slate-200 rounded-md overflow-hidden space-y-0">
          <div className="px-5 py-3.5 border-b border-slate-200 bg-slate-50 flex flex-wrap items-center justify-between gap-3 text-xs text-slate-600">
            <span>
              Manage staff roles, issue Email / Staff ID passwords, and provision fast 4–6 digit ward shift PINs.
            </span>
            <button
              type="button"
              onClick={() => setCredOpen((v) => !v)}
              className="px-3 py-1.5 rounded-md bg-navy text-white font-bold text-xs hover:bg-navy-hover cursor-pointer"
            >
              {credOpen ? 'Hide Credential Form' : '+ Issue Staff Login / Ward PIN'}
            </button>
          </div>

          {credNotice && (
            <div className="mx-5 mt-4 border border-emerald-200 bg-emerald-50 text-emerald-900 px-3 py-2 text-xs rounded-md">
              {credNotice}
            </div>
          )}

          {credOpen && (
            <form
              onSubmit={(e) => void handleIssueCredential(e)}
              className="m-5 p-4 border border-slate-300 bg-slate-50 rounded-md space-y-3 text-xs"
            >
              <div className="font-bold text-navy">
                Provision or Reset Staff Credentials
              </div>
              <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                <div>
                  <label className="block font-semibold text-slate-700 mb-1">Full Name *</label>
                  <input
                    type="text"
                    required
                    value={credForm.displayName}
                    onChange={(e) => setCredForm((p) => ({...p, displayName: e.target.value}))}
                    placeholder="Nurse Aline Mbarga"
                    className="w-full border border-slate-300 bg-white px-2.5 py-1.5 rounded-md"
                  />
                </div>
                <div>
                  <label className="block font-semibold text-slate-700 mb-1">Work Email *</label>
                  <input
                    type="email"
                    required
                    value={credForm.email}
                    onChange={(e) => setCredForm((p) => ({...p, email: e.target.value}))}
                    placeholder="aline@hospital.org"
                    className="w-full border border-slate-300 bg-white px-2.5 py-1.5 rounded-md"
                  />
                </div>
                <div>
                  <label className="block font-semibold text-slate-700 mb-1">Staff ID Badge *</label>
                  <input
                    type="text"
                    required
                    value={credForm.staffId}
                    onChange={(e) => setCredForm((p) => ({...p, staffId: e.target.value.toUpperCase()}))}
                    placeholder="RN-104"
                    className="w-full border border-slate-300 bg-white px-2.5 py-1.5 rounded-md font-mono uppercase"
                  />
                </div>
                <div>
                  <label className="block font-semibold text-slate-700 mb-1">Role</label>
                  <select
                    value={credForm.role}
                    onChange={(e) => setCredForm((p) => ({...p, role: e.target.value}))}
                    className="w-full border border-slate-300 bg-white px-2.5 py-1.5 rounded-md"
                  >
                    {ROLE_OPTIONS.map((r) => (
                      <option key={r} value={r}>
                        {getRoleLabel(r)}
                      </option>
                    ))}
                  </select>
                </div>
                <div>
                  <label className="block font-semibold text-slate-700 mb-1">Initial / Reset Password</label>
                  <input
                    type="password"
                    minLength={6}
                    value={credForm.password}
                    onChange={(e) => setCredForm((p) => ({...p, password: e.target.value}))}
                    placeholder="Min 6 chars (optional)"
                    className="w-full border border-slate-300 bg-white px-2.5 py-1.5 rounded-md"
                  />
                </div>
                <div>
                  <label className="block font-semibold text-slate-700 mb-1">Ward Shift PIN (4–6 digits)</label>
                  <input
                    type="password"
                    inputMode="numeric"
                    maxLength={6}
                    value={credForm.pin}
                    onChange={(e) =>
                      setCredForm((p) => ({...p, pin: e.target.value.replace(/\D/g, '').slice(0, 6)}))
                    }
                    placeholder="e.g., 2468"
                    className="w-full border border-slate-300 bg-white px-2.5 py-1.5 rounded-md font-mono"
                  />
                </div>
              </div>
              <div className="flex justify-end gap-2">
                <button
                  type="button"
                  onClick={() => setCredOpen(false)}
                  className="px-3 py-1.5 border border-slate-300 bg-white rounded-md font-semibold"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={credSaving}
                  className="px-4 py-1.5 bg-teal-clinical text-white rounded-md font-bold hover:bg-[#0b7560]"
                >
                  {credSaving ? 'Provisioning…' : 'Save Staff Credentials'}
                </button>
              </div>
            </form>
          )}

          <div className="overflow-x-auto">
            <table className="w-full text-left border-collapse">
              <thead>
                <tr className="bg-slate-50 border-b border-slate-200 text-xs font-semibold text-slate-600">
                  <th className="py-2.5 px-3 sm:px-5">Staff Member</th>
                  <th className="py-2.5 px-3 hidden md:table-cell">Department / Credentials</th>
                  <th className="py-2.5 px-3 sm:px-5 text-right">Assigned Role</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-200 text-xs">
                {staff.map((member) => (
                  <tr key={member.id} className="hover:bg-slate-50/70">
                    <td className="py-3 px-3 sm:px-5">
                      <div className="font-semibold text-slate-900">
                        {member.displayName || 'Unnamed User'}
                        {member.staffId && (
                          <span className="ml-2 font-mono text-xs px-1.5 py-0.5 bg-slate-100 border border-slate-200 rounded-md text-navy">
                            {member.staffId}
                          </span>
                        )}
                      </div>
                      <div className="text-xs font-mono text-slate-500">{member.email}</div>
                    </td>
                    <td className="py-3 px-3 text-slate-600 hidden md:table-cell">
                      <div>
                        {member.departmentCode ? `${member.departmentCode} · ` : ''}
                        {member.jobTitle || 'Hospital Staff'}
                      </div>
                      <div className="text-xs font-mono text-slate-500 mt-0.5">
                        {member.hasPassword ? 'Password Ready' : 'Google SSO'} ·{' '}
                        {member.hasPin ? 'Ward PIN Active' : 'No PIN'}
                      </div>
                    </td>
                    <td className="py-3 px-5 text-right">
                      <div className="inline-flex items-center gap-2">
                        <button
                          type="button"
                          onClick={() => {
                            setCredForm({
                              email: member.email,
                              staffId: member.staffId || '',
                              displayName: member.displayName || '',
                              role: member.role,
                              departmentCode: member.departmentCode || '',
                              jobTitle: member.jobTitle || '',
                              password: '',
                              pin: '',
                              isActive: member.isActive ?? true,
                            });
                            setCredOpen(true);
                          }}
                          className="px-2 py-1 border border-slate-300 bg-white text-xs font-semibold text-navy rounded-md hover:bg-slate-50 cursor-pointer"
                        >
                          Reset PIN/Pwd
                        </button>
                        <select
                          value={member.role}
                          disabled={roleUpdatingId === member.id}
                          onChange={(e) => void handleRoleChange(member.id, e.target.value)}
                          className="rounded-md border border-slate-300 px-2.5 py-1.5 text-xs bg-white font-medium text-navy focus:border-navy focus:outline-none"
                        >
                          {ROLE_OPTIONS.map((r) => (
                            <option key={r} value={r}>
                              {getRoleLabel(r)}
                            </option>
                          ))}
                        </select>
                      </div>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      )}

      {sigPadOpen && (
        <SignaturePadModal
          title="Draw Personal Digital Signature"
          subtitle="Saved to your profile for instant one-click auto-fill across clinical forms and certificates."
          onSave={(dataUrl) => {
            setDraft((prev) => ({...prev, signatureDataUrl: dataUrl}));
            setSavedNotice(false);
            setSigPadOpen(false);
          }}
          onClose={() => setSigPadOpen(false)}
        />
      )}
    </div>
  );
}
