import {useLanguage} from '../contexts/LanguageContext.tsx';
import {useState} from 'react';
import {Check, Wand2, X} from 'lucide-react';
import {authFetch} from '../lib/firebase.ts';
import type {DocumentTemplate, FieldSuggestionItem} from '../shared/types.ts';

interface FieldSuggestModalProps {
  template: DocumentTemplate;
  formData: Record<string, unknown>;
  onApplyField: (fieldKey: string, value: unknown) => void;
  onClose: () => void;
}

export function FieldSuggestModal({
  template,
  formData,
  onApplyField,
  onClose,
}: FieldSuggestModalProps) {
  const {t} = useLanguage();
  const [context, setContext] = useState('');
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [suggestions, setSuggestions] = useState<FieldSuggestionItem[]>([]);
  const [appliedKeys, setAppliedKeys] = useState<Set<string>>(new Set());

  const coerceValue = (fieldKey: string, raw: string): unknown => {
    for (const sec of template.schemaJson.sections) {
      const f = sec.fields.find((item) => item.key === fieldKey);
      if (f && (f.type === 'checkbox' || f.type === 'checklist_row')) {
        return raw.toLowerCase() === 'true' || raw.toLowerCase() === 'yes';
      }
    }
    return raw;
  };

  const handleGenerate = async () => {
    setLoading(true);
    setError(null);
    setAppliedKeys(new Set());
    try {
      const res = await authFetch('/api/v1/ai/suggest-fields', {
        method: 'POST',
        body: JSON.stringify({
          templateCode: template.code,
          formData,
          clinicalContext: context,
        }),
      });
      const body = (await res.json().catch(() => ({}))) as {
        suggestions?: FieldSuggestionItem[];
        error?: string;
      };
      if (!res.ok) {
        throw new Error(body.error ?? 'Failed to generate field suggestions.');
      }
      setSuggestions(body.suggestions ?? []);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to generate suggestions.');
    } finally {
      setLoading(false);
    }
  };

  const applyOne = (item: FieldSuggestionItem) => {
    onApplyField(item.fieldKey, coerceValue(item.fieldKey, item.suggestedValue));
    setAppliedKeys((prev) => new Set(prev).add(item.fieldKey));
  };

  const applyAll = () => {
    const next = new Set(appliedKeys);
    for (const item of suggestions) {
      onApplyField(item.fieldKey, coerceValue(item.fieldKey, item.suggestedValue));
      next.add(item.fieldKey);
    }
    setAppliedKeys(next);
  };

  return (
    <div
      className="no-print fixed inset-0 z-50 flex items-center justify-center bg-slate-900/50 p-4"
      role="dialog"
      aria-modal="true"
      aria-label="Form Field Suggestions"
      onClick={(e) => {
        if (e.target === e.currentTarget) onClose();
      }}
    >
      <div className="w-full max-w-2xl max-h-[88vh] bg-white border border-slate-300 rounded-md flex flex-col overflow-hidden">
        <div className="px-5 py-3.5 border-b border-slate-200 flex items-center justify-between shrink-0">
          <div>
            <h2 className="text-sm font-bold text-navy flex items-center gap-1.5">
              <Wand2 className="w-4 h-4 text-navy" />
              Smart Form Field Suggestions
            </h2>
            <p className="text-xs text-slate-500 mt-0.5">
              Draft suggestions for blank fields on <span className="font-mono">{template.code}</span>. Review every item before applying.
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="p-1 text-navy hover:bg-slate-100 rounded-sm cursor-pointer"
            aria-label={t('wsx.close')}
          >
            <X className="w-4 h-4 text-navy" />
          </button>
        </div>

        <div className="p-5 overflow-y-auto space-y-4 flex-1">
          <div>
            <label className="block text-xs font-semibold text-slate-700 mb-1">
              Brief Clinical Context / Dictation (optional)
            </label>
            <textarea
              rows={3}
              value={context}
              onChange={(e) => setContext(e.target.value)}
              placeholder="e.g., 42yo presenting with 2 days of productive cough and fever; hemodynamically stable; starting oral amoxicillin..."
              className="w-full rounded-sm border border-slate-300 px-3 py-2 text-xs focus:border-navy focus:outline-none"
            />
            <div className="mt-2 flex items-center justify-between gap-2">
              <span className="text-xs text-slate-500">
                Patient identifiers are never fabricated. Suggestions apply only when you click Apply.
              </span>
              <button
                type="button"
                disabled={loading}
                onClick={() => void handleGenerate()}
                className="px-4 py-1.5 rounded-sm bg-navy text-xs font-semibold text-white hover:bg-navy-hover disabled:opacity-60 whitespace-nowrap cursor-pointer shrink-0"
              >
                {loading ? 'Generating…' : 'Generate Suggestions'}
              </button>
            </div>
          </div>

          {error && (
            <div className="rounded-sm border border-red-200 bg-red-50 px-3 py-2 text-xs text-red-800">
              {error}
            </div>
          )}

          {suggestions.length > 0 && (
            <div className="space-y-2.5 pt-2 border-t border-slate-200">
              <div className="flex items-center justify-between">
                <span className="text-xs font-bold text-navy">
                  {suggestions.length} Suggested Field Drafts
                </span>
                <button
                  type="button"
                  onClick={applyAll}
                  className="px-2.5 py-1 rounded-sm bg-navy text-xs font-semibold text-white hover:bg-navy-hover cursor-pointer"
                >
                  Apply All
                </button>
              </div>

              {suggestions.map((item) => {
                const isApplied = appliedKeys.has(item.fieldKey);
                return (
                  <div
                    key={item.fieldKey}
                    className="border border-slate-200 rounded-sm p-3 bg-slate-50/50 space-y-1.5"
                  >
                    <div className="flex items-start justify-between gap-3">
                      <div className="min-w-0">
                        <div className="text-xs font-bold text-slate-900">{item.label}</div>
                        <div className="text-xs font-mono text-slate-400">{item.fieldKey}</div>
                      </div>
                      <button
                        type="button"
                        disabled={isApplied}
                        onClick={() => applyOne(item)}
                        className={`inline-flex items-center gap-1 px-2.5 py-1 rounded-sm text-xs font-semibold shrink-0 cursor-pointer ${
                          isApplied
                            ? 'bg-slate-100 text-navy border border-navy/30'
                            : 'bg-navy text-white hover:bg-navy-hover'
                        }`}
                      >
                        {isApplied ? (
                          <>
                            <Check className="w-3 h-3 text-navy" />
                            Applied
                          </>
                        ) : (
                          'Apply'
                        )}
                      </button>
                    </div>
                    <div className="text-xs text-slate-800 bg-white border border-slate-200 rounded-sm px-2.5 py-1.5">
                      {item.suggestedValue}
                    </div>
                    {item.rationale && (
                      <div className="text-xs text-slate-500">{item.rationale}</div>
                    )}
                  </div>
                );
              })}
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
