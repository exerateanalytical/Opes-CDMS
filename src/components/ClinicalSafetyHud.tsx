import {useLanguage} from '../contexts/LanguageContext.tsx';
import {Activity, AlertTriangle, CheckCircle2, ClipboardPlus, ShieldAlert} from 'lucide-react';
import {analyzeClinicalSafety, type ClinicalSeverity} from '../shared/clinical-scoring.ts';

interface ClinicalSafetyHudProps {
  formData: Record<string, unknown>;
  linkedPatientAllergies?: string;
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
  onInsertSummary,
}: ClinicalSafetyHudProps) {
  const {t} = useLanguage();
  const analysis = analyzeClinicalSafety(formData, linkedPatientAllergies);

  if (analysis.scores.length === 0 && analysis.allergyConflicts.length === 0) {
    return null;
  }

  return (
    <div
      className="no-print bg-white border border-slate-200 rounded-md p-3.5 space-y-3"
      role="region"
      aria-label="Live {t('wsx.safetyHudTitle')} and Auto-Scoring HUD"
    >
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="inline-flex items-center gap-2 text-xs font-bold text-navy">
          <Activity className="w-4 h-4 text-blue-600 shrink-0" />
          <span>Clinical Auto-Scoring &amp; Safety Check</span>
        </div>
        {onInsertSummary && analysis.summaryText && (
          <button
            type="button"
            onClick={() => onInsertSummary(analysis.summaryText)}
            className="h-8 px-2.5 rounded-md border border-slate-300 bg-white text-xs font-semibold text-navy hover:border-navy inline-flex items-center gap-1.5 cursor-pointer"
          >
            <ClipboardPlus className="w-3.5 h-3.5 text-blue-600" />
            <span>Insert Clinical Summary</span>
          </button>
        )}
      </div>

      {analysis.allergyConflicts.length > 0 && (
        <div className="rounded-md border border-red-300 bg-red-50 px-3.5 py-2.5 space-y-1">
          {analysis.allergyConflicts.map((conflict, idx) => (
            <div key={idx} className="flex items-start gap-2 text-xs text-red-900 font-semibold">
              <ShieldAlert className="w-4 h-4 text-red-600 shrink-0 mt-0.5" />
              <span>{conflict.message}</span>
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
