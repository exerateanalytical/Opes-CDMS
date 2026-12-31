import {useEffect, useState} from 'react';
import {
  ArrowRight,
  Check,
  CheckCircle2,
  ClipboardCheck,
  Database,
  FileText,
  FlaskConical,
  FolderArchive,
  Globe2,
  Lock,
  Menu,
  ShieldCheck,
  WifiOff,
  X,
} from 'lucide-react';
import {
  DIA_TMF_ZONES,
  RESEARCH_SUITE_PLANS,
} from '../shared/research-suite.ts';
import {DEFAULT_BRANDING, type HospitalBranding} from '../shared/types.ts';
import {useLanguage} from '../contexts/LanguageContext.tsx';
import {PublicChrome} from './PublicChrome.tsx';

interface PublicResearchSuiteViewProps {
  branding?: HospitalBranding;
  onNavigate: (path: string) => void;
  onOpenLogin: () => void;
  onOpenVerify: () => void;
  onOpenHospitalBook: () => void;
  onOpenRoiPortal: () => void;
}

const TOC_ITEMS = [
  {id: 'suite-overview', num: '01', label: 'Why One Unified Suite'},
  {id: 'care-to-research', num: '02', label: 'Hospital → EDC → eTMF'},
  {id: 'etmf-zones', num: '03', label: 'eTMF · DIA Zones 01–11'},
  {id: 'edc-capabilities', num: '04', label: 'EDC & Gap Scanner'},
  {id: 'trial-forms', num: '05', label: '88 Built-In Trial Forms'},
  {id: 'research-pricing', num: '06', label: '3× Cheaper Pricing'},
];

const RESEARCH_SAMPLE_FORMS = [
  {group: 'EDC eCRF', code: 'EDC-CRF-001', title: 'Subject Pre-Screening & Informed Consent Verification eCRF'},
  {group: 'EDC eCRF', code: 'EDC-CRF-002', title: 'Inclusion / Exclusion Eligibility Criteria Checklist eCRF'},
  {group: 'EDC eCRF', code: 'EDC-CRF-003', title: 'Subject Randomization & Stratification Allocation eCRF'},
  {group: 'EDC eCRF', code: 'EDC-CRF-010', title: 'Clinical Chemistry, Hepatic (Hy’s Law ULN) & Renal Lab eCRF'},
  {group: 'EDC eCRF', code: 'EDC-CRF-016', title: 'Adverse Event (AE — MedDRA & CTCAE v5.0 Graded) eCRF'},
  {group: 'EDC eCRF', code: 'EDC-CRF-017', title: 'Serious Adverse Event (SAE) & SUSAR 24-Hour Report eCRF'},
  {group: 'EDC eCRF', code: 'EDC-CRF-021', title: 'Malaria / Parasitemia & Fever Clearance Endpoint eCRF'},
  {group: 'EDC eCRF', code: 'EDC-CRF-033', title: 'Screen Failure & Pre-Randomization Disposition (CDISC DS-SF) eCRF'},
  {group: 'EDC eCRF', code: 'EDC-CRF-034', title: 'Emergency Code-Break / Unblinding Authorization eCRF'},
  {group: 'EDC eCRF', code: 'EDC-CRF-036', title: 'Subject Re-Consent & Protocol Amendment Acknowledgment eCRF'},
  {group: 'eTMF DIA', code: 'ETMF-Z01-001', title: '[Zone 01] Trial Master File (TMF) Management Plan & Index'},
  {group: 'eTMF DIA', code: 'ETMF-Z01-004', title: '[Zone 01] Clinical Monitoring Plan (CMP) & SDV Strategy'},
  {group: 'eTMF DIA', code: 'ETMF-Z02-005', title: '[Zone 02] CRF Completion Guidelines & Annotated aCRF'},
  {group: 'eTMF DIA', code: 'ETMF-Z03-001', title: '[Zone 03] National Regulatory Authority (CTA / IND / MoH) Dossier'},
  {group: 'eTMF DIA', code: 'ETMF-Z04-001', title: '[Zone 04] IRB / Institutional Ethics Committee Approval Letter'},
  {group: 'eTMF DIA', code: 'ETMF-Z05-003', title: '[Zone 05] Site Delegation of Authority (DOA) & Signature Log'},
  {group: 'eTMF DIA', code: 'ETMF-Z05-009', title: '[Zone 05] Site Protocol & EDC/eTMF Staff Training Log'},
  {group: 'eTMF DIA', code: 'ETMF-Z06-001', title: '[Zone 06] Investigational Product (IP) Pharmacy Accountability Log'},
  {group: 'eTMF DIA', code: 'ETMF-Z10-002', title: '[Zone 10] Computer System Validation (CSV IQ/OQ/PQ) Record'},
  {group: 'eTMF DIA', code: 'ETMF-Z11-002', title: '[Zone 11] Clinical Study Report (ICH E3 CSR) & Lay Summary'},
];

export function PublicResearchSuiteView({
  branding = DEFAULT_BRANDING,
  onNavigate,
  onOpenLogin,
  onOpenVerify,
  onOpenHospitalBook,
  onOpenRoiPortal,
}: PublicResearchSuiteViewProps) {
  const {dir, isRtl} = useLanguage();
  const [activeSection, setActiveSection] = useState('suite-overview');
  const [mobileTocOpen, setMobileTocOpen] = useState(false);
  const [currencyView, setCurrencyView] = useState<'USD' | 'XAF'>('USD');

  useEffect(() => {
    document.title = `OPES Research & Trials Suite — Clinical Data Management (EDC) & eTMF (DIA Zones 01–11) | ${branding.hospitalName}`;
  }, [branding.hospitalName]);

  const jumpTo = (id: string) => {
    setMobileTocOpen(false);
    setActiveSection(id);
    const el = document.getElementById(id);
    if (el) el.scrollIntoView({behavior: 'smooth', block: 'start'});
  };

  return (
    <PublicChrome
      active="research-suite"
      branding={branding}
      onNavigate={onNavigate}
      onOpenLogin={onOpenLogin}
      onOpenVerify={onOpenVerify}
      onOpenHospitalBook={onOpenHospitalBook}
      onOpenRoiPortal={onOpenRoiPortal}
    >
      <div dir={dir} className="max-w-[1320px] mx-auto px-4 sm:px-6 lg:px-10 py-8 sm:py-10">
        {/* Mobile Section Nav */}
        <div className="lg:hidden mb-5">
          <button
            type="button"
            onClick={() => setMobileTocOpen((v) => !v)}
            className="w-full flex items-center justify-between gap-2 px-4 py-2.5 rounded-md border border-slate-200 bg-white text-sm font-semibold text-navy cursor-pointer"
          >
            <span className="inline-flex items-center gap-2">
              <Menu className="w-4 h-4 text-slate-700" />
              <span>Research Suite Outline</span>
            </span>
            {mobileTocOpen ? <X className="w-4 h-4" /> : <ArrowRight className="w-4 h-4" />}
          </button>
          {mobileTocOpen && (
            <div className="mt-2 p-3 rounded-md border border-slate-200 bg-white space-y-1">
              {TOC_ITEMS.map((item) => (
                <button
                  key={item.id}
                  type="button"
                  onClick={() => jumpTo(item.id)}
                  className={`w-full flex items-center gap-2 px-3 py-2 rounded-md text-xs text-start cursor-pointer ${
                    activeSection === item.id ? 'bg-navy text-white font-semibold' : 'text-slate-700 hover:bg-slate-50'
                  }`}
                >
                  <span className="font-mono opacity-75">{item.num}</span>
                  <span>{item.label}</span>
                </button>
              ))}
            </div>
          )}
        </div>

        <div className="grid grid-cols-1 lg:grid-cols-[260px_minmax(0,1fr)] gap-8 items-start">
          {/* Sticky Left Sidebar */}
          <aside className="hidden lg:block sticky top-24 space-y-5">
            <div className="bg-white border border-slate-200 rounded-md p-4 space-y-3">
              <div className="text-xs font-semibold text-slate-500 px-2">
                Research &amp; Trials Suite
              </div>
              <nav aria-label="Research suite outline" className="space-y-0.5">
                {TOC_ITEMS.map((item) => (
                  <button
                    key={item.id}
                    type="button"
                    onClick={() => jumpTo(item.id)}
                    className={`w-full flex items-center gap-2.5 px-2.5 py-2 rounded-md text-start text-xs cursor-pointer ${
                      activeSection === item.id
                        ? 'bg-navy text-white font-semibold'
                        : 'text-slate-700 hover:bg-slate-100 font-medium'
                    }`}
                  >
                    <span className="font-mono text-[11px] opacity-75">{item.num}</span>
                    <span className="truncate">{item.label}</span>
                  </button>
                ))}
              </nav>
            </div>

            <div className="bg-white border border-slate-200 rounded-md p-4 space-y-2.5">
              <div className="text-xs font-semibold text-navy">Optional Add-On Module</div>
              <p className="text-xs text-slate-600 leading-relaxed">
                Standard clinics keep a simple Hospital CDMS workspace. Teaching hospitals, CROs, and NGOs enable the Research Suite whenever they launch a study.
              </p>
              <button
                type="button"
                onClick={onOpenLogin}
                className="w-full py-2 px-3 rounded-md bg-navy text-white text-xs font-semibold hover:bg-navy-hover cursor-pointer"
              >
                Open Research Console
              </button>
            </div>
          </aside>

          {/* Main Column */}
          <main className="min-w-0 space-y-10">
            {/* 01. Hero */}
            <section id="suite-overview" className="scroll-mt-24 bg-white border border-slate-200 rounded-md p-6 sm:p-9 space-y-6">
              <div className="flex flex-wrap items-center gap-x-2.5 gap-y-1 text-xs text-slate-500">
                <span className="font-semibold text-teal-800">Optional Enterprise Extension</span>
                <span aria-hidden="true">·</span>
                <span>Research CDMS (EDC)</span>
                <span aria-hidden="true">·</span>
                <span>electronic Trial Master File (eTMF)</span>
                <span aria-hidden="true">·</span>
                <span>DIA Reference Model v3.3.1</span>
              </div>

              <div className="space-y-4 max-w-3xl">
                <h1 className="font-display text-3xl sm:text-5xl font-bold tracking-tight text-navy leading-[1.12] [text-wrap:balance]">
                  OPES Research &amp; Trials Suite: EDC + eTMF Built for Real Hospitals
                </h1>
                <p className="text-base sm:text-lg text-slate-700 leading-relaxed">
                  Extend OPES CDMS seamlessly into clinical trials without forcing teaching hospitals, NGO outbreak cohorts, or regional CROs to pay $3,000–$10,000/month for disconnected Veeva or Medidata silos. Capture eSource-linked eCRFs, manage data queries and SDV, and maintain an inspection-ready DIA Zones 01–11 eTMF on one offline-ready, 20-language platform.
                </p>
              </div>

              <div className="grid grid-cols-2 md:grid-cols-4 gap-4 pt-4 border-t border-slate-200">
                {[
                  {value: '88', label: 'Gap-Audited EDC & eTMF Forms'},
                  {value: '11 Zones', label: 'DIA TMF Reference Model'},
                  {value: 'Auto Scan', label: 'Missing Doc & Field Auditor'},
                  {value: '3× Cheaper', label: 'Than Legacy eTMF / EDC'},
                ].map((m) => (
                  <div key={m.label} className="space-y-1">
                    <div className="font-display font-mono tabular-nums text-2xl font-bold text-navy">{m.value}</div>
                    <div className="text-xs text-slate-600">{m.label}</div>
                  </div>
                ))}
              </div>

              <div className="flex flex-wrap items-center gap-3 pt-1">
                <button
                  type="button"
                  onClick={onOpenLogin}
                  className="inline-flex items-center gap-2 px-4 py-2.5 rounded-md bg-navy text-xs sm:text-sm font-semibold text-white hover:bg-navy-hover cursor-pointer"
                >
                  <FlaskConical className="w-4 h-4" />
                  <span>Launch Live Research &amp; eTMF Console</span>
                  <ArrowRight className={`w-4 h-4 ${isRtl ? 'rotate-180' : ''}`} />
                </button>
                <button
                  type="button"
                  onClick={() => onNavigate('/directory')}
                  className="inline-flex items-center gap-2 px-4 py-2.5 rounded-md border border-slate-300 bg-white text-xs sm:text-sm font-semibold text-navy hover:border-navy cursor-pointer"
                >
                  <FileText className="w-4 h-4 text-slate-700" />
                  <span>Browse All 88 EDC &amp; eTMF Forms</span>
                </button>
              </div>
            </section>

            {/* 02. Hospital CDMS -> Research EDC -> eTMF Bridge */}
            <section id="care-to-research" className="scroll-mt-24 space-y-5">
              <div className="space-y-2">
                <div className="text-xs font-mono text-teal-800 font-semibold">02. Zero Double-Entry Architecture</div>
                <h2 className="font-display text-2xl sm:text-3xl font-bold tracking-tight text-navy">
                  One Connected Pipeline: Hospital Care → eSource EDC → Inspection-Ready eTMF
                </h2>
                <p className="text-sm sm:text-base text-slate-600 max-w-3xl leading-relaxed">
                  Standard hospitals stay clean and focused on daily Hospital CDMS care. When a teaching hospital, research institute, or NGO runs a clinical study, they turn on the Research Suite so everyday patient care connects directly to regulatory-grade trial documentation.
                </p>
              </div>

              <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
                {[
                  {
                    icon: ShieldCheck,
                    kicker: 'Pillar 1 · Core Default',
                    title: 'Hospital CDMS (Daily Care)',
                    body: '1,472+ governed hospital forms, bilingual printing, SHA-256 QR certificates, and EMR Forms API—untouched and clutter-free for standard clinics.',
                  },
                  {
                    icon: Database,
                    kicker: 'Pillar 2 · Trial Data Capture',
                    title: 'Research CDMS / EDC (eSource)',
                    body: 'Links directly to Hospital MRNs to pre-fill subject demographics, runs Subject × Visit eCRF matrices, auto-raises range/Hy’s Law queries, tracks CRA SDV, and exports CDISC ODM/SDTM.',
                  },
                  {
                    icon: FolderArchive,
                    kicker: 'Pillar 3 · Regulatory Binder',
                    title: 'electronic Trial Master File (eTMF)',
                    body: 'Organizes protocols, IRB approvals, investigator CVs, delegation logs, and IP accountability across all 11 DIA Reference Model zones with expiry alerts and Read-Only Inspector Mode.',
                  },
                ].map((col) => {
                  const Icon = col.icon;
                  return (
                    <div key={col.title} className="bg-white border border-slate-200 rounded-md p-5 space-y-2.5">
                      <div className="flex items-center gap-2 text-xs font-semibold text-teal-800">
                        <Icon className="w-4 h-4 shrink-0" />
                        <span>{col.kicker}</span>
                      </div>
                      <h3 className="font-display text-base font-bold text-navy">{col.title}</h3>
                      <p className="text-xs sm:text-sm text-slate-600 leading-relaxed">{col.body}</p>
                    </div>
                  );
                })}
              </div>
            </section>

            {/* 03. All 11 DIA TMF Zones */}
            <section id="etmf-zones" className="scroll-mt-24 space-y-5">
              <div className="space-y-2">
                <div className="text-xs font-mono text-teal-800 font-semibold">03. DIA TMF Reference Model v3.3.1</div>
                <h2 className="font-display text-2xl sm:text-3xl font-bold tracking-tight text-navy">
                  Complete 11-Zone eTMF Structure — Ready on Day One
                </h2>
                <p className="text-sm text-slate-600 max-w-3xl">
                  Every new clinical study automatically initializes expected Trial, Country, and Site artifacts across all 11 DIA zones with built-in QC approval, expiry tracking, and 21 CFR Part 11 signature sealing.
                </p>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3.5">
                {DIA_TMF_ZONES.map((z) => (
                  <div key={z.code} className="bg-white border border-slate-200 rounded-md p-4 space-y-2">
                    <div className="flex items-center justify-between gap-2">
                      <span className="font-mono text-xs font-bold text-teal-800">Zone {z.code}</span>
                      <span className="font-mono text-[11px] text-slate-500">{z.coreArtifacts.length} core templates</span>
                    </div>
                    <h3 className="text-sm font-bold text-navy">{z.name.replace(/^Zone \d+ · /, '')}</h3>
                    <p className="text-xs text-slate-600 leading-relaxed">{z.description}</p>
                  </div>
                ))}
              </div>
            </section>

            {/* 04. Research CDMS / EDC Technical Controls */}
            <section id="edc-capabilities" className="scroll-mt-24 bg-white border border-slate-200 rounded-md p-6 sm:p-8 space-y-5">
              <div className="space-y-2">
                <div className="text-xs font-mono text-teal-800 font-semibold">04. ICH-GCP E6(R3) &amp; 21 CFR Part 11 Controls</div>
                <h2 className="font-display text-2xl sm:text-3xl font-bold tracking-tight text-navy">
                  Built for Emerging-Market, Academic &amp; Global Outbreak Trials
                </h2>
              </div>

              <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4 text-xs sm:text-sm">
                {[
                  {icon: ClipboardCheck, title: 'Automated Edit Checks & Data Queries', desc: 'Triggers automatic discrepancy queries on Hy’s Law hepatotoxicity (ALT >3×ULN), hypoxia (SpO2 <92%), and 24-hour SAE triggers with full open/answer/close audit trail.'},
                  {icon: Lock, title: 'SDV, Part 11 Signatures & Database Lock', desc: 'CRA Source Data Verification, Investigator electronic signatures with explicit regulatory meaning, and Study Database Hard-Lock blocked until 0 open queries remain.'},
                  {icon: WifiOff, title: 'Offline PWA + 20-Language Bilingual eCRFs', desc: 'Unlike US-only EDC platforms that fail on clinic Wi-Fi drops, OPES captures offline eCRFs and bilingual English/French/Arabic consents seamlessly.'},
                  {icon: Globe2, title: 'CDISC ODM 1.3.2 XML & SDTM CSV Export', desc: 'One-click biostatistics-ready snapshots with formula-safe CSV export and SHA-256 dataset checksum sealing.'},
                  {icon: ShieldCheck, title: 'Read-Only Regulatory Inspector Mode', desc: 'Grant FDA, EMA, WHO, or Ministry of Health auditors instant read-only access to DIA completeness scores, expiry logs, and immutable audit chains.'},
                  {icon: CheckCircle2, title: 'Automated Gap, Missing Doc & Field Scanner', desc: 'Continuously scans every study for missing DIA eTMF artifacts, uncreated Subject × Visit eCRFs, blank required fields, pending SDV/PI signatures, and ≤90-day expiring IRB/GCP/License certificates with 1-click fixes & CSV export.'},
                ].map((c) => {
                  const Icon = c.icon;
                  return (
                    <div key={c.title} className="border border-slate-200 rounded-md p-4 space-y-2">
                      <Icon className="w-4 h-4 text-slate-700" />
                      <div className="font-bold text-navy">{c.title}</div>
                      <p className="text-xs text-slate-600 leading-relaxed">{c.desc}</p>
                    </div>
                  );
                })}
              </div>
            </section>

            {/* 05. 88 Built-in Forms Preview */}
            <section id="trial-forms" className="scroll-mt-24 space-y-4">
              <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-3">
                <div className="space-y-1">
                  <div className="text-xs font-mono text-teal-800 font-semibold">05. Zero Form-Building Lag · Gap-Audited</div>
                  <h2 className="font-display text-2xl sm:text-3xl font-bold tracking-tight text-navy">
                    88 Pre-Built EDC eCRFs &amp; eTMF DIA Templates Included
                  </h2>
                </div>
                <button
                  type="button"
                  onClick={() => onNavigate('/directory')}
                  className="text-xs font-semibold text-teal-800 hover:text-navy inline-flex items-center gap-1 cursor-pointer"
                >
                  <span>Explore all 88 forms in Directory</span>
                  <ArrowRight className="w-3.5 h-3.5" />
                </button>
              </div>

              <div className="bg-white border border-slate-200 rounded-md overflow-hidden">
                <div className="grid grid-cols-1 md:grid-cols-2 divide-y md:divide-y-0 md:divide-x divide-slate-100">
                  {RESEARCH_SAMPLE_FORMS.map((f) => (
                    <div key={f.code} className="px-4 py-3 border-b border-slate-100 flex items-baseline gap-2.5 text-xs">
                      <span className="font-mono font-bold text-teal-800 shrink-0">{f.code}</span>
                      <span className="text-slate-800 font-medium">{f.title}</span>
                    </div>
                  ))}
                </div>
              </div>
            </section>

            {/* 06. 3x Cheaper Research Pricing */}
            <section id="research-pricing" className="scroll-mt-24 space-y-5">
              <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-3">
                <div className="space-y-1">
                  <div className="text-xs font-mono text-teal-800 font-semibold">06. Disruptive Clinical Trial Pricing</div>
                  <h2 className="font-display text-2xl sm:text-3xl font-bold tracking-tight text-navy">
                    3× Cheaper Than Legacy eTMF &amp; EDC Vendors
                  </h2>
                </div>
                <div className="inline-flex items-center gap-1 p-1 bg-slate-100 rounded-md self-start">
                  <button
                    type="button"
                    onClick={() => setCurrencyView('USD')}
                    className={`px-3 py-1.5 text-xs font-semibold rounded-sm cursor-pointer ${
                      currencyView === 'USD' ? 'bg-white text-navy' : 'text-slate-600'
                    }`}
                  >
                    USD ($)
                  </button>
                  <button
                    type="button"
                    onClick={() => setCurrencyView('XAF')}
                    className={`px-3 py-1.5 text-xs font-semibold rounded-sm cursor-pointer ${
                      currencyView === 'XAF' ? 'bg-white text-navy' : 'text-slate-600'
                    }`}
                  >
                    FCFA (XAF)
                  </button>
                </div>
              </div>

              <div className="grid grid-cols-1 md:grid-cols-3 gap-5">
                {RESEARCH_SUITE_PLANS.map((plan) => (
                  <div
                    key={plan.code}
                    className={`bg-white rounded-md p-6 flex flex-col justify-between gap-5 border ${
                      plan.featured ? 'border-navy ring-1 ring-navy/10' : 'border-slate-200'
                    }`}
                  >
                    <div className="space-y-4">
                      <div>
                        <div className="text-xs text-slate-500">{plan.audience}</div>
                        <h3 className="font-display text-lg font-bold text-navy mt-0.5">{plan.name}</h3>
                      </div>

                      <div className="space-y-1 pb-3 border-b border-slate-100">
                        <div className="flex items-baseline gap-1.5">
                          <span className="font-mono tabular-nums text-3xl font-bold text-navy">
                            {currencyView === 'USD'
                              ? `$${plan.monthlyUsd.toLocaleString()}`
                              : `${plan.monthlyXaf.toLocaleString()} XAF`}
                          </span>
                          <span className="text-xs text-slate-500">/ month</span>
                        </div>
                        <div className="text-xs font-mono tabular-nums text-emerald-800">
                          <span className="line-through text-slate-400 me-1.5">
                            {currencyView === 'USD'
                              ? `$${plan.competitorMonthlyUsd.toLocaleString()}/mo`
                              : `${(plan.competitorMonthlyUsd * 600).toLocaleString()} XAF/mo`}
                          </span>
                          <span className="font-semibold">{plan.savingsLabel}</span>
                        </div>
                        <div className="text-[11px] font-mono text-slate-500 pt-1">{plan.limits}</div>
                      </div>

                      <ul className="space-y-2">
                        {plan.highlights.map((h) => (
                          <li key={h} className="flex items-start gap-2 text-xs text-slate-700">
                            <Check className="w-4 h-4 text-slate-700 shrink-0 mt-0.5" />
                            <span>{h}</span>
                          </li>
                        ))}
                      </ul>
                    </div>

                    <button
                      type="button"
                      onClick={onOpenLogin}
                      className={`min-h-[42px] w-full rounded-md text-xs font-semibold cursor-pointer ${
                        plan.featured
                          ? 'bg-navy text-white hover:bg-navy-hover'
                          : 'border border-slate-300 bg-white text-navy hover:bg-slate-50'
                      }`}
                    >
                      Launch Research Suite
                    </button>
                  </div>
                ))}
              </div>
            </section>
          </main>
        </div>
      </div>
    </PublicChrome>
  );
}
