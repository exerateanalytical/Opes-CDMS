import {useState} from 'react';
import {Activity, AlertTriangle, CheckCircle2, ClipboardPlus, ShieldAlert} from 'lucide-react';
import {authFetch} from '../lib/firebase.ts';
import {evaluateFullClinicalCds} from '../shared/clinical-cds.ts';
import type {ClinicalSeverity} from '../shared/clinical-scoring.ts';

interface ClinicalSafetyHudProps {
  formData: Record<string, unknown>;
  linkedPatientAllergies?: string;
  patientDob?: string;
  documentId?: number;
  documentUid?: string;
  patientMrn?: string;
  patientName?: string;
  onInsertSummary?: (summaryText: string) => void;
}

const SEVERITY_STYLES: Record<
  ClinicalSeverity,
  {border: string; text: string; badgeText: string; icon: typeof CheckCircle2}
> = {
  normal: {border: 'border-slate-200', text: 'text-emerald-700', badgeText: 'Normal', icon: CheckCircle2},
  caution: {border: 'border-amber-300', text: 'text-amber-800', badgeText: 'Caution', icon: AlertTriangle},
  high: {border: 'border-orange-300', text: 'text-orange-800', badgeText: 'High Risk', icon: ShieldAlert},
  critical: {border: 'border-red-300', text: 'text-red-800', badgeText: 'Critical', icon: ShieldAlert},
};

export function ClinicalSafetyHud({
  formData,
  linkedPatientAllergies = '',
  patientDob = '',
  documentId,
  documentUid = '',
  patientMrn = '',
  patientName = '',
  onInsertSummary,
}: ClinicalSafetyHudProps) {
  const cds = evaluateFullClinicalCds({
    formData,
    linkedPatientAllergies,
    patientDob,
  });
  const analysis = cds.safety;

  const [ackPanelOpen, setAckPanelOpen] = useState(false);
  const [readBackNote, setReadBackNote] = useState('');
  const [actionTaken, setActionTaken] = useState('');
  const [ackBusy, setAckBusy] = useState(false);
  const [ackMessage, setAckMessage] = useState<string | null>(null);

  if (
    analysis.scores.length === 0 &&
    analysis.allergyConflicts.length === 0 &&
    cds.criticalValues.length === 0 &&
    cds.dosingAlerts.length === 0
  ) {
    return null;
  }

  const handleLogAndAcknowledgeCritical = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!documentId || !documentUid) {
      setAckMessage('Save the clinical draft first to persist formal critical read-back to the audit trail.');
      return;
    }
    setAckBusy(true);
    setAckMessage(null);
    try {
      const scanRes = await authFetch('/api/v1/cds/critical-alerts', {
        method: 'POST',
        body: JSON.stringify({
          documentId,
          documentUid,
          patientMrn,
          patientName,
          patientDob,
          allergies: linkedPatientAllergies,
          formData,
        }),
      });
      if (!scanRes.ok) {
        setAckMessage('Unable to scan critical alerts for acknowledgment.');
        return;
      }
      const listRes = await authFetch('/api/v1/cds/critical-alerts?status=OPEN');
      if (!listRes.ok) {
        setAckMessage('Unable to retrieve open critical alerts.');
        return;
      }
      const listData = (await listRes.json()) as {alerts?: Array<{id: number; documentUid: string}>};
      const matching = (listData.alerts ?? []).filter((a) => a.documentUid === documentUid);
      let failedCount = 0;
      for (const a of matching) {
        const ackRes = await authFetch(`/api/v1/cds/critical-alerts/${a.id}/acknowledge`, {
          method: 'POST',
          body: JSON.stringify({readBackNote, actionTaken}),
        });
        if (!ackRes.ok) failedCount += 1;
      }
      if (failedCount > 0) {
        setAckMessage(`${failedCount} critical alert(s) could not be sealed. Please retry.`);
      } else {
        setAckMessage(`Read-back acknowledged and sealed for ${matching.length || cds.criticalValues.length} critical alert(s).`);
        setAckPanelOpen(false);
      }
    } catch {
      setAckMessage('Unable to record critical read-back.');
    } finally {
      setAckBusy(false);
    }
  };

  return (
    <div
      className="no-print bg-white border border-slate-200 rounded-md p-3.5 space-y-3"
      role="region"
      aria-label="Clinical Auto-Scoring and Safety Check HUD"
    >
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="inline-flex items-center gap-2 text-xs font-bold text-navy">
          <Activity className="w-4 h-4 text-slate-700 shrink-0" />
          <span>Clinical Decision Support (CDS) &amp; Auto-Scoring</span>
          {cds.patientContext.isPediatric && (
            <span className="text-[11px] font-semibold text-teal-800 bg-teal-50 border border-teal-200 px-1.5 py-0.5 rounded">
              Pediatric Safety Mode
            </span>
          )}
          {cds.patientContext.egfrMlMin !== null && (
            <span className="text-[11px] font-mono font-semibold text-slate-700 bg-slate-100 border border-slate-200 px-1.5 py-0.5 rounded">
              eGFR ~{cds.patientContext.egfrMlMin} mL/min
            </span>
          )}
        </div>
        <div className="flex flex-wrap items-center gap-2">
          {cds.criticalValues.length > 0 && (
            <button
              type="button"
              onClick={() => setAckPanelOpen((p) => !p)}
              className="h-8 px-2.5 rounded-md border border-red-300 bg-red-50 text-xs font-semibold text-red-900 hover:bg-red-100 inline-flex items-center gap-1.5 cursor-pointer"
            >
              <ShieldAlert className="w-3.5 h-3.5 text-slate-700" />
              <span>Critical Read-Back ({cds.criticalValues.length})</span>
            </button>
          )}
          {onInsertSummary && analysis.summaryText && (
            <button
              type="button"
              onClick={() => onInsertSummary(analysis.summaryText)}
              className="h-8 px-2.5 rounded-md border border-slate-300 bg-white text-xs font-semibold text-navy hover:border-navy inline-flex items-center gap-1.5 cursor-pointer"
            >
              <ClipboardPlus className="w-3.5 h-3.5 text-slate-700" />
              <span>Insert Clinical Summary</span>
            </button>
          )}
        </div>
      </div>

      {ackMessage && (
        <div className="rounded-md border border-emerald-200 bg-emerald-50 px-3.5 py-2 text-xs font-medium text-emerald-900">
          {ackMessage}
        </div>
      )}

      {cds.criticalValues.length > 0 && (
        <div className="rounded-md border border-red-300 bg-red-50 px-3.5 py-2.5 space-y-1.5">
          <div className="text-xs font-bold uppercase tracking-wider text-red-900">
            Panic / Critical Value Escalation Required
          </div>
          {cds.criticalValues.map((cv, idx) => (
            <div key={idx} className="flex items-start gap-2 text-xs text-red-900 font-semibold">
              <ShieldAlert className="w-4 h-4 text-slate-700 shrink-0 mt-0.5" />
              <span>
                {cv.parameterName}: <span className="font-mono">{cv.observedValue} {cv.unit}</span> — {cv.thresholdRule}
              </span>
            </div>
          ))}
          {ackPanelOpen && (
            <form onSubmit={(e) => void handleLogAndAcknowledgeCritical(e)} className="pt-2 mt-2 border-t border-red-200 grid grid-cols-1 sm:grid-cols-3 gap-2">
              <input
                type="text"
                required
                value={readBackNote}
                onChange={(e) => setReadBackNote(e.target.value)}
                placeholder="Clinician read-back confirmation note..."
                className="h-8 rounded border border-red-300 bg-white px-2.5 text-xs text-slate-900"
              />
              <input
                type="text"
                required
                value={actionTaken}
                onChange={(e) => setActionTaken(e.target.value)}
                placeholder="Immediate clinical action taken..."
                className="h-8 rounded border border-red-300 bg-white px-2.5 text-xs text-slate-900"
              />
              <button
                type="submit"
                disabled={ackBusy}
                className="h-8 px-3 rounded bg-red-700 text-white text-xs font-semibold hover:bg-red-800 disabled:opacity-60 cursor-pointer"
              >
                {ackBusy ? 'Recording…' : 'Sign Read-Back & Escalate'}
              </button>
            </form>
          )}
        </div>
      )}

      {(analysis.allergyConflicts.length > 0 || cds.dosingAlerts.length > 0) && (
        <div className="rounded-md border border-amber-300 bg-amber-50 px-3.5 py-2.5 space-y-1.5">
          {analysis.allergyConflicts.map((conflict, idx) => (
            <div key={`allergy-${idx}`} className="flex items-start gap-2 text-xs text-red-900 font-semibold">
              <ShieldAlert className="w-4 h-4 text-slate-700 shrink-0 mt-0.5" />
              <span>{conflict.message}</span>
            </div>
          ))}
          {cds.dosingAlerts.map((alert) => (
            <div key={alert.id} className="flex items-start gap-2 text-xs text-amber-950 font-semibold">
              <AlertTriangle className="w-4 h-4 text-slate-700 shrink-0 mt-0.5" />
              <span>
                {alert.message} <span className="font-normal text-amber-900">{alert.recommendation}</span>
              </span>
            </div>
          ))}
        </div>
      )}

      {analysis.scores.length > 0 && (
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-2.5">
          {analysis.scores.map((score) => {
            const st = SEVERITY_STYLES[score.severity];
            const Icon = st.icon;
            return (
              <div
                key={score.id}
                className={`rounded-md border ${st.border} bg-canvas px-3 py-2.5 flex flex-col justify-between gap-1`}
              >
                <div className="flex items-center justify-between gap-2">
                  <span className="text-xs font-bold text-slate-600">{score.label}</span>
                  <span className={`inline-flex items-center gap-1 text-xs font-semibold ${st.text}`}>
                    <Icon className="w-3.5 h-3.5 shrink-0" />
                    <span>{st.badgeText}</span>
                  </span>
                </div>
                <div className="font-display text-lg font-bold text-navy tabular-nums leading-tight">
                  {score.value}
                </div>
                <div className="text-xs text-slate-600 leading-snug">{score.interpretation}</div>
              </div>
            );
          })}
        </div>
      )}
    </div>
  );
}
