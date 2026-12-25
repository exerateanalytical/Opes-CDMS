import {useCallback, useEffect, useMemo, useState} from 'react';
import {
  Activity,
  AlertTriangle,
  BedDouble,
  CheckCircle2,
  ClipboardCheck,
  Plus,
  RefreshCw,
  ShieldAlert,
  UserPlus,
  X,
} from 'lucide-react';
import {useLanguage} from '../contexts/LanguageContext.tsx';
import {apiFetch} from '../lib/api.ts';
import type {PatientRecord} from '../shared/types.ts';

interface WardBedRow {
  id: number;
  bedCode: string;
  wardName: string;
  departmentCode: string;
  status: 'AVAILABLE' | 'OCCUPIED' | 'CLEANING' | 'ISOLATION' | 'MAINTENANCE';
  patientMrn: string;
  patientName: string;
  attendingName: string;
  acuity: 'ROUTINE' | 'WATCH' | 'URGENT' | 'CRITICAL';
  admissionNotes: string;
  admittedAt: string | null;
  updatedAt: string;
}

interface ShiftHandoffRow {
  id: number;
  handoffCode: string;
  wardName: string;
  shiftType: 'DAY' | 'EVENING' | 'NIGHT';
  bedCode: string;
  patientMrn: string;
  patientName: string;
  acuity: 'ROUTINE' | 'WATCH' | 'URGENT' | 'CRITICAL';
  situation: string;
  background: string;
  assessment: string;
  recommendation: string;
  authorName: string;
  acknowledgedByName: string;
  acknowledgedAt: string | null;
  status: 'ACTIVE' | 'ACKNOWLEDGED' | 'ARCHIVED';
  createdAt: string;
}

interface WardCensusViewProps {
  patients: PatientRecord[];
  activeTenantId?: number | null;
  onOpenPatient?: (mrn: string) => void;
}

const ACUITY_META: Record<string, {key: 'ward.routine' | 'ward.watch' | 'ward.urgent' | 'ward.critical'; textClass: string; icon: typeof CheckCircle2}> = {
  ROUTINE: {key: 'ward.routine', textClass: 'text-emerald-700', icon: CheckCircle2},
  WATCH: {key: 'ward.watch', textClass: 'text-amber-700', icon: Activity},
  URGENT: {key: 'ward.urgent', textClass: 'text-orange-700', icon: AlertTriangle},
  CRITICAL: {key: 'ward.critical', textClass: 'text-red-700', icon: ShieldAlert},
};

export function WardCensusView({patients, activeTenantId, onOpenPatient}: WardCensusViewProps) {
  const {t, dir} = useLanguage();
  const statusLabel = (s: WardBedRow['status']) =>
    s === 'AVAILABLE'
      ? t('ward.available')
      : s === 'OCCUPIED'
        ? t('ward.occupied')
        : s === 'CLEANING'
          ? t('ward.cleaning')
          : s === 'ISOLATION'
            ? t('ward.isolation')
            : t('ward.maintenance');
  const [activeTab, setActiveTab] = useState<'census' | 'sbar'>('census');
  const [beds, setBeds] = useState<WardBedRow[]>([]);
  const [handoffs, setHandoffs] = useState<ShiftHandoffRow[]>([]);
  const [wardFilter, setWardFilter] = useState('ALL');
  const [shiftFilter, setShiftFilter] = useState('ALL');
  const [loading, setLoading] = useState(true);
  const [notice, setNotice] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);

  // Admit / Edit Bed Modal
  const [editingBed, setEditingBed] = useState<WardBedRow | null>(null);
  const [bedStatus, setBedStatus] = useState<WardBedRow['status']>('OCCUPIED');
  const [bedPatientMrn, setBedPatientMrn] = useState('');
  const [bedPatientName, setBedPatientName] = useState('');
  const [bedAttending, setBedAttending] = useState('');
  const [bedAcuity, setBedAcuity] = useState<WardBedRow['acuity']>('ROUTINE');
  const [bedNotes, setBedNotes] = useState('');

  // New Bed Form
  const [newBedOpen, setNewBedOpen] = useState(false);
  const [newBedCode, setNewBedCode] = useState('');
  const [newBedWard, setNewBedWard] = useState('Medical Ward');
  const [newBedDept, setNewBedDept] = useState('IM');

  // New SBAR Handoff Form
  const [newSbarOpen, setNewSbarOpen] = useState(false);
  const [sbarWard, setSbarWard] = useState('ICU');
  const [sbarShift, setSbarShift] = useState<'DAY' | 'EVENING' | 'NIGHT'>('DAY');
  const [sbarBed, setSbarBed] = useState('');
  const [sbarMrn, setSbarMrn] = useState('');
  const [sbarPatient, setSbarPatient] = useState('');
  const [sbarAcuity, setSbarAcuity] = useState<'ROUTINE' | 'WATCH' | 'URGENT' | 'CRITICAL'>('WATCH');
  const [sbarS, setSbarS] = useState('');
  const [sbarB, setSbarB] = useState('');
  const [sbarA, setSbarA] = useState('');
  const [sbarR, setSbarR] = useState('');

  const loadData = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const [bedsRes, handoffsRes] = await Promise.all([
        apiFetch<{beds: WardBedRow[]}>('/api/v1/ward/beds'),
        apiFetch<{handoffs: ShiftHandoffRow[]}>('/api/v1/ward/handoffs'),
      ]);
      setBeds(bedsRes.beds ?? []);
      setHandoffs(handoffsRes.handoffs ?? []);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to load ward census.');
    } finally {
      setLoading(false);
    }
  }, [activeTenantId]);

  useEffect(() => {
    void loadData();
  }, [loadData]);

  const wardNames = useMemo(() => Array.from(new Set(beds.map((b) => b.wardName))).sort(), [beds]);

  const visibleBeds = useMemo(
    () => (wardFilter === 'ALL' ? beds : beds.filter((b) => b.wardName === wardFilter)),
    [beds, wardFilter],
  );

  const visibleHandoffs = useMemo(
    () => (shiftFilter === 'ALL' ? handoffs : handoffs.filter((h) => h.shiftType === shiftFilter)),
    [handoffs, shiftFilter],
  );

  const stats = useMemo(() => {
    const occupied = beds.filter((b) => b.status === 'OCCUPIED' || b.status === 'ISOLATION').length;
    const available = beds.filter((b) => b.status === 'AVAILABLE').length;
    const critical = beds.filter((b) => b.acuity === 'CRITICAL' || b.acuity === 'URGENT').length;
    const openSbar = handoffs.filter((h) => h.status === 'ACTIVE').length;
    return {total: beds.length, occupied, available, critical, openSbar};
  }, [beds, handoffs]);

  const openBedEditor = (bed: WardBedRow) => {
    setEditingBed(bed);
    setBedStatus(bed.status === 'AVAILABLE' ? 'OCCUPIED' : bed.status);
    setBedPatientMrn(bed.patientMrn);
    setBedPatientName(bed.patientName);
    setBedAttending(bed.attendingName);
    setBedAcuity(bed.acuity);
    setBedNotes(bed.admissionNotes);
  };

  const handleSaveBed = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!editingBed) return;
    try {
      await apiFetch(`/api/v1/ward/beds/${editingBed.id}`, {
        method: 'PATCH',
        body: JSON.stringify({
          status: bedStatus,
          patientMrn: bedPatientMrn,
          patientName: bedPatientName,
          attendingName: bedAttending,
          acuity: bedAcuity,
          admissionNotes: bedNotes,
        }),
      });
      setNotice(`Updated bed ${editingBed.bedCode} (${bedStatus}).`);
      setEditingBed(null);
      await loadData();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to update bed.');
    }
  };

  const handleQuickBedStatus = async (bed: WardBedRow, status: WardBedRow['status']) => {
    try {
      await apiFetch(`/api/v1/ward/beds/${bed.id}`, {
        method: 'PATCH',
        body: JSON.stringify({status}),
      });
      setNotice(`Bed ${bed.bedCode} marked ${status}.`);
      await loadData();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to change bed status.');
    }
  };

  const handleAddBed = async (e: React.FormEvent) => {
    e.preventDefault();
    try {
      await apiFetch('/api/v1/ward/beds', {
        method: 'POST',
        body: JSON.stringify({bedCode: newBedCode, wardName: newBedWard, departmentCode: newBedDept}),
      });
      setNotice(`Added bed ${newBedCode.toUpperCase()} to ${newBedWard}.`);
      setNewBedCode('');
      setNewBedOpen(false);
      await loadData();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to add bed.');
    }
  };

  const handleCreateSbar = async (e: React.FormEvent) => {
    e.preventDefault();
    try {
      await apiFetch('/api/v1/ward/handoffs', {
        method: 'POST',
        body: JSON.stringify({
          wardName: sbarWard,
          shiftType: sbarShift,
          bedCode: sbarBed,
          patientMrn: sbarMrn,
          patientName: sbarPatient,
          acuity: sbarAcuity,
          situation: sbarS,
          background: sbarB,
          assessment: sbarA,
          recommendation: sbarR,
        }),
      });
      setNotice(`Published ${sbarShift} SBAR handoff for ${sbarPatient}.`);
      setSbarPatient('');
      setSbarMrn('');
      setSbarBed('');
      setSbarS('');
      setSbarB('');
      setSbarA('');
      setSbarR('');
      setNewSbarOpen(false);
      await loadData();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to create SBAR handoff.');
    }
  };

  const handleAcknowledgeSbar = async (id: number) => {
    try {
      await apiFetch(`/api/v1/ward/handoffs/${id}/acknowledge`, {method: 'POST'});
      setNotice('Shift handoff acknowledged and signed.');
      await loadData();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to acknowledge handoff.');
    }
  };

  return (
    <div dir={dir} className="space-y-5">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h2 className="text-lg font-bold text-[#0F2942]">{t('ward.title')}</h2>
          <p className="text-xs text-slate-500">
            {t('ward.subtitle')}
          </p>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            onClick={() => void loadData()}
            className="min-h-[40px] inline-flex items-center gap-1.5 px-3 py-2 rounded-md border border-slate-200 bg-white text-xs font-semibold text-slate-700 hover:bg-slate-50 cursor-pointer"
          >
            <RefreshCw className="w-3.5 h-3.5" />
            <span>{t('adm.refresh')}</span>
          </button>
          <button
            type="button"
            onClick={() => setNewBedOpen(true)}
            className="min-h-[40px] inline-flex items-center gap-1.5 px-3 py-2 rounded-md border border-slate-300 bg-white text-xs font-semibold text-[#0F2942] hover:bg-slate-50 cursor-pointer"
          >
            <Plus className="w-3.5 h-3.5" />
            <span>{t('ward.addBed')}</span>
          </button>
          <button
            type="button"
            onClick={() => {
              setActiveTab('sbar');
              setNewSbarOpen(true);
            }}
            className="min-h-[40px] inline-flex items-center gap-1.5 px-3.5 py-2 rounded-md bg-[#0F2942] text-white text-xs font-semibold hover:bg-[#163a5f] cursor-pointer"
          >
            <ClipboardCheck className="w-3.5 h-3.5" />
            <span>{t('ward.newHandoff')}</span>
          </button>
        </div>
      </div>

      {/* 4 Flat KPI Strip */}
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-3">
        <div className="bg-white border border-slate-200 rounded-md p-4">
          <div className="text-xs text-slate-500">{t('ward.occupancy')}</div>
          <div className="text-2xl font-bold font-mono tabular-nums text-[#0F2942] mt-1" dir="ltr">
            {stats.occupied} / {stats.total}
          </div>
          <div className="text-xs text-slate-500 mt-0.5 tabular-nums">
            {t('ward.capacityInUse', {pct: stats.total > 0 ? Math.round((stats.occupied / stats.total) * 100) : 0})}
          </div>
        </div>
        <div className="bg-white border border-slate-200 rounded-md p-4">
          <div className="text-xs text-slate-500">{t('ward.readyAvailable')}</div>
          <div className="text-2xl font-bold font-mono tabular-nums text-emerald-700 mt-1">{stats.available}</div>
          <div className="text-xs text-slate-500 mt-0.5">{t('ward.cleanBedsSub')}</div>
        </div>
        <div className="bg-white border border-slate-200 rounded-md p-4">
          <div className="text-xs text-slate-500">{t('ward.urgentCritical')}</div>
          <div className="text-2xl font-bold font-mono tabular-nums text-red-700 mt-1">{stats.critical}</div>
          <div className="text-xs text-slate-500 mt-0.5">{t('ward.priorityBedsSub')}</div>
        </div>
        <div className="bg-white border border-slate-200 rounded-md p-4">
          <div className="text-xs text-slate-500">{t('ward.unackSbar')}</div>
          <div className="text-2xl font-bold font-mono tabular-nums text-amber-700 mt-1">{stats.openSbar}</div>
          <div className="text-xs text-slate-500 mt-0.5">{t('ward.awaitingSignoff')}</div>
        </div>
      </div>

      {error && (
        <div className="border border-red-200 bg-red-50 text-red-800 rounded-md px-4 py-2.5 text-xs">{error}</div>
      )}
      {notice && (
        <div className="border border-emerald-200 bg-emerald-50 text-emerald-900 rounded-md px-4 py-2.5 text-xs">
          {notice}
        </div>
      )}

      {/* Segmented View Switch */}
      <div className="flex flex-wrap items-center justify-between gap-3 border-b border-slate-200 pb-3">
        <div className="inline-flex items-center gap-1 p-1 bg-slate-100 rounded-md">
          <button
            type="button"
            onClick={() => setActiveTab('census')}
            className={`min-h-[38px] inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-semibold rounded-sm cursor-pointer ${
              activeTab === 'census' ? 'bg-white text-[#0F2942]' : 'text-slate-600 hover:text-[#0F2942]'
            }`}
          >
            <BedDouble className="w-3.5 h-3.5" />
            <span>{t('ward.bedBoard', {count: beds.length})}</span>
          </button>
          <button
            type="button"
            onClick={() => setActiveTab('sbar')}
            className={`min-h-[38px] inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-semibold rounded-sm cursor-pointer ${
              activeTab === 'sbar' ? 'bg-white text-[#0F2942]' : 'text-slate-600 hover:text-[#0F2942]'
            }`}
          >
            <ClipboardCheck className="w-3.5 h-3.5" />
            <span>{t('ward.sbarHandoffs', {count: handoffs.length})}</span>
          </button>
        </div>

        {activeTab === 'census' ? (
          <select
            value={wardFilter}
            onChange={(e) => setWardFilter(e.target.value)}
            className="h-10 rounded-md border border-slate-300 bg-white px-3 text-sm font-medium text-[#0F2942]"
          >
            <option value="ALL">{t('ward.allWards', {count: beds.length})}</option>
            {wardNames.map((w) => (
              <option key={w} value={w}>
                {w}
              </option>
            ))}
          </select>
        ) : (
          <select
            value={shiftFilter}
            onChange={(e) => setShiftFilter(e.target.value)}
            className="h-10 rounded-md border border-slate-300 bg-white px-3 text-sm font-medium text-[#0F2942]"
          >
            <option value="ALL">{t('ward.allShifts')}</option>
            <option value="DAY">{t('ward.shiftDay')}</option>
            <option value="EVENING">{t('ward.shiftEvening')}</option>
            <option value="NIGHT">{t('ward.shiftNight')}</option>
          </select>
        )}
      </div>

      {loading ? (
        <div className="bg-white border border-slate-200 rounded-md p-8 text-center text-sm text-slate-500">
          {t('ward.loadingBoard')}
        </div>
      ) : activeTab === 'census' ? (
        <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-3 gap-4">
          {visibleBeds.map((bed) => {
            const acuityInfo = ACUITY_META[bed.acuity] ?? ACUITY_META.ROUTINE;
            const AcuityIcon = acuityInfo.icon;
            return (
              <div
                key={bed.id}
                className="bg-white border border-slate-200 rounded-md p-4 flex flex-col justify-between gap-3"
              >
                <div className="space-y-2">
                  <div className="flex items-center justify-between gap-2">
                    <div className="flex items-center gap-2 min-w-0">
                      <BedDouble className="w-4 h-4 text-blue-600 shrink-0" />
                      <span className="font-mono text-sm font-bold text-[#0F2942]">{bed.bedCode}</span>
                      <span className="text-xs text-slate-400">·</span>
                      <span className="text-xs text-slate-600 truncate">{bed.wardName}</span>
                    </div>
                    <span
                      className={`text-xs font-semibold ${
                        bed.status === 'AVAILABLE'
                          ? 'text-emerald-700'
                          : bed.status === 'ISOLATION'
                            ? 'text-red-700'
                            : bed.status === 'CLEANING'
                              ? 'text-amber-700'
                              : 'text-[#0F2942]'
                      }`}
                    >
                      {statusLabel(bed.status)}
                    </span>
                  </div>

                  {bed.patientName ? (
                    <div className="space-y-1 pt-1 border-t border-slate-100">
                      <div className="flex items-center justify-between gap-2">
                        <button
                          type="button"
                          onClick={() => bed.patientMrn && onOpenPatient?.(bed.patientMrn)}
                          className="text-sm font-bold text-[#0F2942] hover:underline text-start cursor-pointer"
                        >
                          {bed.patientName}
                        </button>
                        <span className={`inline-flex items-center gap-1 text-xs font-semibold ${acuityInfo.textClass}`}>
                          <AcuityIcon className="w-3.5 h-3.5" />
                          <span>{t(acuityInfo.key)}</span>
                        </span>
                      </div>
                      <div className="text-xs text-slate-500 font-mono" dir="ltr">
                        {bed.patientMrn || '—'} {bed.attendingName ? `· ${bed.attendingName}` : ''}
                      </div>
                      {bed.admissionNotes && (
                        <p className="text-xs text-slate-600 leading-relaxed">{bed.admissionNotes}</p>
                      )}
                    </div>
                  ) : (
                    <p className="text-xs text-slate-500 pt-1 border-t border-slate-100">
                      {bed.status === 'CLEANING' ? t('ward.cleaningSub') : t('ward.openBedSub')}
                    </p>
                  )}
                </div>

                <div className="flex flex-wrap items-center gap-2 pt-2 border-t border-slate-100">
                  <button
                    type="button"
                    onClick={() => openBedEditor(bed)}
                    className="min-h-[36px] inline-flex items-center gap-1 px-2.5 py-1.5 rounded-md border border-slate-300 bg-white text-xs font-semibold text-[#0F2942] hover:bg-slate-50 cursor-pointer"
                  >
                    <UserPlus className="w-3.5 h-3.5" />
                    <span>{bed.patientName ? t('ward.updateTransfer') : t('ward.admitPatient')}</span>
                  </button>
                  {bed.status === 'OCCUPIED' || bed.status === 'ISOLATION' ? (
                    <button
                      type="button"
                      onClick={() => void handleQuickBedStatus(bed, 'CLEANING')}
                      className="min-h-[36px] px-2.5 py-1.5 rounded-md border border-amber-200 bg-amber-50 text-xs font-semibold text-amber-800 hover:bg-amber-100 cursor-pointer"
                    >
                      {t('ward.dischargeClean')}
                    </button>
                  ) : bed.status !== 'AVAILABLE' ? (
                    <button
                      type="button"
                      onClick={() => void handleQuickBedStatus(bed, 'AVAILABLE')}
                      className="min-h-[36px] px-2.5 py-1.5 rounded-md border border-emerald-200 bg-emerald-50 text-xs font-semibold text-emerald-800 hover:bg-emerald-100 cursor-pointer"
                    >
                      {t('ward.markReady')}
                    </button>
                  ) : null}
                </div>
              </div>
            );
          })}
        </div>
      ) : (
        <div className="space-y-3">
          {visibleHandoffs.length === 0 ? (
            <div className="bg-white border border-slate-200 rounded-md p-8 text-center space-y-3">
              <p className="text-sm text-slate-600">{t('ward.noHandoffs')}</p>
              <button
                type="button"
                onClick={() => setNewSbarOpen(true)}
                className="min-h-[40px] px-4 py-2 rounded-md bg-[#0F2942] text-white text-xs font-semibold cursor-pointer"
              >
                {t('ward.logFirstSbar')}
              </button>
            </div>
          ) : (
            visibleHandoffs.map((h) => {
              const acuityInfo = ACUITY_META[h.acuity] ?? ACUITY_META.ROUTINE;
              const AcuityIcon = acuityInfo.icon;
              return (
                <div key={h.id} className="bg-white border border-slate-200 rounded-md p-5 space-y-3">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <div className="flex flex-wrap items-center gap-2 text-xs text-slate-500">
                      <span className="font-mono font-bold text-[#0F2942]" dir="ltr">{h.handoffCode}</span>
                      <span>·</span>
                      <span className="font-semibold text-slate-800">{h.patientName}</span>
                      {h.patientMrn && <span className="font-mono" dir="ltr">({h.patientMrn})</span>}
                      <span>·</span>
                      <span>
                        {h.wardName} {h.bedCode ? `/ ${h.bedCode}` : ''}
                      </span>
                      <span>·</span>
                      <span>
                        {h.shiftType === 'DAY' ? t('ward.shiftDay') : h.shiftType === 'EVENING' ? t('ward.shiftEvening') : t('ward.shiftNight')}
                      </span>
                      <span>·</span>
                      <span className={`inline-flex items-center gap-1 font-semibold ${acuityInfo.textClass}`}>
                        <AcuityIcon className="w-3.5 h-3.5" />
                        {t(acuityInfo.key)}
                      </span>
                    </div>

                    {h.status === 'ACTIVE' ? (
                      <button
                        type="button"
                        onClick={() => void handleAcknowledgeSbar(h.id)}
                        className="min-h-[38px] inline-flex items-center gap-1.5 px-3 py-1.5 rounded-md bg-emerald-700 text-white text-xs font-semibold hover:bg-emerald-800 cursor-pointer"
                      >
                        <CheckCircle2 className="w-3.5 h-3.5" />
                        <span>{t('ward.acknowledge')}</span>
                      </button>
                    ) : (
                      <span className="text-xs font-semibold text-emerald-700">
                        {t('ward.ackBy', {name: h.acknowledgedByName})}
                      </span>
                    )}
                  </div>

                  <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-4 gap-3 pt-2 border-t border-slate-100 text-xs">
                    <div>
                      <div className="font-bold text-[#0F2942] mb-1">{t('ward.sbarS')}</div>
                      <p className="text-slate-700 leading-relaxed">{h.situation}</p>
                    </div>
                    <div>
                      <div className="font-bold text-[#0F2942] mb-1">{t('ward.sbarB')}</div>
                      <p className="text-slate-700 leading-relaxed">{h.background || '—'}</p>
                    </div>
                    <div>
                      <div className="font-bold text-[#0F2942] mb-1">{t('ward.sbarA')}</div>
                      <p className="text-slate-700 leading-relaxed">{h.assessment || '—'}</p>
                    </div>
                    <div>
                      <div className="font-bold text-[#0F2942] mb-1">{t('ward.sbarR')}</div>
                      <p className="text-slate-700 leading-relaxed">{h.recommendation}</p>
                    </div>
                  </div>
                  <div className="text-xs text-slate-400">
                    {t('ward.authoredBy', {name: h.authorName})} · <span dir="ltr">{new Date(h.createdAt).toLocaleString()}</span>
                  </div>
                </div>
              );
            })
          )}
        </div>
      )}

      {/* Admit / Update Bed Modal */}
      {editingBed && (
        <div className="fixed inset-0 z-50 bg-slate-900/50 flex items-center justify-center p-4">
          <div className="bg-white border border-slate-200 rounded-md max-w-lg w-full p-5 space-y-4">
            <div className="flex items-center justify-between">
              <h3 className="text-base font-bold text-[#0F2942]">
                Bed {editingBed.bedCode} · {editingBed.wardName}
              </h3>
              <button
                type="button"
                onClick={() => setEditingBed(null)}
                className="w-8 h-8 inline-flex items-center justify-center rounded-md text-slate-500 hover:bg-slate-100 cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>
            <form onSubmit={handleSaveBed} className="space-y-3">
              <div className="grid grid-cols-2 gap-3">
                <label className="block space-y-1">
                  <span className="text-xs font-semibold text-slate-700">{t('ward.bedStatus')}</span>
                  <select
                    value={bedStatus}
                    onChange={(e) => setBedStatus(e.target.value as WardBedRow['status'])}
                    className="w-full h-10 rounded-md border border-slate-300 bg-white px-2.5 text-sm"
                  >
                    <option value="OCCUPIED">{t('ward.occupied')}</option>
                    <option value="ISOLATION">{t('ward.isolation')}</option>
                    <option value="AVAILABLE">{t('ward.available')}</option>
                    <option value="CLEANING">{t('ward.cleaning')}</option>
                    <option value="MAINTENANCE">{t('ward.maintenance')}</option>
                  </select>
                </label>
                <label className="block space-y-1">
                  <span className="text-xs font-semibold text-slate-700">{t('ward.acuity')}</span>
                  <select
                    value={bedAcuity}
                    onChange={(e) => setBedAcuity(e.target.value as WardBedRow['acuity'])}
                    className="w-full h-10 rounded-md border border-slate-300 bg-white px-2.5 text-sm"
                  >
                    <option value="ROUTINE">{t('ward.routine')}</option>
                    <option value="WATCH">{t('ward.watch')}</option>
                    <option value="URGENT">{t('ward.urgent')}</option>
                    <option value="CRITICAL">{t('ward.critical')}</option>
                  </select>
                </label>
              </div>
              {patients.length > 0 && (
                <label className="block space-y-1">
                  <span className="text-xs font-semibold text-slate-700">{t('ward.patientName')}</span>
                  <select
                    value=""
                    onChange={(e) => {
                      const p = patients.find((x) => x.mrn === e.target.value);
                      if (p) {
                        setBedPatientMrn(p.mrn);
                        setBedPatientName(p.fullName);
                      }
                    }}
                    className="w-full h-10 rounded-md border border-slate-300 bg-white px-2.5 text-sm"
                  >
                    <option value="">—</option>
                    {patients.slice(0, 60).map((p) => (
                      <option key={p.id} value={p.mrn}>
                        {p.fullName} ({p.mrn})
                      </option>
                    ))}
                  </select>
                </label>
              )}
              <div className="grid grid-cols-2 gap-3">
                <label className="block space-y-1">
                  <span className="text-xs font-semibold text-slate-700">{t('ward.patientName')}</span>
                  <input
                    type="text"
                    value={bedPatientName}
                    onChange={(e) => setBedPatientName(e.target.value)}
                    className="w-full h-10 rounded-md border border-slate-300 px-3 text-sm"
                  />
                </label>
                <label className="block space-y-1">
                  <span className="text-xs font-semibold text-slate-700">{t('ward.patientMrn')}</span>
                  <input
                    type="text"
                    dir="ltr"
                    value={bedPatientMrn}
                    onChange={(e) => setBedPatientMrn(e.target.value)}
                    className="w-full h-10 rounded-md border border-slate-300 px-3 text-sm font-mono"
                  />
                </label>
              </div>
              <label className="block space-y-1">
                <span className="text-xs font-semibold text-slate-700">{t('ward.attending')}</span>
                <input
                  type="text"
                  value={bedAttending}
                  onChange={(e) => setBedAttending(e.target.value)}
                  className="w-full h-10 rounded-md border border-slate-300 px-3 text-sm"
                />
              </label>
              <label className="block space-y-1">
                <span className="text-xs font-semibold text-slate-700">{t('ward.admissionNotes')}</span>
                <textarea
                  rows={2}
                  value={bedNotes}
                  onChange={(e) => setBedNotes(e.target.value)}
                  className="w-full rounded-md border border-slate-300 p-2.5 text-xs"
                />
              </label>
              <div className="flex justify-end gap-2">
                <button
                  type="button"
                  onClick={() => setEditingBed(null)}
                  className="min-h-[40px] px-4 py-2 rounded-md border border-slate-300 bg-white text-xs font-semibold cursor-pointer"
                >
                  {t('form.cancel')}
                </button>
                <button
                  type="submit"
                  className="min-h-[40px] px-4 py-2 rounded-md bg-[#0F2942] text-white text-xs font-semibold cursor-pointer"
                >
                  {t('ward.saveBed')}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* New Bed Modal */}
      {newBedOpen && (
        <div className="fixed inset-0 z-50 bg-slate-900/50 flex items-center justify-center p-4">
          <div className="bg-white border border-slate-200 rounded-md max-w-sm w-full p-5 space-y-4">
            <div className="flex items-center justify-between">
              <h3 className="text-base font-bold text-[#0F2942]">{t('ward.addBedTitle')}</h3>
              <button
                type="button"
                onClick={() => setNewBedOpen(false)}
                className="w-8 h-8 inline-flex items-center justify-center rounded-md text-slate-500 hover:bg-slate-100 cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>
            <form onSubmit={handleAddBed} className="space-y-3">
              <label className="block space-y-1">
                <span className="text-xs font-semibold text-slate-700">{t('ward.bedCode')} *</span>
                <input
                  type="text"
                  dir="ltr"
                  required
                  value={newBedCode}
                  onChange={(e) => setNewBedCode(e.target.value)}
                  placeholder="SURG-204"
                  className="w-full h-10 rounded-md border border-slate-300 px-3 text-sm font-mono"
                />
              </label>
              <label className="block space-y-1">
                <span className="text-xs font-semibold text-slate-700">{t('ward.wardName')} *</span>
                <input
                  type="text"
                  required
                  value={newBedWard}
                  onChange={(e) => setNewBedWard(e.target.value)}
                  className="w-full h-10 rounded-md border border-slate-300 px-3 text-sm"
                />
              </label>
              <label className="block space-y-1">
                <span className="text-xs font-semibold text-slate-700">{t('ward.deptCode')}</span>
                <input
                  type="text"
                  dir="ltr"
                  value={newBedDept}
                  onChange={(e) => setNewBedDept(e.target.value)}
                  className="w-full h-10 rounded-md border border-slate-300 px-3 text-sm font-mono"
                />
              </label>
              <button
                type="submit"
                className="min-h-[42px] w-full rounded-md bg-[#0F2942] text-white text-xs font-semibold cursor-pointer"
              >
                {t('ward.createBed')}
              </button>
            </form>
          </div>
        </div>
      )}

      {/* New SBAR Handoff Modal */}
      {newSbarOpen && (
        <div className="fixed inset-0 z-50 bg-slate-900/50 flex items-center justify-center p-4 overflow-y-auto">
          <div className="bg-white border border-slate-200 rounded-md max-w-xl w-full p-5 space-y-4 my-auto">
            <div className="flex items-center justify-between">
              <h3 className="text-base font-bold text-[#0F2942]">{t('ward.createSbarTitle')}</h3>
              <button
                type="button"
                onClick={() => setNewSbarOpen(false)}
                className="w-8 h-8 inline-flex items-center justify-center rounded-md text-slate-500 hover:bg-slate-100 cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>
            <form onSubmit={handleCreateSbar} className="space-y-3">
              <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                <label className="block space-y-1">
                  <span className="text-xs font-semibold text-slate-700">{t('ward.wardName')} *</span>
                  <input
                    type="text"
                    required
                    value={sbarWard}
                    onChange={(e) => setSbarWard(e.target.value)}
                    className="w-full h-10 rounded-md border border-slate-300 px-3 text-sm"
                  />
                </label>
                <label className="block space-y-1">
                  <span className="text-xs font-semibold text-slate-700">{t('ward.allShifts')}</span>
                  <select
                    value={sbarShift}
                    onChange={(e) => setSbarShift(e.target.value as 'DAY' | 'EVENING' | 'NIGHT')}
                    className="w-full h-10 rounded-md border border-slate-300 bg-white px-2.5 text-sm"
                  >
                    <option value="DAY">{t('ward.shiftDay')}</option>
                    <option value="EVENING">{t('ward.shiftEvening')}</option>
                    <option value="NIGHT">{t('ward.shiftNight')}</option>
                  </select>
                </label>
                <label className="block space-y-1">
                  <span className="text-xs font-semibold text-slate-700">{t('ward.acuity')}</span>
                  <select
                    value={sbarAcuity}
                    onChange={(e) => setSbarAcuity(e.target.value as typeof sbarAcuity)}
                    className="w-full h-10 rounded-md border border-slate-300 bg-white px-2.5 text-sm"
                  >
                    <option value="ROUTINE">{t('ward.routine')}</option>
                    <option value="WATCH">{t('ward.watch')}</option>
                    <option value="URGENT">{t('ward.urgent')}</option>
                    <option value="CRITICAL">{t('ward.critical')}</option>
                  </select>
                </label>
              </div>
              <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                <label className="block space-y-1">
                  <span className="text-xs font-semibold text-slate-700">{t('ward.patientName')} *</span>
                  <input
                    type="text"
                    required
                    value={sbarPatient}
                    onChange={(e) => setSbarPatient(e.target.value)}
                    className="w-full h-10 rounded-md border border-slate-300 px-3 text-sm"
                  />
                </label>
                <label className="block space-y-1">
                  <span className="text-xs font-semibold text-slate-700">{t('ward.patientMrn')}</span>
                  <input
                    type="text"
                    dir="ltr"
                    value={sbarMrn}
                    onChange={(e) => setSbarMrn(e.target.value)}
                    className="w-full h-10 rounded-md border border-slate-300 px-3 text-sm font-mono"
                  />
                </label>
                <label className="block space-y-1">
                  <span className="text-xs font-semibold text-slate-700">{t('ward.bedCode')}</span>
                  <input
                    type="text"
                    dir="ltr"
                    value={sbarBed}
                    onChange={(e) => setSbarBed(e.target.value)}
                    placeholder="ICU-01"
                    className="w-full h-10 rounded-md border border-slate-300 px-3 text-sm font-mono"
                  />
                </label>
              </div>
              <label className="block space-y-1">
                <span className="text-xs font-semibold text-slate-700">{t('ward.sbarS')} *</span>
                <textarea
                  rows={2}
                  required
                  value={sbarS}
                  onChange={(e) => setSbarS(e.target.value)}
                  className="w-full rounded-md border border-slate-300 p-2.5 text-xs"
                />
              </label>
              <label className="block space-y-1">
                <span className="text-xs font-semibold text-slate-700">{t('ward.sbarB')}</span>
                <textarea
                  rows={2}
                  value={sbarB}
                  onChange={(e) => setSbarB(e.target.value)}
                  className="w-full rounded-md border border-slate-300 p-2.5 text-xs"
                />
              </label>
              <label className="block space-y-1">
                <span className="text-xs font-semibold text-slate-700">{t('ward.sbarA')}</span>
                <textarea
                  rows={2}
                  value={sbarA}
                  onChange={(e) => setSbarA(e.target.value)}
                  className="w-full rounded-md border border-slate-300 p-2.5 text-xs"
                />
              </label>
              <label className="block space-y-1">
                <span className="text-xs font-semibold text-slate-700">{t('ward.sbarR')} *</span>
                <textarea
                  rows={2}
                  required
                  value={sbarR}
                  onChange={(e) => setSbarR(e.target.value)}
                  className="w-full rounded-md border border-slate-300 p-2.5 text-xs"
                />
              </label>
              <div className="flex justify-end gap-2">
                <button
                  type="button"
                  onClick={() => setNewSbarOpen(false)}
                  className="min-h-[40px] px-4 py-2 rounded-md border border-slate-300 bg-white text-xs font-semibold cursor-pointer"
                >
                  {t('form.cancel')}
                </button>
                <button
                  type="submit"
                  className="min-h-[40px] px-4 py-2 rounded-md bg-[#0F2942] text-white text-xs font-semibold cursor-pointer"
                >
                  {t('ward.publishSbar')}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
}
