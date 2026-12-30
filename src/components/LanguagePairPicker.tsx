import {Globe} from 'lucide-react';
import {
  FORM_LANGUAGES,
  type FormLanguageCode,
} from '../shared/form-languages.ts';
import {translateUi} from '../shared/i18n/index.ts';

interface LanguagePairPickerProps {
  primaryLang: FormLanguageCode;
  secondaryLang: FormLanguageCode | null;
  onChange: (primary: FormLanguageCode, secondary: FormLanguageCode | null) => void;
  compact?: boolean;
}

/**
 * Clean, flat single- or dual-language (bilingual) selector supporting all 20 platform languages.
 * Enables filling forms in one language (e.g., German, Arabic, Swahili) or two at once (e.g., EN + FR).
 */
export function LanguagePairPicker({
  primaryLang,
  secondaryLang,
  onChange,
  compact = false,
}: LanguagePairPickerProps) {
  const isEnFr = primaryLang === 'en' && secondaryLang === 'fr';
  return (
    <div className={`flex flex-wrap items-center gap-1.5 ${compact ? 'text-xs' : 'text-xs'}`}>
      <Globe className="w-3.5 h-3.5 text-slate-700 shrink-0" aria-hidden="true" />
      <select
        value={primaryLang}
        aria-label={translateUi('lang.primaryFormLang', primaryLang)}
        onChange={(e) => {
          const nextPrimary = e.target.value as FormLanguageCode;
          const nextSecondary = secondaryLang === nextPrimary ? null : secondaryLang;
          onChange(nextPrimary, nextSecondary);
        }}
        className="h-7 px-2 rounded-sm border border-slate-300 bg-white text-slate-800 font-medium focus:border-navy-hover focus:outline-none cursor-pointer max-w-[140px]"
      >
        {FORM_LANGUAGES.map((lang) => (
          <option key={lang.code} value={lang.code}>
            {lang.nativeName} ({lang.name})
          </option>
        ))}
      </select>
      <span className="text-slate-400 font-medium">+</span>
      <select
        value={secondaryLang ?? ''}
        aria-label={translateUi('lang.secondaryBilingual', primaryLang)}
        onChange={(e) => {
          const raw = e.target.value;
          onChange(primaryLang, raw ? (raw as FormLanguageCode) : null);
        }}
        className="h-7 px-2 rounded-sm border border-slate-300 bg-white text-slate-700 font-medium focus:border-navy-hover focus:outline-none cursor-pointer max-w-[140px]"
      >
        <option value="">{translateUi('lang.singleLanguage', primaryLang)}</option>
        {FORM_LANGUAGES.filter((l) => l.code !== primaryLang).map((lang) => (
          <option key={lang.code} value={lang.code}>
            {lang.nativeName} ({lang.name})
          </option>
        ))}
      </select>
      <button
        type="button"
        onClick={() => (isEnFr ? onChange('en', null) : onChange('en', 'fr'))}
        className={`h-7 px-2 rounded-sm border font-semibold whitespace-nowrap cursor-pointer ${
          isEnFr
            ? 'border-navy-hover bg-navy-hover text-white'
            : 'border-slate-300 bg-white text-navy-hover hover:bg-slate-50'
        }`}
        title={translateUi('lang.toggleEnFr', primaryLang)}
      >
        EN+FR
      </button>
    </div>
  );
}
