import {useLanguage} from '../contexts/LanguageContext.tsx';
import {useCallback, useEffect, useRef, useState} from 'react';
import {Copy, FileText, Loader2, Plus, Search, Trash2, X} from 'lucide-react';
import {authFetch} from '../lib/firebase.ts';
import type {ClinicalMacro} from '../shared/types.ts';

interface MacroPickerModalProps {
  open: boolean;
  targetFieldLabel?: string | null;
  onClose: () => void;
  onInsert: (macro: ClinicalMacro) => void;
  onToast: (msg: string) => void;
}

const CATEGORIES = ['ALL', 'SOAP', 'Assessment', 'Discharge', 'Handover', 'Consent'];

export function MacroPickerModal({
  open,
  targetFieldLabel,
  onClose,
  onInsert,
  onToast,
}: MacroPickerModalProps) {
  const {t} = useLanguage();
  const [macros, setMacros] = useState<ClinicalMacro[]>([]);
  const [loading, setLoading] = useState(false);
  const [query, setQuery] = useState('');
  const [category, setCategory] = useState('ALL');
  const [showCreate, setShowCreate] = useState(false);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const [shortcut, setShortcut] = useState('');
  const [title, setTitle] = useState('');
  const [formCategory, setFormCategory] = useState('SOAP');
  const [content, setContent] = useState('');

  const macroAbortRef = useRef<AbortController | null>(null);

  const loadMacros = useCallback(async (q = '', cat = 'ALL') => {
    macroAbortRef.current?.abort();
    const controller = new AbortController();
    macroAbortRef.current = controller;
    setLoading(true);
    try {
      const params = new URLSearchParams();
      if (q.trim()) params.set('q', q.trim());
      if (cat !== 'ALL') params.set('category', cat);
      const res = await authFetch(`/api/v1/macros?${params.toString()}`, {
        signal: controller.signal,
      });
      if (res.ok && !controller.signal.aborted) {
        const data = (await res.json()) as {macros: ClinicalMacro[]};
        setMacros(data.macros ?? []);
      }
    } catch {
      // ignore abort
    } finally {
      if (!controller.signal.aborted) setLoading(false);
    }
  }, []);

  useEffect(() => {
    if (!open) return;
    const timer = window.setTimeout(() => void loadMacros(query, category), 110);
    return () => {
      window.clearTimeout(timer);
      macroAbortRef.current?.abort();
    };
  }, [open, query, category, loadMacros]);

  if (!open) return null;

  const handleCreate = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!shortcut.trim() || !title.trim() || !content.trim()) {
      setError('Shortcut, title, and phrase content are required.');
      return;
    }
    setSaving(true);
    setError(null);
    try {
      const res = await authFetch('/api/v1/macros', {
        method: 'POST',
        headers: {'Content-Type': 'application/json'},
        body: JSON.stringify({
          shortcut: shortcut.trim(),
          title: title.trim(),
          category: formCategory,
          content: content.trim(),
          isShared: true,
        }),
      });
      if (!res.ok) {
        const err = (await res.json().catch(() => ({}))) as {error?: string};
        throw new Error(err.error || 'Could not create smart phrase.');
      }
      setShortcut('');
      setTitle('');
      setContent('');
      setShowCreate(false);
      onToast('Saved reusable smart phrase.');
      await loadMacros(query, category);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Save failed.');
    } finally {
      setSaving(false);
    }
  };

  const handleDelete = async (id: number) => {
    try {
      const res = await authFetch(`/api/v1/macros/${id}`, {method: 'DELETE'});
      if (!res.ok) {
        const d = (await res.json().catch(() => ({}))) as {error?: string};
        onToast(d.error || 'Unable to remove smart phrase.');
        return;
      }
      onToast('Removed smart phrase.');
      await loadMacros(query, category);
    } catch {
      onToast('Unable to remove smart phrase.');
    }
  };

  return (
    <div className="no-print fixed inset-0 z-50 flex items-center justify-center bg-slate-900/45 p-4">
      <div className="w-full max-w-3xl max-h-[86vh] flex flex-col bg-white border border-slate-200 rounded-md overflow-hidden">
        <div className="px-5 py-4 border-b border-slate-200 flex items-start justify-between gap-3">
          <div>
            <h2 className="text-base font-bold text-navy">{t('wsx.macrosTitle')}</h2>
            <p className="text-xs text-slate-500 mt-0.5">
              {targetFieldLabel
                ? `Insert directly into: ${targetFieldLabel}`
                : 'Select a reusable phrase to insert into your focused clinical field or copy to clipboard.'}
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="p-1.5 rounded-sm text-navy hover:bg-slate-100 cursor-pointer"
            aria-label="Close macros modal"
          >
            <X className="w-4 h-4 text-navy" />
          </button>
        </div>

        <div className="px-5 py-3 border-b border-slate-200 bg-slate-50 flex flex-wrap items-center justify-between gap-2">
          <div className="flex flex-wrap items-center gap-1.5">
            {CATEGORIES.map((cat) => (
              <button
                key={cat}
                type="button"
                onClick={() => setCategory(cat)}
                className={`px-2.5 py-1 rounded-sm text-xs font-semibold cursor-pointer ${
                  category === cat
                    ? 'bg-navy text-white'
                    : 'bg-white border border-slate-300 text-navy hover:bg-slate-100'
                }`}
              >
                {cat === 'ALL' ? 'All' : cat}
              </button>
            ))}
          </div>
          <div className="flex items-center gap-2">
            <div className="relative">
              <Search className="w-3.5 h-3.5 text-navy absolute left-2.5 top-1/2 -translate-y-1/2 pointer-events-none" />
              <input
                type="search"
                value={query}
                onChange={(e) => setQuery(e.target.value)}
                onKeyDown={(e) => {
                  if (e.key === 'Escape') setQuery('');
                }}
                placeholder="Live search .shortcut or text…"
                autoComplete="off"
                className="w-52 rounded-sm border border-slate-300 bg-white pl-8 pr-12 py-1 text-xs focus:border-navy focus:outline-none"
              />
              <div className="absolute right-1.5 top-1/2 -translate-y-1/2 flex items-center gap-1">
                {loading && <Loader2 className="w-3 h-3 text-navy animate-spin" />}
                {query && (
                  <button
                    type="button"
                    onClick={() => setQuery('')}
                    aria-label="Clear macro search"
                    className="p-0.5 rounded-sm text-slate-500 hover:bg-slate-100 hover:text-navy cursor-pointer"
                  >
                    <X className="w-3 h-3" />
                  </button>
                )}
              </div>
            </div>
            <button
              type="button"
              onClick={() => {
                setShowCreate((v) => !v);
                setError(null);
              }}
              className="inline-flex items-center gap-1 px-2.5 py-1 rounded-sm bg-navy text-xs font-semibold text-white hover:bg-navy-hover cursor-pointer"
            >
              <Plus className="w-3.5 h-3.5 text-white" />
              New Macro
            </button>
          </div>
        </div>

        <div className="flex-1 overflow-y-auto p-5 space-y-3">
          {showCreate && (
            <form
              onSubmit={handleCreate}
              className="rounded-md border border-slate-300 bg-slate-50 p-4 space-y-3 text-xs"
            >
              <div className="grid grid-cols-1 sm:grid-cols-3 gap-2.5">
                <label className="space-y-1">
                  <span className="font-semibold text-slate-700">Shortcut *</span>
                  <input
                    type="text"
                    value={shortcut}
                    onChange={(e) => setShortcut(e.target.value)}
                    placeholder=".cardiofu"
                    className="w-full rounded-sm border border-slate-300 bg-white px-2.5 py-1.5 font-mono focus:border-navy focus:outline-none"
                  />
                </label>
                <label className="space-y-1">
                  <span className="font-semibold text-slate-700">Title *</span>
                  <input
                    type="text"
                    value={title}
                    onChange={(e) => setTitle(e.target.value)}
                    placeholder="Cardiology Follow-up"
                    className="w-full rounded-sm border border-slate-300 bg-white px-2.5 py-1.5 focus:border-navy focus:outline-none"
                  />
                </label>
                <label className="space-y-1">
                  <span className="font-semibold text-slate-700">Category</span>
                  <select
                    value={formCategory}
                    onChange={(e) => setFormCategory(e.target.value)}
                    className="w-full rounded-sm border border-slate-300 bg-white px-2.5 py-1.5 focus:border-navy focus:outline-none"
                  >
                    {CATEGORIES.filter((c) => c !== 'ALL').map((cat) => (
                      <option key={cat} value={cat}>
                        {cat}
                      </option>
                    ))}
                  </select>
                </label>
              </div>
              <label className="block space-y-1">
                <span className="font-semibold text-slate-700">Smart Phrase Content *</span>
                <textarea
                  rows={3}
                  value={content}
                  onChange={(e) => setContent(e.target.value)}
                  placeholder="Enter reusable clinical wording…"
                  className="w-full rounded-sm border border-slate-300 bg-white px-2.5 py-1.5 focus:border-navy focus:outline-none"
                />
              </label>
              {error && <div className="text-red-700 font-medium">{error}</div>}
              <div className="flex justify-end gap-2">
                <button
                  type="button"
                  onClick={() => setShowCreate(false)}
                  className="px-3 py-1 rounded-sm border border-slate-300 bg-white font-semibold text-navy cursor-pointer"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={saving}
                  className="inline-flex items-center gap-1 px-3 py-1 rounded-sm bg-navy font-semibold text-white hover:bg-navy-hover disabled:opacity-50 cursor-pointer"
                >
                  {saving && <Loader2 className="w-3 h-3 animate-spin text-white" />}
                  Save Macro
                </button>
              </div>
            </form>
          )}

          {loading ? (
            <div className="py-10 flex items-center justify-center text-xs text-slate-500">
              <Loader2 className="w-4 h-4 mr-2 animate-spin text-navy" />
              Loading smart phrases…
            </div>
          ) : macros.length === 0 ? (
            <div className="py-10 text-center text-xs text-slate-500">
              No smart phrases match your search.
            </div>
          ) : (
            <div className="space-y-2">
              {macros.map((m) => (
                <div
                  key={m.id}
                  className="rounded-md border border-slate-200 p-3.5 hover:border-navy/40 transition-colors"
                >
                  <div className="flex flex-wrap items-start justify-between gap-2">
                    <div className="min-w-0 flex-1">
                      <div className="flex flex-wrap items-center gap-2">
                        <span className="font-mono text-xs font-bold text-navy">
                          {m.shortcut}
                        </span>
                        <span className="text-xs font-semibold text-slate-900">{m.title}</span>
                        <span className="text-xs font-medium uppercase text-slate-500">
                          · {m.category}
                        </span>
                      </div>
                      <p className="mt-1.5 text-xs text-slate-600 whitespace-pre-line leading-relaxed">
                        {m.content}
                      </p>
                    </div>
                    <div className="flex items-center gap-1.5 shrink-0">
                      <button
                        type="button"
                        onClick={() => {
                          void navigator.clipboard?.writeText(m.content);
                          onToast(`Copied ${m.shortcut} to clipboard.`);
                        }}
                        className="p-1.5 rounded-sm border border-slate-300 bg-white text-navy hover:bg-slate-50 cursor-pointer"
                        title="Copy phrase"
                        aria-label={`Copy ${m.shortcut}`}
                      >
                        <Copy className="w-3.5 h-3.5 text-navy" />
                      </button>
                      <button
                        type="button"
                        onClick={() => {
                          onInsert(m);
                          onClose();
                        }}
                        className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-sm bg-navy text-xs font-semibold text-white hover:bg-navy-hover cursor-pointer"
                      >
                        <FileText className="w-3 h-3 text-white" />
                        Insert
                      </button>
                      <button
                        type="button"
                        onClick={() => void handleDelete(m.id)}
                        className="p-1.5 rounded-sm border border-slate-300 bg-white text-navy hover:bg-red-50 hover:text-red-700 cursor-pointer"
                        title="Delete macro"
                        aria-label={`Delete ${m.shortcut}`}
                      >
                        <Trash2 className="w-3.5 h-3.5" />
                      </button>
                    </div>
                  </div>
                </div>
              ))}
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
