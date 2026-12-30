import {useCallback, useEffect, useMemo, useState} from 'react';
import {
  CalendarDays,
  CheckCircle2,
  Clock,
  MessageSquare,
  Plus,
  RefreshCw,
  Stethoscope,
  X,
} from 'lucide-react';
import {authFetch} from '../lib/firebase.ts';
import type {AppointmentTriageStatus, OutpatientTriageEntry} from '../shared/clinical-ops-types.ts';
import type {MessagingPrefillPayload} from './PharmacyView.tsx';

const DEFAULT_DOCTORS = ['Dr. A. Mbah', 'Dr. N. Ewane', 'Dr. F. Tchoupo', 'Dr. S. Ngu'];
const TIME_SLOTS = ['08:30', '09:00', '09:30', '10:00', '10:30', '11:00', '11:30', '13:00', '14:00', '14:30', '15:30', '16:30'];

const STATUS_BADGE: Record<AppointmentTriageStatus, string> = {
  SCHEDULED: 'bg-slate-100 text-slate-700',
  CHECKED_IN: 'bg-amber-50 text-amber-800 border border-amber-200',
  TRIAGED: 'bg-orange-50 text-orange-800 border border-orange-200',
  IN_CONSULT: 'bg-sky-50 text-sky-800 border border-sky-200',
  COMPLETED: 'bg-emerald-50 text-emerald-800 border border-emerald-200',
  NO_SHOW: 'bg-red-50 text-red-700 border border-red-200',
};

interface DoctorScheduleViewProps {
  onOpenMessaging?: (prefill: MessagingPrefillPayload) => void;
  onOpenPatientChart?: (mrn: string) => void;
  onToast: (msg: string) => void;
}

export function DoctorScheduleView({onOpenMessaging, onOpenPatientChart, onToast}: DoctorScheduleViewProps) {
  const [entries, setEntries] = useState<OutpatientTriageEntry[]>([]);
  const [loading, setLoading] = useState(true);
  const [busyId, setBusyId] = useState<number | null>(null);
  const [selectedDoctor, setSelectedDoctor] = useState<string>('ALL');
  const [viewMode, setViewMode] = useState<'TIMELINE' | 'QUEUE'>('TIMELINE');
  const [showBooking, setShowBooking] = useState(false);

  // Quick booking fields
  const [patientName, setPatientName] = useState('');
  const [patientMrn, setPatientMrn] = useState('');
  const [providerName, setProviderName] = useState(DEFAULT_DOCTORS[0]!);
  const [departmentCode, setDepartmentCode] = useState('OPD');
  const [appointmentTime, setAppointmentTime] = useState('09:30');
  const [roomLabel, setRoomLabel] = useState('Consult 1');
  const [visitType, setVisitType] = useState<OutpatientTriageEntry['visitType']>('OUTPATIENT');
  const [chiefComplaint, setChiefComplaint] = useState('');
  const [saving, setSaving] = useState(false);

  const loadSchedule = useCallback(async () => {
    setLoading(true);
    try {
      const res = await authFetch('/api/v1/ward-ops/appointments');
      if (res.ok) {
        const d = (await res.json()) as {entries?: OutpatientTriageEntry[]};
        setEntries(Array.isArray(d.entries) ? d.entries : []);
      }
    } catch {
      onToast('Unable to load outpatient schedule.');
    } finally {
      setLoading(false);
    }
  }, [onToast]);

  useEffect(() => {
    void loadSchedule();
  }, [loadSchedule]);

  const doctors = useMemo(() => {
    const set = new Set<string>(DEFAULT_DOCTORS);
    for (const e of entries) {
      if (e.providerName.trim()) set.add(e.providerName.trim());
    }
    return Array.from(set);
  }, [entries]);

  const filtered = useMemo(() => {
    if (selectedDoctor === 'ALL') return entries;
    return entries.filter((e) => e.providerName === selectedDoctor);
  }, [entries, selectedDoctor]);

  const stats = useMemo(
    () => ({
      booked: filtered.filter((e) => e.status === 'SCHEDULED').length,
      checkedIn: filtered.filter((e) => e.status === 'CHECKED_IN' || e.status === 'TRIAGED').length,
      inConsult: filtered.filter((e) => e.status === 'IN_CONSULT').length,
      completed: filtered.filter((e) => e.status === 'COMPLETED').length,
    }),
    [filtered],
  );

  const updateStatus = async (entry: OutpatientTriageEntry, status: AppointmentTriageStatus) => {
    setBusyId(entry.id);
    try {
      const res = await authFetch(`/api/v1/ward-ops/appointments/${entry.id}`, {
        method: 'PATCH',
        body: JSON.stringify({status}),
      });
      if (res.ok) {
        onToast(`${entry.patientName} → ${status.replace('_', ' ')}.`);
        await loadSchedule();
      } else {
        onToast('Unable to update visit status.');
      }
    } finally {
      setBusyId(null);
    }
  };

  const handleBook = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!patientName.trim()) return;
    setSaving(true);
    try {
      const res = await authFetch('/api/v1/ward-ops/appointments', {
        method: 'POST',
        body: JSON.stringify({
          patientName: patientName.trim(),
          patientMrn: patientMrn.trim().toUpperCase(),
          providerName: providerName.trim(),
          departmentCode: departmentCode.trim().toUpperCase() || 'OPD',
          appointmentTime,
          roomLabel: roomLabel.trim(),
          visitType,
          chiefComplaint: chiefComplaint.trim(),
          esiLevel: visitType === 'EMERGENCY_TRIAGE' ? 2 : 3,
          status: 'SCHEDULED',
        }),
      });
      if (res.ok) {
        onToast(`Booked ${patientName.trim()} at ${appointmentTime} with ${providerName}.`);
        setShowBooking(false);
        setPatientName('');
        setPatientMrn('');
        setChiefComplaint('');
        await loadSchedule();
      } else {
        onToast('Unable to save appointment.');
      }
    } finally {
      setSaving(false);
    }
  };

  const openQuickBookAtSlot = (slot: string) => {
    setAppointmentTime(slot);
    if (selectedDoctor !== 'ALL') setProviderName(selectedDoctor);
    setShowBooking(true);
  };

  return (
    <div className="space-y-5">
      <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3">
        <div>
          <h1 className="text-xl font-bold text-navy flex items-center gap-2">
            <CalendarDays className="w-5 h-5 text-teal-clinical" />
            Doctor Schedule &amp; Outpatient Calendar
          </h1>
          <p className="text-xs text-slate-500 mt-0.5">
            Book clinic slots, manage check-ins and consultations, and send one-click appointment reminders.
          </p>
        </div>
        <div className="flex items-center gap-2">
          <button
            type="button"
            onClick={() => void loadSchedule()}
            className="inline-flex items-center gap-1.5 px-3 py-2 text-xs font-semibold text-navy bg-white border border-slate-200 rounded-md hover:bg-slate-50 cursor-pointer"
          >
            <RefreshCw className={`w-3.5 h-3.5 ${loading ? 'animate-spin' : ''}`} />
            Refresh
          </button>
          <button
            type="button"
            onClick={() => setShowBooking((v) => !v)}
            className="inline-flex items-center gap-1.5 px-3 py-2 text-xs font-semibold text-white bg-navy hover:bg-navy-hover rounded-md cursor-pointer"
          >
            <Plus className="w-3.5 h-3.5" />
            Book Slot
          </button>
        </div>
      </div>

      {/* KPI Strip */}
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-3">
        <div className="bg-white border border-slate-200 rounded-md p-3.5">
          <div className="text-[11px] font-semibold uppercase tracking-wide text-slate-500">Booked</div>
          <div className="mt-1 text-2xl font-bold text-navy font-mono tabular-nums">{stats.booked}</div>
        </div>
        <div className="bg-white border border-slate-200 rounded-md p-3.5">
          <div className="text-[11px] font-semibold uppercase tracking-wide text-amber-700">Checked In / Triaged</div>
          <div className="mt-1 text-2xl font-bold text-amber-700 font-mono tabular-nums">{stats.checkedIn}</div>
        </div>
        <div className="bg-white border border-slate-200 rounded-md p-3.5">
          <div className="text-[11px] font-semibold uppercase tracking-wide text-sky-700">In Consult</div>
          <div className="mt-1 text-2xl font-bold text-sky-700 font-mono tabular-nums">{stats.inConsult}</div>
        </div>
        <div className="bg-white border border-slate-200 rounded-md p-3.5">
          <div className="text-[11px] font-semibold uppercase tracking-wide text-emerald-700">Completed</div>
          <div className="mt-1 text-2xl font-bold text-emerald-700 font-mono tabular-nums">{stats.completed}</div>
        </div>
      </div>

      {/* Filter Toolbar */}
      <div className="bg-white border border-slate-200 rounded-md p-3 flex flex-col md:flex-row md:items-center justify-between gap-3">
        <div className="flex flex-wrap items-center gap-1.5">
          <button
            type="button"
            onClick={() => setSelectedDoctor('ALL')}
            className={`px-2.5 py-1.5 text-xs font-semibold rounded-md border cursor-pointer ${
              selectedDoctor === 'ALL'
                ? 'bg-navy text-white border-navy'
                : 'bg-white text-slate-600 border-slate-200 hover:bg-slate-50'
            }`}
          >
            All Doctors
          </button>
          {doctors.map((doc) => (
            <button
              key={doc}
              type="button"
              onClick={() => setSelectedDoctor(doc)}
              className={`px-2.5 py-1.5 text-xs font-semibold rounded-md border cursor-pointer ${
                selectedDoctor === doc
                  ? 'bg-navy text-white border-navy'
                  : 'bg-white text-slate-600 border-slate-200 hover:bg-slate-50'
              }`}
            >
              {doc}
            </button>
          ))}
        </div>

        <div className="inline-flex bg-slate-100 p-0.5 rounded-md w-fit shrink-0">
          <button
            type="button"
            onClick={() => setViewMode('TIMELINE')}
            className={`px-3 py-1.5 text-xs font-semibold rounded-md cursor-pointer ${
              viewMode === 'TIMELINE' ? 'bg-white text-navy shadow-xs' : 'text-slate-600'
            }`}
          >
            Timeline Slots
          </button>
          <button
            type="button"
            onClick={() => setViewMode('QUEUE')}
            className={`px-3 py-1.5 text-xs font-semibold rounded-md cursor-pointer ${
              viewMode === 'QUEUE' ? 'bg-white text-navy shadow-xs' : 'text-slate-600'
            }`}
          >
            Clinic Queue ({filtered.length})
          </button>
        </div>
      </div>

      {/* Quick Booking Drawer */}
      {showBooking && (
        <form onSubmit={(e) => void handleBook(e)} className="bg-white border border-slate-200 rounded-md p-4 space-y-3">
          <div className="flex items-center justify-between">
            <h2 className="text-sm font-bold text-navy">Quick Appointment Booking</h2>
            <button
              type="button"
              onClick={() => setShowBooking(false)}
              className="p-1 text-slate-400 hover:text-navy cursor-pointer"
              aria-label="Close"
            >
              <X className="w-4 h-4" />
            </button>
          </div>
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3">
            <input
              required
              placeholder="Patient full name *"
              value={patientName}
              onChange={(e) => setPatientName(e.target.value)}
              className="px-3 py-2 text-xs border border-slate-200 rounded-md"
            />
            <input
              placeholder="Patient MRN (optional)"
              value={patientMrn}
              onChange={(e) => setPatientMrn(e.target.value)}
              className="px-3 py-2 text-xs border border-slate-200 rounded-md font-mono"
            />
            <select
              value={providerName}
              onChange={(e) => setProviderName(e.target.value)}
              className="px-3 py-2 text-xs border border-slate-200 rounded-md bg-white"
            >
              {doctors.map((d) => (
                <option key={d} value={d}>
                  {d}
                </option>
              ))}
            </select>
            <select
              value={appointmentTime}
              onChange={(e) => setAppointmentTime(e.target.value)}
              className="px-3 py-2 text-xs border border-slate-200 rounded-md bg-white font-mono"
            >
              {TIME_SLOTS.map((s) => (
                <option key={s} value={s}>
                  {s}
                </option>
              ))}
            </select>
            <input
              placeholder="Clinic / Dept (OPD, OBG, PED)"
              value={departmentCode}
              onChange={(e) => setDepartmentCode(e.target.value)}
              className="px-3 py-2 text-xs border border-slate-200 rounded-md"
            />
            <input
              placeholder="Room (e.g. Consult 1)"
              value={roomLabel}
              onChange={(e) => setRoomLabel(e.target.value)}
              className="px-3 py-2 text-xs border border-slate-200 rounded-md"
            />
            <select
              value={visitType}
              onChange={(e) => setVisitType(e.target.value as OutpatientTriageEntry['visitType'])}
              className="px-3 py-2 text-xs border border-slate-200 rounded-md bg-white"
            >
              <option value="OUTPATIENT">Outpatient Visit</option>
              <option value="FOLLOW_UP">Follow-Up</option>
              <option value="PROCEDURE">Procedure</option>
              <option value="EMERGENCY_TRIAGE">Emergency Triage</option>
            </select>
            <input
              placeholder="Reason for visit"
              value={chiefComplaint}
              onChange={(e) => setChiefComplaint(e.target.value)}
              className="px-3 py-2 text-xs border border-slate-200 rounded-md"
            />
          </div>
          <div className="flex justify-end gap-2">
            <button
              type="button"
              onClick={() => setShowBooking(false)}
              className="px-3 py-1.5 text-xs font-semibold text-slate-600 border border-slate-200 rounded-md cursor-pointer"
            >
              Cancel
            </button>
            <button
              type="submit"
              disabled={saving}
              className="px-4 py-1.5 text-xs font-semibold text-white bg-navy hover:bg-navy-hover rounded-md cursor-pointer disabled:opacity-50"
            >
              Confirm Booking
            </button>
          </div>
        </form>
      )}

      {/* Body */}
      {viewMode === 'TIMELINE' ? (
        <div className="bg-white border border-slate-200 rounded-md divide-y divide-slate-100">
          {TIME_SLOTS.map((slot) => {
            const slotItems = filtered.filter((e) => (e.appointmentTime || '').startsWith(slot));
            return (
              <div key={slot} className="p-3.5 flex flex-col sm:flex-row gap-3 sm:items-start">
                <div className="w-20 shrink-0 flex items-center gap-1.5 text-xs font-mono font-bold text-navy pt-1">
                  <Clock className="w-3.5 h-3.5 text-slate-400" />
                  {slot}
                </div>
                <div className="flex-1 space-y-2">
                  {slotItems.length === 0 ? (
                    <button
                      type="button"
                      onClick={() => openQuickBookAtSlot(slot)}
                      className="text-xs text-slate-400 hover:text-navy hover:bg-slate-50 border border-dashed border-slate-200 rounded-md px-3 py-2 w-full text-left cursor-pointer transition-colors"
                    >
                      + Open slot — click to book {slot}
                    </button>
                  ) : (
                    slotItems.map((entry) => (
                      <ScheduleRow
                        key={entry.id}
                        entry={entry}
                        busy={busyId === entry.id}
                        onUpdateStatus={updateStatus}
                        onOpenMessaging={onOpenMessaging}
                        onOpenPatientChart={onOpenPatientChart}
                      />
                    ))
                  )}
                </div>
              </div>
            );
          })}
        </div>
      ) : (
        <div className="space-y-2.5">
          {!loading && filtered.length === 0 && (
            <div className="bg-white border border-slate-200 rounded-md p-8 text-center text-sm text-slate-500">
              No appointments booked for this filter.
            </div>
          )}
          {filtered.map((entry) => (
            <div key={entry.id} className="bg-white border border-slate-200 rounded-md p-3.5">
              <ScheduleRow
                entry={entry}
                busy={busyId === entry.id}
                showTime
                onUpdateStatus={updateStatus}
                onOpenMessaging={onOpenMessaging}
                onOpenPatientChart={onOpenPatientChart}
              />
            </div>
          ))}
        </div>
      )}
    </div>
  );
}

function ScheduleRow({
  entry,
  busy,
  showTime,
  onUpdateStatus,
  onOpenMessaging,
  onOpenPatientChart,
}: {
  entry: OutpatientTriageEntry;
  busy: boolean;
  showTime?: boolean;
  onUpdateStatus: (entry: OutpatientTriageEntry, status: AppointmentTriageStatus) => Promise<void>;
  onOpenMessaging?: (prefill: MessagingPrefillPayload) => void;
  onOpenPatientChart?: (mrn: string) => void;
}) {
  return (
    <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-2.5 bg-slate-50/70 border border-slate-200 rounded-md p-3">
      <div className="space-y-1 min-w-0">
        <div className="flex flex-wrap items-center gap-2">
          {showTime && (
            <span className="text-xs font-mono font-bold text-navy">{entry.appointmentTime || 'Walk-in'}</span>
          )}
          <button
            type="button"
            onClick={() => entry.patientMrn && onOpenPatientChart?.(entry.patientMrn)}
            className={`text-sm font-bold text-navy ${entry.patientMrn ? 'hover:underline cursor-pointer' : ''}`}
          >
            {entry.patientName}
          </button>
          {entry.patientMrn && <span className="text-[11px] font-mono text-slate-500">{entry.patientMrn}</span>}
          <span className={`text-[10px] font-bold uppercase px-1.5 py-0.5 rounded ${STATUS_BADGE[entry.status]}`}>
            {entry.status.replace('_', ' ')}
          </span>
          {entry.esiLevel <= 2 && (
            <span className="text-[10px] font-bold uppercase px-1.5 py-0.5 rounded bg-red-600 text-white">
              ESI-{entry.esiLevel}
            </span>
          )}
        </div>
        <div className="flex flex-wrap items-center gap-x-3 gap-y-0.5 text-xs text-slate-600">
          <span className="inline-flex items-center gap-1 font-medium text-navy">
            <Stethoscope className="w-3 h-3 text-teal-clinical" />
            {entry.providerName || 'Unassigned'}
          </span>
          <span>
            {entry.departmentCode} {entry.roomLabel ? `· ${entry.roomLabel}` : ''}
          </span>
          {entry.chiefComplaint && <span className="text-slate-500 truncate max-w-sm">{entry.chiefComplaint}</span>}
        </div>
      </div>

      <div className="flex flex-wrap items-center gap-1.5 shrink-0">
        {entry.status === 'SCHEDULED' && (
          <button
            type="button"
            disabled={busy}
            onClick={() => void onUpdateStatus(entry, 'CHECKED_IN')}
            className="px-2.5 py-1.5 text-xs font-semibold text-navy bg-white border border-slate-200 hover:bg-slate-100 rounded-md cursor-pointer disabled:opacity-50"
          >
            Check In
          </button>
        )}
        {(entry.status === 'CHECKED_IN' || entry.status === 'TRIAGED') && (
          <button
            type="button"
            disabled={busy}
            onClick={() => void onUpdateStatus(entry, 'IN_CONSULT')}
            className="px-2.5 py-1.5 text-xs font-semibold text-white bg-navy hover:bg-navy-hover rounded-md cursor-pointer disabled:opacity-50"
          >
            Start Consult
          </button>
        )}
        {entry.status === 'IN_CONSULT' && (
          <button
            type="button"
            disabled={busy}
            onClick={() => void onUpdateStatus(entry, 'COMPLETED')}
            className="inline-flex items-center gap-1 px-2.5 py-1.5 text-xs font-semibold text-white bg-emerald-700 hover:bg-emerald-800 rounded-md cursor-pointer disabled:opacity-50"
          >
            <CheckCircle2 className="w-3.5 h-3.5" />
            Complete Visit
          </button>
        )}
        {onOpenMessaging && entry.status !== 'COMPLETED' && (
          <button
            type="button"
            onClick={() =>
              onOpenMessaging({
                patientName: entry.patientName,
                patientMrn: entry.patientMrn,
                templateKind: 'APPOINTMENT_REMINDER',
                presetMessage: `Reminder: ${entry.patientName}, your ${entry.departmentCode} appointment with ${entry.providerName || 'your clinician'} is scheduled for ${entry.appointmentTime || 'today'}${entry.roomLabel ? ` in ${entry.roomLabel}` : ''}.`,
              })
            }
            className="inline-flex items-center gap-1 px-2.5 py-1.5 text-xs font-semibold text-teal-clinical bg-white border border-slate-200 hover:bg-slate-100 rounded-md cursor-pointer"
          >
            <MessageSquare className="w-3.5 h-3.5" />
            Remind
          </button>
        )}
      </div>
    </div>
  );
}
