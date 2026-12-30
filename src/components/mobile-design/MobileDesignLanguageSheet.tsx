/**
 * @module components/mobile-design/MobileDesignLanguageSheet
 *
 * Interactive 20-language, bilingual pair, RTL direction, and reading-size
 * sheet inside the mobile app design preview. Wired directly to the live
 * `useLanguage()` context so switching languages translates both the preview
 * phone frame and the surrounding OPES CDMS app immediately.
 */
import {useMemo, useState} from 'react';
import {Check, Languages, Search, X} from 'lucide-react';
import {FORM_LANGUAGES, type FormLanguageCode} from '../../shared/form-languages.ts';
import {useLanguage} from '../../contexts/LanguageContext.tsx';

export interface MobileDesignLanguageSheetProps {
  textScale: '16px' | '19px' | '20px';
  onChangeTextScale: (next: '16px' | '19px' | '20px') => void;
  onClose: () => void;
}

export function MobileDesignLanguageSheet({
  textScale,
  onChangeTextScale,
  onClose,
}: MobileDesignLanguageSheetProps) {
  const {primaryLang, secondaryLang, setLanguagePair, t, dir} = useLanguage();
  const [filter, setFilter] = useState('');
  const [mode, setMode] = useState<'primary' | 'secondary'>('primary');

  const filtered = useMemo(() => {
    const q = filter.trim().toLowerCase();
    if (!q) return FORM_LANGUAGES;
    return FORM_LANGUAGES.filter(
      (l) =>
        l.name.toLowerCase().includes(q) ||
        l.nativeName.toLowerCase().includes(q) ||
        l.code.toLowerCase().includes(q) ||
        l.region.toLowerCase().includes(q),
    );
  }, [filter]);

  const handleSelect = (code: FormLanguageCode) => {
    if (mode === 'primary') {
      setLanguagePair(code, secondaryLang === code ? null : secondaryLang);
    } else {
      setLanguagePair(primaryLang, code === primaryLang ? null : code);
    }
  };

  const enFrActive = primaryLang === 'en' && secondaryLang === 'fr';

  return (
    <div dir={dir} className="absolute inset-0 z-40 flex flex-col justify-end">
      <button
        type="button"
        aria-label={t('sig.clear')}
        className="absolute inset-0 bg-slate-900/35 cursor-pointer"
        onClick={onClose}
      />
      <div className="relative z-10 max-h-[86%] bg-white border-t border-slate-200 rounded-t-2xl flex flex-col overflow-hidden">
        <div className="px-4 pt-2.5 pb-3 border-b border-slate-200 space-y-2.5 shrink-0">
          <div className="flex justify-center" aria-hidden="true">
            <span className="w-10 h-1 rounded-full bg-slate-300" />
          </div>
          <div className="flex items-center justify-between gap-2">
            <div className="flex items-center gap-2 min-w-0">
              <Languages className="w-4 h-4 text-navy shrink-0" />
              <span className="text-[16px] font-semibold text-navy truncate">
                {t('lang.heading')} (20)
              </span>
            </div>
            <button
              type="button"
              onClick={onClose}
              aria-label={t('nav.closeMenu')}
              className="w-9 h-9 rounded-lg flex items-center justify-center text-slate-600 hover:bg-slate-100 cursor-pointer shrink-0"
            >
              <X className="w-4 h-4" />
            </button>
          </div>

          {/* Reading Size Controls */}
          <div className="grid grid-cols-3 gap-1.5">
            {(['16px', '19px', '20px'] as const).map((sz) => (
              <button
                key={sz}
                type="button"
                onClick={() => onChangeTextScale(sz)}
                className={`h-9 rounded-lg border text-[12px] font-semibold cursor-pointer ${
                  textScale === sz
                    ? 'bg-navy text-white border-navy'
                    : 'bg-white text-slate-700 border-slate-200'
                }`}
              >
                Aa {sz}
              </button>
            ))}
          </div>

          {/* Bilingual Primary / Secondary Switch + Quick EN+FR */}
          <div className="flex items-center gap-1.5">
            <div className="grid grid-cols-2 flex-1 rounded-lg border border-slate-200 p-0.5 bg-slate-50">
              <button
                type="button"
                onClick={() => setMode('primary')}
                className={`h-8 rounded-md text-[12px] font-semibold cursor-pointer ${
                  mode === 'primary' ? 'bg-navy text-white' : 'text-slate-600'
                }`}
              >
                1st · {primaryLang.toUpperCase()}
              </button>
              <button
                type="button"
                onClick={() => setMode('secondary')}
                className={`h-8 rounded-md text-[12px] font-semibold cursor-pointer ${
                  mode === 'secondary' ? 'bg-navy text-white' : 'text-slate-600'
                }`}
              >
                2nd · {secondaryLang ? secondaryLang.toUpperCase() : 'Off'}
              </button>
            </div>
            <button
              type="button"
              onClick={() =>
                enFrActive ? setLanguagePair('en', null) : setLanguagePair('en', 'fr')
              }
              className={`h-9 px-2.5 rounded-lg border text-[11px] font-bold cursor-pointer shrink-0 ${
                enFrActive
                  ? 'border-navy bg-navy text-white'
                  : 'border-slate-300 bg-white text-navy'
              }`}
            >
              EN+FR
            </button>
          </div>

          <div className="relative">
            <Search className="w-4 h-4 text-slate-400 absolute start-3 top-1/2 -translate-y-1/2 pointer-events-none" />
            <input
              type="search"
              value={filter}
              onChange={(e) => setFilter(e.target.value)}
              placeholder={t('lang.changeLanguage')}
              className="w-full h-10 ps-9 pe-3 rounded-lg border border-slate-200 bg-white text-[14px] text-navy placeholder:text-slate-400 focus:border-navy focus:outline-none"
            />
          </div>
        </div>

        <div className="flex-1 overflow-y-auto divide-y divide-slate-100">
          {mode === 'secondary' && secondaryLang && (
            <button
              type="button"
              onClick={() => setLanguagePair(primaryLang, null)}
              className="w-full min-h-[44px] px-4 py-2 text-start text-[13px] font-semibold text-navy bg-slate-50 hover:bg-slate-100 cursor-pointer"
            >
              Single language only (disable {secondaryLang.toUpperCase()})
            </button>
          )}
          {filtered.map((lang) => {
            const isActive =
              mode === 'primary' ? primaryLang === lang.code : secondaryLang === lang.code;
            return (
              <button
                key={lang.code}
                type="button"
                onClick={() => handleSelect(lang.code)}
                className={`w-full min-h-[46px] px-4 py-2 flex items-center justify-between gap-2 text-start cursor-pointer ${
                  isActive ? 'bg-slate-100' : 'bg-white hover:bg-slate-50'
                }`}
              >
                <div className="min-w-0">
                  <div className="flex items-center gap-1.5">
                    <span dir="ltr" className="font-mono text-[11px] uppercase text-slate-500">
                      {lang.code}
                    </span>
                    <span className="text-[14px] font-semibold text-navy truncate">
                      {lang.nativeName}
                    </span>
                    {lang.dir === 'rtl' && (
                      <span className="text-[11px] font-mono border border-slate-200 bg-slate-50 text-slate-600 px-1 rounded">
                        RTL
                      </span>
                    )}
                  </div>
                  <div className="text-[12px] text-slate-500 truncate">
                    {lang.name} · {lang.region}
                  </div>
                </div>
                {isActive && <Check className="w-4 h-4 text-navy shrink-0" />}
              </button>
            );
          })}
        </div>
      </div>
    </div>
  );
}
