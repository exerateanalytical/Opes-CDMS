import {useEffect, useState} from 'react';
import {Activity, AlertTriangle, Loader2, TrendingUp} from 'lucide-react';
import {authFetch} from '../lib/firebase.ts';
import type {PatientLongitudinalTrends} from '../shared/clinical-ops-types.ts';

interface PatientTrendsPanelProps {
  mrn: string;
}

function Sparkline({
  values,
  color = '#0D1F3C',
  unit = '',
}: {
  values: Array<{label: string; value: number}>;
  color?: string;
  unit?: string;
}) {
  if (values.length === 0) {
    return <span className="text-[11px] text-slate-400">No readings yet</span>;
  }
  const latest = values[values.length - 1];
  if (values.length === 1) {
    return (
      <div className="flex items-baseline justify-between gap-2">
        <span className="font-mono text-sm font-bold text-navy tabular-nums">
          {latest.value}
          {unit ? ` ${unit}` : ''}
        </span>
        <span className="text-[11px] text-slate-400 font-mono">1 reading</span>
      </div>
    );
  }

  const nums = values.map((v) => v.value);
  const min = Math.min(...nums);
  const max = Math.max(...nums);
  const span = max - min || 1;
  const w = 136;
  const h = 34;
  const pad = 4;

  const points = values
    .map((v, idx) => {
      const x = pad + (idx / Math.max(1, values.length - 1)) * (w - pad * 2);
      const y = h - pad - ((v.value - min) / span) * (h - pad * 2);
      return `${x.toFixed(1)},${y.toFixed(1)}`;
    })
    .join(' ');

  const delta = latest.value - values[0].value;
  const deltaStr = delta === 0 ? '0' : `${delta > 0 ? '+' : ''}${Number(delta.toFixed(1))}`;

  return (
    <div className="space-y-1">
      <div className="flex items-baseline justify-between gap-2">
        <span className="font-mono text-sm font-bold text-navy tabular-nums">
          {latest.value}
          {unit ? ` ${unit}` : ''}
        </span>
        <span className="text-[11px] font-mono text-slate-500 tabular-nums">
          Δ {deltaStr} · {values.length} pts
        </span>
      </div>
      <svg viewBox={`0 0 ${w} ${h}`} className="w-full h-8 overflow-visible" aria-hidden="true">
        <polyline
          fill="none"
          stroke={color}
          strokeWidth="1.75"
          strokeLinecap="round"
          strokeLinejoin="round"
          points={points}
        />
      </svg>
    </div>
  );
}

const NEWS2_STYLE = {
  LOW: {
    border: 'border-emerald-200 bg-emerald-50/50',
    scoreText: 'text-emerald-800',
    label: 'LOW RISK',
  },
  LOW_MEDIUM: {
    border: 'border-amber-200 bg-amber-50/60',
    scoreText: 'text-amber-800',
    label: 'LOW-MEDIUM (RED PARAM)',
  },
  MEDIUM: {
    border: 'border-orange-200 bg-orange-50/70',
    scoreText: 'text-orange-800',
    label: 'MEDIUM RISK',
  },
  HIGH: {
    border: 'border-red-300 bg-red-50/80',
    scoreText: 'text-red-800',
    label: 'HIGH RISK · ESCALATE',
  },
} as const;

export function PatientTrendsPanel({mrn}: PatientTrendsPanelProps) {
  const [trends, setTrends] = useState<PatientLongitudinalTrends | null>(null);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    let active = true;
    setLoading(true);
    authFetch(`/api/v1/ward-ops/patients/${encodeURIComponent(mrn)}/trends`)
      .then((res) => (res.ok ? (res.json() as Promise<{trends: PatientLongitudinalTrends}>) : null))
      .then((data) => {
        if (active) setTrends(data?.trends ?? null);
      })
      .catch(() => {
        if (active) setTrends(null);
      })
      .finally(() => {
        if (active) setLoading(false);
      });
    return () => {
      active = false;
    };
  }, [mrn]);

  if (loading) {
    return (
      <div className="rounded-lg border border-slate-200 p-3.5 text-xs text-slate-500 flex items-center gap-2">
        <Loader2 className="w-3.5 h-3.5 animate-spin text-navy" />
        Computing longitudinal vitals, lab trends &amp; NEWS2 score…
      </div>
    );
  }

  if (!trends) return null;

  const sbpSeries = trends.vitalPoints
    .filter((v) => v.bpSystolic != null)
    .map((v) => ({label: v.recordedAt, value: v.bpSystolic!}));
  const hrSeries = trends.vitalPoints
    .filter((v) => v.heartRate != null)
    .map((v) => ({label: v.recordedAt, value: v.heartRate!}));
  const spo2Series = trends.vitalPoints
    .filter((v) => v.spo2Pct != null)
    .map((v) => ({label: v.recordedAt, value: v.spo2Pct!}));
  const tempSeries = trends.vitalPoints
    .filter((v) => v.temperatureC != null)
    .map((v) => ({label: v.recordedAt, value: v.temperatureC!}));

  const news2 = trends.latestNews2;
  const news2Theme = news2 ? NEWS2_STYLE[news2.riskBand] : null;

  return (
    <div className="rounded-lg border border-slate-200 p-3.5 space-y-3 text-xs bg-white">
      <div className="flex items-center justify-between gap-2">
        <div className="flex items-center gap-1.5">
          <Activity className="w-4 h-4 text-navy" />
          <h3 className="text-xs font-bold uppercase tracking-wide text-navy">
            Longitudinal Vitals, Lab Trends &amp; NEWS2
          </h3>
        </div>
        <span className="font-mono text-[11px] text-slate-500 tabular-nums">
          {trends.vitalPoints.length} vital sets · {trends.labSeries.length} lab series
        </span>
      </div>

      {/* NEWS2 Early Warning Score */}
      {news2 && news2Theme ? (
        <div className={`rounded-md border p-3 ${news2Theme.border}`}>
          <div className="flex items-center justify-between gap-2">
            <div className="flex items-center gap-2">
              {news2.riskBand === 'HIGH' && <AlertTriangle className="w-4 h-4 text-slate-700 shrink-0" />}
              <span className={`font-mono font-bold text-xs ${news2Theme.scoreText}`}>
                NEWS2 SCORE: {news2.score} · {news2Theme.label}
              </span>
            </div>
            <span className="text-[11px] font-mono text-slate-600 tabular-nums">
              RR {news2.components.respirationRate} · SpO₂ {news2.components.spo2} · BP {news2.components.systolicBp} · HR {news2.components.heartRate} · T {news2.components.temperature}
            </span>
          </div>
          <p className="mt-1 text-xs text-slate-700">{news2.clinicalResponse}</p>
        </div>
      ) : (
        <div className="rounded-md border border-slate-200 bg-slate-50 px-3 py-2 text-xs text-slate-500">
          NEWS2 score will auto-calculate once vitals (BP, HR, RR, SpO₂, Temp) are charted or OCR-scanned.
        </div>
      )}

      {/* Vitals Sparklines Grid */}
      {(sbpSeries.length > 0 || hrSeries.length > 0 || spo2Series.length > 0 || tempSeries.length > 0) && (
        <div className="grid grid-cols-2 gap-2.5">
          <div className="rounded-md border border-slate-200 p-2.5">
            <div className="text-[11px] font-semibold text-slate-500 uppercase">Systolic BP</div>
            <Sparkline values={sbpSeries} color="#0D1F3C" unit="mmHg" />
          </div>
          <div className="rounded-md border border-slate-200 p-2.5">
            <div className="text-[11px] font-semibold text-slate-500 uppercase">Heart Rate</div>
            <Sparkline values={hrSeries} color="#0E856E" unit="bpm" />
          </div>
          <div className="rounded-md border border-slate-200 p-2.5">
            <div className="text-[11px] font-semibold text-slate-500 uppercase">SpO₂</div>
            <Sparkline values={spo2Series} color="#2563EB" unit="%" />
          </div>
          <div className="rounded-md border border-slate-200 p-2.5">
            <div className="text-[11px] font-semibold text-slate-500 uppercase">Temperature</div>
            <Sparkline values={tempSeries} color="#B45309" unit="°C" />
          </div>
        </div>
      )}

      {/* Numeric Lab Trends */}
      {trends.labSeries.length > 0 && (
        <div className="space-y-2 pt-1 border-t border-slate-100">
          <div className="flex items-center gap-1.5 text-[11px] font-bold uppercase tracking-wide text-slate-500">
            <TrendingUp className="w-3.5 h-3.5 text-navy" />
            Extracted Lab Trends
          </div>
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
            {trends.labSeries.slice(0, 6).map((series) => {
              const lastPt = series.points[series.points.length - 1];
              const isFlagged = lastPt && ['HIGH', 'LOW', 'CRITICAL'].includes(lastPt.flag.toUpperCase());
              return (
                <div key={series.testName} className="rounded-md border border-slate-200 p-2.5">
                  <div className="flex items-center justify-between gap-2">
                    <span className="font-semibold text-slate-800 truncate">{series.testName}</span>
                    {isFlagged && (
                      <span className="font-mono text-[10px] font-bold text-red-700 shrink-0">
                        {lastPt.flag}
                      </span>
                    )}
                  </div>
                  <Sparkline
                    values={series.points.map((pt) => ({label: pt.recordedAt, value: pt.value}))}
                    color={isFlagged ? '#B91C1C' : '#0D1F3C'}
                    unit={series.unit}
                  />
                </div>
              );
            })}
          </div>
        </div>
      )}
    </div>
  );
}
