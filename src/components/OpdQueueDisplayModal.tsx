import {useMemo, useState} from 'react';
import {Copy, Maximize2, Minimize2, Volume2, X} from 'lucide-react';
import {ClinicalQrCode} from './ClinicalQrCode.tsx';
import type {OutpatientTriageEntry} from '../shared/clinical-ops-types.ts';

interface OpdQueueDisplayModalProps {
  entries: OutpatientTriageEntry[];
  onClose: () => void;
  onCallNext?: (entry: OutpatientTriageEntry) => void;
  onToast: (msg: string) => void;
}

function playCallingChime() {
  try {
    const AudioCtx = window.AudioContext || (window as unknown as {webkitAudioContext: typeof AudioContext}).webkitAudioContext;
    if (!AudioCtx) return;
    const ctx = new AudioCtx();
    const notes = [523.25, 659.25];
    notes.forEach((freq, idx) => {
      const osc = ctx.createOscillator();
      const gain = ctx.createGain();
      osc.type = 'sine';
      osc.frequency.value = freq;
      gain.gain.setValueAtTime(0.001, ctx.currentTime + idx * 0.18);
      gain.gain.exponentialRampToValueAtTime(0.14, ctx.currentTime + idx * 0.18 + 0.04);
      gain.gain.exponentialRampToValueAtTime(0.001, ctx.currentTime + idx * 0.18 + 0.35);
      osc.connect(gain);
      gain.connect(ctx.destination);
      osc.start(ctx.currentTime + idx * 0.18);
      osc.stop(ctx.currentTime + idx * 0.18 + 0.4);
    });
  } catch {
    // Audio playback optional if browser blocks autoplay
  }
}

export function OpdQueueDisplayModal({
  entries,
  onClose,
  onCallNext,
  onToast,
}: OpdQueueDisplayModalProps) {
  const [soundEnabled, setSoundEnabled] = useState(true);
  const [fullscreenMode, setFullscreenMode] = useState(false);

  const tickets = useMemo(
    () =>
      entries.map((entry, idx) => ({
        ...entry,
        ticketNo: `${entry.departmentCode || 'OPD'}-${String(idx + 1).padStart(3, '0')}`,
      })),
    [entries],
  );

  const nowCalling = tickets.filter((t) => t.status === 'IN_CONSULT');
  const waiting = tickets
    .filter((t) => t.status === 'CHECKED_IN' || t.status === 'TRIAGED' || t.status === 'SCHEDULED')
    .sort((a, b) => a.esiLevel - b.esiLevel);

  const intakeUrl = `${typeof window !== 'undefined' ? window.location.origin : 'https://opescdms.com'}/intake`;

  const handleCallTicket = (entry: OutpatientTriageEntry & {ticketNo: string}) => {
    if (soundEnabled) playCallingChime();
    if (onCallNext) onCallNext(entry);
    onToast(`Calling ticket ${entry.ticketNo} (${entry.patientName}) to ${entry.roomLabel || 'Room 1'}.`);
  };

  return (
    <div
      className={`fixed inset-0 z-50 bg-slate-900/75 flex items-center justify-center ${
        fullscreenMode ? 'p-0' : 'p-4'
      }`}
    >
      <div
        className={`bg-white flex flex-col overflow-hidden ${
          fullscreenMode ? 'w-full h-full rounded-none' : 'w-full max-w-6xl max-h-[90vh] rounded-md border border-slate-200'
        }`}
      >
        {/* Top bar */}
        <div className="bg-navy text-white px-5 py-3.5 flex items-center justify-between gap-3">
          <div>
            <h2 className="font-display text-lg font-bold tracking-tight">
              OPD Waiting Room &amp; Live Queue Calling Board
            </h2>
            <p className="text-xs text-slate-300">
              Tableau d&apos;appel des patients &middot; Self-service QR check-in active
            </p>
          </div>
          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={() => {
                setSoundEnabled((v) => !v);
                if (!soundEnabled) playCallingChime();
              }}
              className={`h-8 px-2.5 rounded-md border text-xs font-semibold inline-flex items-center gap-1.5 cursor-pointer ${
                soundEnabled ? 'border-emerald-400 text-emerald-200' : 'border-slate-500 text-slate-300'
              }`}
            >
              <Volume2 className="w-3.5 h-3.5" />
              {soundEnabled ? 'Chime On' : 'Muted'}
            </button>
            <button
              type="button"
              onClick={() => setFullscreenMode((v) => !v)}
              className="h-8 px-2.5 rounded-md border border-slate-500 text-xs text-white inline-flex items-center gap-1 cursor-pointer"
              title="Toggle fullscreen display"
            >
              {fullscreenMode ? <Minimize2 className="w-3.5 h-3.5" /> : <Maximize2 className="w-3.5 h-3.5" />}
            </button>
            <button
              type="button"
              onClick={onClose}
              className="h-8 px-2.5 rounded-md border border-slate-500 text-xs text-white inline-flex items-center gap-1 cursor-pointer"
            >
              <X className="w-3.5 h-3.5" />
              Close
            </button>
          </div>
        </div>

        {/* Body */}
        <div className="flex-1 overflow-y-auto p-5 grid grid-cols-1 lg:grid-cols-3 gap-5 bg-slate-50">
          {/* Now Calling */}
          <div className="lg:col-span-2 space-y-4">
            <div className="bg-white border border-slate-200 rounded-md overflow-hidden">
              <div className="px-4 py-2.5 border-b border-slate-200 bg-slate-100 flex items-center justify-between">
                <span className="text-xs font-bold uppercase tracking-wider text-navy">
                  Now Calling / En consultation ({nowCalling.length})
                </span>
                <span className="text-[11px] font-mono text-slate-500">
                  {new Date().toLocaleTimeString([], {hour: '2-digit', minute: '2-digit'})}
                </span>
              </div>
              {nowCalling.length === 0 ? (
                <div className="p-8 text-center text-sm text-slate-500">
                  No patient currently called into a consultation room.
                </div>
              ) : (
                <div className="divide-y divide-slate-200">
                  {nowCalling.map((t) => (
                    <div key={t.id} className="px-5 py-4 flex items-center justify-between gap-4">
                      <div>
                        <div className="font-mono text-3xl font-bold text-navy tracking-tight">
                          {t.ticketNo}
                        </div>
                        <div className="text-sm font-semibold text-slate-800 mt-0.5">{t.patientName}</div>
                      </div>
                      <div className="text-right">
                        <div className="text-[11px] uppercase tracking-wide text-slate-500 font-semibold">
                          Proceed to / Salle
                        </div>
                        <div className="text-2xl font-bold text-emerald-700 font-mono">
                          {t.roomLabel || 'Room 1'}
                        </div>
                      </div>
                    </div>
                  ))}
                </div>
              )}
            </div>

            {/* Waiting Queue */}
            <div className="bg-white border border-slate-200 rounded-md overflow-hidden">
              <div className="px-4 py-2.5 border-b border-slate-200 flex items-center justify-between">
                <span className="text-xs font-bold uppercase tracking-wider text-navy">
                  Next in Queue / En attente ({waiting.length})
                </span>
                <span className="text-[11px] text-slate-500">Sorted by ESI acuity</span>
              </div>
              {waiting.length === 0 ? (
                <div className="p-6 text-center text-xs text-slate-500">Waiting queue is empty.</div>
              ) : (
                <table className="w-full text-xs">
                  <thead className="bg-slate-50 border-b border-slate-200 text-slate-600">
                    <tr>
                      <th className="text-left px-4 py-2 font-semibold">Ticket</th>
                      <th className="text-left px-4 py-2 font-semibold">Patient</th>
                      <th className="text-left px-4 py-2 font-semibold">Acuity</th>
                      <th className="text-left px-4 py-2 font-semibold">Room</th>
                      <th className="text-right px-4 py-2 font-semibold">Action</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100">
                    {waiting.map((t) => (
                      <tr key={t.id}>
                        <td className="px-4 py-2.5 font-mono font-bold text-navy">{t.ticketNo}</td>
                        <td className="px-4 py-2.5 font-medium text-slate-800">{t.patientName}</td>
                        <td className="px-4 py-2.5 font-semibold">
                          <span className={t.esiLevel <= 2 ? 'text-red-700' : t.esiLevel === 3 ? 'text-amber-700' : 'text-slate-600'}>
                            ESI-{t.esiLevel}
                          </span>
                        </td>
                        <td className="px-4 py-2.5 text-slate-600">{t.roomLabel || 'TBD'}</td>
                        <td className="px-4 py-2.5 text-right">
                          <button
                            type="button"
                            onClick={() => handleCallTicket(t)}
                            className="h-7 px-2.5 rounded-md bg-navy text-white text-[11px] font-semibold hover:bg-navy-hover cursor-pointer"
                          >
                            Call Next
                          </button>
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              )}
            </div>
          </div>

          {/* Patient Self-Service QR Check-In Card */}
          <div className="bg-white border border-slate-200 rounded-md p-5 flex flex-col items-center text-center h-fit">
            <div className="text-xs font-bold uppercase tracking-wider text-navy">
              Self-Service Check-In &amp; Pre-Visit Intake
            </div>
            <p className="text-xs text-slate-600 mt-1">
              Scan with your phone to complete pre-visit details &amp; skip front-desk lines.
              <br />
              Scannez pour vous enregistrer avant la consultation.
            </p>
            <div className="my-4 p-3 border border-slate-200 rounded-md bg-white">
              <ClinicalQrCode value={intakeUrl} size={172} />
            </div>
            <div className="text-[11px] font-mono text-slate-600 break-all bg-slate-50 border border-slate-200 rounded-md px-2.5 py-1.5 w-full">
              {intakeUrl}
            </div>
            <button
              type="button"
              onClick={() => {
                navigator.clipboard?.writeText(intakeUrl).catch(() => {});
                onToast('Patient check-in QR link copied to clipboard.');
              }}
              className="mt-3 w-full h-9 rounded-md border border-slate-300 bg-white text-xs font-semibold text-navy inline-flex items-center justify-center gap-1.5 hover:bg-slate-50 cursor-pointer"
            >
              <Copy className="w-3.5 h-3.5" />
              Copy Intake Link
            </button>
          </div>
        </div>
      </div>
    </div>
  );
}
