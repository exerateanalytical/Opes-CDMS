import {useEffect, useMemo, useState} from 'react';
import {
  ArrowLeft,
  ArrowRight,
  BookOpen,
  Check,
  CheckSquare,
  Clock,
  Compass,
  Copy,
  FileText,
  HelpCircle,
  Lightbulb,
  Printer,
  RotateCcw,
  Search,
  Square,
  X,
} from 'lucide-react';
import {
  HOW_TO_GUIDES,
  HOW_TO_ROLES,
  type HowToGuide,
  type HowToRole,
} from '../shared/how-to-guides.ts';
import type {HospitalBranding} from '../shared/types.ts';
import {ClinicalQrCode} from './ClinicalQrCode.tsx';
import {PublicChrome} from './PublicChrome.tsx';

export interface PublicHowToViewProps {
  slug?: string | null;
  branding: HospitalBranding;
  isSignedIn?: boolean;
  onNavigate: (path: string) => void;
  onOpenLogin: () => void;
  onOpenVerify: () => void;
  onOpenHospitalBook: () => void;
  onOpenRoiPortal: () => void;
  onReturnToWorkspace?: () => void;
}

function escapeJsonLd(obj: unknown): string {
  return JSON.stringify(obj).replace(/</g, '\\u003c');
}

export function PublicHowToView({
  slug,
  branding,
  isSignedIn = false,
  onNavigate,
  onOpenLogin,
  onOpenVerify,
  onOpenHospitalBook,
  onOpenRoiPortal,
  onReturnToWorkspace,
}: PublicHowToViewProps) {
  const [searchQuery, setSearchQuery] = useState('');
  const [selectedRole, setSelectedRole] = useState<'ALL' | HowToRole>('ALL');
  const [checkedSteps, setCheckedSteps] = useState<Record<string, boolean>>({});
  const [copiedLink, setCopiedLink] = useState(false);
  const [guides, setGuides] = useState<HowToGuide[]>(() => [...HOW_TO_GUIDES]);

  useEffect(() => {
    let cancelled = false;
    fetch('/api/v1/public/content/how-to')
      .then((r) => (r.ok ? r.json() : null))
      .then((data: {items?: HowToGuide[]} | null) => {
        if (!cancelled && data && Array.isArray(data.items) && data.items.length > 0) {
          setGuides(data.items);
        }
      })
      .catch(() => {
        // Fallback silently to built-in playbooks
      });
    return () => {
      cancelled = true;
    };
  }, []);

  const activeGuide: HowToGuide | null = useMemo(() => {
    const clean = (slug || '').trim().toLowerCase();
    if (!clean) return null;
    return guides.find((g) => g.slug === clean) ?? null;
  }, [guides, slug]);

  const activeIdx = activeGuide
    ? guides.findIndex((g) => g.slug === activeGuide.slug)
    : -1;
  const prevGuide = activeIdx > 0 ? guides[activeIdx - 1] : null;
  const nextGuide =
    activeIdx >= 0 && activeIdx < guides.length - 1
      ? guides[activeIdx + 1]
      : null;

  useEffect(() => {
    setCheckedSteps({});
    setCopiedLink(false);
    if (activeGuide) {
      document.title = `${activeGuide.title} | OPES CDMS How-To Playbooks`;
    } else {
      document.title = `How-To Tutorials & Hospital Playbooks (${guides.length} SOPs) | ${branding.hospitalName}`;
    }
  }, [activeGuide, branding.hospitalName, guides.length]);

  const roleCounts = useMemo(() => {
    const counts: Record<string, number> = {ALL: guides.length};
    for (const g of guides) {
      counts[g.role] = (counts[g.role] ?? 0) + 1;
    }
    return counts;
  }, [guides]);

  const filteredGuides = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    return guides.filter((g) => {
      if (selectedRole !== 'ALL' && g.role !== selectedRole) return false;
      if (!q) return true;
      const stepHay = g.steps.map((s) => `${s.title} ${s.instruction}`).join(' ');
      return `${g.title} ${g.summary} ${g.role} ${stepHay}`.toLowerCase().includes(q);
    });
  }, [guides, searchQuery, selectedRole]);

  const origin = typeof window !== 'undefined' ? window.location.origin : 'https://opeshealth.org';
  const canonicalUrl = activeGuide
    ? `${origin}/how-to/${activeGuide.slug}`
    : `${origin}/how-to`;

  const jsonLd = useMemo(() => {
    if (activeGuide) {
      return escapeJsonLd({
        '@context': 'https://schema.org',
        '@type': 'HowTo',
        name: activeGuide.title,
        description: activeGuide.summary,
        totalTime: `PT${activeGuide.estimatedMinutes}M`,
        url: canonicalUrl,
        step: activeGuide.steps.map((s, idx) => ({
          '@type': 'HowToStep',
          position: idx + 1,
          name: s.title,
          text: s.instruction,
        })),
      });
    }
    return escapeJsonLd({
      '@context': 'https://schema.org',
      '@type': 'CollectionPage',
      name: 'OPES CDMS Hospital How-To Playbooks & Step-by-Step Tutorials',
      description:
        '16 practical hospital Standard Operating Procedures (SOPs) covering clinical form filling, Hospital Seal Studio, QR verification, HL7/FHIR export, and offline charting.',
      url: canonicalUrl,
      hasPart: HOW_TO_GUIDES.map((g) => ({
        '@type': 'HowTo',
        name: g.title,
        url: `${origin}/how-to/${g.slug}`,
      })),
    });
  }, [activeGuide, canonicalUrl, origin]);

  const completedCount = activeGuide
    ? activeGuide.steps.filter((_, idx) => Boolean(checkedSteps[`${activeGuide.slug}-${idx}`])).length
    : 0;
  const totalSteps = activeGuide ? activeGuide.steps.length : 0;
  const progressPct = totalSteps > 0 ? Math.round((completedCount / totalSteps) * 100) : 0;

  const handleCopyLink = async () => {
    try {
      await navigator.clipboard.writeText(canonicalUrl);
      setCopiedLink(true);
      window.setTimeout(() => setCopiedLink(false), 2000);
    } catch {
      // ignore clipboard restrictions
    }
  };

  return (
    <PublicChrome
      active="how-to"
      branding={branding}
      onNavigate={onNavigate}
      onOpenLogin={onOpenLogin}
      onOpenVerify={onOpenVerify}
      onOpenHospitalBook={onOpenHospitalBook}
      onOpenRoiPortal={onOpenRoiPortal}
    >
      <script
        type="application/ld+json"
        dangerouslySetInnerHTML={{__html: jsonLd.replace(/</g, '\\u003c')}}
      />

      <div className="bg-white min-h-[calc(100vh-4rem)]">
        {/* ═══════════════ DETAIL PLAYBOOK VIEW ═══════════════ */}
        {activeGuide ? (
          <div className="max-w-[1100px] mx-auto px-4 sm:px-6 lg:px-8 py-8 sm:py-10 space-y-8">
            {/* Top Nav / Action Bar */}
            <div className="no-print flex flex-wrap items-center justify-between gap-3 pb-4 border-b border-slate-200">
              <div className="flex flex-wrap items-center gap-2">
                <button
                  type="button"
                  onClick={() => onNavigate('/how-to')}
                  className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-md border border-slate-300 bg-white text-xs font-semibold text-slate-800 hover:border-navy hover:text-navy whitespace-nowrap cursor-pointer"
                >
                  <ArrowLeft className="w-3.5 h-3.5" />
                  All {HOW_TO_GUIDES.length} Playbooks
                </button>
                {isSignedIn && onReturnToWorkspace && (
                  <button
                    type="button"
                    onClick={onReturnToWorkspace}
                    className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-md bg-navy text-xs font-semibold text-white hover:bg-navy-hover whitespace-nowrap cursor-pointer"
                  >
                    <ArrowLeft className="w-3.5 h-3.5" />
                    Back to Workspace
                  </button>
                )}
              </div>

              <div className="flex flex-wrap items-center gap-2">
                <button
                  type="button"
                  onClick={() => void handleCopyLink()}
                  className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-md border border-slate-300 bg-white text-xs font-semibold text-slate-800 hover:border-navy whitespace-nowrap cursor-pointer"
                >
                  {copiedLink ? (
                    <>
                      <Check className="w-3.5 h-3.5 text-emerald-600" />
                      Link Copied
                    </>
                  ) : (
                    <>
                      <Copy className="w-3.5 h-3.5 text-slate-600" />
                      Copy Link
                    </>
                  )}
                </button>
                <button
                  type="button"
                  onClick={() => window.print()}
                  className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-md border border-slate-300 bg-white text-xs font-semibold text-slate-800 hover:border-navy whitespace-nowrap cursor-pointer"
                >
                  <Printer className="w-3.5 h-3.5 text-navy" />
                  Print Ward SOP
                </button>
              </div>
            </div>

            {/* Playbook Header + QR Verification Block */}
            <header className="grid grid-cols-1 lg:grid-cols-[minmax(0,1fr)_220px] gap-6 items-start pb-6 border-b border-slate-200">
              <div className="space-y-3">
                <div className="flex flex-wrap items-center gap-2 text-xs font-mono uppercase tracking-wider text-teal-800 font-semibold">
                  <span>{activeGuide.role}</span>
                  <span>·</span>
                  <span>{activeGuide.difficulty}</span>
                  <span>·</span>
                  <span className="inline-flex items-center gap-1 tabular-nums">
                    <Clock className="w-3.5 h-3.5" />
                    {activeGuide.estimatedMinutes} min
                  </span>
                  <span>·</span>
                  <span className="tabular-nums">{activeGuide.steps.length} Steps</span>
                </div>
                <h1 className="font-display text-2xl sm:text-3xl font-bold tracking-tight text-slate-900 leading-tight">
                  {activeGuide.title}
                </h1>
                <p className="text-base sm:text-lg text-slate-600 leading-relaxed max-w-3xl">
                  {activeGuide.summary}
                </p>
              </div>

              {/* Scannable SOP QR Card (Visible on screen AND printed ward SOP!) */}
              <div className="rounded-md border border-slate-200 bg-white p-3.5 flex items-center lg:flex-col gap-3 lg:text-center">
                <ClinicalQrCode value={canonicalUrl} size={96} className="shrink-0" />
                <div className="space-y-0.5 min-w-0">
                  <div className="text-xs font-mono font-bold uppercase tracking-wider text-navy">
                    Live Digital SOP
                  </div>
                  <p className="text-xs text-slate-500 leading-snug">
                    Scan to open the latest version on any ward tablet or phone.
                  </p>
                </div>
              </div>
            </header>

            {/* Prerequisites + Live Interactive Progress */}
            <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
              <div className="rounded-md border border-slate-200 bg-white p-5 space-y-2.5">
                <div className="text-xs font-mono uppercase tracking-wider font-semibold text-slate-500">
                  Before You Begin
                </div>
                <ul className="space-y-2 text-sm text-slate-700">
                  {activeGuide.prerequisites.map((req, idx) => (
                    <li key={idx} className="flex items-start gap-2 leading-relaxed">
                      <span className="mt-2 w-1.5 h-1.5 rounded-full bg-teal-700 shrink-0" aria-hidden="true" />
                      <span>{req}</span>
                    </li>
                  ))}
                </ul>
              </div>

              <div className="no-print rounded-md border border-slate-200 bg-white p-5 flex flex-col justify-between gap-3">
                <div className="flex items-center justify-between gap-2">
                  <div className="text-xs font-mono uppercase tracking-wider font-semibold text-slate-500">
                    Interactive Checklist Progress
                  </div>
                  {completedCount > 0 && (
                    <button
                      type="button"
                      onClick={() => setCheckedSteps({})}
                      className="inline-flex items-center gap-1 text-xs font-semibold text-slate-500 hover:text-navy cursor-pointer"
                    >
                      <RotateCcw className="w-3 h-3" />
                      Reset
                    </button>
                  )}
                </div>
                <div className="space-y-2">
                  <div className="flex items-baseline justify-between text-sm">
                    <span className="font-semibold text-navy tabular-nums">
                      {completedCount} of {totalSteps} steps completed
                    </span>
                    <span className="font-mono text-xs font-bold text-teal-800 tabular-nums">
                      {progressPct}%
                    </span>
                  </div>
                  <div className="h-2 w-full rounded-sm bg-slate-100 overflow-hidden">
                    <div
                      className="h-full bg-teal-700 transition-all duration-200"
                      style={{width: `${progressPct}%`}}
                    />
                  </div>
                  <p className="text-xs text-slate-500">
                    Click any step below to check it off as you follow along in the workspace.
                  </p>
                </div>
              </div>
            </div>

            {/* Numbered Interactive Steps */}
            <ol className="space-y-4">
              {activeGuide.steps.map((step, idx) => {
                const key = `${activeGuide.slug}-${idx}`;
                const done = Boolean(checkedSteps[key]);
                return (
                  <li
                    key={key}
                    className={`rounded-md border transition-colors p-5 sm:p-6 ${
                      done ? 'border-emerald-200 bg-emerald-50/30' : 'border-slate-200 bg-white'
                    }`}
                  >
                    <div className="flex items-start gap-4">
                      <button
                        type="button"
                        onClick={() =>
                          setCheckedSteps((prev) => ({
                            ...prev,
                            [key]: !prev[key],
                          }))
                        }
                        aria-label={`Mark step ${idx + 1} ${done ? 'incomplete' : 'complete'}`}
                        className="no-print mt-0.5 shrink-0 text-navy hover:text-teal-700 cursor-pointer"
                      >
                        {done ? (
                          <CheckSquare className="w-5 h-5 text-emerald-700" />
                        ) : (
                          <Square className="w-5 h-5 text-slate-400" />
                        )}
                      </button>

                      <div className="space-y-2 min-w-0 flex-1">
                        <div className="flex flex-wrap items-center gap-2">
                          <span className="font-mono text-xs font-bold uppercase tracking-wider text-teal-800 tabular-nums">
                            Step {String(idx + 1).padStart(2, '0')}
                          </span>
                          <h2
                            className={`text-base sm:text-lg font-bold tracking-tight ${
                              done ? 'text-slate-500 line-through' : 'text-slate-900'
                            }`}
                          >
                            {step.title}
                          </h2>
                        </div>
                        <p className="text-sm sm:text-base text-slate-700 leading-relaxed">
                          {step.instruction}
                        </p>
                        {step.tip && (
                          <div className="mt-2.5 flex items-start gap-2 rounded-sm border border-teal-100 bg-teal-50/50 px-3.5 py-2.5 text-xs sm:text-sm text-teal-950">
                            <Lightbulb className="w-4 h-4 text-teal-700 shrink-0 mt-0.5" />
                            <span>
                              <strong className="font-semibold">Clinical Tip:</strong> {step.tip}
                            </span>
                          </div>
                        )}
                      </div>
                    </div>
                  </li>
                );
              })}
            </ol>

            {/* Related Resources Strip */}
            <div className="no-print rounded-md border border-slate-200 bg-white p-5 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
              <div className="space-y-0.5">
                <div className="text-xs font-mono uppercase tracking-wider text-slate-400 font-semibold">
                  Go Deeper
                </div>
                <div className="text-sm sm:text-base font-semibold text-navy">
                  Need technical specifications or matching hospital templates?
                </div>
              </div>
              <div className="flex flex-wrap items-center gap-2 shrink-0">
                <button
                  type="button"
                  onClick={() => onNavigate(activeGuide.relatedDocsPath)}
                  className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-md border border-slate-300 bg-white text-xs font-semibold text-slate-800 hover:border-navy whitespace-nowrap cursor-pointer"
                >
                  <BookOpen className="w-3.5 h-3.5 text-teal-700" />
                  {activeGuide.relatedDocsLabel}
                </button>
                {activeGuide.relatedDirectoryQuery && (
                  <button
                    type="button"
                    onClick={() =>
                      onNavigate(`/directory?q=${encodeURIComponent(activeGuide.relatedDirectoryQuery!)}`)
                    }
                    className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-md border border-slate-300 bg-white text-xs font-semibold text-slate-800 hover:border-navy whitespace-nowrap cursor-pointer"
                  >
                    <FileText className="w-3.5 h-3.5 text-indigo-600" />
                    Browse Matching Forms
                  </button>
                )}
                <button
                  type="button"
                  onClick={() => onNavigate('/faq')}
                  className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-md border border-slate-300 bg-white text-xs font-semibold text-slate-800 hover:border-navy whitespace-nowrap cursor-pointer"
                >
                  <HelpCircle className="w-3.5 h-3.5 text-amber-600" />
                  48 FAQs
                </button>
              </div>
            </div>

            {/* Prev / Next Playbook Pagination */}
            <nav
              aria-label="Playbook navigation"
              className="no-print pt-4 border-t border-slate-200 flex flex-col sm:flex-row items-stretch sm:items-center justify-between gap-3"
            >
              {prevGuide ? (
                <button
                  type="button"
                  onClick={() => onNavigate(`/how-to/${prevGuide.slug}`)}
                  className="flex items-center gap-3 px-4 py-3 rounded-md border border-slate-200 bg-white hover:border-navy text-left cursor-pointer"
                >
                  <ArrowLeft className="w-4 h-4 text-navy shrink-0" />
                  <div>
                    <div className="text-xs font-mono text-slate-400">Previous Playbook</div>
                    <div className="text-sm font-semibold text-slate-900">{prevGuide.shortTitle}</div>
                  </div>
                </button>
              ) : (
                <div />
              )}

              {nextGuide && (
                <button
                  type="button"
                  onClick={() => onNavigate(`/how-to/${nextGuide.slug}`)}
                  className="flex items-center justify-end gap-3 px-4 py-3 rounded-md border border-slate-200 bg-white hover:border-navy text-right cursor-pointer"
                >
                  <div>
                    <div className="text-xs font-mono text-slate-400">Next Playbook</div>
                    <div className="text-sm font-semibold text-slate-900">{nextGuide.shortTitle}</div>
                  </div>
                  <ArrowRight className="w-4 h-4 text-navy shrink-0" />
                </button>
              )}
            </nav>
          </div>
        ) : (
          /* ═══════════════ HOW-TO PLAYBOOKS INDEX HUB ═══════════════ */
          <>
            <div className="border-b border-slate-200 bg-white">
              <div className="max-w-[1280px] mx-auto px-4 sm:px-6 lg:px-10 py-8 flex flex-col lg:flex-row lg:items-end justify-between gap-5">
                <div className="space-y-2 max-w-2xl">
                  <div className="text-xs font-mono uppercase tracking-wider font-semibold text-teal-800">
                    Hospital Step-by-Step SOP Playbooks · {HOW_TO_GUIDES.length} Interactive Guides
                  </div>
                  <h1 className="font-display text-2xl sm:text-3xl lg:text-4xl font-bold tracking-tight text-slate-900">
                    How-To Guides &amp; Clinical Workflows
                  </h1>
                  <p className="text-sm sm:text-base text-slate-600 leading-relaxed">
                    Actionable, print-ready step-by-step tutorials with interactive checklists and embedded QR codes for clinicians, HIM officers, hospital admins, and HL7/FHIR engineers.
                  </p>
                </div>

                <div className="flex flex-wrap items-center gap-2 shrink-0">
                  {isSignedIn && onReturnToWorkspace && (
                    <button
                      type="button"
                      onClick={onReturnToWorkspace}
                      className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-md bg-navy text-xs font-semibold text-white hover:bg-navy-hover whitespace-nowrap cursor-pointer"
                    >
                      <ArrowLeft className="w-3.5 h-3.5" />
                      Back to Workspace
                    </button>
                  )}
                  <button
                    type="button"
                    onClick={() => onNavigate('/docs')}
                    className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-md border border-slate-300 bg-white text-xs font-semibold text-slate-800 hover:border-navy whitespace-nowrap cursor-pointer"
                  >
                    <BookOpen className="w-3.5 h-3.5 text-teal-700" />
                    Technical Docs (12)
                  </button>
                  <button
                    type="button"
                    onClick={() => onNavigate('/faq')}
                    className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-md border border-slate-300 bg-white text-xs font-semibold text-slate-800 hover:border-navy whitespace-nowrap cursor-pointer"
                  >
                    <HelpCircle className="w-3.5 h-3.5 text-amber-600" />
                    48 FAQs
                  </button>
                </div>
              </div>
            </div>

            <div className="max-w-[1280px] mx-auto px-4 sm:px-6 lg:px-10 py-8 space-y-6">
              {/* Search & Role Filters */}
              <div className="rounded-md border border-slate-200 bg-white p-4 sm:p-5 space-y-4">
                <div className="relative">
                  <Search className="w-4 h-4 text-slate-400 absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none" />
                  <input
                    type="search"
                    value={searchQuery}
                    onChange={(e) => setSearchQuery(e.target.value)}
                    placeholder="Search step-by-step guides (e.g., hospital seal, QR verify, clone, offline, HL7, branding, OCR)..."
                    className="w-full pl-10 pr-9 py-2.5 rounded-md border border-slate-300 bg-white text-sm text-slate-900 placeholder:text-slate-400 focus:border-navy focus:outline-none"
                  />
                  {searchQuery && (
                    <button
                      type="button"
                      onClick={() => setSearchQuery('')}
                      aria-label="Clear search"
                      className="absolute right-2.5 top-1/2 -translate-y-1/2 p-1 text-slate-400 hover:text-slate-700 cursor-pointer"
                    >
                      <X className="w-4 h-4" />
                    </button>
                  )}
                </div>

                <div className="flex flex-wrap items-center gap-1.5">
                  <button
                    type="button"
                    onClick={() => setSelectedRole('ALL')}
                    className={`px-3 py-1.5 rounded-md border text-xs font-semibold whitespace-nowrap cursor-pointer tabular-nums ${
                      selectedRole === 'ALL'
                        ? 'bg-navy border-navy text-white'
                        : 'bg-white border-slate-200 text-slate-700 hover:border-navy'
                    }`}
                  >
                    All Roles ({roleCounts.ALL ?? 0})
                  </button>
                  {HOW_TO_ROLES.map((role) => {
                    const active = selectedRole === role;
                    return (
                      <button
                        key={role}
                        type="button"
                        onClick={() => setSelectedRole(role)}
                        className={`px-3 py-1.5 rounded-md border text-xs font-semibold whitespace-nowrap cursor-pointer tabular-nums ${
                          active
                            ? 'bg-navy border-navy text-white'
                            : 'bg-white border-slate-200 text-slate-700 hover:border-navy'
                        }`}
                      >
                        {role} ({roleCounts[role] ?? 0})
                      </button>
                    );
                  })}
                </div>
              </div>

              {/* Cards Grid */}
              {filteredGuides.length === 0 ? (
                <div className="rounded-md border border-slate-200 bg-white p-10 text-center space-y-3">
                  <Compass className="w-8 h-8 text-slate-300 mx-auto" />
                  <p className="text-base font-semibold text-navy">
                    No How-To playbooks matched “{searchQuery}”.
                  </p>
                  <button
                    type="button"
                    onClick={() => {
                      setSearchQuery('');
                      setSelectedRole('ALL');
                    }}
                    className="px-4 py-2 rounded-md bg-navy text-xs font-semibold text-white hover:bg-navy-hover cursor-pointer"
                  >
                    Show All {HOW_TO_GUIDES.length} Playbooks
                  </button>
                </div>
              ) : (
                <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-3 gap-5">
                  {filteredGuides.map((guide, idx) => (
                    <article
                      key={guide.slug}
                      className="rounded-md border border-slate-200 bg-white hover:border-navy transition-colors p-5 flex flex-col justify-between gap-4"
                    >
                      <div className="space-y-2.5">
                        <div className="flex flex-wrap items-center justify-between gap-2 text-xs font-mono">
                          <span className="font-semibold uppercase tracking-wider text-teal-800">
                            {guide.role}
                          </span>
                          <span className="text-slate-400 tabular-nums">
                            SOP #{String(idx + 1).padStart(2, '0')} · {guide.estimatedMinutes} min
                          </span>
                        </div>
                        <h2 className="font-display text-lg font-bold text-slate-900 leading-snug">
                          {guide.title}
                        </h2>
                        <p className="text-sm text-slate-600 leading-relaxed">
                          {guide.summary}
                        </p>
                      </div>

                      <div className="pt-3 border-t border-slate-100 flex items-center justify-between gap-3">
                        <span className="font-mono text-xs text-slate-500 tabular-nums">
                          {guide.steps.length} steps · {guide.difficulty}
                        </span>
                        <button
                          type="button"
                          onClick={() => onNavigate(`/how-to/${guide.slug}`)}
                          className="inline-flex items-center gap-1 text-xs sm:text-sm font-semibold text-navy hover:text-teal-800 whitespace-nowrap cursor-pointer"
                        >
                          <span>Open Guide</span>
                          <ArrowRight className="w-3.5 h-3.5" />
                        </button>
                      </div>
                    </article>
                  ))}
                </div>
              )}
            </div>
          </>
        )}
      </div>
    </PublicChrome>
  );
}
