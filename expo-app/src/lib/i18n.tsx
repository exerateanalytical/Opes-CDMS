import {createContext, useCallback, useContext, useEffect, useState, type ReactNode} from 'react';
import {I18nManager} from 'react-native';
import {
  loadMobilePreferences,
  saveMobilePreferences,
  SUPPORTED_MOBILE_LANGUAGES,
} from './offlineCache';

export type MobileTranslationKey =
  | 'tab.home'
  | 'tab.wards'
  | 'tab.scan'
  | 'tab.forms'
  | 'tab.records'
  | 'home.scanCtaTitle'
  | 'home.scanCtaSub'
  | 'home.wardsTitle'
  | 'home.formsTitle'
  | 'home.recordsTitle'
  | 'home.verifyTitle'
  | 'home.inboxTitle'
  | 'home.vaultTitle'
  | 'home.settingsTitle'
  | 'home.signIn'
  | 'home.signOut'
  | 'home.mfaPrompt'
  | 'home.mfaVerify'
  | 'settings.title'
  | 'settings.biometric'
  | 'settings.language'
  | 'settings.ota';

const BASE_EN: Record<MobileTranslationKey, string> = {
  'tab.home': 'Home',
  'tab.wards': 'Wards',
  'tab.scan': 'Scan OCR',
  'tab.forms': 'Forms',
  'tab.records': 'Records',
  'home.scanCtaTitle': 'Scan Results → Convert to Ward',
  'home.scanCtaSub': 'Camera or PDF · OCR extract, clinician review & save to system',
  'home.wardsTitle': 'Wards & Beds',
  'home.formsTitle': 'Forms Library',
  'home.recordsTitle': 'Ward Charts',
  'home.verifyTitle': 'Verify QR / Band',
  'home.inboxTitle': 'Review Inbox',
  'home.vaultTitle': 'DMS Vault',
  'home.settingsTitle': 'OTA & Settings',
  'home.signIn': 'Sign In to opescdms.com',
  'home.signOut': 'Sign Out',
  'home.mfaPrompt': 'Enter 6-digit authenticator code (MFA)',
  'home.mfaVerify': 'Verify MFA Code',
  'settings.title': 'App & OTA Updates',
  'settings.biometric': 'Face ID / Fingerprint Unlock',
  'settings.language': 'Language & RTL',
  'settings.ota': 'Over-the-Air (OTA) Auto-Updates',
};

const TRANSLATIONS: Record<string, Partial<Record<MobileTranslationKey, string>>> = {
  en: BASE_EN,
  fr: {
    'tab.home': 'Accueil',
    'tab.wards': 'Services',
    'tab.scan': 'Scanner OCR',
    'tab.forms': 'Formulaires',
    'tab.records': 'Dossiers',
    'home.scanCtaTitle': 'Scanner Résultats → Service',
    'home.scanCtaSub': 'Caméra ou PDF · Extraction OCR, validation et enregistrement',
    'home.wardsTitle': 'Services & Lits',
    'home.formsTitle': 'Formulaires',
    'home.recordsTitle': 'Dossiers Cliniques',
    'home.verifyTitle': 'Vérifier QR / Bracelet',
    'home.inboxTitle': 'File de Révision',
    'home.vaultTitle': 'Coffre DMS',
    'home.settingsTitle': 'Mises à jour OTA',
    'home.signIn': 'Se connecter à opescdms.com',
    'home.signOut': 'Déconnexion',
    'home.mfaPrompt': 'Code d’authentification à 6 chiffres (MFA)',
    'home.mfaVerify': 'Valider le code MFA',
    'settings.title': 'Paramètres & OTA',
    'settings.biometric': 'Verrouillage biométrique',
    'settings.language': 'Langue & RTL',
    'settings.ota': 'Mises à jour automatiques OTA',
  },
  es: {
    'tab.home': 'Inicio',
    'tab.wards': 'Salas',
    'tab.scan': 'Escanear OCR',
    'tab.forms': 'Formularios',
    'tab.records': 'Registros',
    'home.scanCtaTitle': 'Escanear Resultados → Sala',
    'home.wardsTitle': 'Salas y Camas',
    'home.formsTitle': 'Formularios',
    'home.recordsTitle': 'Historiales',
    'home.verifyTitle': 'Verificar QR',
    'home.inboxTitle': 'Bandeja Revisión',
    'home.vaultTitle': 'Bóveda DMS',
    'home.signIn': 'Iniciar sesión en opescdms.com',
    'home.signOut': 'Cerrar sesión',
  },
  pt: {
    'tab.home': 'Início',
    'tab.wards': 'Enfermarias',
    'tab.scan': 'Scan OCR',
    'tab.forms': 'Formulários',
    'tab.records': 'Prontuários',
    'home.scanCtaTitle': 'Escanear Exames → Enfermaria',
    'home.wardsTitle': 'Enfermarias e Leitos',
    'home.inboxTitle': 'Revisão e Assinatura',
    'home.vaultTitle': 'Cofre DMS',
    'home.signIn': 'Entrar em opescdms.com',
    'home.signOut': 'Sair',
  },
  ar: {
    'tab.home': 'الرئيسية',
    'tab.wards': 'الأقسام',
    'tab.scan': 'مسح OCR',
    'tab.forms': 'النماذج',
    'tab.records': 'السجلات',
    'home.scanCtaTitle': 'مسح النتائج ← تحويل إلى القسم',
    'home.wardsTitle': 'الأقسام والأسرة',
    'home.formsTitle': 'مكتبة النماذج',
    'home.recordsTitle': 'السجلات السريرية',
    'home.verifyTitle': 'التحقق من QR',
    'home.inboxTitle': 'صندوق المراجعة',
    'home.vaultTitle': 'خزينة الوثائق',
    'home.signIn': 'تسجيل الدخول إلى opescdms.com',
    'home.signOut': 'تسجيل الخروج',
    'settings.title': 'الإعدادات والتحديثات',
  },
  de: {
    'tab.home': 'Start',
    'tab.wards': 'Stationen',
    'tab.scan': 'OCR-Scan',
    'tab.forms': 'Formulare',
    'tab.records': 'Akten',
    'home.scanCtaTitle': 'Befunde scannen → Station',
    'home.inboxTitle': 'Prüfliste',
    'home.vaultTitle': 'DMS-Archiv',
    'home.signOut': 'Abmelden',
  },
  it: {
    'tab.home': 'Home',
    'tab.wards': 'Reparti',
    'tab.scan': 'Scansione OCR',
    'tab.forms': 'Moduli',
    'tab.records': 'Cartelle',
    'home.inboxTitle': 'Revisione',
    'home.vaultTitle': 'Archivio DMS',
  },
  nl: {
    'tab.home': 'Start',
    'tab.wards': 'Afdelingen',
    'tab.scan': 'OCR Scan',
    'tab.forms': 'Formulieren',
    'tab.records': 'Dossiers',
  },
  zh: {
    'tab.home': '首页',
    'tab.wards': '病区',
    'tab.scan': 'OCR扫描',
    'tab.forms': '表单',
    'tab.records': '病历',
    'home.scanCtaTitle': '扫描检验报告 → 转入病区',
    'home.inboxTitle': '审签收件箱',
    'home.vaultTitle': 'DMS文档库',
  },
  ja: {
    'tab.home': 'ホーム',
    'tab.wards': '病棟',
    'tab.scan': 'OCRスキャン',
    'tab.forms': '帳票',
    'tab.records': '記録',
    'home.inboxTitle': '承認受信箱',
  },
  ko: {
    'tab.home': '홈',
    'tab.wards': '병동',
    'tab.scan': 'OCR 스캔',
    'tab.forms': '서식',
    'tab.records': '기록',
  },
  hi: {
    'tab.home': 'होम',
    'tab.wards': 'वार्ड',
    'tab.scan': 'OCR स्कैन',
    'tab.forms': 'फ़ॉर्म',
    'tab.records': 'रिकॉर्ड',
  },
  sw: {
    'tab.home': 'Nyumbani',
    'tab.wards': 'Wodi',
    'tab.scan': 'Changanua OCR',
    'tab.forms': 'Fomu',
    'tab.records': 'Rekodi',
    'home.scanCtaTitle': 'Changanua Matokeo → Wodi',
    'home.wardsTitle': 'Wodi na Vitanda',
    'home.inboxTitle': 'Kikasha cha Uhakiki',
  },
  ha: {
    'tab.home': 'Gida',
    'tab.wards': 'Dakuna',
    'tab.scan': 'Duba OCR',
    'tab.forms': 'Fom',
    'tab.records': 'Bayanai',
  },
  yo: {
    'tab.home': 'Ilé',
    'tab.wards': 'Wọ́ọ̀dì',
    'tab.scan': 'Ṣàyẹ̀wò OCR',
    'tab.forms': 'Fọ́ọ̀mù',
    'tab.records': 'Àkọsílẹ̀',
  },
  am: {
    'tab.home': 'መነሻ',
    'tab.wards': 'ክፍሎች',
    'tab.scan': 'OCR ቃኝ',
    'tab.forms': 'ቅጾች',
    'tab.records': 'መዝገቦች',
  },
  ru: {
    'tab.home': 'Главная',
    'tab.wards': 'Отделения',
    'tab.scan': 'OCR Скан',
    'tab.forms': 'Формы',
    'tab.records': 'Записи',
  },
  tr: {
    'tab.home': 'Ana Sayfa',
    'tab.wards': 'Servisler',
    'tab.scan': 'OCR Tara',
    'tab.forms': 'Formlar',
    'tab.records': 'Kayıtlar',
  },
  vi: {
    'tab.home': 'Trang chủ',
    'tab.wards': 'Khoa phòng',
    'tab.scan': 'Quét OCR',
    'tab.forms': 'Biểu mẫu',
    'tab.records': 'Hồ sơ',
  },
  id: {
    'tab.home': 'Beranda',
    'tab.wards': 'Bangsal',
    'tab.scan': 'Pindai OCR',
    'tab.forms': 'Formulir',
    'tab.records': 'Rekam Medis',
  },
};

interface MobileI18nContextValue {
  language: string;
  isRtl: boolean;
  setLanguage: (code: string) => Promise<void>;
  t: (key: MobileTranslationKey) => string;
}

const MobileI18nContext = createContext<MobileI18nContextValue>({
  language: 'en',
  isRtl: false,
  setLanguage: async () => {},
  t: (k) => BASE_EN[k],
});

export function MobileLanguageProvider({children}: {children: ReactNode}) {
  const [language, setLangState] = useState<string>('en');

  useEffect(() => {
    void loadMobilePreferences().then((p) => {
      if (p.language) setLangState(p.language);
    });
  }, []);

  const isRtl = Boolean(SUPPORTED_MOBILE_LANGUAGES.find((l) => l.code === language)?.rtl);

  const setLanguage = useCallback(async (code: string) => {
    setLangState(code);
    const prefs = await loadMobilePreferences();
    await saveMobilePreferences({...prefs, language: code});
    const nextRtl = Boolean(SUPPORTED_MOBILE_LANGUAGES.find((l) => l.code === code)?.rtl);
    if (nextRtl !== I18nManager.isRTL) {
      I18nManager.allowRTL(nextRtl);
      I18nManager.forceRTL(nextRtl);
    }
  }, []);

  const t = useCallback(
    (key: MobileTranslationKey) => TRANSLATIONS[language]?.[key] ?? BASE_EN[key],
    [language],
  );

  return (
    <MobileI18nContext.Provider value={{language, isRtl, setLanguage, t}}>
      {children}
    </MobileI18nContext.Provider>
  );
}

export function useMobileI18n(): MobileI18nContextValue {
  return useContext(MobileI18nContext);
}
