import {useState} from 'react';
import {Check, Lock, Minus, PenTool, Plus, Trash2, UserCheck} from 'lucide-react';
import type {
  CollaboratorPresence,
  CustomFieldDef,
  DocumentInstance,
  DocumentTemplate,
  FieldType,
  HospitalBranding,
  LabResultRow,
  MedicationRow,
  PaperSize,
  PatientRecord,
  TemplateField,
  VitalsData,
} from '../shared/types.ts';
import {
  CUSTOM_FIELDS_KEY,
  DEFAULT_BRANDING,
  DOCUMENT_TYPE_LABELS,
  EXTRA_LINES_KEY,
  formatPaperDimensionsLabel,
  isLongBookPaper,
} from '../shared/types.ts';
import {ClinicalQrCode} from './ClinicalQrCode.tsx';
import {DocumentTypeIcon} from './DocumentTypeIcon.tsx';
import {HospitalSeal} from './HospitalSeal.tsx';
import {OPES_BRAND_ASSETS} from './OpesBrandMark.tsx';
import {
  CertificateSecurityOverlay,
  CertificateSecurityStrip,
} from './CertificateSecurityLayer.tsx';
import {
  CERTIFICATE_BORDER_MAP,
  resolveCertificateBorderId,
} from '../shared/certificate-borders.ts';
import {SignaturePadModal} from './SignaturePadModal.tsx';
import {AdmissionRegisterLedger} from './AdmissionRegisterLedger.tsx';
import {ConsultationBookLedger} from './ConsultationBookLedger.tsx';
import {ConsultationCoverSheet} from './ConsultationCoverSheet.tsx';
import {
  COLOR_LEGEND_ITEMS,
  detectResultFlagTone,
  getResultOverrideClasses,
  getSemanticFieldTone,
  getSemanticSectionTone,
  getVitalAlertTone,
  TONE_STYLES,
} from './clinical-form-colors.ts';
import {
  formatFormLabel,
  isRtlLanguage,
  isValidFormLanguage,
  translateClinicalText,
  translateDocType,
  type FormLanguageCode,
} from '../shared/form-languages.ts';
import {translateUi} from '../shared/i18n/index.ts';
import {useLanguage} from '../contexts/LanguageContext.tsx';
import {MinsanteCoverSheet} from './MinsanteCoverSheet.tsx';
import {buildVerifyUrl} from '../shared/verification.ts';

interface ClinicalFormRendererProps {
  template: DocumentTemplate;
  document?: DocumentInstance | null;
  formData: Record<string, unknown>;
  mode: 'fill' | 'blank';
  branding?: HospitalBranding;
  paperSize?: PaperSize;
  readOnly?: boolean;
  collaborators?: CollaboratorPresence[];
  localClientId?: string;
  onFieldChange: (key: string, value: unknown) => void;
  onFieldFocus?: (key: string | null) => void;
  profileSignatureUrl?: string;
  copyLabel?: string;
  patients?: PatientRecord[];
  documents?: DocumentInstance[];
  presentation?: 'edit' | 'document';
  primaryLang?: FormLanguageCode;
  secondaryLang?: FormLanguageCode | null;
  onOpenQrModal?: () => void;
}

function hasFilledValue(val: unknown): boolean {
  if (val === null || val === undefined) return false;
  if (typeof val === 'string') return val.trim().length > 0;
  if (typeof val === 'boolean') return val;
  if (typeof val === 'number') return Number.isFinite(val);
  return true;
}

function formatFilledDate(raw: string, lang: FormLanguageCode = 'en'): string {
  const trimmed = raw.trim();
  if (!trimmed) return '';
  const match = trimmed.match(/^(\d{4})-(\d{2})-(\d{2})$/);
  if (!match) return trimmed;
  const d = new Date(Number(match[1]), Number(match[2]) - 1, Number(match[3]));
  if (Number.isNaN(d.getTime())) return trimmed;
  const locale = lang === 'pcm' ? 'en-NG' : lang === 'arz' ? 'ar-EG' : lang;
  try {
    return d.toLocaleDateString(locale, {year: 'numeric', month: 'short', day: 'numeric'});
  } catch {
    return d.toLocaleDateString(undefined, {year: 'numeric', month: 'short', day: 'numeric'});
  }
}

const DEFAULT_MED_ROWS: MedicationRow[] = Array.from({length: 6}, () => ({
  medication: '',
  dose: '',
  route: '',
  frequency: '',
  instructions: '',
}));

const DEFAULT_LAB_ROWS: LabResultRow[] = Array.from({length: 6}, () => ({
  testName: '',
  result: '',
  unit: '',
  referenceRange: '',
  flag: '',
}));

function getColSpanClass(span?: number, compactMode: 'none' | 'two' | 'one' = 'none', cols = 4): string {
  if (compactMode === 'one') {
    return 'col-span-1';
  }
  if (compactMode === 'two') {
    if (span && span >= 2) return '@sm:col-span-2 print:col-span-2';
    return '@sm:col-span-1 print:col-span-1';
  }
  if (cols === 3) {
    if (span && span >= 3) return '@md:col-span-3 print:col-span-3';
    if (span === 2) return '@md:col-span-2 print:col-span-2';
    return 'col-span-1';
  }
  if (cols === 2) {
    if (span && span >= 2) return '@sm:col-span-2 print:col-span-2';
    return 'col-span-1';
  }
  if (cols <= 1) return 'col-span-1';
  if (span === 4) return '@md:col-span-4 print:col-span-4';
  if (span === 3) return '@md:col-span-3 print:col-span-3';
  if (span === 2) return '@md:col-span-2 print:col-span-2';
  return 'col-span-1';
}

function getGridColsClass(cols: number, compactMode: 'none' | 'two' | 'one' = 'none'): string {
  if (compactMode === 'one') {
    return 'grid-cols-1';
  }
  if (compactMode === 'two') {
    return cols >= 2 ? 'grid-cols-1 @sm:grid-cols-2 print:grid-cols-2' : 'grid-cols-1';
  }
  if (cols === 4) return 'grid-cols-1 @md:grid-cols-4 print:grid-cols-4';
  if (cols === 3) return 'grid-cols-1 @md:grid-cols-3 print:grid-cols-3';
  if (cols === 2) return 'grid-cols-1 @sm:grid-cols-2 print:grid-cols-2';
  return 'grid-cols-1';
}

export function ClinicalFormRenderer({
  template,
  document: doc,
  formData,
  mode,
  branding = DEFAULT_BRANDING,
  paperSize,
  readOnly = false,
  collaborators = [],
  localClientId,
  onFieldChange,
  onFieldFocus,
  profileSignatureUrl,
  copyLabel,
  patients,
  documents,
  presentation,
  primaryLang: primaryLangProp,
  secondaryLang: secondaryLangProp,
  onOpenQrModal,
}: ClinicalFormRendererProps) {
  const {primaryLang: ctxPrimaryLang, secondaryLang: ctxSecondaryLang} = useLanguage();
  const [signatureFieldKey, setSignatureFieldKey] = useState<string | null>(null);
  const savedLangObj =
    formData['__lang'] && typeof formData['__lang'] === 'object'
      ? (formData['__lang'] as {primary?: unknown; secondary?: unknown})
      : null;
  const activePrimaryLang: FormLanguageCode =
    primaryLangProp && isValidFormLanguage(primaryLangProp)
      ? primaryLangProp
      : savedLangObj && isValidFormLanguage(savedLangObj.primary)
        ? savedLangObj.primary
        : ctxPrimaryLang;
  const activeSecondaryLang: FormLanguageCode | null =
    secondaryLangProp !== undefined
      ? secondaryLangProp && isValidFormLanguage(secondaryLangProp) && secondaryLangProp !== activePrimaryLang
        ? secondaryLangProp
        : null
      : savedLangObj && isValidFormLanguage(savedLangObj.secondary) && savedLangObj.secondary !== activePrimaryLang
        ? savedLangObj.secondary
        : ctxSecondaryLang && ctxSecondaryLang !== activePrimaryLang
          ? ctxSecondaryLang
          : null;
  const isRtlPrimary = isRtlLanguage(activePrimaryLang);
  const tui = (key: Parameters<typeof translateUi>[0], vars?: Record<string, string | number>) =>
    translateUi(key, activePrimaryLang, vars);
  const docTypeLabel = translateDocType(
    DOCUMENT_TYPE_LABELS[template.documentType] ?? template.documentType,
    activePrimaryLang,
  );
  const uiLocale =
    activePrimaryLang === 'pcm' ? 'en-NG' : activePrimaryLang === 'arz' ? 'ar-EG' : activePrimaryLang;
  const renderBilingual = (raw: string, inline = false) => {
    const {primary, secondary, isRtlSecondary} = formatFormLabel(
      raw,
      activePrimaryLang,
      activeSecondaryLang,
    );
    if (!secondary) return primary;
    if (inline) {
      return (
        <>
          <span>{primary}</span>
          <span
            className="text-slate-500 font-normal mx-1"
            dir={isRtlSecondary ? 'rtl' : 'ltr'}
          >
            / {secondary}
          </span>
        </>
      );
    }
    return (
      <span className="inline-flex flex-col">
        <span>{primary}</span>
        <span
          className="text-[0.88em] font-normal text-slate-500 leading-tight"
          dir={isRtlSecondary ? 'rtl' : 'ltr'}
        >
          {secondary}
        </span>
      </span>
    );
  };
  const formatOpt = (opt: string): string => {
    const {primary, secondary} = formatFormLabel(opt, activePrimaryLang, activeSecondaryLang);
    return secondary ? `${primary} / ${secondary}` : primary;
  };
  const isBlank = mode === 'blank';
  const showAsDocument = !isBlank && (readOnly || presentation === 'document');
  const activePaper: PaperSize = paperSize ?? branding.defaultPaperSize ?? 'A4';
  const isThermal = activePaper === 'THERMAL_80' || activePaper === 'THERMAL_58';
  const isA6 = activePaper === 'A6';
  const isA5 = activePaper === 'A5' || isA6 || isThermal;
  const compactGridMode: 'none' | 'two' | 'one' = isThermal ? 'one' : isA5 ? 'two' : 'none';
  const isCertificate = template.documentType === 'CERTIFICATE';
  const primaryColor = branding.primaryColor || '#0F2942';
  const accentColor = branding.accentColor || '#0D8A72';
  const logoSrc =
    (isCertificate && branding.certificateLogoDataUrl ? branding.certificateLogoDataUrl : '') ||
    branding.logoDataUrl ||
    DEFAULT_BRANDING.logoDataUrl;
  const watermarkSrc = branding.watermarkDataUrl || logoSrc || OPES_BRAND_ASSETS.sealStampUrl;
  const watermarkOpacity = Math.min(Math.max((branding.watermarkOpacity ?? 7) / 100, 0.01), 0.25);

  const verificationCode = doc?.verificationCode ?? `TPL-${template.code}-V${template.currentVersion}`;
  const verifyUrl = doc?.verificationCode
    ? buildVerifyUrl(doc.verificationCode)
    : `${window.location.origin}/forms/${encodeURIComponent(template.code)}`;

  // Dynamic per-document custom fields and extra handwriting lines (stored in formData)
  const customFields: CustomFieldDef[] = Array.isArray(formData[CUSTOM_FIELDS_KEY])
    ? (formData[CUSTOM_FIELDS_KEY] as CustomFieldDef[])
    : [];
  const extraLinesMap: Record<string, number> =
    formData[EXTRA_LINES_KEY] && typeof formData[EXTRA_LINES_KEY] === 'object'
      ? (formData[EXTRA_LINES_KEY] as Record<string, number>)
      : {};

  const [addingInSectionId, setAddingInSectionId] = useState<string | null>(null);
  const [newFieldLabel, setNewFieldLabel] = useState('');
  const [newFieldType, setNewFieldType] = useState<FieldType>('text');
  const [newFieldSpan, setNewFieldSpan] = useState<2 | 4>(4);
  const [newFieldRows, setNewFieldRows] = useState(3);
  const [newFieldUnit, setNewFieldUnit] = useState('');
  const [newFieldOptions, setNewFieldOptions] = useState('');

  const getExtraLines = (fieldKey: string): number => {
    const val = extraLinesMap[fieldKey];
    return typeof val === 'number' && Number.isFinite(val) ? Math.max(0, Math.floor(val)) : 0;
  };

  const adjustExtraLines = (fieldKey: string, delta: number) => {
    const nextCount = Math.max(0, Math.min(24, getExtraLines(fieldKey) + delta));
    const nextMap = {...extraLinesMap, [fieldKey]: nextCount};
    if (nextCount === 0) {
      delete nextMap[fieldKey];
    }
    onFieldChange(EXTRA_LINES_KEY, nextMap);
  };

  const addQuickLineField = (sectionId: string, rows = 2, label?: string) => {
    const key = `custom_lines_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`;
    const nextField: CustomFieldDef = {
      key,
      sectionId,
      label: label ?? tui('form.additionalNotesLines'),
      type: 'textarea',
      span: 4,
      rows,
    };
    onFieldChange(CUSTOM_FIELDS_KEY, [...customFields, nextField]);
  };

  const resetBuilder = () => {
    setAddingInSectionId(null);
    setNewFieldLabel('');
    setNewFieldType('text');
    setNewFieldSpan(4);
    setNewFieldRows(3);
    setNewFieldUnit('');
    setNewFieldOptions('');
  };

  const submitCustomField = (sectionId: string) => {
    const label = newFieldLabel.trim();
    if (!label) return;
    const slug = label
      .toLowerCase()
      .replace(/[^a-z0-9]+/g, '_')
      .replace(/^_|_$/g, '')
      .slice(0, 28);
    const key = `custom_${slug || 'field'}_${Math.random().toString(36).slice(2, 6)}`;
    const opts =
      newFieldType === 'select'
        ? newFieldOptions
            .split(',')
            .map((s) => s.trim())
            .filter(Boolean)
        : undefined;
    const nextField: CustomFieldDef = {
      key,
      sectionId,
      label,
      type: newFieldType,
      span: newFieldType === 'textarea' || newFieldType === 'signature' ? 4 : newFieldSpan,
      rows: newFieldType === 'textarea' ? Math.max(1, Math.min(16, newFieldRows)) : undefined,
      unit: newFieldType === 'number' && newFieldUnit.trim() ? newFieldUnit.trim() : undefined,
      options: opts && opts.length > 0 ? opts : undefined,
    };
    onFieldChange(CUSTOM_FIELDS_KEY, [...customFields, nextField]);
    resetBuilder();
  };

  const removeCustomField = (fieldKey: string) => {
    onFieldChange(
      CUSTOM_FIELDS_KEY,
      customFields.filter((f) => f.key !== fieldKey),
    );
    if (fieldKey in extraLinesMap) {
      const nextMap = {...extraLinesMap};
      delete nextMap[fieldKey];
      onFieldChange(EXTRA_LINES_KEY, nextMap);
    }
  };
  const contactLine = [
    branding.phone ? `${tui('form.tel')}: ${branding.phone}` : '',
    branding.emergencyPhone ? `${tui('form.emergency24h')}: ${branding.emergencyPhone}` : '',
    branding.email,
    branding.website,
  ]
    .filter(Boolean)
    .join(' · ');
  const authLine = [
    branding.licenseNumber ? `${tui('form.licenseNo')}: ${branding.licenseNumber}` : '',
    branding.authorizationNumber ? `${tui('form.authNo')}: ${branding.authorizationNumber}` : '',
  ]
    .filter(Boolean)
    .join(' · ');
  const hasOfficialAuthBlock = Boolean(
    branding.signatureDataUrl || branding.stampDataUrl || branding.signatureName,
  );
  const metaLine = (
    <div
      className={`mt-2 flex flex-wrap items-center gap-x-2.5 gap-y-1 font-mono text-slate-600 tabular-nums ${
        isA5 ? 'text-[9.5px]' : 'text-[10.5px]'
      }`}
    >
      <span dir="ltr" className="font-semibold" style={{color: primaryColor}}>
        {template.code}
      </span>
      <span aria-hidden="true" className="text-slate-300">·</span>
      <span>{docTypeLabel}</span>
      <span aria-hidden="true" className="text-slate-300">·</span>
      <span>{tui('form.templateVer', {v: template.currentVersion})}</span>
      <span aria-hidden="true" className="text-slate-300">·</span>
      <span dir="ltr">
        {formatPaperDimensionsLabel(activePaper, template.orientation)}
      </span>
      {doc && (
        <>
          <span aria-hidden="true" className="text-slate-300">·</span>
          <span>{tui('form.revVer', {v: doc.versionNumber})}</span>
        </>
      )}
      {isBlank && (
        <>
          <span aria-hidden="true" className="text-slate-300">·</span>
          <span className="font-semibold" style={{color: primaryColor}}>
            {tui('form.blankPrintCopy')}
          </span>
        </>
      )}
      {showAsDocument && (
        <>
          <span aria-hidden="true" className="text-slate-300">·</span>
          <span className="font-semibold text-navy">
            {doc?.status === 'FINALIZED' ? tui('form.finalizedRecord') : tui('form.completedView')}
          </span>
        </>
      )}
    </div>
  );

  const remoteFocusByField = new Map<string, CollaboratorPresence>();
  for (const member of collaborators) {
    if (member.clientId !== localClientId && member.activeFieldKey) {
      remoteFocusByField.set(member.activeFieldKey, member);
    }
  }

  const renderField = (field: TemplateField, sectionTitle = '') => {
    const rawValue = formData[field.key];
    const focusMember = remoteFocusByField.get(field.key);
    const isFieldLocked = Boolean(focusMember) && !readOnly;
    const effectiveReadOnly = readOnly || isFieldLocked;
    const isFieldFilled = hasFilledValue(rawValue);
    const fieldTone = getSemanticFieldTone(sectionTitle, field);
    const toneStyle = TONE_STYLES[fieldTone];
    const resultFlag = detectResultFlagTone(rawValue, `${field.key} ${field.label}`);
    const resultOverride = getResultOverrideClasses(resultFlag);
    const inputClass = `w-full rounded-md border px-2.5 py-1.5 text-[13px] focus:outline-none transition-colors ${
      resultOverride
        ? resultOverride
        : isFieldFilled
          ? toneStyle.inputFilledClass
          : toneStyle.inputEmptyClass
    }`;

    const wrapperStyle = focusMember
      ? {boxShadow: `0 0 0 2px ${focusMember.color}66`}
      : undefined;

    if (field.type === 'vitals_grid') {
      const vitals = (rawValue as VitalsData | undefined) ?? {};
      const items: Array<{key: keyof VitalsData; label: string; unit: string}> = [
        {key: 'bp', label: tui('form.vitalBp'), unit: 'mmHg'},
        {key: 'hr', label: tui('form.vitalHr'), unit: 'bpm'},
        {key: 'rr', label: tui('form.vitalRr'), unit: '/min'},
        {key: 'temp', label: tui('form.vitalTemp'), unit: '°C'},
        {key: 'spo2', label: tui('form.vitalSpo2'), unit: '%'},
        {key: 'pain', label: tui('form.vitalPain'), unit: tui('form.vitalPainUnit')},
        {key: 'weight', label: tui('form.vitalWeight'), unit: 'kg'},
        {key: 'height', label: tui('form.vitalHeight'), unit: 'cm'},
      ];

      return (
        <div className="grid gap-2 grid-cols-2 @sm:grid-cols-4 print:grid-cols-4">
          {items.map((item) => {
            const val = String(vitals[item.key] ?? '').trim();
            const vitalAlert = isBlank ? 'neutral' : getVitalAlertTone(item.key, val);
            const tileClass =
              vitalAlert === 'abnormal'
                ? 'border-red-400 bg-red-50/90'
                : vitalAlert === 'normal'
                  ? 'border-emerald-300 bg-emerald-50/60'
                  : val
                    ? 'border-sky-400 bg-sky-50/75'
                    : 'border-sky-200 bg-sky-50/35';
            const valueColor =
              vitalAlert === 'abnormal'
                ? 'font-bold text-red-900'
                : vitalAlert === 'normal'
                  ? 'font-bold text-emerald-900'
                  : val
                    ? 'font-semibold text-sky-950'
                    : 'text-slate-900';
            return (
              <div
                key={item.key}
                className={`border rounded-md px-2.5 py-1.5 transition-colors ${tileClass}`}
              >
                <div className="flex items-baseline justify-between gap-1 text-[10.5px] font-semibold text-sky-900">
                  <span className="truncate">{item.label}</span>
                  <span className="flex items-center gap-1 shrink-0">
                    {vitalAlert === 'abnormal' && (
                      <span className="text-[9px] font-bold uppercase tracking-wide text-red-700">
                        Alert
                      </span>
                    )}
                    <span className="font-mono text-[9.5px] text-sky-700/80">{item.unit}</span>
                  </span>
                </div>
                {isBlank ? (
                  <div className="mt-3 border-b border-dashed border-sky-400/70 h-4" />
                ) : showAsDocument ? (
                  <div
                    className={`mt-1 font-mono tabular-nums text-[14px] ${
                      val ? valueColor : 'font-normal text-slate-300'
                    }`}
                  >
                    {val || '—'}
                  </div>
                ) : (
                  <input
                    type="text"
                    value={vitals[item.key] ?? ''}
                    disabled={readOnly}
                    onFocus={() => onFieldFocus?.(field.key)}
                    onBlur={() => onFieldFocus?.(null)}
                    onChange={(e) => onFieldChange(field.key, {...vitals, [item.key]: e.target.value})}
                    placeholder="—"
                    className={`mt-1 w-full bg-transparent text-[13px] font-mono tabular-nums focus:outline-none ${valueColor}`}
                  />
                )}
              </div>
            );
          })}
        </div>
      );
    }

    if (field.type === 'medication_table') {
      const existingRows = Array.isArray(rawValue) ? (rawValue as MedicationRow[]) : [];
      const rows = existingRows.length > 0 ? existingRows : isBlank ? DEFAULT_MED_ROWS : DEFAULT_MED_ROWS.slice(0, 2);

      const updateRow = (index: number, patch: Partial<MedicationRow>) => {
        const next = rows.map((row, idx) => (idx === index ? {...row, ...patch} : row));
        onFieldChange(field.key, next);
      };

      return (
        <div className="border border-emerald-200 rounded-md overflow-x-auto bg-white">
          <table className={`w-full text-left border-collapse ${isA5 ? 'min-w-[420px]' : 'min-w-[600px]'} print:min-w-0`}>
            <thead>
              <tr className="bg-emerald-50 border-b border-emerald-200 text-[11px] font-semibold text-emerald-950">
                <th className="py-2 px-2.5 w-[28%]">{tui('form.colMedication')}</th>
                <th className="py-2 px-2.5 w-[14%]">{tui('form.colDose')}</th>
                <th className="py-2 px-2.5 w-[12%]">{tui('form.colRoute')}</th>
                <th className="py-2 px-2.5 w-[14%]">{tui('form.colFrequency')}</th>
                <th className="py-2 px-2.5">{tui('form.colInstructions')}</th>
                {!isBlank && !readOnly && <th className="py-2 px-2 w-8 no-print" />}
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-200">
              {rows.map((row, index) => {
                if (showAsDocument && !row.medication && !row.dose && !row.route && !row.frequency && !row.instructions) {
                  return null;
                }
                return (
                <tr key={index}>
                  {(['medication', 'dose', 'route', 'frequency', 'instructions'] as const).map((col) => (
                    <td key={col} className="p-1.5 align-top">
                      {isBlank ? (
                        <div className="h-6 border-b border-dotted border-slate-300" />
                      ) : showAsDocument ? (
                        <div className={`px-1.5 py-1 text-[12.5px] ${col === 'medication' ? 'font-semibold text-navy' : 'text-slate-900'}`}>
                          {row[col]?.trim() || '—'}
                        </div>
                      ) : (
                        <input
                          type="text"
                          value={row[col] ?? ''}
                          disabled={readOnly}
                          onFocus={() => onFieldFocus?.(field.key)}
                          onBlur={() => onFieldFocus?.(null)}
                          onChange={(e) => updateRow(index, {[col]: e.target.value})}
                          className={`w-full px-1.5 py-1 text-[12px] bg-transparent focus:bg-slate-50 focus:outline-none rounded-md ${
                            row[col]?.trim() ? 'font-medium text-navy' : 'text-slate-900'
                          }`}
                          placeholder={col === 'medication' ? tui('form.genericName') : ''}
                        />
                      )}
                    </td>
                  ))}
                  {!isBlank && !showAsDocument && !readOnly && (
                    <td className="p-1.5 text-center align-middle no-print">
                      {rows.length > 1 && (
                        <button
                          type="button"
                          onClick={() => onFieldChange(field.key, rows.filter((_, i) => i !== index))}
                          className="text-navy hover:opacity-70 cursor-pointer"
                          aria-label={tui('form.removeMedicationRow')}
                          title={tui('form.removeMedicationRow')}
                        >
                          <Trash2 className="w-3.5 h-3.5 text-navy" />
                        </button>
                      )}
                    </td>
                  )}
                </tr>
                );
              })}
              {showAsDocument && rows.every((r) => !r.medication && !r.dose && !r.route && !r.frequency && !r.instructions) && (
                <tr>
                  <td colSpan={5} className="py-3 px-3 text-xs italic text-slate-400">
                    {tui('form.noMedications')}
                  </td>
                </tr>
              )}
            </tbody>
          </table>
          {!isBlank && !showAsDocument && !readOnly && (
            <div className="border-t border-slate-200 px-2.5 py-1.5 bg-slate-50 no-print">
              <button
                type="button"
                onClick={() =>
                  onFieldChange(field.key, [
                    ...rows,
                    {medication: '', dose: '', route: '', frequency: '', instructions: ''},
                  ])
                }
                className="inline-flex items-center gap-1 px-2.5 py-1 rounded-md bg-navy text-xs font-semibold text-white hover:bg-navy-hover cursor-pointer"
              >
                <Plus className="w-3.5 h-3.5 text-white" />
                {tui('form.addMedicationRow')}
              </button>
            </div>
          )}
        </div>
      );
    }

    if (field.type === 'lab_grid') {
      const existingRows = Array.isArray(rawValue) ? (rawValue as LabResultRow[]) : [];
      const rows = existingRows.length > 0 ? existingRows : isBlank ? DEFAULT_LAB_ROWS : DEFAULT_LAB_ROWS.slice(0, 3);

      const updateRow = (index: number, patch: Partial<LabResultRow>) => {
        const next = rows.map((row, idx) => (idx === index ? {...row, ...patch} : row));
        onFieldChange(field.key, next);
      };

      return (
        <div className="border border-cyan-200 rounded-md overflow-x-auto bg-white">
          <table className={`w-full text-left border-collapse ${isA5 ? 'min-w-[400px]' : 'min-w-[560px]'}`}>
            <thead>
              <tr className="bg-cyan-50 border-b border-cyan-200 text-[11px] font-semibold text-cyan-950">
                <th className="py-2 px-2.5 w-[32%]">{tui('form.colAnalyte')}</th>
                <th className="py-2 px-2.5 w-[18%]">{tui('form.colResult')}</th>
                <th className="py-2 px-2.5 w-[14%]">{tui('form.colUnit')}</th>
                <th className="py-2 px-2.5 w-[22%]">{tui('form.colRefRange')}</th>
                <th className="py-2 px-2.5 w-[14%]">{tui('form.colFlag')}</th>
                {!isBlank && !readOnly && <th className="py-2 px-2 w-8 no-print" />}
              </tr>
            </thead>
            <tbody className="divide-y divide-cyan-100">
              {rows.map((row, index) => {
                if (showAsDocument && !row.testName && !row.result && !row.unit && !row.referenceRange && !row.flag) {
                  return null;
                }
                const rowFlagTone = isBlank
                  ? null
                  : detectResultFlagTone(row.flag, 'flag', true) ||
                    detectResultFlagTone(row.result, 'result', true);
                const rowBg =
                  rowFlagTone === 'abnormal'
                    ? 'bg-red-50/75'
                    : rowFlagTone === 'normal'
                      ? 'bg-emerald-50/45'
                      : rowFlagTone === 'pending'
                        ? 'bg-amber-50/60'
                        : '';
                const flagTextColor =
                  rowFlagTone === 'abnormal'
                    ? 'font-bold text-red-700'
                    : rowFlagTone === 'normal'
                      ? 'font-semibold text-emerald-700'
                      : rowFlagTone === 'pending'
                        ? 'font-semibold text-amber-800'
                        : 'text-slate-700';
                return (
                <tr key={index} className={rowBg}>
                  {(['testName', 'result', 'unit', 'referenceRange', 'flag'] as const).map((col) => (
                    <td key={col} className="p-1.5">
                      {isBlank ? (
                        <div className="h-6 border-b border-dotted border-cyan-300" />
                      ) : showAsDocument ? (
                        <div
                          className={`px-1.5 py-1 text-[12.5px] ${
                            col === 'result'
                              ? `font-mono tabular-nums font-bold ${rowFlagTone === 'abnormal' ? 'text-red-800' : rowFlagTone === 'normal' ? 'text-emerald-800' : 'text-cyan-950'}`
                              : col === 'flag'
                                ? `font-mono text-[11.5px] ${flagTextColor}`
                                : col === 'testName'
                                  ? 'font-medium text-slate-900'
                                  : 'text-slate-700 font-mono text-[11.5px]'
                          }`}
                        >
                          {row[col]?.trim() || '—'}
                        </div>
                      ) : (
                        <input
                          type="text"
                          value={row[col] ?? ''}
                          disabled={readOnly}
                          onChange={(e) => updateRow(index, {[col]: e.target.value})}
                          placeholder={col === 'flag' ? 'N / H / L / CRIT' : ''}
                          className={`w-full px-1.5 py-1 text-[12px] bg-transparent rounded-md focus:bg-white/90 focus:outline-none ${
                            col === 'result'
                              ? `font-mono tabular-nums font-semibold ${rowFlagTone === 'abnormal' ? 'text-red-800' : rowFlagTone === 'normal' ? 'text-emerald-800' : 'text-cyan-950'}`
                              : col === 'flag'
                                ? `font-mono uppercase ${flagTextColor}`
                                : 'text-slate-900'
                          }`}
                        />
                      )}
                    </td>
                  ))}
                  {!isBlank && !showAsDocument && !readOnly && (
                    <td className="p-1.5 text-center align-middle no-print">
                      {rows.length > 1 && (
                        <button
                          type="button"
                          onClick={() => onFieldChange(field.key, rows.filter((_, i) => i !== index))}
                          className="text-cyan-800 hover:opacity-70 cursor-pointer"
                          aria-label={tui('form.removeAnalyteRow')}
                          title={tui('form.removeAnalyteRow')}
                        >
                          <Trash2 className="w-3.5 h-3.5" />
                        </button>
                      )}
                    </td>
                  )}
                </tr>
                );
              })}
              {showAsDocument && rows.every((r) => !r.testName && !r.result && !r.unit && !r.referenceRange && !r.flag) && (
                <tr>
                  <td colSpan={5} className="py-3 px-3 text-xs italic text-slate-400">
                    {tui('form.noLabResults')}
                  </td>
                </tr>
              )}
            </tbody>
          </table>
          {!isBlank && !showAsDocument && !readOnly && (
            <div className="border-t border-slate-200 px-2.5 py-1.5 bg-slate-50 no-print">
              <button
                type="button"
                onClick={() =>
                  onFieldChange(field.key, [
                    ...rows,
                    {testName: '', result: '', unit: '', referenceRange: '', flag: ''},
                  ])
                }
                className="inline-flex items-center gap-1 px-2.5 py-1 rounded-md bg-navy text-xs font-semibold text-white hover:bg-navy-hover cursor-pointer"
              >
                <Plus className="w-3.5 h-3.5 text-white" />
                {tui('form.addAnalyteRow')}
              </button>
            </div>
          )}
        </div>
      );
    }

    if (field.type === 'items_table') {
      const headers =
        field.tableHeaders && field.tableHeaders.length === 5
          ? field.tableHeaders
          : [tui('form.colCodeRef'), tui('form.colDescription'), tui('form.colUnitSpec'), tui('form.colQtyValue'), tui('form.colRemarks')];
      const colKeys = ['col0', 'col1', 'col2', 'col3', 'col4'] as const;
      const existingRows = Array.isArray(rawValue)
        ? (rawValue as Array<Record<string, string>>)
        : [];
      const blankCount = isBlank ? 6 : 3;
      const rows: Array<Record<string, string>> =
        existingRows.length > 0
          ? existingRows
          : Array.from({length: blankCount}, () => ({
              col0: '',
              col1: '',
              col2: '',
              col3: '',
              col4: '',
            }));

      const isCalcTable =
        headers.length === 5 &&
        /qty|quantity/i.test(headers[2] ?? '') &&
        /price|rate|cost/i.test(headers[3] ?? '');
      const parseNum = (val: string | undefined) => {
        const cleaned = String(val ?? '').replace(/[^0-9.-]/g, '');
        const n = Number(cleaned);
        return Number.isFinite(n) ? n : 0;
      };
      const fmtMoney = (n: number) =>
        n.toLocaleString(undefined, {minimumFractionDigits: 2, maximumFractionDigits: 2});
      const currency = String(formData['org_currency'] ?? 'USD').trim() || 'USD';
      const taxRate = Math.max(0, parseNum(String(formData['tax_rate'] ?? '0')));

      const updateRow = (index: number, col: string, value: string) => {
        const next = rows.map((r, i) => {
          if (i !== index) return r;
          const updated = {...r, [col]: value};
          if (isCalcTable && (col === 'col2' || col === 'col3')) {
            const qty = parseNum(updated['col2']);
            const price = parseNum(updated['col3']);
            updated['col4'] = qty > 0 || price > 0 ? fmtMoney(qty * price) : '';
          }
          return updated;
        });
        onFieldChange(field.key, next);
      };

      const subtotal = isCalcTable
        ? rows.reduce((sum, r) => sum + parseNum(r['col2']) * parseNum(r['col3']), 0)
        : 0;
      const taxAmount = isCalcTable ? subtotal * (taxRate / 100) : 0;
      const grandTotal = subtotal + taxAmount;

      return (
        <div className="border border-slate-300 rounded-md overflow-x-auto bg-white/85" style={wrapperStyle}>
          <table className={`w-full text-left border-collapse ${isA5 ? 'min-w-[420px]' : 'min-w-[600px]'} print:min-w-0`}>
            <thead>
              <tr className="bg-slate-50 border-b border-slate-300 text-[11px] font-semibold text-slate-600">
                <th className="py-2 px-2.5 w-[16%]">{renderBilingual(headers[0])}</th>
                <th className="py-2 px-2.5 w-[30%]">{renderBilingual(headers[1])}</th>
                <th className={`py-2 px-2.5 ${isCalcTable ? 'w-[12%] text-right' : 'w-[16%]'}`}>{renderBilingual(headers[2])}</th>
                <th className={`py-2 px-2.5 ${isCalcTable ? 'w-[16%] text-right' : 'w-[14%]'}`}>{renderBilingual(headers[3])}</th>
                <th className={`py-2 px-2.5 ${isCalcTable ? 'text-right' : ''}`}>{renderBilingual(headers[4])}</th>
                {!isBlank && !effectiveReadOnly && <th className="py-2 px-2 w-8 no-print" />}
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-200">
              {rows.map((row, index) => {
                const rowLineTotal = isCalcTable ? parseNum(row['col2']) * parseNum(row['col3']) : 0;
                if (showAsDocument && colKeys.every((ck) => !(row[ck] ?? '').trim())) {
                  return null;
                }
                return (
                  <tr key={index}>
                    {colKeys.map((ck) => (
                      <td key={ck} className="p-1.5 align-top">
                        {isBlank ? (
                          <div className="h-6 border-b border-dotted border-slate-300" />
                        ) : isCalcTable && ck === 'col4' ? (
                          <div className="px-1.5 py-1 text-[12px] font-mono tabular-nums text-right text-navy font-semibold">
                            {rowLineTotal > 0 ? fmtMoney(rowLineTotal) : row['col4'] || '0.00'}
                          </div>
                        ) : showAsDocument ? (
                          <div
                            className={`px-1.5 py-1 text-[12.5px] ${
                              isCalcTable && (ck === 'col2' || ck === 'col3')
                                ? 'font-mono tabular-nums text-right font-semibold text-navy'
                                : ck === 'col1'
                                  ? 'font-medium text-slate-900'
                                  : 'text-slate-700'
                            }`}
                          >
                            {(row[ck] ?? '').trim() || '—'}
                          </div>
                        ) : (
                          <input
                            type="text"
                            value={row[ck] ?? ''}
                            disabled={effectiveReadOnly}
                            onFocus={() => onFieldFocus?.(field.key)}
                            onBlur={() => onFieldFocus?.(null)}
                            onChange={(e) => updateRow(index, ck, e.target.value)}
                            className={`w-full px-1.5 py-1 text-[12px] bg-transparent focus:bg-slate-50 focus:outline-none rounded-md ${
                              (row[ck] ?? '').trim() ? 'font-medium text-navy' : 'text-slate-900'
                            } ${
                              isCalcTable && (ck === 'col2' || ck === 'col3')
                                ? 'font-mono tabular-nums text-right'
                                : ''
                            }`}
                          />
                        )}
                      </td>
                    ))}
                    {!isBlank && !showAsDocument && !effectiveReadOnly && (
                      <td className="p-1.5 text-center align-middle no-print">
                        {rows.length > 1 && (
                          <button
                            type="button"
                            onClick={() => onFieldChange(field.key, rows.filter((_, i) => i !== index))}
                            className="text-navy hover:opacity-70 cursor-pointer"
                            aria-label={tui('form.removeRow')}
                            title={tui('form.removeRow')}
                          >
                            <Trash2 className="w-3.5 h-3.5 text-navy" />
                          </button>
                        )}
                      </td>
                    )}
                  </tr>
                );
              })}
            </tbody>
          </table>
          {isCalcTable && !isBlank && (
            <div className="border-t border-slate-300 bg-slate-50/80 px-3 py-2 flex flex-wrap items-center justify-end gap-5 text-xs font-mono tabular-nums">
              <div className="text-slate-600">
                {tui('form.subtotal')}: <span className="font-semibold text-slate-900">{currency} {fmtMoney(subtotal)}</span>
              </div>
              {taxRate > 0 && (
                <div className="text-slate-600">
                  {tui('form.tax', {rate: taxRate})}: <span className="font-semibold text-slate-900">{currency} {fmtMoney(taxAmount)}</span>
                </div>
              )}
              <div className="text-navy font-bold text-[13px]">
                {tui('form.grandTotal')}: {currency} {fmtMoney(grandTotal)}
              </div>
            </div>
          )}
          {!isBlank && !effectiveReadOnly && (
            <div className="border-t border-slate-200 px-2.5 py-1.5 bg-slate-50 no-print">
              <button
                type="button"
                onClick={() =>
                  onFieldChange(field.key, [
                    ...rows,
                    {col0: '', col1: '', col2: '', col3: '', col4: ''},
                  ])
                }
                className="inline-flex items-center gap-1 px-2.5 py-1 rounded-md bg-navy text-xs font-semibold text-white hover:bg-navy-hover cursor-pointer"
              >
                <Plus className="w-3.5 h-3.5 text-white" />
                {tui('form.addLineItem')}
              </button>
            </div>
          )}
        </div>
      );
    }

    if (field.type === 'admission_register_table') {
      return (
        <div style={wrapperStyle}>
          <AdmissionRegisterLedger
            value={rawValue}
            isBlank={isBlank}
            readOnly={effectiveReadOnly}
            paperSize={activePaper}
            branding={branding}
            wardLabel={String(formData['ward_service'] ?? '').trim() || undefined}
            patients={patients}
            documents={documents}
            onChange={(nextRows) => onFieldChange(field.key, nextRows)}
            onFocusField={() => onFieldFocus?.(field.key)}
            onBlurField={() => onFieldFocus?.(null)}
          />
        </div>
      );
    }

    if (field.type === 'consultation_register_table') {
      return (
        <div style={wrapperStyle}>
          <ConsultationBookLedger
            value={rawValue}
            isBlank={isBlank}
            readOnly={effectiveReadOnly}
            paperSize={activePaper}
            branding={branding}
            wardLabel={String(formData['clinic_service'] ?? '').trim() || undefined}
            patients={patients}
            documents={documents}
            onChange={(nextRows) => onFieldChange(field.key, nextRows)}
            onFocusField={() => onFieldFocus?.(field.key)}
            onBlurField={() => onFieldFocus?.(null)}
          />
        </div>
      );
    }

    if (field.type === 'checklist_row') {
      const checked = !isBlank && Boolean(rawValue);
      if (showAsDocument) {
        return (
          <div
            className={`flex items-start gap-3 py-1.5 px-2.5 border-b border-slate-200 ${
              checked ? 'bg-[#F4F7FB]/55' : 'bg-transparent'
            }`}
          >
            <span
              className={`mt-0.5 inline-flex items-center justify-center w-4 h-4 rounded-[2px] border shrink-0 ${
                checked
                  ? 'border-navy bg-navy text-white'
                  : 'border-slate-400 bg-white text-transparent'
              }`}
            >
              <Check className="w-3 h-3 stroke-[3]" />
            </span>
            <span className={`text-[13px] leading-snug flex-1 ${checked ? 'font-medium text-navy' : 'text-slate-600'}`}>
              {renderBilingual(field.label)}
            </span>
            <span className={`text-[10.5px] font-mono whitespace-nowrap shrink-0 ${checked ? 'font-semibold text-navy' : 'text-slate-400'}`}>
              {checked ? tui('form.verified') : tui('form.unchecked')}
            </span>
          </div>
        );
      }
      return (
        <label className={`flex items-start gap-3 py-1.5 px-2.5 border rounded-md cursor-pointer transition-colors ${toneStyle.checkboxCardClass}`}>
          {isBlank ? (
            <span className="mt-0.5 inline-block w-4 h-4 border border-slate-500 rounded-[2px] shrink-0" />
          ) : (
            <input
              type="checkbox"
              checked={checked}
              disabled={readOnly}
              onChange={(e) => onFieldChange(field.key, e.target.checked)}
              className="mt-0.5 w-4 h-4 accent-navy shrink-0"
            />
          )}
          <span className={`text-[13px] leading-snug flex-1 ${fieldTone === 'critical' ? 'font-medium text-red-950' : fieldTone === 'warning' ? 'text-amber-950' : 'text-slate-800'}`}>
            {renderBilingual(field.label)}
          </span>
          <span className={`text-[10px] font-mono whitespace-nowrap shrink-0 ${checked ? 'font-semibold text-navy' : 'text-slate-400'}`}>
            {isBlank ? `[  ] ${tui('form.naLabel')}  ${tui('form.initLabel')}: ____` : checked ? tui('form.verified') : tui('form.pending')}
          </span>
        </label>
      );
    }

    if (field.type === 'checkbox') {
      const checked = !isBlank && Boolean(rawValue);
      if (showAsDocument) {
        return (
          <div className="flex items-start gap-2.5 py-1">
            <span
              className={`mt-0.5 inline-flex items-center justify-center w-4 h-4 rounded-[2px] border shrink-0 ${
                checked
                  ? 'border-navy bg-navy text-white'
                  : 'border-slate-400 bg-white text-transparent'
              }`}
            >
              <Check className="w-3 h-3 stroke-[3]" />
            </span>
            <span className={`text-[13px] leading-snug ${checked ? 'font-semibold text-navy' : 'text-slate-500'}`}>
              {renderBilingual(field.label)}
            </span>
          </div>
        );
      }
      return (
        <label className="flex items-start gap-2.5 py-1 cursor-pointer">
          {isBlank ? (
            <span className="mt-0.5 inline-block w-4 h-4 border border-slate-500 rounded-[2px] shrink-0" />
          ) : (
            <input
              type="checkbox"
              checked={checked}
              disabled={readOnly}
              onChange={(e) => onFieldChange(field.key, e.target.checked)}
              className="mt-0.5 w-4 h-4 accent-navy shrink-0"
            />
          )}
          <span className="text-[13px] text-slate-800 leading-snug">{renderBilingual(field.label)}</span>
        </label>
      );
    }

    if (field.type === 'radio') {
      if (showAsDocument) {
        return (
          <div className="flex flex-wrap gap-x-5 gap-y-1.5 pt-1 border-b border-slate-200 pb-2">
            {(field.options ?? []).map((opt) => {
              const selected = rawValue === opt;
              return (
                <span
                  key={opt}
                  className={`inline-flex items-center gap-1.5 text-[13px] ${
                    selected ? 'font-semibold text-navy' : 'text-slate-400'
                  }`}
                >
                  <span
                    className={`inline-flex items-center justify-center w-3.5 h-3.5 rounded-full border ${
                      selected ? 'border-navy bg-navy' : 'border-slate-300 bg-white'
                    }`}
                  >
                    {selected && <span className="w-1.5 h-1.5 rounded-full bg-white" />}
                  </span>
                  <span>{formatOpt(opt)}</span>
                </span>
              );
            })}
          </div>
        );
      }
      return (
        <div className="flex flex-wrap gap-x-5 gap-y-2 pt-1">
          {(field.options ?? []).map((opt) => {
            const selected = !isBlank && rawValue === opt;
            return (
              <label key={opt} className="inline-flex items-center gap-2 text-[13px] text-slate-800 cursor-pointer">
                {isBlank ? (
                  <span className="inline-block w-3.5 h-3.5 rounded-full border border-slate-500 shrink-0" />
                ) : (
                  <input
                    type="radio"
                    name={field.key}
                    checked={selected}
                    disabled={readOnly}
                    onChange={() => onFieldChange(field.key, opt)}
                    className="w-3.5 h-3.5 accent-navy"
                  />
                )}
                <span className={selected ? 'font-semibold text-navy' : ''}>{formatOpt(opt)}</span>
              </label>
            );
          })}
        </div>
      );
    }

    if (field.type === 'signature') {
      const isImageSig = typeof rawValue === 'string' && rawValue.startsWith('data:image/');
      return (
        <div className="border border-violet-200 rounded-md p-2.5 bg-violet-50/35">
          {isBlank ? (
            <div className="h-10 border-b border-slate-500" />
          ) : isImageSig ? (
            <div className="border-b border-slate-400 pb-1.5 flex items-end justify-between gap-2 min-h-[48px]">
              <img
                src={rawValue}
                alt={`${field.label} drawn signature`}
                className="max-h-14 max-w-[260px] object-contain object-left"
              />
              {!readOnly && !showAsDocument && (
                <div className="no-print flex items-center gap-1.5 shrink-0">
                  <button
                    type="button"
                    onClick={() => setSignatureFieldKey(field.key)}
                    className="inline-flex items-center gap-1 px-2 py-1 rounded-md bg-navy text-[10px] font-semibold text-white hover:bg-navy-hover cursor-pointer"
                  >
                    <PenTool className="w-3 h-3 text-white" />
                    {tui('form.redraw')}
                  </button>
                  <button
                    type="button"
                    onClick={() => onFieldChange(field.key, '')}
                    className="p-1 rounded-md bg-navy text-white hover:bg-navy-hover cursor-pointer"
                    aria-label={tui('form.clearSignature')}
                    title={tui('form.clearSignature')}
                  >
                    <Trash2 className="w-3 h-3 text-white" />
                  </button>
                </div>
              )}
            </div>
          ) : showAsDocument ? (
            <div className="border-b border-slate-400 pb-1.5 min-h-[40px] flex items-end justify-between gap-2">
              {String(rawValue ?? '').trim() ? (
                <span className="font-serif italic text-[17px] font-semibold text-navy tracking-wide">
                  {String(rawValue)}
                </span>
              ) : (
                <span className="text-xs italic text-slate-400">{tui('form.notSigned')}</span>
              )}
              {String(rawValue ?? '').trim() && (
                <span className="font-mono text-[9.5px] uppercase tracking-wider text-slate-500">
                  {tui('form.signedRecord')}
                </span>
              )}
            </div>
          ) : (
            <div className="space-y-2">
              <input
                type="text"
                value={String(rawValue ?? '')}
                disabled={readOnly}
                onFocus={() => onFieldFocus?.(field.key)}
                onBlur={() => onFieldFocus?.(null)}
                onChange={(e) => onFieldChange(field.key, e.target.value)}
                placeholder={tui('form.signaturePlaceholder')}
                className="w-full border-b border-slate-400 bg-transparent pb-1.5 text-[14px] italic font-medium text-navy focus:border-navy focus:outline-none"
              />
              {!readOnly && !showAsDocument && (
                <div className="no-print flex flex-wrap items-center gap-1.5">
                  <button
                    type="button"
                    onClick={() => setSignatureFieldKey(field.key)}
                    className="inline-flex items-center gap-1 px-2.5 py-1 rounded-md bg-navy text-[10px] font-semibold text-white hover:bg-navy-hover cursor-pointer"
                  >
                    <PenTool className="w-3 h-3 text-white" />
                    {tui('form.drawSignature')}
                  </button>
                  {profileSignatureUrl && (
                    <button
                      type="button"
                      onClick={() => onFieldChange(field.key, profileSignatureUrl)}
                      className="inline-flex items-center gap-1 px-2.5 py-1 rounded-md bg-navy text-[10px] font-semibold text-white hover:bg-navy-hover cursor-pointer"
                    >
                      <UserCheck className="w-3 h-3 text-white" />
                      {tui('form.useMySignature')}
                    </button>
                  )}
                </div>
              )}
            </div>
          )}
          <div className="mt-1.5 flex items-center justify-between text-[10px] text-slate-500">
            <span>{tui('form.signatureFooterLabel')}</span>
            <span>{tui('form.dateLabel')}: {isBlank ? '____ / ____ / ______' : new Date().toLocaleDateString(uiLocale)}</span>
          </div>
        </div>
      );
    }

    if (isBlank) {
      if (field.type === 'textarea') {
        const extra = getExtraLines(field.key);
        const lineCount = Math.max((field.rows ?? 3) + extra, 1);
        return (
          <div>
            <div className="space-y-4 pt-2">
              {Array.from({length: lineCount}).map((_, idx) => (
                <div key={idx} className="border-b border-slate-400 h-2" />
              ))}
            </div>
            {!readOnly && (
              <div className="no-print mt-2 flex items-center gap-2">
                <button
                  type="button"
                  onClick={() => adjustExtraLines(field.key, 1)}
                  className="inline-flex items-center gap-1 px-2 py-0.5 rounded-md bg-navy text-[10px] font-semibold text-white hover:bg-navy-hover cursor-pointer"
                >
                  <Plus className="w-3 h-3 text-white" />
                  {tui('form.addLine')}
                </button>
                {extra > 0 && (
                  <button
                    type="button"
                    onClick={() => adjustExtraLines(field.key, -1)}
                    className="inline-flex items-center gap-1 px-2 py-0.5 rounded-md bg-navy text-[10px] font-semibold text-white hover:bg-navy-hover cursor-pointer"
                  >
                    <Minus className="w-3 h-3 text-white" />
                    {tui('form.removeLine')}
                  </button>
                )}
              </div>
            )}
          </div>
        );
      }
      if (field.type === 'select' && field.options?.length) {
        return (
          <div className="text-[11px] text-slate-600 pt-1 leading-relaxed">
            {field.options.map((opt) => (
              <span key={opt} className="inline-flex items-center gap-1 mr-3 mb-1">
                <span className="inline-block w-3 h-3 border border-slate-500 rounded-[1px]" />
                <span>{formatOpt(opt)}</span>
              </span>
            ))}
          </div>
        );
      }
      return <div className="h-6 border-b border-slate-400 mt-1" />;
    }

    if (field.type === 'textarea') {
      if (showAsDocument) {
        const textVal = String(rawValue ?? '').trim();
        return (
          <div className={`border rounded-md px-3 py-2.5 text-[13.5px] leading-relaxed whitespace-pre-wrap break-words min-h-[2.75rem] ${resultOverride ?? toneStyle.docBoxClass}`}>
            {textVal || <span className="text-slate-400 italic">{tui('form.notRecorded')}</span>}
          </div>
        );
      }
      const extra = getExtraLines(field.key);
      const rowCount = Math.max((field.rows ?? 3) + extra, 1);
      return (
        <div>
          <div className="rounded-md" style={wrapperStyle}>
            <textarea
              rows={rowCount}
              value={String(rawValue ?? '')}
              disabled={effectiveReadOnly}
              onFocus={() => onFieldFocus?.(field.key)}
              onBlur={() => onFieldFocus?.(null)}
              onChange={(e) => onFieldChange(field.key, e.target.value)}
              placeholder={field.placeholder ? translateClinicalText(field.placeholder, activePrimaryLang) : ''}
              className={`${inputClass} resize-y leading-relaxed`}
            />
          </div>
          {!effectiveReadOnly && (
            <div className="no-print mt-1 flex items-center gap-2">
              <button
                type="button"
                onClick={() => adjustExtraLines(field.key, 1)}
                className="inline-flex items-center gap-1 px-2 py-0.5 rounded-md bg-navy text-[10px] font-semibold text-white hover:bg-navy-hover cursor-pointer"
              >
                <Plus className="w-3 h-3 text-white" />
                {tui('form.addLine')}
              </button>
              {extra > 0 && (
                <button
                  type="button"
                  onClick={() => adjustExtraLines(field.key, -1)}
                  className="inline-flex items-center gap-1 px-2 py-0.5 rounded-md bg-navy text-[10px] font-semibold text-white hover:bg-navy-hover cursor-pointer"
                >
                  <Minus className="w-3 h-3 text-white" />
                  {tui('form.removeLine')}
                </button>
              )}
            </div>
          )}
        </div>
      );
    }

    if (field.type === 'select') {
      if (showAsDocument) {
        const val = String(rawValue ?? '').trim();
        return (
          <div className={`border rounded-md px-2 py-1.5 text-[13.5px] min-h-[2rem] ${val && resultOverride ? resultOverride : toneStyle.docBoxClass}`}>
            {val ? (
              <span className="font-semibold">{val}</span>
            ) : (
              <span className="text-slate-400">—</span>
            )}
          </div>
        );
      }
      return (
        <div className="rounded-md" style={wrapperStyle}>
          <select
            value={String(rawValue ?? '')}
            disabled={effectiveReadOnly}
            onFocus={() => onFieldFocus?.(field.key)}
            onBlur={() => onFieldFocus?.(null)}
            onChange={(e) => onFieldChange(field.key, e.target.value)}
            className={inputClass}
          >
            <option value="">{tui('form.selectPlaceholder')}</option>
            {(field.options ?? []).map((opt) => (
              <option key={opt} value={opt}>
                {formatOpt(opt)}
              </option>
            ))}
          </select>
        </div>
      );
    }

    if (showAsDocument) {
      const strVal = String(rawValue ?? '').trim();
      const displayVal = field.type === 'date' ? formatFilledDate(strVal, activePrimaryLang) : strVal;
      const isMono = field.type === 'number' || field.type === 'date' || field.type === 'time';
      return (
        <div
          className={`border rounded-md px-2 py-1.5 text-[13.5px] min-h-[2rem] flex items-baseline justify-between gap-2 ${
            isMono ? 'font-mono tabular-nums' : ''
          } ${displayVal && resultOverride ? resultOverride : toneStyle.docBoxClass}`}
        >
          {displayVal ? (
            <span className="font-semibold break-words">{displayVal}</span>
          ) : (
            <span className="text-slate-400">—</span>
          )}
          {field.unit && displayVal && (
            <span className="text-[11px] font-mono opacity-75 shrink-0">{field.unit}</span>
          )}
        </div>
      );
    }

    return (
      <div className="relative rounded-md" style={wrapperStyle}>
        <input
          type={field.type === 'number' ? 'text' : field.type}
          value={String(rawValue ?? '')}
          disabled={effectiveReadOnly}
          onFocus={() => onFieldFocus?.(field.key)}
          onBlur={() => onFieldFocus?.(null)}
          onChange={(e) => onFieldChange(field.key, e.target.value)}
          placeholder={field.placeholder ? translateClinicalText(field.placeholder, activePrimaryLang) : ''}
          className={`${inputClass} ${field.unit ? 'pr-14' : ''} ${
            field.type === 'number' || field.type === 'date' || field.type === 'time'
              ? 'font-mono tabular-nums'
              : ''
          }`}
        />
        {field.unit && (
          <span className="pointer-events-none absolute right-2.5 top-1/2 -translate-y-1/2 text-[11px] font-mono text-slate-400">
            {field.unit}
          </span>
        )}
      </div>
    );
  };

  const hasWideRegister = template.schemaJson.sections.some((sec) =>
    sec.fields.some(
      (f) => f.type === 'admission_register_table' || f.type === 'consultation_register_table',
    ),
  );
  const isLongPaper = isLongBookPaper(activePaper);
  const effectiveOrientation: 'PORTRAIT' | 'LANDSCAPE' = isLongPaper
    ? 'LANDSCAPE'
    : template.orientation;
  const sheetMaxWidth = isLongPaper
    ? 'max-w-full'
    : activePaper === 'THERMAL_58'
      ? 'max-w-[280px]'
      : activePaper === 'THERMAL_80'
        ? 'max-w-[360px]'
        : isA6
          ? effectiveOrientation === 'LANDSCAPE'
            ? 'max-w-[540px]'
            : 'max-w-[420px]'
          : isA5
            ? effectiveOrientation === 'LANDSCAPE'
              ? 'max-w-[740px]'
              : 'max-w-[560px]'
            : effectiveOrientation === 'LANDSCAPE'
              ? hasWideRegister
                ? 'max-w-full'
                : 'max-w-[1060px]'
              : 'max-w-[820px]';

  const resolvedCertBorderId = resolveCertificateBorderId(
    template.code,
    template.title,
    typeof formData['__certBorderId'] === 'string' ? formData['__certBorderId'] : undefined,
    branding.defaultCertificateBorderId,
  );
  const resolvedCertBorderSpec = CERTIFICATE_BORDER_MAP.get(resolvedCertBorderId);

  return (
    <article
      dir={isRtlPrimary ? 'rtl' : 'ltr'}
      lang={activePrimaryLang}
      data-paper-size={activePaper}
      data-orientation={template.orientation}
      className={`print-sheet ${isCertificate ? 'print-sheet-cert' : ''} @container relative overflow-hidden print:overflow-visible mx-auto w-full bg-white border border-slate-200 text-slate-900 ${sheetMaxWidth} ${
        isThermal
          ? 'p-3 text-[11px]'
          : isCertificate
            ? isA5
              ? 'p-5 sm:p-7 text-[12px]'
              : 'p-5 sm:p-8 lg:p-10'
            : isA5
              ? 'p-4 sm:p-6 text-[12px]'
              : 'p-4 sm:p-7 lg:p-8'
      }`}
    >
      {/* Multi-layered Certificate Security Waves, 24 Bespoke ISO 216 Borders, Rosettes & Microprint */}
      {isCertificate && (
        <CertificateSecurityOverlay
          borderId={resolvedCertBorderId}
          primaryColor={primaryColor}
          accentColor={accentColor}
          hospitalName={branding.hospitalName}
          verificationCode={verificationCode}
          isA5={isA5}
          orientation={effectiveOrientation}
        />
      )}

      {/* Centered Hospital Watermark Seal */}
      {branding.watermarkEnabled && watermarkSrc && (
        <div
          aria-hidden="true"
          className="print-watermark pointer-events-none absolute inset-0 flex items-center justify-center z-0 select-none"
        >
          <img
            src={watermarkSrc}
            alt=""
            className={`object-contain rounded-full ${isA5 ? 'w-[220px] h-[220px] @sm:w-[240px] @sm:h-[240px]' : 'w-[240px] h-[240px] @md:w-[360px] @md:h-[360px]'}`}
            style={{opacity: watermarkOpacity}}
          />
        </div>
      )}

      {/* Diagonal Lifecycle Watermark Stamp (VOID / ADDENDUM) */}
      {(doc?.status === 'VOID' || Boolean(doc?.parentUid)) && (
        <div
          aria-hidden="true"
          className="pointer-events-none select-none absolute inset-0 print:fixed print:inset-0 z-20 flex flex-col items-center justify-center overflow-hidden"
        >
          <div
            className={`-rotate-[32deg] border-[5px] px-8 py-2.5 text-center ${
              doc?.status === 'VOID'
                ? 'border-red-700/25 text-red-700/20'
                : 'border-navy/20 text-navy/15'
            }`}
          >
            <div className={`font-black tracking-[0.2em] ${isA5 ? 'text-5xl' : 'text-7xl'}`}>
              {doc?.status === 'VOID' ? tui('form.voidWatermark') : tui('form.addendumWatermark')}
            </div>
            <div className="font-mono text-xs font-bold tracking-widest mt-1 uppercase">
              {doc?.status === 'VOID'
                ? `${tui('form.invalidated')}${doc.voidedByName ? ` · ${doc.voidedByName}` : ''}`
                : `${tui('form.amends')} ${doc?.parentUid ?? ''}`}
            </div>
          </div>
        </div>
      )}

      {/* Optional Printable Copy Label Badge */}
      {copyLabel && copyLabel.trim() && (
        <div
          className={`pointer-events-none select-none absolute top-2.5 right-3 z-20 rounded border px-2.5 py-0.5 font-mono text-[10px] font-bold uppercase tracking-widest ${
            copyLabel.toUpperCase().includes('CONFIDENTIAL')
              ? 'border-red-700 bg-red-50 text-red-800'
              : 'border-navy bg-slate-100 text-navy'
          }`}
        >
          {copyLabel.trim().toUpperCase()}
        </div>
      )}

      {/* Foreground Sheet Content */}
      <div className="relative z-10">
        {/* Compact Single-Line Institutional Strip for Official Framed Landscape Registers */}
        {hasWideRegister ? (
          <header
            className="pb-2.5 mb-1 border-b border-slate-300 flex flex-wrap items-center justify-between gap-3"
          >
            <div className="flex items-center gap-2.5 min-w-0">
              <HospitalSeal size={34} src={logoSrc} alt={`${branding.hospitalName} seal`} />
              <div className="min-w-0">
                <div
                  className="text-xs font-bold uppercase tracking-wider truncate"
                  style={{color: primaryColor}}
                >
                  {branding.hospitalName}
                </div>
                <div className="text-[10px] font-mono text-slate-500">
                  <span dir="ltr">{template.code}</span> · <span dir="ltr">{formatPaperDimensionsLabel(activePaper, effectiveOrientation)}</span> · {tui('form.templateVer', {v: template.currentVersion})}
                  {isBlank ? ` · ${tui('form.blankPrintCopy')}` : ''}
                </div>
              </div>
            </div>
            <div className="flex items-center gap-2 shrink-0">
              <div className="text-end">
                <div className="text-[9px] font-semibold uppercase tracking-wide text-slate-500">
                  {tui('form.verifyRecord')}
                </div>
                <div dir="ltr" className="text-[10px] font-mono font-semibold" style={{color: primaryColor}}>
                  {verificationCode}
                </div>
              </div>
              <ClinicalQrCode value={verifyUrl} size={40} onClick={onOpenQrModal} />
            </div>
          </header>
        ) : branding.headerLayout === 'CENTERED' ? (
          <header
            className={`${isA5 ? 'pb-3.5' : 'pb-4.5'} border-b-2 space-y-3`}
            style={{borderColor: primaryColor}}
          >
            {/* Tier 1: Centered Institutional Crest & Contacts */}
            <div className="text-center space-y-1">
              <div className="flex justify-center">
                <HospitalSeal size={isA5 ? 46 : 62} src={logoSrc} alt={`${branding.hospitalName} seal`} />
              </div>
              <div
                className={`font-bold tracking-wider uppercase pt-1 break-words ${isA5 ? 'text-[11px]' : 'text-xs @sm:text-sm'}`}
                style={{color: primaryColor}}
              >
                {branding.hospitalName}
              </div>
              {branding.tagline && (
                <div className={`text-slate-500 ${isA5 ? 'text-[9.5px]' : 'text-[11px]'}`}>
                  {branding.tagline}
                </div>
              )}
              {(branding.address || contactLine || authLine) && (
                <div className={`text-slate-600 pt-1 space-y-0.5 leading-snug break-words ${isA5 ? 'text-[9px]' : 'text-[10px]'}`}>
                  {branding.address && <div>{branding.address}</div>}
                  {contactLine && <div>{contactLine}</div>}
                  {authLine && (
                    <div className="font-mono font-semibold" style={{color: primaryColor}}>
                      {authLine}
                    </div>
                  )}
                </div>
              )}
            </div>

            {/* Tier 2: Full-Width Form Title Band + QR */}
            <div className="pt-3 border-t border-slate-200 flex flex-col @md:flex-row @md:items-center print:flex-row print:items-center justify-between gap-3">
              <div className="min-w-0 flex-1">
                <div className="flex items-start gap-2.5">
                  <DocumentTypeIcon
                    type={template.documentType}
                    className={isA5 ? 'w-4 h-4 text-navy shrink-0 mt-1' : 'w-5 h-5 text-navy shrink-0 mt-1'}
                  />
                  <div className="min-w-0 flex-1">
                    <h1
                      className={`font-bold leading-snug break-words ${
                        isA5 ? 'text-[15px] @sm:text-[17px]' : 'text-lg @sm:text-xl @md:text-[22px]'
                      }`}
                      style={{color: primaryColor}}
                    >
                      {renderBilingual(template.title)}
                    </h1>
                    <p className={`text-slate-600 mt-0.5 ${isA5 ? 'text-[10px]' : 'text-xs'}`}>
                      {template.schemaJson.hospitalBanner
                        ? translateClinicalText(template.schemaJson.hospitalBanner, activePrimaryLang)
                        : `${docTypeLabel} · ${tui('form.officialClinicalRecord')}`}
                    </p>
                  </div>
                </div>
                {metaLine}
              </div>

              <div className="flex items-center gap-2.5 shrink-0 pt-2 border-t border-slate-100 @md:pt-0 @md:border-t-0 @md:ps-3 @md:border-s @md:border-slate-200 print:pt-0 print:border-t-0 print:ps-3 print:border-s">
                <div className="text-start @md:text-end print:text-end">
                  <div className="text-[9.5px] font-semibold text-slate-500 uppercase tracking-wide">
                    {tui('form.scanToVerify')}
                  </div>
                  <div
                    dir="ltr"
                    className="text-[10px] font-mono font-semibold tabular-nums"
                    style={{color: primaryColor}}
                  >
                    {verificationCode}
                  </div>
                </div>
                <ClinicalQrCode value={verifyUrl} size={isA5 ? 48 : 58} onClick={onOpenQrModal} />
              </div>
            </div>
          </header>
        ) : branding.headerLayout === 'MINIMAL' ? (
          <header
            className={`${isA5 ? 'pb-3' : 'pb-4'} border-b-2 space-y-2.5`}
            style={{borderColor: primaryColor}}
          >
            {/* Tier 1: Compact Letterhead Row + QR */}
            <div className="flex flex-col @sm:flex-row print:flex-row @sm:items-center print:items-center justify-between gap-3">
              <div className="flex items-center gap-2.5 min-w-0 flex-1">
                <HospitalSeal size={isA5 ? 34 : 42} src={logoSrc} alt={`${branding.hospitalName} seal`} />
                <div className="min-w-0 flex-1">
                  <div
                    className={`font-bold uppercase tracking-wide break-words ${isA5 ? 'text-[10.5px]' : 'text-xs'}`}
                    style={{color: primaryColor}}
                  >
                    {branding.hospitalName}
                  </div>
                  {branding.address && (
                    <div className={`text-slate-600 leading-snug break-words ${isA5 ? 'text-[8.5px]' : 'text-[9.5px]'}`}>
                      {branding.address}
                    </div>
                  )}
                  {contactLine && (
                    <div className={`text-slate-500 leading-snug break-words ${isA5 ? 'text-[8.5px]' : 'text-[9.5px]'}`}>
                      {contactLine}
                    </div>
                  )}
                  {authLine && (
                    <div
                      className={`font-mono font-semibold leading-snug break-words ${isA5 ? 'text-[8.5px]' : 'text-[9.5px]'}`}
                      style={{color: primaryColor}}
                    >
                      {authLine}
                    </div>
                  )}
                </div>
              </div>
              <div className="flex items-center gap-2 shrink-0">
                <div className="text-start @sm:text-end print:text-end">
                  <div className="text-[9px] font-semibold text-slate-500 uppercase tracking-wide">{tui('form.verify')}</div>
                  <div dir="ltr" className="text-[9.5px] font-mono font-semibold tabular-nums" style={{color: primaryColor}}>
                    {verificationCode}
                  </div>
                </div>
                <ClinicalQrCode value={verifyUrl} size={isA5 ? 46 : 54} onClick={onOpenQrModal} />
              </div>
            </div>

            {/* Tier 2: Full-Width Form Title Band */}
            <div className="pt-2.5 border-t border-slate-200">
              <div className="flex items-start gap-2.5">
                <DocumentTypeIcon
                  type={template.documentType}
                  className={isA5 ? 'w-4 h-4 text-navy shrink-0 mt-1' : 'w-5 h-5 text-navy shrink-0 mt-1'}
                />
                <h1
                  className={`font-bold leading-snug break-words flex-1 min-w-0 ${
                    isA5 ? 'text-[15px]' : 'text-base @sm:text-lg @md:text-xl'
                  }`}
                  style={{color: primaryColor}}
                >
                  {renderBilingual(template.title)}
                </h1>
              </div>
              {metaLine}
            </div>
          </header>
        ) : (
          <header
            className={`${isA5 ? 'pb-3.5' : 'pb-4.5'} border-b-2 space-y-3`}
            style={{borderColor: primaryColor}}
          >
            {/* Tier 1: Hospital Crest & Contact Block on Left, QR Verification Block on Right */}
            <div className="flex flex-col @sm:flex-row print:flex-row @sm:items-start print:items-start justify-between gap-4">
              <div className="flex items-start gap-3 min-w-0 flex-1">
                <HospitalSeal size={isA5 ? 44 : 58} src={logoSrc} alt={`${branding.hospitalName} seal`} />
                <div className="min-w-0 flex-1">
                  <div
                    className={`font-bold tracking-wider uppercase break-words ${isA5 ? 'text-[11px]' : 'text-xs @sm:text-sm'}`}
                    style={{color: primaryColor}}
                  >
                    {branding.hospitalName}
                  </div>
                  {branding.tagline && (
                    <div className={`text-slate-500 ${isA5 ? 'text-[9px]' : 'text-[11px]'}`}>
                      {branding.tagline}
                    </div>
                  )}
                  {(branding.address || contactLine || authLine) && (
                    <div className={`mt-1 text-slate-600 leading-snug space-y-0.5 break-words ${isA5 ? 'text-[9px]' : 'text-[10px]'}`}>
                      {branding.address && <div>{branding.address}</div>}
                      {contactLine && <div>{contactLine}</div>}
                      {authLine && (
                        <div className="font-mono font-semibold" style={{color: primaryColor}}>
                          {authLine}
                        </div>
                      )}
                    </div>
                  )}
                </div>
              </div>

              <div className="flex @sm:flex-col print:flex-col items-center @sm:items-end print:items-end gap-2 shrink-0 pt-2 border-t border-slate-100 @sm:pt-0 @sm:border-t-0 print:pt-0 print:border-t-0">
                <ClinicalQrCode value={verifyUrl} size={isA5 ? 52 : 66} onClick={onOpenQrModal} />
                <div className="text-start @sm:text-end print:text-end">
                  <div className="text-[9.5px] font-semibold text-slate-500 uppercase tracking-wide">
                    {tui('form.scanToVerify')}
                  </div>
                  <div
                    dir="ltr"
                    className="text-[10px] font-mono font-semibold tabular-nums"
                    style={{color: primaryColor}}
                  >
                    {verificationCode}
                  </div>
                </div>
              </div>
            </div>

            {/* Tier 2: Full-Width Form Title Band (never squeezed between logo and QR) */}
            <div className="pt-3 border-t border-slate-200">
              <div className="flex items-start gap-2.5">
                <DocumentTypeIcon
                  type={template.documentType}
                  className={isA5 ? 'w-4 h-4 text-navy shrink-0 mt-1' : 'w-5 h-5 text-navy shrink-0 mt-1'}
                />
                <div className="min-w-0 flex-1">
                  <h1
                    className={`font-bold leading-snug break-words ${
                      isA5 ? 'text-[15px] @sm:text-[17px]' : 'text-lg @sm:text-xl @md:text-[22px]'
                    }`}
                    style={{color: primaryColor}}
                  >
                    {renderBilingual(template.title)}
                  </h1>
                  <p className={`text-slate-600 mt-0.5 ${isA5 ? 'text-[10px]' : 'text-xs'}`}>
                    {template.schemaJson.hospitalBanner
                      ? translateClinicalText(template.schemaJson.hospitalBanner, activePrimaryLang)
                      : `${docTypeLabel} · ${tui('form.officialClinicalRecord')}`}
                  </p>
                </div>
              </div>
              {metaLine}
            </div>
          </header>
        )}

        {/* Semantic Clinical Color Legend (hidden in print & certificates) */}
        {!isCertificate && !hasWideRegister && !isBlank && (
          <div className="no-print mt-4 flex flex-wrap items-center gap-x-3.5 gap-y-1.5 px-3 py-2 rounded-md border border-slate-200 bg-slate-50/75 text-[10.5px] font-medium text-slate-600">
            {COLOR_LEGEND_ITEMS.map((item) => (
              <span key={item.tone} className="inline-flex items-center gap-1.5 whitespace-nowrap">
                <span className={`w-2.5 h-2.5 rounded-[2px] ${item.swatchClass} shrink-0`} aria-hidden="true" />
                <span>{translateClinicalText(item.fallback, activePrimaryLang)}</span>
              </span>
            ))}
          </div>
        )}

        {/* Form Sections */}
        <div className={isA5 ? 'mt-4 space-y-4' : 'mt-5 space-y-6'}>
          {template.schemaJson.sections.map((section, sIdx) => {
            const sectionCustomFields = customFields.filter((f) => f.sectionId === section.id);
            const combinedFields: Array<TemplateField & {isCustom?: boolean}> = [
              ...section.fields,
              ...sectionCustomFields.map((f) => ({...f, isCustom: true})),
            ];
            const isBuilderOpen = addingInSectionId === section.id;

            const isMinsanteCover = hasWideRegister && section.id === 'cover_identification';
            const isConsultCover = section.id === 'consultation_book_cover';
            const isRegisterLedgerSection =
              hasWideRegister &&
              (section.id === 'unified_24col_register' || section.id === 'unified_consultation_book');

            const sectionTone = getSemanticSectionTone(section.title);
            const sectionStyle = TONE_STYLES[sectionTone];

            return (
              <section
                key={section.id}
                className={isRegisterLedgerSection ? 'print-page-break' : 'print-section'}
              >
                {!isMinsanteCover && !isConsultCover && (
                  <div className={`flex flex-col @sm:flex-row print:flex-row @sm:items-center print:items-center justify-between gap-1 @sm:gap-4 mb-2.5 ${sectionStyle.sectionBarClass}`}>
                    <div className="flex flex-wrap items-center gap-2 min-w-0">
                      <h2
                        className={`font-bold leading-snug ${isA5 ? 'text-[11.5px]' : 'text-[13px]'} ${sectionStyle.sectionTitleClass}`}
                        style={sectionTone === 'neutral' ? {color: primaryColor} : undefined}
                      >
                        {sIdx + 1}. {renderBilingual(section.title, true)}
                      </h2>
                      {sectionTone !== 'neutral' && sectionStyle.label && (
                        <span className={`px-1.5 py-0.5 rounded-[3px] text-[9.5px] font-bold uppercase tracking-wide whitespace-nowrap ${sectionStyle.tagClass}`}>
                          {sectionStyle.label}
                        </span>
                      )}
                    </div>
                    {section.description && (
                      <span className={`text-slate-600 ${isA5 ? 'text-[9.5px]' : 'text-[11px]'}`}>
                        {renderBilingual(section.description)}
                      </span>
                    )}
                  </div>
                )}

                {isMinsanteCover ? (
                  <MinsanteCoverSheet
                    formData={formData}
                    branding={branding}
                    isBlank={isBlank}
                    readOnly={readOnly}
                    onFieldChange={onFieldChange}
                    primaryLang={activePrimaryLang}
                    secondaryLang={activeSecondaryLang}
                  />
                ) : isConsultCover ? (
                  <ConsultationCoverSheet
                    formData={formData}
                    branding={branding}
                    isBlank={isBlank}
                    readOnly={readOnly}
                    onFieldChange={onFieldChange}
                    primaryLang={activePrimaryLang}
                    secondaryLang={activeSecondaryLang}
                  />
                ) : (
                <div className={`grid ${isA5 ? 'gap-x-3 gap-y-2.5' : 'gap-x-4 gap-y-3.5'} ${getGridColsClass(section.columns, compactGridMode)}`}>
                  {combinedFields.map((field) => {
                    const focusMember = remoteFocusByField.get(field.key);
                    const hideStandaloneLabel =
                      field.type === 'checkbox' || field.type === 'checklist_row';
                    const fTone = getSemanticFieldTone(section.title, field);
                    const fStyle = TONE_STYLES[fTone];
                    const fResultFlag = !isBlank
                      ? detectResultFlagTone(formData[field.key], `${field.key} ${field.label}`)
                      : null;

                    return (
                      <div key={field.key} className={`${getColSpanClass(field.span, compactGridMode, section.columns)} min-w-0`}>
                        {!hideStandaloneLabel && (
                          <div className="flex items-center justify-between gap-2 mb-1">
                            <label className={`font-semibold leading-tight flex flex-wrap items-center gap-1.5 ${isA5 ? 'text-[10px]' : 'text-[11px]'} ${fResultFlag === 'abnormal' ? 'text-red-800' : fTone === 'critical' ? 'text-red-900' : fStyle.fieldLabelClass}`}>
                              <span>
                                {renderBilingual(field.label)}
                                {field.required && <span className="text-red-700 ml-0.5">*</span>}
                              </span>
                              {fResultFlag === 'abnormal' && (
                                <span className="text-[9px] font-bold uppercase tracking-wide text-red-700 bg-red-100 border border-red-200 px-1 rounded-[2px]">
                                  Abnormal
                                </span>
                              )}
                              {fResultFlag === 'normal' && (
                                <span className="text-[9px] font-bold uppercase tracking-wide text-emerald-700 bg-emerald-100 border border-emerald-200 px-1 rounded-[2px]">
                                  Normal
                                </span>
                              )}
                              {fResultFlag === 'pending' && (
                                <span className="text-[9px] font-bold uppercase tracking-wide text-amber-800 bg-amber-100 border border-amber-200 px-1 rounded-[2px]">
                                  Pending
                                </span>
                              )}
                              {field.isCustom && (
                                <span className="no-print text-[9px] font-mono uppercase text-navy/70">
                                  {tui('form.customBadge')}
                                </span>
                              )}
                            </label>
                            <div className="flex items-center gap-1.5 shrink-0">
                              {focusMember && (
                                <span
                                  className="inline-flex items-center gap-1 text-[10px] font-medium px-1.5 py-0.5 rounded-md text-white whitespace-nowrap shrink-0 no-print"
                                  style={{backgroundColor: focusMember.color}}
                                  title={tui('form.lockedWhileEditing', {name: focusMember.name})}
                                >
                                  <Lock className="w-2.5 h-2.5 text-white" />
                                  {tui('form.editingLock', {name: focusMember.name})}
                                </span>
                              )}
                              {field.isCustom && !readOnly && (
                                <button
                                  type="button"
                                  onClick={() => removeCustomField(field.key)}
                                  title={tui('form.removeCustomField')}
                                  aria-label={tui('form.removeItem', {label: field.label})}
                                  className="no-print p-0.5 text-navy hover:opacity-70 cursor-pointer"
                                >
                                  <Trash2 className="w-3 h-3 text-navy" />
                                </button>
                              )}
                            </div>
                          </div>
                        )}
                        <div className="flex items-start gap-2">
                          <div className="flex-1 min-w-0">{renderField(field, section.title)}</div>
                          {hideStandaloneLabel && field.isCustom && !readOnly && (
                            <button
                              type="button"
                              onClick={() => removeCustomField(field.key)}
                              title={tui('form.removeCustomCheckbox')}
                              aria-label={tui('form.removeItem', {label: field.label})}
                              className="no-print p-1 text-navy hover:opacity-70 cursor-pointer shrink-0"
                            >
                              <Trash2 className="w-3 h-3 text-navy" />
                            </button>
                          )}
                        </div>
                        {field.helperText && (
                          <p className="mt-1 text-[10px] text-slate-500 leading-snug">
                            {translateClinicalText(field.helperText, activePrimaryLang)}
                          </p>
                        )}
                      </div>
                    );
                  })}
                </div>
                )}

                {/* Per-Section Inline Controls: Add Line / Add Custom Field */}
                {!readOnly && !showAsDocument && (
                  <div className="no-print mt-3 pt-2 border-t border-dashed border-slate-200">
                    {isBuilderOpen ? (
                      <div className="p-3 rounded-md bg-slate-50 border border-slate-200 space-y-2.5">
                        <div className="text-[11px] font-bold text-navy">
                          {tui('form.addCustomFieldTitle', {n: sIdx + 1})}
                        </div>
                        <div className="grid grid-cols-1 @sm:grid-cols-2 @md:grid-cols-4 gap-2">
                          <div className="@sm:col-span-2">
                            <label className="block text-[10px] font-semibold text-slate-600 mb-0.5">
                              {tui('form.fieldLabel')}
                            </label>
                            <input
                              type="text"
                              value={newFieldLabel}
                              onChange={(e) => setNewFieldLabel(e.target.value)}
                              placeholder={tui('form.fieldLabelPlaceholder')}
                              className="w-full rounded-md border border-slate-300 bg-white px-2.5 py-1.5 text-xs focus:border-navy focus:outline-none"
                            />
                          </div>
                          <div>
                            <label className="block text-[10px] font-semibold text-slate-600 mb-0.5">
                              {tui('form.fieldType')}
                            </label>
                            <select
                              value={newFieldType}
                              onChange={(e) => setNewFieldType(e.target.value as FieldType)}
                              className="w-full rounded-md border border-slate-300 bg-white px-2 py-1.5 text-xs focus:border-navy focus:outline-none"
                            >
                              <option value="text">{tui('form.typeText')}</option>
                              <option value="textarea">{tui('form.typeTextarea')}</option>
                              <option value="date">{tui('form.typeDate')}</option>
                              <option value="time">{tui('form.typeTime')}</option>
                              <option value="number">{tui('form.typeNumber')}</option>
                              <option value="checkbox">{tui('form.typeCheckbox')}</option>
                              <option value="select">{tui('form.typeSelect')}</option>
                              <option value="signature">{tui('form.typeSignature')}</option>
                            </select>
                          </div>
                          {newFieldType === 'textarea' ? (
                            <div>
                              <label className="block text-[10px] font-semibold text-slate-600 mb-0.5">
                                {tui('form.numLines')}
                              </label>
                              <input
                                type="number"
                                min={1}
                                max={16}
                                value={newFieldRows}
                                onChange={(e) => setNewFieldRows(Number(e.target.value) || 2)}
                                className="w-full rounded-md border border-slate-300 bg-white px-2.5 py-1.5 text-xs font-mono focus:border-navy focus:outline-none"
                              />
                            </div>
                          ) : newFieldType !== 'signature' ? (
                            <div>
                              <label className="block text-[10px] font-semibold text-slate-600 mb-0.5">
                                {tui('form.fieldWidth')}
                              </label>
                              <select
                                value={String(newFieldSpan)}
                                onChange={(e) => setNewFieldSpan(Number(e.target.value) === 2 ? 2 : 4)}
                                className="w-full rounded-md border border-slate-300 bg-white px-2 py-1.5 text-xs focus:border-navy focus:outline-none"
                              >
                                <option value="4">{tui('form.fullWidth')}</option>
                                <option value="2">{tui('form.halfWidth')}</option>
                              </select>
                            </div>
                          ) : null}
                        </div>

                        {newFieldType === 'number' && (
                          <div className="max-w-[200px]">
                            <label className="block text-[10px] font-semibold text-slate-600 mb-0.5">
                              {tui('form.unitOptional')}
                            </label>
                            <input
                              type="text"
                              value={newFieldUnit}
                              onChange={(e) => setNewFieldUnit(e.target.value)}
                              placeholder={tui('form.unitPlaceholder')}
                              className="w-full rounded-md border border-slate-300 bg-white px-2.5 py-1.5 text-xs focus:border-navy focus:outline-none"
                            />
                          </div>
                        )}

                        {newFieldType === 'select' && (
                          <div>
                            <label className="block text-[10px] font-semibold text-slate-600 mb-0.5">
                              {tui('form.optionsComma')}
                            </label>
                            <input
                              type="text"
                              value={newFieldOptions}
                              onChange={(e) => setNewFieldOptions(e.target.value)}
                              placeholder={tui('form.optionsPlaceholder')}
                              className="w-full rounded-md border border-slate-300 bg-white px-2.5 py-1.5 text-xs focus:border-navy focus:outline-none"
                            />
                          </div>
                        )}

                        <div className="flex flex-wrap items-center gap-2 pt-1">
                          <button
                            type="button"
                            disabled={!newFieldLabel.trim()}
                            onClick={() => submitCustomField(section.id)}
                            className="inline-flex items-center gap-1 px-3 py-1.5 rounded-md bg-navy text-xs font-semibold text-white hover:bg-navy-hover disabled:opacity-40 cursor-pointer"
                          >
                            <Plus className="w-3.5 h-3.5 text-white" />
                            {tui('form.addToForm')}
                          </button>
                          <button
                            type="button"
                            onClick={resetBuilder}
                            className="px-3 py-1.5 rounded-md bg-navy text-xs font-semibold text-white hover:bg-navy-hover cursor-pointer"
                          >
                            {tui('form.cancel')}
                          </button>
                        </div>
                      </div>
                    ) : (
                      <div className="flex flex-wrap items-center gap-2">
                        <button
                          type="button"
                          onClick={() => addQuickLineField(section.id, 2, tui('form.additionalNotesLines'))}
                          className="inline-flex items-center gap-1 px-2.5 py-1 rounded-md bg-navy text-[11px] font-semibold text-white hover:bg-navy-hover cursor-pointer"
                        >
                          <Plus className="w-3 h-3 text-white" />
                          {tui('form.addBlankLines')}
                        </button>
                        <button
                          type="button"
                          onClick={() => {
                            setAddingInSectionId(section.id);
                            setNewFieldLabel('');
                          }}
                          className="inline-flex items-center gap-1 px-2.5 py-1 rounded-md bg-navy text-[11px] font-semibold text-white hover:bg-navy-hover cursor-pointer"
                        >
                          <Plus className="w-3 h-3 text-white" />
                          {tui('form.addField')}
                        </button>
                      </div>
                    )}
                  </div>
                )}
              </section>
            );
          })}
        </div>

        {/* Unmatched Custom Fields Fallback (if template sections change) */}
        {customFields.some(
          (cf) => !template.schemaJson.sections.some((s) => s.id === cf.sectionId),
        ) && (
          <section className="print-section mt-5">
            <h2
              className={`font-bold border-b border-slate-300 pb-1.5 mb-2.5 ${isA5 ? 'text-[11.5px]' : 'text-[13px]'}`}
              style={{color: primaryColor}}
            >
              {tui('form.additionalClinicalFields')}
            </h2>
            <div className={`grid ${isA5 ? 'gap-x-3 gap-y-2.5' : 'gap-x-4 gap-y-3.5'} ${getGridColsClass(4, compactGridMode)}`}>
              {customFields
                .filter((cf) => !template.schemaJson.sections.some((s) => s.id === cf.sectionId))
                .map((field) => (
                  <div key={field.key} className={`${getColSpanClass(field.span, compactGridMode, 4)} min-w-0`}>
                    <div className="flex items-center justify-between gap-2 mb-1">
                      <label className={`font-semibold text-slate-700 leading-tight ${isA5 ? 'text-[10px]' : 'text-[11px]'}`}>
                        {renderBilingual(field.label)}
                      </label>
                      {!readOnly && (
                        <button
                          type="button"
                          onClick={() => removeCustomField(field.key)}
                          className="no-print p-0.5 text-navy hover:opacity-70 cursor-pointer"
                          aria-label={tui('form.removeItem', {label: field.label})}
                        >
                          <Trash2 className="w-3 h-3 text-navy" />
                        </button>
                      )}
                    </div>
                    {renderField(field)}
                  </div>
                ))}
            </div>
          </section>
        )}

        {/* Institutional Authorization Signature & Stamp Block */}
        {hasOfficialAuthBlock && (
          <section className={`print-section ${isA5 ? 'mt-5 pt-3' : 'mt-7 pt-4'} border-t border-slate-200 flex flex-wrap items-end justify-between gap-6`}>
            <div className="min-w-[200px]">
              <div className={`text-[9.5px] font-semibold uppercase tracking-wide text-slate-500 ${isA5 ? 'mb-1' : 'mb-1.5'}`}>
                {tui('form.authorizedSignatory')}
              </div>
              {branding.signatureDataUrl ? (
                <img
                  src={branding.signatureDataUrl}
                  alt={tui('form.authorizedSignatory')}
                  className={`${isA5 ? 'h-10' : 'h-12'} w-auto max-w-[220px] object-contain object-left`}
                />
              ) : (
                <div className="h-8 border-b border-slate-400 w-48" />
              )}
              <div className="mt-1 border-t border-slate-400 pt-1">
                {branding.signatureName && (
                  <div className={`${isA5 ? 'text-[10px]' : 'text-xs'} font-bold`} style={{color: primaryColor}}>
                    {branding.signatureName}
                  </div>
                )}
                {branding.signatureTitle && (
                  <div className="text-[9.5px] text-slate-600">{branding.signatureTitle}</div>
                )}
                {branding.authorizationNumber && (
                  <div className="text-[9px] font-mono text-slate-500 mt-0.5">
                    {tui('form.authNo')}: <span dir="ltr">{branding.authorizationNumber}</span>
                  </div>
                )}
              </div>
            </div>

            {branding.stampDataUrl && (
              <div className="shrink-0 text-center">
                <img
                  src={branding.stampDataUrl}
                  alt={tui('form.officialStamp')}
                  className={`${isA5 ? 'h-16 w-16' : 'h-20 w-20'} object-contain mx-auto`}
                />
                <div className="text-[8.5px] font-mono uppercase tracking-wider text-slate-500 mt-1">
                  {tui('form.officialStamp')}
                </div>
              </div>
            )}
          </section>
        )}

        {/* Certificate Security Verification Strip & Engraved Certified Seal */}
        {isCertificate && (
          <CertificateSecurityStrip
            primaryColor={primaryColor}
            accentColor={accentColor}
            verificationCode={verificationCode}
            templateCode={template.code}
            contentHash={doc?.contentHash}
            isA5={isA5}
            borderSpec={resolvedCertBorderSpec}
          />
        )}

        {/* Verification & Governance Footer */}
        <footer
          className={`${isA5 ? 'mt-5 pt-3 text-[9px]' : 'mt-8 pt-4 text-[10px]'} border-t border-slate-300 space-y-2.5 text-slate-500`}
        >
          <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-3">
            <div className="space-y-0.5 max-w-lg">
              {template.schemaJson.footerNote && (
                <p className="text-slate-600 font-medium">{translateClinicalText(template.schemaJson.footerNote, activePrimaryLang)}</p>
              )}
              {branding.footerDisclaimer && (
                <p className="text-slate-500">{branding.footerDisclaimer}</p>
              )}
              <p className="font-mono tabular-nums">
                {tui('form.ref')}: <span dir="ltr">{doc?.uid ?? tui('dash.masterTemplates')}</span> · {tui('form.verification')}: <span dir="ltr">{verificationCode}</span> · {tui('form.paper')}: <span dir="ltr">{activePaper}</span> · {tui('form.retainYears', {n: template.retentionYears})}
              </p>
              {authLine && (
                <p className="font-mono text-slate-500">{authLine}</p>
              )}
              {doc?.contentHash && (
                <p dir="ltr" className="font-mono text-[8.5px] text-slate-400 break-all">
                  SHA-256: {doc.contentHash}
                </p>
              )}
            </div>
            <div className="sm:text-end font-mono tabular-nums shrink-0 space-y-0.5">
              {doc?.cosignedByName && (
                <p className="font-semibold" style={{color: accentColor}}>
                  {tui('form.cosigned')}: {doc.cosignedByName}
                </p>
              )}
              <p>
                {tui('form.printed')}: {new Date().toLocaleDateString(uiLocale)} {new Date().toLocaleTimeString(uiLocale, {hour: '2-digit', minute: '2-digit'})}
              </p>
              <p>{branding.hospitalName}</p>
            </div>
          </div>

          {/* Permanent Platform Attribution */}
          <div className="pt-2 border-t border-slate-200 flex items-center justify-between gap-2 text-[9px] text-slate-500">
            <span className="font-semibold tracking-wide text-navy">
              {tui('form.poweredBy')}
            </span>
            <span className="font-mono text-[8.5px] text-slate-400">
              {tui('form.verifiedEngine')}
            </span>
          </div>
        </footer>
      </div>

      {signatureFieldKey && (
        <SignaturePadModal
          title={tui('form.drawSignatureForField')}
          lang={activePrimaryLang}
          savedSignatureUrl={profileSignatureUrl}
          onSave={(dataUrl) => {
            onFieldChange(signatureFieldKey, dataUrl);
            setSignatureFieldKey(null);
          }}
          onClose={() => setSignatureFieldKey(null)}
        />
      )}
    </article>
  );
}
