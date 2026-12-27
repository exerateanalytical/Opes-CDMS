import {
  getLanguageMeta,
  isRtlLanguage,
  isValidFormLanguage,
  type FormLanguageCode,
} from '../form-languages.ts';
import {
  FORM_CONTROLS_DICT,
  FORM_CONTROLS_EN,
  type FormControlsKey,
} from './form-controls.ts';
import {
  PUBLIC_CHROME_DICT,
  PUBLIC_CHROME_EN,
  type PublicChromeKey,
} from './public-chrome.ts';
import {
  PUBLIC_PAGES_DICT,
  PUBLIC_PAGES_EN,
  type PublicPagesKey,
} from './public-pages.ts';
import {
  WORKSPACE_DICT,
  WORKSPACE_EN,
  type WorkspaceKey,
} from './workspace.ts';
import {
  WORKSPACE_EXTRA_DICT,
  WORKSPACE_EXTRA_EN,
  type WorkspaceExtraKey,
} from './workspace-extra.ts';
import {
  PUBLIC_COPY_DICT,
  PUBLIC_COPY_EN,
  type PublicCopyKey,
} from './public-copy.ts';
import {
  PUBLIC_PORTALS_DICT,
  PUBLIC_PORTALS_EN,
  type PublicPortalsKey,
} from './public-portals.ts';
import {
  DOCTOR_FLOW_DICT,
  DOCTOR_FLOW_EN,
  type DoctorFlowKey,
} from './doctor-flow.ts';
import {
  WORKSPACE_SCREENS_DICT,
  WORKSPACE_SCREENS_EN,
  type WorkspaceScreensKey,
} from './workspace-screens.ts';
import {
  PUBLIC_FAQS_CATEGORIES,
  PUBLIC_FAQS_DICT,
  PUBLIC_FAQS_EN,
  PUBLIC_FAQS_KEYS,
  getLocalizedFaqs,
  type LocalizedFaqEntry,
  type PublicFaqId,
} from './public-faqs.ts';

export type UiKey =
  | FormControlsKey
  | PublicChromeKey
  | PublicPagesKey
  | WorkspaceKey
  | WorkspaceExtraKey
  | PublicCopyKey
  | PublicPortalsKey
  | DoctorFlowKey
  | WorkspaceScreensKey;

export type UiBundle = Record<UiKey, string>;

export const UI_EN: UiBundle = {
  ...FORM_CONTROLS_EN,
  ...PUBLIC_CHROME_EN,
  ...PUBLIC_PAGES_EN,
  ...WORKSPACE_EN,
  ...WORKSPACE_EXTRA_EN,
  ...PUBLIC_COPY_EN,
  ...PUBLIC_PORTALS_EN,
  ...DOCTOR_FLOW_EN,
  ...WORKSPACE_SCREENS_EN,
};

function mergeLang(lang: Exclude<FormLanguageCode, 'en'>): UiBundle {
  return {
    ...FORM_CONTROLS_DICT[lang],
    ...PUBLIC_CHROME_DICT[lang],
    ...PUBLIC_PAGES_DICT[lang],
    ...WORKSPACE_DICT[lang],
    ...WORKSPACE_EXTRA_DICT[lang],
    ...PUBLIC_COPY_DICT[lang],
    ...PUBLIC_PORTALS_DICT[lang],
    ...DOCTOR_FLOW_DICT[lang],
    ...WORKSPACE_SCREENS_DICT[lang],
  };
}

export const UI_DICT: Record<FormLanguageCode, UiBundle> = {
  en: UI_EN,
  zh: mergeLang('zh'),
  hi: mergeLang('hi'),
  es: mergeLang('es'),
  ar: mergeLang('ar'),
  fr: mergeLang('fr'),
  bn: mergeLang('bn'),
  pt: mergeLang('pt'),
  id: mergeLang('id'),
  ur: mergeLang('ur'),
  ru: mergeLang('ru'),
  de: mergeLang('de'),
  ja: mergeLang('ja'),
  pcm: mergeLang('pcm'),
  arz: mergeLang('arz'),
  mr: mergeLang('mr'),
  vi: mergeLang('vi'),
  te: mergeLang('te'),
  sw: mergeLang('sw'),
  ha: mergeLang('ha'),
};

export function interpolateUi(
  template: string,
  vars?: Record<string, string | number>,
): string {
  if (!vars) return template;
  return template.replace(/\{([a-zA-Z0-9_]+)\}/g, (match, key) => {
    const val = vars[key];
    return val === undefined || val === null ? match : String(val);
  });
}

/**
 * Deterministic 20-language UI translation lookup with optional `{var}` interpolation.
 * Guarantees a non-empty string for every registered `UiKey`.
 */
export function translateUi(
  key: UiKey,
  lang: FormLanguageCode = 'en',
  vars?: Record<string, string | number>,
): string {
  const resolvedLang = isValidFormLanguage(lang) ? lang : 'en';
  const bundle = UI_DICT[resolvedLang] ?? UI_DICT.en;
  const raw = bundle[key] || UI_DICT.en[key] || String(key);
  return interpolateUi(raw, vars);
}

/**
 * Formats a UI key in single native language or bilingual mode (only when `secondaryLang` is explicitly set).
 */
export function translateUiPair(
  key: UiKey,
  primaryLang: FormLanguageCode = 'en',
  secondaryLang?: FormLanguageCode | null,
  vars?: Record<string, string | number>,
): {
  primary: string;
  secondary: string | null;
  isRtlPrimary: boolean;
  isRtlSecondary: boolean;
} {
  const primary = translateUi(key, primaryLang, vars);
  if (!secondaryLang || secondaryLang === primaryLang) {
    return {
      primary,
      secondary: null,
      isRtlPrimary: isRtlLanguage(primaryLang),
      isRtlSecondary: false,
    };
  }
  const secondary = translateUi(key, secondaryLang, vars);
  return {
    primary,
    secondary: secondary && secondary !== primary ? secondary : null,
    isRtlPrimary: isRtlLanguage(primaryLang),
    isRtlSecondary: isRtlLanguage(secondaryLang),
  };
}

export {
  FORM_CONTROLS_DICT,
  FORM_CONTROLS_EN,
  PUBLIC_CHROME_DICT,
  PUBLIC_CHROME_EN,
  PUBLIC_COPY_DICT,
  PUBLIC_COPY_EN,
  PUBLIC_FAQS_CATEGORIES,
  PUBLIC_FAQS_DICT,
  PUBLIC_FAQS_EN,
  PUBLIC_FAQS_KEYS,
  PUBLIC_PAGES_DICT,
  PUBLIC_PAGES_EN,
  PUBLIC_PORTALS_DICT,
  PUBLIC_PORTALS_EN,
  WORKSPACE_DICT,
  WORKSPACE_EN,
  WORKSPACE_EXTRA_DICT,
  WORKSPACE_EXTRA_EN,
  getLanguageMeta,
  getLocalizedFaqs,
  isRtlLanguage,
  isValidFormLanguage,
};
export type {
  FormControlsKey,
  LocalizedFaqEntry,
  PublicChromeKey,
  PublicCopyKey,
  PublicFaqId,
  PublicPagesKey,
  PublicPortalsKey,
  WorkspaceExtraKey,
  WorkspaceKey,
};
