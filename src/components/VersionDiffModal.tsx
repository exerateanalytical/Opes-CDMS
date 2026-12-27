import {useLanguage} from '../contexts/LanguageContext.tsx';
import {useMemo, useState} from 'react';
import {GitCompareArrows, X} from 'lucide-react';
import type {CustomFieldDef, DocumentTemplate, DocumentVersion} from '../shared/types.ts';
import {CUSTOM_FIELDS_KEY, EXTRA_LINES_KEY} from '../shared/types.ts';

interface VersionDiffModalProps {
  documentUid: string;
  template: DocumentTemplate;
  versions: DocumentVersion[];
  onClose: () => void;
}

function formatDiffValue(val: unknown): string {
  if (val === null || val === undefined || val === '') return '—';
  if (typeof val === 'boolean') return val ? 'Yes' : 'No';
  if (typeof val === 'string' || typeof val === 'number') return String(val);
  try {
    return JSON.stringify(val, null, 2);
  } catch {
    return String(val);
  }
}

export function VersionDiffModal({
  documentUid,
  template,
  versions,
  onClose,
}: VersionDiffModalProps) {
  const {t} = useLanguage();
  const sorted = useMemo(
    () => [...versions].sort((a, b) => a.versionNumber - b.versionNumber),
    [versions],
  );
  const [leftVersionNum, setLeftVersionNum] = useState<number>(
    sorted.length >= 2 ? sorted[sorted.length - 2].versionNumber : sorted[0]?.versionNumber ?? 1,
  );
  const [rightVersionNum, setRightVersionNum] = useState<number>(
    sorted[sorted.length - 1]?.versionNumber ?? 1,
  );
  const [showUnchanged, setShowUnchanged] = useState(false);

  const leftVer = sorted.find((v) => v.versionNumber === leftVersionNum) ?? sorted[0];
  const rightVer = sorted.find((v) => v.versionNumber === rightVersionNum) ?? sorted[sorted.length - 1];

  const fieldLabelMap = useMemo(() => {
    const map = new Map<string, string>();
    for (const sec of template.schemaJson.sections) {
      for (const f of sec.fields) {
        map.set(f.key, `${sec.title} · ${f.label}`);
      }
    }
    const collectCustom = (data?: Record<string, unknown>) => {
      const list = data?.[CUSTOM_FIELDS_KEY];
      if (!Array.isArray(list)) return;
      for (const cf of list as CustomFieldDef[]) {
        if (cf?.key && cf?.label) map.set(cf.key, `Custom · ${cf.label}`);
      }
    };
    collectCustom(leftVer?.formData);
    collectCustom(rightVer?.formData);
    return map;
  }, [template, leftVer, rightVer]);

  const rows = useMemo(() => {
    const keys = new Set<string>([
      ...Object.keys(leftVer?.formData ?? {}),
      ...Object.keys(rightVer?.formData ?? {}),
    ]);
    keys.delete(CUSTOM_FIELDS_KEY);
    keys.delete(EXTRA_LINES_KEY);

    return Array.from(keys)
      .sort()
      .map((key) => {
        const beforeRaw = leftVer?.formData?.[key];
        const afterRaw = rightVer?.formData?.[key];
        const before = formatDiffValue(beforeRaw);
        const after = formatDiffValue(afterRaw);
        let kind: 'unchanged' | 'added' | 'removed' | 'changed' = 'unchanged';
        if (before !== after) {
          if (before === '—') kind = 'added';
          else if (after === '—') kind = 'removed';
          else kind = 'changed';
        }
        return {
          key,
          label: fieldLabelMap.get(key) ?? key,
          before,
          after,
          kind,
        };
      });
  }, [leftVer, rightVer, fieldLabelMap]);

  const visibleRows = showUnchanged ? rows : rows.filter((r) => r.kind !== 'unchanged');
  const changedCount = rows.filter((r) => r.kind !== 'unchanged').length;

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/45 backdrop-blur-[2px] p-2 sm:p-4">
      <div className="glass-modal-surface w-full max-w-5xl max-h-[90vh] flex flex-col rounded-xl border border-slate-200 bg-white overflow-hidden">
        <div className="glass-chrome flex items-center justify-between gap-4 px-4 sm:px-5 py-4 border-b border-slate-200">
          <div className="flex items-center gap-2.5">
            <GitCompareArrows className="w-5 h-5 text-navy" />
            <div>
              <h2 className="text-base font-bold text-navy">{t('wsx.diffTitle')}</h2>
              <p className="text-xs text-slate-600 font-mono tabular-nums">
                {documentUid} · {changedCount} field{changedCount === 1 ? '' : 's'} changed
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close comparison"
            className="text-navy hover:opacity-70 cursor-pointer"
          >
            <X className="w-4 h-4 text-navy" />
          </button>
        </div>

        <div className="px-5 py-3 border-b border-slate-200 flex flex-wrap items-center justify-between gap-3 bg-white">
          <div className="flex flex-wrap items-center gap-3 text-xs">
            <label className="inline-flex items-center gap-2">
              <span className="font-semibold text-navy">Base:</span>
              <select
                value={leftVersionNum}
                onChange={(e) => setLeftVersionNum(Number(e.target.value))}
                className="rounded-sm border border-slate-300 px-2.5 py-1.5 text-xs bg-white font-mono text-slate-900 focus:border-navy focus:outline-none"
              >
                {sorted.map((v) => (
                  <option key={v.id} value={v.versionNumber}>
                    v{v.versionNumber} · {v.editedByName} ({v.status})
                  </option>
                ))}
              </select>
            </label>
            <label className="inline-flex items-center gap-2">
              <span className="font-semibold text-navy">Compare:</span>
              <select
                value={rightVersionNum}
                onChange={(e) => setRightVersionNum(Number(e.target.value))}
                className="rounded-sm border border-slate-300 px-2.5 py-1.5 text-xs bg-white font-mono text-slate-900 focus:border-navy focus:outline-none"
              >
                {sorted.map((v) => (
                  <option key={v.id} value={v.versionNumber}>
                    v{v.versionNumber} · {v.editedByName} ({v.status})
                  </option>
                ))}
              </select>
            </label>
          </div>
          <label className="inline-flex items-center gap-2 text-xs text-slate-700 cursor-pointer">
            <input
              type="checkbox"
              checked={showUnchanged}
              onChange={(e) => setShowUnchanged(e.target.checked)}
              className="w-3.5 h-3.5 accent-navy"
            />
            Show unchanged fields ({rows.length - changedCount})
          </label>
        </div>

        <div className="overflow-auto flex-1">
          {visibleRows.length === 0 ? (
            <div className="p-10 text-center text-xs text-slate-500">
              No field differences found between v{leftVersionNum} and v{rightVersionNum}.
            </div>
          ) : (
            <table className="w-full min-w-[640px] text-left border-collapse text-xs">
              <thead>
                <tr className="bg-white border-b border-slate-200 text-xs font-semibold text-slate-600 sticky top-0">
                  <th className="py-2.5 px-4 w-[28%]">Field</th>
                  <th className="py-2.5 px-4 w-[10%]">Change</th>
                  <th className="py-2.5 px-4 w-[31%]">v{leftVersionNum}</th>
                  <th className="py-2.5 px-4 w-[31%]">v{rightVersionNum}</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-200 align-top">
                {visibleRows.map((row) => (
                  <tr key={row.key}>
                    <td className="py-2.5 px-4 font-medium text-slate-900">{row.label}</td>
                    <td className="py-2.5 px-4 font-mono text-xs uppercase font-semibold text-navy">
                      {row.kind}
                    </td>
                    <td
                      className={`py-2.5 px-4 font-mono whitespace-pre-wrap break-words text-xs ${
                        row.kind === 'removed' || row.kind === 'changed'
                          ? 'bg-red-50/70 text-red-900'
                          : 'text-slate-600'
                      }`}
                    >
                      {row.before}
                    </td>
                    <td
                      className={`py-2.5 px-4 font-mono whitespace-pre-wrap break-words text-xs ${
                        row.kind === 'added' || row.kind === 'changed'
                          ? 'bg-emerald-50/70 text-emerald-950'
                          : 'text-slate-600'
                      }`}
                    >
                      {row.after}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          )}
        </div>
      </div>
    </div>
  );
}
