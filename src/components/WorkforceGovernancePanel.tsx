import {useCallback, useEffect, useState} from 'react';
import {
  AlertTriangle,
  Award,
  CalendarDays,
  Clock,
  Download,
  FileBadge2,
  Loader2,
  Plus,
  Printer,
  RefreshCw,
  ShieldCheck,
} from 'lucide-react';
import {authFetch} from '../lib/firebase.ts';
import {ScheduledReportsSection} from './ScheduledReportsSection.tsx';

type WorkforceSubTab = 'roster' | 'credentials' | 'registry' | 'accreditation';

interface RosterShiftRow {
  id: number;
  staffName: string;
  staffRole: string;
  department: string;
  shiftDate: string;
  shiftType: 'MORNING' | 'AFTERNOON' | 'NIGHT' | 'ON_CALL';
  status: string;
  swapRequestedWith: string;
  swapReason: string;
  clockInAt: string | null;
  clockOutAt: string | null;
  overtimeMinutes: number;
}

interface StaffCredentialRow {
  id: number;
  staffName: string;
  staffRole: string;
  department: string;
  credentialType: string;
  licenseNumber: string;
  issuingBody: string;
  expiryDate: string;
  daysToExpiry?: number | null;
  isExpired?: boolean;
  expiringSoon?: boolean;
}

interface CivilCertRow {
  id: number;
  certificateNumber: string;
  certType: 'BIRTH' | 'DEATH';
  subjectName: string;
  parentOrNextOfKin: string;
  eventDate: string;
  placeOfEvent: string;
  sex: string;
  causeOrWeight: string;
  attendingClinician: string;
  issuedBy: string;
  createdAt: string;
}

interface AccreditationPack {
  generatedAt: string;
  standard: string;
  scorecard: {
    whoSurgicalChecklistCompliancePct: number;
    totalSurgicalCases: number;
    bloodUnitsTracked: number;
    transfusionReactions: number;
    biomedicalAssetsTotal: number;
    biomedicalOverduePm: number;
    staffCredentialsTracked: number;
    expiredStaffLicenses: number;
    civilRegistryCertificates: number;
    revenueApprovalsLogged: number;
    pharmacyExpiredBatches: number;
    recentAuditEventsCount: number;
  };
  recentAuditEvidence: Array<{action: string; actor: string; createdAt: string}>;
}

interface WorkforceGovernancePanelProps {
  onToast: (message: string) => void;
}

function downloadBlob(content: string, filename: string, mime: string) {
  const blob = new Blob([content], {type: mime});
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = filename;
  document.body.appendChild(a);
  a.click();
  a.remove();
  URL.revokeObjectURL(url);
}

export function WorkforceGovernancePanel({onToast}: WorkforceGovernancePanelProps) {
  const [subTab, setSubTab] = useState<WorkforceSubTab>('roster');
  const [loading, setLoading] = useState(false);
  const [saving, setSaving] = useState(false);

  const [shifts, setShifts] = useState<RosterShiftRow[]>([]);
  const [credentials, setCredentials] = useState<StaffCredentialRow[]>([]);
  const [certificates, setCertificates] = useState<CivilCertRow[]>([]);
  const [pack, setPack] = useState<AccreditationPack | null>(null);
  const [swapTarget, setSwapTarget] = useState<Record<number, string>>({});

  // Forms
  const [shiftForm, setShiftForm] = useState({
    staffName: '',
    staffRole: 'NURSE',
    department: 'OPD',
    shiftDate: new Date().toISOString().slice(0, 10),
    shiftType: 'MORNING' as RosterShiftRow['shiftType'],
  });

  const [credForm, setCredForm] = useState({
    staffName: '',
    staffRole: 'DOCTOR',
    department: 'Medicine',
    credentialType: 'Medical License',
    licenseNumber: '',
    issuingBody: 'ONMC / Ministry of Health',
    expiryDate: new Date(Date.now() + 365 * 86400_000).toISOString().slice(0, 10),
  });

  const [certForm, setCertForm] = useState({
    certType: 'BIRTH' as 'BIRTH' | 'DEATH',
    subjectName: '',
    parentOrNextOfKin: '',
    eventDate: new Date().toISOString().slice(0, 10),
    placeOfEvent: 'Hospital Maternity / Ward',
    sex: 'F',
    causeOrWeight: '',
    attendingClinician: '',
  });

  const loadTab = useCallback(
    async (target: WorkforceSubTab) => {
      setLoading(true);
      try {
        if (target === 'roster') {
          const res = await authFetch('/api/v1/workforce/roster');
          if (res.ok) {
            const d = (await res.json()) as {shifts: RosterShiftRow[]};
            setShifts(d.shifts ?? []);
          }
        } else if (target === 'credentials') {
          const res = await authFetch('/api/v1/workforce/credentials');
          if (res.ok) {
            const d = (await res.json()) as {credentials: StaffCredentialRow[]};
            setCredentials(d.credentials ?? []);
          }
        } else if (target === 'registry') {
          const res = await authFetch('/api/v1/workforce/civil-registry');
          if (res.ok) {
            const d = (await res.json()) as {certificates: CivilCertRow[]};
            setCertificates(d.certificates ?? []);
          }
        } else if (target === 'accreditation') {
          const res = await authFetch('/api/v1/governance/accreditation-pack');
          if (res.ok) {
            const d = (await res.json()) as AccreditationPack;
            setPack(d);
          }
        }
      } catch {
        onToast('Unable to load workforce & governance records.');
      } finally {
        setLoading(false);
      }
    },
    [onToast],
  );

  useEffect(() => {
    void loadTab(subTab);
  }, [subTab, loadTab]);

  async function handleAddShift(e: React.FormEvent) {
    e.preventDefault();
    if (!shiftForm.staffName.trim()) {
      onToast('Staff name is required.');
      return;
    }
    setSaving(true);
    try {
      const res = await authFetch('/api/v1/workforce/roster', {
        method: 'POST',
        headers: {'Content-Type': 'application/json'},
        body: JSON.stringify(shiftForm),
      });
      if (!res.ok) {
        onToast('Unable to add roster shift.');
        return;
      }
      onToast('Duty roster shift scheduled.');
      setShiftForm((p) => ({...p, staffName: ''}));
      await loadTab('roster');
    } finally {
      setSaving(false);
    }
  }

  async function handleShiftAction(
    id: number,
    action: 'CLOCK_IN' | 'CLOCK_OUT' | 'REQUEST_SWAP' | 'APPROVE_SWAP',
    swapWith?: string,
  ) {
    const res = await authFetch(`/api/v1/workforce/roster/${id}`, {
      method: 'PATCH',
      headers: {'Content-Type': 'application/json'},
      body: JSON.stringify({action, ...(swapWith ? {swapWith} : {})}),
    });
    if (res.ok) {
      onToast(`Shift updated (${action.replace('_', ' ')}).`);
      await loadTab('roster');
    } else {
      onToast('Could not update shift.');
    }
  }

  async function handleAddCredential(e: React.FormEvent) {
    e.preventDefault();
    if (!credForm.staffName.trim() || !credForm.licenseNumber.trim()) {
      onToast('Staff name and license number are required.');
      return;
    }
    setSaving(true);
    try {
      const res = await authFetch('/api/v1/workforce/credentials', {
        method: 'POST',
        headers: {'Content-Type': 'application/json'},
        body: JSON.stringify(credForm),
      });
      if (!res.ok) {
        onToast('Could not save credential.');
        return;
      }
      onToast('Staff license / credential tracked.');
      setCredForm((p) => ({...p, staffName: '', licenseNumber: ''}));
      await loadTab('credentials');
    } finally {
      setSaving(false);
    }
  }

  async function handleIssueCertificate(e: React.FormEvent) {
    e.preventDefault();
    if (!certForm.subjectName.trim()) {
      onToast('Subject name is required.');
      return;
    }
    setSaving(true);
    try {
      const res = await authFetch('/api/v1/workforce/civil-registry', {
        method: 'POST',
        headers: {'Content-Type': 'application/json'},
        body: JSON.stringify(certForm),
      });
      if (!res.ok) {
        onToast('Unable to issue civil-registry certificate.');
        return;
      }
      const d = (await res.json()) as {certificate: CivilCertRow};
      onToast(`Issued ${d.certificate.certificateNumber}.`);
      setCertForm((p) => ({...p, subjectName: '', parentOrNextOfKin: '', causeOrWeight: ''}));
      await loadTab('registry');
    } finally {
      setSaving(false);
    }
  }

  function handleExportJson() {
    if (!pack) return;
    downloadBlob(
      JSON.stringify(pack, null, 2),
      `opes-accreditation-pack-${new Date().toISOString().slice(0, 10)}.json`,
      'application/json',
    );
    onToast('Accreditation Evidence Pack exported as JSON.');
  }

  function handleExportCsv() {
    if (!pack) return;
    const rows = [
      ['Metric', 'Value'],
      ...Object.entries(pack.scorecard).map(([k, v]) => [k, String(v)]),
    ];
    const csv = rows.map((r) => r.map((v) => `"${v.replace(/"/g, '""')}"`).join(',')).join('\n');
    downloadBlob(
      csv,
      `opes-accreditation-scorecard-${new Date().toISOString().slice(0, 10)}.csv`,
      'text/csv;charset=utf-8',
    );
    onToast('Accreditation scorecard exported as CSV.');
  }

  const tabs: Array<{id: WorkforceSubTab; label: string; icon: typeof CalendarDays}> = [
    {id: 'roster', label: 'Duty Roster & Attendance', icon: CalendarDays},
    {id: 'credentials', label: 'Licenses & Credentials', icon: Award},
    {id: 'registry', label: 'Birth & Death Registry', icon: FileBadge2},
    {id: 'accreditation', label: 'Accreditation Evidence Pack', icon: ShieldCheck},
  ];

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-2 border-b border-slate-200 pb-2">
        <div className="flex flex-wrap gap-1.5">
          {tabs.map((t) => {
            const Icon = t.icon;
            const active = subTab === t.id;
            return (
              <button
                key={t.id}
                type="button"
                onClick={() => setSubTab(t.id)}
                className={`inline-flex items-center gap-1.5 rounded-lg border px-3 py-1.5 text-xs font-semibold transition-colors ${
                  active
                    ? 'border-navy bg-navy text-white'
                    : 'border-slate-200 bg-white text-slate-700 hover:bg-slate-50'
                }`}>
                <Icon className="h-3.5 w-3.5" />
                {t.label}
              </button>
            );
          })}
        </div>
        <button
          type="button"
          onClick={() => void loadTab(subTab)}
          className="inline-flex items-center gap-1.5 rounded-lg border border-slate-200 bg-white px-2.5 py-1.5 text-xs font-medium text-slate-600 hover:bg-slate-50">
          {loading ? <Loader2 className="h-3.5 w-3.5 animate-spin" /> : <RefreshCw className="h-3.5 w-3.5" />}
          Refresh
        </button>
      </div>

      {/* 1. DUTY ROSTER & ATTENDANCE */}
      {subTab === 'roster' && (
        <div className="space-y-4">
          <form
            onSubmit={handleAddShift}
            className="grid grid-cols-2 gap-2.5 rounded-xl border border-slate-200 bg-white p-4 sm:grid-cols-6">
            <h3 className="col-span-2 text-xs font-bold uppercase tracking-wide text-navy sm:col-span-6">
              Schedule Duty Shift
            </h3>
            <input
              type="text"
              required
              placeholder="Staff Full Name *"
              value={shiftForm.staffName}
              onChange={(e) => setShiftForm((p) => ({...p, staffName: e.target.value}))}
              className="rounded-lg border border-slate-200 px-2.5 py-1.5 text-xs"
            />
            <select
              value={shiftForm.staffRole}
              onChange={(e) => setShiftForm((p) => ({...p, staffRole: e.target.value}))}
              className="rounded-lg border border-slate-200 px-2.5 py-1.5 text-xs">
              <option value="DOCTOR">DOCTOR</option>
              <option value="NURSE">NURSE</option>
              <option value="LAB">LAB TECH</option>
              <option value="PHARMACIST">PHARMACIST</option>
              <option value="CASHIER">CASHIER</option>
            </select>
            <input
              type="text"
              placeholder="Department"
              value={shiftForm.department}
              onChange={(e) => setShiftForm((p) => ({...p, department: e.target.value}))}
              className="rounded-lg border border-slate-200 px-2.5 py-1.5 text-xs"
            />
            <input
              type="date"
              value={shiftForm.shiftDate}
              onChange={(e) => setShiftForm((p) => ({...p, shiftDate: e.target.value}))}
              className="rounded-lg border border-slate-200 px-2.5 py-1.5 text-xs font-mono"
            />
            <select
              value={shiftForm.shiftType}
              onChange={(e) =>
                setShiftForm((p) => ({...p, shiftType: e.target.value as RosterShiftRow['shiftType']}))
              }
              className="rounded-lg border border-slate-200 px-2.5 py-1.5 text-xs">
              <option value="MORNING">MORNING</option>
              <option value="AFTERNOON">AFTERNOON</option>
              <option value="NIGHT">NIGHT</option>
              <option value="ON_CALL">ON CALL</option>
            </select>
            <button
              type="submit"
              disabled={saving}
              className="inline-flex items-center justify-center gap-1 rounded-lg bg-navy px-3 py-1.5 text-xs font-semibold text-white hover:bg-navy/90 disabled:opacity-60">
              <Plus className="h-3.5 w-3.5" />
              Add Shift
            </button>
          </form>

          <div className="overflow-x-auto rounded-xl border border-slate-200 bg-white">
            <table className="w-full text-left text-xs">
              <thead className="border-b border-slate-200 bg-slate-50 text-[11px] font-semibold uppercase tracking-wide text-slate-500">
                <tr>
                  <th className="px-3 py-2.5">Staff / Role</th>
                  <th className="px-3 py-2.5">Dept / Date</th>
                  <th className="px-3 py-2.5">Shift / Status</th>
                  <th className="px-3 py-2.5">Attendance & Overtime</th>
                  <th className="px-3 py-2.5">Actions</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {shifts.length === 0 ? (
                  <tr>
                    <td colSpan={5} className="px-4 py-8 text-center text-slate-500">
                      No duty shifts scheduled yet.
                    </td>
                  </tr>
                ) : (
                  shifts.map((s) => (
                    <tr key={s.id} className="hover:bg-slate-50/70">
                      <td className="px-3 py-2.5">
                        <div className="font-semibold text-slate-900">{s.staffName}</div>
                        <div className="text-[11px] text-slate-500">{s.staffRole}</div>
                      </td>
                      <td className="px-3 py-2.5 text-[11px]">
                        <div>{s.department}</div>
                        <div className="font-mono text-slate-500">{s.shiftDate}</div>
                      </td>
                      <td className="px-3 py-2.5 text-[11px]">
                        <div className="font-semibold text-navy">{s.shiftType.replace('_', ' ')}</div>
                        <div className="text-slate-500">
                          {s.status}
                          {s.swapRequestedWith ? ` → ${s.swapRequestedWith}` : ''}
                        </div>
                      </td>
                      <td className="px-3 py-2.5 font-mono text-[11px] text-slate-600">
                        {s.clockInAt ? (
                          <div className="inline-flex items-center gap-1">
                            <Clock className="h-3 w-3 text-emerald-700" />
                            In {new Date(s.clockInAt).toLocaleTimeString([], {hour: '2-digit', minute: '2-digit'})}
                          </div>
                        ) : (
                          'Not clocked in'
                        )}
                        {s.clockOutAt && (
                          <div>
                            Out {new Date(s.clockOutAt).toLocaleTimeString([], {hour: '2-digit', minute: '2-digit'})}
                            {s.overtimeMinutes > 0 ? ` (+${s.overtimeMinutes}m OT)` : ''}
                          </div>
                        )}
                      </td>
                      <td className="px-3 py-2.5">
                        <div className="flex flex-wrap items-center gap-1">
                          {!s.clockInAt && s.status !== 'COMPLETED' && (
                            <button
                              type="button"
                              onClick={() => void handleShiftAction(s.id, 'CLOCK_IN')}
                              className="rounded border border-emerald-700 px-2 py-1 text-[11px] font-semibold text-emerald-700 hover:bg-emerald-50">
                              Clock In
                            </button>
                          )}
                          {s.clockInAt && !s.clockOutAt && (
                            <button
                              type="button"
                              onClick={() => void handleShiftAction(s.id, 'CLOCK_OUT')}
                              className="rounded border border-navy px-2 py-1 text-[11px] font-semibold text-navy hover:bg-navy/5">
                              Clock Out
                            </button>
                          )}
                          {s.status === 'SCHEDULED' && (
                            <>
                              <input
                                type="text"
                                placeholder="Swap with..."
                                value={swapTarget[s.id] || ''}
                                onChange={(e) => setSwapTarget((p) => ({...p, [s.id]: e.target.value}))}
                                className="w-24 rounded border border-slate-200 px-1.5 py-1 text-[11px]"
                              />
                              <button
                                type="button"
                                onClick={() =>
                                  void handleShiftAction(s.id, 'REQUEST_SWAP', swapTarget[s.id] || 'On-call colleague')
                                }
                                className="rounded border border-amber-600 px-2 py-1 text-[11px] font-semibold text-amber-700 hover:bg-amber-50">
                                Swap
                              </button>
                            </>
                          )}
                          {s.status === 'SWAP_REQUESTED' && (
                            <button
                              type="button"
                              onClick={() => void handleShiftAction(s.id, 'APPROVE_SWAP')}
                              className="rounded border border-emerald-700 px-2 py-1 text-[11px] font-semibold text-emerald-700 hover:bg-emerald-50">
                              Approve Swap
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

      {/* 2. STAFF CREDENTIALS & LICENSE EXPIRY */}
      {subTab === 'credentials' && (
        <div className="space-y-4">
          <form
            onSubmit={handleAddCredential}
            className="grid grid-cols-2 gap-2.5 rounded-xl border border-slate-200 bg-white p-4 sm:grid-cols-6">
            <h3 className="col-span-2 text-xs font-bold uppercase tracking-wide text-navy sm:col-span-6">
              Track Professional License / Certification
            </h3>
            <input
              type="text"
              required
              placeholder="Staff Name *"
              value={credForm.staffName}
              onChange={(e) => setCredForm((p) => ({...p, staffName: e.target.value}))}
              className="rounded-lg border border-slate-200 px-2.5 py-1.5 text-xs"
            />
            <input
              type="text"
              placeholder="Credential Type"
              value={credForm.credentialType}
              onChange={(e) => setCredForm((p) => ({...p, credentialType: e.target.value}))}
              className="rounded-lg border border-slate-200 px-2.5 py-1.5 text-xs"
            />
            <input
              type="text"
              required
              placeholder="License Number *"
              value={credForm.licenseNumber}
              onChange={(e) => setCredForm((p) => ({...p, licenseNumber: e.target.value}))}
              className="rounded-lg border border-slate-200 px-2.5 py-1.5 text-xs font-mono"
            />
            <input
              type="text"
              placeholder="Issuing Body"
              value={credForm.issuingBody}
              onChange={(e) => setCredForm((p) => ({...p, issuingBody: e.target.value}))}
              className="rounded-lg border border-slate-200 px-2.5 py-1.5 text-xs"
            />
            <input
              type="date"
              title="Expiry Date"
              value={credForm.expiryDate}
              onChange={(e) => setCredForm((p) => ({...p, expiryDate: e.target.value}))}
              className="rounded-lg border border-slate-200 px-2.5 py-1.5 text-xs font-mono"
            />
            <button
              type="submit"
              disabled={saving}
              className="inline-flex items-center justify-center gap-1 rounded-lg bg-navy px-3 py-1.5 text-xs font-semibold text-white hover:bg-navy/90 disabled:opacity-60">
              <Plus className="h-3.5 w-3.5" />
              Save License
            </button>
          </form>

          <div className="overflow-x-auto rounded-xl border border-slate-200 bg-white">
            <table className="w-full text-left text-xs">
              <thead className="border-b border-slate-200 bg-slate-50 text-[11px] font-semibold uppercase tracking-wide text-slate-500">
                <tr>
                  <th className="px-3 py-2.5">Staff</th>
                  <th className="px-3 py-2.5">Credential / License #</th>
                  <th className="px-3 py-2.5">Issuing Body</th>
                  <th className="px-3 py-2.5">Expiry Status</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {credentials.length === 0 ? (
                  <tr>
                    <td colSpan={4} className="px-4 py-8 text-center text-slate-500">
                      No staff credentials tracked yet.
                    </td>
                  </tr>
                ) : (
                  credentials.map((c) => (
                    <tr
                      key={c.id}
                      className={c.isExpired ? 'bg-red-50/50' : c.expiringSoon ? 'bg-amber-50/40' : 'hover:bg-slate-50/70'}>
                      <td className="px-3 py-2.5">
                        <div className="font-semibold text-slate-900">{c.staffName}</div>
                        <div className="text-[11px] text-slate-500">
                          {c.staffRole} · {c.department}
                        </div>
                      </td>
                      <td className="px-3 py-2.5">
                        <div className="font-medium text-slate-800">{c.credentialType}</div>
                        <div className="font-mono text-[11px] text-navy">{c.licenseNumber}</div>
                      </td>
                      <td className="px-3 py-2.5 text-[11px] text-slate-600">{c.issuingBody || '—'}</td>
                      <td className="px-3 py-2.5 font-mono text-[11px]">
                        <span
                          className={
                            c.isExpired
                              ? 'font-bold text-red-700'
                              : c.expiringSoon
                                ? 'font-semibold text-amber-700'
                                : 'text-emerald-700'
                          }>
                          {c.expiryDate}
                        </span>
                        {c.isExpired && (
                          <div className="inline-flex items-center gap-1 pl-1.5 font-sans text-[10px] font-bold text-red-700">
                            <AlertTriangle className="h-3 w-3" /> EXPIRED
                          </div>
                        )}
                        {c.expiringSoon && !c.isExpired && (
                          <div className="pl-1.5 inline font-sans text-[10px] font-semibold text-amber-700">
                            ({c.daysToExpiry}d left)
                          </div>
                        )}
                      </td>
                    </tr>
                  ))
                )}
              </tbody>
            </table>
          </div>
        </div>
      )}

      {/* 3. CIVIL REGISTRY (BIRTH & DEATH CERTIFICATES) */}
      {subTab === 'registry' && (
        <div className="space-y-4">
          <form
            onSubmit={handleIssueCertificate}
            className="grid grid-cols-2 gap-2.5 rounded-xl border border-slate-200 bg-white p-4 sm:grid-cols-6">
            <h3 className="col-span-2 text-xs font-bold uppercase tracking-wide text-navy sm:col-span-6">
              Issue Auto-Numbered Birth / Death Certificate
            </h3>
            <select
              value={certForm.certType}
              onChange={(e) => setCertForm((p) => ({...p, certType: e.target.value as 'BIRTH' | 'DEATH'}))}
              className="rounded-lg border border-slate-200 px-2.5 py-1.5 text-xs font-bold">
              <option value="BIRTH">BIRTH CERT</option>
              <option value="DEATH">DEATH CERT</option>
            </select>
            <input
              type="text"
              required
              placeholder={certForm.certType === 'BIRTH' ? 'Newborn Full Name *' : 'Deceased Full Name *'}
              value={certForm.subjectName}
              onChange={(e) => setCertForm((p) => ({...p, subjectName: e.target.value}))}
              className="rounded-lg border border-slate-200 px-2.5 py-1.5 text-xs"
            />
            <input
              type="text"
              placeholder={certForm.certType === 'BIRTH' ? 'Mother / Father Name' : 'Next of Kin'}
              value={certForm.parentOrNextOfKin}
              onChange={(e) => setCertForm((p) => ({...p, parentOrNextOfKin: e.target.value}))}
              className="rounded-lg border border-slate-200 px-2.5 py-1.5 text-xs"
            />
            <input
              type="date"
              value={certForm.eventDate}
              onChange={(e) => setCertForm((p) => ({...p, eventDate: e.target.value}))}
              className="rounded-lg border border-slate-200 px-2.5 py-1.5 text-xs font-mono"
            />
            <input
              type="text"
              placeholder={certForm.certType === 'BIRTH' ? 'Weight (e.g. 3200g)' : 'Cause of death'}
              value={certForm.causeOrWeight}
              onChange={(e) => setCertForm((p) => ({...p, causeOrWeight: e.target.value}))}
              className="rounded-lg border border-slate-200 px-2.5 py-1.5 text-xs"
            />
            <button
              type="submit"
              disabled={saving}
              className="inline-flex items-center justify-center gap-1 rounded-lg bg-navy px-3 py-1.5 text-xs font-semibold text-white hover:bg-navy/90 disabled:opacity-60">
              <Plus className="h-3.5 w-3.5" />
              Issue Cert
            </button>
          </form>

          <div className="overflow-x-auto rounded-xl border border-slate-200 bg-white">
            <table className="w-full text-left text-xs">
              <thead className="border-b border-slate-200 bg-slate-50 text-[11px] font-semibold uppercase tracking-wide text-slate-500">
                <tr>
                  <th className="px-3 py-2.5">Certificate #</th>
                  <th className="px-3 py-2.5">Subject / Relative</th>
                  <th className="px-3 py-2.5">Event Date & Detail</th>
                  <th className="px-3 py-2.5">Issued By</th>
                  <th className="px-3 py-2.5 text-right">Print</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {certificates.length === 0 ? (
                  <tr>
                    <td colSpan={5} className="px-4 py-8 text-center text-slate-500">
                      No civil-registry certificates issued yet.
                    </td>
                  </tr>
                ) : (
                  certificates.map((c) => (
                    <tr key={c.id} className="hover:bg-slate-50/70">
                      <td className="px-3 py-2.5 font-mono text-[11px] font-bold text-navy">
                        {c.certificateNumber}
                      </td>
                      <td className="px-3 py-2.5">
                        <div className="font-semibold text-slate-900">{c.subjectName}</div>
                        <div className="text-[11px] text-slate-500">{c.parentOrNextOfKin || '—'}</div>
                      </td>
                      <td className="px-3 py-2.5 text-[11px]">
                        <div className="font-mono">{c.eventDate}</div>
                        <div className="text-slate-600">{c.causeOrWeight || c.placeOfEvent}</div>
                      </td>
                      <td className="px-3 py-2.5 text-[11px] text-slate-600">{c.issuedBy}</td>
                      <td className="px-3 py-2.5 text-right">
                        <button
                          type="button"
                          onClick={() => window.print()}
                          className="inline-flex items-center gap-1 rounded border border-slate-200 px-2 py-1 text-[11px] font-medium text-navy hover:bg-slate-50">
                          <Printer className="h-3 w-3" />
                          Print
                        </button>
                      </td>
                    </tr>
                  ))
                )}
              </tbody>
            </table>
          </div>
        </div>
      )}

      {/* 4. ACCREDITATION EVIDENCE PACK */}
      {subTab === 'accreditation' && (
        <div className="space-y-4">
          <div className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-slate-200 bg-white p-4">
            <div>
              <h3 className="text-sm font-bold text-navy">One-Click Accreditation Evidence Pack</h3>
              <p className="text-xs text-slate-500">
                {pack
                  ? `Standard: ${pack.standard} · Generated ${new Date(pack.generatedAt).toLocaleString()}`
                  : 'Compiles real-time evidence from OR WHO Checklists, Blood Bank, Biomed PM, Licenses, Civil Registry, Revenue & FEFO.'}
              </p>
            </div>
            <div className="flex flex-wrap gap-2">
              <button
                type="button"
                disabled={!pack}
                onClick={handleExportJson}
                className="inline-flex items-center gap-1.5 rounded-lg bg-navy px-3 py-1.5 text-xs font-semibold text-white hover:bg-navy/90 disabled:opacity-50">
                <Download className="h-3.5 w-3.5" />
                Export JSON
              </button>
              <button
                type="button"
                disabled={!pack}
                onClick={handleExportCsv}
                className="inline-flex items-center gap-1.5 rounded-lg border border-navy px-3 py-1.5 text-xs font-semibold text-navy hover:bg-navy/5 disabled:opacity-50">
                <Download className="h-3.5 w-3.5" />
                Export CSV
              </button>
              <button
                type="button"
                onClick={() => window.print()}
                className="inline-flex items-center gap-1.5 rounded-lg border border-slate-200 px-3 py-1.5 text-xs font-semibold text-slate-700 hover:bg-slate-50">
                <Printer className="h-3.5 w-3.5" />
                Print Pack
              </button>
            </div>
          </div>

          {pack && (
            <>
              <div className="grid grid-cols-2 gap-3 sm:grid-cols-4">
                {[
                  {label: 'WHO OR Checklist %', value: `${pack.scorecard.whoSurgicalChecklistCompliancePct}%`, tone: 'text-emerald-700'},
                  {label: 'Blood Bank Reactions', value: pack.scorecard.transfusionReactions, tone: pack.scorecard.transfusionReactions > 0 ? 'text-red-700' : 'text-navy'},
                  {label: 'Biomed Overdue PM', value: pack.scorecard.biomedicalOverduePm, tone: pack.scorecard.biomedicalOverduePm > 0 ? 'text-red-700' : 'text-emerald-700'},
                  {label: 'Expired Staff Licenses', value: pack.scorecard.expiredStaffLicenses, tone: pack.scorecard.expiredStaffLicenses > 0 ? 'text-red-700' : 'text-emerald-700'},
                  {label: 'Civil Registry Certs', value: pack.scorecard.civilRegistryCertificates, tone: 'text-navy'},
                  {label: 'Revenue Approvals Logged', value: pack.scorecard.revenueApprovalsLogged, tone: 'text-navy'},
                  {label: 'Expired Pharmacy Batches', value: pack.scorecard.pharmacyExpiredBatches, tone: pack.scorecard.pharmacyExpiredBatches > 0 ? 'text-amber-700' : 'text-emerald-700'},
                  {label: 'Chained Audit Events', value: pack.scorecard.recentAuditEventsCount, tone: 'text-navy'},
                ].map((k) => (
                  <div key={k.label} className="rounded-xl border border-slate-200 bg-white p-3.5">
                    <div className="text-[11px] font-medium uppercase tracking-wide text-slate-500">{k.label}</div>
                    <div className={`mt-1 font-mono text-2xl font-bold tabular-nums ${k.tone}`}>{k.value}</div>
                  </div>
                ))}
              </div>

              <div className="overflow-x-auto rounded-xl border border-slate-200 bg-white">
                <div className="border-b border-slate-200 bg-slate-50 px-3 py-2 text-[11px] font-semibold uppercase tracking-wide text-slate-500">
                  Recent Audit Chain Evidence
                </div>
                <table className="w-full text-left text-xs">
                  <tbody className="divide-y divide-slate-100">
                    {pack.recentAuditEvidence.map((ev, i) => (
                      <tr key={`${ev.action}-${i}`}>
                        <td className="px-3 py-2 font-mono text-[11px] font-semibold text-navy">{ev.action}</td>
                        <td className="px-3 py-2 text-slate-700">{ev.actor}</td>
                        <td className="px-3 py-2 text-right font-mono text-[11px] text-slate-500">
                          {new Date(ev.createdAt).toLocaleString()}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </>
          )}

          <ScheduledReportsSection onToast={onToast} />
        </div>
      )}
    </div>
  );
}
