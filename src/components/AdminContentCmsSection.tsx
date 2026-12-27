import {useCallback, useEffect, useState} from 'react';
import {
  BookOpen,
  Bot,
  ExternalLink,
  FileCode2,
  HelpCircle,
  Plus,
  RotateCcw,
  Save,
  Search,
  Trash2,
} from 'lucide-react';
import {apiFetch} from '../lib/api.ts';
import type {PublicFaqItem} from '../shared/public-seo-data.ts';
import type {HowToGuide} from '../shared/how-to-guides.ts';

interface AdminContentCmsSectionProps {
  onNotice: (tone: 'ok' | 'err', text: string) => void;
}

const FAQ_CATEGORIES: PublicFaqItem['category'][] = [
  'Forms',
  'Certificates',
  'Verification',
  'Compliance',
  'Interoperability',
  'EnterpriseDMS',
  'OfflinePrint',
  'Deployment',
];

const HOWTO_ROLES: HowToGuide['role'][] = [
  'Clinicians',
  'Medical Records & HIM',
  'Hospital Admins',
  'IT & Interoperability',
];

export function AdminContentCmsSection({onNotice}: AdminContentCmsSectionProps) {
  const [subTab, setSubTab] = useState<'faq' | 'howto' | 'robots' | 'llms'>('faq');
  const [loading, setLoading] = useState(false);
  const [saving, setSaving] = useState(false);

  // FAQ state
  const [faqs, setFaqs] = useState<PublicFaqItem[]>([]);
  const [faqCustomized, setFaqCustomized] = useState(false);
  const [faqSearch, setFaqSearch] = useState('');
  const [editingFaqIdx, setEditingFaqIdx] = useState<number | null>(null);

  // How-To state
  const [guides, setGuides] = useState<HowToGuide[]>([]);
  const [guidesCustomized, setGuidesCustomized] = useState(false);
  const [guideSearch, setGuideSearch] = useState('');
  const [editingGuideIdx, setEditingGuideIdx] = useState<number | null>(null);

  // robots.txt & llms.txt state
  const [robotsTxt, setRobotsTxt] = useState('');
  const [robotsCustomized, setRobotsCustomized] = useState(false);
  const [llmsTxt, setLlmsTxt] = useState('');
  const [llmsCustomized, setLlmsCustomized] = useState(false);

  const loadAll = useCallback(async () => {
    setLoading(true);
    try {
      const [faqRes, htRes, robotsRes, llmsRes] = await Promise.all([
        apiFetch<{items: PublicFaqItem[]; isCustomized: boolean}>('/api/v1/public/content/faq'),
        apiFetch<{items: HowToGuide[]; isCustomized: boolean}>('/api/v1/public/content/how-to'),
        apiFetch<{content: string; isCustomized: boolean}>('/api/v1/admin/cpanel/content/robots'),
        apiFetch<{content: string; isCustomized: boolean}>('/api/v1/admin/cpanel/content/llms'),
      ]);
      setFaqs(faqRes.items || []);
      setFaqCustomized(Boolean(faqRes.isCustomized));
      setGuides(htRes.items || []);
      setGuidesCustomized(Boolean(htRes.isCustomized));
      setRobotsTxt(robotsRes.content || '');
      setRobotsCustomized(Boolean(robotsRes.isCustomized));
      setLlmsTxt(llmsRes.content || '');
      setLlmsCustomized(Boolean(llmsRes.isCustomized));
    } catch (err) {
      onNotice('err', err instanceof Error ? err.message : 'Unable to load public CMS content.');
    } finally {
      setLoading(false);
    }
  }, [onNotice]);

  useEffect(() => {
    void loadAll();
  }, [loadAll]);

  const handleSaveRobots = async (contentToSave: string) => {
    setSaving(true);
    try {
      const res = await apiFetch<{content: string; isCustomized: boolean}>(
        '/api/v1/admin/cpanel/content/robots',
        {method: 'PUT', body: JSON.stringify({content: contentToSave})},
      );
      setRobotsTxt(res.content);
      setRobotsCustomized(Boolean(res.isCustomized));
      onNotice('ok', contentToSave.trim() ? 'robots.txt saved and live.' : 'robots.txt reset to dynamic defaults.');
    } catch (err) {
      onNotice('err', err instanceof Error ? err.message : 'Unable to save robots.txt.');
    } finally {
      setSaving(false);
    }
  };

  const handleSaveLlms = async (contentToSave: string) => {
    setSaving(true);
    try {
      const res = await apiFetch<{content: string; isCustomized: boolean}>(
        '/api/v1/admin/cpanel/content/llms',
        {method: 'PUT', body: JSON.stringify({content: contentToSave})},
      );
      setLlmsTxt(res.content);
      setLlmsCustomized(Boolean(res.isCustomized));
      onNotice('ok', contentToSave.trim() ? 'llms.txt saved and live.' : 'llms.txt reset to dynamic defaults.');
    } catch (err) {
      onNotice('err', err instanceof Error ? err.message : 'Unable to save llms.txt.');
    } finally {
      setSaving(false);
    }
  };

  const handleSaveFaqs = async (itemsToSave: PublicFaqItem[]) => {
    setSaving(true);
    try {
      const res = await apiFetch<{items: PublicFaqItem[]; isCustomized: boolean}>(
        '/api/v1/admin/cpanel/content/faq',
        {method: 'PUT', body: JSON.stringify({items: itemsToSave})},
      );
      setFaqs(res.items || []);
      setFaqCustomized(Boolean(res.isCustomized));
      onNotice('ok', itemsToSave.length === 0 ? 'FAQ reset to built-in defaults.' : `Saved ${res.items.length} FAQ items.`);
    } catch (err) {
      onNotice('err', err instanceof Error ? err.message : 'Unable to save FAQ items.');
    } finally {
      setSaving(false);
    }
  };

  const handleSaveGuides = async (itemsToSave: HowToGuide[]) => {
    setSaving(true);
    try {
      const res = await apiFetch<{items: HowToGuide[]; isCustomized: boolean}>(
        '/api/v1/admin/cpanel/content/how-to',
        {method: 'PUT', body: JSON.stringify({items: itemsToSave})},
      );
      setGuides(res.items || []);
      setGuidesCustomized(Boolean(res.isCustomized));
      onNotice('ok', itemsToSave.length === 0 ? 'How-To guides reset to built-in defaults.' : `Saved ${res.items.length} How-To playbooks.`);
    } catch (err) {
      onNotice('err', err instanceof Error ? err.message : 'Unable to save How-To playbooks.');
    } finally {
      setSaving(false);
    }
  };

  const filteredFaqs = faqs
    .map((item, idx) => ({item, idx}))
    .filter(({item}) => {
      const q = faqSearch.trim().toLowerCase();
      if (!q) return true;
      return `${item.question} ${item.answer} ${item.category}`.toLowerCase().includes(q);
    });

  const filteredGuides = guides
    .map((item, idx) => ({item, idx}))
    .filter(({item}) => {
      const q = guideSearch.trim().toLowerCase();
      if (!q) return true;
      return `${item.title} ${item.summary} ${item.role} ${item.slug}`.toLowerCase().includes(q);
    });

  return (
    <div className="space-y-5">
      <div>
        <h2 className="font-display text-xl font-bold text-navy tracking-tight">Public Content, robots.txt &amp; llms.txt Editors</h2>
        <p className="text-xs text-slate-600 mt-0.5">
          Edit live <span className="font-mono">/faq</span>, <span className="font-mono">/how-to</span>, <span className="font-mono">/robots.txt</span>, and <span className="font-mono">/llms.txt</span> without redeploying code.
        </p>
      </div>

      <div className="flex flex-wrap gap-2 border-b border-slate-200 pb-2.5">
        <button
          type="button"
          onClick={() => setSubTab('faq')}
          className={`inline-flex items-center gap-1.5 min-h-[36px] px-3 py-1.5 rounded-md border text-xs font-semibold cursor-pointer whitespace-nowrap ${
            subTab === 'faq' ? 'border-navy bg-navy text-white' : 'border-slate-200 bg-white text-slate-700 hover:border-navy'
          }`}
        >
          <HelpCircle className="w-3.5 h-3.5" />
          FAQ Editor ({faqs.length})
        </button>
        <button
          type="button"
          onClick={() => setSubTab('howto')}
          className={`inline-flex items-center gap-1.5 min-h-[36px] px-3 py-1.5 rounded-md border text-xs font-semibold cursor-pointer whitespace-nowrap ${
            subTab === 'howto' ? 'border-navy bg-navy text-white' : 'border-slate-200 bg-white text-slate-700 hover:border-navy'
          }`}
        >
          <BookOpen className="w-3.5 h-3.5" />
          How-To Playbooks ({guides.length})
        </button>
        <button
          type="button"
          onClick={() => setSubTab('robots')}
          className={`inline-flex items-center gap-1.5 min-h-[36px] px-3 py-1.5 rounded-md border text-xs font-semibold cursor-pointer whitespace-nowrap ${
            subTab === 'robots' ? 'border-navy bg-navy text-white' : 'border-slate-200 bg-white text-slate-700 hover:border-navy'
          }`}
        >
          <Bot className="w-3.5 h-3.5" />
          robots.txt
        </button>
        <button
          type="button"
          onClick={() => setSubTab('llms')}
          className={`inline-flex items-center gap-1.5 min-h-[36px] px-3 py-1.5 rounded-md border text-xs font-semibold cursor-pointer whitespace-nowrap ${
            subTab === 'llms' ? 'border-navy bg-navy text-white' : 'border-slate-200 bg-white text-slate-700 hover:border-navy'
          }`}
        >
          <FileCode2 className="w-3.5 h-3.5" />
          llms.txt
        </button>
      </div>

      {loading && <div className="text-xs text-slate-500">Loading content...</div>}

      {/* ── FAQ Editor ────────────────────────────────────────────────────── */}
      {subTab === 'faq' && (
        <div className="space-y-4">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div className="relative w-full sm:w-auto sm:flex-1 sm:min-w-[220px] sm:max-w-sm">
              <Search className="w-3.5 h-3.5 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
              <input
                type="text"
                value={faqSearch}
                onChange={(e) => setFaqSearch(e.target.value)}
                placeholder="Search FAQ items..."
                className="w-full h-9 pl-8 pr-3 rounded-md border border-slate-300 text-xs focus:border-navy focus:outline-none"
              />
            </div>
            <div className="flex flex-wrap items-center gap-2">
              <button
                type="button"
                onClick={() => {
                  const newItem: PublicFaqItem = {
                    id: `custom-${Date.now()}`,
                    category: 'Forms',
                    question: 'New question',
                    answer: 'Enter a clear, direct answer here.',
                  };
                  setFaqs((prev) => [newItem, ...prev]);
                  setEditingFaqIdx(0);
                }}
                className="inline-flex items-center gap-1.5 h-9 px-3 rounded-md border border-slate-300 bg-white text-xs font-semibold text-navy hover:border-navy cursor-pointer"
              >
                <Plus className="w-3.5 h-3.5" />
                Add Question
              </button>
              {faqCustomized && (
                <button
                  type="button"
                  disabled={saving}
                  onClick={() => void handleSaveFaqs([])}
                  className="inline-flex items-center gap-1.5 h-9 px-3 rounded-md border border-amber-300 bg-amber-50 text-xs font-semibold text-amber-900 hover:bg-amber-100 cursor-pointer"
                >
                  <RotateCcw className="w-3.5 h-3.5" />
                  Reset Defaults
                </button>
              )}
              <button
                type="button"
                disabled={saving}
                onClick={() => void handleSaveFaqs(faqs)}
                className="inline-flex items-center gap-1.5 h-9 px-4 rounded-md bg-navy text-white text-xs font-semibold hover:bg-navy-hover cursor-pointer disabled:opacity-50"
              >
                <Save className="w-3.5 h-3.5" />
                {saving ? 'Saving...' : 'Publish FAQ Changes'}
              </button>
            </div>
          </div>

          <div className="space-y-2.5">
            {filteredFaqs.map(({item, idx}) => {
              const isOpen = editingFaqIdx === idx;
              return (
                <div key={item.id} className="rounded-md border border-slate-200 bg-white p-3.5 space-y-3">
                  <div className="flex items-start justify-between gap-3">
                    <button
                      type="button"
                      onClick={() => setEditingFaqIdx(isOpen ? null : idx)}
                      className="text-left flex-1 min-w-0 cursor-pointer"
                    >
                      <div className="text-[11px] font-mono text-teal-800 font-semibold">{item.category}</div>
                      <div className="text-sm font-bold text-slate-900 truncate">{item.question}</div>
                    </button>
                    <button
                      type="button"
                      onClick={() => {
                        setFaqs((prev) => prev.filter((_, i) => i !== idx));
                        setEditingFaqIdx(null);
                      }}
                      className="p-1.5 rounded-md border border-red-200 text-red-700 hover:bg-red-50 cursor-pointer shrink-0"
                    >
                      <Trash2 className="w-3.5 h-3.5" />
                    </button>
                  </div>
                  {isOpen && (
                    <div className="pt-2 border-t border-slate-100 space-y-3">
                      <div className="grid grid-cols-1 sm:grid-cols-[180px_1fr] gap-3">
                        <div>
                          <label className="block text-[11px] font-semibold text-slate-600 mb-1">Category</label>
                          <select
                            value={item.category}
                            onChange={(e) =>
                              setFaqs((prev) =>
                                prev.map((f, i) =>
                                  i === idx ? {...f, category: e.target.value as PublicFaqItem['category']} : f,
                                ),
                              )
                            }
                            className="w-full h-9 px-2 rounded-md border border-slate-300 bg-white text-xs"
                          >
                            {FAQ_CATEGORIES.map((c) => (
                              <option key={c} value={c}>{c}</option>
                            ))}
                          </select>
                        </div>
                        <div>
                          <label className="block text-[11px] font-semibold text-slate-600 mb-1">Question</label>
                          <input
                            type="text"
                            value={item.question}
                            onChange={(e) =>
                              setFaqs((prev) =>
                                prev.map((f, i) => (i === idx ? {...f, question: e.target.value} : f)),
                              )
                            }
                            className="w-full h-9 px-3 rounded-md border border-slate-300 text-xs"
                          />
                        </div>
                      </div>
                      <div>
                        <label className="block text-[11px] font-semibold text-slate-600 mb-1">Answer</label>
                        <textarea
                          rows={3}
                          value={item.answer}
                          onChange={(e) =>
                            setFaqs((prev) =>
                              prev.map((f, i) => (i === idx ? {...f, answer: e.target.value} : f)),
                            )
                          }
                          className="w-full p-2.5 rounded-md border border-slate-300 text-xs"
                        />
                      </div>
                      <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                        <div>
                          <label className="block text-[11px] font-semibold text-slate-600 mb-1">Related Link (optional)</label>
                          <input
                            type="text"
                            value={item.relatedPath || ''}
                            placeholder="/docs/getting-started"
                            onChange={(e) =>
                              setFaqs((prev) =>
                                prev.map((f, i) => (i === idx ? {...f, relatedPath: e.target.value} : f)),
                              )
                            }
                            className="w-full h-9 px-3 rounded-md border border-slate-300 text-xs font-mono"
                          />
                        </div>
                        <div>
                          <label className="block text-[11px] font-semibold text-slate-600 mb-1">Link Label (optional)</label>
                          <input
                            type="text"
                            value={item.relatedLabel || ''}
                            placeholder="Read documentation"
                            onChange={(e) =>
                              setFaqs((prev) =>
                                prev.map((f, i) => (i === idx ? {...f, relatedLabel: e.target.value} : f)),
                              )
                            }
                            className="w-full h-9 px-3 rounded-md border border-slate-300 text-xs"
                          />
                        </div>
                      </div>
                    </div>
                  )}
                </div>
              );
            })}
          </div>
        </div>
      )}

      {/* ── How-To Playbooks Editor ───────────────────────────────────────── */}
      {subTab === 'howto' && (
        <div className="space-y-4">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div className="relative w-full sm:w-auto sm:flex-1 sm:min-w-[220px] sm:max-w-sm">
              <Search className="w-3.5 h-3.5 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
              <input
                type="text"
                value={guideSearch}
                onChange={(e) => setGuideSearch(e.target.value)}
                placeholder="Search How-To playbooks..."
                className="w-full h-9 pl-8 pr-3 rounded-md border border-slate-300 text-xs focus:border-navy focus:outline-none"
              />
            </div>
            <div className="flex flex-wrap items-center gap-2">
              <button
                type="button"
                onClick={() => {
                  const newGuide: HowToGuide = {
                    slug: `custom-guide-${Date.now()}`,
                    title: 'New Hospital How-To Playbook',
                    shortTitle: 'New Playbook',
                    role: 'Clinicians',
                    estimatedMinutes: 5,
                    difficulty: 'Quick Start',
                    summary: 'Describe what this workflow accomplishes for hospital staff.',
                    prerequisites: ['Signed-in workspace account'],
                    steps: [{title: 'First Step', instruction: 'Describe the exact step clearly.'}],
                    relatedDocsPath: '/docs/getting-started',
                    relatedDocsLabel: 'Documentation Reference',
                  };
                  setGuides((prev) => [newGuide, ...prev]);
                  setEditingGuideIdx(0);
                }}
                className="inline-flex items-center gap-1.5 h-9 px-3 rounded-md border border-slate-300 bg-white text-xs font-semibold text-navy hover:border-navy cursor-pointer"
              >
                <Plus className="w-3.5 h-3.5" />
                Add Playbook
              </button>
              {guidesCustomized && (
                <button
                  type="button"
                  disabled={saving}
                  onClick={() => void handleSaveGuides([])}
                  className="inline-flex items-center gap-1.5 h-9 px-3 rounded-md border border-amber-300 bg-amber-50 text-xs font-semibold text-amber-900 hover:bg-amber-100 cursor-pointer"
                >
                  <RotateCcw className="w-3.5 h-3.5" />
                  Reset Defaults
                </button>
              )}
              <button
                type="button"
                disabled={saving}
                onClick={() => void handleSaveGuides(guides)}
                className="inline-flex items-center gap-1.5 h-9 px-4 rounded-md bg-navy text-white text-xs font-semibold hover:bg-navy-hover cursor-pointer disabled:opacity-50"
              >
                <Save className="w-3.5 h-3.5" />
                {saving ? 'Saving...' : 'Publish How-To Guides'}
              </button>
            </div>
          </div>

          <div className="space-y-2.5">
            {filteredGuides.map(({item, idx}) => {
              const isOpen = editingGuideIdx === idx;
              return (
                <div key={item.slug} className="rounded-md border border-slate-200 bg-white p-3.5 space-y-3">
                  <div className="flex items-start justify-between gap-3">
                    <button
                      type="button"
                      onClick={() => setEditingGuideIdx(isOpen ? null : idx)}
                      className="text-left flex-1 min-w-0 cursor-pointer"
                    >
                      <div className="text-[11px] font-mono text-teal-800 font-semibold">
                        {item.role} · {item.estimatedMinutes} min · {item.steps.length} steps
                      </div>
                      <div className="text-sm font-bold text-slate-900 truncate">{item.title}</div>
                    </button>
                    <button
                      type="button"
                      onClick={() => {
                        setGuides((prev) => prev.filter((_, i) => i !== idx));
                        setEditingGuideIdx(null);
                      }}
                      className="p-1.5 rounded-md border border-red-200 text-red-700 hover:bg-red-50 cursor-pointer shrink-0"
                    >
                      <Trash2 className="w-3.5 h-3.5" />
                    </button>
                  </div>

                  {isOpen && (
                    <div className="pt-2 border-t border-slate-100 space-y-3">
                      <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                        <div>
                          <label className="block text-[11px] font-semibold text-slate-600 mb-1">Title</label>
                          <input
                            type="text"
                            value={item.title}
                            onChange={(e) =>
                              setGuides((prev) => prev.map((g, i) => (i === idx ? {...g, title: e.target.value} : g)))
                            }
                            className="w-full h-9 px-3 rounded-md border border-slate-300 text-xs"
                          />
                        </div>
                        <div>
                          <label className="block text-[11px] font-semibold text-slate-600 mb-1">Short Card Title</label>
                          <input
                            type="text"
                            value={item.shortTitle}
                            onChange={(e) =>
                              setGuides((prev) =>
                                prev.map((g, i) => (i === idx ? {...g, shortTitle: e.target.value} : g)),
                              )
                            }
                            className="w-full h-9 px-3 rounded-md border border-slate-300 text-xs"
                          />
                        </div>
                      </div>
                      <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                        <div>
                          <label className="block text-[11px] font-semibold text-slate-600 mb-1">Audience Role</label>
                          <select
                            value={item.role}
                            onChange={(e) =>
                              setGuides((prev) =>
                                prev.map((g, i) =>
                                  i === idx ? {...g, role: e.target.value as HowToGuide['role']} : g,
                                ),
                              )
                            }
                            className="w-full h-9 px-2 rounded-md border border-slate-300 bg-white text-xs"
                          >
                            {HOWTO_ROLES.map((r) => (
                              <option key={r} value={r}>{r}</option>
                            ))}
                          </select>
                        </div>
                        <div>
                          <label className="block text-[11px] font-semibold text-slate-600 mb-1">Minutes</label>
                          <input
                            type="number"
                            min={1}
                            max={240}
                            value={item.estimatedMinutes}
                            onChange={(e) =>
                              setGuides((prev) =>
                                prev.map((g, i) =>
                                  i === idx ? {...g, estimatedMinutes: Number(e.target.value) || 5} : g,
                                ),
                              )
                            }
                            className="w-full h-9 px-3 rounded-md border border-slate-300 text-xs"
                          />
                        </div>
                        <div>
                          <label className="block text-[11px] font-semibold text-slate-600 mb-1">Difficulty</label>
                          <select
                            value={item.difficulty}
                            onChange={(e) =>
                              setGuides((prev) =>
                                prev.map((g, i) =>
                                  i === idx ? {...g, difficulty: e.target.value as HowToGuide['difficulty']} : g,
                                ),
                              )
                            }
                            className="w-full h-9 px-2 rounded-md border border-slate-300 bg-white text-xs"
                          >
                            <option value="Quick Start">Quick Start</option>
                            <option value="Standard">Standard</option>
                            <option value="Enterprise">Enterprise</option>
                          </select>
                        </div>
                      </div>
                      <div>
                        <label className="block text-[11px] font-semibold text-slate-600 mb-1">Summary</label>
                        <textarea
                          rows={2}
                          value={item.summary}
                          onChange={(e) =>
                            setGuides((prev) => prev.map((g, i) => (i === idx ? {...g, summary: e.target.value} : g)))
                          }
                          className="w-full p-2.5 rounded-md border border-slate-300 text-xs"
                        />
                      </div>
                      <div className="space-y-2">
                        <div className="flex items-center justify-between">
                          <span className="text-[11px] font-bold uppercase tracking-wider text-slate-600">
                            Steps ({item.steps.length})
                          </span>
                          <button
                            type="button"
                            onClick={() =>
                              setGuides((prev) =>
                                prev.map((g, i) =>
                                  i === idx
                                    ? {...g, steps: [...g.steps, {title: 'New Step', instruction: 'Step instructions.'}]}
                                    : g,
                                ),
                              )
                            }
                            className="text-xs font-semibold text-teal-800 hover:underline cursor-pointer"
                          >
                            + Add Step
                          </button>
                        </div>
                        {item.steps.map((step, sIdx) => (
                          <div key={sIdx} className="rounded-md border border-slate-200 bg-slate-50/70 p-2.5 space-y-2">
                            <div className="flex items-center gap-2">
                              <input
                                type="text"
                                value={step.title}
                                onChange={(e) =>
                                  setGuides((prev) =>
                                    prev.map((g, i) =>
                                      i === idx
                                        ? {
                                            ...g,
                                            steps: g.steps.map((st, si) =>
                                              si === sIdx ? {...st, title: e.target.value} : st,
                                            ),
                                          }
                                        : g,
                                    ),
                                  )
                                }
                                className="flex-1 h-8 px-2.5 rounded-md border border-slate-300 bg-white text-xs font-semibold"
                              />
                              {item.steps.length > 1 && (
                                <button
                                  type="button"
                                  onClick={() =>
                                    setGuides((prev) =>
                                      prev.map((g, i) =>
                                        i === idx ? {...g, steps: g.steps.filter((_, si) => si !== sIdx)} : g,
                                      ),
                                    )
                                  }
                                  className="p-1 text-red-700 hover:bg-red-50 rounded-md cursor-pointer"
                                >
                                  <Trash2 className="w-3.5 h-3.5" />
                                </button>
                              )}
                            </div>
                            <textarea
                              rows={2}
                              value={step.instruction}
                              onChange={(e) =>
                                setGuides((prev) =>
                                  prev.map((g, i) =>
                                    i === idx
                                      ? {
                                          ...g,
                                          steps: g.steps.map((st, si) =>
                                            si === sIdx ? {...st, instruction: e.target.value} : st,
                                          ),
                                        }
                                      : g,
                                  ),
                                )
                              }
                              className="w-full p-2 rounded-md border border-slate-300 bg-white text-xs"
                            />
                          </div>
                        ))}
                      </div>
                    </div>
                  )}
                </div>
              );
            })}
          </div>
        </div>
      )}

      {/* ── robots.txt Editor ─────────────────────────────────────────────── */}
      {subTab === 'robots' && (
        <div className="bg-white border border-slate-200 rounded-md p-4 sm:p-5 space-y-4">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div>
              <div className="flex items-center gap-2">
                <h3 className="text-sm font-bold text-navy font-mono">/robots.txt</h3>
                <span className={`text-[11px] font-semibold px-2 py-0.5 rounded-md ${robotsCustomized ? 'bg-amber-50 text-amber-800 border border-amber-200' : 'bg-slate-100 text-slate-600 border border-slate-200'}`}>
                  {robotsCustomized ? 'Custom override active' : 'Dynamic default'}
                </span>
              </div>
              <p className="text-xs text-slate-500 mt-0.5">
                Control crawler and AI search indexing directives served live at <span className="font-mono">/robots.txt</span>.
              </p>
            </div>
            <div className="flex flex-wrap items-center gap-2">
              <a
                href="/robots.txt"
                target="_blank"
                rel="noopener noreferrer"
                className="inline-flex items-center gap-1.5 h-9 px-3 rounded-md border border-slate-300 bg-white text-xs font-semibold text-navy hover:border-navy whitespace-nowrap"
              >
                <ExternalLink className="w-3.5 h-3.5" />
                View Live
              </a>
              {robotsCustomized && (
                <button
                  type="button"
                  disabled={saving}
                  onClick={() => void handleSaveRobots('')}
                  className="inline-flex items-center gap-1.5 h-9 px-3 rounded-md border border-amber-300 bg-amber-50 text-xs font-semibold text-amber-900 hover:bg-amber-100 cursor-pointer whitespace-nowrap"
                >
                  <RotateCcw className="w-3.5 h-3.5" />
                  Reset Default
                </button>
              )}
              <button
                type="button"
                disabled={saving}
                onClick={() => void handleSaveRobots(robotsTxt)}
                className="inline-flex items-center gap-1.5 h-9 px-4 rounded-md bg-navy text-white text-xs font-semibold hover:bg-navy-hover cursor-pointer disabled:opacity-50 whitespace-nowrap"
              >
                <Save className="w-3.5 h-3.5" />
                {saving ? 'Saving...' : 'Publish robots.txt'}
              </button>
            </div>
          </div>
          <textarea
            value={robotsTxt}
            onChange={(e) => setRobotsTxt(e.target.value)}
            rows={20}
            spellCheck={false}
            className="w-full p-3.5 rounded-md border border-slate-300 bg-slate-50 font-mono text-xs leading-relaxed text-slate-800 focus:border-navy focus:bg-white focus:outline-none"
          />
        </div>
      )}

      {/* ── llms.txt Editor ───────────────────────────────────────────────── */}
      {subTab === 'llms' && (
        <div className="bg-white border border-slate-200 rounded-md p-4 sm:p-5 space-y-4">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div>
              <div className="flex items-center gap-2">
                <h3 className="text-sm font-bold text-navy font-mono">/llms.txt</h3>
                <span className={`text-[11px] font-semibold px-2 py-0.5 rounded-md ${llmsCustomized ? 'bg-amber-50 text-amber-800 border border-amber-200' : 'bg-slate-100 text-slate-600 border border-slate-200'}`}>
                  {llmsCustomized ? 'Custom override active' : 'Dynamic default'}
                </span>
              </div>
              <p className="text-xs text-slate-500 mt-0.5">
                Customize the markdown index served to AI answer engines at <span className="font-mono">/llms.txt</span>. Resetting restores the live catalog auto-generator.
              </p>
            </div>
            <div className="flex flex-wrap items-center gap-2">
              <a
                href="/llms.txt"
                target="_blank"
                rel="noopener noreferrer"
                className="inline-flex items-center gap-1.5 h-9 px-3 rounded-md border border-slate-300 bg-white text-xs font-semibold text-navy hover:border-navy whitespace-nowrap"
              >
                <ExternalLink className="w-3.5 h-3.5" />
                View Live
              </a>
              {llmsCustomized && (
                <button
                  type="button"
                  disabled={saving}
                  onClick={() => void handleSaveLlms('')}
                  className="inline-flex items-center gap-1.5 h-9 px-3 rounded-md border border-amber-300 bg-amber-50 text-xs font-semibold text-amber-900 hover:bg-amber-100 cursor-pointer whitespace-nowrap"
                >
                  <RotateCcw className="w-3.5 h-3.5" />
                  Reset Default
                </button>
              )}
              <button
                type="button"
                disabled={saving}
                onClick={() => void handleSaveLlms(llmsTxt)}
                className="inline-flex items-center gap-1.5 h-9 px-4 rounded-md bg-navy text-white text-xs font-semibold hover:bg-navy-hover cursor-pointer disabled:opacity-50 whitespace-nowrap"
              >
                <Save className="w-3.5 h-3.5" />
                {saving ? 'Saving...' : 'Publish llms.txt'}
              </button>
            </div>
          </div>
          <textarea
            value={llmsTxt}
            onChange={(e) => setLlmsTxt(e.target.value)}
            rows={24}
            spellCheck={false}
            className="w-full p-3.5 rounded-md border border-slate-300 bg-slate-50 font-mono text-xs leading-relaxed text-slate-800 focus:border-navy focus:bg-white focus:outline-none"
          />
        </div>
      )}
    </div>
  );
}
