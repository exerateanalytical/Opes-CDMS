import {useCallback, useEffect, useState} from 'react';
import {CalendarClock, CheckCircle2, Copy, MessageSquare, Plus, Printer, QrCode, Send, Trash2} from 'lucide-react';
import {authFetch} from '../lib/firebase.ts';
import {ClinicalQrCode} from './ClinicalQrCode.tsx';
import type {PatientRecord} from '../shared/types.ts';

interface RecallItem {
  id: number;
  patientMrn: string;
  patientName: string;
  phone: string;
  program: 'ANC' | 'IMMUNIZATION' | 'POSTNATAL' | 'DISCHARGE_FOLLOWUP' | 'CHRONIC';
  visitLabel: string;
  dueDate: string;
  status: string;
  computedStatus: string;
  channelPref: 'SMS' | 'WHATSAPP' | 'PHONE';
  notes: string;
}

interface DischargePacketData {
  generatedAt: string;
  patient: {
    mrn: string;
    fullName: string;
    dateOfBirth: string;
    sex: string;
    phone: string;
    bloodGroup: string;
    allergies: string;
  };
  medications: Array<{medication: string; dose: string; route: string; frequency: string; status: string}>;
  recentDiagnostics: Array<{orderNumber: string; testName: string; status: string; resultSummary: string; isCritical: boolean}>;
  billing: {balanceDue: number; currency: string};
  suggestedFollowUpDate: string;
  checklistEn: string[];
  checklistFr: string[];
}

interface DischargeRecallHubPanelProps {
  patients: PatientRecord[];
  onToast: (msg: string) => void;
}

const TEMPLATES = [
  {
    id: 'APPT_EN_FR',
    label: 'Appointment Reminder (EN/FR)',
    build: (name: string, date: string) =>
      `Hello ${name}, reminder of your hospital appointment on ${date}. Please arrive 15 min early. / Bonjour ${name}, rappel de votre rendez-vous medical le ${date}. Merci d'arriver 15 min avant.`,
  },
  {
    id: 'LAB_READY',
    label: 'Lab Results Ready (EN/FR)',
    build: (name: string) =>
      `Hello ${name}, your laboratory results are ready at the clinic reception or patient portal. / Bonjour ${name}, vos resultats de laboratoire sont prets a l'accueil ou sur le portail.`,
  },
  {
    id: 'ANC_OVERDUE',
    label: 'Overdue ANC / Immunization (EN/FR)',
    build: (name: string, date: string) =>
      `Hello ${name}, your ANC / vaccination follow-up was due on ${date}. Please contact us to reschedule. / Bonjour ${name}, votre visite CPN / vaccination etait prevue le ${date}. Contactez-nous pour reprogrammer.`,
  },
];

export function DischargeRecallHubPanel({patients, onToast}: DischargeRecallHubPanelProps) {
  const [subTab, setSubTab] = useState<'recalls' | 'discharge' | 'templates'>('recalls');
  const [recalls, setRecalls] = useState<RecallItem[]>([]);
  const [counts, setCounts] = useState({total: 0, overdue: 0, due: 0, reminded: 0, completed: 0});
  const [programFilter, setProgramFilter] = useState('ALL');

  // New recall form
  const [recName, setRecName] = useState('');
  const [recMrn, setRecMrn] = useState('');
  const [recPhone, setRecPhone] = useState('');
  const [recProgram, setRecProgram] = useState<RecallItem['program']>('ANC');
  const [recLabel, setRecLabel] = useState('ANC Visit 2 / CPN 2');
  const [recDue, setRecDue] = useState(new Date(Date.now() + 7 * 86400_000).toISOString().slice(0, 10));

  // Discharge packet state
  const [discMrn, setDiscMrn] = useState('');
  const [packet, setPacket] = useState<DischargePacketData | null>(null);
  const [loadingPacket, setLoadingPacket] = useState(false);
  const [followUpDate, setFollowUpDate] = useState(new Date(Date.now() + 7 * 86400_000).toISOString().slice(0, 10));

  // Template preview
  const [selectedTpl, setSelectedTpl] = useState(TEMPLATES[0]!.id);
  const [tplPatientName, setTplPatientName] = useState('');
  const [tplDate, setTplDate] = useState(new Date().toISOString().slice(0, 10));

  const intakeUrl = `${typeof window !== 'undefined' ? window.location.origin : 'https://opescdms.com'}/intake`;

  const loadRecalls = useCallback(async () => {
    const qs = programFilter !== 'ALL' ? `?program=${encodeURIComponent(programFilter)}` : '';
    const res = await authFetch(`/api/v1/recalls${qs}`);
    if (!res.ok) return;
    const data = (await res.json()) as {recalls: RecallItem[]; counts: typeof counts};
    setRecalls(data.recalls || []);
    if (data.counts) setCounts(data.counts);
  }, [programFilter]);

  useEffect(() => {
    void loadRecalls();
  }, [loadRecalls]);

  const handleCreateRecall = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!recName.trim() || !recLabel.trim()) {
      onToast('Enter patient name and visit description.');
      return;
    }
    const res = await authFetch('/api/v1/recalls', {
      method: 'POST',
      body: JSON.stringify({
        patientName: recName.trim(),
        patientMrn: recMrn.trim(),
        phone: recPhone.trim(),
        program: recProgram,
        visitLabel: recLabel.trim(),
        dueDate: recDue,
        channelPref: 'WHATSAPP',
      }),
    });
    if (!res.ok) {
      onToast('Unable to save recall entry.');
      return;
    }
    setRecName('');
    setRecMrn('');
    setRecPhone('');
    onToast('Recall visit scheduled in tracker.');
    await loadRecalls();
  };

  const handleRecallAction = async (item: RecallItem, action: 'REMINDED' | 'COMPLETED') => {
    const msg = TEMPLATES[2]!.build(item.patientName, item.dueDate);
    const res = await authFetch(`/api/v1/recalls/${item.id}`, {
      method: 'PATCH',
      body: JSON.stringify({
        status: action,
        logReminder: action === 'REMINDED',
        messageBody: action === 'REMINDED' ? msg : undefined,
      }),
    });
    if (res.ok) {
      if (action === 'REMINDED') {
        navigator.clipboard?.writeText(msg).catch(() => {});
        onToast(`Reminder logged & bilingual text copied for ${item.patientName}.`);
      } else {
        onToast(`Recall marked completed for ${item.patientName}.`);
      }
      await loadRecalls();
    }
  };

  const handleDeleteRecall = async (id: number) => {
    const res = await authFetch(`/api/v1/recalls/${id}`, {method: 'DELETE'});
    if (res.ok) {
      await loadRecalls();
    }
  };

  const loadDischargePacket = async (mrn: string) => {
    setDiscMrn(mrn);
    if (!mrn) {
      setPacket(null);
      return;
    }
    setLoadingPacket(true);
    try {
      const res = await authFetch(`/api/v1/patients/${encodeURIComponent(mrn)}/discharge-packet`);
      if (!res.ok) {
        onToast('Unable to compile discharge packet.');
        setPacket(null);
        return;
      }
      const data = (await res.json()) as DischargePacketData;
      setPacket(data);
      setFollowUpDate(data.suggestedFollowUpDate);
    } finally {
      setLoadingPacket(false);
    }
  };

  const handleSendDischarge = async (channel: 'SMS' | 'WHATSAPP' | 'PRINT') => {
    if (!packet) return;
    const messageText = `Discharge Summary / Sortie: ${packet.patient.fullName} (${packet.patient.mrn}). Follow-up / Suivi: ${followUpDate}. Active meds: ${packet.medications.length}. Bring this packet to your visit.`;
    const res = await authFetch(`/api/v1/patients/${encodeURIComponent(packet.patient.mrn)}/discharge-packet/send`, {
      method: 'POST',
      body: JSON.stringify({
        channel,
        phone: packet.patient.phone,
        followUpDate,
        followUpLabel: 'Post-Discharge Review / Controle post-sortie',
        messageText,
      }),
    });
    if (res.ok) {
      if (channel === 'PRINT') {
        window.print();
      } else {
        navigator.clipboard?.writeText(messageText).catch(() => {});
      }
      onToast(
        channel === 'PRINT'
          ? 'Discharge packet ready to print & follow-up recall created.'
          : `${channel} discharge message logged, copied & follow-up recall created.`,
      );
      await loadRecalls();
    }
  };

  const activeTplObj = TEMPLATES.find((t) => t.id === selectedTpl) || TEMPLATES[0]!;
  const renderedTpl = activeTplObj.build(tplPatientName.trim() || 'Patient', tplDate);

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center gap-2 border-b border-slate-200 pb-2">
        {[
          {id: 'recalls' as const, label: `ANC & Immunization Recalls (${counts.overdue} overdue)`, icon: CalendarClock},
          {id: 'discharge' as const, label: 'Bilingual EN/FR Discharge Packet', icon: Printer},
          {id: 'templates' as const, label: 'SMS/WhatsApp & QR Pre-Visit Intake', icon: QrCode},
        ].map((t) => {
          const Icon = t.icon;
          return (
            <button
              key={t.id}
              type="button"
              onClick={() => setSubTab(t.id)}
              className={`inline-flex items-center gap-1.5 h-8 px-3 rounded-md text-xs font-semibold cursor-pointer ${
                subTab === t.id ? 'bg-navy text-white' : 'bg-white border border-slate-200 text-slate-700 hover:bg-slate-50'
              }`}
            >
              <Icon className="w-3.5 h-3.5" />
              {t.label}
            </button>
          );
        })}
      </div>

      {/* ── SUB-TAB 1: AUTOMATED RECALL TRACKER ── */}
      {subTab === 'recalls' && (
        <div className="space-y-4">
          <div className="grid grid-cols-2 sm:grid-cols-4 border border-slate-200 rounded-md bg-white divide-y sm:divide-y-0 sm:divide-x divide-slate-200">
            <div className="p-3.5">
              <div className="text-[11px] font-semibold uppercase text-slate-500">Overdue</div>
              <div className="mt-1 text-xl font-bold font-mono text-red-700">{counts.overdue}</div>
            </div>
            <div className="p-3.5">
              <div className="text-[11px] font-semibold uppercase text-slate-500">Due Soon</div>
              <div className="mt-1 text-xl font-bold font-mono text-amber-700">{counts.due}</div>
            </div>
            <div className="p-3.5">
              <div className="text-[11px] font-semibold uppercase text-slate-500">Reminded</div>
              <div className="mt-1 text-xl font-bold font-mono text-navy">{counts.reminded}</div>
            </div>
            <div className="p-3.5">
              <div className="text-[11px] font-semibold uppercase text-slate-500">Completed</div>
              <div className="mt-1 text-xl font-bold font-mono text-emerald-700">{counts.completed}</div>
            </div>
          </div>

          <form onSubmit={handleCreateRecall} className="bg-white border border-slate-200 rounded-md p-4 grid grid-cols-1 sm:grid-cols-6 gap-2.5 text-xs">
            <input
              type="text"
              required
              placeholder="Patient full name"
              value={recName}
              onChange={(e) => setRecName(e.target.value)}
              className="h-9 rounded-md border border-slate-300 px-2.5"
            />
            <input
              type="text"
              placeholder="MRN (optional)"
              value={recMrn}
              onChange={(e) => setRecMrn(e.target.value)}
              className="h-9 rounded-md border border-slate-300 px-2.5 font-mono"
            />
            <input
              type="text"
              placeholder="Phone (+237...)"
              value={recPhone}
              onChange={(e) => setRecPhone(e.target.value)}
              className="h-9 rounded-md border border-slate-300 px-2.5"
            />
            <select
              value={recProgram}
              onChange={(e) => setRecProgram(e.target.value as RecallItem['program'])}
              className="h-9 rounded-md border border-slate-300 px-2.5 bg-white"
            >
              <option value="ANC">ANC / CPN</option>
              <option value="IMMUNIZATION">Immunization / PEV</option>
              <option value="POSTNATAL">Postnatal / Post-partum</option>
              <option value="DISCHARGE_FOLLOWUP">Discharge Follow-Up</option>
              <option value="CHRONIC">Chronic Care</option>
            </select>
            <input
              type="date"
              value={recDue}
              onChange={(e) => setRecDue(e.target.value)}
              className="h-9 rounded-md border border-slate-300 px-2.5 font-mono"
            />
            <button
              type="submit"
              className="h-9 rounded-md bg-navy text-white font-semibold inline-flex items-center justify-center gap-1.5 hover:bg-navy-hover cursor-pointer"
            >
              <Plus className="w-3.5 h-3.5" />
              Add Recall
            </button>
            <input
              type="text"
              required
              placeholder="Visit milestone (e.g. Penta-2 Vaccine, ANC 28 wks, BP check)"
              value={recLabel}
              onChange={(e) => setRecLabel(e.target.value)}
              className="h-8 rounded-md border border-slate-200 px-2.5 sm:col-span-6 bg-slate-50"
            />
          </form>

          <div className="bg-white border border-slate-200 rounded-md overflow-hidden">
            <div className="px-4 py-2.5 border-b border-slate-200 flex items-center justify-between gap-2">
              <span className="text-xs font-semibold uppercase tracking-wide text-navy">
                Scheduled Follow-Up &amp; Overdue Recalls
              </span>
              <select
                value={programFilter}
                onChange={(e) => setProgramFilter(e.target.value)}
                className="h-7 rounded-md border border-slate-300 px-2 text-[11px] bg-white"
              >
                <option value="ALL">All Programs</option>
                <option value="ANC">ANC</option>
                <option value="IMMUNIZATION">Immunization</option>
                <option value="POSTNATAL">Postnatal</option>
                <option value="DISCHARGE_FOLLOWUP">Discharge Follow-Up</option>
                <option value="CHRONIC">Chronic</option>
              </select>
            </div>
            {recalls.length === 0 ? (
              <div className="p-6 text-center text-xs text-slate-500">No recalls scheduled yet.</div>
            ) : (
              <div className="overflow-x-auto">
                <table className="w-full text-xs">
                  <thead className="bg-slate-50 border-b border-slate-200 text-slate-600">
                    <tr>
                      <th className="text-left px-3 py-2 font-semibold">Patient</th>
                      <th className="text-left px-3 py-2 font-semibold">Program / Visit</th>
                      <th className="text-left px-3 py-2 font-semibold">Due Date</th>
                      <th className="text-left px-3 py-2 font-semibold">Status</th>
                      <th className="text-right px-3 py-2 font-semibold">Actions</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100">
                    {recalls.map((r) => (
                      <tr key={r.id}>
                        <td className="px-3 py-2">
                          <div className="font-semibold text-navy">{r.patientName}</div>
                          <div className="text-[10px] font-mono text-slate-500">
                            {r.patientMrn || 'NO-MRN'} {r.phone ? `· ${r.phone}` : ''}
                          </div>
                        </td>
                        <td className="px-3 py-2">
                          <div className="font-semibold text-slate-800">{r.visitLabel}</div>
                          <div className="text-[10px] text-slate-500">{r.program}</div>
                        </td>
                        <td className="px-3 py-2 font-mono">{r.dueDate}</td>
                        <td className="px-3 py-2 font-semibold">
                          <span
                            className={
                              r.computedStatus === 'OVERDUE'
                                ? 'text-red-700'
                                : r.computedStatus === 'COMPLETED'
                                  ? 'text-emerald-700'
                                  : r.computedStatus === 'REMINDED'
                                    ? 'text-navy'
                                    : 'text-amber-700'
                            }
                          >
                            {r.computedStatus}
                          </span>
                        </td>
                        <td className="px-3 py-2 text-right whitespace-nowrap">
                          {r.computedStatus !== 'COMPLETED' && (
                            <>
                              <button
                                type="button"
                                onClick={() => void handleRecallAction(r, 'REMINDED')}
                                className="h-7 px-2 mr-1 rounded-md border border-slate-300 bg-white text-[11px] font-semibold text-navy hover:bg-slate-50 inline-flex items-center gap-1 cursor-pointer"
                              >
                                <Send className="w-3 h-3" />
                                Remind
                              </button>
                              <button
                                type="button"
                                onClick={() => void handleRecallAction(r, 'COMPLETED')}
                                className="h-7 px-2 mr-1 rounded-md bg-emerald-700 text-white text-[11px] font-semibold inline-flex items-center gap-1 cursor-pointer"
                              >
                                <CheckCircle2 className="w-3 h-3" />
                                Done
                              </button>
                            </>
                          )}
                          <button
                            type="button"
                            onClick={() => void handleDeleteRecall(r.id)}
                            className="text-slate-400 hover:text-red-700 cursor-pointer align-middle"
                          >
                            <Trash2 className="w-3.5 h-3.5 inline" />
                          </button>
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}
          </div>
        </div>
      )}

      {/* ── SUB-TAB 2: BILINGUAL EN/FR DISCHARGE PACKET ── */}
      {subTab === 'discharge' && (
        <div className="space-y-4">
          <div className="bg-white border border-slate-200 rounded-md p-4 flex flex-wrap items-center justify-between gap-3">
            <select
              value={discMrn}
              onChange={(e) => void loadDischargePacket(e.target.value)}
              className="h-9 rounded-md border border-slate-300 px-3 text-xs bg-white min-w-[260px]"
            >
              <option value="">Select patient to compile EN/FR discharge packet...</option>
              {patients.map((p) => (
                <option key={p.mrn} value={p.mrn}>
                  {p.fullName} ({p.mrn})
                </option>
              ))}
            </select>
            {packet && (
              <div className="flex flex-wrap items-center gap-2">
                <input
                  type="date"
                  value={followUpDate}
                  onChange={(e) => setFollowUpDate(e.target.value)}
                  className="h-9 rounded-md border border-slate-300 px-2.5 text-xs font-mono"
                />
                <button
                  type="button"
                  onClick={() => void handleSendDischarge('WHATSAPP')}
                  className="h-9 px-3 rounded-md border border-slate-300 bg-white text-xs font-semibold text-navy inline-flex items-center gap-1.5 cursor-pointer"
                >
                  <MessageSquare className="w-3.5 h-3.5" />
                  Log WhatsApp
                </button>
                <button
                  type="button"
                  onClick={() => void handleSendDischarge('PRINT')}
                  className="h-9 px-3 rounded-md bg-navy text-white text-xs font-semibold inline-flex items-center gap-1.5 cursor-pointer"
                >
                  <Printer className="w-3.5 h-3.5" />
                  Print &amp; Schedule Follow-Up
                </button>
              </div>
            )}
          </div>

          {loadingPacket && <div className="text-xs text-slate-500 p-4">Compiling discharge summary...</div>}
          {packet && (
            <div className="bg-white border border-slate-200 rounded-md p-6 space-y-5">
              <div className="border-b border-slate-200 pb-3 flex flex-wrap items-start justify-between gap-3">
                <div>
                  <h3 className="font-display text-lg font-bold text-navy">
                    Patient Discharge Summary / Fiche de Sortie du Patient
                  </h3>
                  <div className="text-xs text-slate-600 mt-1">
                    <strong>{packet.patient.fullName}</strong> ({packet.patient.mrn}) &middot; DOB:{' '}
                    {packet.patient.dateOfBirth || '—'} &middot; Blood Group: {packet.patient.bloodGroup || '—'} &middot;
                    Allergies: <span className="text-red-700 font-semibold">{packet.patient.allergies || 'NKDA'}</span>
                  </div>
                </div>
                <div className="text-right text-xs font-mono">
                  <div className="text-slate-500">Balance Due / Solde</div>
                  <div className="font-bold text-navy">
                    {packet.billing.balanceDue.toLocaleString()} {packet.billing.currency}
                  </div>
                </div>
              </div>

              <div className="grid grid-cols-1 md:grid-cols-2 gap-4 text-xs">
                <div className="border border-slate-200 rounded-md p-3.5">
                  <div className="font-bold uppercase tracking-wide text-navy mb-2">
                    Home Care Checklist (English)
                  </div>
                  <ul className="space-y-1.5 list-disc pl-4 text-slate-700">
                    {packet.checklistEn.map((line) => (
                      <li key={line}>{line}</li>
                    ))}
                  </ul>
                </div>
                <div className="border border-slate-200 rounded-md p-3.5">
                  <div className="font-bold uppercase tracking-wide text-navy mb-2">
                    Consignes de Sortie (Francais)
                  </div>
                  <ul className="space-y-1.5 list-disc pl-4 text-slate-700">
                    {packet.checklistFr.map((line) => (
                      <li key={line}>{line}</li>
                    ))}
                  </ul>
                </div>
              </div>

              <div className="grid grid-cols-1 md:grid-cols-2 gap-4 text-xs">
                <div className="border border-slate-200 rounded-md p-3.5">
                  <div className="font-bold uppercase tracking-wide text-navy mb-2">
                    Discharge Medications ({packet.medications.length})
                  </div>
                  {packet.medications.length === 0 ? (
                    <div className="text-slate-500">No active eMAR medications.</div>
                  ) : (
                    <ul className="divide-y divide-slate-100">
                      {packet.medications.slice(0, 8).map((m, i) => (
                        <li key={i} className="py-1.5 flex justify-between gap-2">
                          <span className="font-semibold text-slate-800">{m.medication}</span>
                          <span className="font-mono text-slate-600">{m.dose} {m.route} {m.frequency}</span>
                        </li>
                      ))}
                    </ul>
                  )}
                </div>
                <div className="border border-slate-200 rounded-md p-3.5">
                  <div className="font-bold uppercase tracking-wide text-navy mb-2">
                    Recent Lab / Imaging ({packet.recentDiagnostics.length})
                  </div>
                  {packet.recentDiagnostics.length === 0 ? (
                    <div className="text-slate-500">No recent diagnostic orders.</div>
                  ) : (
                    <ul className="divide-y divide-slate-100">
                      {packet.recentDiagnostics.slice(0, 6).map((d) => (
                        <li key={d.orderNumber} className="py-1.5">
                          <div className="font-semibold text-slate-800">{d.testName}</div>
                          <div className="text-[11px] text-slate-600">{d.resultSummary || d.status}</div>
                        </li>
                      ))}
                    </ul>
                  )}
                </div>
              </div>
            </div>
          )}
        </div>
      )}

      {/* ── SUB-TAB 3: SMS/WHATSAPP TEMPLATES & SELF-SERVICE QR INTAKE ── */}
      {subTab === 'templates' && (
        <div className="grid grid-cols-1 lg:grid-cols-3 gap-4">
          <div className="lg:col-span-2 bg-white border border-slate-200 rounded-md p-5 space-y-3 text-xs">
            <h3 className="text-sm font-bold text-navy">
              Bilingual SMS &amp; WhatsApp Message Templates
            </h3>
            <div className="grid grid-cols-1 sm:grid-cols-3 gap-2.5">
              <select
                value={selectedTpl}
                onChange={(e) => setSelectedTpl(e.target.value)}
                className="h-9 rounded-md border border-slate-300 px-2.5 bg-white"
              >
                {TEMPLATES.map((t) => (
                  <option key={t.id} value={t.id}>{t.label}</option>
                ))}
              </select>
              <input
                type="text"
                placeholder="Patient name"
                value={tplPatientName}
                onChange={(e) => setTplPatientName(e.target.value)}
                className="h-9 rounded-md border border-slate-300 px-2.5"
              />
              <input
                type="date"
                value={tplDate}
                onChange={(e) => setTplDate(e.target.value)}
                className="h-9 rounded-md border border-slate-300 px-2.5 font-mono"
              />
            </div>
            <textarea
              readOnly
              rows={4}
              value={renderedTpl}
              className="w-full rounded-md border border-slate-200 bg-slate-50 p-3 text-xs text-slate-800"
            />
            <button
              type="button"
              onClick={() => {
                navigator.clipboard?.writeText(renderedTpl).catch(() => {});
                onToast('Bilingual message template copied to clipboard.');
              }}
              className="h-9 px-3.5 rounded-md bg-navy text-white text-xs font-semibold inline-flex items-center gap-1.5 cursor-pointer"
            >
              <Copy className="w-3.5 h-3.5" />
              Copy Ready-to-Send Message
            </button>
          </div>

          <div className="bg-white border border-slate-200 rounded-md p-5 flex flex-col items-center text-center text-xs">
            <div className="font-bold text-navy uppercase tracking-wide">
              Patient Pre-Visit QR Intake
            </div>
            <p className="text-slate-600 mt-1">Display at reception or print on appointment cards.</p>
            <div className="my-3 p-2.5 border border-slate-200 rounded-md">
              <ClinicalQrCode value={intakeUrl} size={132} />
            </div>
            <div className="text-[10px] font-mono text-slate-600 break-all">{intakeUrl}</div>
            <button
              type="button"
              onClick={() => {
                navigator.clipboard?.writeText(intakeUrl).catch(() => {});
                onToast('QR check-in URL copied.');
              }}
              className="mt-3 h-8 px-3 rounded-md border border-slate-300 text-navy font-semibold cursor-pointer"
            >
              Copy URL
            </button>
          </div>
        </div>
      )}
    </div>
  );
}
