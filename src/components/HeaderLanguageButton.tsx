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

/**
 * Minimal, flat header language selector button showing only a bare Globe icon
 * and short language initials (e.g. "EN", "FR", "AR").
 * Opens a clean 20-language dropdown with one-click EN+FR bilingual mode.
 */
export function HeaderLanguageButton({className = ''}: HeaderLanguageButtonProps) {
  const [open, setOpen] = useState(false);
  const {primaryLang, secondaryLang, setLanguagePair, t, isRtl} = useLanguage();
  const containerRef = useRef<HTMLDivElement | null>(null);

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
        className="inline-flex items-center justify-center gap-1 h-9 px-2 rounded-md border border-slate-200 bg-white text-[#0F2942] hover:border-[#0F2942] transition-colors whitespace-nowrap cursor-pointer"
      >
        <Globe className="w-4 h-4 text-teal-600 shrink-0" aria-hidden="true" />
        <span dir="ltr" className="text-xs font-bold tracking-tight leading-none">{badgeText}</span>
      </button>

      {open && (
        <div
          role="listbox"
          aria-label={t('lang.selectLanguageAria')}
          className={`absolute ${isRtl ? 'left-0' : 'right-0'} mt-1.5 w-60 max-h-80 overflow-y-auto bg-white border border-slate-200 rounded-md z-50 py-1`}
        >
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
                  ? 'border-[#0B2545] bg-[#0B2545] text-white'
                  : 'border-slate-300 bg-white text-[#0B2545] hover:bg-slate-50'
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
                  isPrimary ? 'bg-slate-50 font-semibold text-[#0F2942]' : 'text-slate-700'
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
