import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useState,
  type ReactNode,
} from 'react';
import {
  formatFormLabel,
  getLanguageMeta,
  getSavedFormLanguagePrefs,
  isRtlLanguage,
  saveFormLanguagePrefs,
  translateClinicalText,
  type FormLanguageCode,
} from '../shared/form-languages.ts';
import {
  LANG_CHANGE_EVENT,
  applyClientSeoLanguage,
  emitLanguageChange,
  getSeoForLang,
} from '../shared/seo-i18n.ts';
import {translateUi, type UiKey} from '../shared/i18n/index.ts';

interface LanguageContextValue {
  primaryLang: FormLanguageCode;
  secondaryLang: FormLanguageCode | null;
  dir: 'ltr' | 'rtl';
  isRtl: boolean;
  setLanguagePair: (primary: FormLanguageCode, secondary: FormLanguageCode | null) => void;
  setPrimaryLang: (primary: FormLanguageCode) => void;
  t: (key: UiKey, vars?: Record<string, string | number>) => string;
  tFor: (lang: FormLanguageCode, key: UiKey, vars?: Record<string, string | number>) => string;
  tClinical: (raw: string) => string;
  formatLabel: (raw: string) => ReturnType<typeof formatFormLabel>;
}

const LanguageContext = createContext<LanguageContextValue | null>(null);

function resolveInitialPrefs(): {
  primaryLang: FormLanguageCode;
  secondaryLang: FormLanguageCode | null;
} {
  try {
    const urlLang = new URLSearchParams(window.location.search).get('lang');
    if (urlLang) {
      const resolved = getSeoForLang(urlLang).lang;
      return {primaryLang: resolved, secondaryLang: null};
    }
  } catch {
    // ignore URL errors in non-browser contexts
  }
  return getSavedFormLanguagePrefs();
}

function applyDocumentLocale(lang: FormLanguageCode): void {
  if (typeof document === 'undefined') return;
  const meta = getLanguageMeta(lang);
  document.documentElement.lang = lang;
  document.documentElement.dir = meta.dir;
  applyClientSeoLanguage(lang);
}

export function LanguageProvider({children}: {children: ReactNode}) {
  const [prefs, setPrefs] = useState(resolveInitialPrefs);

  useEffect(() => {
    applyDocumentLocale(prefs.primaryLang);
    saveFormLanguagePrefs(prefs.primaryLang, prefs.secondaryLang);
  }, [prefs.primaryLang, prefs.secondaryLang]);

  useEffect(() => {
    const onLangEvent = (ev: Event) => {
      const detail = (
        ev as CustomEvent<{
          primaryLang: FormLanguageCode;
          secondaryLang: FormLanguageCode | null;
        }>
      ).detail;
      if (detail?.primaryLang) {
        const nextSecondary =
          detail.secondaryLang && detail.secondaryLang !== detail.primaryLang
            ? detail.secondaryLang
            : null;
        setPrefs((prev) =>
          prev.primaryLang === detail.primaryLang && prev.secondaryLang === nextSecondary
            ? prev
            : {primaryLang: detail.primaryLang, secondaryLang: nextSecondary},
        );
      }
    };
    const onStorage = (ev: StorageEvent) => {
      if (ev.key === 'opes_cdms_form_lang_v1') {
        const saved = getSavedFormLanguagePrefs();
        setPrefs(saved);
      }
    };
    window.addEventListener(LANG_CHANGE_EVENT, onLangEvent);
    window.addEventListener('storage', onStorage);
    return () => {
      window.removeEventListener(LANG_CHANGE_EVENT, onLangEvent);
      window.removeEventListener('storage', onStorage);
    };
  }, []);

  const setLanguagePair = useCallback(
    (primary: FormLanguageCode, secondary: FormLanguageCode | null) => {
      const nextSecondary = secondary && secondary !== primary ? secondary : null;
      setPrefs({primaryLang: primary, secondaryLang: nextSecondary});
      saveFormLanguagePrefs(primary, nextSecondary);
      applyDocumentLocale(primary);
      emitLanguageChange(primary, nextSecondary);
    },
    [],
  );

  const setPrimaryLang = useCallback(
    (primary: FormLanguageCode) => {
      setLanguagePair(primary, null);
    },
    [setLanguagePair],
  );

  const isRtl = isRtlLanguage(prefs.primaryLang);
  const dir: 'ltr' | 'rtl' = isRtl ? 'rtl' : 'ltr';

  const value = useMemo<LanguageContextValue>(
    () => ({
      primaryLang: prefs.primaryLang,
      secondaryLang: prefs.secondaryLang,
      dir,
      isRtl,
      setLanguagePair,
      setPrimaryLang,
      t: (key, vars) => translateUi(key, prefs.primaryLang, vars),
      tFor: (lang, key, vars) => translateUi(key, lang, vars),
      tClinical: (raw) => translateClinicalText(raw, prefs.primaryLang),
      formatLabel: (raw) => formatFormLabel(raw, prefs.primaryLang, prefs.secondaryLang),
    }),
    [prefs.primaryLang, prefs.secondaryLang, dir, isRtl, setLanguagePair, setPrimaryLang],
  );

  return <LanguageContext.Provider value={value}>{children}</LanguageContext.Provider>;
}

/**
 * Access the active 20-language locale across the entire OPES CDMS app.
 * Falls back safely to saved preferences if rendered outside a provider (e.g., isolated tests).
 */
export function useLanguage(): LanguageContextValue {
  const ctx = useContext(LanguageContext);
  if (ctx) return ctx;
  const saved = getSavedFormLanguagePrefs();
  const isRtl = isRtlLanguage(saved.primaryLang);
  return {
    primaryLang: saved.primaryLang,
    secondaryLang: saved.secondaryLang,
    dir: isRtl ? 'rtl' : 'ltr',
    isRtl,
    setLanguagePair: (primary, secondary) => {
      const nextSecondary = secondary && secondary !== primary ? secondary : null;
      saveFormLanguagePrefs(primary, nextSecondary);
      applyDocumentLocale(primary);
      emitLanguageChange(primary, nextSecondary);
    },
    setPrimaryLang: (primary) => {
      saveFormLanguagePrefs(primary, null);
      applyDocumentLocale(primary);
      emitLanguageChange(primary, null);
    },
    t: (key, vars) => translateUi(key, saved.primaryLang, vars),
    tFor: (lang, key, vars) => translateUi(key, lang, vars),
    tClinical: (raw) => translateClinicalText(raw, saved.primaryLang),
    formatLabel: (raw) => formatFormLabel(raw, saved.primaryLang, saved.secondaryLang),
  };
}
