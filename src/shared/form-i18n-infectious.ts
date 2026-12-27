import type {FormLanguageCode} from './form-languages.ts';

type LangMap = Partial<Record<FormLanguageCode, string>>;

/**
 * 20-language glossary for the 11 Infectious Disease & Outbreak Surveillance (IDSR)
 * templates: Severe Malaria, Viral Hepatitis, Ebola/VHF, Supervised PPE Donning/Doffing,
 * 21-Day Contact Tracing Line List, Mpox (Monkeypox), Yellow Fever IDSR, ICVP Yellow Card,
 * Cholera/AWD Rehydration, Bacterial Meningitis CSF, and Rabies PEP / Tetanus.
 */
export const INFECTIOUS_PACK_I18N_DICT: Record<string, LangMap> = {
  'outbreak surveillance': {
    zh: '疫情监测', hi: 'प्रकोप निगरानी', es: 'Vigilancia de Brotes', ar: 'ترصد الأوبئة',
    fr: 'Surveillance des Épidémies', bn: 'প্রাদুর্ভাব নজরদারি', pt: 'Vigilância de Surtos', id: 'Surveilans Wabah',
    ur: 'وبا کی نگرانی', ru: 'Эпиднадзор вспышек', de: 'Ausbruchsüberwachung', ja: 'アウトブレイク監視',
    pcm: 'Outbreak Watch', arz: 'ترصد الأوبئة', mr: 'साथीची देखरेख', vi: 'Giám sát dịch bệnh',
    te: 'వ్యాప్తి నిఘా', sw: 'Ufuatiliaji wa Milipuko', ha: 'Kula da Annoba',
  },
  'infectious disease': {
    zh: '传染病科', hi: 'संक्रामक रोग', es: 'Enfermedades Infecciosas', ar: 'الأمراض المعدية',
    fr: 'Maladies Infectieuses', bn: 'সংক্রামক রোগ', pt: 'Doenças Infecciosas', id: 'Penyakit Menular',
    ur: 'متعدی امراض', ru: 'Инфекционные болезни', de: 'Infektiologie', ja: '感染症科',
    pcm: 'Infectious Disease', arz: 'الأمراض المعدية', mr: 'संसर्गजन्य रोग', vi: 'Bệnh truyền nhiễm',
    te: 'అంటు వ్యాధులు', sw: 'Magonjwa ya Kuambukiza', ha: 'Cututtuka masu Yaduwa',
  },
  'severe malaria inpatient artesunate & parasitemia chart': {
    zh: '重症疟疾住院青蒿琥酯与原虫血症监测表', hi: 'गंभीर मलेरिया इनपेशेंट आर्टेसुनेट व पैरासिटेमिया चार्ट', es: 'Hoja de Artesunato y Parasitemia para Malaria Grave', ar: 'مخطط علاج الملاريا الوخيمة بالأرتيسونات ومراقبة الطفيليات',
    fr: 'Fiche de Suivi Paludisme Grave (Artésunate IV & Parasitémie)', bn: 'গুরুতর ম্যালেরিয়া আর্টেসুনেট ও প্যারাসাইটেমিয়া চার্ট', pt: 'Ficha de Malária Grave (Artesunato IV e Parasitemia)', id: 'Grafik Artesunat & Parasitemia Malaria Berat',
    ur: 'شدید ملیریا آرٹیسونیٹ اور پیراسیٹیمیا چارٹ', ru: 'Карта тяжёлой малярии (артесунат и паразитемия)', de: 'Schwere Malaria-Verlaufskurve (Artesunat & Parasitämie)', ja: '重症マラリア入院アルテスネイト・原虫率チャート',
    pcm: 'Serious Malaria Admission Injection & Monitoring Chart', arz: 'متابعة الملاريا الشديدة بالأرتيسونات', mr: 'गंभीर मलेरिया रुग्णालयीन आर्टेसुनेट व पॅरासायटेमिया तक्ता', vi: 'Biểu đồ theo dõi sốt rét ác tính (Artesunate & KST)',
    te: 'తీవ్రమైన మలేరియా ఆర్టెసునేట్ & పారాసైటెమియా చార్ట్', sw: 'Chati ya Malaria Kali (Artesunate na Vimelea)', ha: 'Jadawalin Zazzabin Cizon Sauro Mai Tsanani (Artesunate)',
  },
  'viral hepatitis (hav / hbv / hcv / hev) staging & antiviral flowsheet': {
    zh: '病毒性肝炎 (甲/乙/丙/戊型) 分期与抗病毒治疗流程表', hi: 'वायरल हेपेटाइटिस (HAV/HBV/HCV/HEV) स्टेजिंग व एंटीवायरल फ्लोशीट', es: 'Hoja de Estadificación y Antivirales de Hepatitis Viral (HAV/HBV/HCV/HEV)', ar: 'متابعة التهاب الكبد الفيروسي ومراحله والعلاج المضاد للفيروسات',
    fr: 'Bilan et Suivi Antiviral des Hépatites Virales (VHA/VHB/VHC/VHE)', bn: 'ভাইরাল হেপাটাইটিস স্টেজিং ও অ্যান্টিভাইরাল ফ্লোশিট', pt: 'Estadiamento e Fluxograma Antiviral de Hepatite Viral', id: 'Alur Stadium & Antivirus Hepatitis Virus (HAV/HBV/HCV/HEV)',
    ur: 'وائرل ہیپاٹائٹس اسٹیجنگ اور اینٹی وائرل فلو شیٹ', ru: 'Карта стадирования и лечения вирусных гепатитов (A/B/C/E)', de: 'Virushepatitis (HAV/HBV/HCV/HEV) Staging & Therapie', ja: 'ウイルス性肝炎 (A/B/C/E) 病期・抗ウイルス経過表',
    pcm: 'Hepatitis (A/B/C/E) Check & Drug Treatment Flowsheet', arz: 'متابعة الفيروسات الكبدية والعلاج المضاد للفيروسات', mr: 'व्हायरल हिपॅटायटीस स्टेजिंग व अँटीव्हायरल फ्लोशीट', vi: 'Bảng phân giai đoạn & điều trị viêm gan virus (A/B/C/E)',
    te: 'వైరల్ హెపటైటిస్ (HAV/HBV/HCV/HEV) దశ & చికిత్స పత్రం', sw: 'Fomu ya Hatua na Tiba ya Homa ya Ini (HAV/HBV/HCV/HEV)', ha: 'Jadawalin Cutar Hanta (Hepatitis A/B/C/E) da Magani',
  },
  'ebola & viral hemorrhagic fever (vhf) idsr case investigation': {
    zh: '埃博拉与病毒性出血热 (VHF) IDSR 病例调查表', hi: 'इबोला और वायरल हेमोरेजिक फीवर (VHF) IDSR केस जांच फॉर्म', es: 'Investigación de Casos IDSR de Ébola y Fiebre Hemorrágica Viral', ar: 'استمارة التقصي الوبائي لإيبولا والحمى النزفية الفيروسية',
    fr: 'Fiche d’Investigation Ébola et Fièvre Hémorragique Virale (SIMR)', bn: 'ইবোলা ও ভাইরাল হেমোরেজিক ফিভার (VHF) কেস তদন্ত ফর্ম', pt: 'Investigação de Caso IDSR: Ébola e Febre Hemorrágica Viral', id: 'Formulir Investigasi Kasus Ebola & Demam Berdarah Virus (VHF)',
    ur: 'ایبولا اور وائرل ہیمرجک فیور کیس تفتیشی فارم', ru: 'Эпидкарта случая Эбола и вирусных геморрагических лихорадок', de: 'Ebola & Virales Hämorrhagisches Fieber (VHF) Fallmeldung', ja: 'エボラ・ウイルス性出血熱 (VHF) 症例調査票',
    pcm: 'Ebola & Bleeding Fever (VHF) Emergency Case Check Form', arz: 'تقصي حالات إيبولا والحمى النزفية الفيروسية', mr: 'इबोला व व्हायरल हेमोरेजिक ताप (VHF) केस तपासणी फॉर्म', vi: 'Phiếu điều tra ca bệnh Ebola & Sốt xuất huyết do virus',
    te: 'ఎబోలా & వైరల్ హెమరేజిక్ ఫీవర్ (VHF) కేసు విచారణ పత్రం', sw: 'Fomu ya Uchunguzi wa Kesi ya Ebola na Homa za Kuvuja Damu', ha: 'Fom din Binciken Cutar Ebola da Zazzabin Zubar Jini (VHF)',
  },
  'high-consequence isolation & ppe donning/doffing checklist': {
    zh: '高危传染病隔离与个人防护装备穿脱 (PPE) 核查表', hi: 'उच्च-जोखिम अलगाव और PPE पहनने/उतारने की चेकलिस्ट', es: 'Lista de Aislamiento de Alto Riesgo y Colocación/Retiro de EPP', ar: 'قائمة فحص العزل عالي الخطورة وارتداء وخلع معدات الوقاية (PPE)',
    fr: 'Liste de Contrôle Isolement Haut Risque & Habillage/Déshabillage EPI', bn: 'উচ্চ-ঝুঁকিপূর্ণ আইসোলেশন ও PPE পরিধান/খোলার চেকলিস্ট', pt: 'Checklist de Isolamento e Paramentação/Desparamentação EPI', id: 'Daftar Tilik Isolasi & Pemakaian/Pelepasan APD Risiko Tinggi',
    ur: 'ہائی رسک آئسولیشن اور PPE پہننے/اتارنے کی چیک لسٹ', ru: 'Чек-лист изоляции и надевания/снятия СИЗ высокого риска', de: 'Hochsicherheits-Isolierung & PSA-An-/Ablege-Checkliste', ja: '高度隔離・個人防護具 (PPE) 着脱監視チェックリスト',
    pcm: 'High-Risk Isolation & Protective Suit (PPE) Put-On / Take-Off Check', arz: 'قائمة العزل وارتداء وخلع مهمات الوقاية الشخصية', mr: 'उच्च-धोका विलगीकरण व PPE घालणे/काढणे तपासणी यादी', vi: 'Bảng kiểm cách ly & mặc/cởi phương tiện phòng hộ (PPE)',
    te: 'అధిక-ప్రమాద ఐసోలేషన్ & PPE ధరించే/తీసే చెక్‌లిస్ట్', sw: 'Orodha Hakiki ya Kutenga Wagonjwa na Kuvaa/Kuvua PPE', ha: 'Jerin Duba Warewar Cututtuka da Sanya/Cire Kayan Kariya (PPE)',
  },
  'outbreak contact tracing & 21-day monitoring line list': {
    zh: '疫情密切接触者追踪与 21 天监测清单', hi: 'प्रकोप संपर्क ट्रेसिंग और 21-दिन निगरानी लाइन सूची', es: 'Rastreo de Contactos y Lista Diaria de Seguimiento a 21 Días', ar: 'قائمة تتبع المخالطين والمراقبة اليومية لمدة 21 يوماً',
    fr: 'Liste Linéaire de Traçage des Contacts et Suivi sur 21 Jours', bn: 'প্রাদুর্ভাব কন্টাক্ট ট্রেসিং ও ২১ দিনের নজরদারি তালিকা', pt: 'Lista de Rastreamento de Contatos e Monitoramento de 21 Dias', id: 'Daftar Pelacakan Kontak Wabah & Pemantauan 21 Hari',
    ur: 'وبا کے متاثرین سے رابطہ ٹریسنگ اور 21 دن کی نگرانی کی فہرست', ru: 'Лист отслеживания контактов и 21-дневного наблюдения', de: 'Ausbruchs-Kontaktverfolgung & 21-Tage-Überwachungsliste', ja: 'アウトブレイク接触者追跡・21日間監視ラインリスト',
    pcm: 'Outbreak Contact Tracing & 21-Day Fever Watch List', arz: 'قائمة تتبع المخالطين والمتابعة اليومية 21 يوماً', mr: 'संपर्क शोध व २१-दिवसीय दैनंदिन देखरेख यादी', vi: 'Danh sách truy vết người tiếp xúc & theo dõi 21 ngày',
    te: 'వ్యాప్తి కాంటాక్ట్ ట్రేసింగ్ & 21-రోజుల పర్యవేక్షణ జాబితా', sw: 'Orodha ya Kufuatilia Waliotagusana na Uangalizi wa Siku 21', ha: 'Jerin Bibiyar Wadanda Suka Yi Mu’amala da Kula na Kwanaki 21',
  },
  'mpox (monkeypox) case investigation & lesion staging form': {
    zh: '猴痘 (Mpox) 病例调查与皮损分期表', hi: 'एमपॉक्स (मंकीपॉक्स) केस जांच और घाव चरण फॉर्म', es: 'Investigación de Casos de Mpox (Viruela Símica) y Lesiones', ar: 'استمارة تقصي حالات جدري القردة (Mpox) وتقييم الطفح الجلدي',
    fr: 'Fiche d’Investigation Mpox (Variole Simienne) et Stades des Lésions', bn: 'এমপক্স (মাঙ্কিপক্স) কেস তদন্ত ও ক্ষত পর্যায় ফর্ম', pt: 'Ficha de Investigação de Mpox e Estadiamento de Lesões', id: 'Formulir Investigasi Kasus Mpox & Stadium Lesi Kulit',
    ur: 'ایم پاکس (منکی پاکس) کیس تفتیش اور زخم کے مراحل کا فارم', ru: 'Карта случая оспы обезьян (Mpox) и стадирования сыпи', de: 'Mpox (Affenpocken) Falluntersuchung & Läsionsstadien', ja: 'エムポックス (サル痘) 症例調査・皮疹病期フォーム',
    pcm: 'Mpox (Monkeypox) Case Check & Skin Blister Stage Form', arz: 'استمارة تقصي جدري القردة ومراحل الطفح', mr: 'एमपॉक्स (मंकीपॉक्स) केस तपासणी व जखम टप्पे फॉर्म', vi: 'Phiếu điều tra ca bệnh Đậu mùa khỉ (Mpox) & phân giai đoạn tổn thương',
    te: 'ఎంపాక్స్ (మంకీపాక్స్) కేసు విచారణ & పుండ్ల దశ ఫారమ్', sw: 'Fomu ya Uchunguzi wa Mpox (Ndui ya Nyani) na Hatua za Vipele', ha: 'Fom din Binciken Cutar Mpox (Monkeypox) da Matakan Kuraje',
  },
  'yellow fever acute jaundice surveillance (idsr) & lab request': {
    zh: '黄热病急性黄疸监测 (IDSR) 与实验室检验申请单', hi: 'पीत ज्वर तीव्र पीलिया निगरानी (IDSR) और प्रयोगशाला अनुरोध', es: 'Vigilancia de Fiebre Amarilla / Ictericia Aguda y Solicitud Lab', ar: 'ترصد الحمى الصفراء واليرقان الحاد وطلب الفحص المخبري',
    fr: 'Surveillance Fièvre Jaune / Ictère Fébril (SIMR) et Demande Labo', bn: 'পীতজ্বর তীব্র জন্ডিস নজরদারি ও ল্যাব অনুরোধ ফর্ম', pt: 'Vigilância de Febre Amarela / Icterícia Aguda e Pedido Lab', id: 'Surveilans Demam Kuning / Ikterus Akut (IDSR) & Permintaan Lab',
    ur: 'پیلے بخار اور شدید یرقان کی نگرانی و لیب درخواست فارم', ru: 'Эпиднадзор жёлтой лихорадки (острая желтуха) и направление в лаб.', de: 'Gelbfieber- & Akute-Ikterus-Überwachung mit Laborauftrag', ja: '黄熱・急性黄疸サーベイランス・検査依頼書',
    pcm: 'Yellow Fever Sudden Yellow-Eye Surveillance & Lab Request Form', arz: 'ترصد الحمى الصفراء والصفراء الحادة وطلب المعمل', mr: 'पिवळा ताप व तीव्र कावीळ देखरेख आणि लॅब विनंती फॉर्म', vi: 'Phiếu giám sát Sốt vàng da & yêu cầu xét nghiệm',
    te: 'పసుపు జ్వరం తీవ్ర కామెర్లు నిఘా & ల్యాబ్ అభ్యర్థన ఫారమ్', sw: 'Fomu ya Ufuatiliaji wa Homa ya Manjano (IDSR) na Maabara', ha: 'Fom din Kula da Zazzabin Shawara (Yellow Fever) da Aika Gwaji',
  },
  'international certificate of vaccination or prophylaxis (icvp yellow card)': {
    zh: '国际预防接种或预防措施证书 (ICVP 黄皮书)', hi: 'अंतर्राष्ट्रीय टीकाकरण या रोगनिरोध प्रमाणपत्र (ICVP येलो कार्ड)', es: 'Certificado Internacional de Vacunación o Profilaxis (Cartilla Amarilla)', ar: 'الشهادة الدولية للتطعيم أو الوقاية (البطاقة الصفراء ICVP)',
    fr: 'Certificat International de Vaccination ou de Prophylaxie (Carnet Jaune)', bn: 'আন্তর্জাতিক টিকাদান বা প্রতিষেধক সনদ (ICVP ইয়েলো কার্ড)', pt: 'Certificado Internacional de Vacinação ou Profilaxia (CIVP)', id: 'Sertifikat Vaksinasi atau Profilaksis Internasional (ICVP Kartu Kuning)',
    ur: 'بین الاقوامی ویکسینیشن سرٹیفکیٹ (ICVP یلو کارڈ)', ru: 'Международное свидетельство о вакцинации (ICVP Жёлтая карта)', de: 'Internationale Impfbescheinigung / Gelber Impfpass (ICVP)', ja: '国際予防接種証明書 (イエローカード / ICVP)',
    pcm: 'International Yellow Fever & Travel Vaccine Card (ICVP)', arz: 'شهادة التطعيم الدولية (الكارت الأصفر ICVP)', mr: 'आंतरराष्ट्रीय लसीकरण प्रमाणपत्र (ICVP यलो कार्ड)', vi: 'Chứng nhận tiêm chủng quốc tế (Sổ vàng ICVP)',
    te: 'అంతర్జాతీయ టీకా ధృవీకరణ పత్రం (ICVP ఎల్లో కార్డ్)', sw: 'Cheti cha Kimataifa cha Chanjo (Kadi ya Njano ICVP)', ha: 'Takardar Shaida ta Rigakafi ta Duniya (Katin Rawaya ICVP)',
  },
  'cholera & acute watery diarrhea (awd) rehydration chart': {
    zh: '霍乱与急性水样腹泻 (AWD) 补液治疗监测表', hi: 'हैजा और तीव्र पानी वाले दस्त (AWD) पुनर्जलीकरण चार्ट', es: 'Gráfica de Rehidratación para Cólera y Diarrea Acuosa Aguda', ar: 'مخطط الإماهة لعلاج الكوليرا والإسهال المائي الحاد',
    fr: 'Fiche de Réhydratation Choléra et Diarrhée Aiguë Aqueuse (CTU/CTC)', bn: 'কলেরা ও তীব্র ডায়রিয়া (AWD) রিহাইড্রেশন চার্ট', pt: 'Ficha de Reidratação para Cólera e Diarreia Aquosa Aguda', id: 'Grafik Rehidrasi Kolera & Diare Cair Akut (AWD)',
    ur: 'ہیضہ اور شدید آبی اسہال ری ہائیڈریشن چارٹ', ru: 'Карта регидратации при холере и острой водянистой диарее', de: 'Cholera- & Akute-Diarrhö-Rehydratationskurve', ja: 'コレラ・急性水様性下痢 補液管理チャート',
    pcm: 'Cholera & Running-Stomach Water Replacement Chart', arz: 'متابعة علاج الكوليرا والجفاف والإسهال المائي', mr: 'कॉलरा व तीव्र पाण्यासारख्या जुलाबासाठी जलसंजीवनी तक्ता', vi: 'Biểu đồ bù nước điều trị Tả & Tiêu chảy cấp',
    te: 'కలరా & తీవ్రమైన నీళ్ల విరేచనాల రీహైడ్రేషన్ చార్ట్', sw: 'Chati ya Matibabu ya Kipindupindu na Kuongeza Maji Mwilini', ha: 'Jadawalin Maganin Kwalara da Gudawa Mai Karfi',
  },
  'bacterial meningitis case notification & csf lab report': {
    zh: '细菌性脑膜炎病例报告与脑脊液 (CSF) 检验单', hi: 'जीवाणु मेनिन्जाइटिस केस अधिसूचना और CSF लैब रिपोर्ट', es: 'Notificación de Meningitis Bacteriana e Informe de LCR', ar: 'إبلاغ حالة التهاب السحايا البكتيري وتقرير فحص السائل النخاعي',
    fr: 'Notification Méningite Bactérienne et Rapport LCR (Ponction Lombaire)', bn: 'ব্যাকটেরিয়াল মেনিনজাইটিস কেস ও CSF ল্যাব রিপোর্ট', pt: 'Notificação de Meningite Bacteriana e Laudo de LCR', id: 'Laporan Kasus Meningitis Bakteri & Pemeriksaan Cairan Otak (CSF)',
    ur: 'بیکٹیریل میننجائٹس کیس اطلاع اور CSF لیب رپورٹ', ru: 'Извещение о бактериальном менингите и анализ ликвора (СМЖ)', de: 'Bakterielle Meningitis Fallmeldung & Liquor-Befund', ja: '細菌性髄膜炎 症例届出・髄液 (CSF) 検査報告書',
    pcm: 'Brain Fever (Meningitis) Report & Spine Water (CSF) Lab Result', arz: 'إبلاغ الالتهاب السحائي البكتيري وتقرير سائل النخاع', mr: 'जिवाणूजन्य मेंदूज्वर केस व CSF प्रयोगशाळा अहवाल', vi: 'Báo cáo ca Viêm màng não mủ & xét nghiệm dịch não tủy',
    te: 'బాక్టీరియల్ మెనింజైటిస్ కేసు & CSF ల్యాబ్ నివేదిక', sw: 'Ripoti ya Homa ya Uti wa Mgongo (Meningitis) na Kipimo cha CSF', ha: 'Rahoton Cutar Sankarau (Meningitis) da Gwajin Ruwan Baya (CSF)',
  },
  'animal bite, rabies pep & tetanus prophylaxis schedule': {
    zh: '动物咬伤、狂犬病暴露后预防 (PEP) 与破伤风接种计划表', hi: 'पशु के काटने, रेबीज PEP और टिटनेस रोकथाम अनुसूची', es: 'Mordedura Animal, Profilaxis Postexposición Antirrábica y Tétanos', ar: 'متابعة عضات الحيوانات والوقاية من داء الكلب والتيتانوس',
    fr: 'Morsure Animale, Prophylaxie Rage (PPE) et Prévention Tétanos', bn: 'প্রাণীর কামড়, জলাতঙ্ক PEP ও টিটেনাস টিকাদান সূচি', pt: 'Mordedura Animal, Profilaxia Pós-Exposição Antirrábica e Tétano', id: 'Jadwal Gigitan Hewan, PEP Rabies & Profilaksis Tetanus',
    ur: 'جانور کے کاٹنے، ریبیز PEP اور تشنج سے بچاؤ کا شیڈول', ru: 'График профилактики бешенства (ПЭП) и столбняка после укуса', de: 'Tierbiss, Tollwut-PEP & Tetanus-Prophylaxeplan', ja: '動物咬傷・狂犬病暴露後発症予防 (PEP)・破傷風接種表',
    pcm: 'Dog / Animal Bite, Rabies Injection Schedule & Tetanus Check', arz: 'متابعة عضة الحيوان ومصل السعار والتيتانوس', mr: 'प्राणी चावा, रेबीज PEP व धनुर्वात प्रतिबंध वेळापत्रक', vi: 'Lịch tiêm phòng Dại (PEP) & Uốn ván sau phơi nhiễm động vật cắn',
    te: 'జంతువుల కాటు, రాబిస్ PEP & ధనుర్వాతం నివారణ షెड్యూల్', sw: 'Ratiba ya Chanjo ya Kichaa cha Mbwa (PEP) na Pepopunda', ha: 'Jadawalin Cizon Dabba, Rigakafin Ciwon Haukan Kare (Rabies) da Tetanus',
  },
};
