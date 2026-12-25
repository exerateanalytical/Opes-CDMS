import {useEffect, useMemo, useRef, useState} from 'react';
import {
  Activity,
  AlertTriangle,
  BookOpen,
  CalendarDays,
  ChevronLeft,
  ChevronRight,
  ClipboardList,
  Clock,
  Cross,
  Download,
  FlaskConical,
  Globe,
  HeartPulse,
  Loader2,
  MapPin,
  Phone,
  Printer,
  RotateCcw,
  Scissors,
  ShieldPlus,
  Trash2,
  Upload,
  User,
} from 'lucide-react';
import type {HospitalBranding, PatientRecord} from '../shared/types.ts';
import {
  BOOK_PALETTE_OPTIONS,
  biText,
  buildBookPageSequence,
  buildBookSheetPairs,
  buildDefaultHospitalBookConfig,
  downloadHospitalBookPdf,
  resolveBookPalette,
  type BookPageSpec,
  type CoverStyle,
  type HospitalBookConfig,
  type HospitalBookFormat,
  type HospitalBookLanguage,
  type HospitalBookTheme,
  type NotesLayoutStyle,
  type WatermarkStyle,
} from '../lib/hospital-book-pdf.ts';

interface HospitalBookDesignerViewProps {
  branding: HospitalBranding;
  patients?: PatientRecord[];
  onToast?: (message: string) => void;
}

const STORAGE_KEY = 'opes_hospital_book_config_v3';
const BOOK_PRINT_STYLE_ID = 'opes-hospital-book-print-page';

function loadSavedTemplateConfig(branding: HospitalBranding): HospitalBookConfig {
  const base = buildDefaultHospitalBookConfig(branding);
  try {
    const raw = localStorage.getItem(STORAGE_KEY);
    if (!raw) return base;
    const parsed = JSON.parse(raw) as Partial<HospitalBookConfig>;
    return {
      ...base,
      ...parsed,
      prefilledPatient: null,
      primaryColor: branding.primaryColor || base.primaryColor,
    };
  } catch {
    return base;
  }
}

function saveTemplateConfig(config: HospitalBookConfig) {
  try {
    const {prefilledPatient: _omit, ...rest} = config;
    void _omit;
    localStorage.setItem(STORAGE_KEY, JSON.stringify(rest));
  } catch {
    // Ignore storage quota errors
  }
}

function formatPageLabel(page: BookPageSpec | null, lang: HospitalBookLanguage): string {
  if (!page) return biText(lang, 'Notes complémentaires', 'Additional Notes');
  const map: Record<BookPageSpec['kind'], string> = {
    cover: biText(lang, 'Couverture', 'Front Cover'),
    emergency: biText(lang, 'Urgence & Vaccins', 'Emergency & Vaccines'),
    history: biText(lang, 'Antécédents', 'Medical History'),
    notes: `${biText(lang, 'Consultation', 'Notes')} #${page.notesIndex ?? ''}`,
    vitals: biText(lang, 'Constantes', 'Vitals'),
    labs: biText(lang, 'Laboratoire', 'Lab Log'),
    appointments: biText(lang, 'RDV & Références', 'Appts & Referrals'),
    back: biText(lang, 'Dos / Infos', 'Back Cover'),
  };
  return `P.${page.pageNumber} · ${map[page.kind]}`;
}

function CrossSealSvg({
  color,
  size = 44,
  bg = 'transparent',
}: {
  color: string;
  size?: number;
  bg?: string;
}) {
  return (
    <svg width={size} height={size} viewBox="0 0 64 64" fill="none" aria-hidden="true">
      <circle cx="32" cy="32" r="29" fill={bg} stroke={color} strokeWidth="2.8" />
      <circle cx="32" cy="32" r="24" stroke={color} strokeWidth="1" />
      <rect x="26" y="14" width="12" height="36" fill={color} rx="0.5" />
      <rect x="14" y="26" width="36" height="12" fill={color} rx="0.5" />
    </svg>
  );
}

function PageWatermark({config}: {config: HospitalBookConfig}) {
  if (config.watermarkStyle === 'none') return null;
  const pal = resolveBookPalette(config);
  const opacity = Math.max(0.03, Math.min(0.16, config.watermarkOpacity || 0.06));

  return (
    <div
      className="pointer-events-none absolute inset-0 flex flex-col items-center justify-center overflow-hidden select-none z-0"
      style={{opacity}}
    >
      {config.watermarkStyle === 'logo' && config.logoDataUrl ? (
        <img
          src={config.logoDataUrl}
          alt=""
          className="w-[46%] max-w-[180px] object-contain grayscale"
        />
      ) : config.watermarkStyle === 'text' ? (
        <div className="flex flex-col items-center text-center -rotate-[32deg] px-4">
          <div
            className="font-bold uppercase tracking-widest text-[20px] leading-tight whitespace-nowrap"
            style={{color: pal.primary}}
          >
            {(config.hospitalName || 'HOSPITAL').slice(0, 26)}
          </div>
          <div
            className="text-[7px] font-semibold uppercase tracking-[0.2em] mt-1 whitespace-nowrap"
            style={{color: pal.primary}}
          >
            {biText(config.language, 'DOSSIER MÉDICAL CONFIDENTIEL', 'CONFIDENTIAL MEDICAL RECORD', ' · ')}
          </div>
        </div>
      ) : (
        <div className="flex flex-col items-center">
          <CrossSealSvg color={pal.primary} size={132} />
          <div
            className="text-[7px] font-bold uppercase tracking-widest mt-1.5 max-w-[160px] text-center truncate"
            style={{color: pal.primary}}
          >
            {config.hospitalName}
          </div>
        </div>
      )}
    </div>
  );
}

function BookPagePreview({
  config,
  page,
  totalPages,
  gutterSide = 'none',
  compact = false,
}: {
  config: HospitalBookConfig;
  page: BookPageSpec | null;
  totalPages: number;
  gutterSide?: 'left' | 'right' | 'none';
  compact?: boolean;
}) {
  const pal = resolveBookPalette(config);
  const lang = config.language;
  const pat = config.prefilledPatient ?? null;

  const padClass =
    gutterSide === 'left'
      ? 'pl-[6.4%] pr-[4.4%]'
      : gutterSide === 'right'
        ? 'pl-[4.4%] pr-[6.4%]'
        : 'px-[5.2%]';

  const baseText = compact ? 'text-[6.2px]' : 'text-[8px]';

  // Blank filler sheet for booklet padding — styled as Additional Notes
  if (!page) {
    return (
      <div className={`relative h-full w-full bg-white ${padClass} py-[4%] flex flex-col overflow-hidden select-none`}>
        <PageWatermark config={config} />
        <div
          className="relative z-10 px-2 py-1.5 flex items-center gap-1.5 text-white shrink-0"
          style={{backgroundColor: pal.primary}}
        >
          <ClipboardList className="w-2.5 h-2.5 shrink-0" />
          <span className="font-bold text-[7px] uppercase tracking-wide truncate">
            {biText(lang, 'NOTES COMPLÉMENTAIRES', 'ADDITIONAL NOTES')}
          </span>
        </div>
        <div className="relative z-10 flex-1 flex flex-col justify-between py-2">
          {Array.from({length: 22}).map((_, i) => (
            <div key={i} className="border-b border-slate-200 w-full" />
          ))}
        </div>
      </div>
    );
  }

  const RunningHeader = ({
    icon: Icon,
    title,
    rightTag,
  }: {
    icon: React.ComponentType<{className?: string}>;
    title: string;
    rightTag?: string;
  }) => (
    <div className="relative z-10 shrink-0">
      <div
        className="px-2 py-1.5 flex items-center justify-between gap-2 text-white"
        style={{backgroundColor: pal.primary}}
      >
        <span className="flex items-center gap-1.5 font-bold tracking-wide text-[6.8px] leading-tight truncate uppercase">
          <Icon className="w-2.5 h-2.5 shrink-0 opacity-90" />
          <span className="truncate">{title}</span>
        </span>
        <span className="text-[5.2px] text-slate-200 truncate max-w-[36%] shrink-0">
          {rightTag || config.hospitalName}
        </span>
      </div>
      <div className="h-[2px]" style={{backgroundColor: pal.accent}} />
    </div>
  );

  const MiniPatientBar = () => (
    <div
      className="relative z-10 mt-1 px-1.5 py-0.5 flex items-center gap-2 border text-[4.8px] shrink-0"
      style={{backgroundColor: pal.tint, borderColor: pal.border}}
    >
      <div className="flex-1 min-w-0 flex items-baseline gap-1">
        <span className="font-bold shrink-0" style={{color: pal.primary}}>
          {biText(lang, 'Patient :', 'Patient:')}
        </span>
        <span className="flex-1 border-b truncate min-h-[7px]" style={{borderColor: pal.borderLight, color: pal.ink}}>
          {pat?.fullName ?? ''}
        </span>
      </div>
      <div className="w-[34%] shrink-0 flex items-baseline gap-1">
        <span className="font-bold shrink-0" style={{color: pal.primary}}>
          {biText(lang, 'N° :', 'MRN:')}
        </span>
        <span className="flex-1 font-mono border-b truncate min-h-[7px]" style={{borderColor: pal.borderLight, color: pal.ink}}>
          {pat?.mrn ?? ''}
        </span>
      </div>
    </div>
  );

  const Footer = () => (
    <div
      className="relative z-10 mt-auto pt-1 border-t flex items-center justify-between gap-2 text-[5px] shrink-0"
      style={{borderColor: pal.border, color: pal.inkFaint}}
    >
      <span className="truncate">
        {config.hospitalName}
        {config.phone ? ` · ${config.phone}` : ''}
      </span>
      {config.showPageNumbers && (
        <span
          className="font-mono font-bold px-1.5 py-0.5 border shrink-0 leading-none"
          style={{backgroundColor: pal.tint, borderColor: pal.border, color: pal.primary}}
        >
          {page.pageNumber} / {totalPages}
        </span>
      )}
    </div>
  );

  const CornerMarks = () => (
    <>
      <span className="absolute top-1 left-1 w-2.5 h-2.5 border-t-2 border-l-2 pointer-events-none" style={{borderColor: pal.primary}} />
      <span className="absolute top-1 right-1 w-2.5 h-2.5 border-t-2 border-r-2 pointer-events-none" style={{borderColor: pal.primary}} />
      <span className="absolute bottom-1 left-1 w-2.5 h-2.5 border-b-2 border-l-2 pointer-events-none" style={{borderColor: pal.primary}} />
      <span className="absolute bottom-1 right-1 w-2.5 h-2.5 border-b-2 border-r-2 pointer-events-none" style={{borderColor: pal.primary}} />
    </>
  );

  // ==================== 1. FRONT COVER (PRESTIGE EDITORIAL) ====================
  if (page.kind === 'cover') {
    const isExec = config.coverStyle !== 'editorial';
    const col1 = [
      config.address,
      config.phone ? `${biText(lang, 'Tél', 'Tel')}: ${config.phone}` : '',
      config.emergencyPhone ? `${biText(lang, 'Urgences 24h', '24h Emerg.')}: ${config.emergencyPhone}` : '',
    ].filter(Boolean).join('  ·  ');
    const col2 = [
      config.healthDistrict || '',
      config.licenseNumber ? `${biText(lang, 'Agrément', 'License')}: ${config.licenseNumber}` : '',
      config.website || config.email,
    ].filter(Boolean).join('  ·  ');
    const dobSex = [pat?.dateOfBirth, pat?.sex].filter(Boolean).join(' · ');

    const lblCls = compact ? 'text-[5.5px]' : 'text-[6.8px]';
    const valCls = compact ? 'text-[7.5px]' : 'text-[9.5px]';

    const OpenField = ({label, value = '', mono = false}: {label: string; value?: string; mono?: boolean}) => (
      <div>
        <div className={`${lblCls} uppercase tracking-wider font-medium leading-none mb-1`} style={{color: pal.inkFaint}}>
          {label}
        </div>
        <div
          className={`border-b ${valCls} ${mono ? 'font-mono font-semibold' : 'font-normal'} min-h-[14px] leading-tight truncate pb-0.5`}
          style={{borderColor: pal.borderLight, color: pal.ink}}
        >
          {value}
        </div>
      </div>
    );

    if (isExec) {
      return (
        <div className="relative h-full w-full bg-white flex flex-col overflow-hidden select-none">
          {/* Top 46% Pure Uninterrupted Institutional Field */}
          <div
            className="h-[46.5%] w-full px-[9.5%] pt-[6.5%] pb-[6%] flex flex-col items-center justify-between text-center text-white shrink-0"
            style={{backgroundColor: pal.primary}}
          >
            {config.showMinistryHeader ? (
              <div className="w-full space-y-0.5">
                <div className={`flex justify-between gap-2 ${compact ? 'text-[5px]' : 'text-[6px]'} tracking-wide text-slate-200/90 leading-tight`}>
                  {lang !== 'EN' && <span className="truncate">{config.countryHeaderFr}</span>}
                  {lang !== 'FR' && (
                    <span className={lang === 'EN' ? 'w-full text-center truncate' : 'truncate text-right'}>
                      {config.countryHeaderEn}
                    </span>
                  )}
                </div>
                <div className={`flex justify-between gap-2 ${compact ? 'text-[4.6px]' : 'text-[5.6px]'} text-slate-300/80 leading-tight`}>
                  {lang !== 'EN' && <span className="truncate">{config.ministryHeaderFr}</span>}
                  {lang !== 'FR' && (
                    <span className={lang === 'EN' ? 'w-full text-center truncate' : 'truncate text-right'}>
                      {config.ministryHeaderEn}
                    </span>
                  )}
                </div>
              </div>
            ) : (
              <div className="h-1" />
            )}

            <div className="flex flex-col items-center gap-2 my-auto">
              {config.logoDataUrl ? (
                <div className="bg-white rounded-md px-2.5 py-1.5">
                  <img
                    src={config.logoDataUrl}
                    alt={config.hospitalName}
                    className={compact ? 'h-8 max-w-[96px] object-contain' : 'h-11 max-w-[130px] object-contain'}
                  />
                </div>
              ) : (
                <CrossSealSvg color="#FFFFFF" size={compact ? 36 : 48} />
              )}
              <div
                className={`font-display font-bold uppercase tracking-wider leading-tight ${
                  compact ? 'text-[12px]' : 'text-[16px]'
                }`}
              >
                {config.hospitalName || 'Hospital'}
              </div>
              <div className="w-8 h-[1px] bg-white/45" />
            </div>

            <div className="w-full space-y-0.5">
              <div
                className={`font-display font-bold uppercase tracking-[0.06em] leading-tight ${
                  compact ? 'text-[11px]' : 'text-[14.5px]'
                }`}
              >
                {lang === 'EN' ? config.bookTitleEn : config.bookTitleFr}
              </div>
              <div className={`${compact ? 'text-[7px]' : 'text-[9px]'} text-slate-200/90 leading-tight`}>
                {lang === 'BOTH'
                  ? config.bookTitleEn
                  : lang === 'FR'
                    ? config.bookSubtitleFr
                    : config.bookSubtitleEn}
              </div>
            </div>
          </div>

          <div className="h-[3px] shrink-0" style={{backgroundColor: pal.accent}} />

          {/* Lower 53.5% Calm Pure White Patient Identification Sheet */}
          <div className="flex-1 min-h-0 px-[9.5%] pt-[7%] pb-[5%] flex flex-col justify-between bg-white">
            <div className="space-y-3">
              <div className="flex items-baseline justify-between gap-2 pb-1 border-b" style={{borderColor: pal.primary}}>
                <span className={`${compact ? 'text-[6px]' : 'text-[7.2px]'} font-bold uppercase tracking-widest`} style={{color: pal.primary}}>
                  {biText(lang, 'Identification du patient', 'Patient Identification')}
                </span>
                <span className={`${compact ? 'text-[5.2px]' : 'text-[6.2px]'} font-mono shrink-0`} style={{color: pal.inkFaint}}>
                  {biText(lang, 'N° Carnet', 'Book No.')}: _________
                </span>
              </div>

              <div className={compact ? 'space-y-2.5' : 'space-y-3.5'}>
                <OpenField label={biText(lang, 'Nom & Prénoms', 'Full Name')} value={pat?.fullName ?? ''} />
                <div className="grid grid-cols-2 gap-3.5">
                  <OpenField label={biText(lang, 'N° Dossier', 'Hospital No. / MRN')} value={pat?.mrn ?? ''} mono />
                  <OpenField label={biText(lang, 'Date de naissance · Sexe', 'DOB · Sex')} value={dobSex} />
                </div>
                <div className="grid grid-cols-2 gap-3.5">
                  <OpenField label={biText(lang, 'Téléphone', 'Phone')} value={pat?.phone ?? ''} />
                  <OpenField label={biText(lang, 'Adresse / Quartier', 'Residence')} value={pat?.address ?? ''} />
                </div>
                <OpenField label={biText(lang, 'Personne à prévenir', 'Emergency Contact')} value={pat?.emergencyContact ?? ''} />
              </div>
            </div>

            <div className="pt-2 border-t text-center space-y-0.5 shrink-0" style={{borderColor: pal.borderLight}}>
              {col1 && (
                <div className={`${compact ? 'text-[5.2px]' : 'text-[6.4px]'} truncate`} style={{color: pal.inkMuted}}>
                  {col1}
                </div>
              )}
              {col2 && (
                <div className={`${compact ? 'text-[4.8px]' : 'text-[5.8px]'} truncate`} style={{color: pal.inkFaint}}>
                  {col2}
                </div>
              )}
            </div>
          </div>
        </div>
      );
    }

    // ---- EDITORIAL SPINE COVER: crisp white cover + left spine band ----
    return (
      <div className="relative h-full w-full bg-white flex overflow-hidden select-none">
        <div className="w-[5.2%] h-full shrink-0" style={{backgroundColor: pal.primary}} />
        <div className="w-[0.5%] h-full shrink-0" style={{backgroundColor: pal.accent}} />

        <div className="flex-1 min-w-0 px-[8.5%] pt-[7%] pb-[5%] flex flex-col justify-between">
          {config.showMinistryHeader ? (
            <div className="w-full space-y-0.5">
              <div className={`flex justify-between gap-2 ${compact ? 'text-[4.8px]' : 'text-[5.8px]'} tracking-wide leading-tight`} style={{color: pal.inkFaint}}>
                {lang !== 'EN' && <span className="truncate">{config.countryHeaderFr}</span>}
                {lang !== 'FR' && (
                  <span className={lang === 'EN' ? 'w-full text-center truncate' : 'truncate text-right'}>
                    {config.countryHeaderEn}
                  </span>
                )}
              </div>
              <div className={`flex justify-between gap-2 ${compact ? 'text-[4.8px]' : 'text-[5.8px]'} font-semibold leading-tight`} style={{color: pal.inkMuted}}>
                {lang !== 'EN' && <span className="truncate">{config.ministryHeaderFr}</span>}
                {lang !== 'FR' && (
                  <span className={lang === 'EN' ? 'w-full text-center truncate' : 'truncate text-right'}>
                    {config.ministryHeaderEn}
                  </span>
                )}
              </div>
            </div>
          ) : (
            <div className="h-1" />
          )}

          <div className="flex flex-col items-center text-center gap-2 my-3">
            {config.logoDataUrl ? (
              <img
                src={config.logoDataUrl}
                alt={config.hospitalName}
                className={compact ? 'h-9 max-w-[100px] object-contain' : 'h-12 max-w-[136px] object-contain'}
              />
            ) : (
              <CrossSealSvg color={pal.primary} size={compact ? 38 : 50} />
            )}
            <div
              className={`font-display font-bold uppercase tracking-wider leading-tight mt-1 ${
                compact ? 'text-[12px]' : 'text-[16px]'
              }`}
              style={{color: pal.primaryDark}}
            >
              {config.hospitalName || 'Hospital'}
            </div>
            {config.tagline.trim() && (
              <div className={`italic ${compact ? 'text-[5.8px]' : 'text-[7.2px]'} truncate max-w-full`} style={{color: pal.inkFaint}}>
                {config.tagline}
              </div>
            )}

            <div className="w-full mt-2 py-3 border-t-2 border-b space-y-0.5" style={{borderTopColor: pal.primary, borderBottomColor: pal.border}}>
              <div
                className={`font-display font-bold uppercase tracking-[0.06em] leading-tight ${
                  compact ? 'text-[11.5px]' : 'text-[15.5px]'
                }`}
                style={{color: pal.primary}}
              >
                {lang === 'EN' ? config.bookTitleEn : config.bookTitleFr}
              </div>
              <div className={`${compact ? 'text-[7px]' : 'text-[9px]'}`} style={{color: pal.inkMuted}}>
                {lang === 'BOTH'
                  ? config.bookTitleEn
                  : lang === 'FR'
                    ? config.bookSubtitleFr
                    : config.bookSubtitleEn}
              </div>
            </div>
          </div>

          <div className="space-y-2.5">
            <div className="flex items-baseline justify-between gap-2">
              <span className={`${compact ? 'text-[5.8px]' : 'text-[7px]'} font-bold uppercase tracking-widest`} style={{color: pal.primary}}>
                {biText(lang, 'Patient', 'Patient')}
              </span>
              <span className={`${compact ? 'text-[5px]' : 'text-[6px]'} font-mono`} style={{color: pal.inkFaint}}>
                {biText(lang, 'N° Carnet', 'Book No.')}: _________
              </span>
            </div>
            <OpenField label={biText(lang, 'Nom & Prénoms', 'Full Name')} value={pat?.fullName ?? ''} />
            <div className="grid grid-cols-2 gap-3.5">
              <OpenField label={biText(lang, 'N° Dossier', 'MRN')} value={pat?.mrn ?? ''} mono />
              <OpenField label={biText(lang, 'Date de naissance · Sexe', 'DOB · Sex')} value={dobSex} />
            </div>
            <div className="grid grid-cols-2 gap-3.5">
              <OpenField label={biText(lang, 'Téléphone', 'Phone')} value={pat?.phone ?? ''} />
              <OpenField label={biText(lang, 'Adresse / Quartier', 'Residence')} value={pat?.address ?? ''} />
            </div>
            <OpenField label={biText(lang, 'Personne à prévenir', 'Emergency Contact')} value={pat?.emergencyContact ?? ''} />
          </div>

          <div className="pt-2 text-center space-y-0.5">
            {col1 && <div className={`${compact ? 'text-[5px]' : 'text-[6.2px]'} truncate`} style={{color: pal.inkMuted}}>{col1}</div>}
            {col2 && <div className={`${compact ? 'text-[4.6px]' : 'text-[5.6px]'} truncate`} style={{color: pal.inkFaint}}>{col2}</div>}
          </div>
        </div>
      </div>
    );
  }

  // ==================== 2. EMERGENCY & IMMUNIZATIONS ====================
  if (page.kind === 'emergency') {
    const vaccines = [
      'BCG',
      biText(lang, 'Polio (VPO / VPI)', 'Polio (OPV / IPV)'),
      'DTC-HepB-Hib (Penta)',
      biText(lang, 'Pneumocoque / Rota', 'Pneumococcal / Rota'),
      biText(lang, 'Rougeole-Rubéole', 'Measles-Rubella'),
      biText(lang, 'Fièvre Jaune (VAA)', 'Yellow Fever'),
      biText(lang, 'Tétanos (VAT / Td)', 'Tetanus (TT / Td)'),
      biText(lang, 'Hépatite B', 'Hepatitis B'),
      biText(lang, 'Méningite / Grippe', 'Meningitis / Flu'),
      biText(lang, 'COVID-19 / Autre', 'COVID-19 / Other'),
    ];
    const cards = [
      {title: biText(lang, 'GROUPE SANGUIN / ÉLECTRO.', 'BLOOD GROUP / GENOTYPE'), val: pat?.bloodGroup ?? ''},
      {title: biText(lang, 'CONTACTS D’URGENCE (1 & 2)', 'EMERGENCY CONTACTS'), val: pat?.emergencyContact ?? ''},
      {title: biText(lang, 'MÉDECIN TRAITANT', 'PRIMARY CLINICIAN'), val: ''},
      {title: biText(lang, 'ASSURANCE / MUTUELLE', 'INSURANCE / COVERAGE ID'), val: ''},
    ];
    return (
      <div className={`relative h-full w-full bg-white ${padClass} py-[4%] flex flex-col overflow-hidden select-none ${baseText}`}>
        <PageWatermark config={config} />
        <RunningHeader
          icon={ShieldPlus}
          title={biText(lang, 'FICHE D’URGENCE & VACCINATIONS', 'EMERGENCY CARD & IMMUNIZATIONS')}
        />
        <MiniPatientBar />

        <div
          className="relative z-10 mt-1.5 border px-2 py-1 shrink-0"
          style={{backgroundColor: pal.alertBg, borderColor: pal.alertBorder, color: pal.alertInk}}
        >
          <div className="flex items-center gap-1 text-[4.8px] font-bold uppercase">
            <AlertTriangle className="w-2.5 h-2.5 shrink-0" />
            {biText(lang, 'ALERTES MÉDICALES CRITIQUES & ALLERGIES', 'CRITICAL MEDICAL ALERTS & ALLERGIES')}
          </div>
          <div className="border-b min-h-[8px] font-bold text-[5.4px] truncate" style={{borderColor: pal.alertBorder}}>
            {pat?.allergies ?? ''}
          </div>
          <div className="border-b h-[7px] opacity-60" style={{borderColor: pal.alertBorder}} />
        </div>

        <div className="relative z-10 mt-1.5 grid grid-cols-2 gap-1.5 shrink-0">
          {cards.map((c) => (
            <div key={c.title} className="border bg-white/90" style={{borderColor: pal.border}}>
              <div
                className="px-1.5 py-0.5 text-[4.1px] font-bold uppercase truncate"
                style={{backgroundColor: pal.tint, color: pal.primary}}
              >
                {c.title}
              </div>
              <div className="px-1.5 py-0.5 space-y-1">
                <div className="border-b min-h-[7px] text-[5px] truncate" style={{borderColor: pal.borderLight, color: pal.ink}}>
                  {c.val}
                </div>
                <div className="border-b h-[6px]" style={{borderColor: pal.borderLight}} />
              </div>
            </div>
          ))}
        </div>

        <div className="relative z-10 mt-1.5 flex-1 min-h-0 flex flex-col overflow-hidden">
          <div className="text-[5px] font-bold uppercase mb-0.5 shrink-0" style={{color: pal.primary}}>
            {biText(lang, 'CALENDRIER / SUIVI VACCINAL', 'IMMUNIZATION RECORD')}
          </div>
          <div className="flex-1 min-h-0 border flex flex-col overflow-hidden bg-white/90" style={{borderColor: pal.border}}>
            <div
              className="grid grid-cols-[31%_11%_15%_16%_15%_12%] border-b text-[4.2px] font-bold shrink-0"
              style={{backgroundColor: pal.tint, borderColor: pal.primary, color: pal.primary}}
            >
              {[
                biText(lang, 'Vaccin', 'Vaccine'),
                biText(lang, 'Dose', 'Dose'),
                'Date',
                biText(lang, 'Lot', 'Batch'),
                biText(lang, 'Rappel', 'Next'),
                biText(lang, 'Visa', 'Sign'),
              ].map((h, i) => (
                <div key={i} className={`px-1 py-0.5 truncate ${i > 0 ? 'border-l' : ''}`} style={{borderColor: pal.borderLight}}>
                  {h}
                </div>
              ))}
            </div>
            <div className="flex-1 min-h-0 flex flex-col">
              {vaccines.map((v, r) => (
                <div
                  key={v}
                  className="flex-1 grid grid-cols-[31%_11%_15%_16%_15%_12%] border-b last:border-b-0 items-center text-[4.3px]"
                  style={{
                    borderColor: pal.borderLight,
                    backgroundColor: r % 2 === 1 ? pal.tintAlt : 'transparent',
                    color: pal.ink,
                  }}
                >
                  <div className="px-1 truncate font-medium">{v}</div>
                  <div className="border-l h-full" style={{borderColor: pal.borderLight}} />
                  <div className="border-l h-full" style={{borderColor: pal.borderLight}} />
                  <div className="border-l h-full" style={{borderColor: pal.borderLight}} />
                  <div className="border-l h-full" style={{borderColor: pal.borderLight}} />
                  <div className="border-l h-full" style={{borderColor: pal.borderLight}} />
                </div>
              ))}
            </div>
          </div>
        </div>

        <div
          className="relative z-10 mt-1.5 border px-1.5 py-1 text-[4px] leading-snug shrink-0"
          style={{backgroundColor: pal.tint, borderColor: pal.border, color: pal.inkMuted}}
        >
          <span className="font-bold uppercase mr-1" style={{color: pal.primary}}>
            {biText(lang, 'Consignes :', 'Instructions:')}
          </span>
          {biText(
            lang,
            'Apportez ce carnet à chaque visite · Ne jamais arracher de pages · Conserver au sec et signaler toute perte.',
            'Bring this booklet to every visit · Never tear pages · Keep dry and report any loss immediately.',
          )}
        </div>
        <Footer />
      </div>
    );
  }

  // ==================== 3. MEDICAL HISTORY ====================
  if (page.kind === 'history') {
    const conds = [
      biText(lang, 'HTA', 'Hypertension'),
      biText(lang, 'Diabète', 'Diabetes'),
      biText(lang, 'Asthme', 'Asthma'),
      biText(lang, 'Drépanocytose', 'Sickle Cell'),
      biText(lang, 'Cardiopathie', 'Heart Disease'),
      biText(lang, 'Épilepsie', 'Epilepsy'),
      biText(lang, 'Tuberculose', 'TB History'),
      biText(lang, 'Insuff. Rénale', 'Renal'),
      biText(lang, 'Ulcère', 'Ulcer'),
      biText(lang, 'Hépatite', 'Hepatitis'),
      biText(lang, 'Thyroïde', 'Thyroid'),
      biText(lang, 'Autre', 'Other'),
    ];
    return (
      <div className={`relative h-full w-full bg-white ${padClass} py-[4%] flex flex-col overflow-hidden select-none ${baseText}`}>
        <PageWatermark config={config} />
        <RunningHeader
          icon={ClipboardList}
          title={biText(lang, 'ANTÉCÉDENTS MÉDICAUX & TERRAIN', 'MEDICAL HISTORY & BASELINE')}
        />
        <MiniPatientBar />

        <div className="relative z-10 mt-1.5 space-y-1.5 flex-1 min-h-0 flex flex-col overflow-hidden">
          {/* 1. Allergies Table */}
          <div className="shrink-0">
            <div className="text-[4.6px] font-bold uppercase mb-0.5" style={{color: pal.alertInk}}>
              {biText(lang, '1. ALLERGIES CONNUES', '1. KNOWN ALLERGIES')}
            </div>
            <div className="border bg-white/90" style={{borderColor: pal.alertBorder}}>
              <div
                className="grid grid-cols-[28%_35%_19%_18%] text-[4.1px] font-bold border-b"
                style={{backgroundColor: pal.alertBg, borderColor: pal.alertBorder, color: pal.alertInk}}
              >
                {[biText(lang, 'Substance', 'Agent'), biText(lang, 'Réaction', 'Reaction'), biText(lang, 'Gravité', 'Severity'), 'Date'].map((h, i) => (
                  <div key={i} className={`px-1 py-0.5 truncate ${i > 0 ? 'border-l' : ''}`} style={{borderColor: pal.borderLight}}>{h}</div>
                ))}
              </div>
              {[0, 1, 2].map((r) => (
                <div key={r} className="grid grid-cols-[28%_35%_19%_18%] h-[11px] border-b last:border-b-0" style={{borderColor: pal.borderLight}}>
                  <div className="px-1 text-[4.5px] font-bold truncate" style={{color: pal.alertInk}}>{r === 0 ? pat?.allergies ?? '' : ''}</div>
                  <div className="border-l" style={{borderColor: pal.borderLight}} />
                  <div className="border-l" style={{borderColor: pal.borderLight}} />
                  <div className="border-l" style={{borderColor: pal.borderLight}} />
                </div>
              ))}
            </div>
          </div>

          {/* 2. Chronic Conditions 3-col */}
          <div className="shrink-0">
            <div className="text-[4.6px] font-bold uppercase mb-0.5" style={{color: pal.primary}}>
              {biText(lang, '2. MALADIES CHRONIQUES', '2. CHRONIC CONDITIONS')}
            </div>
            <div className="border p-1 grid grid-cols-3 gap-x-1 gap-y-0.5" style={{backgroundColor: pal.tintAlt, borderColor: pal.border}}>
              {conds.map((c) => (
                <div key={c} className="flex items-center gap-1 text-[4.1px]" style={{color: pal.ink}}>
                  <span className="w-2 h-2 border inline-block shrink-0" style={{borderColor: pal.primary}} />
                  <span className="truncate">{c}</span>
                </div>
              ))}
            </div>
          </div>

          {/* 3. Surgeries */}
          <div className="shrink-0">
            <div className="text-[4.6px] font-bold uppercase mb-0.5" style={{color: pal.primary}}>
              {biText(lang, '3. CHIRURGIES & HOSPITALISATIONS', '3. PAST SURGERIES & ADMISSIONS')}
            </div>
            <div className="border bg-white/90" style={{borderColor: pal.border}}>
              <div className="grid grid-cols-[17%_41%_24%_18%] text-[4px] font-bold border-b" style={{backgroundColor: pal.tint, borderColor: pal.primary, color: pal.primary}}>
                {[biText(lang, 'Date', 'Date'), biText(lang, 'Motif / Interv.', 'Procedure'), biText(lang, 'Hôpital', 'Facility'), biText(lang, 'Issue', 'Outcome')].map((h, i) => (
                  <div key={i} className={`px-1 py-0.5 truncate ${i > 0 ? 'border-l' : ''}`} style={{borderColor: pal.borderLight}}>{h}</div>
                ))}
              </div>
              {[0, 1, 2, 3].map((r) => (
                <div key={r} className="grid grid-cols-[17%_41%_24%_18%] h-[11px] border-b last:border-b-0" style={{borderColor: pal.borderLight}}>
                  <div /><div className="border-l" style={{borderColor: pal.borderLight}} /><div className="border-l" style={{borderColor: pal.borderLight}} /><div className="border-l" style={{borderColor: pal.borderLight}} />
                </div>
              ))}
            </div>
          </div>

          {/* 4. Long-Term Meds */}
          <div className="shrink-0">
            <div className="text-[4.6px] font-bold uppercase mb-0.5" style={{color: pal.primary}}>
              {biText(lang, '4. TRAITEMENTS AU LONG COURS', '4. LONG-TERM MEDICATIONS')}
            </div>
            <div className="border bg-white/90" style={{borderColor: pal.border}}>
              <div className="grid grid-cols-[35%_17%_26%_22%] text-[4px] font-bold border-b" style={{backgroundColor: pal.tint, borderColor: pal.primary, color: pal.primary}}>
                {[biText(lang, 'Médicament', 'Medication'), 'Dose', biText(lang, 'Posologie', 'Frequency'), biText(lang, 'Depuis', 'Since')].map((h, i) => (
                  <div key={i} className={`px-1 py-0.5 truncate ${i > 0 ? 'border-l' : ''}`} style={{borderColor: pal.borderLight}}>{h}</div>
                ))}
              </div>
              {[0, 1, 2, 3].map((r) => (
                <div key={r} className="grid grid-cols-[35%_17%_26%_22%] h-[11px] border-b last:border-b-0" style={{borderColor: pal.borderLight}}>
                  <div /><div className="border-l" style={{borderColor: pal.borderLight}} /><div className="border-l" style={{borderColor: pal.borderLight}} /><div className="border-l" style={{borderColor: pal.borderLight}} />
                </div>
              ))}
            </div>
          </div>

          {/* 5. Family & Social */}
          <div className="flex-1 min-h-0 flex flex-col">
            <div className="text-[4.6px] font-bold uppercase mb-0.5" style={{color: pal.primary}}>
              {biText(lang, '5. ANTÉCÉDENTS FAMILIAUX & MODE DE VIE', '5. FAMILY & SOCIAL HISTORY')}
            </div>
            <div className="flex justify-between text-[4.1px] font-bold mb-0.5" style={{color: pal.inkMuted}}>
              <span>{biText(lang, 'Tabac : Non / Oui', 'Tobacco: No / Yes')}</span>
              <span>{biText(lang, 'Alcool : Non / Oui', 'Alcohol: No / Yes')}</span>
              <span>{biText(lang, 'Grossesse : N/A / Oui', 'Pregnancy: N/A / Yes')}</span>
            </div>
            <div className="flex-1 flex flex-col justify-between">
              {[0, 1, 2, 3].map((i) => (
                <div key={i} className="border-b flex-1" style={{borderColor: pal.borderLight}} />
              ))}
            </div>
          </div>
        </div>
        <Footer />
      </div>
    );
  }

  // ==================== 4. CONSULTATION NOTES ====================
  if (page.kind === 'notes') {
    return (
      <div className={`relative h-full w-full bg-white ${padClass} py-[4%] flex flex-col overflow-hidden select-none ${baseText}`}>
        <PageWatermark config={config} />
        <RunningHeader
          icon={ClipboardList}
          title={biText(lang, 'CONSULTATIONS & NOTES CLINIQUES', 'CONSULTATION & CLINICAL NOTES')}
          rightTag={`${biText(lang, 'Feuille', 'Sheet')} #${page.notesIndex ?? page.pageNumber}`}
        />
        <MiniPatientBar />

        {config.notesLayout === 'cards' ? (
          <div className="relative z-10 mt-1.5 flex-1 min-h-0 flex flex-col gap-1.5">
            {[0, 1, 2].map((b) => (
              <div key={b} className="flex-1 min-h-0 border flex flex-col bg-white/85" style={{borderColor: pal.border}}>
                <div
                  className="grid grid-cols-[19%_14%_18%_14%_14%_21%] border-b text-[3.8px] font-bold shrink-0"
                  style={{backgroundColor: pal.tint, borderColor: pal.primary, color: pal.primary}}
                >
                  {[
                    'DATE',
                    biText(lang, 'PDS', 'WT'),
                    biText(lang, 'TA (mmHg)', 'BP'),
                    'T° (°C)',
                    biText(lang, 'POULS', 'HR'),
                    'SpO₂ (%)',
                  ].map((h, i) => (
                    <div key={i} className={`px-1 py-1 truncate ${i > 0 ? 'border-l' : ''}`} style={{borderColor: pal.border}}>
                      {h}
                    </div>
                  ))}
                </div>
                <div className="flex-1 min-h-0 flex flex-col justify-between px-1">
                  {[
                    biText(lang, 'Motif', 'CC'),
                    biText(lang, 'Exam.', 'Exam'),
                    'Dx',
                    'Rx',
                    biText(lang, 'Plan', 'Plan'),
                  ].map((lbl) => (
                    <div key={lbl} className="flex-1 flex items-end gap-1">
                      <span className="w-[18px] text-[3.6px] font-bold shrink-0 pb-[1px]" style={{color: pal.inkFaint}}>
                        {lbl}
                      </span>
                      <div className="flex-1 border-b" style={{borderColor: pal.borderLight}} />
                    </div>
                  ))}
                </div>
                <div
                  className="grid grid-cols-[36%_64%] border-t px-1 py-0.5 text-[3.9px] font-bold shrink-0"
                  style={{backgroundColor: pal.tintAlt, borderColor: pal.borderLight, color: pal.inkMuted}}
                >
                  <span className="truncate">{biText(lang, 'Prochain RDV :', 'Next Visit:')}</span>
                  <span className="border-l pl-1 truncate" style={{borderColor: pal.borderLight}}>
                    {biText(lang, 'Médecin / Signature & Cachet :', 'Signature & Stamp:')}
                  </span>
                </div>
              </div>
            ))}
          </div>
        ) : (
          <div className="relative z-10 mt-1.5 flex-1 min-h-0 border flex flex-col bg-white/85" style={{borderColor: pal.border}}>
            <div
              className="grid grid-cols-[14%_17%_69%] border-b text-[4.3px] font-bold shrink-0"
              style={{backgroundColor: pal.tint, borderColor: pal.primary, color: pal.primary}}
            >
              <div className="px-1 py-1 border-r truncate" style={{borderColor: pal.border}}>DATE</div>
              <div className="px-1 py-1 border-r truncate" style={{borderColor: pal.border}}>{biText(lang, 'PDS/TA/T°', 'WT/BP/T°')}</div>
              <div className="px-1 py-1 truncate">{biText(lang, 'OBSERVATIONS, DIAGNOSTIC & Rx', 'CLINICAL NOTES, Dx & Rx')}</div>
            </div>
            <div className="flex-1 min-h-0 grid grid-cols-[14%_17%_69%] relative">
              <div className="border-r" style={{borderColor: pal.borderLight}} />
              <div className="border-r" style={{borderColor: pal.borderLight}} />
              <div />
              <div className="absolute inset-0 flex flex-col">
                {Array.from({length: 18}).map((_, i) => (
                  <div
                    key={i}
                    className="flex-1 border-b"
                    style={{borderColor: (i + 1) % 4 === 0 ? pal.border : pal.borderLight}}
                  />
                ))}
              </div>
            </div>
          </div>
        )}
        <Footer />
      </div>
    );
  }

  // ==================== 5. VITALS ====================
  if (page.kind === 'vitals') {
    const cols = ['Date/Hr', biText(lang, 'TA', 'BP'), 'T°C', biText(lang, 'Pouls', 'HR'), 'FR', 'SpO₂', biText(lang, 'Pds', 'Wt'), biText(lang, 'Glyc./Notes', 'RBS/Notes'), biText(lang, 'Visa', 'Sign')];
    return (
      <div className={`relative h-full w-full bg-white ${padClass} py-[4%] flex flex-col overflow-hidden select-none ${baseText}`}>
        <PageWatermark config={config} />
        <RunningHeader
          icon={HeartPulse}
          title={biText(lang, 'SUIVI DES CONSTANTES VITALES', 'VITAL SIGNS & MONITORING')}
        />
        <MiniPatientBar />
        <div className="relative z-10 mt-1.5 flex-1 min-h-0 border flex flex-col bg-white/90" style={{borderColor: pal.border}}>
          <div
            className="grid grid-cols-[15%_14%_9%_10%_8%_9%_10%_16%_9%] border-b text-[4px] font-bold shrink-0"
            style={{backgroundColor: pal.tint, borderColor: pal.primary, color: pal.primary}}
          >
            {cols.map((c, i) => (
              <div key={i} className={`px-0.5 py-1 truncate ${i > 0 ? 'border-l' : ''}`} style={{borderColor: pal.borderLight}}>{c}</div>
            ))}
          </div>
          <div className="flex-1 min-h-0 flex flex-col">
            {Array.from({length: 18}).map((_, r) => (
              <div
                key={r}
                className="flex-1 grid grid-cols-[15%_14%_9%_10%_8%_9%_10%_16%_9%] border-b last:border-b-0"
                style={{borderColor: pal.borderLight, backgroundColor: r % 2 === 1 ? pal.tintAlt : 'transparent'}}
              >
                {cols.map((__, c) => (
                  <div key={c} className={c > 0 ? 'border-l' : ''} style={{borderColor: pal.borderLight}} />
                ))}
              </div>
            ))}
          </div>
        </div>
        <div
          className="relative z-10 mt-1 px-1.5 py-0.5 border text-center font-mono text-[3.8px] shrink-0"
          style={{backgroundColor: pal.tint, borderColor: pal.borderLight, color: pal.inkMuted}}
        >
          {biText(
            lang,
            'Normes : TA 90–120/60–80 · Pouls 60–100 · FR 12–20 · T° 36,1–37,5°C · SpO₂ ≥95% · Glyc. 0,7–1,1 g/L',
            'Ref: BP 90–120/60–80 · HR 60–100 · RR 12–20 · T° 36.1–37.5°C · SpO₂ ≥95% · RBS 0.7–1.1 g/L',
          )}
        </div>
        <Footer />
      </div>
    );
  }

  // ==================== 6. LABS ====================
  if (page.kind === 'labs') {
    const cols = ['Date', biText(lang, 'Type', 'Spec.'), biText(lang, 'Examen', 'Exam / Test'), biText(lang, 'Résultat', 'Result'), biText(lang, 'Réf./Unité', 'Ref / Unit'), biText(lang, 'Visa', 'Sign')];
    return (
      <div className={`relative h-full w-full bg-white ${padClass} py-[4%] flex flex-col overflow-hidden select-none ${baseText}`}>
        <PageWatermark config={config} />
        <RunningHeader
          icon={FlaskConical}
          title={biText(lang, 'EXAMENS, LABORATOIRE & IMAGERIE', 'LAB & INVESTIGATIONS LOG')}
        />
        <MiniPatientBar />
        <div className="relative z-10 mt-1.5 flex-1 min-h-0 border flex flex-col bg-white/90" style={{borderColor: pal.border}}>
          <div
            className="grid grid-cols-[14%_12%_26%_23%_14%_11%] border-b text-[4.1px] font-bold shrink-0"
            style={{backgroundColor: pal.tint, borderColor: pal.primary, color: pal.primary}}
          >
            {cols.map((c, i) => (
              <div key={i} className={`px-0.5 py-1 truncate ${i > 0 ? 'border-l' : ''}`} style={{borderColor: pal.borderLight}}>{c}</div>
            ))}
          </div>
          <div className="flex-1 min-h-0 flex flex-col">
            {Array.from({length: 15}).map((_, r) => (
              <div
                key={r}
                className="flex-1 grid grid-cols-[14%_12%_26%_23%_14%_11%] border-b last:border-b-0"
                style={{borderColor: pal.borderLight, backgroundColor: r % 2 === 1 ? pal.tintAlt : 'transparent'}}
              >
                {cols.map((__, c) => (
                  <div key={c} className={c > 0 ? 'border-l' : ''} style={{borderColor: pal.borderLight}} />
                ))}
              </div>
            ))}
          </div>
        </div>
        <div
          className="relative z-10 mt-1 px-1.5 py-0.5 border text-[3.9px] shrink-0 leading-tight"
          style={{backgroundColor: pal.tint, borderColor: pal.borderLight, color: pal.inkMuted}}
        >
          <span className="font-bold mr-1" style={{color: pal.primary}}>{biText(lang, 'Examens courants :', 'Common tests:')}</span>
          {biText(
            lang,
            'NFS · GE/TDR Palu · Glycémie · BU/ECBU · Widal · CRP · Créat. · VIH/AgHBs · Radio · Écho',
            'CBC · Malaria RDT · Glucose · Urinalysis · Widal · CRP · Creat. · HIV/HBsAg · X-Ray · US',
          )}
        </div>
        <Footer />
      </div>
    );
  }

  // ==================== 7. APPOINTMENTS & REFERRALS ====================
  if (page.kind === 'appointments') {
    return (
      <div className={`relative h-full w-full bg-white ${padClass} py-[4%] flex flex-col overflow-hidden select-none ${baseText}`}>
        <PageWatermark config={config} />
        <RunningHeader
          icon={CalendarDays}
          title={biText(lang, 'RENDEZ-VOUS, RÉFÉRENCES & SÉJOURS', 'APPOINTMENTS & REFERRALS')}
        />
        <MiniPatientBar />

        <div className="relative z-10 mt-1.5 flex-1 min-h-0 flex flex-col gap-1.5 overflow-hidden">
          <div className="flex-[2] min-h-0 flex flex-col">
            <div className="text-[4.6px] font-bold uppercase mb-0.5" style={{color: pal.primary}}>
              {biText(lang, '1. CALENDRIER DES RENDEZ-VOUS', '1. FOLLOW-UP APPOINTMENTS')}
            </div>
            <div className="flex-1 min-h-0 border flex flex-col bg-white/90" style={{borderColor: pal.border}}>
              <div className="grid grid-cols-[18%_23%_38%_21%] border-b text-[4px] font-bold shrink-0" style={{backgroundColor: pal.tint, borderColor: pal.primary, color: pal.primary}}>
                {[biText(lang, 'Date/Heure', 'Date/Time'), biText(lang, 'Service', 'Clinic'), biText(lang, 'Motif / Consignes', 'Reason / Notes'), biText(lang, 'Visa', 'Sign')].map((h, i) => (
                  <div key={i} className={`px-1 py-0.5 truncate ${i > 0 ? 'border-l' : ''}`} style={{borderColor: pal.borderLight}}>{h}</div>
                ))}
              </div>
              <div className="flex-1 min-h-0 flex flex-col">
                {Array.from({length: 10}).map((_, r) => (
                  <div key={r} className="flex-1 grid grid-cols-[18%_23%_38%_21%] border-b last:border-b-0" style={{borderColor: pal.borderLight, backgroundColor: r % 2 === 1 ? pal.tintAlt : 'transparent'}}>
                    <div /><div className="border-l" style={{borderColor: pal.borderLight}} /><div className="border-l" style={{borderColor: pal.borderLight}} /><div className="border-l" style={{borderColor: pal.borderLight}} />
                  </div>
                ))}
              </div>
            </div>
          </div>

          <div className="flex-1 min-h-0 flex flex-col">
            <div className="text-[4.6px] font-bold uppercase mb-0.5" style={{color: pal.primary}}>
              {biText(lang, '2. RÉFÉRENCES & HOSPITALISATIONS', '2. REFERRALS & ADMISSIONS')}
            </div>
            <div className="flex-1 min-h-0 border flex flex-col bg-white/90" style={{borderColor: pal.border}}>
              <div className="grid grid-cols-[22%_26%_34%_18%] border-b text-[4px] font-bold shrink-0" style={{backgroundColor: pal.tint, borderColor: pal.primary, color: pal.primary}}>
                {[biText(lang, 'Entrée–Sortie', 'Admit–Disch.'), biText(lang, 'Service / Hôp.', 'Ward/Facility'), biText(lang, 'Diagnostic / Motif', 'Discharge Dx'), biText(lang, 'Visa', 'Sign')].map((h, i) => (
                  <div key={i} className={`px-1 py-0.5 truncate ${i > 0 ? 'border-l' : ''}`} style={{borderColor: pal.borderLight}}>{h}</div>
                ))}
              </div>
              <div className="flex-1 min-h-0 flex flex-col">
                {Array.from({length: 5}).map((_, r) => (
                  <div key={r} className="flex-1 grid grid-cols-[22%_26%_34%_18%] border-b last:border-b-0" style={{borderColor: pal.borderLight, backgroundColor: r % 2 === 1 ? pal.tintAlt : 'transparent'}}>
                    <div /><div className="border-l" style={{borderColor: pal.borderLight}} /><div className="border-l" style={{borderColor: pal.borderLight}} /><div className="border-l" style={{borderColor: pal.borderLight}} />
                  </div>
                ))}
              </div>
            </div>
          </div>

          <div className="px-1.5 py-1 border text-center text-[4px] shrink-0" style={{backgroundColor: pal.tint, borderColor: pal.borderLight, color: pal.inkMuted}}>
            {biText(
              lang,
              'Présentez-vous 15 min avant votre rendez-vous avec vos anciens bilans, ordonnances et ce carnet.',
              'Arrive 15 minutes early with prior lab results, prescriptions, and this booklet.',
            )}
          </div>
        </div>
        <Footer />
      </div>
    );
  }

  // ==================== 8. BACK COVER (CALM EDITORIAL) ====================
  const isExecBack = config.coverStyle !== 'editorial';
  const webEmail = [config.email, config.website].filter(Boolean).join('  ·  ');

  return (
    <div className="relative h-full w-full bg-white flex overflow-hidden select-none">
      {!isExecBack && (
        <div className="order-last flex h-full shrink-0">
          <div className="w-[2px] h-full" style={{backgroundColor: pal.accent}} />
          <div className="w-[22px] h-full" style={{backgroundColor: pal.primary}} />
        </div>
      )}
      <div className="flex-1 min-w-0 flex flex-col justify-between h-full">
        {isExecBack && <div className="h-[10px] w-full shrink-0" style={{backgroundColor: pal.primary}} />}

        <div className="flex-1 px-[11%] py-[9%] flex flex-col items-center justify-between text-center min-h-0">
          <div className="flex flex-col items-center gap-2">
            <CrossSealSvg color={pal.primary} size={compact ? 26 : 34} />
            <div
              className={`font-display font-bold uppercase tracking-widest mt-1 ${
                compact ? 'text-[8.5px]' : 'text-[10.5px]'
              }`}
              style={{color: pal.primaryDark}}
            >
              {biText(lang, 'Horaires & Services', 'Clinic Hours & Departments')}
            </div>
            <div className="w-10 h-[1px]" style={{backgroundColor: pal.borderLight}} />
          </div>

          <div className="space-y-2 w-full">
            <div className={`${compact ? 'text-[6.2px]' : 'text-[7.8px]'} leading-snug`}>
              {lang !== 'EN' && <div className="font-semibold" style={{color: pal.ink}}>{config.clinicHoursFr}</div>}
              {lang !== 'FR' && <div style={{color: pal.inkMuted}}>{config.clinicHoursEn}</div>}
            </div>
            <div className={`${compact ? 'text-[5.5px]' : 'text-[6.8px]'} leading-relaxed px-2`} style={{color: pal.inkFaint}}>
              {lang !== 'EN' && <div>{config.departmentsNoteFr}</div>}
              {lang === 'BOTH' && <div className="mt-0.5">{config.departmentsNoteEn}</div>}
              {lang === 'EN' && <div>{config.departmentsNoteEn}</div>}
            </div>
          </div>

          <div className="w-full py-3.5 px-3 text-white" style={{backgroundColor: pal.primary}}>
            <div className={`${compact ? 'text-[5.2px]' : 'text-[6.4px]'} uppercase tracking-widest text-slate-200/90`}>
              {biText(lang, 'Urgences & Ambulance 24h/24', '24/7 Emergency & Ambulance')}
            </div>
            <div className={`font-mono font-bold mt-1 leading-none ${compact ? 'text-[12px]' : 'text-[15.5px]'}`}>
              {config.emergencyPhone || config.phone || '—'}
            </div>
            {config.phone && config.emergencyPhone && config.phone !== config.emergencyPhone && (
              <div className={`${compact ? 'text-[5px]' : 'text-[6.2px]'} text-slate-300 mt-1`}>
                {biText(lang, 'Accueil', 'Reception')}: {config.phone}
              </div>
            )}
          </div>

          <div className="space-y-0.5 w-full">
            <div className={`${compact ? 'text-[5px]' : 'text-[6px]'} uppercase tracking-widest`} style={{color: pal.inkFaint}}>
              {biText(lang, 'En cas de perte, retourner à', 'If found, please return to')}
            </div>
            <div className={`font-display font-bold ${compact ? 'text-[8px]' : 'text-[10.5px]'}`} style={{color: pal.primaryDark}}>
              {config.hospitalName}
            </div>
            {config.address && <div className={`${compact ? 'text-[5.4px]' : 'text-[6.6px]'}`} style={{color: pal.inkMuted}}>{config.address}</div>}
            {webEmail && <div className={`${compact ? 'text-[5px]' : 'text-[6px]'}`} style={{color: pal.inkFaint}}>{webEmail}</div>}
          </div>

          <div className="w-full pt-3 border-t space-y-2" style={{borderColor: pal.borderLight}}>
            <div className="grid grid-cols-[58%_42%] gap-3 items-center text-left">
              <div className={`${compact ? 'text-[5.2px]' : 'text-[6.4px]'} space-y-1.5`} style={{color: pal.inkMuted}}>
                <div>{biText(lang, 'Délivré le :', 'Issued:')} _______________</div>
                <div>{biText(lang, 'N° Carnet :', 'Book No.:')} _____________</div>
                <div>{biText(lang, 'Établi par :', 'Issued by:')} ____________</div>
              </div>
              <div
                className={`border border-dashed h-12 flex items-center justify-center p-1 text-center ${
                  compact ? 'text-[4.6px]' : 'text-[5.6px]'
                }`}
                style={{borderColor: pal.border, color: pal.inkFaint}}
              >
                {biText(lang, 'Cachet Officiel', 'Hospital Stamp')}
              </div>
            </div>
            <div className={`${compact ? 'text-[4.8px]' : 'text-[5.8px]'} italic text-center`} style={{color: pal.inkFaint}}>
              {biText(lang, config.footerNoticeFr, config.footerNoticeEn, ' · ')}
            </div>
            {config.showPageNumbers && (
              <div className={`font-mono text-center ${compact ? 'text-[5px]' : 'text-[6px]'}`} style={{color: pal.inkFaint}}>
                {page.pageNumber} / {totalPages}
              </div>
            )}
          </div>
        </div>

        {isExecBack && <div className="h-[8px] w-full shrink-0" style={{backgroundColor: pal.primary}} />}
      </div>
    </div>
  );
}

type StudioTab = 'hospital' | 'style' | 'copy';

export function HospitalBookDesignerView({
  branding,
  patients = [],
  onToast,
}: HospitalBookDesignerViewProps) {
  const [config, setConfig] = useState<HospitalBookConfig>(() => loadSavedTemplateConfig(branding));
  const [activeTab, setActiveTab] = useState<StudioTab>('hospital');
  const [activeIndex, setActiveIndex] = useState(0);
  const [downloading, setDownloading] = useState(false);
  const [selectedPatientId, setSelectedPatientId] = useState<string>('');
  const logoInputRef = useRef<HTMLInputElement | null>(null);
  const hasUserEditedRef = useRef<boolean>(false);
  const hasSavedStorageRef = useRef<boolean>(false);

  useEffect(() => {
    try {
      const exists = Boolean(localStorage.getItem(STORAGE_KEY));
      hasSavedStorageRef.current = exists;
      hasUserEditedRef.current = exists;
    } catch {
      hasSavedStorageRef.current = false;
      hasUserEditedRef.current = false;
    }
  }, []);

  useEffect(() => {
    if (hasSavedStorageRef.current) return;
    setConfig((prev) => ({
      ...prev,
      hospitalName: branding.hospitalName || prev.hospitalName,
      tagline: branding.tagline || prev.tagline,
      address: branding.address || prev.address,
      phone: branding.phone || prev.phone,
      emergencyPhone: branding.emergencyPhone || prev.emergencyPhone,
      email: branding.email || prev.email,
      website: branding.website || prev.website,
      licenseNumber: branding.licenseNumber || prev.licenseNumber,
      regionalDelegation: branding.regionalDelegation || prev.regionalDelegation,
      healthDistrict: branding.healthDistrict || prev.healthDistrict,
      healthArea: branding.healthArea || prev.healthArea,
      logoDataUrl: branding.logoDataUrl || prev.logoDataUrl,
      primaryColor: branding.primaryColor || prev.primaryColor,
    }));
  }, [branding]);

  useEffect(() => {
    if (!hasUserEditedRef.current) return;
    saveTemplateConfig(config);
  }, [config]);

  const pages = useMemo(() => buildBookPageSequence(config), [config]);
  const isTwoUp = config.format !== 'A5';
  const pairs = useMemo(() => (isTwoUp ? buildBookSheetPairs(config) : []), [config, isTwoUp]);
  const totalSlots = isTwoUp ? pairs.length : pages.length;

  useEffect(() => {
    setActiveIndex((prev) => Math.max(0, Math.min(prev, Math.max(0, totalSlots - 1))));
  }, [totalSlots]);

  useEffect(() => {
    let styleEl = document.getElementById(BOOK_PRINT_STYLE_ID) as HTMLStyleElement | null;
    if (!styleEl) {
      styleEl = document.createElement('style');
      styleEl.id = BOOK_PRINT_STYLE_ID;
      document.head.appendChild(styleEl);
    }
    const rule = isTwoUp
      ? '@page { size: A4 landscape; margin: 0mm; }'
      : '@page { size: A5 portrait; margin: 0mm; }';
    styleEl.textContent = `@media print { ${rule} }`;
    return () => {
      styleEl?.remove();
    };
  }, [isTwoUp]);

  const update = <K extends keyof HospitalBookConfig>(key: K, value: HospitalBookConfig[K]) => {
    if (key !== 'prefilledPatient') {
      hasUserEditedRef.current = true;
      hasSavedStorageRef.current = true;
    }
    setConfig((prev) => ({...prev, [key]: value}));
  };

  const handleResetFromBranding = () => {
    const fresh = buildDefaultHospitalBookConfig(branding);
    hasUserEditedRef.current = true;
    hasSavedStorageRef.current = true;
    setConfig((prev) => ({
      ...fresh,
      format: prev.format,
      language: prev.language,
      theme: prev.theme,
      watermarkStyle: prev.watermarkStyle,
      watermarkOpacity: prev.watermarkOpacity,
      notesLayout: prev.notesLayout,
      consultationPages: prev.consultationPages,
      prefilledPatient: prev.prefilledPatient,
    }));
    onToast?.('Hospital details synced from Letterhead & Brand settings.');
  };

  const handleLogoUpload = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    if (file.size > 2 * 1024 * 1024) {
      onToast?.('Logo must be under 2 MB.');
      return;
    }
    const reader = new FileReader();
    reader.onload = () => {
      if (typeof reader.result === 'string') {
        update('logoDataUrl', reader.result);
      }
    };
    reader.readAsDataURL(file);
    e.target.value = '';
  };

  const handlePatientSelect = (id: string) => {
    setSelectedPatientId(id);
    const match = patients.find((p) => String(p.id) === id) ?? null;
    update('prefilledPatient', match);
    if (match) setActiveIndex(0);
  };

  const handleDownloadPdf = async () => {
    setDownloading(true);
    try {
      const fileName = await downloadHospitalBookPdf(config);
      onToast?.(`Downloaded ${fileName}`);
    } catch {
      onToast?.('Could not generate the Hospital Book PDF.');
    } finally {
      setDownloading(false);
    }
  };

  const formatOptions: Array<{id: HospitalBookFormat; title: string; meta: string}> = [
    {id: 'A5', title: 'A5 Single', meta: '148×210 mm'},
    {id: 'A5_2UP_SIDE_BY_SIDE', title: '2×A5 Cut', meta: 'A4 · Side-by-Side'},
    {id: 'A5_2UP_BOOKLET', title: '2×A5 Booklet', meta: 'A4 · Fold & Staple'},
  ];

  const currentPair = isTwoUp ? pairs[activeIndex] ?? pairs[0] : null;
  const currentPage = !isTwoUp ? pages[activeIndex] ?? pages[0] : null;
  const paddedBookletCount = config.format === 'A5_2UP_BOOKLET' ? pairs.length * 2 : pages.length;
  const downloadLabel =
    config.format === 'A5'
      ? 'Download A5 PDF'
      : config.format === 'A5_2UP_BOOKLET'
        ? 'Download Booklet PDF'
        : 'Download 2×A5 PDF';

  const jumpToKind = (kind: BookPageSpec['kind']) => {
    if (!isTwoUp) {
      const idx = pages.findIndex((p) => p.kind === kind);
      if (idx >= 0) setActiveIndex(idx);
    } else {
      const idx = pairs.findIndex((pr) => pr.left?.kind === kind || pr.right?.kind === kind);
      if (idx >= 0) setActiveIndex(idx);
    }
  };

  return (
    <div className="w-full">
      {/* Screen Workspace */}
      <div className="no-print max-w-7xl w-full mx-auto px-4 sm:px-6 lg:px-8 py-6 flex flex-col gap-5">
        {/* Clean Institutional Header */}
        <div className="flex flex-col sm:flex-row sm:items-end sm:justify-between gap-3 border-b border-slate-200 pb-4">
          <div className="flex items-start gap-3">
            <BookOpen className="w-7 h-7 text-teal-600 shrink-0 mt-0.5" />
            <div>
              <h2 className="font-display text-xl font-bold tracking-tight text-[#0F2942]">
                Hospital Book Designer
              </h2>
              <p className="text-sm text-slate-600 mt-0.5">
                Print-ready bilingual patient booklet (Carnet de Santé) with watermark, vector medical icons, and binding gutters.
              </p>
            </div>
          </div>
          <div className="flex items-center gap-2 shrink-0">
            <button
              type="button"
              onClick={() => window.print()}
              className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-semibold rounded-md border border-slate-300 bg-white text-slate-700 hover:bg-slate-50 transition-colors whitespace-nowrap shrink-0 cursor-pointer"
            >
              <Printer className="w-3.5 h-3.5" />
              Print
            </button>
            <button
              type="button"
              onClick={() => void handleDownloadPdf()}
              disabled={downloading}
              className="inline-flex items-center gap-1.5 px-4 py-2 text-xs font-semibold rounded-md bg-[#0F2942] text-white hover:bg-[#173A5C] disabled:opacity-60 transition-colors whitespace-nowrap shrink-0 cursor-pointer"
            >
              {downloading ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : <Download className="w-3.5 h-3.5" />}
              {downloading ? 'Generating PDF...' : downloadLabel}
            </button>
          </div>
        </div>

        <div className="grid grid-cols-1 xl:grid-cols-12 gap-6 items-start">
          {/* LEFT: Compact Tabbed Configuration Panel */}
          <div className="xl:col-span-5 bg-white border border-slate-200 rounded-md overflow-hidden">
            {/* Format Switcher Always Visible */}
            <div className="p-4 border-b border-slate-200 bg-slate-50 space-y-2.5">
              <div className="flex items-center justify-between">
                <span className="text-[11px] font-bold uppercase tracking-wider text-slate-700">
                  Print Format
                </span>
                <span className="text-[11px] font-mono text-slate-500 tabular-nums">
                  {pages.length} pgs · {isTwoUp ? `${pairs.length} A4 shts` : `${pages.length} A5 shts`}
                </span>
              </div>
              <div className="grid grid-cols-3 gap-1.5">
                {formatOptions.map((opt) => {
                  const active = config.format === opt.id;
                  return (
                    <button
                      key={opt.id}
                      type="button"
                      onClick={() => {
                        update('format', opt.id);
                        setActiveIndex(0);
                      }}
                      className={`text-left px-2.5 py-2 rounded border transition-colors cursor-pointer ${
                        active
                          ? 'border-[#0F2942] bg-[#0F2942] text-white'
                          : 'border-slate-300 bg-white text-slate-700 hover:bg-slate-100'
                      }`}
                    >
                      <div className="text-[11px] font-semibold leading-tight">{opt.title}</div>
                      <div className={`text-[10px] font-mono mt-0.5 leading-tight ${active ? 'text-slate-200' : 'text-slate-500'}`}>
                        {opt.meta}
                      </div>
                    </button>
                  );
                })}
              </div>
              <p className="text-[11px] text-slate-600 leading-snug flex items-start gap-1.5">
                <Scissors className="w-3.5 h-3.5 text-slate-500 shrink-0 mt-0.5" />
                {config.format === 'A5' && <span>1 book page per A5 portrait sheet with alternating binding margins.</span>}
                {config.format === 'A5_2UP_SIDE_BY_SIDE' && <span>Pairs [1|2], [3|4] on A4 landscape. Cut along the center guide line.</span>}
                {config.format === 'A5_2UP_BOOKLET' && (
                  <span>
                    Foldable imposition ({paddedBookletCount} slots{paddedBookletCount === pages.length ? ', exact fit' : ''}). Print{' '}
                    <strong className="font-semibold text-slate-800">Double-Sided · Flip on Short Edge</strong>.
                  </span>
                )}
              </p>
            </div>

            {/* Studio Tabs */}
            <div className="grid grid-cols-3 border-b border-slate-200 bg-white text-xs font-semibold">
              {(
                [
                  {id: 'hospital', label: 'Hospital Info'},
                  {id: 'style', label: 'Style & Watermark'},
                  {id: 'copy', label: 'Pages & Bilingual'},
                ] as const
              ).map((tab) => {
                const active = activeTab === tab.id;
                return (
                  <button
                    key={tab.id}
                    type="button"
                    onClick={() => setActiveTab(tab.id)}
                    className={`py-2.5 px-2 border-b-2 transition-colors cursor-pointer truncate ${
                      active
                        ? 'border-[#0F2942] text-[#0F2942] bg-white'
                        : 'border-transparent text-slate-500 hover:text-slate-800 bg-slate-50/50'
                    }`}
                  >
                    {tab.label}
                  </button>
                );
              })}
            </div>

            {/* TAB 1: Hospital Info */}
            {activeTab === 'hospital' && (
              <div className="p-4 space-y-3">
                <div className="flex items-center justify-between">
                  <span className="text-[11px] font-bold uppercase tracking-wider text-slate-600">
                    Facility Identity
                  </span>
                  <button
                    type="button"
                    onClick={handleResetFromBranding}
                    className="inline-flex items-center gap-1 text-[11px] font-semibold text-[#0F2942] hover:underline cursor-pointer"
                  >
                    <RotateCcw className="w-3 h-3" />
                    Sync from Brand
                  </button>
                </div>

                {/* Logo Upload */}
                <div className="flex items-center gap-3 p-2.5 rounded border border-slate-200 bg-slate-50">
                  <div className="w-11 h-11 rounded border border-slate-200 bg-white flex items-center justify-center overflow-hidden shrink-0">
                    {config.logoDataUrl ? (
                      <img src={config.logoDataUrl} alt="Logo" className="w-full h-full object-contain" />
                    ) : (
                      <CrossSealSvg color="#0F2942" size={30} />
                    )}
                  </div>
                  <div className="flex-1 min-w-0">
                    <div className="text-xs font-semibold text-slate-800">Hospital Logo / Seal</div>
                    <div className="text-[11px] text-slate-500">PNG, JPG, WebP, or SVG · Max 2 MB</div>
                  </div>
                  <input
                    ref={logoInputRef}
                    type="file"
                    accept="image/png,image/jpeg,image/webp,image/svg+xml"
                    onChange={handleLogoUpload}
                    className="hidden"
                  />
                  <button
                    type="button"
                    onClick={() => logoInputRef.current?.click()}
                    className="inline-flex items-center gap-1 px-2.5 py-1.5 text-[11px] font-semibold rounded border border-slate-300 bg-white text-slate-700 hover:bg-slate-50 cursor-pointer shrink-0"
                  >
                    <Upload className="w-3 h-3" />
                    Upload
                  </button>
                  {config.logoDataUrl && (
                    <button
                      type="button"
                      onClick={() => update('logoDataUrl', '')}
                      title="Use default vector crest"
                      className="p-1.5 rounded border border-slate-200 bg-white text-slate-500 hover:text-red-700 hover:border-red-200 cursor-pointer shrink-0"
                    >
                      <Trash2 className="w-3.5 h-3.5" />
                    </button>
                  )}
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                  <label className="sm:col-span-2 block">
                    <span className="text-[11px] font-semibold text-slate-600">Hospital / Clinic Name</span>
                    <input
                      type="text"
                      value={config.hospitalName}
                      onChange={(e) => update('hospitalName', e.target.value)}
                      className="mt-1 w-full rounded border border-slate-300 px-2.5 py-1.5 text-xs text-slate-900 focus:outline-none focus:border-[#0F2942]"
                    />
                  </label>
                  <label className="sm:col-span-2 block">
                    <span className="text-[11px] font-semibold text-slate-600">Tagline / Motto</span>
                    <input
                      type="text"
                      value={config.tagline}
                      onChange={(e) => update('tagline', e.target.value)}
                      className="mt-1 w-full rounded border border-slate-300 px-2.5 py-1.5 text-xs text-slate-900 focus:outline-none focus:border-[#0F2942]"
                    />
                  </label>
                  <label className="sm:col-span-2 block">
                    <span className="text-[11px] font-semibold text-slate-600">Physical Address / P.O. Box</span>
                    <input
                      type="text"
                      value={config.address}
                      onChange={(e) => update('address', e.target.value)}
                      placeholder="B.P. / P.O. Box, Street, City"
                      className="mt-1 w-full rounded border border-slate-300 px-2.5 py-1.5 text-xs text-slate-900 focus:outline-none focus:border-[#0F2942]"
                    />
                  </label>
                  <label className="block">
                    <span className="text-[11px] font-semibold text-slate-600">Reception / Desk Phone</span>
                    <input
                      type="text"
                      value={config.phone}
                      onChange={(e) => update('phone', e.target.value)}
                      placeholder="+237 6XX XXX XXX"
                      className="mt-1 w-full rounded border border-slate-300 px-2.5 py-1.5 text-xs text-slate-900 focus:outline-none focus:border-[#0F2942]"
                    />
                  </label>
                  <label className="block">
                    <span className="text-[11px] font-semibold text-slate-600">24/7 Emergency Line</span>
                    <input
                      type="text"
                      value={config.emergencyPhone}
                      onChange={(e) => update('emergencyPhone', e.target.value)}
                      placeholder="+237 6XX XXX XXX"
                      className="mt-1 w-full rounded border border-slate-300 px-2.5 py-1.5 text-xs text-slate-900 focus:outline-none focus:border-[#0F2942]"
                    />
                  </label>
                  <label className="block">
                    <span className="text-[11px] font-semibold text-slate-600">Email</span>
                    <input
                      type="email"
                      value={config.email}
                      onChange={(e) => update('email', e.target.value)}
                      placeholder="contact@hospital.org"
                      className="mt-1 w-full rounded border border-slate-300 px-2.5 py-1.5 text-xs text-slate-900 focus:outline-none focus:border-[#0F2942]"
                    />
                  </label>
                  <label className="block">
                    <span className="text-[11px] font-semibold text-slate-600">Website</span>
                    <input
                      type="text"
                      value={config.website}
                      onChange={(e) => update('website', e.target.value)}
                      placeholder="www.hospital.org"
                      className="mt-1 w-full rounded border border-slate-300 px-2.5 py-1.5 text-xs text-slate-900 focus:outline-none focus:border-[#0F2942]"
                    />
                  </label>
                  <label className="block">
                    <span className="text-[11px] font-semibold text-slate-600">License / N° Agrément</span>
                    <input
                      type="text"
                      value={config.licenseNumber}
                      onChange={(e) => update('licenseNumber', e.target.value)}
                      placeholder="MINSANTE-XXX"
                      className="mt-1 w-full rounded border border-slate-300 px-2.5 py-1.5 text-xs text-slate-900 focus:outline-none focus:border-[#0F2942]"
                    />
                  </label>
                  <label className="block">
                    <span className="text-[11px] font-semibold text-slate-600">Regional Delegation</span>
                    <input
                      type="text"
                      value={config.regionalDelegation}
                      onChange={(e) => update('regionalDelegation', e.target.value)}
                      placeholder="e.g. Littoral"
                      className="mt-1 w-full rounded border border-slate-300 px-2.5 py-1.5 text-xs text-slate-900 focus:outline-none focus:border-[#0F2942]"
                    />
                  </label>
                  <label className="block">
                    <span className="text-[11px] font-semibold text-slate-600">Health District</span>
                    <input
                      type="text"
                      value={config.healthDistrict}
                      onChange={(e) => update('healthDistrict', e.target.value)}
                      placeholder="e.g. Bonassama"
                      className="mt-1 w-full rounded border border-slate-300 px-2.5 py-1.5 text-xs text-slate-900 focus:outline-none focus:border-[#0F2942]"
                    />
                  </label>
                  <label className="block">
                    <span className="text-[11px] font-semibold text-slate-600">Health Area</span>
                    <input
                      type="text"
                      value={config.healthArea}
                      onChange={(e) => update('healthArea', e.target.value)}
                      placeholder="e.g. Bonabéri"
                      className="mt-1 w-full rounded border border-slate-300 px-2.5 py-1.5 text-xs text-slate-900 focus:outline-none focus:border-[#0F2942]"
                    />
                  </label>
                </div>

                <div className="border-t border-slate-200 pt-3">
                  <label className="block">
                    <span className="text-[11px] font-semibold text-slate-600">Optional Patient Pre-Fill</span>
                    <select
                      value={selectedPatientId}
                      onChange={(e) => handlePatientSelect(e.target.value)}
                      className="mt-1 w-full rounded border border-slate-300 px-2.5 py-1.5 text-xs text-slate-900 bg-white focus:outline-none focus:border-[#0F2942]"
                    >
                      <option value="">Blank booklet (for bulk hospital printing)</option>
                      {patients.map((p) => (
                        <option key={p.id} value={String(p.id)}>
                          {p.fullName} ({p.mrn})
                        </option>
                      ))}
                    </select>
                  </label>
                </div>
              </div>
            )}

            {/* TAB 2: Style & Watermark */}
            {activeTab === 'style' && (
              <div className="p-4 space-y-4">
                <div>
                  <span className="text-[11px] font-bold uppercase tracking-wider text-slate-600 block mb-2">
                    Cover Design
                  </span>
                  <div className="grid grid-cols-2 gap-1.5">
                    {(
                      [
                        {id: 'executive', label: 'Executive Split (Dark Top)'},
                        {id: 'editorial', label: 'Classic White (Spine Band)'},
                      ] as const
                    ).map((cs) => (
                      <button
                        key={cs.id}
                        type="button"
                        onClick={() => {
                          update('coverStyle', cs.id as CoverStyle);
                          setActiveIndex(0);
                        }}
                        className={`px-2.5 py-2 rounded border text-[11px] font-semibold cursor-pointer transition-colors ${
                          config.coverStyle === cs.id
                            ? 'border-[#0F2942] bg-[#0F2942] text-white'
                            : 'border-slate-200 bg-white text-slate-700 hover:bg-slate-50'
                        }`}
                      >
                        {cs.label}
                      </button>
                    ))}
                  </div>
                </div>

                <div>
                  <span className="text-[11px] font-bold uppercase tracking-wider text-slate-600 block mb-2">
                    Institutional Print Palette
                  </span>
                  <div className="grid grid-cols-3 gap-1.5">
                    {BOOK_PALETTE_OPTIONS.map((opt) => {
                      const active = config.theme === opt.id;
                      const swatch = opt.id === 'brand' ? branding.primaryColor || opt.swatch : opt.swatch;
                      return (
                        <button
                          key={opt.id}
                          type="button"
                          onClick={() => update('theme', opt.id as HospitalBookTheme)}
                          className={`flex items-center gap-2 px-2.5 py-2 rounded border text-[11px] font-semibold cursor-pointer transition-colors ${
                            active
                              ? 'border-[#0F2942] bg-slate-100 text-[#0F2942]'
                              : 'border-slate-200 bg-white text-slate-700 hover:bg-slate-50'
                          }`}
                        >
                          <span className="w-3.5 h-3.5 rounded-sm shrink-0 border border-black/10" style={{backgroundColor: swatch}} />
                          <span className="truncate">{opt.label}</span>
                        </button>
                      );
                    })}
                  </div>
                </div>

                {/* Language */}
                <div>
                  <span className="text-[11px] font-bold uppercase tracking-wider text-slate-600 flex items-center gap-1.5 mb-2">
                    <Globe className="w-3.5 h-3.5" />
                    Language / Langue
                  </span>
                  <div className="grid grid-cols-3 gap-1.5">
                    {(
                      [
                        {id: 'BOTH', label: 'FR + EN Bilingual'},
                        {id: 'FR', label: 'Français Only'},
                        {id: 'EN', label: 'English Only'},
                      ] as const
                    ).map((l) => (
                      <button
                        key={l.id}
                        type="button"
                        onClick={() => update('language', l.id as HospitalBookLanguage)}
                        className={`px-2 py-2 rounded border text-[11px] font-semibold cursor-pointer transition-colors ${
                          config.language === l.id
                            ? 'border-[#0F2942] bg-[#0F2942] text-white'
                            : 'border-slate-200 bg-white text-slate-700 hover:bg-slate-50'
                        }`}
                      >
                        {l.label}
                      </button>
                    ))}
                  </div>
                </div>

                {/* Watermark */}
                <div className="border-t border-slate-200 pt-3 space-y-2.5">
                  <span className="text-[11px] font-bold uppercase tracking-wider text-slate-600 block">
                    Page Watermark
                  </span>
                  <div className="grid grid-cols-2 gap-1.5">
                    {(
                      [
                        {id: 'logo', label: 'Logo / Seal Crest'},
                        {id: 'text', label: 'Diagonal Hospital Name'},
                        {id: 'cross', label: 'Medical Cross Seal'},
                        {id: 'none', label: 'No Watermark'},
                      ] as const
                    ).map((w) => (
                      <button
                        key={w.id}
                        type="button"
                        onClick={() => update('watermarkStyle', w.id as WatermarkStyle)}
                        className={`px-2.5 py-1.5 rounded border text-[11px] font-semibold cursor-pointer transition-colors ${
                          config.watermarkStyle === w.id
                            ? 'border-[#0F2942] bg-slate-100 text-[#0F2942]'
                            : 'border-slate-200 bg-white text-slate-600 hover:bg-slate-50'
                        }`}
                      >
                        {w.label}
                      </button>
                    ))}
                  </div>
                  {config.watermarkStyle !== 'none' && (
                    <label className="block pt-1">
                      <div className="flex justify-between text-[11px] text-slate-600 mb-1">
                        <span>Watermark Density</span>
                        <span className="font-mono font-semibold tabular-nums">
                          {Math.round(config.watermarkOpacity * 100)}%
                        </span>
                      </div>
                      <input
                        type="range"
                        min={0.03}
                        max={0.14}
                        step={0.01}
                        value={config.watermarkOpacity}
                        onChange={(e) => update('watermarkOpacity', Number(e.target.value))}
                        className="w-full accent-[#0F2942]"
                      />
                    </label>
                  )}
                </div>

                {/* Consultation Notes Layout */}
                <div className="border-t border-slate-200 pt-3 space-y-2">
                  <span className="text-[11px] font-bold uppercase tracking-wider text-slate-600 block">
                    Consultation Notes Style
                  </span>
                  <div className="grid grid-cols-2 gap-1.5">
                    {(
                      [
                        {id: 'cards', label: 'Structured SOAP Blocks (3/pg)'},
                        {id: 'lined', label: 'Ruled Clinical Ledger'},
                      ] as const
                    ).map((n) => (
                      <button
                        key={n.id}
                        type="button"
                        onClick={() => update('notesLayout', n.id as NotesLayoutStyle)}
                        className={`px-2.5 py-1.5 rounded border text-[11px] font-semibold cursor-pointer transition-colors ${
                          config.notesLayout === n.id
                            ? 'border-[#0F2942] bg-slate-100 text-[#0F2942]'
                            : 'border-slate-200 bg-white text-slate-600 hover:bg-slate-50'
                        }`}
                      >
                        {n.label}
                      </button>
                    ))}
                  </div>
                </div>

                <div className="border-t border-slate-200 pt-3 space-y-1.5">
                  <label className="flex items-center gap-2 text-xs text-slate-700 cursor-pointer">
                    <input
                      type="checkbox"
                      checked={config.showMinistryHeader}
                      onChange={(e) => update('showMinistryHeader', e.target.checked)}
                      className="rounded border-slate-300"
                    />
                    Show Republic & Ministry of Public Health header
                  </label>
                  <label className="flex items-center gap-2 text-xs text-slate-700 cursor-pointer">
                    <input
                      type="checkbox"
                      checked={config.showPageNumbers}
                      onChange={(e) => update('showPageNumbers', e.target.checked)}
                      className="rounded border-slate-300"
                    />
                    Show boxed page numbers
                  </label>
                  {isTwoUp && (
                    <label className="flex items-center gap-2 text-xs text-slate-700 cursor-pointer">
                      <input
                        type="checkbox"
                        checked={config.showCutGuide}
                        onChange={(e) => update('showCutGuide', e.target.checked)}
                        className="rounded border-slate-300"
                      />
                      Show center {config.format === 'A5_2UP_BOOKLET' ? 'FOLD / PLIER' : 'CUT / COUPER'} line
                    </label>
                  )}
                </div>
              </div>
            )}

            {/* TAB 3: Pages & Bilingual Copy */}
            {activeTab === 'copy' && (
              <div className="p-4 space-y-3">
                <div className="grid grid-cols-2 gap-x-3 gap-y-1.5">
                  <label className="col-span-2 flex items-center justify-between text-xs font-semibold text-slate-700 bg-slate-50 px-2.5 py-2 rounded border border-slate-200">
                    <span>Consultation Notes Pages</span>
                    <input
                      type="number"
                      min={1}
                      max={40}
                      value={config.consultationPages}
                      onChange={(e) =>
                        update('consultationPages', Math.max(1, Math.min(40, Number(e.target.value) || 1)))
                      }
                      className="w-16 rounded border border-slate-300 px-2 py-1 text-xs font-mono text-center bg-white"
                    />
                  </label>
                  <label className="flex items-center gap-2 text-xs text-slate-700 cursor-pointer">
                    <input type="checkbox" checked={config.includeEmergencyPage} onChange={(e) => update('includeEmergencyPage', e.target.checked)} />
                    Emergency & Vaccines
                  </label>
                  <label className="flex items-center gap-2 text-xs text-slate-700 cursor-pointer">
                    <input type="checkbox" checked={config.includeHistoryPage} onChange={(e) => update('includeHistoryPage', e.target.checked)} />
                    Medical History
                  </label>
                  <label className="flex items-center gap-2 text-xs text-slate-700 cursor-pointer">
                    <input type="checkbox" checked={config.includeVitalsPage} onChange={(e) => update('includeVitalsPage', e.target.checked)} />
                    Vitals Chart
                  </label>
                  <label className="flex items-center gap-2 text-xs text-slate-700 cursor-pointer">
                    <input type="checkbox" checked={config.includeLabsPage} onChange={(e) => update('includeLabsPage', e.target.checked)} />
                    Lab & Imaging Log
                  </label>
                  <label className="flex items-center gap-2 text-xs text-slate-700 cursor-pointer">
                    <input type="checkbox" checked={config.includeAppointmentsPage} onChange={(e) => update('includeAppointmentsPage', e.target.checked)} />
                    Appts & Referrals
                  </label>
                  <label className="flex items-center gap-2 text-xs text-slate-700 cursor-pointer">
                    <input type="checkbox" checked={config.includeBackCover} onChange={(e) => update('includeBackCover', e.target.checked)} />
                    Back Cover
                  </label>
                </div>

                <div className="border-t border-slate-200 pt-3 grid grid-cols-1 gap-2">
                  <div className="grid grid-cols-2 gap-2">
                    <label className="block">
                      <span className="text-[11px] font-semibold text-slate-600">Title (FR)</span>
                      <input type="text" value={config.bookTitleFr} onChange={(e) => update('bookTitleFr', e.target.value)} className="mt-1 w-full rounded border border-slate-300 px-2 py-1 text-xs" />
                    </label>
                    <label className="block">
                      <span className="text-[11px] font-semibold text-slate-600">Title (EN)</span>
                      <input type="text" value={config.bookTitleEn} onChange={(e) => update('bookTitleEn', e.target.value)} className="mt-1 w-full rounded border border-slate-300 px-2 py-1 text-xs" />
                    </label>
                  </div>
                  <div className="grid grid-cols-2 gap-2">
                    <label className="block">
                      <span className="text-[11px] font-semibold text-slate-600">Subtitle (FR)</span>
                      <input type="text" value={config.bookSubtitleFr} onChange={(e) => update('bookSubtitleFr', e.target.value)} className="mt-1 w-full rounded border border-slate-300 px-2 py-1 text-xs" />
                    </label>
                    <label className="block">
                      <span className="text-[11px] font-semibold text-slate-600">Subtitle (EN)</span>
                      <input type="text" value={config.bookSubtitleEn} onChange={(e) => update('bookSubtitleEn', e.target.value)} className="mt-1 w-full rounded border border-slate-300 px-2 py-1 text-xs" />
                    </label>
                  </div>
                  <label className="block">
                    <span className="text-[11px] font-semibold text-slate-600">Clinic Hours (FR)</span>
                    <input type="text" value={config.clinicHoursFr} onChange={(e) => update('clinicHoursFr', e.target.value)} className="mt-1 w-full rounded border border-slate-300 px-2 py-1 text-xs" />
                  </label>
                  <label className="block">
                    <span className="text-[11px] font-semibold text-slate-600">Clinic Hours (EN)</span>
                    <input type="text" value={config.clinicHoursEn} onChange={(e) => update('clinicHoursEn', e.target.value)} className="mt-1 w-full rounded border border-slate-300 px-2 py-1 text-xs" />
                  </label>
                  <label className="block">
                    <span className="text-[11px] font-semibold text-slate-600">Departments (FR, · separated)</span>
                    <input type="text" value={config.departmentsNoteFr} onChange={(e) => update('departmentsNoteFr', e.target.value)} className="mt-1 w-full rounded border border-slate-300 px-2 py-1 text-xs" />
                  </label>
                  <label className="block">
                    <span className="text-[11px] font-semibold text-slate-600">Departments (EN, · separated)</span>
                    <input type="text" value={config.departmentsNoteEn} onChange={(e) => update('departmentsNoteEn', e.target.value)} className="mt-1 w-full rounded border border-slate-300 px-2 py-1 text-xs" />
                  </label>
                  <label className="block">
                    <span className="text-[11px] font-semibold text-slate-600">Footer Return Notice (FR)</span>
                    <input type="text" value={config.footerNoticeFr} onChange={(e) => update('footerNoticeFr', e.target.value)} className="mt-1 w-full rounded border border-slate-300 px-2 py-1 text-xs" />
                  </label>
                  <label className="block">
                    <span className="text-[11px] font-semibold text-slate-600">Footer Return Notice (EN)</span>
                    <input type="text" value={config.footerNoticeEn} onChange={(e) => update('footerNoticeEn', e.target.value)} className="mt-1 w-full rounded border border-slate-300 px-2 py-1 text-xs" />
                  </label>
                </div>
              </div>
            )}
          </div>

          {/* RIGHT: Print-House WYSIWYG Preview */}
          <div className="xl:col-span-7 xl:sticky xl:top-20">
            <div className="bg-white border border-slate-200 rounded-md overflow-hidden">
              <div className="px-4 py-2.5 border-b border-slate-200 flex flex-wrap items-center justify-between gap-2">
                <div className="text-xs text-slate-700 tabular-nums flex items-center gap-1.5">
                  <Activity className="w-3.5 h-3.5 text-[#0F2942]" />
                  <span className="font-bold text-[#0F2942]">Print Preview</span>
                  <span className="text-slate-300">·</span>
                  <span>
                    {isTwoUp
                      ? `Sheet ${activeIndex + 1} / ${pairs.length}`
                      : `Page ${activeIndex + 1} / ${pages.length}`}
                  </span>
                  {config.format === 'A5_2UP_BOOKLET' && currentPair?.sideLabel && (
                    <>
                      <span className="text-slate-300">·</span>
                      <span className="font-medium text-slate-600">{currentPair.sideLabel}</span>
                    </>
                  )}
                </div>

                <div className="flex items-center gap-1">
                  <button
                    type="button"
                    onClick={() => setActiveIndex((i) => Math.max(0, i - 1))}
                    disabled={activeIndex === 0}
                    className="p-1.5 rounded border border-slate-300 bg-white text-slate-700 hover:bg-slate-50 disabled:opacity-40 cursor-pointer"
                    title="Previous"
                  >
                    <ChevronLeft className="w-3.5 h-3.5" />
                  </button>
                  <button
                    type="button"
                    onClick={() => setActiveIndex((i) => Math.min(totalSlots - 1, i + 1))}
                    disabled={activeIndex >= totalSlots - 1}
                    className="p-1.5 rounded border border-slate-300 bg-white text-slate-700 hover:bg-slate-50 disabled:opacity-40 cursor-pointer"
                    title="Next"
                  >
                    <ChevronRight className="w-3.5 h-3.5" />
                  </button>
                </div>
              </div>

              {/* Section Quick-Jump Strip */}
              <div className="px-3 py-2 bg-slate-50 border-b border-slate-200 flex items-center gap-1 overflow-x-auto">
                {(
                  [
                    {kind: 'cover', label: 'Cover', show: true},
                    {kind: 'emergency', label: 'Emergency', show: config.includeEmergencyPage},
                    {kind: 'history', label: 'History', show: config.includeHistoryPage},
                    {kind: 'notes', label: `Notes (${config.consultationPages})`, show: true},
                    {kind: 'vitals', label: 'Vitals', show: config.includeVitalsPage},
                    {kind: 'labs', label: 'Labs', show: config.includeLabsPage},
                    {kind: 'appointments', label: 'Appts', show: config.includeAppointmentsPage},
                    {kind: 'back', label: 'Back', show: config.includeBackCover},
                  ] as const
                )
                  .filter((item) => item.show)
                  .map((item) => {
                    const isHere = isTwoUp
                      ? currentPair?.left?.kind === item.kind || currentPair?.right?.kind === item.kind
                      : currentPage?.kind === item.kind;
                    return (
                      <button
                        key={item.kind}
                        type="button"
                        onClick={() => jumpToKind(item.kind)}
                        className={`px-2.5 py-1 rounded text-[11px] font-semibold whitespace-nowrap shrink-0 cursor-pointer transition-colors ${
                          isHere ? 'bg-[#0F2942] text-white' : 'text-slate-600 hover:bg-slate-200/70'
                        }`}
                      >
                        {item.label}
                      </button>
                    );
                  })}
              </div>

              {/* Flat Drafting Mat (zero glow effects) */}
              <div className="bg-slate-200/60 p-4 sm:p-6">
                {!isTwoUp && currentPage && (
                  <div className="mx-auto w-full max-w-[440px] aspect-[148/210] bg-white border border-slate-400/70 overflow-hidden">
                    <BookPagePreview
                      config={config}
                      page={currentPage}
                      totalPages={pages.length}
                      gutterSide={currentPage.pageNumber % 2 === 1 ? 'left' : 'right'}
                    />
                  </div>
                )}

                {isTwoUp && currentPair && (
                  <div className="w-full aspect-[297/210] bg-white border border-slate-400/70 grid grid-cols-2 relative overflow-hidden">
                    <div className="h-full w-full overflow-hidden">
                      <BookPagePreview
                        config={config}
                        page={currentPair.left}
                        totalPages={pages.length}
                        gutterSide="right"
                        compact
                      />
                    </div>
                    <div className="h-full w-full overflow-hidden">
                      <BookPagePreview
                        config={config}
                        page={currentPair.right}
                        totalPages={pages.length}
                        gutterSide="left"
                        compact
                      />
                    </div>
                    {config.showCutGuide && (
                      <div className="pointer-events-none absolute inset-y-0 left-1/2 -translate-x-1/2 flex flex-col items-center justify-between py-1 z-20">
                        <span className="text-[6.5px] font-mono font-bold text-slate-500 bg-white px-1 leading-none">
                          {config.format === 'A5_2UP_BOOKLET' ? 'FOLD / PLIER' : 'CUT / COUPER'}
                        </span>
                        <div className="flex-1 border-l border-dashed border-slate-400 my-0.5" />
                        <span className="text-[6.5px] font-mono font-bold text-slate-500 bg-white px-1 leading-none">
                          {config.format === 'A5_2UP_BOOKLET' ? 'FOLD / PLIER' : 'CUT / COUPER'}
                        </span>
                      </div>
                    )}
                  </div>
                )}

                <div className="mt-3 flex flex-wrap items-center justify-between gap-2 text-[11px] text-slate-700 font-mono tabular-nums">
                  {isTwoUp && currentPair ? (
                    <>
                      <span>Left: {formatPageLabel(currentPair.left, config.language)}</span>
                      <span>Right: {formatPageLabel(currentPair.right, config.language)}</span>
                    </>
                  ) : (
                    <span>{formatPageLabel(currentPage, config.language)}</span>
                  )}
                </div>
              </div>
            </div>
          </div>
        </div>
      </div>

      {/* Print-Only Full Booklet Output */}
      <div className="hidden print:block">
        {!isTwoUp &&
          pages.map((page) => (
            <div
              key={page.pageNumber}
              className="w-[148mm] h-[210mm] overflow-hidden break-after-page last:break-after-auto bg-white"
            >
              <BookPagePreview
                config={config}
                page={page}
                totalPages={pages.length}
                gutterSide={page.pageNumber % 2 === 1 ? 'left' : 'right'}
              />
            </div>
          ))}
        {isTwoUp &&
          pairs.map((pair) => (
            <div
              key={pair.sheetIndex}
              className="w-[297mm] h-[210mm] grid grid-cols-2 relative overflow-hidden break-after-page last:break-after-auto bg-white"
            >
              <div className="h-full w-full overflow-hidden">
                <BookPagePreview config={config} page={pair.left} totalPages={pages.length} gutterSide="right" compact />
              </div>
              <div className="h-full w-full overflow-hidden">
                <BookPagePreview config={config} page={pair.right} totalPages={pages.length} gutterSide="left" compact />
              </div>
              {config.showCutGuide && (
                <div className="pointer-events-none absolute inset-y-0 left-1/2 -translate-x-1/2 flex flex-col items-center justify-between py-1 z-20">
                  <span className="text-[7px] font-mono text-slate-500 bg-white px-1 leading-none">
                    {config.format === 'A5_2UP_BOOKLET' ? 'FOLD / PLIER' : 'CUT / COUPER'}
                  </span>
                  <div className="flex-1 border-l border-dashed border-slate-400 my-0.5" />
                  <span className="text-[7px] font-mono text-slate-500 bg-white px-1 leading-none">
                    {config.format === 'A5_2UP_BOOKLET' ? 'FOLD / PLIER' : 'CUT / COUPER'}
                  </span>
                </div>
              )}
            </div>
          ))}
      </div>
    </div>
  );
}
