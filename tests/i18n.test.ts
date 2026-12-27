/**
 * @module tests/i18n.test
 *
 * Unit tests verifying OPES CDMS 20-language internationalization integrity,
 * RTL metadata (`ar`, `arz`, `ur`), interpolation, and bilingual pair output.
 */
import {describe, expect, it} from 'vitest';
import {FORM_LANGUAGES} from '../src/shared/form-languages.ts';
import {
  UI_DICT,
  UI_EN,
  isRtlLanguage,
  translateUi,
  translateUiPair,
  type UiKey,
} from '../src/shared/i18n/index.ts';

describe('20-Language Global Internationalization (i18n)', () => {
  it('registers all 20 supported languages with complete non-empty UI bundles', () => {
    expect(FORM_LANGUAGES.length).toBe(20);
    const keys = Object.keys(UI_EN) as UiKey[];
    expect(keys.length).toBeGreaterThanOrEqual(1050);

    for (const meta of FORM_LANGUAGES) {
      const bundle = UI_DICT[meta.code];
      expect(bundle).toBeDefined();
      for (const k of keys) {
        expect(typeof bundle[k]).toBe('string');
        expect(bundle[k].trim().length).toBeGreaterThan(0);
      }
    }
  });

  it('identifies RTL scripts accurately for Arabic, Egyptian Arabic, and Urdu', () => {
    expect(isRtlLanguage('ar')).toBe(true);
    expect(isRtlLanguage('arz')).toBe(true);
    expect(isRtlLanguage('ur')).toBe(true);
    expect(isRtlLanguage('en')).toBe(false);
    expect(isRtlLanguage('fr')).toBe(false);
    expect(isRtlLanguage('zh')).toBe(false);
  });

  it('interpolates variables and renders distinct bilingual pairs cleanly', () => {
    const interpolated = translateUi('dash.fieldsCount', 'en', {count: 14});
    expect(interpolated).toContain('14');

    const pair = translateUiPair('wsx.auditTitle', 'fr', 'ar');
    expect(pair.primary).toBe('Piste d’audit de conformité');
    expect(pair.secondary).toBe('سجل تدقيق الامتثال');
    expect(pair.isRtlPrimary).toBe(false);
    expect(pair.isRtlSecondary).toBe(true);
  });
});
