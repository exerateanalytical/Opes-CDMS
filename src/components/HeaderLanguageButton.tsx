import {useEffect, useRef, useState} from 'react';
import {Check, Globe} from 'lucide-react';
import {
  FORM_LANGUAGES,
  type FormLanguageCode,
} from '../shared/form-languages.ts';
import {useLanguage} from '../contexts/LanguageContext.tsx';

interface HeaderLanguageButtonProps {
  className?: string;
}

const TEXT_SCALE_KEY = 'opes_cdms_text_scale_v1';
type TextScaleOption = 'standard' | 'large' | 'xlarge';

function readInitialTextScale(): TextScaleOption {
  try {
    const saved = window.localStorage.getItem(TEXT_SCALE_KEY);
    if (saved === 'standard' || saved === 'large' || saved === 'xlarge') return saved;
  } catch {
    // ignore storage errors
  }
  return 'large';
}

function applyTextScale(scale: TextScaleOption): void {
  if (typeof document !== 'undefined') {
    document.documentElement.dataset.textScale = scale;
  }
  try {
    window.localStorage.setItem(TEXT_SCALE_KEY, scale);
  } catch {
    // ignore storage errors
  }
}

/**
 * Minimal, flat header language & reading-size selector button showing a Globe icon
 * and short language initials (e.g. "EN", "FR", "AR").
 * Opens a clean 20-language dropdown with one-click EN+FR bilingual mode and
 * 16px / 19px / 20px reading comfort controls.
 */
export function HeaderLanguageButton({className = ''}: HeaderLanguageButtonProps) {
  const [open, setOpen] = useState(false);
  const [textScale, setTextScale] = useState<TextScaleOption>(readInitialTextScale);
  const {primaryLang, secondaryLang, setLanguagePair, t, isRtl} = useLanguage();
  const containerRef = useRef<HTMLDivElement | null>(null);

  useEffect(() => {
    applyTextScale(textScale);
  }, [textScale]);

  useEffect(() => {
    if (!open) return;
    const onClickOutside = (ev: MouseEvent) => {
      if (containerRef.current && !containerRef.current.contains(ev.target as Node)) {
        setOpen(false);
      }
    };
    const onKeyDown = (ev: KeyboardEvent) => {
      if (ev.key === 'Escape') setOpen(false);
    };
    document.addEventListener('mousedown', onClickOutside);
    window.addEventListener('keydown', onKeyDown);
    return () => {
      document.removeEventListener('mousedown', onClickOutside);
      window.removeEventListener('keydown', onKeyDown);
    };
  }, [open]);

  const selectLanguage = (primary: FormLanguageCode, secondary: FormLanguageCode | null) => {
    setLanguagePair(primary, secondary);
    setOpen(false);
  };

  const badgeText = secondaryLang
    ? `${primaryLang.toUpperCase()}+${secondaryLang.toUpperCase()}`
    : primaryLang.toUpperCase();

  return (
    <div ref={containerRef} className={`relative shrink-0 ${className}`}>
      <button
        type="button"
        onClick={() => setOpen((prev) => !prev)}
        aria-label={t('lang.changeLanguage')}
        aria-haspopup="listbox"
        aria-expanded={open}
        title={t('lang.selectLanguageAria')}
        className="inline-flex items-center justify-center gap-1 h-9 px-2 rounded-md border border-slate-200 bg-white text-navy hover:border-navy transition-colors whitespace-nowrap cursor-pointer"
      >
        <Globe className="w-4 h-4 text-teal-600 shrink-0" aria-hidden="true" />
        <span dir="ltr" className="text-xs font-bold tracking-tight leading-none">{badgeText}</span>
      </button>

      {open && (
        <div
          role="listbox"
          aria-label={t('lang.selectLanguageAria')}
          className={`absolute ${isRtl ? 'left-0' : 'right-0'} mt-1.5 w-64 max-h-96 overflow-y-auto bg-white border border-slate-200 rounded-md shadow-lg z-50 py-1`}
        >
          <div className="px-2.5 py-2 border-b border-slate-100 flex items-center justify-between gap-2">
            <span className="text-xs font-semibold text-slate-500">Aa</span>
            <div className="inline-flex items-center rounded-md border border-slate-200 p-0.5 bg-slate-50">
              {(
                [
                  {id: 'standard', label: '16px'},
                  {id: 'large', label: '19px'},
                  {id: 'xlarge', label: '20px'},
                ] as const
              ).map((opt) => (
                <button
                  key={opt.id}
                  type="button"
                  onClick={() => setTextScale(opt.id)}
                  className={`px-2 py-0.5 rounded text-xs font-semibold transition-colors cursor-pointer ${
                    textScale === opt.id
                      ? 'bg-navy text-white'
                      : 'text-slate-600 hover:text-navy'
                  }`}
                >
                  {opt.label}
                </button>
              ))}
            </div>
          </div>
          <div className="px-2.5 py-1.5 border-b border-slate-100 flex items-center justify-between gap-2">
            <span className="text-xs font-semibold uppercase tracking-wider text-slate-400">
              {t('lang.heading')}
            </span>
            <button
              type="button"
              onClick={() =>
                primaryLang === 'en' && secondaryLang === 'fr'
                  ? selectLanguage('en', null)
                  : selectLanguage('en', 'fr')
              }
              title={t('lang.toggleEnFr')}
              className={`px-1.5 py-0.5 rounded-sm border text-xs font-bold cursor-pointer ${
                primaryLang === 'en' && secondaryLang === 'fr'
                  ? 'border-navy-hover bg-navy-hover text-white'
                  : 'border-slate-300 bg-white text-navy-hover hover:bg-slate-50'
              }`}
            >
              EN+FR
            </button>
          </div>
          {FORM_LANGUAGES.map((lang) => {
            const active = primaryLang === lang.code && !secondaryLang;
            const isPrimary = primaryLang === lang.code;
            return (
              <button
                key={lang.code}
                type="button"
                role="option"
                aria-selected={active}
                onClick={() => selectLanguage(lang.code, null)}
                className={`w-full px-2.5 py-1.5 text-start flex items-center justify-between gap-2 text-xs hover:bg-slate-50 cursor-pointer ${
                  isPrimary ? 'bg-slate-50 font-semibold text-navy' : 'text-slate-700'
                }`}
              >
                <span className="min-w-0 truncate">
                  <span dir="ltr" className="font-mono text-xs uppercase text-slate-400 me-1.5">
                    {lang.code}
                  </span>
                  <span>{lang.nativeName}</span>
                  {lang.nativeName !== lang.name && (
                    <span className="text-xs text-slate-400 ms-1">({lang.name})</span>
                  )}
                </span>
                {active && <Check className="w-3.5 h-3.5 text-teal-600 shrink-0" />}
              </button>
            );
          })}
        </div>
      )}
    </div>
  );
}
