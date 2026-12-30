import {useEffect, useMemo, useState} from 'react';
import {
  AlertTriangle,
  ArrowRight,
  BookOpen,
  Code2,
  FlaskConical,
  HelpCircle,
  Info,
  Newspaper,
  Palette,
  Printer,
  Search,
  X,
} from 'lucide-react';
import {useLanguage} from '../contexts/LanguageContext.tsx';
import {DEFAULT_BRANDING, type HospitalBranding} from '../shared/types.ts';
import {
  detectResultFlagTone,
  getResultOverrideClasses,
  getVitalAlertTone,
  TONE_STYLES,
  type SemanticTone,
} from './clinical-form-colors.ts';
import {PublicChrome} from './PublicChrome.tsx';

interface ReferenceViewProps {
  branding?: HospitalBranding;
  onNavigate: (path: string) => void;
  onOpenLogin: () => void;
  onOpenVerify: () => void;
  onOpenHospitalBook: () => void;
  onOpenRoiPortal: () => void;
}

/* ═══════════════════════════════════════════════════════════════════════════
 * 1. CLINICAL COLOR CODING STANDARDS DATA
 * ═══════════════════════════════════════════════════════════════════════════ */

interface ColorStandardCard {
  id: string;
  tone: SemanticTone | 'triage-orange' | 'tube-purple' | 'tube-blue' | 'tube-gold' | 'tube-green' | 'tube-gray' | 'waste-yellow' | 'waste-black';
  category: 'FORMS' | 'TRIAGE' | 'TUBES' | 'WASTE';
  name: string;
  hex: string;
  badgeText: string;
  swatchClass: string;
  cardBorderClass: string;
  headerBgClass: string;
  textAccentClass: string;
  meaning: string;
  examples: string[];
  actionRequired: string;
}

const COLOR_STANDARDS: ColorStandardCard[] = [
  {
    id: 'form-red',
    tone: 'critical',
    category: 'FORMS',
    name: 'Crimson Red — Critical, Allergies & Abnormal Results',
    hex: '#B91C1C',
    badgeText: 'CRITICAL / PANIC / ALLERGY',
    swatchClass: 'bg-red-600',
    cardBorderClass: 'border-red-200',
    headerBgClass: 'bg-red-50/90',
    textAccentClass: 'text-red-800',
    meaning:
      'Reserved exclusively for life-safety alerts, critical panic lab results, severe allergies, blood type/Rh incompatibility risks, DNR/code status, and abnormal triage vitals.',
    examples: [
      'Drug & anaphylaxis allergy headers',
      'Blood Group (ABO) & Rh Factor fields',
      'Lab flags: POSITIVE, REACTIVE, HIGH (H), LOW (L), CRITICAL (HH/LL)',
      'Breached vitals: SpO2 < 92%, BP >= 160/100 or < 90/60, HR >= 110 or < 50',
    ],
    actionRequired: 'Immediate clinician review, allergy cross-check, or critical-value callback before treatment proceeds.',
  },
  {
    id: 'form-amber',
    tone: 'warning',
    category: 'FORMS',
    name: 'Telemetry Amber — Precautions, Isolation & Pending Review',
    hex: '#B45309',
    badgeText: 'PRECAUTION / PENDING',
    swatchClass: 'bg-amber-500',
    cardBorderClass: 'border-amber-200',
    headerBgClass: 'bg-amber-50/90',
    textAccentClass: 'text-amber-900',
    meaning:
      'Signals operational precautions, infection control protocols, contrast/fasting checks, cold-chain excursions, and borderline or equivocal lab values needing verification.',
    examples: [
      'NPO / Fasting & Contrast Renal Safety checklists',
      'Airborne, Droplet, or Contact Isolation precautions',
      'Pharmacy 2-8 C Cold-Chain excursion & radiation dose flags',
      'Lab flags: EQUIVOCAL, BORDERLINE, IN PROGRESS, REPEAT',
    ],
    actionRequired: 'Verify preconditions, apply PPE/isolation controls, or schedule confirmatory specimen repeat.',
  },
  {
    id: 'form-sky',
    tone: 'vitals',
    category: 'FORMS',
    name: 'Clinical Sky Blue — Vital Signs & Physiological Monitoring',
    hex: '#0369A1',
    badgeText: 'VITALS / TRIAGE',
    swatchClass: 'bg-sky-600',
    cardBorderClass: 'border-sky-200',
    headerBgClass: 'bg-sky-50/90',
    textAccentClass: 'text-sky-900',
    meaning:
      'Identifies baseline physiological measurements, nurse triage charts, Apgar/Glasgow Coma Scale scores, and inpatient fluid intake/output ledgers.',
    examples: [
      'Blood Pressure (mmHg), Pulse (bpm), Temp (C), RR, SpO2 (%)',
      'Pain Score (0-10), BMI & anthropometrics',
      'ICU 24-hour ventilator & fluid balance monitoring',
      'Auto-elevates to Crimson Red when thresholds breach safe ranges',
    ],
    actionRequired: 'Record baseline reading with timestamp; escalate automatically if cell shifts to Red.',
  },
  {
    id: 'form-cyan',
    tone: 'lab',
    category: 'FORMS',
    name: 'Diagnostic Cyan — Laboratory, Pathology & Imaging Panels',
    hex: '#0E7490',
    badgeText: 'DIAGNOSTIC / LAB',
    swatchClass: 'bg-cyan-600',
    cardBorderClass: 'border-cyan-200',
    headerBgClass: 'bg-cyan-50/90',
    textAccentClass: 'text-cyan-900',
    meaning:
      'Highlights diagnostic specimen requisitions, quantitative analyte grids, microbiology culture tables, and radiology/ultrasound findings.',
    examples: [
      'Hematology (CBC), Renal, Liver & Metabolic chemistry panels',
      'Serology, Malaria smears, AFB/GeneXpert & Urinalysis grids',
      'Radiology CT, MRI, Ultrasound, Doppler & X-Ray impression blocks',
      'Specimen collection timestamp, accession ID & reference intervals',
    ],
    actionRequired: 'Confirm patient identifiers, specimen integrity, and analyzer units before validation.',
  },
  {
    id: 'form-emerald',
    tone: 'medication',
    category: 'FORMS',
    name: 'Emerald Green — Medications, Treatment Plans & Normal Outcomes',
    hex: '#047857',
    badgeText: 'RX / NORMAL / CLEAR',
    swatchClass: 'bg-emerald-600',
    cardBorderClass: 'border-emerald-200',
    headerBgClass: 'bg-emerald-50/90',
    textAccentClass: 'text-emerald-900',
    meaning:
      'Marks verified normal or non-reactive diagnostic results alongside active prescriptions, medication administration records (MAR), and discharge care plans.',
    examples: [
      'Lab flags: NORMAL, WNL, NEGATIVE, NON-REACTIVE, SENSITIVE (S)',
      'Prescription drug, dosage, route, frequency & duration grids',
      'Vaccination / EPI immunization lot records & fitness clearance',
      'Discharge home-care instructions & follow-up appointments',
    ],
    actionRequired: 'Cross-verify against Red allergy fields before dispensing or administering.',
  },
  {
    id: 'form-violet',
    tone: 'consent',
    category: 'FORMS',
    name: 'Governance Violet — Informed Consent, Legal & Sign-Off',
    hex: '#6D28D9',
    badgeText: 'CONSENT / SIGNATURE',
    swatchClass: 'bg-violet-600',
    cardBorderClass: 'border-violet-200',
    headerBgClass: 'bg-violet-50/90',
    textAccentClass: 'text-violet-900',
    meaning:
      'Distinguishes legally binding patient/guardian consents, witness attestations, physician co-signatures, and forensic medical certificates.',
    examples: [
      'Surgical, anesthesia & blood transfusion consent blocks',
      'Dual digital signature pads & hospital official stamp seals',
      'Release of Information (ROI) & confidentiality attestations',
      'Medical Certificate QR verification & lock audit controls',
    ],
    actionRequired: 'Explain risks/alternatives in patient language and capture dated signature + co-sign.',
  },
  {
    id: 'form-navy',
    tone: 'neutral',
    category: 'FORMS',
    name: 'Institutional Navy — Administrative & Clinical Narrative',
    hex: '#0F2B46',
    badgeText: 'DEMOGRAPHICS / NOTES',
    swatchClass: 'bg-[#0F2B46]',
    cardBorderClass: 'border-slate-200',
    headerBgClass: 'bg-slate-50',
    textAccentClass: 'text-navy',
    meaning:
      'Clean high-contrast baseline for Master Patient Index (MPI) demographics, chief complaint narratives, ward bed assignment, and administrative identifiers.',
    examples: [
      'Patient MRN, full legal name, DOB, sex & next of kin',
      'Facility header, department code & document revision footer',
      'General History of Present Illness (HPI) & social history',
    ],
    actionRequired: 'Confirm two unique patient identifiers (Full Name + MRN or DOB) at every encounter.',
  },
  // Emergency Triage 5-Level System
  {
    id: 'triage-red',
    tone: 'critical',
    category: 'TRIAGE',
    name: 'Triage Red — Level 1 Resuscitation (Immediate · 0 min)',
    hex: '#DC2626',
    badgeText: 'LEVEL 1 · RESUSCITATION',
    swatchClass: 'bg-red-600',
    cardBorderClass: 'border-red-200',
    headerBgClass: 'bg-red-50',
    textAccentClass: 'text-red-800',
    meaning: 'Immediate threat to airway, breathing, circulation, or neurologic life/limb viability.',
    examples: ['Cardiac/respiratory arrest', 'Active severe hemorrhage / shock', 'Status epilepticus or SpO2 < 85%'],
    actionRequired: 'Move directly to Resuscitation Bay; physician bedside at T+0 min.',
  },
  {
    id: 'triage-orange',
    tone: 'triage-orange',
    category: 'TRIAGE',
    name: 'Triage Orange — Level 2 Very Urgent (Target <= 10 min)',
    hex: '#EA580C',
    badgeText: 'LEVEL 2 · EMERGENT',
    swatchClass: 'bg-orange-600',
    cardBorderClass: 'border-orange-200',
    headerBgClass: 'bg-orange-50',
    textAccentClass: 'text-orange-900',
    meaning: 'High-risk presentation, severe pain (>= 8/10), altered mental status, or time-sensitive ischemia.',
    examples: ['Acute chest pain / suspected ACS', 'Acute stroke symptoms (< 4.5 h)', 'Sepsis criteria or severe asthma'],
    actionRequired: 'STAT ECG/labs within 10 minutes; continuous telemetry monitoring.',
  },
  {
    id: 'triage-amber',
    tone: 'warning',
    category: 'TRIAGE',
    name: 'Triage Yellow — Level 3 Urgent (Target <= 30-60 min)',
    hex: '#D97706',
    badgeText: 'LEVEL 3 · URGENT',
    swatchClass: 'bg-amber-500',
    cardBorderClass: 'border-amber-200',
    headerBgClass: 'bg-amber-50',
    textAccentClass: 'text-amber-900',
    meaning: 'Stable hemodynamics requiring >= 2 diagnostic/therapeutic resources (imaging, IV therapy, labs).',
    examples: ['Moderate dehydration or high fever', 'Closed extremity fracture', 'Abdominal pain with stable vitals'],
    actionRequired: 'Initiate nursing orders/lab draw; reassess vitals every 30 minutes.',
  },
  {
    id: 'triage-green',
    tone: 'medication',
    category: 'TRIAGE',
    name: 'Triage Green — Level 4 Standard (Target <= 60-120 min)',
    hex: '#059669',
    badgeText: 'LEVEL 4 · LESS URGENT',
    swatchClass: 'bg-emerald-600',
    cardBorderClass: 'border-emerald-200',
    headerBgClass: 'bg-emerald-50',
    textAccentClass: 'text-emerald-900',
    meaning: 'Single resource needed (simple suture, single X-ray, oral prescription) with normal vitals.',
    examples: ['Minor laceration needing closure', 'Simple UTI or earache', 'Ankle sprain without deformity'],
    actionRequired: 'Route to Fast-Track / Outpatient Urgent Clinic bay.',
  },
  {
    id: 'triage-blue',
    tone: 'vitals',
    category: 'TRIAGE',
    name: 'Triage Blue — Level 5 Non-Urgent (Routine Queue)',
    hex: '#0284C7',
    badgeText: 'LEVEL 5 · NON-URGENT',
    swatchClass: 'bg-sky-600',
    cardBorderClass: 'border-sky-200',
    headerBgClass: 'bg-sky-50',
    textAccentClass: 'text-sky-900',
    meaning: 'Zero acute diagnostic resources; chronic prescription refill, suture removal, or routine check.',
    examples: ['Prescription renewal', 'Immunization / medical certificate', 'Mild chronic rash'],
    actionRequired: 'Schedule same-day OPD consultation slot.',
  },
  // Laboratory Vacutainer Tubes
  {
    id: 'tube-purple',
    tone: 'tube-purple',
    category: 'TUBES',
    name: 'Lavender / Purple Top — K2/K3 EDTA',
    hex: '#7C3AED',
    badgeText: 'EDTA ANTICOAGULANT',
    swatchClass: 'bg-violet-600',
    cardBorderClass: 'border-violet-200',
    headerBgClass: 'bg-violet-50',
    textAccentClass: 'text-violet-900',
    meaning: 'Chelates calcium to preserve cellular morphology for hematology and molecular diagnostics.',
    examples: ['Complete Blood Count (CBC / FBC) & Reticulocytes', 'HbA1c, ESR, Malaria thick/thin film', 'ABO/Rh Typing & Viral Load PCR'],
    actionRequired: 'Invert gently 8-10 times immediately; never centrifuge for serum chemistry.',
  },
  {
    id: 'tube-lightblue',
    tone: 'tube-blue',
    category: 'TUBES',
    name: 'Light Blue Top — 3.2% Sodium Citrate',
    hex: '#0284C7',
    badgeText: 'CITRATE · 9:1 RATIO',
    swatchClass: 'bg-sky-500',
    cardBorderClass: 'border-sky-200',
    headerBgClass: 'bg-sky-50',
    textAccentClass: 'text-sky-900',
    meaning: 'Reversible calcium binding dedicated to coagulation cascade assays.',
    examples: ['PT / INR, aPTT, Fibrinogen', 'D-Dimer & Thrombophilia workup'],
    actionRequired: 'Must fill strictly to the black fill line (9:1 blood-to-citrate ratio) or reject.',
  },
  {
    id: 'tube-gold',
    tone: 'tube-gold',
    category: 'TUBES',
    name: 'Gold / Red SST Top — Clot Activator & Gel Separator',
    hex: '#D97706',
    badgeText: 'SERUM SEPARATOR',
    swatchClass: 'bg-amber-500',
    cardBorderClass: 'border-amber-200',
    headerBgClass: 'bg-amber-50',
    textAccentClass: 'text-amber-900',
    meaning: 'Silica particles accelerate clotting and polymer gel separates serum upon centrifugation.',
    examples: ['Electrolytes, Urea, Creatinine (RFT)', 'Liver Enzymes (ALT/AST/ALP/Bilirubin)', 'Lipids, CRP, TSH/Hormones, HIV/HBV/HCV Serology'],
    actionRequired: 'Allow 30 min upright clotting before centrifuging; invert 5 times.',
  },
  {
    id: 'tube-green',
    tone: 'tube-green',
    category: 'TUBES',
    name: 'Green Top — Lithium Heparin',
    hex: '#16A34A',
    badgeText: 'STAT PLASMA HEPARIN',
    swatchClass: 'bg-emerald-600',
    cardBorderClass: 'border-emerald-200',
    headerBgClass: 'bg-emerald-50',
    textAccentClass: 'text-emerald-900',
    meaning: 'Inhibits thrombin without waiting for clotting—ideal for ER/ICU STAT turnaround.',
    examples: ['STAT BMP / Electrolytes & Troponin', 'Ammonia (on ice), Arterial/Venous Electrolytes'],
    actionRequired: 'Invert 8 times; deliver STAT plasma tubes directly without 30-min clot delay.',
  },
  {
    id: 'tube-gray',
    tone: 'tube-gray',
    category: 'TUBES',
    name: 'Gray Top — Sodium Fluoride / Potassium Oxalate',
    hex: '#475569',
    badgeText: 'GLYCOLYSIS INHIBITOR',
    swatchClass: 'bg-slate-600',
    cardBorderClass: 'border-slate-300',
    headerBgClass: 'bg-slate-100',
    textAccentClass: 'text-slate-800',
    meaning: 'Fluoride blocks enolase enzyme so red cells stop consuming glucose in transit.',
    examples: ['Fasting Blood Glucose & OGTT Tolerance', 'Plasma Lactate (deliver on ice)', 'Blood Alcohol Forensics'],
    actionRequired: 'Invert 8 times; label exact fasting/post-load collection time.',
  },
  // Hospital Waste Segregation
  {
    id: 'waste-yellow',
    tone: 'waste-yellow',
    category: 'WASTE',
    name: 'Yellow Biohazard Bin & Rigid Sharps Box',
    hex: '#CA8A04',
    badgeText: 'INFECTIOUS & SHARPS',
    swatchClass: 'bg-yellow-500',
    cardBorderClass: 'border-yellow-300',
    headerBgClass: 'bg-yellow-50',
    textAccentClass: 'text-yellow-950',
    meaning: 'Contaminated gauze, IV tubing, isolation PPE, culture plates, and puncture-proof sharps containers.',
    examples: ['Used needles, scalpels, lancets (rigid sharps box)', 'Blood-soaked dressings & microbiologic cultures'],
    actionRequired: 'Seal at 3/4 full; route for autoclaving or high-temp medical incineration.',
  },
  {
    id: 'waste-red',
    tone: 'critical',
    category: 'WASTE',
    name: 'Red Bin — Pathological, Blood Bags & Anatomical Waste',
    hex: '#DC2626',
    badgeText: 'ANATOMICAL / BLOOD',
    swatchClass: 'bg-red-600',
    cardBorderClass: 'border-red-200',
    headerBgClass: 'bg-red-50',
    textAccentClass: 'text-red-900',
    meaning: 'Recognizable human tissues, placentas, surgical specimens, and expired blood transfusion units.',
    examples: ['Delivery room placentas & surgical biopsies', 'Blood bank bags & tubing sets'],
    actionRequired: 'Double-bag leakproof containment with strict anatomical disposal chain-of-custody.',
  },
  {
    id: 'waste-black',
    tone: 'waste-black',
    category: 'WASTE',
    name: 'Black Bin — Non-Hazardous General Domestic Waste',
    hex: '#1E293B',
    badgeText: 'GENERAL / NON-CLINICAL',
    swatchClass: 'bg-slate-900',
    cardBorderClass: 'border-slate-300',
    headerBgClass: 'bg-slate-100',
    textAccentClass: 'text-slate-900',
    meaning: 'Uncontaminated packaging, paper towels, food wrappers, and office waste.',
    examples: ['Clean syringe outer wrappers', 'Administrative office paper & food waste'],
    actionRequired: 'Never mix infectious swabs or sharps into black bins.',
  },
];

export function PublicColorCodingView({
  branding = DEFAULT_BRANDING,
  onNavigate,
  onOpenLogin,
  onOpenVerify,
  onOpenHospitalBook,
  onOpenRoiPortal,
}: ReferenceViewProps) {
  const {dir, isRtl} = useLanguage();
  const [category, setCategory] = useState<'ALL' | 'FORMS' | 'TRIAGE' | 'TUBES' | 'WASTE'>('ALL');
  const [search, setSearch] = useState('');

  // Interactive Live Alert Simulator state
  const [simResultText, setSimResultText] = useState('POSITIVE (Critical)');
  const [simBp, setSimBp] = useState('172/108');
  const [simSpo2, setSimSpo2] = useState('89');

  useEffect(() => {
    document.title = `Clinical Color Coding Standards & Safety Palette | ${branding.hospitalName}`;
  }, [branding.hospitalName]);

  const filteredCards = useMemo(() => {
    const q = search.trim().toLowerCase();
    return COLOR_STANDARDS.filter((c) => {
      if (category !== 'ALL' && c.category !== category) return false;
      if (!q) return true;
      return `${c.name} ${c.badgeText} ${c.meaning} ${c.examples.join(' ')} ${c.hex}`
        .toLowerCase()
        .includes(q);
    });
  }, [category, search]);

  const simFlagTone = detectResultFlagTone(simResultText, 'result_status', true);
  const simResultClass =
    getResultOverrideClasses(simFlagTone) ?? TONE_STYLES.lab.inputEmptyClass;

  const bpState = getVitalAlertTone('bp', simBp);
  const spo2State = getVitalAlertTone('spo2', simSpo2);

  return (
    <PublicChrome
      active="color-coding"
      branding={branding}
      onNavigate={onNavigate}
      onOpenLogin={onOpenLogin}
      onOpenVerify={onOpenVerify}
      onOpenHospitalBook={onOpenHospitalBook}
      onOpenRoiPortal={onOpenRoiPortal}
    >
      <section dir={dir} className="max-w-[1320px] mx-auto px-4 sm:px-6 lg:px-10 py-8 sm:py-10">
        <div className="grid grid-cols-1 lg:grid-cols-[268px_minmax(0,1fr)] gap-8 items-start">
          {/* Sticky Left Sidebar */}
          <aside className="no-print lg:sticky lg:top-20 space-y-5">
            <div className="bg-white border border-slate-200 rounded-md p-4 space-y-3">
              <div className="text-xs font-semibold text-slate-500">
                Search Color Rules
              </div>
              <div className="relative">
                <Search className="w-4 h-4 text-slate-700 absolute start-3 top-1/2 -translate-y-1/2 pointer-events-none" />
                <input
                  type="search"
                  value={search}
                  onChange={(e) => setSearch(e.target.value)}
                  placeholder="Red, allergy, tube, hex..."
                  className="w-full h-9 ps-9 pe-8 rounded-md border border-slate-300 text-xs sm:text-sm focus:border-navy focus:outline-none"
                />
                {search && (
                  <button
                    type="button"
                    onClick={() => setSearch('')}
                    aria-label="Clear search"
                    className="absolute end-2 top-1/2 -translate-y-1/2 text-slate-400 hover:text-navy cursor-pointer"
                  >
                    <X className="w-3.5 h-3.5" />
                  </button>
                )}
              </div>
            </div>

            <div className="bg-white border border-slate-200 rounded-md p-4 space-y-2.5">
              <div className="text-xs font-semibold text-slate-500 px-1">
                Color Standard Domains
              </div>
              <nav aria-label="Color coding categories" className="space-y-0.5">
                {(
                  [
                    {id: 'ALL', label: 'All Standards', count: COLOR_STANDARDS.length},
                    {id: 'FORMS', label: 'Clinical Forms & Results', count: COLOR_STANDARDS.filter((c) => c.category === 'FORMS').length},
                    {id: 'TRIAGE', label: 'Emergency Triage', count: COLOR_STANDARDS.filter((c) => c.category === 'TRIAGE').length},
                    {id: 'TUBES', label: 'Lab Vacutainer Tubes', count: COLOR_STANDARDS.filter((c) => c.category === 'TUBES').length},
                    {id: 'WASTE', label: 'Biohazard Waste', count: COLOR_STANDARDS.filter((c) => c.category === 'WASTE').length},
                  ] as const
                ).map((tab) => {
                  const active = category === tab.id;
                  return (
                    <button
                      key={tab.id}
                      type="button"
                      onClick={() => setCategory(tab.id)}
                      className={`w-full flex items-center justify-between gap-2 px-2.5 py-2 rounded-md text-start text-xs transition-colors cursor-pointer ${
                        active
                          ? 'bg-navy text-white font-semibold'
                          : 'text-slate-700 hover:bg-slate-100 hover:text-navy font-medium'
                      }`}
                    >
                      <span className="truncate">{tab.label}</span>
                      <span className={`font-mono tabular-nums text-[11px] ${active ? 'text-teal-200' : 'text-slate-400'}`}>
                        {tab.count}
                      </span>
                    </button>
                  );
                })}
              </nav>
            </div>

            <div className="bg-white border border-slate-200 rounded-md p-4 space-y-2.5">
              <div className="text-xs font-semibold text-slate-500 px-1">
                On This Page
              </div>
              <div className="space-y-1 text-xs">
                {[
                  {label: 'Live Color-Trigger Preview', href: '#color-simulator'},
                  {label: 'Complete Color Matrix', href: '#color-matrix'},
                ].map((sec) => (
                  <a
                    key={sec.href}
                    href={sec.href}
                    className="block px-2 py-1.5 rounded-md font-medium text-slate-700 hover:bg-slate-50 hover:text-navy"
                  >
                    {sec.label}
                  </a>
                ))}
              </div>
            </div>

            <div className="bg-white border border-slate-200 rounded-md p-4 space-y-2">
              <div className="text-xs font-semibold text-slate-500 px-1">
                Clinical Reference Suite
              </div>
              <div className="space-y-1 text-xs">
                {[
                  {label: 'Proposed Lab Ranges', path: '/lab-ranges', icon: FlaskConical, color: 'text-cyan-700'},
                  {label: 'What Is OPES CDMS?', path: '/what-is-opes-cdms', icon: Info, color: 'text-sky-700'},
                  {label: 'EMR / IHIS Forms API', path: '/developers', icon: Code2, color: 'text-cyan-700'},
                  {label: 'Knowledge Library (Blog)', path: '/blog', icon: Newspaper, color: 'text-amber-600'},
                  {label: 'FAQ Answer Hub', path: '/faq', icon: HelpCircle, color: 'text-indigo-600'},
                  {label: 'Documentation (12 Ch.)', path: '/docs', icon: BookOpen, color: 'text-teal-700'},
                ].map((link) => {
                  const Icon = link.icon;
                  return (
                    <button
                      key={link.path}
                      type="button"
                      onClick={() => onNavigate(link.path)}
                      className="w-full flex items-center gap-2 px-2 py-1.5 rounded-md text-start font-medium text-slate-700 hover:bg-slate-50 hover:text-navy cursor-pointer"
                    >
                      <Icon className={`w-3.5 h-3.5 shrink-0 ${link.color}`} />
                      <span className="truncate">{link.label}</span>
                    </button>
                  );
                })}
              </div>
            </div>
          </aside>

          <div className="min-w-0 space-y-7">
        {/* Hero Header */}
        <header className="bg-white border border-slate-200 rounded-md p-6 sm:p-8 flex flex-col lg:flex-row lg:items-center justify-between gap-6">
          <div className="space-y-3 max-w-3xl">
            <div className="inline-flex items-center gap-2 text-xs font-semibold text-teal-clinical">
              <Palette className="w-4 h-4" />
              <span>Hospital Visual Safety Standard · Non-Hue-Only WCAG Accessible</span>
            </div>
            <h1 className="font-display text-2xl sm:text-4xl font-bold tracking-tight text-navy">
              Clinical Color Coding &amp; Safety Signal System
            </h1>
            <p className="text-sm sm:text-base text-slate-600 leading-relaxed">
              Every form, laboratory report, prescription, emergency triage chart, vacutainer order, and biohazard workflow uses deterministic color-coding paired with explicit text labels—so critical allergies and panic results stand out instantly without guesswork.
            </p>
          </div>
          <div className="flex flex-wrap items-center gap-2.5 shrink-0 no-print">
            <button
              type="button"
              onClick={() => window.print()}
              className="px-3.5 py-2 rounded-md border border-slate-300 bg-white text-xs font-semibold text-navy hover:border-navy inline-flex items-center gap-1.5 cursor-pointer"
            >
              <Printer className="w-3.5 h-3.5 text-slate-700" />
              <span>Print Wall Poster</span>
            </button>
            <button
              type="button"
              onClick={() => onNavigate('/lab-ranges')}
              className="px-4 py-2 rounded-md bg-navy text-xs font-semibold text-white hover:bg-navy-hover inline-flex items-center gap-1.5 cursor-pointer"
            >
              <FlaskConical className="w-3.5 h-3.5" />
              <span>Proposed Lab Ranges</span>
              <ArrowRight className={`w-3.5 h-3.5 ${isRtl ? 'rotate-180' : ''}`} />
            </button>
          </div>
        </header>

        {/* Live Interactive Color-Trigger Simulator */}
        <section id="color-simulator" className="scroll-mt-24 bg-white border border-slate-200 rounded-md p-6 sm:p-7 space-y-5 no-print">
          <div className="flex flex-col md:flex-row md:items-center justify-between gap-3 border-b border-slate-100 pb-4">
            <div>
              <h2 className="font-display text-lg sm:text-xl font-bold text-navy">
                Interactive Form Color-Trigger Preview
              </h2>
              <p className="text-xs sm:text-sm text-slate-600">
                Test how OPES CDMS clinical forms automatically re-color inputs in real time based on entered values and patient vitals.
              </p>
            </div>
            <div className="flex flex-wrap gap-1.5">
              {[
                {label: 'Critical Positive', res: 'POSITIVE (Critical)', bp: '172/108', spo2: '89'},
                {label: 'Pending / Borderline', res: 'BORDERLINE / Repeat', bp: '138/88', spo2: '94'},
                {label: 'Normal / Non-Reactive', res: 'NON-REACTIVE (Normal)', bp: '118/76', spo2: '98'},
              ].map((preset) => (
                <button
                  key={preset.label}
                  type="button"
                  onClick={() => {
                    setSimResultText(preset.res);
                    setSimBp(preset.bp);
                    setSimSpo2(preset.spo2);
                  }}
                  className="px-3 py-1.5 rounded-md border border-slate-200 bg-slate-50 text-xs font-semibold text-navy hover:border-navy cursor-pointer"
                >
                  {preset.label}
                </button>
              ))}
            </div>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
            <div className="space-y-1.5">
              <div className="flex items-center justify-between text-xs">
                <label htmlFor="sim-lab-flag" className="font-semibold text-navy">Lab / Screening Result</label>
                <span className={`font-mono font-bold ${
                  simFlagTone === 'abnormal'
                    ? 'text-red-700'
                    : simFlagTone === 'pending'
                      ? 'text-amber-700'
                      : simFlagTone === 'normal'
                        ? 'text-emerald-700'
                        : 'text-cyan-800'
                }`}>
                  {simFlagTone === 'abnormal'
                    ? '✖ RED CRITICAL'
                    : simFlagTone === 'pending'
                      ? '▲ AMBER CAUTION'
                      : simFlagTone === 'normal'
                        ? '✓ EMERALD NORMAL'
                        : '◆ CYAN NEUTRAL'}
                </span>
              </div>
              <input
                id="sim-lab-flag"
                type="text"
                value={simResultText}
                onChange={(e) => setSimResultText(e.target.value)}
                placeholder="Type POSITIVE, NORMAL, PENDING..."
                className={`w-full h-10 px-3 rounded-md border text-sm transition-colors focus:outline-none ${simResultClass}`}
              />
            </div>

            <div className="space-y-1.5">
              <div className="flex items-center justify-between text-xs">
                <label htmlFor="sim-bp" className="font-semibold text-navy">Blood Pressure (mmHg)</label>
                <span className={`font-mono font-bold ${bpState === 'abnormal' ? 'text-red-700' : bpState === 'normal' ? 'text-emerald-700' : 'text-sky-700'}`}>
                  {bpState === 'abnormal' ? '✖ RED ALERT' : bpState === 'normal' ? '✓ NORMAL' : '● VITALS'}
                </span>
              </div>
              <input
                id="sim-bp"
                type="text"
                dir="ltr"
                value={simBp}
                onChange={(e) => setSimBp(e.target.value)}
                placeholder="120/80"
                className={`w-full h-10 px-3 rounded-md border font-mono text-sm transition-colors focus:outline-none ${
                  bpState === 'abnormal'
                    ? 'border-red-400 bg-red-50/90 text-red-900 font-semibold'
                    : bpState === 'normal'
                      ? 'border-emerald-400 bg-emerald-50/80 text-emerald-900 font-semibold'
                      : TONE_STYLES.vitals.inputEmptyClass
                }`}
              />
            </div>

            <div className="space-y-1.5">
              <div className="flex items-center justify-between text-xs">
                <label htmlFor="sim-spo2" className="font-semibold text-navy">Oxygen Saturation SpO2 (%)</label>
                <span className={`font-mono font-bold ${spo2State === 'abnormal' ? 'text-red-700' : spo2State === 'normal' ? 'text-emerald-700' : 'text-sky-700'}`}>
                  {spo2State === 'abnormal' ? '✖ HYPOXIA <92%' : spo2State === 'normal' ? '✓ NORMAL' : '● VITALS'}
                </span>
              </div>
              <input
                id="sim-spo2"
                type="text"
                dir="ltr"
                value={simSpo2}
                onChange={(e) => setSimSpo2(e.target.value)}
                placeholder="98"
                className={`w-full h-10 px-3 rounded-md border font-mono text-sm transition-colors focus:outline-none ${
                  spo2State === 'abnormal'
                    ? 'border-red-400 bg-red-50/90 text-red-900 font-semibold'
                    : spo2State === 'normal'
                      ? 'border-emerald-400 bg-emerald-50/80 text-emerald-900 font-semibold'
                      : TONE_STYLES.vitals.inputEmptyClass
                }`}
              />
            </div>
          </div>
        </section>

        {/* Filter & Search Bar */}
        <div className="bg-white border border-slate-200 rounded-md p-4 sm:p-5 flex flex-col lg:flex-row lg:items-center justify-between gap-4 no-print">
          <div className="flex flex-wrap items-center gap-1.5">
            {(
              [
                {id: 'ALL', label: `All Color Standards (${COLOR_STANDARDS.length})`},
                {id: 'FORMS', label: 'Clinical Forms & Results (7)'},
                {id: 'TRIAGE', label: 'Emergency Triage (5)'},
                {id: 'TUBES', label: 'Lab Vacutainer Tubes (5)'},
                {id: 'WASTE', label: 'Biohazard Waste (3)'},
              ] as const
            ).map((tab) => {
              const active = category === tab.id;
              return (
                <button
                  key={tab.id}
                  type="button"
                  onClick={() => setCategory(tab.id)}
                  className={`px-3 py-1.5 rounded-md border text-xs font-semibold transition-colors whitespace-nowrap cursor-pointer ${
                    active
                      ? 'bg-navy border-navy text-white'
                      : 'bg-white border-slate-200 text-slate-700 hover:border-navy'
                  }`}
                >
                  {tab.label}
                </button>
              );
            })}
          </div>

          <div className="relative w-full lg:w-72">
            <Search className="w-4 h-4 text-slate-700 absolute start-3 top-1/2 -translate-y-1/2 pointer-events-none" />
            <input
              type="search"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder="Search color, hex, tube, or rule..."
              className="w-full h-9 ps-9 pe-8 rounded-md border border-slate-300 text-xs sm:text-sm focus:border-navy focus:outline-none"
            />
            {search && (
              <button
                type="button"
                onClick={() => setSearch('')}
                aria-label="Clear search"
                className="absolute end-2 top-1/2 -translate-y-1/2 text-slate-400 hover:text-navy cursor-pointer"
              >
                <X className="w-3.5 h-3.5" />
              </button>
            )}
          </div>
        </div>

        {/* Color Cards Grid */}
        <div id="color-matrix" className="scroll-mt-24 grid grid-cols-1 md:grid-cols-2 gap-4">
          {filteredCards.map((card) => (
            <article
              key={card.id}
              className={`bg-white border ${card.cardBorderClass} rounded-md overflow-hidden flex flex-col justify-between`}
            >
              <div>
                <div className={`${card.headerBgClass} px-5 py-3.5 border-b ${card.cardBorderClass} flex items-center justify-between gap-3`}>
                  <div className="flex items-center gap-3 min-w-0">
                    <span
                      className={`w-5 h-5 rounded-md shrink-0 border border-black/10 ${card.swatchClass}`}
                      aria-hidden="true"
                    />
                    <h3 className={`font-display text-sm sm:text-base font-bold leading-snug ${card.textAccentClass}`}>
                      {card.name}
                    </h3>
                  </div>
                  <span dir="ltr" className="font-mono text-xs font-semibold text-slate-600 shrink-0 tabular-nums">
                    {card.hex}
                  </span>
                </div>

                <div className="p-5 space-y-3">
                  <div className="flex flex-wrap items-center justify-between gap-2 text-xs">
                    <span className={`font-mono font-bold ${card.textAccentClass}`}>{card.badgeText}</span>
                    <span className="text-slate-500 font-medium">
                      {card.category === 'FORMS'
                        ? 'Clinical Forms Engine'
                        : card.category === 'TRIAGE'
                          ? 'Emergency Department Protocol'
                          : card.category === 'TUBES'
                            ? 'Phlebotomy Order of Draw'
                            : 'Infection Control Segregation'}
                    </span>
                  </div>

                  <p className="text-xs sm:text-sm text-slate-700 leading-relaxed">{card.meaning}</p>

                  <ul className="space-y-1 text-xs text-slate-600 pt-1">
                    {card.examples.map((ex) => (
                      <li key={ex} className="flex items-start gap-2">
                        <span className={`font-bold shrink-0 ${card.textAccentClass}`} aria-hidden="true">•</span>
                        <span>{ex}</span>
                      </li>
                    ))}
                  </ul>
                </div>
              </div>

              <div className="px-5 py-3 bg-slate-50 border-t border-slate-100 text-xs text-slate-700">
                <strong className="text-navy">Required Protocol:</strong> {card.actionRequired}
              </div>
            </article>
          ))}
        </div>

        {/* Bottom Cross-Links */}
        <div className="bg-slate-50 border border-slate-200 rounded-md p-6 flex flex-col md:flex-row md:items-center justify-between gap-4 no-print">
          <div className="space-y-1">
            <h2 className="font-display text-base sm:text-lg font-bold text-navy">
              See color coding in live hospital &amp; laboratory forms
            </h2>
            <p className="text-xs sm:text-sm text-slate-600">
              Open any form in the Clinical Directory to test live Red/Amber/Emerald/Cyan field coding or review our Proposed Lab Ranges.
            </p>
          </div>
          <div className="flex flex-wrap gap-2 shrink-0">
            <button
              type="button"
              onClick={() => onNavigate('/directory?dept=LAB')}
              className="px-4 py-2 rounded-md border border-slate-300 bg-white text-xs font-semibold text-navy hover:border-navy cursor-pointer"
            >
              Browse Laboratory Forms
            </button>
            <button
              type="button"
              onClick={() => onNavigate('/lab-ranges')}
              className="px-4 py-2 rounded-md bg-navy text-xs font-semibold text-white hover:bg-navy-hover cursor-pointer"
            >
              Open Proposed Lab Ranges
            </button>
          </div>
        </div>
          </div>
        </div>
      </section>
    </PublicChrome>
  );
}

/* ═══════════════════════════════════════════════════════════════════════════
 * 2. PROPOSED LABORATORY REFERENCE RANGES DATA & WORKBENCH
 * ═══════════════════════════════════════════════════════════════════════════ */

type LabPanelCategory =
  | 'HEMATOLOGY'
  | 'METABOLIC'
  | 'LIVER'
  | 'LIPIDS_CARDIAC'
  | 'ENDOCRINE'
  | 'COAGULATION'
  | 'ABG_URINE';

interface LabRangeEntry {
  id: string;
  panel: LabPanelCategory;
  analyte: string;
  code: string;
  tubeColor: string;
  tubeSwatchClass: string;
  specimen: string;
  population: 'ALL' | 'ADULT_M' | 'ADULT_F' | 'PEDIATRIC' | 'PREGNANCY';
  populationLabel: string;
  unitConv: string;
  lowNormalConv: number;
  highNormalConv: number;
  critLowConv: number | null;
  critHighConv: number | null;
  siRangeText: string;
  note: string;
}

const PANEL_LABELS: Record<LabPanelCategory, string> = {
  HEMATOLOGY: 'Hematology (CBC)',
  METABOLIC: 'Renal & Electrolytes',
  LIVER: 'Liver Function (LFT)',
  LIPIDS_CARDIAC: 'Lipids & Cardiac',
  ENDOCRINE: 'Glucose & Endocrine',
  COAGULATION: 'Coagulation',
  ABG_URINE: 'ABG & Blood Gases',
};

const LAB_RANGES: LabRangeEntry[] = [
  // HEMATOLOGY
  {
    id: 'hb-m',
    panel: 'HEMATOLOGY',
    analyte: 'Hemoglobin (Hb)',
    code: 'HGB',
    tubeColor: 'Lavender (EDTA)',
    tubeSwatchClass: 'bg-violet-600',
    specimen: 'Whole Blood',
    population: 'ADULT_M',
    populationLabel: 'Adult Male',
    unitConv: 'g/dL',
    lowNormalConv: 13.5,
    highNormalConv: 17.5,
    critLowConv: 7.0,
    critHighConv: 20.0,
    siRangeText: '135 – 175 g/L (crit < 70 or > 200)',
    note: 'Critical low (< 7.0 g/dL) indicates urgent transfusion evaluation.',
  },
  {
    id: 'hb-f',
    panel: 'HEMATOLOGY',
    analyte: 'Hemoglobin (Hb)',
    code: 'HGB-F',
    tubeColor: 'Lavender (EDTA)',
    tubeSwatchClass: 'bg-violet-600',
    specimen: 'Whole Blood',
    population: 'ADULT_F',
    populationLabel: 'Adult Female',
    unitConv: 'g/dL',
    lowNormalConv: 12.0,
    highNormalConv: 15.5,
    critLowConv: 7.0,
    critHighConv: 19.0,
    siRangeText: '120 – 155 g/L (crit < 70 or > 190)',
    note: 'WHO pregnancy target is >= 11.0 g/dL (Trimester 1 & 3) / >= 10.5 g/dL (Trimester 2).',
  },
  {
    id: 'hb-ped',
    panel: 'HEMATOLOGY',
    analyte: 'Hemoglobin (Hb) — Pediatric',
    code: 'HGB-PED',
    tubeColor: 'Lavender (EDTA)',
    tubeSwatchClass: 'bg-violet-600',
    specimen: 'Whole Blood',
    population: 'PEDIATRIC',
    populationLabel: 'Child (1–12 yrs)',
    unitConv: 'g/dL',
    lowNormalConv: 11.5,
    highNormalConv: 14.5,
    critLowConv: 6.5,
    critHighConv: 18.5,
    siRangeText: '115 – 145 g/L',
    note: 'Newborn (day 1) physiologic reference is higher: 14.5 – 22.5 g/dL.',
  },
  {
    id: 'wbc',
    panel: 'HEMATOLOGY',
    analyte: 'White Blood Cell Count (WBC)',
    code: 'WBC',
    tubeColor: 'Lavender (EDTA)',
    tubeSwatchClass: 'bg-violet-600',
    specimen: 'Whole Blood',
    population: 'ALL',
    populationLabel: 'Adult Baseline',
    unitConv: 'x10^3/uL',
    lowNormalConv: 4.0,
    highNormalConv: 11.0,
    critLowConv: 1.5,
    critHighConv: 30.0,
    siRangeText: '4.0 – 11.0 x10^9/L (crit < 1.5 or > 30.0)',
    note: 'WBC < 1.5 or ANC < 500 requires neutropenic fever isolation alert.',
  },
  {
    id: 'plt',
    panel: 'HEMATOLOGY',
    analyte: 'Platelet Count (PLT)',
    code: 'PLT',
    tubeColor: 'Lavender (EDTA)',
    tubeSwatchClass: 'bg-violet-600',
    specimen: 'Whole Blood',
    population: 'ALL',
    populationLabel: 'All Adults',
    unitConv: 'x10^3/uL',
    lowNormalConv: 150,
    highNormalConv: 450,
    critLowConv: 20,
    critHighConv: 1000,
    siRangeText: '150 – 450 x10^9/L (crit < 20 or > 1,000)',
    note: 'Verify low platelets via peripheral smear to rule out EDTA pseudothrombocytopenia.',
  },
  {
    id: 'hct-m',
    panel: 'HEMATOLOGY',
    analyte: 'Hematocrit (HCT / PCV)',
    code: 'HCT',
    tubeColor: 'Lavender (EDTA)',
    tubeSwatchClass: 'bg-violet-600',
    specimen: 'Whole Blood',
    population: 'ADULT_M',
    populationLabel: 'Adult Male',
    unitConv: '%',
    lowNormalConv: 40,
    highNormalConv: 52,
    critLowConv: 20,
    critHighConv: 60,
    siRangeText: '0.40 – 0.52 L/L',
    note: 'Adult Female interval: 36 – 46% (0.36 – 0.46 L/L).',
  },
  // METABOLIC & RENAL
  {
    id: 'na',
    panel: 'METABOLIC',
    analyte: 'Sodium (Na+)',
    code: 'NA',
    tubeColor: 'Gold (SST) / Green',
    tubeSwatchClass: 'bg-amber-500',
    specimen: 'Serum / Plasma',
    population: 'ALL',
    populationLabel: 'All Ages',
    unitConv: 'mEq/L',
    lowNormalConv: 135,
    highNormalConv: 145,
    critLowConv: 120,
    critHighConv: 160,
    siRangeText: '135 – 145 mmol/L (crit < 120 or > 160)',
    note: 'Avoid rapid correction (> 8–10 mmol/L per 24h) to prevent osmotic demyelination.',
  },
  {
    id: 'k',
    panel: 'METABOLIC',
    analyte: 'Potassium (K+)',
    code: 'K',
    tubeColor: 'Gold (SST) / Green',
    tubeSwatchClass: 'bg-emerald-600',
    specimen: 'Serum / Plasma',
    population: 'ALL',
    populationLabel: 'Adult',
    unitConv: 'mEq/L',
    lowNormalConv: 3.5,
    highNormalConv: 5.1,
    critLowConv: 2.5,
    critHighConv: 6.2,
    siRangeText: '3.5 – 5.1 mmol/L (crit < 2.5 or > 6.2)',
    note: 'STAT ECG required immediately for K+ >= 6.0 or <= 2.8; check for hemolysis.',
  },
  {
    id: 'cl',
    panel: 'METABOLIC',
    analyte: 'Chloride (Cl-)',
    code: 'CL',
    tubeColor: 'Gold (SST) / Green',
    tubeSwatchClass: 'bg-amber-500',
    specimen: 'Serum / Plasma',
    population: 'ALL',
    populationLabel: 'All Ages',
    unitConv: 'mEq/L',
    lowNormalConv: 98,
    highNormalConv: 107,
    critLowConv: 80,
    critHighConv: 120,
    siRangeText: '98 – 107 mmol/L',
    note: 'Evaluate alongside serum bicarbonate and anion gap.',
  },
  {
    id: 'hco3',
    panel: 'METABOLIC',
    analyte: 'Bicarbonate (HCO3- / CO2)',
    code: 'HCO3',
    tubeColor: 'Gold (SST) / Green',
    tubeSwatchClass: 'bg-emerald-600',
    specimen: 'Serum / Plasma',
    population: 'ALL',
    populationLabel: 'Adult',
    unitConv: 'mEq/L',
    lowNormalConv: 22,
    highNormalConv: 29,
    critLowConv: 10,
    critHighConv: 40,
    siRangeText: '22 – 29 mmol/L (crit < 10 or > 40)',
    note: 'Values < 15 mmol/L warn of severe metabolic acidosis or DKA.',
  },
  {
    id: 'bun',
    panel: 'METABOLIC',
    analyte: 'Blood Urea Nitrogen (BUN)',
    code: 'UREA',
    tubeColor: 'Gold (SST)',
    tubeSwatchClass: 'bg-amber-500',
    specimen: 'Serum',
    population: 'ALL',
    populationLabel: 'Adult',
    unitConv: 'mg/dL',
    lowNormalConv: 7,
    highNormalConv: 20,
    critLowConv: null,
    critHighConv: 100,
    siRangeText: '2.5 – 7.1 mmol/L Urea (crit > 35.7 mmol/L)',
    note: 'Often reported outside US as serum Urea (2.5–7.8 mmol/L or 15–45 mg/dL).',
  },
  {
    id: 'creat-m',
    panel: 'METABOLIC',
    analyte: 'Serum Creatinine',
    code: 'CREAT-M',
    tubeColor: 'Gold (SST)',
    tubeSwatchClass: 'bg-amber-500',
    specimen: 'Serum',
    population: 'ADULT_M',
    populationLabel: 'Adult Male',
    unitConv: 'mg/dL',
    lowNormalConv: 0.74,
    highNormalConv: 1.35,
    critLowConv: null,
    critHighConv: 5.0,
    siRangeText: '65 – 119 umol/L (crit > 442 umol/L)',
    note: 'Calculate CKD-EPI 2021 eGFR prior to iodinated CT contrast or nephrotoxic Rx.',
  },
  {
    id: 'creat-f',
    panel: 'METABOLIC',
    analyte: 'Serum Creatinine (Female)',
    code: 'CREAT-F',
    tubeColor: 'Gold (SST)',
    tubeSwatchClass: 'bg-amber-500',
    specimen: 'Serum',
    population: 'ADULT_F',
    populationLabel: 'Adult Female',
    unitConv: 'mg/dL',
    lowNormalConv: 0.59,
    highNormalConv: 1.04,
    critLowConv: null,
    critHighConv: 5.0,
    siRangeText: '52 – 92 umol/L (crit > 442 umol/L)',
    note: 'Normal pregnancy lowers baseline creatinine (0.4 – 0.8 mg/dL) due to hyperfiltration.',
  },
  {
    id: 'ca',
    panel: 'METABOLIC',
    analyte: 'Total Calcium (Ca2+)',
    code: 'CA',
    tubeColor: 'Gold (SST)',
    tubeSwatchClass: 'bg-amber-500',
    specimen: 'Serum',
    population: 'ALL',
    populationLabel: 'Adult',
    unitConv: 'mg/dL',
    lowNormalConv: 8.6,
    highNormalConv: 10.3,
    critLowConv: 6.5,
    critHighConv: 13.0,
    siRangeText: '2.15 – 2.57 mmol/L (crit < 1.62 or > 3.25)',
    note: 'Adjust for low serum albumin or measure ionized calcium (1.15–1.30 mmol/L).',
  },
  // LIVER FUNCTION
  {
    id: 'alt',
    panel: 'LIVER',
    analyte: 'Alanine Aminotransferase (ALT / SGPT)',
    code: 'ALT',
    tubeColor: 'Gold (SST)',
    tubeSwatchClass: 'bg-amber-500',
    specimen: 'Serum',
    population: 'ALL',
    populationLabel: 'Adult',
    unitConv: 'U/L',
    lowNormalConv: 7,
    highNormalConv: 45,
    critLowConv: null,
    critHighConv: 1000,
    siRangeText: '7 – 45 U/L (0.12 – 0.75 ukat/L)',
    note: 'Elevations > 10x ULN suggest acute viral, ischemic, or acetaminophen hepatotoxicity.',
  },
  {
    id: 'ast',
    panel: 'LIVER',
    analyte: 'Aspartate Aminotransferase (AST / SGOT)',
    code: 'AST',
    tubeColor: 'Gold (SST)',
    tubeSwatchClass: 'bg-amber-500',
    specimen: 'Serum',
    population: 'ALL',
    populationLabel: 'Adult',
    unitConv: 'U/L',
    lowNormalConv: 8,
    highNormalConv: 40,
    critLowConv: null,
    critHighConv: 1000,
    siRangeText: '8 – 40 U/L',
    note: 'AST:ALT > 2:1 commonly aligns with alcoholic hepatitis or skeletal muscle injury.',
  },
  {
    id: 'alp',
    panel: 'LIVER',
    analyte: 'Alkaline Phosphatase (ALP)',
    code: 'ALP',
    tubeColor: 'Gold (SST)',
    tubeSwatchClass: 'bg-amber-500',
    specimen: 'Serum',
    population: 'ALL',
    populationLabel: 'Adult',
    unitConv: 'U/L',
    lowNormalConv: 40,
    highNormalConv: 130,
    critLowConv: null,
    critHighConv: null,
    siRangeText: '40 – 130 U/L',
    note: 'Physiologically 2–3x higher in growing children and late 3rd-trimester pregnancy.',
  },
  {
    id: 'tbil',
    panel: 'LIVER',
    analyte: 'Total Bilirubin (Adult)',
    code: 'TBIL',
    tubeColor: 'Gold (SST)',
    tubeSwatchClass: 'bg-amber-500',
    specimen: 'Serum (Protected from Light)',
    population: 'ALL',
    populationLabel: 'Adult',
    unitConv: 'mg/dL',
    lowNormalConv: 0.2,
    highNormalConv: 1.2,
    critLowConv: null,
    critHighConv: 15.0,
    siRangeText: '3.4 – 20.5 umol/L',
    note: 'Neonates require hour-specific phototherapy/exchange nomograms (crit >= 15–20 mg/dL).',
  },
  {
    id: 'alb',
    panel: 'LIVER',
    analyte: 'Serum Albumin',
    code: 'ALB',
    tubeColor: 'Gold (SST)',
    tubeSwatchClass: 'bg-amber-500',
    specimen: 'Serum',
    population: 'ALL',
    populationLabel: 'Adult',
    unitConv: 'g/dL',
    lowNormalConv: 3.5,
    highNormalConv: 5.2,
    critLowConv: 1.5,
    critHighConv: null,
    siRangeText: '35 – 52 g/L',
    note: 'Assesses hepatic synthetic reserve, nephrotic loss, and nutritional status.',
  },
  // LIPIDS & CARDIAC
  {
    id: 'trop',
    panel: 'LIPIDS_CARDIAC',
    analyte: 'High-Sensitivity Troponin I (hs-cTnI)',
    code: 'TROP-I',
    tubeColor: 'Green (Li Heparin) / SST',
    tubeSwatchClass: 'bg-emerald-600',
    specimen: 'Plasma / Serum',
    population: 'ALL',
    populationLabel: 'Adult (< 99th %ile)',
    unitConv: 'ng/L',
    lowNormalConv: 0,
    highNormalConv: 19,
    critLowConv: null,
    critHighConv: 50,
    siRangeText: '< 19 ng/L (pg/mL); critical delta or >= 50 ng/L',
    note: 'Evaluate serial 0h / 1h / 3h delta rise alongside ECG for acute myocardial infarction.',
  },
  {
    id: 'bnp',
    panel: 'LIPIDS_CARDIAC',
    analyte: 'NT-proBNP (Heart Failure Rule-Out)',
    code: 'NTPROBNP',
    tubeColor: 'Lavender (EDTA) / SST',
    tubeSwatchClass: 'bg-violet-600',
    specimen: 'Plasma / Serum',
    population: 'ALL',
    populationLabel: 'Adult (< 75 yrs)',
    unitConv: 'pg/mL',
    lowNormalConv: 0,
    highNormalConv: 125,
    critLowConv: null,
    critHighConv: 1800,
    siRangeText: '< 125 ng/L rule-out (< 300 acute ED rule-out)',
    note: 'Age-adjusted acute rule-in cutoffs: >= 450 (<50y), >= 900 (50–75y), >= 1800 (>75y).',
  },
  {
    id: 'ldl',
    panel: 'LIPIDS_CARDIAC',
    analyte: 'LDL Cholesterol (Direct / Calculated)',
    code: 'LDL-C',
    tubeColor: 'Gold (SST)',
    tubeSwatchClass: 'bg-amber-500',
    specimen: 'Serum',
    population: 'ALL',
    populationLabel: 'Adult Desirable',
    unitConv: 'mg/dL',
    lowNormalConv: 0,
    highNormalConv: 100,
    critLowConv: null,
    critHighConv: 190,
    siRangeText: '< 2.6 mmol/L (< 1.8 mmol/L secondary prevention)',
    note: 'LDL >= 190 mg/dL (4.9 mmol/L) indicates severe primary hypercholesterolemia.',
  },
  {
    id: 'trig',
    panel: 'LIPIDS_CARDIAC',
    analyte: 'Triglycerides (Fasting)',
    code: 'TG',
    tubeColor: 'Gold (SST)',
    tubeSwatchClass: 'bg-amber-500',
    specimen: 'Serum',
    population: 'ALL',
    populationLabel: 'Adult Fasting',
    unitConv: 'mg/dL',
    lowNormalConv: 0,
    highNormalConv: 150,
    critLowConv: null,
    critHighConv: 1000,
    siRangeText: '< 1.7 mmol/L (pancreatitis risk > 11.3 mmol/L)',
    note: 'Triglycerides >= 500–1,000 mg/dL carry elevated risk of acute pancreatitis.',
  },
  // ENDOCRINE & GLUCOSE
  {
    id: 'glu',
    panel: 'ENDOCRINE',
    analyte: 'Fasting Plasma Glucose',
    code: 'GLU-F',
    tubeColor: 'Gray (NaF / Oxalate)',
    tubeSwatchClass: 'bg-slate-600',
    specimen: 'Plasma',
    population: 'ALL',
    populationLabel: 'Adult Fasting',
    unitConv: 'mg/dL',
    lowNormalConv: 70,
    highNormalConv: 99,
    critLowConv: 45,
    critHighConv: 450,
    siRangeText: '3.9 – 5.5 mmol/L (crit < 2.5 or > 25.0 mmol/L)',
    note: 'Prediabetes: 100–125 mg/dL; Diabetes threshold >= 126 mg/dL (7.0 mmol/L).',
  },
  {
    id: 'glu-preg',
    panel: 'ENDOCRINE',
    analyte: 'Gestational Diabetes (75g OGTT Fasting)',
    code: 'GDM-0H',
    tubeColor: 'Gray (NaF / Oxalate)',
    tubeSwatchClass: 'bg-slate-600',
    specimen: 'Plasma',
    population: 'PREGNANCY',
    populationLabel: 'Pregnancy (24–28 wks)',
    unitConv: 'mg/dL',
    lowNormalConv: 65,
    highNormalConv: 91,
    critLowConv: 45,
    critHighConv: 300,
    siRangeText: '< 5.1 mmol/L fasting; 1h < 10.0; 2h < 8.5 mmol/L',
    note: 'WHO/IADPSG GDM criteria: Fasting >= 92, 1h >= 180, or 2h >= 153 mg/dL.',
  },
  {
    id: 'hba1c',
    panel: 'ENDOCRINE',
    analyte: 'Hemoglobin A1c (Glycated Hb)',
    code: 'HBA1C',
    tubeColor: 'Lavender (EDTA)',
    tubeSwatchClass: 'bg-violet-600',
    specimen: 'Whole Blood',
    population: 'ALL',
    populationLabel: 'Adult Non-Diabetic',
    unitConv: '%',
    lowNormalConv: 4.0,
    highNormalConv: 5.6,
    critLowConv: null,
    critHighConv: 12.0,
    siRangeText: '20 – 38 mmol/mol IFCC (Diabetes >= 48 mmol/mol)',
    note: 'Prediabetes 5.7–6.4%; Diabetes >= 6.5%. Unreliable in sickle-cell/acute hemolysis.',
  },
  {
    id: 'tsh',
    panel: 'ENDOCRINE',
    analyte: 'Thyroid-Stimulating Hormone (TSH)',
    code: 'TSH',
    tubeColor: 'Gold (SST)',
    tubeSwatchClass: 'bg-amber-500',
    specimen: 'Serum',
    population: 'ALL',
    populationLabel: 'Adult Euthyroid',
    unitConv: 'mIU/L',
    lowNormalConv: 0.4,
    highNormalConv: 4.2,
    critLowConv: 0.05,
    critHighConv: 30.0,
    siRangeText: '0.40 – 4.20 mIU/L',
    note: '1st-trimester pregnancy lower reference shifts to ~0.10 – 2.50 mIU/L.',
  },
  // COAGULATION
  {
    id: 'inr',
    panel: 'COAGULATION',
    analyte: 'Prothrombin Time INR',
    code: 'INR',
    tubeColor: 'Light Blue (Citrate)',
    tubeSwatchClass: 'bg-sky-500',
    specimen: 'Citrated Plasma',
    population: 'ALL',
    populationLabel: 'Non-Anticoagulated',
    unitConv: 'Ratio',
    lowNormalConv: 0.85,
    highNormalConv: 1.15,
    critLowConv: null,
    critHighConv: 5.0,
    siRangeText: '0.85 – 1.15 (Warfarin target 2.0–3.0; crit > 5.0)',
    note: 'INR >= 5.0 triggers critical hemorrhage protocol and Vitamin K evaluation.',
  },
  {
    id: 'aptt',
    panel: 'COAGULATION',
    analyte: 'Activated Partial Thromboplastin Time (aPTT)',
    code: 'APTT',
    tubeColor: 'Light Blue (Citrate)',
    tubeSwatchClass: 'bg-sky-500',
    specimen: 'Citrated Plasma',
    population: 'ALL',
    populationLabel: 'Adult Baseline',
    unitConv: 'sec',
    lowNormalConv: 25,
    highNormalConv: 35,
    critLowConv: null,
    critHighConv: 100,
    siRangeText: '25 – 35 s (critical > 100 s)',
    note: 'Unfractionated heparin therapeutic monitoring typically targets 1.5–2.5x baseline.',
  },
  {
    id: 'ddimer',
    panel: 'COAGULATION',
    analyte: 'D-Dimer (FEU)',
    code: 'D-DIMER',
    tubeColor: 'Light Blue (Citrate)',
    tubeSwatchClass: 'bg-sky-500',
    specimen: 'Citrated Plasma',
    population: 'ALL',
    populationLabel: 'Adult (< 50 yrs)',
    unitConv: 'ng/mL FEU',
    lowNormalConv: 0,
    highNormalConv: 500,
    critLowConv: null,
    critHighConv: 4000,
    siRangeText: '< 0.50 mg/L FEU (Age >50: Age x 10 ng/mL)',
    note: 'Physiologically rises during normal pregnancy; low specificity in hospitalized patients.',
  },
  // ABG & GASES
  {
    id: 'abg-ph',
    panel: 'ABG_URINE',
    analyte: 'Arterial Blood pH',
    code: 'PH-A',
    tubeColor: 'Heparinized ABG Syringe',
    tubeSwatchClass: 'bg-emerald-600',
    specimen: 'Arterial Blood',
    population: 'ALL',
    populationLabel: 'All Ages',
    unitConv: 'pH',
    lowNormalConv: 7.35,
    highNormalConv: 7.45,
    critLowConv: 7.2,
    critHighConv: 7.6,
    siRangeText: '7.35 – 7.45 (crit < 7.20 or > 7.60)',
    note: 'Analyze within 15 minutes on ice; immediately call respiratory/ICU team if critical.',
  },
  {
    id: 'abg-pco2',
    panel: 'ABG_URINE',
    analyte: 'Arterial pCO2',
    code: 'PCO2',
    tubeColor: 'Heparinized ABG Syringe',
    tubeSwatchClass: 'bg-emerald-600',
    specimen: 'Arterial Blood',
    population: 'ALL',
    populationLabel: 'Adult',
    unitConv: 'mmHg',
    lowNormalConv: 35,
    highNormalConv: 45,
    critLowConv: 20,
    critHighConv: 70,
    siRangeText: '4.7 – 6.0 kPa (crit < 2.7 or > 9.3 kPa)',
    note: 'pCO2 > 50 mmHg with pH < 7.35 indicates acute hypercapnic respiratory failure.',
  },
  {
    id: 'abg-lactate',
    panel: 'ABG_URINE',
    analyte: 'Arterial / Venous Lactate',
    code: 'LAC',
    tubeColor: 'Gray (NaF) / ABG',
    tubeSwatchClass: 'bg-slate-600',
    specimen: 'Blood (On Ice)',
    population: 'ALL',
    populationLabel: 'All Ages',
    unitConv: 'mmol/L',
    lowNormalConv: 0.5,
    highNormalConv: 2.0,
    critLowConv: null,
    critHighConv: 4.0,
    siRangeText: '0.5 – 2.0 mmol/L (Sepsis bundle trigger >= 4.0)',
    note: 'Lactate >= 4.0 mmol/L (36 mg/dL) requires immediate 1-hour sepsis resuscitation bundle.',
  },
];

export function PublicLabRangesView({
  branding = DEFAULT_BRANDING,
  onNavigate,
  onOpenLogin,
  onOpenVerify,
  onOpenHospitalBook,
  onOpenRoiPortal,
}: ReferenceViewProps) {
  const {dir, isRtl} = useLanguage();
  const [panelFilter, setPanelFilter] = useState<'ALL' | LabPanelCategory>('ALL');
  const [popFilter, setPopFilter] = useState<'ALL' | 'ADULT_M' | 'ADULT_F' | 'PEDIATRIC' | 'PREGNANCY'>('ALL');
  const [unitView, setUnitView] = useState<'BOTH' | 'CONV' | 'SI'>('BOTH');
  const [search, setSearch] = useState('');

  // Live Lab Result Range Evaluator state
  const [selectedAnalyteId, setSelectedAnalyteId] = useState<string>('k');
  const [testValueStr, setTestValueStr] = useState<string>('6.4');

  useEffect(() => {
    document.title = `Proposed Laboratory Reference Ranges & Critical Values | ${branding.hospitalName}`;
  }, [branding.hospitalName]);

  const filteredAnalytes = useMemo(() => {
    const q = search.trim().toLowerCase();
    return LAB_RANGES.filter((r) => {
      if (panelFilter !== 'ALL' && r.panel !== panelFilter) return false;
      if (popFilter !== 'ALL' && r.population !== 'ALL' && r.population !== popFilter) return false;
      if (!q) return true;
      return `${r.analyte} ${r.code} ${r.tubeColor} ${r.specimen} ${r.note} ${PANEL_LABELS[r.panel]}`
        .toLowerCase()
        .includes(q);
    });
  }, [panelFilter, popFilter, search]);

  const activeAnalyte = useMemo(
    () => LAB_RANGES.find((r) => r.id === selectedAnalyteId) ?? LAB_RANGES[0]!,
    [selectedAnalyteId],
  );

  const evalStatus = useMemo(() => {
    const val = Number(testValueStr);
    if (!testValueStr.trim() || !Number.isFinite(val)) {
      return {
        tier: 'EMPTY' as const,
        label: 'Enter a numeric value',
        boxClass: 'border-slate-200 bg-slate-50 text-slate-700',
        badgeClass: 'text-slate-600',
        detail: `Enter a value in ${activeAnalyte.unitConv} to compare against reference & panic bounds.`,
      };
    }
    if (activeAnalyte.critLowConv !== null && val <= activeAnalyte.critLowConv) {
      return {
        tier: 'CRIT_LOW' as const,
        label: '✖ CRITICAL LOW PANIC (LL)',
        boxClass: 'border-red-400 bg-red-50/90 text-red-950',
        badgeClass: 'text-red-700',
        detail: `Breaches Critical Low threshold (${activeAnalyte.critLowConv} ${activeAnalyte.unitConv}). Immediate physician callback mandatory.`,
      };
    }
    if (activeAnalyte.critHighConv !== null && val >= activeAnalyte.critHighConv) {
      return {
        tier: 'CRIT_HIGH' as const,
        label: '✖ CRITICAL HIGH PANIC (HH)',
        boxClass: 'border-red-400 bg-red-50/90 text-red-950',
        badgeClass: 'text-red-700',
        detail: `Breaches Critical High threshold (${activeAnalyte.critHighConv} ${activeAnalyte.unitConv}). Immediate physician callback mandatory.`,
      };
    }
    if (val < activeAnalyte.lowNormalConv) {
      return {
        tier: 'LOW' as const,
        label: '▼ BELOW REFERENCE RANGE (LOW)',
        boxClass: 'border-amber-400 bg-amber-50/90 text-amber-950',
        badgeClass: 'text-amber-800',
        detail: `Below proposed normal floor (${activeAnalyte.lowNormalConv} ${activeAnalyte.unitConv}), above panic threshold.`,
      };
    }
    if (val > activeAnalyte.highNormalConv) {
      return {
        tier: 'HIGH' as const,
        label: '▲ ABOVE REFERENCE RANGE (HIGH)',
        boxClass: 'border-amber-400 bg-amber-50/90 text-amber-950',
        badgeClass: 'text-amber-800',
        detail: `Exceeds proposed normal ceiling (${activeAnalyte.highNormalConv} ${activeAnalyte.unitConv}), below panic threshold.`,
      };
    }
    return {
      tier: 'NORMAL' as const,
      label: '✓ WITHIN NORMAL REFERENCE RANGE',
      boxClass: 'border-emerald-400 bg-emerald-50/90 text-emerald-950',
      badgeClass: 'text-emerald-700',
      detail: `Inside ${activeAnalyte.lowNormalConv} – ${activeAnalyte.highNormalConv} ${activeAnalyte.unitConv} (${activeAnalyte.populationLabel}).`,
    };
  }, [activeAnalyte, testValueStr]);

  return (
    <PublicChrome
      active="lab-ranges"
      branding={branding}
      onNavigate={onNavigate}
      onOpenLogin={onOpenLogin}
      onOpenVerify={onOpenVerify}
      onOpenHospitalBook={onOpenHospitalBook}
      onOpenRoiPortal={onOpenRoiPortal}
    >
      <section dir={dir} className="max-w-[1340px] mx-auto px-4 sm:px-6 lg:px-10 py-8 sm:py-10">
        <div className="grid grid-cols-1 lg:grid-cols-[268px_minmax(0,1fr)] gap-8 items-start">
          {/* Sticky Left Sidebar */}
          <aside className="no-print lg:sticky lg:top-20 space-y-5">
            <div className="bg-white border border-slate-200 rounded-md p-4 space-y-3">
              <div className="text-xs font-semibold text-slate-500">
                Search Analytes
              </div>
              <div className="relative">
                <Search className="w-4 h-4 text-slate-700 absolute start-3 top-1/2 -translate-y-1/2 pointer-events-none" />
                <input
                  type="search"
                  value={search}
                  onChange={(e) => setSearch(e.target.value)}
                  placeholder="HGB, K+, Glucose, TSH..."
                  className="w-full h-9 ps-9 pe-8 rounded-md border border-slate-300 text-xs sm:text-sm focus:border-navy focus:outline-none"
                />
                {search && (
                  <button
                    type="button"
                    onClick={() => setSearch('')}
                    aria-label="Clear lab search"
                    className="absolute end-2 top-1/2 -translate-y-1/2 text-slate-400 hover:text-navy cursor-pointer"
                  >
                    <X className="w-3.5 h-3.5" />
                  </button>
                )}
              </div>
              <div className="text-xs font-mono tabular-nums text-slate-500">
                Showing {filteredAnalytes.length} of {LAB_RANGES.length} analytes
              </div>
            </div>

            <div className="bg-white border border-slate-200 rounded-md p-4 space-y-2.5">
              <div className="text-xs font-semibold text-slate-500 px-1">
                Laboratory Panels
              </div>
              <nav aria-label="Laboratory panels" className="space-y-0.5">
                <button
                  type="button"
                  onClick={() => setPanelFilter('ALL')}
                  className={`w-full flex items-center justify-between gap-2 px-2.5 py-2 rounded-md text-start text-xs transition-colors cursor-pointer ${
                    panelFilter === 'ALL'
                      ? 'bg-navy text-white font-semibold'
                      : 'text-slate-700 hover:bg-slate-100 hover:text-navy font-medium'
                  }`}
                >
                  <span className="truncate">All Panels</span>
                  <span className={`font-mono tabular-nums text-[11px] ${panelFilter === 'ALL' ? 'text-teal-200' : 'text-slate-400'}`}>
                    {LAB_RANGES.length}
                  </span>
                </button>
                {(Object.keys(PANEL_LABELS) as LabPanelCategory[]).map((key) => {
                  const active = panelFilter === key;
                  const count = LAB_RANGES.filter((r) => r.panel === key).length;
                  return (
                    <button
                      key={key}
                      type="button"
                      onClick={() => setPanelFilter(key)}
                      className={`w-full flex items-center justify-between gap-2 px-2.5 py-2 rounded-md text-start text-xs transition-colors cursor-pointer ${
                        active
                          ? 'bg-navy text-white font-semibold'
                          : 'text-slate-700 hover:bg-slate-100 hover:text-navy font-medium'
                      }`}
                    >
                      <span className="truncate">{PANEL_LABELS[key]}</span>
                      <span className={`font-mono tabular-nums text-[11px] ${active ? 'text-teal-200' : 'text-slate-400'}`}>
                        {count}
                      </span>
                    </button>
                  );
                })}
              </nav>
            </div>

            <div className="bg-white border border-slate-200 rounded-md p-4 space-y-3">
              <div className="text-xs font-semibold text-slate-500">
                Patient Group &amp; Units
              </div>
              <select
                value={popFilter}
                onChange={(e) => setPopFilter(e.target.value as typeof popFilter)}
                aria-label="Filter by patient population sidebar"
                className="w-full h-9 px-2.5 rounded-md border border-slate-300 bg-white text-xs font-semibold text-navy focus:border-navy focus:outline-none"
              >
                <option value="ALL">All Populations</option>
                <option value="ADULT_M">Adult Male + Shared</option>
                <option value="ADULT_F">Adult Female + Shared</option>
                <option value="PEDIATRIC">Pediatric + Shared</option>
                <option value="PREGNANCY">Pregnancy + Shared</option>
              </select>
              <div className="grid grid-cols-3 border border-slate-200 rounded-md p-0.5 bg-slate-50 text-xs font-semibold">
                {(['BOTH', 'CONV', 'SI'] as const).map((u) => (
                  <button
                    key={u}
                    type="button"
                    onClick={() => setUnitView(u)}
                    className={`py-1 rounded-md cursor-pointer ${
                      unitView === u ? 'bg-navy text-white' : 'text-slate-600 hover:text-navy'
                    }`}
                  >
                    {u === 'BOTH' ? 'Both' : u}
                  </button>
                ))}
              </div>
            </div>

            <div className="bg-white border border-slate-200 rounded-md p-4 space-y-2">
              <div className="text-xs font-semibold text-slate-500 px-1">
                Clinical Reference Suite
              </div>
              <div className="space-y-1 text-xs">
                {[
                  {label: 'Clinical Color Coding', path: '/color-coding', icon: Palette, color: 'text-red-600'},
                  {label: 'What Is OPES CDMS?', path: '/what-is-opes-cdms', icon: Info, color: 'text-sky-700'},
                  {label: 'EMR / IHIS Forms API', path: '/developers', icon: Code2, color: 'text-cyan-700'},
                  {label: 'Knowledge Library (Blog)', path: '/blog', icon: Newspaper, color: 'text-amber-600'},
                  {label: 'FAQ Answer Hub', path: '/faq', icon: HelpCircle, color: 'text-indigo-600'},
                  {label: 'Documentation (12 Ch.)', path: '/docs', icon: BookOpen, color: 'text-teal-700'},
                ].map((link) => {
                  const Icon = link.icon;
                  return (
                    <button
                      key={link.path}
                      type="button"
                      onClick={() => onNavigate(link.path)}
                      className="w-full flex items-center gap-2 px-2 py-1.5 rounded-md text-start font-medium text-slate-700 hover:bg-slate-50 hover:text-navy cursor-pointer"
                    >
                      <Icon className={`w-3.5 h-3.5 shrink-0 ${link.color}`} />
                      <span className="truncate">{link.label}</span>
                    </button>
                  );
                })}
              </div>
            </div>
          </aside>

          <div className="min-w-0 space-y-7">
        {/* Header */}
        <header className="bg-white border border-slate-200 rounded-md p-6 sm:p-8 flex flex-col lg:flex-row lg:items-center justify-between gap-6">
          <div className="space-y-3 max-w-3xl">
            <div className="inline-flex items-center gap-2 text-xs font-semibold text-cyan-800">
              <FlaskConical className="w-4 h-4" />
              <span>Clinical Laboratory Standardization · Conventional &amp; SI Units</span>
            </div>
            <h1 className="font-display text-2xl sm:text-4xl font-bold tracking-tight text-navy">
              Proposed Hospital Laboratory Reference Ranges &amp; Critical Values
            </h1>
            <p className="text-sm sm:text-base text-slate-600 leading-relaxed">
              Harmonized baseline reference intervals, tube top color pairings, and mandatory Red panic callback limits across {LAB_RANGES.length} core hospital chemistry, hematology, coagulation, endocrine, and blood-gas analytes.
            </p>
          </div>
          <div className="flex flex-wrap items-center gap-2.5 shrink-0 no-print">
            <button
              type="button"
              onClick={() => window.print()}
              className="px-3.5 py-2 rounded-md border border-slate-300 bg-white text-xs font-semibold text-navy hover:border-navy inline-flex items-center gap-1.5 cursor-pointer"
            >
              <Printer className="w-3.5 h-3.5 text-slate-700" />
              <span>Print Lab Chart</span>
            </button>
            <button
              type="button"
              onClick={() => onNavigate('/color-coding')}
              className="px-3.5 py-2 rounded-md border border-slate-300 bg-white text-xs font-semibold text-navy hover:border-navy inline-flex items-center gap-1.5 cursor-pointer"
            >
              <Palette className="w-3.5 h-3.5 text-slate-700" />
              <span>Color Coding Guide</span>
            </button>
            <button
              type="button"
              onClick={() => onNavigate('/directory?dept=LAB')}
              className="px-4 py-2 rounded-md bg-navy text-xs font-semibold text-white hover:bg-navy-hover inline-flex items-center gap-1.5 cursor-pointer"
            >
              <span>67 Lab Forms</span>
              <ArrowRight className={`w-3.5 h-3.5 ${isRtl ? 'rotate-180' : ''}`} />
            </button>
          </div>
        </header>

        {/* Interactive Lab Result Flagging Calculator */}
        <section className="bg-white border border-slate-200 rounded-md p-6 space-y-4 no-print">
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2 border-b border-slate-100 pb-3">
            <div>
              <h2 className="font-display text-lg font-bold text-navy">Live Analyte Reference &amp; Critical Panic Evaluator</h2>
              <p className="text-xs text-slate-600">Select an analyte (or click “Test” on any row below) to evaluate normal, borderline, and Red critical panic thresholds.</p>
            </div>
            <div className="flex items-center gap-3 text-xs font-mono">
              <span className="text-emerald-700 font-semibold">✓ Normal</span>
              <span className="text-amber-700 font-semibold">▲ Out-of-Range</span>
              <span className="text-red-700 font-semibold">✖ Panic</span>
            </div>
          </div>

          <div className="grid grid-cols-1 lg:grid-cols-12 gap-4 items-end">
            <div className="lg:col-span-4 space-y-1">
              <label htmlFor="eval-analyte" className="block text-xs font-semibold text-navy">Analyte</label>
              <select
                id="eval-analyte"
                value={selectedAnalyteId}
                onChange={(e) => {
                  const next = LAB_RANGES.find((r) => r.id === e.target.value);
                  setSelectedAnalyteId(e.target.value);
                  if (next) setTestValueStr(String(next.highNormalConv));
                }}
                className="w-full h-10 px-3 rounded-md border border-slate-300 bg-white text-sm text-slate-900 focus:border-navy focus:outline-none"
              >
                {LAB_RANGES.map((r) => (
                  <option key={r.id} value={r.id}>
                    {r.analyte} ({r.code} · {r.populationLabel})
                  </option>
                ))}
              </select>
            </div>

            <div className="lg:col-span-3 space-y-1">
              <label htmlFor="eval-val" className="block text-xs font-semibold text-navy">
                Patient Value ({activeAnalyte.unitConv})
              </label>
              <input
                id="eval-val"
                type="number"
                step="any"
                dir="ltr"
                value={testValueStr}
                onChange={(e) => setTestValueStr(e.target.value)}
                className="w-full h-10 px-3 rounded-md border border-slate-300 font-mono text-sm font-semibold tabular-nums focus:border-navy focus:outline-none"
              />
            </div>

            <div className={`lg:col-span-5 rounded-md border px-4 py-2.5 transition-colors ${evalStatus.boxClass}`}>
              <div className={`font-mono text-xs font-bold ${evalStatus.badgeClass}`}>{evalStatus.label}</div>
              <div className="text-xs mt-0.5 leading-snug">{evalStatus.detail}</div>
            </div>
          </div>
        </section>

        {/* Filters */}
        <div className="bg-white border border-slate-200 rounded-md p-4 sm:p-5 space-y-3 no-print">
          <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-3">
            <div className="flex flex-wrap gap-1.5">
              <button
                type="button"
                onClick={() => setPanelFilter('ALL')}
                className={`px-3 py-1.5 rounded-md border text-xs font-semibold cursor-pointer ${
                  panelFilter === 'ALL' ? 'bg-navy border-navy text-white' : 'bg-white border-slate-200 text-slate-700 hover:border-navy'
                }`}
              >
                All Panels ({LAB_RANGES.length})
              </button>
              {(Object.keys(PANEL_LABELS) as LabPanelCategory[]).map((key) => (
                <button
                  key={key}
                  type="button"
                  onClick={() => setPanelFilter(key)}
                  className={`px-3 py-1.5 rounded-md border text-xs font-semibold cursor-pointer ${
                    panelFilter === key ? 'bg-navy border-navy text-white' : 'bg-white border-slate-200 text-slate-700 hover:border-navy'
                  }`}
                >
                  {PANEL_LABELS[key]}
                </button>
              ))}
            </div>

            <div className="flex flex-wrap items-center gap-2 shrink-0">
              <select
                value={popFilter}
                onChange={(e) => setPopFilter(e.target.value as typeof popFilter)}
                aria-label="Filter by patient population"
                className="h-9 px-3 rounded-md border border-slate-300 bg-white text-xs font-semibold text-navy focus:border-navy focus:outline-none"
              >
                <option value="ALL">All Populations</option>
                <option value="ADULT_M">Adult Male + Shared</option>
                <option value="ADULT_F">Adult Female + Shared</option>
                <option value="PEDIATRIC">Pediatric + Shared</option>
                <option value="PREGNANCY">Pregnancy + Shared</option>
              </select>

              <div className="flex items-center border border-slate-200 rounded-md p-0.5 bg-slate-50 text-xs font-semibold">
                {(['BOTH', 'CONV', 'SI'] as const).map((u) => (
                  <button
                    key={u}
                    type="button"
                    onClick={() => setUnitView(u)}
                    className={`px-2.5 py-1 rounded-md cursor-pointer ${
                      unitView === u ? 'bg-navy text-white' : 'text-slate-600 hover:text-navy'
                    }`}
                  >
                    {u === 'BOTH' ? 'Conv + SI' : u}
                  </button>
                ))}
              </div>
            </div>
          </div>

          <div className="relative max-w-md">
            <Search className="w-4 h-4 text-slate-700 absolute start-3 top-1/2 -translate-y-1/2 pointer-events-none" />
            <input
              type="search"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder="Search analyte, code (HGB, K, TSH), or tube color..."
              className="w-full h-9 ps-9 pe-8 rounded-md border border-slate-300 text-xs sm:text-sm focus:border-navy focus:outline-none"
            />
            {search && (
              <button
                type="button"
                onClick={() => setSearch('')}
                aria-label="Clear lab search"
                className="absolute end-2 top-1/2 -translate-y-1/2 text-slate-400 hover:text-navy cursor-pointer"
              >
                <X className="w-3.5 h-3.5" />
              </button>
            )}
          </div>
        </div>

        {/* Reference Table */}
        <div className="bg-white border border-slate-200 rounded-md overflow-hidden">
          <div className="overflow-x-auto">
            <table className="w-full text-left border-collapse text-xs sm:text-sm">
              <thead className="bg-slate-50 border-b border-slate-200 text-navy">
                <tr>
                  <th className="py-3 px-4 font-semibold">Analyte &amp; Code</th>
                  <th className="py-3 px-4 font-semibold">Specimen / Tube</th>
                  <th className="py-3 px-4 font-semibold">Group</th>
                  <th className="py-3 px-4 font-semibold text-emerald-800">Normal Range (Emerald)</th>
                  <th className="py-3 px-4 font-semibold text-red-800">Critical Low (Red)</th>
                  <th className="py-3 px-4 font-semibold text-red-800">Critical High (Red)</th>
                  <th className="py-3 px-4 font-semibold">Clinical Note</th>
                  <th className="py-3 px-3 font-semibold no-print">Eval</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-200">
                {filteredAnalytes.map((row) => (
                  <tr key={row.id} className="hover:bg-slate-50/70 transition-colors">
                    <td className="py-3 px-4 align-top">
                      <div className="font-semibold text-navy">{row.analyte}</div>
                      <div className="font-mono text-xs text-slate-500 mt-0.5" dir="ltr">
                        {row.code} · {PANEL_LABELS[row.panel]}
                      </div>
                    </td>
                    <td className="py-3 px-4 align-top">
                      <div className="inline-flex items-center gap-2 text-xs font-medium text-slate-800">
                        <span className={`w-2.5 h-2.5 rounded-sm shrink-0 ${row.tubeSwatchClass}`} aria-hidden="true" />
                        <span>{row.tubeColor}</span>
                      </div>
                      <div className="text-xs text-slate-500 mt-0.5">{row.specimen}</div>
                    </td>
                    <td className="py-3 px-4 align-top text-xs font-medium text-slate-700 whitespace-nowrap">
                      {row.populationLabel}
                    </td>
                    <td className="py-3 px-4 align-top bg-emerald-50/40 font-mono tabular-nums text-xs">
                      {(unitView === 'BOTH' || unitView === 'CONV') && (
                        <div className="font-bold text-emerald-900" dir="ltr">
                          {row.lowNormalConv} – {row.highNormalConv} <span className="font-normal text-emerald-700">{row.unitConv}</span>
                        </div>
                      )}
                      {(unitView === 'BOTH' || unitView === 'SI') && (
                        <div className="text-slate-600 mt-0.5" dir="ltr">{row.siRangeText}</div>
                      )}
                    </td>
                    <td className="py-3 px-4 align-top bg-red-50/35 font-mono tabular-nums text-xs">
                      {row.critLowConv !== null ? (
                        <span className="font-bold text-red-700" dir="ltr">
                          &le; {row.critLowConv} {row.unitConv}
                        </span>
                      ) : (
                        <span className="text-slate-400">—</span>
                      )}
                    </td>
                    <td className="py-3 px-4 align-top bg-red-50/35 font-mono tabular-nums text-xs">
                      {row.critHighConv !== null ? (
                        <span className="font-bold text-red-700" dir="ltr">
                          &ge; {row.critHighConv} {row.unitConv}
                        </span>
                      ) : (
                        <span className="text-slate-400">—</span>
                      )}
                    </td>
                    <td className="py-3 px-4 align-top text-xs text-slate-600 max-w-xs leading-relaxed">
                      {row.note}
                    </td>
                    <td className="py-3 px-3 align-top no-print">
                      <button
                        type="button"
                        onClick={() => {
                          setSelectedAnalyteId(row.id);
                          setTestValueStr(String(row.critHighConv ?? row.highNormalConv));
                          window.scrollTo({top: 0, behavior: 'smooth'});
                        }}
                        className="px-2.5 py-1 rounded-md border border-slate-200 bg-white text-xs font-semibold text-navy hover:border-navy cursor-pointer whitespace-nowrap"
                      >
                        Test
                      </button>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>

        {/* Laboratory Director Validation Disclaimer */}
        <div className="bg-amber-50/70 border border-amber-200 rounded-md p-5 flex items-start gap-3 text-xs sm:text-sm text-amber-950">
          <AlertTriangle className="w-5 h-5 text-slate-700 shrink-0 mt-0.5" />
          <div className="space-y-1">
            <div className="font-bold">Hospital Laboratory Method Validation Notice</div>
            <p className="leading-relaxed text-amber-900">
              These proposed intervals represent widely harmonized hospital clinical chemistry, hematology, and blood-gas reference baselines. Before clinical go-live, each facility’s Laboratory Director and Medical Board must verify analyzer-specific calibration, reagent lot ranges, altitude adjustments, and regional pediatric/maternal norms inside the Clinical Form Studio or linked Medicuria LIS (<a href="https://demo.medicuria.com" target="_blank" rel="noopener noreferrer" className="font-semibold underline">demo.medicuria.com</a>).
            </p>
          </div>
        </div>
          </div>
        </div>
      </section>
    </PublicChrome>
  );
}
