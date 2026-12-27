import {
  FORM_LANGUAGES,
  isValidFormLanguage,
  type FormLanguageCode,
} from './form-languages.ts';

export interface LocalizedSeoEntry {
  hreflang: string;
  ogLocale: string;
  title: string;
  description: string;
  keywords: string;
}

/**
 * Complete SEO metadata (title, meta description, keywords, BCP-47 hreflang, og:locale)
 * across all 20 OPES CDMS languages for global search, GEO, and AEO indexing.
 */
export const SEO_BY_LANG: Record<FormLanguageCode, LocalizedSeoEntry> = {
  en: {
    hreflang: 'en',
    ogLocale: 'en_US',
    title: 'OPES CDMS — Clinical Forms & Hospital Document System',
    description:
      'Access 1,446+ structured, print-ready clinical and hospital administrative forms across 31 departments in 20 languages with QR verification and PDF export.',
    keywords:
      'OPES CDMS, clinical forms, hospital forms, medical consent form, discharge summary template, nursing care plan, printable medical forms, QR verified certificate, HL7 FHIR',
  },
  zh: {
    hreflang: 'zh',
    ogLocale: 'zh_CN',
    title: 'OPES CDMS — 临床表单与医院文档管理系统',
    description:
      '获取29个科室1,446+份标准化可打印临床与医院管理表单，支持20种语言双语填写、二维码防伪核验、电子签名及PDF导出。',
    keywords:
      'OPES CDMS, 临床表单, 医院表格, 知情同意书, 出院小结模板, 护理记录, 可打印医疗表单, 二维码核验, 病历管理',
  },
  hi: {
    hreflang: 'hi',
    ogLocale: 'hi_IN',
    title: 'OPES CDMS — क्लिनिकल फ़ॉर्म और अस्पताल दस्तावेज़ प्रणाली',
    description:
      '31 विभागों में 20 भाषाओं में 1,446+ प्रिंट-रेडी क्लिनिकल और अस्पताल प्रशासनिक फ़ॉर्म देखें। QR सत्यापन, ई-हस्ताक्षर और द्विभाषी PDF डाउनलोड उपलब्ध।',
    keywords:
      'OPES CDMS, क्लिनिकल फ़ॉर्म, अस्पताल फ़ॉर्म, सहमति पत्र, डिस्चार्ज समरी, नर्सिंग नोट्स, मेडिकल रिकॉर्ड, QR सत्यापन',
  },
  es: {
    hreflang: 'es',
    ogLocale: 'es_ES',
    title: 'OPES CDMS — Formularios Clínicos y Gestión Documental',
    description:
      'Accede a más de 1,446 formularios clínicos y administrativos hospitalarios en 31 departamentos y 20 idiomas, listos para imprimir con verificación QR y PDF bilingüe.',
    keywords:
      'OPES CDMS, formularios clínicos, formularios hospitalarios, consentimiento informado, resumen de alta, notas de enfermería, registros médicos, verificación QR',
  },
  ar: {
    hreflang: 'ar',
    ogLocale: 'ar_AR',
    title: 'OPES CDMS — النماذج السريرية ونظام إدارة المستندات الطبية',
    description:
      'تصفّح أكثر من 1,446 نموذجاً سريرياً وإدارياً للمستشفيات عبر 31 قسماً و20 لغة مع طباعة جاهزة، تحقق برمز QR، وتصدير PDF ثنائي اللغة.',
    keywords:
      'OPES CDMS, نماذج سريرية, نماذج مستشفيات, نموذج موافقة طبية, ملخص خروج, سجلات طبية, تحقق QR, توثيق طبي',
  },
  fr: {
    hreflang: 'fr',
    ogLocale: 'fr_FR',
    title: 'OPES CDMS — Formulaires Cliniques et Gestion Documentaire',
    description:
      'Accédez à plus de 1 446 formulaires cliniques et administratifs hospitaliers dans 31 services et 20 langues, prêts à imprimer avec vérification QR et PDF bilingue.',
    keywords:
      'OPES CDMS, formulaires cliniques, fiches hospitalières, consentement éclairé, compte rendu de sortie, dossier médical, vérification QR, HL7 FHIR',
  },
  bn: {
    hreflang: 'bn',
    ogLocale: 'bn_BD',
    title: 'OPES CDMS — ক্লিনিকাল ফর্ম ও হাসপাতাল ডকুমেন্ট সিস্টেম',
    description:
      '২৯টি বিভাগের জন্য ২০টি ভাষায় ১,৩২৩+ প্রিন্ট-রেডি ক্লিনিকাল ও হাসপাতাল প্রশাসনিক ফর্ম। QR যাচাই, ই-স্বাক্ষর ও দ্বিভাষিক PDF ডাউনলোড সুবিধা।',
    keywords:
      'OPES CDMS, ক্লিনিকাল ফর্ম, হাসপাতালের ফর্ম, সম্মতি পত্র, ডিসচার্জ সামারি, মেডিকেল রেকর্ড, QR যাচাই',
  },
  pt: {
    hreflang: 'pt',
    ogLocale: 'pt_BR',
    title: 'OPES CDMS — Formulários Clínicos e Gestão Hospitalar',
    description:
      'Acesse mais de 1.446 formulários clínicos e administrativos hospitalares em 31 departamentos e 20 idiomas, com verificação QR, assinatura digital e PDF bilíngue.',
    keywords:
      'OPES CDMS, formulários clínicos, formulários hospitalares, termo de consentimento, resumo de alta, prontuário médico, verificação QR',
  },
  id: {
    hreflang: 'id',
    ogLocale: 'id_ID',
    title: 'OPES CDMS — Formulir Klinis & Manajemen Dokumen RS',
    description:
      'Akses 1.446+ formulir klinis dan administrasi rumah sakit siap cetak di 31 departemen dalam 20 bahasa lengkap dengan verifikasi QR dan ekspor PDF dwibahasa.',
    keywords:
      'OPES CDMS, formulir klinis, formulir rumah sakit, informed consent, resume medis, rekam medis, verifikasi QR',
  },
  ur: {
    hreflang: 'ur',
    ogLocale: 'ur_PK',
    title: 'OPES CDMS — کلینیکل فارمز اور ہسپتال دستاویزاتی نظام',
    description:
      '31 شعبوں کے لیے 20 زبانوں میں 1,446+ پرنٹ کے قابل کلینیکل اور ہسپتال انتظامی فارمز، QR تصدیق اور دو لسانی PDF ایکسپورٹ کے ساتھ۔',
    keywords:
      'OPES CDMS, کلینیکل فارمز, ہسپتال فارمز, رضامندی فارم, ڈسچارج سمری, میڈیکل ریکارڈ, QR تصدیق',
  },
  ru: {
    hreflang: 'ru',
    ogLocale: 'ru_RU',
    title: 'OPES CDMS — Клинические формы и документооборот клиники',
    description:
      'Более 1 446 структурированных клинических и административных больничных форм для 31 отделений на 20 языках с QR-проверкой и двуязычным PDF.',
    keywords:
      'OPES CDMS, клинические формы, больничные бланки, информированное согласие, выписной эпикриз, медкарты, QR-проверка',
  },
  de: {
    hreflang: 'de',
    ogLocale: 'de_DE',
    title: 'OPES CDMS — Klinische Formulare & Krankenhaus-DMS',
    description:
      'Greifen Sie auf 1.446+ druckfertige klinische und administrative Krankenhausformulare aus 31 Abteilungen in 20 Sprachen mit QR-Prüfung und zweisprachigem PDF zu.',
    keywords:
      'OPES CDMS, klinische Formulare, Krankenhausformulare, Einwilligungserklärung, Entlassungsbericht, Krankenakte, QR-Prüfung, HL7 FHIR',
  },
  ja: {
    hreflang: 'ja',
    ogLocale: 'ja_JP',
    title: 'OPES CDMS — 臨床フォーム・病院文書管理システム',
    description:
      '31診療科・20言語に対応した1,446種類以上の印刷対応臨床・病院管理フォーム。QR真贋検証、電子署名、バイリンガルPDF出力に対応。',
    keywords:
      'OPES CDMS, 臨床フォーム, 病院帳票, 同意書, 退院サマリー, 診療記録, QR検証',
  },
  pcm: {
    hreflang: 'en-NG',
    ogLocale: 'en_NG',
    title: 'OPES CDMS — Hospital Forms & Medical Records System',
    description:
      'Get 1,446+ ready-to-print hospital and doctor forms for 31 departments in 20 languages, with QR check, e-signature, and clean PDF download.',
    keywords:
      'OPES CDMS, hospital forms, clinic forms, doctor note, consent form, medical record, QR verify, Nigeria hospital forms',
  },
  arz: {
    hreflang: 'ar-EG',
    ogLocale: 'ar_EG',
    title: 'OPES CDMS — نماذج المستشفيات والملفات الطبية',
    description:
      'أكتر من 1,446 نموذج طبي وإداري جاهز للطباعة لـ31 قسم بـ20 لغة مع التحقق بكود QR وتصدير PDF ثنائي اللغة.',
    keywords:
      'OPES CDMS, نماذج طبية, ورق مستشفيات, موافقة طبية, ملفات مرضى, تحقق QR',
  },
  mr: {
    hreflang: 'mr',
    ogLocale: 'mr_IN',
    title: 'OPES CDMS — क्लिनिकल फॉर्म आणि रुग्णालय दस्तऐवज प्रणाली',
    description:
      '२९ विभागांसाठी २० भाषांमध्ये १,३२३+ प्रिंट-रेडी क्लिनिकल व रुग्णालय प्रशासकीय फॉर्म. QR पडताळणी व द्विभाषिक PDF डाउनलोड उपलब्ध.',
    keywords:
      'OPES CDMS, क्लिनिकल फॉर्म, रुग्णालय फॉर्म, संमतीपत्र, डिस्चार्ज समरी, वैद्यकीय नोंदी, QR पडताळणी',
  },
  vi: {
    hreflang: 'vi',
    ogLocale: 'vi_VN',
    title: 'OPES CDMS — Biểu mẫu Lâm sàng & Quản lý Hồ sơ Bệnh viện',
    description:
      'Truy cập 1.446+ biểu mẫu lâm sàng và hành chính bệnh viện thuộc 31 khoa phòng với 20 ngôn ngữ, xác minh QR và xuất PDF song ngữ.',
    keywords:
      'OPES CDMS, biểu mẫu lâm sàng, biểu mẫu bệnh viện, giấy cam kết, tóm tắt xuất viện, hồ sơ bệnh án, xác minh QR',
  },
  te: {
    hreflang: 'te',
    ogLocale: 'te_IN',
    title: 'OPES CDMS — క్లినికల్ ఫారమ్‌లు & ఆసుపత్రి పత్రాల వ్యవస్థ',
    description:
      '29 విభాగాల కోసం 20 భాషలలో 1,446+ ప్రింట్-రెడీ క్లినికల్ మరియు ఆసుపత్రి పరిపాలనా ఫారమ్‌లు. QR ధృవీకరణ మరియు ద్విభాషా PDF ఎగుమతి.',
    keywords:
      'OPES CDMS, క్లినికల్ ఫారమ్‌లు, ఆసుపత్రి ఫారమ్‌లు, సమ్మతి పత్రం, డిశ్చార్జ్ సమ్మరీ, వైద్య రికార్డులు, QR ధృవీకరణ',
  },
  sw: {
    hreflang: 'sw',
    ogLocale: 'sw_KE',
    title: 'OPES CDMS — Fomu za Kliniki na Usimamizi wa Nyaraka',
    description:
      'Pata fomu 1,446+ za kliniki na utawala wa hospitali katika idara 29 na lugha 20, tayari kuchapishwa na uthibitisho wa QR na PDF ya lugha mbili.',
    keywords:
      'OPES CDMS, fomu za kliniki, fomu za hospitali, fomu ya idhini, muhtasari wa kutoka, kumbukumbu za matibabu, uthibitisho wa QR',
  },
  ha: {
    hreflang: 'ha',
    ogLocale: 'ha_NG',
    title: 'OPES CDMS — Fom ɗin Asibiti da Tsarin Takardun Lafiya',
    description:
      'Samu fom 1,446+ na asibiti da kula da marasa lafiya ga sassa 29 cikin harsuna 20, tare da tantancewar QR da fitar da PDF a harshe biyu.',
    keywords:
      'OPES CDMS, fom din asibiti, takardun lafiya, fom din yarda, bayanin sallama, tantancewar QR',
  },
};

export const ALL_HREFLANG_LINKS: ReadonlyArray<{code: FormLanguageCode; hreflang: string}> =
  FORM_LANGUAGES.map((l) => ({
    code: l.code,
    hreflang: SEO_BY_LANG[l.code].hreflang,
  }));

export function getSeoForLang(rawLang?: string | null): {lang: FormLanguageCode; entry: LocalizedSeoEntry} {
  const normalized = (rawLang ?? '').trim().toLowerCase();
  if (isValidFormLanguage(normalized)) {
    return {lang: normalized, entry: SEO_BY_LANG[normalized]};
  }
  // Map BCP-47 hreflang values (e.g. ar-eg, en-ng, zh-cn, pt-br)
  if (normalized.startsWith('ar-eg')) return {lang: 'arz', entry: SEO_BY_LANG.arz};
  if (normalized.startsWith('en-ng')) return {lang: 'pcm', entry: SEO_BY_LANG.pcm};
  const prefix = normalized.split('-')[0];
  if (isValidFormLanguage(prefix)) {
    return {lang: prefix, entry: SEO_BY_LANG[prefix]};
  }
  return {lang: 'en', entry: SEO_BY_LANG.en};
}

export const LANG_CHANGE_EVENT = 'opes:lang-change';

export function emitLanguageChange(
  primaryLang: FormLanguageCode,
  secondaryLang: FormLanguageCode | null,
): void {
  try {
    applyClientSeoLanguage(primaryLang);
    window.dispatchEvent(
      new CustomEvent(LANG_CHANGE_EVENT, {detail: {primaryLang, secondaryLang}}),
    );
  } catch {
    // ignore in SSR/non-browser environments
  }
}

export function applyClientSeoLanguage(lang: FormLanguageCode): void {
  if (typeof document === 'undefined') return;
  const entry = SEO_BY_LANG[lang] ?? SEO_BY_LANG.en;
  document.documentElement.lang = entry.hreflang;
  document.title = entry.title;

  const setMeta = (selector: string, content: string) => {
    const el = document.querySelector(selector);
    if (el) el.setAttribute('content', content);
  };
  setMeta('meta[name="description"]', entry.description);
  setMeta('meta[name="keywords"]', entry.keywords);
  setMeta('meta[property="og:title"]', entry.title);
  setMeta('meta[property="og:description"]', entry.description);
  setMeta('meta[property="og:locale"]', entry.ogLocale);
  setMeta('meta[name="twitter:title"]', entry.title);
  setMeta('meta[name="twitter:description"]', entry.description);
}
