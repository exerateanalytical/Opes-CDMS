import {useLanguage} from '../contexts/LanguageContext.tsx';
import {useEffect, useState} from 'react';
import {Download, Loader2, Printer, X} from 'lucide-react';
import {authFetch} from '../lib/firebase.ts';
import type {HospitalBranding} from '../shared/types.ts';

interface AggregateTotals {
  totalAdmissions: number;
  totalConsultations: number;
  newCases: number;
  oldCases: number;
  maleCount: number;
  femaleCount: number;
  ageUnder5: number;
  age5To14: number;
  age15Plus: number;
  pregnantCount: number;
  curedCount: number;
  referredCount: number;
  counterReferredCount: number;
  damaCount: number;
  runAwayCount: number;
  diedCount: number;
  totalStayDays: number;
  avgStayDays: number | null;
  topDiagnoses: Array<{diagnosis: string; count: number}>;
}

interface RegistersSummaryPayload {
  targetDate: string;
  targetMonth: string;
  volumeCount: number;
  nextMonthlyOrderNumber: number;
  daily: AggregateTotals;
  monthly: AggregateTotals;
}

interface RegisterReportsModalProps {
  mode: 'daily' | 'monthly';
  branding?: HospitalBranding;
  wardLabel?: string;
  onClose: () => void;
}

const DAILY_COPIES = [
  {num: 1, fr: 'Directeur de la FOSA', en: 'Hospital Director Copy'},
  {num: 2, fr: 'Surveillant Général', en: 'Nursing Superintendent Copy'},
  {num: 3, fr: 'Archive du Service', en: 'Ward / Service Copy'},
];

export function RegisterReportsModal({
  mode,
  branding,
  wardLabel = 'Inpatient Medical Ward',
  onClose,
}: RegisterReportsModalProps) {
  const {t} = useLanguage();
  const todayIso = new Date().toISOString().slice(0, 10);
  const [reportDate, setReportDate] = useState(todayIso);
  const [reportMonth, setReportMonth] = useState(todayIso.slice(0, 7));
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [summary, setSummary] = useState<RegistersSummaryPayload | null>(null);

  useEffect(() => {
    let cancelled = false;
    setLoading(true);
    setError(null);
    const params = new URLSearchParams({
      date: reportDate,
      month: reportMonth,
    });
    void authFetch(`/api/v1/registers/summary?${params.toString()}`)
      .then(async (res) => {
        if (!res.ok) {
          const body = (await res.json().catch(() => ({}))) as {error?: string};
          throw new Error(body.error ?? 'Failed to load register summary.');
        }
        return (await res.json()) as RegistersSummaryPayload;
      })
      .then((data) => {
        if (!cancelled) setSummary(data);
      })
      .catch((err) => {
        if (!cancelled) setError(err instanceof Error ? err.message : 'Unable to load summary.');
      })
      .finally(() => {
        if (!cancelled) setLoading(false);
      });
    return () => {
      cancelled = true;
    };
  }, [reportDate, reportMonth]);

  const activeTotals = mode === 'daily' ? summary?.daily : summary?.monthly;

  const handlePrint = () => {
    window.print();
  };

  const handleExportCsv = () => {
    if (!activeTotals) return;
    const rows = [
      ['Metric', 'Value'],
      ['Period', mode === 'daily' ? reportDate : reportMonth],
      ['Facility', branding?.hospitalName ?? 'OPES CDMS'],
      ['Health District', branding?.healthDistrict ?? ''],
      ['Total Admissions', String(activeTotals.totalAdmissions)],
      ['Total Consultations', String(activeTotals.totalConsultations)],
      ['New Cases (Col 3 = 1)', String(activeTotals.newCases)],
      ['Old Cases (Col 3 = 2)', String(activeTotals.oldCases)],
      ['Male', String(activeTotals.maleCount)],
      ['Female', String(activeTotals.femaleCount)],
      ['Age < 5 yrs', String(activeTotals.ageUnder5)],
      ['Age 5-14 yrs', String(activeTotals.age5To14)],
      ['Age 15+ yrs', String(activeTotals.age15Plus)],
      ['Pregnant Women (Col 8 = 1)', String(activeTotals.pregnantCount)],
      ['Cured / Guéri', String(activeTotals.curedCount)],
      ['Referred / Référé', String(activeTotals.referredCount)],
      ['Counter-Referred / Contre référé', String(activeTotals.counterReferredCount)],
      ['DAMA / Sortie contre avis médical', String(activeTotals.damaCount)],
      ['Run Away / Évadé', String(activeTotals.runAwayCount)],
      ['Died / Décès', String(activeTotals.diedCount)],
      ['Total Hospitalization Days', String(activeTotals.totalStayDays)],
      ['Average Length of Stay (Days)', activeTotals.avgStayDays !== null ? String(activeTotals.avgStayDays) : '—'],
    ];
    for (const dx of activeTotals.topDiagnoses) {
      rows.push([`Diagnosis: ${dx.diagnosis}`, String(dx.count)]);
    }
    const csv = rows
      .map((line) => line.map((c) => `"${String(c).replace(/"/g, '""')}"`).join(','))
      .join('\r\n');
    const blob = new Blob([csv], {type: 'text/csv;charset=utf-8;'});
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download =
      mode === 'daily'
        ? `MINSANTE-Daily-3Copy-Slip-${reportDate}.csv`
        : `MINSANTE-MAR-RMA-${reportMonth}.csv`;
    a.click();
    URL.revokeObjectURL(url);
  };

  const handleExportDhis2 = async () => {
    try {
      const res = await authFetch(
        `/api/v1/registers/dhis2-export?month=${encodeURIComponent(reportMonth)}`,
      );
      if (!res.ok) {
        throw new Error('Failed to generate DHIS2 monthly export.');
      }
      const csv = await res.text();
      const blob = new Blob([csv], {type: 'text/csv;charset=utf-8;'});
      const url = URL.createObjectURL(blob);
      const a = document.createElement('a');
      a.href = url;
      a.download = `minsante-dhis2-${reportMonth}.csv`;
      a.click();
      URL.revokeObjectURL(url);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to export DHIS2 CSV.');
    }
  };

  const renderTotalsGrid = (totals: AggregateTotals) => (
    <div className="space-y-3">
      <div className="grid grid-cols-2 sm:grid-cols-4 gap-2 text-xs">
        <div className="border border-slate-300 p-2 bg-slate-50">
          <div className="text-slate-500 font-semibold">Admissions</div>
          <div className="text-lg font-bold font-mono text-navy">{totals.totalAdmissions}</div>
        </div>
        <div className="border border-slate-300 p-2 bg-slate-50">
          <div className="text-slate-500 font-semibold">Consultations</div>
          <div className="text-lg font-bold font-mono text-navy">{totals.totalConsultations}</div>
        </div>
        <div className="border border-slate-300 p-2 bg-slate-50">
          <div className="text-slate-500 font-semibold">New / Old Cases</div>
          <div className="text-base font-bold font-mono text-navy">
            {totals.newCases} / {totals.oldCases}
          </div>
        </div>
        <div className="border border-slate-300 p-2 bg-slate-50">
          <div className="text-slate-500 font-semibold">Avg Stay (Days)</div>
          <div className="text-lg font-bold font-mono text-navy">
            {totals.avgStayDays ?? '—'}
          </div>
        </div>
      </div>

      <div className="overflow-x-auto">
        <table className="w-full min-w-[460px] border-collapse border border-slate-500 text-xs">
          <thead>
            <tr className="bg-slate-200 text-slate-900">
              <th className="border border-slate-500 px-2 py-1 text-left">Sex &amp; Age Bands</th>
              <th className="border border-slate-500 px-2 py-1 text-center">M</th>
              <th className="border border-slate-500 px-2 py-1 text-center">F</th>
              <th className="border border-slate-500 px-2 py-1 text-center">&lt; 5 yrs</th>
              <th className="border border-slate-500 px-2 py-1 text-center">5–14 yrs</th>
              <th className="border border-slate-500 px-2 py-1 text-center">15+ yrs</th>
              <th className="border border-slate-500 px-2 py-1 text-center">Pregnant</th>
            </tr>
          </thead>
          <tbody>
            <tr className="font-mono text-center">
              <td className="border border-slate-400 px-2 py-1 text-left font-sans font-semibold">Count</td>
              <td className="border border-slate-400 px-2 py-1">{totals.maleCount}</td>
              <td className="border border-slate-400 px-2 py-1">{totals.femaleCount}</td>
              <td className="border border-slate-400 px-2 py-1">{totals.ageUnder5}</td>
              <td className="border border-slate-400 px-2 py-1">{totals.age5To14}</td>
              <td className="border border-slate-400 px-2 py-1">{totals.age15Plus}</td>
              <td className="border border-slate-400 px-2 py-1">{totals.pregnantCount}</td>
            </tr>
          </tbody>
        </table>
      </div>

      <div className="overflow-x-auto">
        <table className="w-full min-w-[460px] border-collapse border border-slate-500 text-xs">
          <thead>
            <tr className="bg-slate-200 text-slate-900">
              <th className="border border-slate-500 px-2 py-1 text-left">Outcomes (Col 22)</th>
              <th className="border border-slate-500 px-2 py-1 text-center">Cured</th>
              <th className="border border-slate-500 px-2 py-1 text-center">Referred</th>
              <th className="border border-slate-500 px-2 py-1 text-center">Counter-Ref.</th>
              <th className="border border-slate-500 px-2 py-1 text-center">DAMA</th>
              <th className="border border-slate-500 px-2 py-1 text-center">Run Away</th>
              <th className="border border-slate-500 px-2 py-1 text-center">Died</th>
            </tr>
          </thead>
          <tbody>
            <tr className="font-mono text-center">
              <td className="border border-slate-400 px-2 py-1 text-left font-sans font-semibold">Count</td>
              <td className="border border-slate-400 px-2 py-1">{totals.curedCount}</td>
              <td className="border border-slate-400 px-2 py-1">{totals.referredCount}</td>
              <td className="border border-slate-400 px-2 py-1">{totals.counterReferredCount}</td>
              <td className="border border-slate-400 px-2 py-1">{totals.damaCount}</td>
              <td className="border border-slate-400 px-2 py-1">{totals.runAwayCount}</td>
              <td className="border border-slate-400 px-2 py-1">{totals.diedCount}</td>
            </tr>
          </tbody>
        </table>
      </div>
    </div>
  );

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/50 p-4 overflow-y-auto"
      role="dialog"
      aria-modal="true"
      aria-label={mode === 'daily' ? 'Daily 3-Copy Collection Sheet' : 'Monthly Activity Report MAR RMA'}
      onClick={(e) => {
        if (e.target === e.currentTarget) onClose();
      }}
    >
      <div className="w-full max-w-4xl bg-white rounded-md border border-slate-300 overflow-hidden max-h-[92vh] flex flex-col">
        <div className="no-print flex flex-wrap items-center justify-between gap-2 px-5 py-3.5 bg-navy text-white">
          <div>
            <h2 className="text-sm font-bold">
              {mode === 'daily'
                ? 'MINSANTE Daily 3-Copy Collection Sheet (Before 10:00 AM)'
                : 'MINSANTE Monthly Activity Report (MAR / RMA)'}
            </h2>
            <p className="text-xs text-slate-300">
              Aggregated live across all saved register volumes in PostgreSQL
              {summary ? ` · ${summary.volumeCount} volume(s) · Next Col 2 Order #: ${summary.nextMonthlyOrderNumber}` : ''}
            </p>
          </div>
          <div className="flex items-center gap-2">
            {mode === 'daily' ? (
              <input
                type="date"
                value={reportDate}
                onChange={(e) => setReportDate(e.target.value)}
                className="rounded-sm bg-white px-2 py-1 text-xs font-mono text-slate-900"
              />
            ) : (
              <input
                type="month"
                value={reportMonth}
                onChange={(e) => setReportMonth(e.target.value)}
                className="rounded-sm bg-white px-2 py-1 text-xs font-mono text-slate-900"
              />
            )}
            <button
              type="button"
              onClick={handleExportCsv}
              disabled={!activeTotals}
              className="inline-flex items-center gap-1 px-2.5 py-1 rounded-sm bg-white text-navy text-xs font-semibold hover:bg-slate-100 disabled:opacity-50 cursor-pointer"
            >
              <Download className="w-3.5 h-3.5 text-navy" />
              CSV
            </button>
            <button
              type="button"
              onClick={() => void handleExportDhis2()}
              className="inline-flex items-center gap-1 px-2.5 py-1 rounded-sm bg-amber-300 text-navy text-xs font-bold hover:bg-amber-200 cursor-pointer"
              title="Download automated monthly MINSANTE & DHIS2 Excel-ready CSV"
            >
              <Download className="w-3.5 h-3.5 text-navy" />
              DHIS2 CSV
            </button>
            <button
              type="button"
              onClick={handlePrint}
              className="inline-flex items-center gap-1 px-2.5 py-1 rounded-sm bg-teal-clinical text-white text-xs font-semibold hover:opacity-90 cursor-pointer"
            >
              <Printer className="w-3.5 h-3.5 text-white" />
              Print
            </button>
            <button
              type="button"
              onClick={onClose}
              className="p-1 rounded-sm hover:bg-white/10 cursor-pointer"
              aria-label={t('wsx.close')}
            >
              <X className="w-4 h-4 text-white" />
            </button>
          </div>
        </div>

        <div className="p-5 overflow-y-auto space-y-5">
          {loading ? (
            <div className="py-12 flex items-center justify-center gap-2 text-sm text-slate-600">
              <Loader2 className="w-4 h-4 animate-spin text-navy" />
              Aggregating saved register volumes…
            </div>
          ) : error ? (
            <div className="rounded-sm border border-red-200 bg-red-50 p-3 text-xs text-red-900">
              {error}
            </div>
          ) : !activeTotals ? null : mode === 'daily' ? (
            <div className="space-y-4">
              {DAILY_COPIES.map((copy) => (
                <div
                  key={copy.num}
                  className="border-2 border-navy p-3.5 bg-white space-y-2.5 break-inside-avoid"
                >
                  <div className="flex flex-wrap items-center justify-between gap-2 border-b border-slate-300 pb-2">
                    <div>
                      <div className="text-xs font-bold uppercase text-navy">
                        {branding?.hospitalName ?? 'OPES CDMS'} — {wardLabel}
                      </div>
                      <div className="text-xs text-slate-600">
                        Daily Exploitation Slip · Date: <span className="font-mono font-bold">{reportDate}</span>
                        {branding?.healthDistrict ? ` · District: ${branding.healthDistrict}` : ''}
                      </div>
                    </div>
                    <div className="border border-navy bg-navy text-white px-2.5 py-1 text-xs font-bold uppercase">
                      Copy {copy.num}/3 · {copy.fr} ({copy.en})
                    </div>
                  </div>
                  {renderTotalsGrid(activeTotals)}
                  <div className="pt-2 grid grid-cols-2 gap-6 text-xs text-slate-600">
                    <div>
                      Ward Charge (Major) Signature &amp; Time (&lt; 10:00 AM):
                      <div className="mt-5 border-b border-slate-500" />
                    </div>
                    <div>
                      Recipient Visa ({copy.en}):
                      <div className="mt-5 border-b border-slate-500" />
                    </div>
                  </div>
                </div>
              ))}
            </div>
          ) : (
            <div className="border-2 border-navy p-4 bg-white space-y-4">
              <div className="border-b-2 border-navy pb-2 flex flex-wrap justify-between gap-2">
                <div>
                  <div className="text-base font-extrabold uppercase text-navy">
                    Rapport Mensuel d&apos;Activités (RMA) / Monthly Activity Report (MAR)
                  </div>
                  <div className="text-xs text-slate-600">
                    {branding?.hospitalName ?? 'OPES CDMS'}
                    {branding?.regionalDelegation ? ` · Region: ${branding.regionalDelegation}` : ''}
                    {branding?.healthDistrict ? ` · District (DHS/SSD): ${branding.healthDistrict}` : ''}
                    {branding?.healthArea ? ` · Area: ${branding.healthArea}` : ''}
                  </div>
                </div>
                <div className="text-right font-mono text-xs font-bold text-navy">
                  <div>Month: {reportMonth}</div>
                  <div className="text-xs text-slate-500">
                    Total Stay Days: {activeTotals.totalStayDays}
                  </div>
                </div>
              </div>

              {renderTotalsGrid(activeTotals)}

              <div className="space-y-1.5">
                <div className="text-xs font-bold text-navy uppercase">
                  Top Recorded Diagnoses / Morbidité Principale
                </div>
                {activeTotals.topDiagnoses.length === 0 ? (
                  <div className="text-xs text-slate-500 border border-dashed border-slate-300 p-3 text-center">
                    No diagnoses recorded in saved register volumes for {reportMonth}.
                  </div>
                ) : (
                  <div className="overflow-x-auto">
                    <table className="w-full border-collapse border border-slate-500 text-xs">
                      <thead>
                        <tr className="bg-slate-100 text-left">
                          <th className="border border-slate-500 px-2.5 py-1.5">Diagnosis / ICD-10</th>
                          <th className="border border-slate-500 px-2.5 py-1.5 w-24 text-right">Cases</th>
                        </tr>
                      </thead>
                      <tbody>
                        {activeTotals.topDiagnoses.map((dx) => (
                          <tr key={dx.diagnosis}>
                            <td className="border border-slate-400 px-2.5 py-1">{dx.diagnosis}</td>
                            <td className="border border-slate-400 px-2.5 py-1 text-right font-mono font-semibold">
                              {dx.count}
                            </td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  </div>
                )}
              </div>

              <div className="pt-3 grid grid-cols-1 sm:grid-cols-3 gap-6 text-xs text-slate-700">
                <div>
                  Ward Charge (Major):
                  <div className="mt-7 border-b border-slate-500" />
                </div>
                <div>
                  Nursing Superintendent:
                  <div className="mt-7 border-b border-slate-500" />
                </div>
                <div>
                  Director / District Health Service:
                  <div className="mt-7 border-b border-slate-500" />
                </div>
              </div>
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
