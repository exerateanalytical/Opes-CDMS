import {useEffect, useState} from 'react';
import {Check, Code2, Search, ShieldAlert, X} from 'lucide-react';
import {authFetch} from '../lib/firebase.ts';
import type {TerminologySystem} from '../shared/terminology-seed.ts';

export interface TerminologyCodeItem {
  id: number;
  system: TerminologySystem;
  code: string;
  display: string;
  category: string;
  isNotifiableIdsr: boolean;
  defaultSeverity: string;
  unit: string;
  refRange: string;
}

interface ClinicalTerminologyPickerProps {
  onSelect: (item: TerminologyCodeItem) => void;
  onClose: () => void;
  initialSystem?: TerminologySystem | 'ALL';
}

const SYSTEMS: Array<{id: TerminologySystem | 'ALL'; label: string}> = [
  {id: 'ALL', label: 'All Standards'},
  {id: 'ICD10', label: 'ICD-10'},
  {id: 'LOINC', label: 'LOINC Labs'},
  {id: 'SNOMED', label: 'SNOMED CT'},
  {id: 'RXNORM', label: 'RxNorm Meds'},
];

export function ClinicalTerminologyPicker({
  onSelect,
  onClose,
  initialSystem = 'ALL',
}: ClinicalTerminologyPickerProps) {
  const [query, setQuery] = useState('');
  const [system, setSystem] = useState<TerminologySystem | 'ALL'>(initialSystem);
  const [idsrOnly, setIdsrOnly] = useState(false);
  const [items, setItems] = useState<TerminologyCodeItem[]>([]);
  const [loading, setLoading] = useState(false);

  useEffect(() => {
    let active = true;
    const timer = setTimeout(() => {
      setLoading(true);
      const params = new URLSearchParams();
      if (query.trim()) params.set('q', query.trim());
      if (system !== 'ALL') params.set('system', system);
      if (idsrOnly) params.set('idsrOnly', '1');
      params.set('limit', '50');
      authFetch(`/api/v1/terminology/search?${params.toString()}`)
        .then((r) => (r.ok ? r.json() : null))
        .then((data: {items?: TerminologyCodeItem[]} | null) => {
          if (active && data?.items) setItems(data.items);
        })
        .catch(() => {})
        .finally(() => {
          if (active) setLoading(false);
        });
    }, 150);
    return () => {
      active = false;
      clearTimeout(timer);
    };
  }, [query, system, idsrOnly]);

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-navy/45 p-4">
      <div className="w-full max-w-2xl max-h-[86vh] flex flex-col bg-white border border-slate-200 rounded-md overflow-hidden">
        <div className="px-5 py-3.5 bg-navy text-white flex items-center justify-between">
          <div className="flex items-center gap-2.5">
            <Code2 className="w-4 h-4 text-[#14B8A6]" />
            <div>
              <h2 className="text-sm font-bold">Clinical Terminology Picker</h2>
              <p className="text-xs text-slate-300">
                ICD-10, LOINC, SNOMED CT &amp; RxNorm WHO Essential Medicines
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="p-1.5 text-slate-300 hover:text-white hover:bg-white/10 rounded-md cursor-pointer"
            aria-label="Close"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        <div className="p-4 border-b border-slate-200 bg-slate-50 space-y-3">
          <div className="relative">
            <Search className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
            <input
              type="text"
              autoFocus
              value={query}
              onChange={(e) => setQuery(e.target.value)}
              placeholder="Search code or description (e.g. Malaria, B50.9, Hemoglobin, Artesunate)..."
              className="w-full h-10 pl-9 pr-3 rounded-md border border-slate-300 bg-white text-sm text-slate-900 focus:border-navy focus:outline-none"
            />
          </div>
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div className="flex flex-wrap items-center gap-1.5">
              {SYSTEMS.map((s) => (
                <button
                  key={s.id}
                  type="button"
                  onClick={() => setSystem(s.id)}
                  className={`h-8 px-2.5 rounded-md border text-xs font-semibold whitespace-nowrap cursor-pointer ${
                    system === s.id
                      ? 'bg-navy text-white border-navy'
                      : 'bg-white text-slate-700 border-slate-300 hover:border-navy'
                  }`}
                >
                  {s.label}
                </button>
              ))}
            </div>
            <label className="inline-flex items-center gap-2 text-xs font-medium text-slate-700 cursor-pointer">
              <input
                type="checkbox"
                checked={idsrOnly}
                onChange={(e) => setIdsrOnly(e.target.checked)}
                className="rounded border-slate-300"
              />
              <span>WHO IDSR Notifiable Only</span>
            </label>
          </div>
        </div>

        <div className="flex-1 overflow-y-auto divide-y divide-slate-100">
          {loading && items.length === 0 ? (
            <div className="p-8 text-center text-xs text-slate-500">Searching clinical terminology…</div>
          ) : items.length === 0 ? (
            <div className="p-8 text-center text-xs text-slate-500">
              No matching ICD-10, LOINC, SNOMED CT, or RxNorm codes found.
            </div>
          ) : (
            items.map((item) => (
              <button
                key={`${item.system}-${item.code}`}
                type="button"
                onClick={() => onSelect(item)}
                className="w-full px-5 py-3 text-left hover:bg-slate-50 flex items-start justify-between gap-4 cursor-pointer"
              >
                <div className="min-w-0 space-y-1">
                  <div className="flex flex-wrap items-center gap-2">
                    <span className="font-mono text-xs font-bold text-navy bg-slate-100 border border-slate-200 px-1.5 py-0.5 rounded">
                      {item.system}: {item.code}
                    </span>
                    <span className="text-xs font-medium text-slate-500">{item.category}</span>
                    {item.isNotifiableIdsr && (
                      <span className="inline-flex items-center gap-1 text-xs font-semibold text-red-700 bg-red-50 border border-red-200 px-1.5 py-0.5 rounded">
                        <ShieldAlert className="w-3 h-3" />
                        IDSR Notifiable
                      </span>
                    )}
                  </div>
                  <div className="text-sm font-medium text-slate-900">{item.display}</div>
                  {(item.unit || item.refRange) && (
                    <div className="text-xs text-slate-500 tabular-nums">
                      {item.unit ? `Unit: ${item.unit}` : ''}
                      {item.unit && item.refRange ? ' · ' : ''}
                      {item.refRange ? `Ref: ${item.refRange}` : ''}
                    </div>
                  )}
                </div>
                <span className="inline-flex items-center gap-1 text-xs font-semibold text-navy shrink-0 mt-1">
                  <Check className="w-3.5 h-3.5" />
                  Insert
                </span>
              </button>
            ))
          )}
        </div>
      </div>
    </div>
  );
}
