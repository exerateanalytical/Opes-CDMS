import {EXTRA_CLINICAL_DICT} from './form-glossary-extra.ts';
import {CATALOG_EXTRA_DICT, DEPT_NAME_DICT, DOC_TYPE_DICT, CATEGORY_DICT} from './form-i18n-catalog.ts';
import {FULL_CLINICAL_LEXICON} from './form-i18n-lexicon.ts';
import {PROCEDURES_AND_LABELS_DICT} from './form-i18n-procedures.ts';
import {FACILITY_PACKS_I18N_DICT} from './form-i18n-facility-packs.ts';
import {INFECTIOUS_PACK_I18N_DICT} from './form-i18n-infectious.ts';

export type FormLanguageCode =
  | 'en'
  | 'zh'
  | 'hi'
  | 'es'
  | 'ar'
  | 'fr'
  | 'bn'
  | 'pt'
  | 'id'
  | 'ur'
  | 'ru'
  | 'de'
  | 'ja'
  | 'pcm'
  | 'arz'
  | 'mr'
  | 'vi'
  | 'te'
  | 'sw'
  | 'ha';

export interface FormLanguageMeta {
  code: FormLanguageCode;
  name: string;
  nativeName: string;
  dir: 'ltr' | 'rtl';
  region: string;
}

export const FORM_LANGUAGES: readonly FormLanguageMeta[] = [
  {code: 'en', name: 'English', nativeName: 'English', dir: 'ltr', region: 'Global'},
  {code: 'zh', name: 'Mandarin Chinese', nativeName: '中文（普通话）', dir: 'ltr', region: 'East Asia'},
  {code: 'hi', name: 'Hindi', nativeName: 'हिन्दी', dir: 'ltr', region: 'South Asia'},
  {code: 'es', name: 'Spanish', nativeName: 'Español', dir: 'ltr', region: 'Americas & Europe'},
  {code: 'ar', name: 'Modern Standard Arabic', nativeName: 'العربية الفصحى', dir: 'rtl', region: 'MENA'},
  {code: 'fr', name: 'French', nativeName: 'Français', dir: 'ltr', region: 'Europe & Africa'},
  {code: 'bn', name: 'Bengali', nativeName: 'বাংলা', dir: 'ltr', region: 'South Asia'},
  {code: 'pt', name: 'Portuguese', nativeName: 'Português', dir: 'ltr', region: 'Americas, Europe & Africa'},
  {code: 'id', name: 'Indonesian', nativeName: 'Bahasa Indonesia', dir: 'ltr', region: 'Southeast Asia'},
  {code: 'ur', name: 'Urdu', nativeName: 'اردو', dir: 'rtl', region: 'South Asia'},
  {code: 'ru', name: 'Russian', nativeName: 'Русский', dir: 'ltr', region: 'Eurasia'},
  {code: 'de', name: 'Standard German', nativeName: 'Deutsch', dir: 'ltr', region: 'Central Europe'},
  {code: 'ja', name: 'Japanese', nativeName: '日本語', dir: 'ltr', region: 'East Asia'},
  {code: 'pcm', name: 'Nigerian Pidgin', nativeName: 'Naijá Pidgin', dir: 'ltr', region: 'West Africa'},
  {code: 'arz', name: 'Egyptian Arabic', nativeName: 'العربية المصرية', dir: 'rtl', region: 'North Africa'},
  {code: 'mr', name: 'Marathi', nativeName: 'मराठी', dir: 'ltr', region: 'South Asia'},
  {code: 'vi', name: 'Vietnamese', nativeName: 'Tiếng Việt', dir: 'ltr', region: 'Southeast Asia'},
  {code: 'te', name: 'Telugu', nativeName: 'తెలుగు', dir: 'ltr', region: 'South Asia'},
  {code: 'sw', name: 'Swahili', nativeName: 'Kiswahili', dir: 'ltr', region: 'East Africa'},
  {code: 'ha', name: 'Hausa', nativeName: 'Hausa', dir: 'ltr', region: 'West Africa'},
] as const;

export const FORM_LANGUAGE_MAP = new Map<FormLanguageCode, FormLanguageMeta>(
  FORM_LANGUAGES.map((l) => [l.code, l]),
);

export function isValidFormLanguage(value: unknown): value is FormLanguageCode {
  return typeof value === 'string' && FORM_LANGUAGE_MAP.has(value as FormLanguageCode);
}

export function isRtlLanguage(code: FormLanguageCode | null | undefined): boolean {
  if (!code) return false;
  return FORM_LANGUAGE_MAP.get(code)?.dir === 'rtl';
}

export function getLanguageMeta(code: FormLanguageCode): FormLanguageMeta {
  return FORM_LANGUAGE_MAP.get(code) ?? FORM_LANGUAGES[0];
}

// Non-Latin, RTL, and stacked-diacritic scripts that require native browser shaping (HarfBuzz/CoreText)
// in PDF export so zero glyphs render as missing tofu/question-mark boxes.
const COMPLEX_SCRIPT_LANGS = new Set<FormLanguageCode>([
  'zh', 'hi', 'ar', 'bn', 'ur', 'ru', 'ja', 'arz', 'mr', 'vi', 'te',
]);

export function requiresComplexScriptPdf(
  primaryLang?: FormLanguageCode | null,
  secondaryLang?: FormLanguageCode | null,
): boolean {
  if (primaryLang && COMPLEX_SCRIPT_LANGS.has(primaryLang)) return true;
  if (secondaryLang && COMPLEX_SCRIPT_LANGS.has(secondaryLang)) return true;
  return false;
}

// Preserved acronyms/slash expressions that are NOT bilingual FR/EN separators
const PRESERVED_SLASH_TOKENS =
  /\b(A4\/A5|I\/O|OB\/GYN|BP\/HR|HIV\/AIDS|N\/A|PO\/IV|IV\/IM|SC\/IM|Yes\/No|M\/F|CSI\/IHC|CMA\/MAC|CD\/DC|CM\/MO|CSMS\/HCC|MAR\/RMA|DHS\/SSD|3×\/4×|DOB\/Age|CT\/MRI|CBC\/FBC|ED\/ER|OPD\/IPD|DR\/RN)\b/i;

/**
 * Strips legacy bilingual "Français / English" slash pairs down to a single clean canonical string
 * so single-language rendering never bleeds two languages unintentionally.
 */
export function splitLegacyBilingualLabel(raw: string): {en: string; fr: string | null} {
  const trimmed = raw.trim();
  if (!trimmed.includes(' / ')) {
    return {en: trimmed, fr: null};
  }
  const parts = trimmed.split(' / ').map((p) => p.trim()).filter(Boolean);
  if (parts.length !== 2 || PRESERVED_SLASH_TOKENS.test(trimmed)) {
    return {en: trimmed, fr: null};
  }
  const [a, b] = parts;
  const frHint = /[éèêëàâîïôùûç’']|\b(de|du|des|la|le|les|et|ou|sur|par|pour|nom|date|service|registre|visa|médecin|établissement|statut|période|signature|numéro|motif|ordonnance|patient|malade|dossier|observation)\b/i;
  const aIsFr = frHint.test(a) && !/\b(health unit|register|opening date|closing date|ward|name of|status|daily|monthly|consultation)\b/i.test(a);
  const bIsFr = frHint.test(b) && !/\b(health unit|register|opening date|closing date|ward|name of|status|daily|monthly|consultation)\b/i.test(b);
  if (aIsFr && !bIsFr) {
    return {en: b, fr: a};
  }
  if (bIsFr && !aIsFr) {
    return {en: a, fr: b};
  }
  // Treat right side as English when left looks French-accented
  if (/[éèêëàâîïôùûç]/i.test(a)) {
    return {en: b, fr: a};
  }
  return {en: trimmed, fr: null};
}

type LangDict = Record<FormLanguageCode, string>;

// Ordered dictionary of authentic clinical & administrative labels across all 20 languages
const DICT: Record<string, Partial<LangDict>> = {
  'patient full name': {
    zh: '患者全名', hi: 'रोगी का पूरा नाम', es: 'Nombre completo del paciente', ar: 'الاسم الكامل للمريض',
    fr: 'Nom complet du patient', bn: 'রোগীর পূর্ণ নাম', pt: 'Nome completo do paciente', id: 'Nama lengkap pasien',
    ur: 'مریض کا پورا نام', ru: 'ФИО пациента', de: 'Vollständiger Name des Patienten', ja: '患者氏名',
    pcm: 'Patient full name', arz: 'اسم المريض بالكامل', mr: 'रुग्णाचे पूर्ण नाव', vi: 'Họ tên bệnh nhân',
    te: 'రోగి పూర్తి పేరు', sw: 'Jina kamili la mgonjwa', ha: 'Cikakken sunan majiyyaci',
  },
  'patient name': {
    zh: '患者姓名', hi: 'रोगी का नाम', es: 'Nombre del paciente', ar: 'اسم المريض',
    fr: 'Nom du patient', bn: 'রোগীর নাম', pt: 'Nome do paciente', id: 'Nama pasien',
    ur: 'مریض का نام', ru: 'Имя пациента', de: 'Name des Patienten', ja: '患者名',
    pcm: 'Patient name', arz: 'اسم المريض', mr: 'रुग्णाचे नाव', vi: 'Tên bệnh nhân',
    te: 'రోగి పేరు', sw: 'Jina la mgonjwa', ha: 'Sunan majiyyaci',
  },
  'full name': {
    zh: '全名', hi: 'पूरा नाम', es: 'Nombre completo', ar: 'الاسم الكامل',
    fr: 'Nom complet', bn: 'পূর্ণ নাম', pt: 'Nome completo', id: 'Nama lengkap',
    ur: 'پورا نام', ru: 'Полное имя', de: 'Vollständiger Name', ja: '氏名',
    pcm: 'Full name', arz: 'الاسم بالكامل', mr: 'पूर्ण नाव', vi: 'Họ và tên',
    te: 'పూర్తి పేరు', sw: 'Jina kamili', ha: 'Cikakken suna',
  },
  'mrn': {
    zh: '病历号 (MRN)', hi: 'मेडिकल रिकॉर्ड नं. (MRN)', es: 'N.º Historia Clínica (MRN)', ar: 'رقم الملف الطبي (MRN)',
    fr: 'N° Dossier Médical (MRN)', bn: 'মেডিকেল রেকর্ড নং (MRN)', pt: 'Prontuário (MRN)', id: 'No. Rekam Medis (MRN)',
    ur: 'میڈیکل ریکارڈ نمبر (MRN)', ru: '№ медкарты (MRN)', de: 'Patienten-ID (MRN)', ja: 'カルテ番号 (MRN)',
    pcm: 'Hospital Card No (MRN)', arz: 'رقم الملف الطبي (MRN)', mr: 'रुग्ण नोंदणी क्र. (MRN)', vi: 'Mã hồ sơ (MRN)',
    te: 'వైద్య రికార్డు సంఖ్య (MRN)', sw: 'Namba ya faili (MRN)', ha: 'Lambar katin asibiti (MRN)',
  },
  'date of birth': {
    zh: '出生日期', hi: 'जन्म तिथि', es: 'Fecha de nacimiento', ar: 'تاريخ الميلاد',
    fr: 'Date de naissance', bn: 'জন্ম তারিখ', pt: 'Data de nascimento', id: 'Tanggal lahir',
    ur: 'تاریخ پیدائش', ru: 'Дата рождения', de: 'Geburtsdatum', ja: '生年月日',
    pcm: 'Date wey dem born am', arz: 'تاريخ الميلاد', mr: 'जन्मतारीख', vi: 'Ngày sinh',
    te: 'పుట్టిన తేదీ', sw: 'Tarehe ya kuzaliwa', ha: 'Ranar haihuwa',
  },
  'age': {
    zh: '年龄', hi: 'आयु', es: 'Edad', ar: 'العمر',
    fr: 'Âge', bn: 'বয়স', pt: 'Idade', id: 'Usia',
    ur: 'عمر', ru: 'Возраст', de: 'Alter', ja: '年齢',
    pcm: 'Age', arz: 'السن', mr: 'वय', vi: 'Tuổi',
    te: 'వయస్సు', sw: 'Umri', ha: 'Shekaru',
  },
  'sex': {
    zh: '性别', hi: 'लिंग', es: 'Sexo', ar: 'الجنس',
    fr: 'Sexe', bn: 'লিঙ্গ', pt: 'Sexo', id: 'Jenis kelamin',
    ur: 'جنس', ru: 'Пол', de: 'Geschlecht', ja: '性別',
    pcm: 'Man or Woman', arz: 'النوع', mr: 'लिंग', vi: 'Giới tính',
    te: 'లింగం', sw: 'Jinsia', ha: 'Jinsi',
  },
  'gender': {
    zh: '性别', hi: 'लिंग', es: 'Género', ar: 'الجنس',
    fr: 'Genre', bn: 'লিঙ্গ', pt: 'Gênero', id: 'Jenis kelamin',
    ur: 'جنس', ru: 'Пол', de: 'Geschlecht', ja: '性別',
    pcm: 'Gender', arz: 'النوع', mr: 'लिंग', vi: 'Giới tính',
    te: 'లింగం', sw: 'Jinsia', ha: 'Jinsi',
  },
  'phone': {
    zh: '电话', hi: 'फ़ोन', es: 'Teléfono', ar: 'الهاتف',
    fr: 'Téléphone', bn: 'ফোন', pt: 'Telefone', id: 'Telepon',
    ur: 'فون', ru: 'Телефон', de: 'Telefon', ja: '電話番号',
    pcm: 'Phone number', arz: 'رقم التليفون', mr: 'दूरध्वनी', vi: 'Điện thoại',
    te: 'ఫోన్', sw: 'Simu', ha: 'Lambar waya',
  },
  'address': {
    zh: '地址', hi: 'पता', es: 'Dirección', ar: 'العنوان',
    fr: 'Adresse', bn: 'ঠিকানা', pt: 'Endereço', id: 'Alamat',
    ur: 'پتہ', ru: 'Адрес', de: 'Adresse', ja: '住所',
    pcm: 'House address', arz: 'العنوان', mr: 'पत्ता', vi: 'Địa chỉ',
    te: 'చిరునామా', sw: 'Anwani', ha: 'Adireshi',
  },
  'email': {
    zh: '电子邮箱', hi: 'ईमेल', es: 'Correo electrónico', ar: 'البريد الإلكتروني',
    fr: 'E-mail', bn: 'ইমেইল', pt: 'E-mail', id: 'Email',
    ur: 'ای میل', ru: 'Эл. почта', de: 'E-Mail', ja: 'メール',
    pcm: 'Email', arz: 'الإيميل', mr: 'ईमेल', vi: 'Email',
    te: 'ఇమెయిల్', sw: 'Barua pepe', ha: 'Imel',
  },
  'date': {
    zh: '日期', hi: 'तिथि', es: 'Fecha', ar: 'التاريخ',
    fr: 'Date', bn: 'তারিখ', pt: 'Data', id: 'Tanggal',
    ur: 'تاریخ', ru: 'Дата', de: 'Datum', ja: '日付',
    pcm: 'Date', arz: 'التاريخ', mr: 'दिनांक', vi: 'Ngày',
    te: 'తేదీ', sw: 'Tarehe', ha: 'Kwanan wata',
  },
  'time': {
    zh: '时间', hi: 'समय', es: 'Hora', ar: 'الوقت',
    fr: 'Heure', bn: 'সময়', pt: 'Hora', id: 'Waktu',
    ur: 'وقت', ru: 'Время', de: 'Uhrzeit', ja: '時刻',
    pcm: 'Time', arz: 'الوقت', mr: 'वेळ', vi: 'Giờ',
    te: 'సమయం', sw: 'Muda', ha: 'Lokaci',
  },
  'issue date': {
    zh: '签发日期', hi: 'जारी तिथि', es: 'Fecha de emisión', ar: 'تاريخ الإصدار',
    fr: "Date d'émission", bn: 'ইস্যু তারিখ', pt: 'Data de emissão', id: 'Tanggal terbit',
    ur: 'اجراء کی تاریخ', ru: 'Дата выдачи', de: 'Ausstellungsdatum', ja: '発行日',
    pcm: 'Date dem issue am', arz: 'تاريخ الإصدار', mr: 'जारी दिनांक', vi: 'Ngày cấp',
    te: 'జారీ తేదీ', sw: 'Tarehe ya kutolewa', ha: 'Ranar fitarwa',
  },
  'opening date': {
    zh: '启用日期', hi: 'आरंभ तिथि', es: 'Fecha de apertura', ar: 'تاريخ الفتح',
    fr: "Date d'ouverture", bn: 'শুরুর তারিখ', pt: 'Data de abertura', id: 'Tanggal buka',
    ur: 'کھولنے کی تاریخ', ru: 'Дата открытия', de: 'Eröffnungsdatum', ja: '開始日',
    pcm: 'Date wey e start', arz: 'تاريخ الفتح', mr: 'सुरुवातीची तारीख', vi: 'Ngày mở sổ',
    te: 'ప్రారంభ తేదీ', sw: 'Tarehe ya kuanza', ha: 'Ranar budewa',
  },
  'closing date': {
    zh: '截止日期', hi: 'समापन तिथि', es: 'Fecha de cierre', ar: 'تاريخ الإغلاق',
    fr: 'Date de clôture', bn: 'শেষ তারিখ', pt: 'Data de encerramento', id: 'Tanggal tutup',
    ur: 'بند ہونے کی تاریخ', ru: 'Дата закрытия', de: 'Abschlussdatum', ja: '終了日',
    pcm: 'Date wey e close', arz: 'تاريخ الإغلاق', mr: 'बंद होण्याची तारीख', vi: 'Ngày đóng sổ',
    te: 'ముగింపు తేదీ', sw: 'Tarehe ya kufunga', ha: 'Ranar rufewa',
  },
  'encounter number': {
    zh: '就诊号', hi: 'एनकाउंटर नंबर', es: 'N.º de episodio', ar: 'رقم الزيارة',
    fr: 'N° de séjour / visite', bn: 'এনকাউন্টার নং', pt: 'N.º do atendimento', id: 'No. kunjungan',
    ur: 'ملاقات نمبر', ru: '№ случая обращения', de: 'Fallnummer', ja: '受診番号',
    pcm: 'Visit number', arz: 'رقم الزيارة', mr: 'भेट क्रमांक', vi: 'Mã lượt khám',
    te: 'విజిట్ సంఖ్య', sw: 'Namba ya huduma', ha: 'Lambar ziyara',
  },
  'department': {
    zh: '科室', hi: 'विभाग', es: 'Departamento', ar: 'القسم',
    fr: 'Service / Département', bn: 'বিভাগ', pt: 'Departamento', id: 'Departemen',
    ur: 'شعبہ', ru: 'Отделение', de: 'Abteilung', ja: '診療科',
    pcm: 'Department', arz: 'القسم', mr: 'विभाग', vi: 'Khoa / Phòng',
    te: 'విభాగం', sw: 'Idara', ha: 'Sashe',
  },
  'ward': {
    zh: '病区', hi: 'वार्ड', es: 'Sala', ar: 'الجناح',
    fr: 'Service / Salle', bn: 'ওয়ার্ড', pt: 'Enfermaria', id: 'Bangsal',
    ur: 'وارڈ', ru: 'Палата', de: 'Station', ja: '病棟',
    pcm: 'Ward', arz: 'العنبر', mr: 'वॉर्ड', vi: 'Buồng bệnh',
    te: 'వార్డు', sw: 'Wodi', ha: 'Wodi',
  },
  'allergies': {
    zh: '过敏史', hi: 'एलर्जी', es: 'Alergias', ar: 'الحساسية',
    fr: 'Allergies', bn: 'অ্যালার্জি', pt: 'Alergias', id: 'Alergi',
    ur: 'الرجی', ru: 'Аллергии', de: 'Allergien', ja: 'アレルギー',
    pcm: 'Things wey dey react am', arz: 'الحساسية', mr: 'अॅलर्जी', vi: 'Dị ứng',
    te: 'అలర్జీలు', sw: 'Mzio (Allergy)', ha: 'Rashin jituwa da magani',
  },
  'known allergies': {
    zh: '已知过敏史', hi: 'ज्ञात एलर्जी', es: 'Alergias conocidas', ar: 'الحساسيات المعروفة',
    fr: 'Allergies connues', bn: 'পরিচিত অ্যালার্জি', pt: 'Alergias conhecidas', id: 'Alergi diketahui',
    ur: 'معلوم الرجی', ru: 'Известные аллергии', de: 'Bekannte Allergien', ja: '既知のアレルギー',
    pcm: 'Known allergies', arz: 'الحساسيات المعروفة', mr: 'ज्ञात अॅलर्जी', vi: 'Dị ứng đã biết',
    te: 'తెలిసిన అలర్జీలు', sw: 'Mzio unaojulikana', ha: 'Allergies da aka sani',
  },
  'vital signs': {
    zh: '生命体征', hi: 'जीवन संकेत', es: 'Signos vitales', ar: 'العلامات الحيوية',
    fr: 'Signes vitaux / Constantes', bn: 'ভাইটাল সাইন', pt: 'Sinais vitais', id: 'Tanda vital',
    ur: 'اہم علامات', ru: 'Показатели жизнедеятельности', de: 'Vitalzeichen', ja: 'バイタルサイン',
    pcm: 'Body check readings (BP/Temp)', arz: 'العلامات الحيوية', mr: 'जीवनचिन्हे', vi: 'Dấu hiệu sinh tồn',
    te: 'ప్రాణాధార సంకేతాలు', sw: 'Dalili za uhai', ha: 'Alamu na rayuwa',
  },
  'blood pressure': {
    zh: '血压', hi: 'रक्तचाप', es: 'Presión arterial', ar: 'ضغط الدم',
    fr: 'Tension artérielle', bn: 'রক্তচাপ', pt: 'Pressão arterial', id: 'Tekanan darah',
    ur: 'بلڈ پریشر', ru: 'Артериальное давление', de: 'Blutdruck', ja: '血圧',
    pcm: 'BP (Blood Pressure)', arz: 'ضغط الدم', mr: 'रक्तदाब', vi: 'Huyết áp',
    te: 'రక్తపోటు', sw: 'Shinikizo la damu', ha: 'Hawan jini',
  },
  'chief complaint': {
    zh: '主诉', hi: 'मुख्य शिकायत', es: 'Motivo de consulta', ar: 'الشكوى الرئيسية',
    fr: 'Motif de consultation', bn: 'মূল অভিযোগ', pt: 'Queixa principal', id: 'Keluhan utama',
    ur: 'بنیادی شکایت', ru: 'Основная жалоба', de: 'Hauptbeschwerde', ja: '主訴',
    pcm: 'Main sickness complaint', arz: 'الشكوى الرئيسية', mr: 'मुख्य तक्रार', vi: 'Lý do khám',
    te: 'ప్రధాన ఫిర్యాదు', sw: 'Lalamiko kuu', ha: 'Babbar matsala',
  },
  'diagnosis': {
    zh: '诊断', hi: 'निदान', es: 'Diagnóstico', ar: 'التشخيص',
    fr: 'Diagnostic', bn: 'রোগ নির্ণয়', pt: 'Diagnóstico', id: 'Diagnosis',
    ur: 'تشخیص', ru: 'Диагноз', de: 'Diagnose', ja: '診断',
    pcm: 'Wetin doctor find', arz: 'التشخيص', mr: 'निदान', vi: 'Chẩn đoán',
    te: 'రోగ నిర్ధారణ', sw: 'Uchunguzi wa ugonjwa', ha: 'Gano cuta',
  },
  'primary diagnosis': {
    zh: '主要诊断', hi: 'प्राथमिक निदान', es: 'Diagnóstico principal', ar: 'التشخيص الرئيسي',
    fr: 'Diagnostic principal', bn: 'প্রাথমিক নির্ণয়', pt: 'Diagnóstico principal', id: 'Diagnosis utama',
    ur: 'بنیادی تشخیص', ru: 'Основной диагноз', de: 'Hauptdiagnose', ja: '主診断',
    pcm: 'Main sickness found', arz: 'التشخيص الأساسي', mr: 'मुख्य निदान', vi: 'Chẩn đoán chính',
    te: 'ప్రాథమిక నిర్ధారణ', sw: 'Utambuzi mkuu', ha: 'Babban binciken cuta',
  },
  'icd-10': {
    zh: 'ICD-10 编码', hi: 'ICD-10 कोड', es: 'Código CIE-10', ar: 'رمز ICD-10',
    fr: 'Code CIM-10 / ICD-10', bn: 'ICD-10 কোড', pt: 'Código CID-10', id: 'Kode ICD-10',
    ur: 'ICD-10 کوڈ', ru: 'Код МКБ-10', de: 'ICD-10-Code', ja: 'ICD-10コード',
    pcm: 'ICD-10 Code', arz: 'كود ICD-10', mr: 'ICD-10 कोड', vi: 'Mã ICD-10',
    te: 'ICD-10 కోడ్', sw: 'Msimbo wa ICD-10', ha: 'Lambar ICD-10',
  },
  'clinical indication': {
    zh: '临床指征', hi: 'नैदानिक संकेत', es: 'Indicación clínica', ar: 'الداعي السريري',
    fr: 'Indication clinique', bn: 'ক্লিনিক্যাল নির্দেশনা', pt: 'Indicação clínica', id: 'Indikasi klinis',
    ur: 'طبی وجہ', ru: 'Клиническое показание', de: 'Klinische Indikation', ja: '臨床的適応',
    pcm: 'Medical reason', arz: 'السبب الطبي', mr: 'वैद्यकीय कारण', vi: 'Chỉ định lâm sàng',
    te: 'వైద్య కారణం', sw: 'Sababu ya kitabibu', ha: 'Dalilin likita',
  },
  'history': {
    zh: '病史', hi: 'चिकित्सा इतिहास', es: 'Historia clínica', ar: 'التاريخ المرضي',
    fr: 'Antécédents / Histoire', bn: 'রোগের ইতিহাস', pt: 'Histórico clínico', id: 'Riwayat penyakit',
    ur: 'طبی تاریخ', ru: 'Анамнез', de: 'Anamnese', ja: '病歴',
    pcm: 'Sickness history', arz: 'التاريخ المرضي', mr: 'वैद्यकीय इतिहास', vi: 'Tiền sử bệnh',
    te: 'వ్యాధి చరిత్ర', sw: 'Historia ya ugonjwa', ha: 'Tarihin lafiya',
  },
  'physical examination': {
    zh: '体格检查', hi: 'शारीरिक परीक्षण', es: 'Examen físico', ar: 'الفحص السريري',
    fr: 'Examen clinique', bn: 'শারীরিক পরীক্ষা', pt: 'Exame físico', id: 'Pemeriksaan fisik',
    ur: 'جسمانی معائنہ', ru: 'Физикальный осмотр', de: 'Körperliche Untersuchung', ja: '身体診察',
    pcm: 'Body examination', arz: 'الفحص الطبي', mr: 'शारीरिक तपासणी', vi: 'Khám lâm sàng',
    te: 'శారీరక పరీక్ష', sw: 'Uchunguzi wa mwili', ha: 'Duba jiki',
  },
  'medications': {
    zh: '用药清单', hi: 'दवाइयां', es: 'Medicamentos', ar: 'الأدوية',
    fr: 'Médicaments / Prescription', bn: 'ওষুধপত্র', pt: 'Medicamentos', id: 'Obat-obatan',
    ur: 'ادویات', ru: 'Лекарства', de: 'Medikation', ja: '処方薬',
    pcm: 'Medicines', arz: 'الأدوية', mr: 'औषधे', vi: 'Thuốc điều trị',
    te: 'మందులు', sw: 'Dawa', ha: 'Magunguna',
  },
  'dosage': {
    zh: '剂量', hi: 'खुराक', es: 'Dosis', ar: 'الجرعة',
    fr: 'Posologie / Dose', bn: 'মাত্রা', pt: 'Dose', id: 'Dosis',
    ur: 'خوراک', ru: 'Дозировка', de: 'Dosierung', ja: '用量',
    pcm: 'How much medicine', arz: 'الجرعة', mr: 'डोस', vi: 'Liều dùng',
    te: 'మోతాదు', sw: 'Kipimo', ha: 'Adadin magani',
  },
  'frequency': {
    zh: '频次', hi: 'आवृत्ति', es: 'Frecuencia', ar: 'التكرار',
    fr: 'Fréquence', bn: 'কতবার', pt: 'Frequência', id: 'Frekuensi',
    ur: 'تعداد', ru: 'Кратность', de: 'Häufigkeit', ja: '回数',
    pcm: 'How many times', arz: 'التكرار', mr: 'वारंवारता', vi: 'Tần suất',
    te: 'సార్లు', sw: 'Mara ngapi', ha: 'Sau nawa',
  },
  'route': {
    zh: '给药途径', hi: 'मार्ग', es: 'Vía', ar: 'طريقة الإعطاء',
    fr: "Voie d'administration", bn: 'প্রয়োগ পথ', pt: 'Via', id: 'Rute',
    ur: 'طریقہ', ru: 'Путь введения', de: 'Verabreichungsweg', ja: '投与経路',
    pcm: 'Way to take am', arz: 'طريقة الاستخدام', mr: 'मार्ग', vi: 'Đường dùng',
    te: 'మార్గం', sw: 'Njia', ha: 'Hanyar sha',
  },
  'duration': {
    zh: '疗程', hi: 'अवधि', es: 'Duración', ar: 'المدة',
    fr: 'Durée', bn: 'সময়কাল', pt: 'Duração', id: 'Durasi',
    ur: 'مدت', ru: 'Длительность', de: 'Dauer', ja: '期間',
    pcm: 'How long', arz: 'المدة', mr: 'कालावधी', vi: 'Thời gian',
    te: 'వ్యవధి', sw: 'Muda wa matumizi', ha: 'Tsawon lokaci',
  },
  'treatment plan': {
    zh: '治疗计划', hi: 'उपचार योजना', es: 'Plan de tratamiento', ar: 'خطة العلاج',
    fr: 'Plan de traitement', bn: 'চিকিৎসা পরিকল্পনা', pt: 'Plano de tratamento', id: 'Rencana terapi',
    ur: 'علاج کا منصوبہ', ru: 'План лечения', de: 'Behandlungsplan', ja: '治療計画',
    pcm: 'Treatment plan', arz: 'خطة العلاج', mr: 'उपचार योजना', vi: 'Phác đồ điều trị',
    te: 'చికిత్స ప్రణాళిక', sw: 'Mpango wa matibabu', ha: 'Shirin magani',
  },
  'follow-up': {
    zh: '随访', hi: 'फ़ॉलो-अप', es: 'Seguimiento', ar: 'المتابعة',
    fr: 'Suivi', bn: 'ফলো-আপ', pt: 'Acompanhamento', id: 'Tindak lanjut',
    ur: 'فالو اپ', ru: 'Наблюдение', de: 'Nachsorge', ja: 'フォローアップ',
    pcm: 'Come back check-up', arz: 'المتابعة', mr: 'पुढील तपासणी', vi: 'Tái khám',
    te: 'తదుపరి పర్యవేక్షణ', sw: 'Ufuatiliaji', ha: 'Komawa dubawa',
  },
  'red flag': {
    zh: '警示症状', hi: 'चेतावनी संकेत', es: 'Signos de alarma', ar: 'علامات الخطر',
    fr: "Signes d'alerte", bn: 'সতর্কতা চিহ্ন', pt: 'Sinais de alarme', id: 'Tanda bahaya',
    ur: 'خطرناک علامات', ru: 'Тревожные признаки', de: 'Warnzeichen', ja: '危険徴候',
    pcm: 'Danger signs', arz: 'علامات الخطر', mr: 'धोक्याची लक्षणे', vi: 'Dấu hiệu cảnh báo',
    te: 'ప్రమాద సంకేతాలు', sw: 'Dalili za hatari', ha: 'Alamomin hadari',
  },
  'priority': {
    zh: '优先级', hi: 'प्राथमिकता', es: 'Prioridad', ar: 'الأولوية',
    fr: 'Priorité', bn: 'অগ্রাধিকার', pt: 'Prioridade', id: 'Prioritas',
    ur: 'ترجیح', ru: 'Приоритет', de: 'Priorität', ja: '優先度',
    pcm: 'Urgency', arz: 'الأولوية', mr: 'प्राधान्य', vi: 'Mức độ ưu tiên',
    te: 'ప్రాధాన్యత', sw: 'Kipaumbele', ha: 'Muhimmanci',
  },
  'risks': {
    zh: '风险', hi: 'जोखिम', es: 'Riesgos', ar: 'المخاطر',
    fr: 'Risques', bn: 'ঝুঁকি', pt: 'Riscos', id: 'Risiko',
    ur: 'خطرات', ru: 'Риски', de: 'Risiken', ja: 'リスク',
    pcm: 'Risks', arz: 'المخاطر', mr: 'धोके', vi: 'Rủi ro',
    te: 'ప్రమాదాలు', sw: 'Hatari', ha: 'Hadari',
  },
  'benefits': {
    zh: '获益', hi: 'लाभ', es: 'Beneficios', ar: 'الفوائد',
    fr: 'Bénéfices', bn: 'উপকারিতা', pt: 'Benefícios', id: 'Manfaat',
    ur: 'فوائد', ru: 'Преимущества', de: 'Nutzen', ja: '利点',
    pcm: 'Good side', arz: 'الفوائد', mr: 'फायदे', vi: 'Lợi ích',
    te: 'ప్రయోజనాలు', sw: 'Faida', ha: 'Amfani',
  },
  'alternatives': {
    zh: '替代方案', hi: 'विकल्प', es: 'Alternativas', ar: 'البدائل',
    fr: 'Alternatives', bn: 'বিকল্প', pt: 'Alternativas', id: 'Alternatif',
    ur: 'متبادل', ru: 'Альтернативы', de: 'Alternativen', ja: '代替案',
    pcm: 'Other options', arz: 'البدائل', mr: 'पर्याय', vi: 'Phương án thay thế',
    te: 'ప్రత్యామ్నాయాలు', sw: 'Njia mbadala', ha: 'Wasu zabuka',
  },
  'interpreter': {
    zh: '口译人员', hi: 'दुभाषिया', es: 'Intérprete', ar: 'المترجم الفوري',
    fr: 'Interprète', bn: 'দোভাষী', pt: 'Intérprete', id: 'Penerjemah',
    ur: 'مترجم', ru: 'Переводчик', de: 'Dolmetscher', ja: '通訳者',
    pcm: 'Language helper', arz: 'مترجم', mr: 'दुभाषा', vi: 'Thông dịch viên',
    te: 'అనువాదకుడు', sw: 'Mkalimani', ha: 'Mai fassara',
  },
  'witness': {
    zh: '见证人', hi: 'गवाह', es: 'Testigo', ar: 'الشاهد',
    fr: 'Témoin', bn: 'সাক্ষী', pt: 'Testemunha', id: 'Saksi',
    ur: 'گواہ', ru: 'Свидетель', de: 'Zeuge', ja: '証人',
    pcm: 'Witness', arz: 'الشاهد', mr: 'साक्षीदार', vi: 'Người làm chứng',
    te: 'సాక్షి', sw: 'Shahidi', ha: 'Shaida',
  },
  'signature': {
    zh: '签名', hi: 'हस्ताक्षर', es: 'Firma', ar: 'التوقيع',
    fr: 'Signature', bn: 'স্বাক্ষর', pt: 'Assinatura', id: 'Tanda tangan',
    ur: 'دستخط', ru: 'Подпись', de: 'Unterschrift', ja: '署名',
    pcm: 'Sign here', arz: 'التوقيع', mr: 'स्वाक्षरी', vi: 'Chữ ký',
    te: 'సంతకం', sw: 'Sahihi', ha: 'Sa hannu',
  },
  'witness signature': {
    zh: '见证人签名', hi: 'गवाह के हस्ताक्षर', es: 'Firma del testigo', ar: 'توقيع الشاهد',
    fr: 'Signature du témoin', bn: 'সাক্ষীর স্বাক্ষর', pt: 'Assinatura da testemunha', id: 'Tanda tangan saksi',
    ur: 'گواہ کے دستخط', ru: 'Подпись свидетеля', de: 'Unterschrift des Zeugen', ja: '証人署名',
    pcm: 'Witness signature', arz: 'توقيع الشاهد', mr: 'साक्षीदाराची स्वाक्षरी', vi: 'Chữ ký người làm chứng',
    te: 'సాక్షి సంతకం', sw: 'Sahihi ya shahidi', ha: 'Sa hannun shaida',
  },
  'attending physician': {
    zh: '主治医师', hi: 'उपस्थित चिकित्सक', es: 'Médico tratante', ar: 'الطبيب المعالج',
    fr: 'Médecin traitant', bn: 'দায়িত্বপ্রাপ্ত চিকিৎসক', pt: 'Médico assistente', id: 'Dokter penanggung jawab',
    ur: 'معالج ڈاکٹر', ru: 'Лечащий врач', de: 'Behandelnder Arzt', ja: '担当医',
    pcm: 'Main Doctor', arz: 'الطبيب المعالج', mr: 'उपचार करणारे डॉक्टर', vi: 'Bác sĩ điều trị',
    te: 'వైద్యుడు', sw: 'Daktari anayehudumia', ha: 'Likita mai kula',
  },
  'notes': {
    zh: '备注', hi: 'टिप्पणियाँ', es: 'Notas', ar: 'ملاحظات',
    fr: 'Notes / Observations', bn: 'নোট', pt: 'Observações', id: 'Catatan',
    ur: 'نوٹس', ru: 'Примечания', de: 'Hinweise', ja: '備考',
    pcm: 'Notes', arz: 'ملاحظات', mr: 'नोंदी', vi: 'Ghi chú',
    te: 'గమనికలు', sw: 'Maelezo', ha: 'Bayanai',
  },
  'comments': {
    zh: '意见', hi: 'टिप्पणी', es: 'Comentarios', ar: 'التعليقات',
    fr: 'Commentaires', bn: 'মন্তব্য', pt: 'Comentários', id: 'Komentar',
    ur: 'تبصرے', ru: 'Комментарии', de: 'Kommentare', ja: 'コメント',
    pcm: 'Comments', arz: 'تعليقات', mr: 'अभिप्राय', vi: 'Nhận xét',
    te: 'వ్యాఖ్యలు', sw: 'Maoni', ha: 'Ra’ayi',
  },
  'reference / control #': {
    zh: '参考/控制编号', hi: 'संदर्भ / नियंत्रण नं.', es: 'N.º de referencia', ar: 'رقم المرجع',
    fr: 'N° de référence / contrôle', bn: 'রেফারেন্স নং', pt: 'N.º de referência', id: 'No. referensi',
    ur: 'حوالہ نمبر', ru: 'Контрольный №', de: 'Referenz-Nr.', ja: '管理番号',
    pcm: 'Reference No.', arz: 'رقم المرجع', mr: 'संदर्भ क्र.', vi: 'Số tham chiếu',
    te: 'రిఫరెన్స్ సంఖ్య', sw: 'Namba ya kumbukumbu', ha: 'Lambar tunani',
  },
  'prepared by': {
    zh: '编制人', hi: 'तैयारकर्ता', es: 'Elaborado por', ar: 'أُعد بواسطة',
    fr: 'Préparé par', bn: 'প্রস্তুতকারী', pt: 'Elaborado por', id: 'Disiapkan oleh',
    ur: 'تیار کنندہ', ru: 'Подготовил', de: 'Erstellt von', ja: '作成者',
    pcm: 'Person wey prepare am', arz: 'أُعد بواسطة', mr: 'तयार करणारे', vi: 'Người lập',
    te: 'తయారు చేసిన వారు', sw: 'Imeandaliwa na', ha: 'Wanda ya shirya',
  },
  'approved by': {
    zh: '审批人', hi: 'अनुमोदित', es: 'Aprobado por', ar: 'معتمد من',
    fr: 'Approuvé par', bn: 'অনুমোদনকারী', pt: 'Aprovado por', id: 'Disetujui oleh',
    ur: 'منظور کنندہ', ru: 'Утвердил', de: 'Genehmigt von', ja: '承認者',
    pcm: 'Person wey approve am', arz: 'معتمد من', mr: 'मंजूर करणारे', vi: 'Người phê duyệt',
    te: 'ఆమోదించిన వారు', sw: 'Imeidhinishwa na', ha: 'Wanda ya amince',
  },
  'status': {
    zh: '状态', hi: 'स्थिति', es: 'Estado', ar: 'الحالة',
    fr: 'Statut', bn: 'অবস্থা', pt: 'Status', id: 'Status',
    ur: 'حیثیت', ru: 'Статус', de: 'Status', ja: '状態',
    pcm: 'Status', arz: 'الحالة', mr: 'स्थिती', vi: 'Trạng thái',
    te: 'స్థితి', sw: 'Hali', ha: 'Matsayi',
  },
  'currency': {
    zh: '货币', hi: 'मुद्रा', es: 'Moneda', ar: 'العملة',
    fr: 'Devise', bn: 'মুদ্রা', pt: 'Moeda', id: 'Mata uang',
    ur: 'کرنسی', ru: 'Валюта', de: 'Währung', ja: '通貨',
    pcm: 'Money type', arz: 'العملة', mr: 'चलन', vi: 'Tiền tệ',
    te: 'కరెన్సీ', sw: 'Sarafu', ha: 'Kudi',
  },
  'cost center': {
    zh: '成本中心', hi: 'लागत केंद्र', es: 'Centro de costos', ar: 'مركز التكلفة',
    fr: 'Centre de coûts', bn: 'ব্যয় কেন্দ্র', pt: 'Centro de custo', id: 'Pusat biaya',
    ur: 'لاگت مرکز', ru: 'Центр затрат', de: 'Kostenstelle', ja: '原価部門',
    pcm: 'Budget code', arz: 'مركز التكلفة', mr: 'खर्च केंद्र', vi: 'Mã chi phí',
    te: 'వ్యయ కేంద్రం', sw: 'Kituo cha gharama', ha: 'Lambar kasafin kudi',
  },
  'license': {
    zh: '执业编号', hi: 'लाइसेंस नं.', es: 'N.º de licencia', ar: 'رقم الترخيص',
    fr: 'N° de licence', bn: 'লাইসেন্স নং', pt: 'Registro / Licença', id: 'No. izin',
    ur: 'لائسنس نمبر', ru: '№ лицензии', de: 'Approbation / Lizenz', ja: '免許番号',
    pcm: 'License No.', arz: 'رقم الترخيص', mr: 'परवाना क्र.', vi: 'Số chứng chỉ',
    te: 'లైసెన్స్ సంఖ్య', sw: 'Namba ya leseni', ha: 'Lambar lasisi',
  },
  'official clinical record': {
    zh: '正式医疗记录', hi: 'आधिकारिक नैदानिक रिकॉर्ड', es: 'Registro clínico oficial', ar: 'سجل طبي رسمي',
    fr: 'Dossier clinique officiel', bn: 'সরকারি ক্লিনিক্যাল রেকর্ড', pt: 'Prontuário clínico oficial', id: 'Rekam medis resmi',
    ur: 'سرکاری طبی ریکارڈ', ru: 'Официальная медзапись', de: 'Amtliche Patientenakte', ja: '公式診療記録',
    pcm: 'Official hospital record', arz: 'سجل طبي رسمي', mr: 'अधिकृत वैद्यकीय नोंद', vi: 'Hồ sơ bệnh án chính thức',
    te: 'అధికారిక వైద్య రికార్డు', sw: 'Rekodi rasmi ya kitabibu', ha: 'Takardar asibiti ta hukuma',
  },
  'patient identification': {
    zh: '患者身份信息', hi: 'रोगी की पहचान', es: 'Identificación del paciente', ar: 'هوية المريض',
    fr: 'Identification du patient', bn: 'রোগীর পরিচয়', pt: 'Identificação do paciente', id: 'Identitas pasien',
    ur: 'مریض کی شناخت', ru: 'Идентификация пациента', de: 'Patientenidentifikation', ja: '患者識別情報',
    pcm: 'Patient details', arz: 'بيانات المريض', mr: 'रुग्णाची ओळख', vi: 'Thông tin bệnh nhân',
    te: 'రోగి గుర్తింపు', sw: 'Utambulisho wa mgonjwa', ha: 'Bayanin majiyyaci',
  },
  'sign-off': {
    zh: '签署确认', hi: 'हस्ताक्षर पुष्टि', es: 'Firma y cierre', ar: 'الاعتماد والتوقيع',
    fr: 'Validation et signatures', bn: 'স্বাক্ষর ও অনুমোদন', pt: 'Assinaturas e aprovação', id: 'Pengesahan',
    ur: 'توثیق اور دستخط', ru: 'Подписание', de: 'Freigabe & Unterschrift', ja: '承認・署名',
    pcm: 'Final sign-off', arz: 'الاعتماد والتوقيع', mr: 'अंतिम स्वाक्षरी', vi: 'Ký xác nhận',
    te: 'సంతకాలు మరియు ఆమోదం', sw: 'Idhini na sahihi', ha: 'Sa hannu da amincewa',
  },
  'yes': {
    zh: '是', hi: 'हाँ', es: 'Sí', ar: 'نعم', fr: 'Oui', bn: 'হ্যাঁ', pt: 'Sim', id: 'Ya',
    ur: 'جی ہاں', ru: 'Да', de: 'Ja', ja: 'はい', pcm: 'Yes', arz: 'أيوه', mr: 'होय', vi: 'Có',
    te: 'అవును', sw: 'Ndiyo', ha: 'Eh',
  },
  'no': {
    zh: '否', hi: 'नहीं', es: 'No', ar: 'لا', fr: 'Non', bn: 'না', pt: 'Não', id: 'Tidak',
    ur: 'نہیں', ru: 'Нет', de: 'Nein', ja: 'いいえ', pcm: 'No', arz: 'لأ', mr: 'नाही', vi: 'Không',
    te: 'కాదు', sw: 'Hapana', ha: 'A’a',
  },
  'routine': {
    zh: '常规', hi: 'सामान्य', es: 'Rutina', ar: 'عادي', fr: 'Routine', bn: 'সাধারণ', pt: 'Rotina', id: 'Rutin',
    ur: 'معمول', ru: 'Плановый', de: 'Routine', ja: '通常', pcm: 'Normal', arz: 'عادي', mr: 'नेहमीचे', vi: 'Thường quy',
    te: 'సాధారణ', sw: 'Kawaida', ha: 'Na yau da kullum',
  },
  'urgent': {
    zh: '紧急', hi: 'अत्यावश्यक', es: 'Urgente', ar: 'عاجل', fr: 'Urgent', bn: 'জরুরি', pt: 'Urgente', id: 'Mendesak',
    ur: 'فوری', ru: 'Срочный', de: 'Dringend', ja: '至急', pcm: 'Sharp-sharp', arz: 'عاجل', mr: 'तातडीचे', vi: 'Khẩn',
    te: 'అత్యవసరం', sw: 'Haraka', ha: 'Gaggawa',
  },
  'stat': {
    zh: '立即 (STAT)', hi: 'तत्काल (STAT)', es: 'Inmediato (STAT)', ar: 'فوري (STAT)', fr: 'Immédiat (STAT)',
    bn: 'তাৎক্ষণিক (STAT)', pt: 'Imediato (STAT)', id: 'Segera (STAT)', ur: 'فوری (STAT)', ru: 'Экстренно (STAT)',
    de: 'Sofort (STAT)', ja: '緊急 (STAT)', pcm: 'Now-now (STAT)', arz: 'حالاً (STAT)', mr: 'तत्काळ (STAT)',
    vi: 'Cấp cứu (STAT)', te: 'తక్షణం (STAT)', sw: 'Sasa hivi (STAT)', ha: 'Yanzu-yanzu (STAT)',
  },
  'male': {
    zh: '男', hi: 'पुरुष', es: 'Masculino', ar: 'ذكر', fr: 'Masculin', bn: 'পুরুষ', pt: 'Masculino', id: 'Laki-laki',
    ur: 'مرد', ru: 'Мужской', de: 'Männlich', ja: '男性', pcm: 'Man', arz: 'ذكر', mr: 'पुरुष', vi: 'Nam',
    te: 'పురుషుడు', sw: 'Mwanaume', ha: 'Namiji',
  },
  'female': {
    zh: '女', hi: 'महिला', es: 'Femenino', ar: 'أنثى', fr: 'Féminin', bn: 'মহিলা', pt: 'Feminino', id: 'Perempuan',
    ur: 'عورت', ru: 'Женский', de: 'Weiblich', ja: '女性', pcm: 'Woman', arz: 'أنثى', mr: 'स्त्री', vi: 'Nữ',
    te: 'స్త్రీ', sw: 'Mwanamke', ha: 'Mace',
  },
};

const FULL_DICT: Record<string, Partial<LangDict>> = {
  ...FULL_CLINICAL_LEXICON,
  ...CATALOG_EXTRA_DICT,
  ...EXTRA_CLINICAL_DICT,
  ...PROCEDURES_AND_LABELS_DICT,
  ...FACILITY_PACKS_I18N_DICT,
  ...INFECTIOUS_PACK_I18N_DICT,
  ...DICT,
};

// Clean exact overrides for compound form titles so titles read naturally across all 20 languages
const EXACT_TITLE_OVERRIDES: Record<string, Partial<LangDict>> = {
  'official supplier purchase order (po)': {
    zh: '官方供应商采购单 (PO)', hi: 'आधिकारिक आपूर्तिकर्ता क्रय आदेश (PO)', es: 'Orden de Compra Oficial (PO)', ar: 'أمر شراء رسمي للموردين (PO)',
    fr: 'Bon de commande fournisseur officiel (PO)', bn: 'সরকারি সরবরাহকারী ক্রয় আদেশ (PO)', pt: 'Ordem de Compra Oficial (PO)', id: 'Pesanan Pembelian Pemasok Resmi (PO)',
    ur: 'سرکاری سپلائر خریداری آرڈر (PO)', ru: 'Официальный заказ поставщику (PO)', de: 'Offizielle Lieferantenbestellung (PO)', ja: '公式発注書 (PO)',
    pcm: 'Official Supplier Buy Order (PO)', arz: 'أمر شراء رسمي للمورد (PO)', mr: 'अधिकृत पुरवठादार खरेदी आदेश (PO)', vi: 'Đơn đặt hàng nhà cung cấp chính thức (PO)',
    te: 'అధికారిక సరఫరాదారు కొనుగోలు ఆర్డర్ (PO)', sw: 'Agizo Rasmi la Ununuzi (PO)', ha: 'Odar Siyayya ta Hukuma (PO)',
  },
  'bulk drug & formulary requisition order': {
    zh: '批量药品与处方集申领单', hi: 'थोक दवा और फ़ॉर्मूलरी मांग आदेश', es: 'Pedido de Medicamentos a Granel y Formulario', ar: 'طلب توريد أدوية بالجملة',
    fr: 'Commande groupée de médicaments et formulaire', bn: 'পাইকারি ওষুধ ও ফর্মুলারি চাহিদাপত্র', pt: 'Pedido de Medicamentos em Lote', id: 'Order Obat Massal & Formularium',
    ur: 'تھوک ادویات اور فارمولری آرڈر', ru: 'Оптовый заказ лекарств и формуляра', de: 'Sammelbestellung Arzneimittel & Liste', ja: '医薬品一括請求オーダー',
    pcm: 'Bulk Drug Request Order', arz: 'طلب أدوية بالجملة', mr: 'घाऊक औषध मागणी आदेश', vi: 'Đơn yêu cầu thuốc số lượng lớn',
    te: 'బల్క్ మందుల అభ్యర్థన ఆర్డర్', sw: 'Agizo la Dawa kwa Jumla', ha: 'Odar Magunguna da Yawa',
  },
  'supplier invoice & 3-way match voucher': {
    zh: '供应商发票与三单匹配凭证', hi: 'आपूर्तिकर्ता चालान और 3-वे मिलान वाउचर', es: 'Factura de Proveedor y Comprobante de 3 Vías', ar: 'فاتورة المورد وسند المطابقة الثلاثية',
    fr: 'Facture fournisseur et bon de rapprochement à 3 voies', bn: 'সরবরাহকারী চালান ও ৩-মুখী মিল ভাউচার', pt: 'Fatura de Fornecedor e Conciliação Tripla', id: 'Faktur Pemasok & Voucher 3-Way Match',
    ur: 'سپلائر رسید اور 3-طرفہ مطابقت واؤچر', ru: 'Счёт поставщика и акт трёхсторонней сверки', de: 'Lieferantenrechnung & 3-Wege-Abgleich', ja: '請求書・三点照合伝票',
    pcm: 'Supplier Bill & 3-Way Match Voucher', arz: 'فاتورة المورد ومستند المطابقة الثلاثية', mr: 'पुरवठादार बिल व ३-मार्गी जुळवणी व्हाउचर', vi: 'Hóa đơn & phiếu đối chiếu 3 bên',
    te: 'సరఫరాదారు బిల్లు & 3-వే మ్యాచ్ వోచర్', sw: 'Ankara ya Msambazaji na Vocha', ha: 'Rasit din Mai Kaya da Bauca',
  },
  'master vendor supply & service contract': {
    zh: '主供应商供货与服务合同', hi: 'मुख्य विक्रेता आपूर्ति और सेवा अनुबंध', es: 'Contrato Marco de Suministro y Servicios', ar: 'عقد التوريد والخدمات الرئيسي للموردين',
    fr: 'Contrat-cadre de fourniture et de services', bn: 'প্রধান সরবরাহকারী ও সেবা চুক্তি', pt: 'Contrato-Mestre de Fornecimento e Serviços', id: 'Kontrak Induk Pasokan & Layanan Vendor',
    ur: 'بنیادی سپلائر سپلائی اور سروس معاہدہ', ru: 'Рамочный договор поставки и услуг', de: 'Rahmenvertrag für Lieferung & Dienste', ja: '基本供給・サービス契約書',
    pcm: 'Main Vendor Supply & Service Contract', arz: 'عقد التوريد والخدمات الرئيسي', mr: 'मुख्य पुरवठादार पुरवठा व सेवा करार', vi: 'Hợp đồng khung cung ứng & dịch vụ',
    te: 'ప్రధాన సరఫరా & సేవా ఒప్పందం', sw: 'Mkataba Mkuu wa Ugavi na Huduma', ha: 'Babbar Kwangilar Kaya da Hidima',
  },
  'mutual non-disclosure agreement (nda)': {
    zh: '双向保密协议 (NDA)', hi: 'पारस्परिक गोपनीयता समझौता (NDA)', es: 'Acuerdo Mutuo de Confidencialidad (NDA)', ar: 'اتفاقية عدم إفصاح متبادلة (NDA)',
    fr: 'Accord mutuel de confidentialité (NDA)', bn: 'পারস্পরিক গোপনীয়তা চুক্তি (NDA)', pt: 'Acordo Mútuo de Confidencialidade (NDA)', id: 'Perjanjian Kerahasiaan Bersama (NDA)',
    ur: 'باہمی عدم افشاء معاہدہ (NDA)', ru: 'Соглашение о неразглашении (NDA)', de: 'Gegenseitige Geheimhaltungsvereinbarung (NDA)', ja: '相互秘密保持契約 (NDA)',
    pcm: 'Mutual Secret Agreement (NDA)', arz: 'اتفاقية سرية متبادلة (NDA)', mr: 'परस्पर गोपनीयता करार (NDA)', vi: 'Thỏa thuận bảo mật song phương (NDA)',
    te: 'పరస్పర గోప్యతా ఒప్పందం (NDA)', sw: 'Mkataba wa Usiri (NDA)', ha: 'Yarjejeniyar Sirri (NDA)',
  },
  'service level agreement (sla) & uptime schedule': {
    zh: '服务等级协议 (SLA) 与在线率表', hi: 'सेवा स्तर समझौता (SLA) और अपटाइम अनुसूची', es: 'Acuerdo de Nivel de Servicio (SLA) y Disponibilidad', ar: 'اتفاقية مستوى الخدمة (SLA) وجدول الجاهزية',
    fr: 'Accord de niveau de service (SLA) et disponibilité', bn: 'সেবা মান চুক্তি (SLA) ও সচলতা তালিকা', pt: 'Acordo de Nível de Serviço (SLA) e Disponibilidade', id: 'Perjanjian Tingkat Layanan (SLA) & Uptime',
    ur: 'سروس لیول معاہدہ (SLA) اور اپ ٹائم شیڈول', ru: 'Соглашение об уровне услуг (SLA)', de: 'Service-Level-Vereinbarung (SLA) & Verfügbarkeit', ja: 'サービス水準合意書 (SLA)',
    pcm: 'Service Level Agreement (SLA) & Uptime', arz: 'اتفاقية مستوى الخدمة (SLA)', mr: 'सेवा स्तर करार (SLA) व उपलब्धता', vi: 'Thỏa thuận mức dịch vụ (SLA)',
    te: 'సేవా స్థాయి ఒప్పందం (SLA)', sw: 'Mkataba wa Kiwango cha Huduma (SLA)', ha: 'Yarjejeniyar Ingancin Hidima (SLA)',
  },
  'informed consent for surgical procedure': {
    zh: '外科手术知情同意书', hi: 'शल्य प्रक्रिया हेतु सूचित सहमति', es: 'Consentimiento Informado para Cirugía', ar: 'موافقة مستنيرة لإجراء جراحي',
    fr: 'Consentement éclairé pour intervention chirurgicale', bn: 'অস্ত্রোপচারের জন্য অবহিত সম্মতিপত্র', pt: 'Consentimento Informado para Cirurgia', id: 'Persetujuan Tindakan Bedah',
    ur: 'سرجری کے لیے باخبر رضامندی', ru: 'Информированное согласие на операцию', de: 'Aufklärungsbogen & Einwilligung zur Operation', ja: '手術に関するインフォームド・コンセント',
    pcm: 'Informed Consent for Operation', arz: 'موافقة مستنيرة على عملية جراحية', mr: 'शस्त्रक्रियेसाठी माहितीपूर्ण संमतीपत्र', vi: 'Giấy cam kết đồng ý phẫu thuật',
    te: 'శస్త్రచికిత్సకు సమాచార సమ్మతి పత్రం', sw: 'Idhini ya Upasuaji', ha: 'Takardar Yarda da Tiyata',
  },
  'who surgical safety checklist': {
    zh: 'WHO 手术安全核查表', hi: 'WHO शल्य सुरक्षा चेकलिस्ट', es: 'Lista de Seguridad Quirúrgica de la OMS', ar: 'قائمة منظمة الصحة العالمية لسلامة الجراحة',
    fr: 'Liste de contrôle de sécurité chirurgicale OMS', bn: 'WHO অস্ত্রোপচার নিরাপত্তা চেকলিস্ট', pt: 'Checklist de Segurança Cirúrgica da OMS', id: 'Daftar Tilik Keselamatan Bedah WHO',
    ur: 'WHO سرجیکل سیفٹی چیک لسٹ', ru: 'Чек-лист хирургической безопасности ВОЗ', de: 'WHO-Checkliste für OP-Sicherheit', ja: 'WHO 手術安全チェックリスト',
    pcm: 'WHO Operation Safety Checklist', arz: 'قائمة سلامة الجراحة من الصحة العالمية', mr: 'WHO शस्त्रक्रिया सुरक्षा चेकलिस्ट', vi: 'Bảng kiểm an toàn phẫu thuật WHO',
    te: 'WHO శస్త్రచికిత్స భద్రతా చెక్‌లిస్ట్', sw: 'Orodha Hakiki ya Usalama wa Upasuaji (WHO)', ha: 'Jerin Tsaron Tiyata na WHO',
  },
  'emergency triage & initial assessment': {
    zh: '急诊分诊与初步评估', hi: 'आपातकालीन ट्राइएज और प्रारंभिक मूल्यांकन', es: 'Triaje de Emergencia y Evaluación Inicial', ar: 'فرز الطوارئ والتقييم الأولي',
    fr: 'Triage des urgences et évaluation initiale', bn: 'জরুরি ট্রায়াজ ও প্রাথমিক মূল্যায়ন', pt: 'Triagem de Emergência e Avaliação Inicial', id: 'Triase Gawat Darurat & Penilaian Awal',
    ur: 'ہنگامی ٹرائیج اور ابتدائی جائزہ', ru: 'Экстренная сортировка и первичный осмотр', de: 'Notfall-Triage & Ersteinschätzung', ja: '救急トリアージ・初期評価',
    pcm: 'Emergency Triage & First Check', arz: 'فرز الطوارئ والتقييم المبدئي', mr: 'तातडीचे वर्गीकरण व प्राथमिक मूल्यांकन', vi: 'Phân loại cấp cứu & đánh giá ban đầu',
    te: 'అత్యవసర ట్రయాజ్ & ప్రాథమిక అంచనా', sw: 'Uainishaji wa Dharura na Tathmini ya Awali', ha: 'Rarrabawar Gaggawa da Binciken Farko',
  },
  'blood transfusion informed consent & type verification': {
    zh: '输血知情同意与血型核查', hi: 'रक्ताधान सहमति एवं रक्त समूह सत्यापन', es: 'Consentimiento de Transfusión y Verificación de Tipo', ar: 'موافقة نقل الدم والتحقق من الفصيلة',
    fr: 'Consentement transfusionnel et vérification du groupe', bn: 'রক্ত সঞ্চালন সম্মতি ও গ্রুপ যাচাই', pt: 'Consentimento de Transfusão e Tipagem', id: 'Persetujuan Transfusi & Verifikasi Golongan Darah',
    ur: 'انتقال خون کی رضامندی اور گروپ تصدیق', ru: 'Согласие на переливание и проверка группы крови', de: 'Einwilligung Bluttransfusion & Gruppenprüfung', ja: '輸血同意書・血液型確認',
    pcm: 'Blood Transfer Consent & Group Check', arz: 'موافقة نقل الدم والتأكد من الفصيلة', mr: 'रक्तसंक्रमण संमती व रक्तगट पडताळणी', vi: 'Cam kết truyền máu & xác minh nhóm máu',
    te: 'రక్త మార్పిడి సమ్మతి & గ్రూప్ ధృవీకరణ', sw: 'Idhini ya Uhamishaji Damu', ha: 'Yarda da Karin Jini da Bincike',
  },
  'operative procedure report': {
    zh: '手术记录报告', hi: 'ऑपरेशन प्रक्रिया रिपोर्ट', es: 'Informe Operatorio', ar: 'تقرير العملية الجراحية',
    fr: 'Compte rendu opératoire', bn: 'অস্ত্রোপচার প্রতিবেদন', pt: 'Relatório Operatório', id: 'Laporan Operasi',
    ur: 'آپریشن رپورٹ', ru: 'Протокол операции', de: 'Operationsbericht', ja: '手術記録',
    pcm: 'Operation Report', arz: 'تقرير العملية', mr: 'शस्त्रक्रिया अहवाल', vi: 'Báo cáo phẫu thuật',
    te: 'ఆపరేషన్ నివేదిక', sw: 'Ripoti ya Upasuaji', ha: 'Rahoton Tiyata',
  },
  'pre-anesthesia evaluation record': {
    zh: '麻醉前评估记录', hi: 'प्री-एनेस्थीसिया मूल्यांकन रिकॉर्ड', es: 'Evaluación Preanestésica', ar: 'تقييم ما قبل التخدير',
    fr: 'Évaluation pré-anesthésique', bn: 'অ্যানেসথেসিয়া-পূর্ব মূল্যায়ন', pt: 'Avaliação Pré-Anestésica', id: 'Evaluasi Pra-Anestesi',
    ur: 'بے ہوشی سے قبل جائزہ', ru: 'Преданестезиологический осмотр', de: 'Prämedikationsgespräch & Narkoseevaluation', ja: '麻酔前評価記録',
    pcm: 'Before-Anesthesia Check Record', arz: 'تقييم ما قبل التخدير', mr: 'भूलपूर्व मूल्यांकन नोंद', vi: 'Đánh giá tiền mê',
    te: 'మత్తుమందు పూర్వ మూల్యాంకనం', sw: 'Tathmini ya Kabla ya Nusu Kaputi', ha: 'Binciken Kafin Kwayar Barci',
  },
  'clinical pathology diagnostic report': {
    zh: '临床病理诊断报告', hi: 'नैदानिक पैथोलॉजी निदान रिपोर्ट', es: 'Informe de Patología Clínica', ar: 'تقرير تشخيص علم الأمراض السريري',
    fr: 'Rapport diagnostique de pathologie clinique', bn: 'ক্লিনিকাল প্যাথলজি রিপোর্ট', pt: 'Laudo de Patologia Clínica', id: 'Laporan Diagnostik Patologi Klinis',
    ur: 'کلینیکل پیتھالوجی رپورٹ', ru: 'Диагностический отчёт клинической патологии', de: 'Befundbericht Klinische Pathologie', ja: '臨床病理診断報告書',
    pcm: 'Lab Pathology Test Report', arz: 'تقرير باثولوجيا سريرية', mr: 'पॅथॉलॉजी निदान अहवाल', vi: 'Báo cáo giải phẫu bệnh lâm sàng',
    te: 'క్లినికల్ పాథాలజీ నివేదిక', sw: 'Ripoti ya Patholojia ya Kliniki', ha: 'Rahoton Binciken Pathology',
  },
};

const EFFECTIVE_FULL_DICT: Record<string, Partial<LangDict>> = {
  ...FULL_DICT,
  ...EXACT_TITLE_OVERRIDES,
};

// Pre-split single-word map (O(1) lookup) and pre-compiled multi-word regex list (zero runtime RegExp churn!)
const WORD_MAP = new Map<string, Partial<LangDict>>();
const MULTI_WORD_REGEXES: Array<{re: RegExp; map: Partial<LangDict>}> = [];

const cleanCompoundValue = (val: string): string =>
  val.includes(' / ') ? val.split(' / ')[0].trim() : val;

for (const [rawKey, map] of Object.entries(FULL_DICT)) {
  const k = rawKey.trim().toLowerCase();
  if (k.length < 3) continue;
  if (/^[a-z0-9'’-]+$/.test(k)) {
    WORD_MAP.set(k, map);
  } else if (k.includes(' ') && k.split(' ').length <= 4) {
    const escaped = k.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
    MULTI_WORD_REGEXES.push({
      re: new RegExp(`(?<![A-Za-z0-9])${escaped}(?![A-Za-z0-9])`, 'gi'),
      map,
    });
  }
}
// Sort multi-word regexes longest-first once at module load
MULTI_WORD_REGEXES.sort((a, b) => b.re.source.length - a.re.source.length);

// Ensure crisp single-word replacements for common words that carry slash labels in exact dicts
WORD_MAP.set('order', {
  zh: '订单', hi: 'आदेश', es: 'orden', ar: 'طلب', fr: 'commande', bn: 'আদেশ', pt: 'pedido', id: 'pesanan',
  ur: 'آرڈر', ru: 'заказ', de: 'Bestellung', ja: 'オーダー', pcm: 'order', arz: 'طلب', mr: 'आदेश', vi: 'lệnh',
  te: 'ఆర్డర్', sw: 'agizo', ha: 'oda',
});
WORD_MAP.set('notes', {
  zh: '记录', hi: 'नोट्स', es: 'notas', ar: 'ملاحظات', fr: 'notes', bn: 'নোট', pt: 'notas', id: 'catatan',
  ur: 'نوٹس', ru: 'записи', de: 'Notizen', ja: '記録', pcm: 'notes', arz: 'ملاحظات', mr: 'नोंदी', vi: 'ghi chú',
  te: 'నోట్స్', sw: 'maelezo', ha: 'bayanai',
});
WORD_MAP.set('book', {
  zh: '登记簿', hi: 'पुस्तिका', es: 'libro', ar: 'سجل', fr: 'registre', bn: 'বই', pt: 'livro', id: 'buku',
  ur: 'کتاب', ru: 'книга', de: 'Buch', ja: '台帳', pcm: 'book', arz: 'دفتر', mr: 'वही', vi: 'sổ',
  te: 'పుస్తకం', sw: 'kitabu', ha: 'littafi',
});

function matchCapitalization(source: string, translated: string): string {
  if (!source || !translated) return translated;
  if (source[0] === source[0].toUpperCase() && source[0] !== source[0].toLowerCase()) {
    if (translated[0] && translated[0] !== translated[0].toUpperCase()) {
      return translated[0].toUpperCase() + translated.slice(1);
    }
  }
  return translated;
}

const SINGLE_WORD_TOKEN_RE = /[A-Za-z][A-Za-z'’-]*[A-Za-z]|[A-Za-z]{3,}/g;
const TRANSLATION_CACHE_LIMIT = 8000;
const translateCache = new Map<string, string>();

/**
 * O(1)-amortized two-pass token-protected translator:
 * 1) Applies pre-compiled multi-word phrase matches to sentinels (no re-matching!)
 * 2) Applies O(1) word-map lookup to remaining English tokens
 * 3) Restores sentinels cleanly
 */
function translateSegment(segment: string, lang: FormLanguageCode): string {
  const s = segment.trim();
  if (!s) return s;
  const lower = s.toLowerCase();
  const exact = EFFECTIVE_FULL_DICT[lower]?.[lang];
  if (exact) return matchCapitalization(s, exact);

  const egMatch = s.match(/^(e\.g\.?,?\s+)(.+)$/i);
  if (egMatch) {
    return `${egMatch[1]}${translateSegment(egMatch[2], lang)}`;
  }

  const tokens: string[] = [];
  let work = s;

  // Pass 1: pre-compiled multi-word phrases (fast: only runs when string has spaces)
  if (work.includes(' ')) {
    for (let i = 0; i < MULTI_WORD_REGEXES.length; i++) {
      const entry = MULTI_WORD_REGEXES[i];
      const replacement = entry.map[lang];
      if (!replacement) continue;
      entry.re.lastIndex = 0;
      if (entry.re.test(work)) {
        entry.re.lastIndex = 0;
        const cleanVal = cleanCompoundValue(replacement);
        work = work.replace(entry.re, (matched) => {
          const idx = tokens.push(matchCapitalization(matched, cleanVal)) - 1;
          return `\uE000${idx}\uE001`;
        });
      }
    }
  }

  // Pass 2: single-pass O(1) token replacement for remaining English words
  let changed = tokens.length > 0;
  work = work.replace(SINGLE_WORD_TOKEN_RE, (word) => {
    const entry = WORD_MAP.get(word.toLowerCase());
    const replacement = entry?.[lang];
    if (!replacement) return word;
    changed = true;
    return matchCapitalization(word, cleanCompoundValue(replacement));
  });

  if (!changed) return s;

  // Pass 3: restore protected phrase tokens
  return tokens.length > 0
    ? work.replace(/\uE000(\d+)\uE001/g, (_, idxStr) => tokens[Number(idxStr)] ?? '')
    : work;
}

/**
 * Translates any clinical or administrative form title, section, field label, option,
 * placeholder, table header, category, or UI label deterministically into any of the
 * 20 supported languages without network calls.
 */
export function translateClinicalText(raw: string, lang: FormLanguageCode): string {
  if (!raw) return '';
  if (lang === 'en') {
    const {en} = splitLegacyBilingualLabel(raw);
    return en;
  }

  const cacheKey = `${lang}\0${raw}`;
  const cached = translateCache.get(cacheKey);
  if (cached !== undefined) return cached;

  const {en, fr} = splitLegacyBilingualLabel(raw);
  let result: string;
  if (lang === 'fr' && fr) {
    result = fr;
  } else {
    const trimmed = en.trim();
    if (!trimmed) {
      result = trimmed;
    } else {
      const lower = trimmed.toLowerCase();
      const exact = EFFECTIVE_FULL_DICT[lower]?.[lang];
      if (exact) {
        result = matchCapitalization(trimmed, exact);
      } else if (/\s[—–]\s/.test(trimmed)) {
        const parts = trimmed.split(/(\s[—–]\s)/);
        result = parts
          .map((part, idx) => (idx % 2 === 1 ? part : translateClinicalText(part, lang)))
          .join('');
      } else if (trimmed.includes(' | ')) {
        result = trimmed
          .split(' | ')
          .map((p) => translateClinicalText(p, lang))
          .join(' | ');
      } else if (trimmed.includes(' / ') && !PRESERVED_SLASH_TOKENS.test(trimmed)) {
        result = trimmed
          .split(' / ')
          .map((p) => translateSegment(p, lang))
          .join(' / ');
      } else if (trimmed.includes(': ') && trimmed.length < 180) {
        const colonIdx = trimmed.indexOf(': ');
        const head = trimmed.slice(0, colonIdx);
        const tail = trimmed.slice(colonIdx + 2);
        result = `${translateClinicalText(head, lang)}: ${translateClinicalText(tail, lang)}`;
      } else {
        const composed = translateSegment(trimmed, lang);
        result = composed !== trimmed ? composed : lang === 'fr' && fr ? fr : trimmed;
      }
    }
  }

  if (translateCache.size >= TRANSLATION_CACHE_LIMIT) {
    translateCache.clear();
  }
  translateCache.set(cacheKey, result);
  return result;
}

export function translateDepartmentName(name: string, lang: FormLanguageCode): string {
  if (lang === 'en') return name;
  const exact = DEPT_NAME_DICT[name.trim().toLowerCase()]?.[lang];
  return exact ?? translateClinicalText(name, lang);
}

export function translateDocType(docType: string, lang: FormLanguageCode, fallbackLabel?: string): string {
  if (lang === 'en') return fallbackLabel ?? docType;
  const exact = DOC_TYPE_DICT[docType.trim().toLowerCase()]?.[lang];
  return exact ?? translateClinicalText(fallbackLabel ?? docType, lang);
}

export function translateCategory(category: string, lang: FormLanguageCode): string {
  if (lang === 'en') return category;
  const exact = CATEGORY_DICT[category.trim().toLowerCase()]?.[lang];
  return exact ?? translateClinicalText(category, lang);
}

export function translateFormTitle(title: string, lang: FormLanguageCode): string {
  return translateClinicalText(title, lang);
}

export function translateUiText(text: string, lang: FormLanguageCode): string {
  return translateClinicalText(text, lang);
}

/**
 * Normalizes text across Latin accents, Arabic diacritics/Alef/Teh-Marbuta, and case
 * for fast multilingual search matching.
 */
export function normalizeMultilingualSearch(input: string): string {
  return input
    .trim()
    .toLowerCase()
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '') // strip Latin/Vietnamese combining marks
    .replace(/[\u064b-\u065f\u0670]/g, '') // strip Arabic harakat
    .replace(/[أإآ]/g, 'ا')
    .replace(/ة/g, 'ه')
    .replace(/ى/g, 'ي')
    .replace(/[’']/g, "'")
    .trim();
}

interface ReverseSearchEntry {
  normValue: string;
  englishKey: string;
  deptHint?: string;
}

let cachedReverseIndex: ReverseSearchEntry[] | null = null;

// Maps normalized English department names → canonical department codes for native search
const DEPT_NAME_TO_CODE: Record<string, string> = {
  'anesthesiology & pain': 'ANES',
  'cardiology & vascular': 'CARD',
  "doctors' notes & rounds": 'NOTES',
  'ent, dental & ophthalmology': 'ENT',
  'emergency medicine': 'ER',
  'endocrinology & diabetes': 'ENDO',
  'facilities, maintenance & biomed': 'FAC',
  'finance, accounts & procurement': 'FIN',
  'gastroenterology & endoscopy': 'GI',
  'health info, quality & legal': 'HIM',
  'human resources & staffing': 'HR',
  'it, security & corporate governance': 'IT',
  'infectious disease & ipc': 'ID',
  'intensive care unit': 'ICU',
  'internal medicine': 'MED',
  'inventory, stocks & supply chain': 'INV',
  'laboratory & pathology': 'LAB',
  'nephrology & dialysis': 'NEPH',
  'neurology & stroke': 'NEUR',
  'nursing & inpatient care': 'NURS',
  'obstetrics & gynecology': 'OB',
  'oncology & hematology': 'ONC',
  'orthopedics & rehab': 'ORTHO',
  'pediatrics & neonatology': 'PEDS',
  'pharmacy & therapeutics': 'PHARM',
  'psychiatry & behavioral health': 'PSYCH',
  'pulmonology & respiratory': 'PULM',
  'radiology & imaging': 'RAD',
  'surgery & perioperative': 'SURG',
  'emergency': 'ER',
  'emergency dept': 'ER',
  'emergency department': 'ER',
  'emergency room': 'ER',
  'cardiology': 'CARD',
  'neurology': 'NEUR',
  'oncology': 'ONC',
  'pediatrics': 'PEDS',
  'pharmacy': 'PHARM',
  'psychiatry': 'PSYCH',
  'radiology': 'RAD',
  'laboratory': 'LAB',
  'surgery': 'SURG',
  'nursing': 'NURS',
  'anesthesiology': 'ANES',
  'nephrology': 'NEPH',
  'pulmonology': 'RESP',
  'endocrinology': 'ENDO',
  'gastroenterology': 'GAST',
  'orthopedics': 'ORTHO',
  'obstetrics': 'OBGYN',
  'icu': 'ICU',
};

function getReverseSearchIndex(): ReverseSearchEntry[] {
  if (cachedReverseIndex) return cachedReverseIndex;
  const entries: ReverseSearchEntry[] = [];
  const seen = new Set<string>();
  for (const [engKey, map] of Object.entries(EFFECTIVE_FULL_DICT)) {
    const deptHint = DEPT_NAME_TO_CODE[engKey];
    for (const val of Object.values(map)) {
      if (!val) continue;
      const norm = normalizeMultilingualSearch(val);
      if (norm.length < 2) continue;
      const dedupeKey = `${norm}\0${engKey}`;
      if (seen.has(dedupeKey)) continue;
      seen.add(dedupeKey);
      entries.push({normValue: norm, englishKey: engKey, deptHint});
    }
  }
  cachedReverseIndex = entries;
  return entries;
}

const CJK_RE = /[\u3040-\u30ff\u3400-\u4dbf\u4e00-\u9fff]/;

/**
 * Expands a search token typed in ANY of the 20 languages (e.g. "الموافقة", "consentement",
 * "出院", "सहमति", "Einwilligung", "同意", "idhini", "yarda", "согласие", "urgencias")
 * into canonical English search terms and matching department codes so SQL & client search
 * find matching forms immediately regardless of language.
 */
export function expandMultilingualSearchTerms(rawToken: string): {
  terms: string[];
  deptCodes: string[];
} {
  const trimmed = rawToken.trim();
  const terms = new Set<string>();
  const deptCodes = new Set<string>();
  if (!trimmed) return {terms: [], deptCodes: []};
  terms.add(trimmed);

  const normQuery = normalizeMultilingualSearch(trimmed);
  if (normQuery.length < 2) {
    return {terms: [...terms], deptCodes: []};
  }

  // Strip Arabic definite prefix "ال" for higher precision lookup
  const normBareArabic = /^ال.{2,}$/.test(normQuery) ? normQuery.slice(2) : normQuery;
  const isCjk = CJK_RE.test(normQuery);
  const index = getReverseSearchIndex();

  const exactMatches: typeof index = [];
  const partialMatches: typeof index = [];

  for (const entry of index) {
    if (entry.normValue === normQuery || entry.normValue === normBareArabic) {
      exactMatches.push(entry);
    } else if (
      entry.normValue.includes(normQuery) ||
      (normBareArabic !== normQuery && entry.normValue.includes(normBareArabic)) ||
      (isCjk && entry.normValue.length >= 2 && normQuery.includes(entry.normValue))
    ) {
      partialMatches.push(entry);
    }
  }

  const chosen = exactMatches.length > 0 ? exactMatches : partialMatches;
  // Prefer shorter canonical keys (e.g. "consent" over "blood transfusion consent")
  chosen.sort((a, b) => a.englishKey.length - b.englishKey.length);

  for (const entry of chosen) {
    if (entry.deptHint) {
      deptCodes.add(entry.deptHint);
    }
    const cleanKey = entry.englishKey.trim();
    if (cleanKey.length >= 2 && cleanKey.length <= 36 && !/[().]/.test(cleanKey)) {
      if (cleanKey.includes(' / ')) {
        for (const p of cleanKey.split(' / ')) {
          const pt = p.trim();
          if (pt.length >= 3) terms.add(pt);
        }
      } else {
        terms.add(cleanKey);
      }
    }
    // If we already have crisp exact matches, stop before dragging in long phrases
    if (exactMatches.length > 0 && terms.size >= 5) break;
    if (terms.size >= 6) break;
  }

  return {terms: [...terms], deptCodes: [...deptCodes]};
}

/**
 * Returns formatted primary + optional secondary label pair for single-language or bilingual display.
 */
export function formatFormLabel(
  raw: string,
  primaryLang: FormLanguageCode = 'en',
  secondaryLang?: FormLanguageCode | null,
): {
  primary: string;
  secondary: string | null;
  isRtlPrimary: boolean;
  isRtlSecondary: boolean;
} {
  const primary = translateClinicalText(raw, primaryLang);
  if (!secondaryLang || secondaryLang === primaryLang) {
    return {
      primary,
      secondary: null,
      isRtlPrimary: isRtlLanguage(primaryLang),
      isRtlSecondary: false,
    };
  }
  const secondary = translateClinicalText(raw, secondaryLang);
  return {
    primary,
    secondary: secondary && secondary !== primary ? secondary : null,
    isRtlPrimary: isRtlLanguage(primaryLang),
    isRtlSecondary: isRtlLanguage(secondaryLang),
  };
}

export function getSavedFormLanguagePrefs(): {
  primaryLang: FormLanguageCode;
  secondaryLang: FormLanguageCode | null;
} {
  try {
    const raw = localStorage.getItem('opes_cdms_form_lang_v1');
    if (raw) {
      const parsed = JSON.parse(raw) as {primaryLang?: string; secondaryLang?: string | null};
      const primaryLang = isValidFormLanguage(parsed.primaryLang) ? parsed.primaryLang : 'en';
      const secondaryLang =
        parsed.secondaryLang && isValidFormLanguage(parsed.secondaryLang) && parsed.secondaryLang !== primaryLang
          ? parsed.secondaryLang
          : null;
      return {primaryLang, secondaryLang};
    }
  } catch {
    // ignore storage errors
  }
  return {primaryLang: 'en', secondaryLang: null};
}

export function saveFormLanguagePrefs(
  primaryLang: FormLanguageCode,
  secondaryLang: FormLanguageCode | null,
): void {
  try {
    localStorage.setItem(
      'opes_cdms_form_lang_v1',
      JSON.stringify({primaryLang, secondaryLang: secondaryLang === primaryLang ? null : secondaryLang}),
    );
  } catch {
    // ignore storage errors
  }
}
