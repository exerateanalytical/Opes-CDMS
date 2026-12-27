import type {TemplateField, VitalsData} from '../shared/types.ts';

export type SemanticTone =
  | 'critical'
  | 'warning'
  | 'vitals'
  | 'lab'
  | 'medication'
  | 'consent'
  | 'neutral';

export type ResultFlagTone = 'abnormal' | 'normal' | 'pending' | null;

export interface ToneStyle {
  label: string;
  tagClass: string;
  sectionBarClass: string;
  sectionTitleClass: string;
  fieldLabelClass: string;
  inputEmptyClass: string;
  inputFilledClass: string;
  checkboxCardClass: string;
  tableHeaderClass: string;
  tableBorderClass: string;
  docBoxClass: string;
  accentHex: string;
}

export const TONE_STYLES: Record<SemanticTone, ToneStyle> = {
  critical: {
    label: 'Critical',
    tagClass: 'text-red-700 bg-red-100/90 border border-red-200',
    sectionBarClass: 'bg-red-50/85 border border-red-200 rounded-md px-3 py-1.5',
    sectionTitleClass: 'text-red-900',
    fieldLabelClass: 'text-red-900',
    inputEmptyClass: 'border-red-300 bg-red-50/35 text-red-950 placeholder:text-red-400/80 focus:border-red-600',
    inputFilledClass: 'border-red-400 bg-red-50/80 font-semibold text-red-950 focus:border-red-700',
    checkboxCardClass: 'border-red-200 bg-red-50/45 hover:bg-red-50/80',
    tableHeaderClass: 'bg-red-50 text-red-900 border-b border-red-200',
    tableBorderClass: 'border-red-200',
    docBoxClass: 'border-red-200 bg-red-50/45 text-red-950',
    accentHex: '#B91C1C',
  },
  warning: {
    label: 'Precaution',
    tagClass: 'text-amber-800 bg-amber-100/90 border border-amber-200',
    sectionBarClass: 'bg-amber-50/85 border border-amber-200 rounded-md px-3 py-1.5',
    sectionTitleClass: 'text-amber-950',
    fieldLabelClass: 'text-amber-900',
    inputEmptyClass: 'border-amber-300 bg-amber-50/30 text-amber-950 placeholder:text-amber-500/80 focus:border-amber-600',
    inputFilledClass: 'border-amber-400 bg-amber-50/80 font-semibold text-amber-950 focus:border-amber-700',
    checkboxCardClass: 'border-amber-200 bg-amber-50/40 hover:bg-amber-50/80',
    tableHeaderClass: 'bg-amber-50 text-amber-950 border-b border-amber-200',
    tableBorderClass: 'border-amber-200',
    docBoxClass: 'border-amber-200 bg-amber-50/45 text-amber-950',
    accentHex: '#B45309',
  },
  vitals: {
    label: 'Vitals',
    tagClass: 'text-sky-800 bg-sky-100/90 border border-sky-200',
    sectionBarClass: 'bg-sky-50/85 border border-sky-200 rounded-md px-3 py-1.5',
    sectionTitleClass: 'text-sky-950',
    fieldLabelClass: 'text-sky-900',
    inputEmptyClass: 'border-sky-300 bg-sky-50/25 text-slate-900 placeholder:text-sky-400/80 focus:border-sky-600',
    inputFilledClass: 'border-sky-400 bg-sky-50/75 font-semibold text-sky-950 focus:border-sky-700',
    checkboxCardClass: 'border-sky-200 bg-sky-50/35 hover:bg-sky-50/75',
    tableHeaderClass: 'bg-sky-50 text-sky-950 border-b border-sky-200',
    tableBorderClass: 'border-sky-200',
    docBoxClass: 'border-sky-200 bg-sky-50/40 text-sky-950',
    accentHex: '#0369A1',
  },
  lab: {
    label: 'Diagnostic',
    tagClass: 'text-cyan-800 bg-cyan-100/90 border border-cyan-200',
    sectionBarClass: 'bg-cyan-50/85 border border-cyan-200 rounded-md px-3 py-1.5',
    sectionTitleClass: 'text-cyan-950',
    fieldLabelClass: 'text-cyan-900',
    inputEmptyClass: 'border-cyan-300 bg-cyan-50/25 text-slate-900 placeholder:text-cyan-500/75 focus:border-cyan-600',
    inputFilledClass: 'border-cyan-400 bg-cyan-50/70 font-medium text-cyan-950 focus:border-cyan-700',
    checkboxCardClass: 'border-cyan-200 bg-cyan-50/35 hover:bg-cyan-50/70',
    tableHeaderClass: 'bg-cyan-50 text-cyan-950 border-b border-cyan-200',
    tableBorderClass: 'border-cyan-200',
    docBoxClass: 'border-cyan-200 bg-cyan-50/40 text-cyan-950',
    accentHex: '#0E7490',
  },
  medication: {
    label: 'Rx / Plan',
    tagClass: 'text-emerald-800 bg-emerald-100/90 border border-emerald-200',
    sectionBarClass: 'bg-emerald-50/85 border border-emerald-200 rounded-md px-3 py-1.5',
    sectionTitleClass: 'text-emerald-950',
    fieldLabelClass: 'text-emerald-900',
    inputEmptyClass: 'border-emerald-300 bg-emerald-50/25 text-slate-900 placeholder:text-emerald-500/75 focus:border-emerald-600',
    inputFilledClass: 'border-emerald-400 bg-emerald-50/70 font-medium text-emerald-950 focus:border-emerald-700',
    checkboxCardClass: 'border-emerald-200 bg-emerald-50/35 hover:bg-emerald-50/70',
    tableHeaderClass: 'bg-emerald-50 text-emerald-950 border-b border-emerald-200',
    tableBorderClass: 'border-emerald-200',
    docBoxClass: 'border-emerald-200 bg-emerald-50/40 text-emerald-950',
    accentHex: '#047857',
  },
  consent: {
    label: 'Sign-Off',
    tagClass: 'text-violet-800 bg-violet-100/90 border border-violet-200',
    sectionBarClass: 'bg-violet-50/80 border border-violet-200 rounded-md px-3 py-1.5',
    sectionTitleClass: 'text-violet-950',
    fieldLabelClass: 'text-violet-900',
    inputEmptyClass: 'border-violet-300 bg-violet-50/20 text-slate-900 placeholder:text-violet-400/80 focus:border-violet-600',
    inputFilledClass: 'border-violet-400 bg-violet-50/65 font-medium text-violet-950 focus:border-violet-700',
    checkboxCardClass: 'border-violet-200 bg-violet-50/30 hover:bg-violet-50/70',
    tableHeaderClass: 'bg-violet-50 text-violet-950 border-b border-violet-200',
    tableBorderClass: 'border-violet-200',
    docBoxClass: 'border-violet-200 bg-violet-50/35 text-violet-950',
    accentHex: '#6D28D9',
  },
  neutral: {
    label: '',
    tagClass: '',
    sectionBarClass: 'border-b border-slate-300 pb-1.5',
    sectionTitleClass: 'text-navy',
    fieldLabelClass: 'text-slate-700',
    inputEmptyClass: 'border-slate-300 bg-white text-slate-900 placeholder:text-slate-400 focus:border-navy',
    inputFilledClass: 'border-navy/40 bg-[#F4F7FB]/80 font-medium text-navy focus:border-navy',
    checkboxCardClass: 'border-slate-200 bg-white/80 hover:bg-slate-50/70',
    tableHeaderClass: 'bg-slate-50 text-slate-600 border-b border-slate-300',
    tableBorderClass: 'border-slate-300',
    docBoxClass: 'border-slate-300 bg-white text-slate-900',
    accentHex: '#0F2B46',
  },
};

const CRITICAL_RE =
  /\b(allerg\w*|anaphylax\w*|red[\s_-]?flag\w*|critical|panic|code[\s_-]?status|dnr|resuscitat\w*|hemorrhag\w*|bleed\w*|blood[\s_-]?(type|group)|rh[\s_-]?factor|adverse[\s_-]?(event|reaction|drug)|emergency|stat\b|suicid\w*|self[\s_-]?harm|sepsis|mortality|death|autopsy|callback|transfusion[\s_-]?reaction|priority|vhf\b|red[\s_-]?alert|danger[\s_-]?sign\w*|outbreak[\s_-]?alert|category[\s_-]?iii|plan[\s_-]?c|petechi\w*|dehydrat\w*|meningit\w*|rabies[\s_-]?category|severe[\s_-]?malaria|decompensation)/i;

const WARNING_RE =
  /\b(precaution|isolation|warning|contraindicat|npo\b|fall[\s_-]?risk|infection[\s_-]?control|ipc\b|cold[\s_-]?chain|temperature[\s_-]?log|radiation[\s_-]?dose|contrast[\s_-]?safety|safety[\s_-]?check|timeout|fasting|high[\s_-]?risk|hazard|biohazard|quarantine|steril|allergen|ppe\b|donning|doffing|exposure|contact[\s_-]?trac|decontaminat|triple[\s_-]?packag|biosafety|mtct)\b/i;

const VITALS_RE =
  /\b(vital|triage|anthropometr|apgar|gcs\b|glasgow|pain[\s_-]?score|oxygen|spo2|pulse|blood[\s_-]?pressure|heart[\s_-]?rate|respiratory[\s_-]?rate|bmi\b|fluid[\s_-]?balance|intake|output|monitoring)\b/i;

const LAB_RE =
  /\b(lab|laboratory|analyte|pathology|hematology|cbc\b|fbc\b|chemistry|metabolic|renal|liver|lipid|hba1c|glucose|microbiology|culture|antibiogram|sensitivity|serology|hiv\b|hepatitis|vdrl|syphilis|malaria|smear|rdt\b|urinalysis|urine|stool|parasit|sputum|afb\b|genexpert|semen|cytology|biopsy|radiology|imaging|ultrasound|doppler|echo|x[\s_-]?ray|ct\b|mri\b|dexa|mammograph|opg\b|cbct|findings|impression|specimen|microscopy|dipstick|diagnostic|screening|result|flag|reference[\s_-]?range|pcr\b|elisa|igm\b|igg\b|hbsag|hbeag|viral[\s_-]?load|fibrosis|apri|fib[\s_-]?4|csf\b|gram[\s_-]?stain|swab|parasitemia|lesion)\b/i;

const MED_RE =
  /\b(medication|prescription|drug|pharmacy|dispens|antibiotic|vaccine|immuniz|dosage|dose|infusion|analges|anesthe|treatment[\s_-]?plan|therapy|rx\b|order|prophyla|regimen|discharge[\s_-]?med|iv[\s_-]?fluid|artesunate|antiviral|tenofovir|rehydration|ors\b|ringer|ceftriaxone|dexamethasone|rig\b|pep\b|icvp)\b/i;

const CONSENT_RE =
  /\b(consent|authoriz|signature|sign[\s_-]?off|witness|attestation|legal|confidential|disclosure|release|verif|approval|certif|declaration|acknowledg|seal)\b/i;

export function getSemanticSectionTone(sectionTitle: string): SemanticTone {
  const s = sectionTitle || '';
  if (CRITICAL_RE.test(s)) return 'critical';
  if (WARNING_RE.test(s)) return 'warning';
  if (VITALS_RE.test(s)) return 'vitals';
  if (LAB_RE.test(s)) return 'lab';
  if (MED_RE.test(s)) return 'medication';
  if (CONSENT_RE.test(s)) return 'consent';
  return 'neutral';
}

export function getSemanticFieldTone(
  sectionTitle: string,
  field: Pick<TemplateField, 'key' | 'label' | 'type'>,
): SemanticTone {
  if (field.type === 'vitals_grid') return 'vitals';
  if (field.type === 'lab_grid') return 'lab';
  if (field.type === 'medication_table') return 'medication';
  if (field.type === 'signature') return 'consent';

  const probe = `${field.key} ${field.label}`;
  if (CRITICAL_RE.test(probe)) return 'critical';
  if (WARNING_RE.test(probe)) return 'warning';
  if (VITALS_RE.test(probe)) return 'vitals';
  if (CONSENT_RE.test(probe)) return 'consent';
  if (LAB_RE.test(probe)) return 'lab';
  if (MED_RE.test(probe)) return 'medication';
  return getSemanticSectionTone(sectionTitle);
}

const RESULT_FIELD_HINT_RE =
  /\b(result|flag|status|impression|conclusion|interpretation|outcome|finding|serology|rdt|smear|afb|vdrl|hiv|hbv|hcv|hbsag|hbeag|antigen|antibody|culture|sensitivity|fit|fitness|dipstick|microscopy|grade|severity|priority|reaction|pcr|igm|elisa|csf|classification|dehydration|category|clearance|breach|bleeding|exemption|contraindication)\b/i;

const EXACT_ABNORMAL_TOKENS = new Set([
  'H', 'L', 'HH', 'LL', 'CRIT', 'CRITICAL', 'PANIC', 'POS', 'POSITIVE', 'ABN', 'ABNORMAL',
  'R', 'RESISTANT', 'REACTIVE', '+', '++', '+++', '++++', 'HIGH', 'LOW',
]);

const EXACT_NORMAL_TOKENS = new Set([
  'N', 'WNL', 'NEG', 'NEGATIVE', 'NORMAL', 'NR', 'NON-REACTIVE', 'NONREACTIVE', 'S', 'SENSITIVE',
  'CLEAR', 'NIL', 'ABSENT',
]);

export function detectResultFlagTone(
  value: unknown,
  fieldHint = '',
  forceCheck = false,
): ResultFlagTone {
  const str = String(value ?? '').trim();
  if (!str) return null;
  if (!forceCheck && !RESULT_FIELD_HINT_RE.test(fieldHint)) return null;

  const upper = str.toUpperCase();
  if (EXACT_ABNORMAL_TOKENS.has(upper)) return 'abnormal';
  if (EXACT_NORMAL_TOKENS.has(upper)) return 'normal';

  if (
    /\b(positive|reactive|detected|critical|panic|abnormal|elevated|malignant|suspicious|unfit|resistant|hemorrhage|anaphylaxis|stat\s*\(critical\)|confirmed\s*case|suspected\s*case|plan\s*c\b|category\s*iii|breach\s*occurred|grave)\b/i.test(
      str,
    ) &&
    !/\b(non[\s-]?reactive|not\s+detected|negative|no\s+malignant|no\s+abnormal)\b/i.test(str)
  ) {
    return 'abnormal';
  }
  if (/\b(high|low)\b/i.test(upper) && upper.length <= 28) {
    return 'abnormal';
  }
  if (
    /\b(pending|equivocal|indeterminate|borderline|in\s+progress|restricted|conditionally\s+fit|repeat|probable\s*case|plan\s*b\b|category\s*ii|medical\s+exemption)\b/i.test(
      str,
    )
  ) {
    return 'pending';
  }
  if (
    /\b(negative|non[\s-]?reactive|not\s+detected|within\s+(normal\s+)?range|normal|wnl|clear|cleared|absent|benign|unremarkable|fit\s+for\s+(duty|work|travel)|sensitive|susceptible|ruled\s+out|plan\s*a\b|category\s*i\b|clean\s+doffing|compensated)\b/i.test(
      str,
    )
  ) {
    return 'normal';
  }
  return null;
}

export function getResultOverrideClasses(flagTone: ResultFlagTone): string | null {
  if (flagTone === 'abnormal') {
    return 'border-red-400 bg-red-50/90 text-red-900 font-semibold focus:border-red-600';
  }
  if (flagTone === 'normal') {
    return 'border-emerald-400 bg-emerald-50/85 text-emerald-900 font-semibold focus:border-emerald-600';
  }
  if (flagTone === 'pending') {
    return 'border-amber-400 bg-amber-50/85 text-amber-900 font-semibold focus:border-amber-600';
  }
  return null;
}

export function getVitalAlertTone(
  key: keyof VitalsData,
  rawValue: string,
): 'abnormal' | 'normal' | 'neutral' {
  const s = rawValue.trim();
  if (!s) return 'neutral';

  if (key === 'bp') {
    const m = /(\d{2,3})\s*\/\s*(\d{2,3})/.exec(s);
    if (!m) return 'neutral';
    const sys = Number(m[1]);
    const dia = Number(m[2]);
    if (sys >= 160 || sys < 90 || dia >= 100 || dia < 60) return 'abnormal';
    return 'normal';
  }

  const num = Number(s.replace(/[^0-9.-]/g, ''));
  if (!Number.isFinite(num)) return 'neutral';

  switch (key) {
    case 'hr':
      return num >= 110 || num < 50 ? 'abnormal' : 'normal';
    case 'rr':
      return num >= 24 || num < 10 ? 'abnormal' : 'normal';
    case 'temp':
      return num >= 38.0 || num < 35.5 ? 'abnormal' : 'normal';
    case 'spo2':
      return num < 92 ? 'abnormal' : 'normal';
    case 'pain':
      return num >= 7 ? 'abnormal' : 'normal';
    default:
      return 'neutral';
  }
}

export const COLOR_LEGEND_ITEMS: ReadonlyArray<{
  tone: SemanticTone;
  labelKey: string;
  fallback: string;
  swatchClass: string;
}> = [
  {tone: 'critical', labelKey: 'form.toneCritical', fallback: 'Critical / Allergies / Abnormal', swatchClass: 'bg-red-600'},
  {tone: 'warning', labelKey: 'form.toneWarning', fallback: 'Precautions / Alerts', swatchClass: 'bg-amber-500'},
  {tone: 'vitals', labelKey: 'form.toneVitals', fallback: 'Vitals', swatchClass: 'bg-sky-600'},
  {tone: 'lab', labelKey: 'form.toneLab', fallback: 'Lab & Imaging', swatchClass: 'bg-cyan-600'},
  {tone: 'medication', labelKey: 'form.toneMedication', fallback: 'Rx / Normal', swatchClass: 'bg-emerald-600'},
  {tone: 'consent', labelKey: 'form.toneConsent', fallback: 'Consent / Sign-Off', swatchClass: 'bg-violet-600'},
];
