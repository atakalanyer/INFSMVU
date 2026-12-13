/**
 * Veritabanında TÜRKÇE saklanan sabit adların (fakülte, bölüm, sınıf, kampüs, proje türü/durumu, rol…) çevirisi.
 * Kullanıcının kendi yazdığı içerik (gönderi, biyografi, ünvan) ÇEVRİLMEZ; yalnız bu listedeki sabit adlar çevrilir.
 * Bilinmeyen ad olduğu gibi döner. Kullanım: tn('Meslek Yüksekokulu') → "Vocational School" (EN).
 * NOT: Bölüm adlarının İngilizce/Arapça karşılıkları yaygın karşılıklardır; okulun resmî adlarıyla DOĞRULANMALI (CLAUDE.md).
 */
import { getLang } from './index';
import { SKILLS } from './skills';

// [EN, AR]
const N = {
  // Üniversite / kampüs
  'Fatih Sultan Mehmet Vakıf Üniversitesi': ['Fatih Sultan Mehmet Vakıf University', 'جامعة فاتح سلطان محمد الوقفية'],
  'Haliç Kampüsü': ['Haliç Campus', 'حرم خليج القرن الذهبي (هاليتش)'],
  'Topkapı Kampüsü': ['Topkapı Campus', 'حرم طوب قابي'],
  'Üsküdar Kampüsü': ['Üsküdar Campus', 'حرم أُسكُدار'],
  'Gülhane Kampüsü': ['Gülhane Campus', 'حرم كولهانه'],
  'Ayasofya Kampüsü': ['Hagia Sophia Campus', 'حرم آيا صوفيا'],
  'Çevrim içi': ['Online', 'عبر الإنترنت'],
  'Online': ['Online', 'عبر الإنترنت'],

  // Fakülteler
  'Mühendislik Fakültesi': ['Faculty of Engineering', 'كلية الهندسة'],
  'Sanat, Tasarım ve Mimarlık Fakültesi': ['Faculty of Art, Design and Architecture', 'كلية الفنون والتصميم والعمارة'],
  'İktisadi ve İdari Bilimler Fakültesi': ['Faculty of Economics and Administrative Sciences', 'كلية العلوم الاقتصادية والإدارية'],
  'İnsan ve Toplum Bilimleri Fakültesi': ['Faculty of Humanities and Social Sciences', 'كلية العلوم الإنسانية والاجتماعية'],
  'Eğitim Fakültesi': ['Faculty of Education', 'كلية التربية'],
  'İslami İlimler Fakültesi': ['Faculty of Islamic Sciences', 'كلية العلوم الإسلامية'],
  'Hukuk Fakültesi': ['Faculty of Law', 'كلية الحقوق'],
  'Meslek Yüksekokulu': ['Vocational School', 'المدرسة المهنية العليا'],
  'Lisansüstü Eğitim Enstitüsü': ['Institute of Graduate Studies', 'معهد الدراسات العليا'],

  // Mühendislik
  'Bilgisayar Mühendisliği': ['Computer Engineering', 'هندسة الحاسوب'],
  'Yazılım Mühendisliği': ['Software Engineering', 'هندسة البرمجيات'],
  'Yapay Zeka ve Veri Mühendisliği': ['Artificial Intelligence and Data Engineering', 'هندسة الذكاء الاصطناعي والبيانات'],
  'Robotik ve Otonom Sistemleri Mühendisliği': ['Robotics and Autonomous Systems Engineering', 'هندسة الروبوتات والأنظمة الذاتية'],
  'Elektrik-Elektronik Mühendisliği': ['Electrical and Electronics Engineering', 'الهندسة الكهربائية والإلكترونية'],
  'Biyomedikal Mühendisliği': ['Biomedical Engineering', 'الهندسة الطبية الحيوية'],
  'İnşaat Mühendisliği': ['Civil Engineering', 'الهندسة المدنية'],
  // Sanat, Tasarım ve Mimarlık
  'Mimarlık': ['Architecture', 'العمارة'],
  'İç Mimarlık': ['Interior Architecture', 'العمارة الداخلية'],
  'Grafik Tasarımı': ['Graphic Design', 'التصميم الجرافيكي'],
  'Geleneksel Türk Sanatları': ['Traditional Turkish Arts', 'الفنون التركية التقليدية'],
  'Kültür Varlıklarını Koruma ve Onarım': ['Conservation and Restoration of Cultural Property', 'حماية الممتلكات الثقافية وترميمها'],
  // İİBF
  'İşletme (İngilizce)': ['Business Administration (English)', 'إدارة الأعمال (بالإنجليزية)'],
  'İktisat (İngilizce)': ['Economics (English)', 'الاقتصاد (بالإنجليزية)'],
  'Yönetim Bilişim Sistemleri (İngilizce)': ['Management Information Systems (English)', 'نظم المعلومات الإدارية (بالإنجليزية)'],
  'Siyaset Bilimi ve Uluslararası İlişkiler (İngilizce)': ['Political Science and International Relations (English)', 'العلوم السياسية والعلاقات الدولية (بالإنجليزية)'],
  // İTBF
  'Psikoloji': ['Psychology', 'علم النفس'],
  'Tarih': ['History', 'التاريخ'],
  'Türk Dili ve Edebiyatı': ['Turkish Language and Literature', 'اللغة التركية وآدابها'],
  'Bilim Tarihi': ['History of Science', 'تاريخ العلوم'],
  'Havacılık Yönetimi': ['Aviation Management', 'إدارة الطيران'],
  'Mütercim Tercümanlık (İngilizce)': ['Translation and Interpreting (English)', 'الترجمة التحريرية والفورية (الإنجليزية)'],
  // Eğitim
  'Rehberlik ve Psikolojik Danışmanlık': ['Guidance and Psychological Counselling', 'الإرشاد والتوجيه النفسي'],
  'Okul Öncesi Öğretmenliği': ['Preschool Teacher Education', 'تعليم ما قبل المدرسة'],
  'Sınıf Öğretmenliği': ['Primary School Teacher Education', 'تعليم المرحلة الابتدائية'],
  'Özel Eğitim Öğretmenliği': ['Special Education Teacher Education', 'تعليم التربية الخاصة'],
  'Türkçe Öğretmenliği': ['Turkish Language Teacher Education', 'تعليم اللغة التركية'],
  'Arapça Öğretmenliği': ['Arabic Language Teacher Education', 'تعليم اللغة العربية'],
  // İslami İlimler / Hukuk
  'İslami İlimler (%100 Arapça)': ['Islamic Sciences (100% Arabic)', 'العلوم الإسلامية (عربي 100%)'],
  'İslami İlimler (%30 Arapça)': ['Islamic Sciences (30% Arabic)', 'العلوم الإسلامية (عربي 30%)'],
  'Hukuk': ['Law', 'الحقوق'],
  // MYO
  'Ambalaj Tasarımı': ['Packaging Design', 'تصميم التغليف'],
  'Bilgisayar Programcılığı': ['Computer Programming', 'برمجة الحاسوب'],
  'Bilişim Güvenliği Teknolojisi': ['Information Security Technology', 'تكنولوجيا أمن المعلومات'],
  'Biyomedikal Cihaz Teknolojisi': ['Biomedical Device Technology', 'تكنولوجيا الأجهزة الطبية الحيوية'],
  'Cephe Tasarımı ve Teknolojisi': ['Facade Design and Technology', 'تصميم الواجهات وتقنياتها'],
  'Çocuk Gelişimi': ['Child Development', 'تنمية الطفل'],
  'Engelliler için Gölge Öğreticilik': ['Shadow Teaching for People with Disabilities', 'التعليم المرافق لذوي الإعاقة'],
  'Eser Koruma': ['Artefact Conservation', 'حفظ الآثار'],
  'Geleneksel El Sanatları': ['Traditional Handicrafts', 'الحرف اليدوية التقليدية'],
  'Görsel İletişim': ['Visual Communication', 'الاتصال البصري'],
  'Hava Lojistiği': ['Air Logistics', 'الخدمات اللوجستية الجوية'],
  'İç Mekân Tasarımı': ['Interior Space Design', 'تصميم المساحات الداخلية'],
  'İnsansız Araç Teknikerliği': ['Unmanned Vehicle Technician', 'فني المركبات غير المأهولة'],
  'İnşaat Teknolojisi': ['Construction Technology', 'تكنولوجيا البناء'],
  'Lojistik': ['Logistics', 'الخدمات اللوجستية'],
  'Mahkeme Büro Hizmetleri': ['Court Office Services', 'خدمات مكاتب المحاكم'],
  'Mimari Restorasyon': ['Architectural Restoration', 'الترميم المعماري'],
  'Moda Tasarımı': ['Fashion Design', 'تصميم الأزياء'],
  'Ofis Teknolojileri ve Veri Yönetimi': ['Office Technologies and Data Management', 'تقنيات المكاتب وإدارة البيانات'],
  'Oyun Geliştirme ve Programlama': ['Game Development and Programming', 'تطوير الألعاب وبرمجتها'],
  'Robotik ve Yapay Zeka': ['Robotics and Artificial Intelligence', 'الروبوتات والذكاء الاصطناعي'],
  'Siber Güvenlik': ['Cyber Security', 'الأمن السيبراني'],
  'Silah Sanayi Teknikerliği': ['Defence Industry (Weapons) Technician', 'فني صناعة الأسلحة'],
  'Sivil Havacılık Kabin Hizmetleri': ['Civil Aviation Cabin Services', 'خدمات المقصورة في الطيران المدني'],
  'Turist Rehberliği': ['Tour Guiding', 'الإرشاد السياحي'],
  'Uçak Teknolojisi': ['Aircraft Technology', 'تكنولوجيا الطائرات'],
  'Yenilenebilir Enerji Teknikerliği': ['Renewable Energy Technician', 'فني الطاقة المتجددة'],
  // Lisansüstü
  'Eğitim Yönetimi (Lisansüstü)': ['Educational Administration (Graduate)', 'الإدارة التربوية (دراسات عليا)'],
  'Eğitimde Ölçme ve Değerlendirme (Lisansüstü)': ['Measurement and Evaluation in Education (Graduate)', 'القياس والتقويم في التربية (دراسات عليا)'],
  'Türkçe Eğitimi (Lisansüstü)': ['Turkish Language Education (Graduate)', 'تعليم اللغة التركية (دراسات عليا)'],
  'Zihin Engelliler Eğitimi (Lisansüstü)': ['Education of the Intellectually Disabled (Graduate)', 'تعليم ذوي الإعاقة الذهنية (دراسات عليا)'],
  'İslam Bilim Tarihi (Lisansüstü)': ['History of Islamic Science (Graduate)', 'تاريخ العلوم الإسلامية (دراسات عليا)'],
  'Diğer Lisansüstü Programlar': ['Other Graduate Programmes', 'برامج دراسات عليا أخرى'],

  // Sınıflar
  'Hazırlık': ['Preparatory Year', 'السنة التحضيرية'],
  '1. Sınıf': ['1st Year', 'السنة الأولى'],
  '2. Sınıf': ['2nd Year', 'السنة الثانية'],
  '3. Sınıf': ['3rd Year', 'السنة الثالثة'],
  '4. Sınıf': ['4th Year', 'السنة الرابعة'],
  'Yüksek Lisans': ["Master's", 'الماجستير'],
  'Doktora': ['PhD', 'الدكتوراه'],
  'Mezun': ['Graduate', 'خرّيج'],

  // Kurucu rozeti (founders.title)
  'Kurucu Üye': ['Founding Member', 'عضو مؤسس'],
  'Kurucu': ['Founder', 'مؤسس'],

  // Dil seviyeleri (profil > Diller)
  'Başlangıç': ['Beginner', 'مبتدئ'],
  'Orta': ['Intermediate', 'متوسط'],
  'İleri': ['Advanced', 'متقدم'],
  'Ana dil': ['Native', 'اللغة الأم'],

  // Kulüp kategorileri (clubs.category) — Kulüpler sayfasında başka kategori adları da kullanılıyor olabilir
  'Yazılım & Teknoloji': ['Software & Technology', 'البرمجيات والتقنية'],
  'Bilim & Mühendislik': ['Science & Engineering', 'العلوم والهندسة'],
  'Sanat & Tasarım': ['Art & Design', 'الفن والتصميم'],
  'Spor': ['Sports', 'الرياضة'],
  'Sosyal Sorumluluk': ['Social Responsibility', 'المسؤولية الاجتماعية'],
  'Girişimcilik': ['Entrepreneurship', 'ريادة الأعمال'],
  'Kültür & Edebiyat': ['Culture & Literature', 'الثقافة والأدب'],
  'Müzik & Sahne': ['Music & Stage', 'الموسيقى والمسرح'],
  'Diğer': ['Other', 'أخرى'],
  'Teknoloji': ['Technology', 'التقنية'],
  // Etkinlik kategorileri (events.category)
  'Hackathon & Yarışma': ['Hackathon & Competition', 'هاكاثون ومسابقة'],
  'Çalıştay': ['Panel workshop', 'حلقة نقاش'],
  'Seminer & Konferans': ['Seminar & Conference', 'ندوة ومؤتمر'],
  'Sergi & Fuar': ['Exhibition & Fair', 'معرض'],
  'Workshop': ['Workshop', 'ورشة عمل'],
  'Sosyal & Kültürel': ['Social & Cultural', 'اجتماعي وثقافي'],
  'Spor & Turnuva': ['Sports & Tournament', 'رياضة وبطولة'],
  'Atölye': ['Workshop', 'ورشة'],
  'Seminer': ['Seminar', 'ندوة'],
  'Sosyal': ['Social', 'اجتماعي'],

  // Beceri ağacı kategori etiketleri (SkillPicker)
  'Yazılım & Bilişim': ['Software & IT', 'البرمجيات وتقنية المعلومات'],
  'Mühendislik & Teknik': ['Engineering & Technical', 'الهندسة والتقنية'],
  'Mimarlık & Tasarım': ['Architecture & Design', 'العمارة والتصميم'],
  'Sosyal Bilimler / Diğer': ['Social Sciences / Other', 'العلوم الاجتماعية / أخرى'],
  'Ortak (tüm bölümler)': ['Common (all departments)', 'مشترك (كل الأقسام)'],
  'Genel & Ortak': ['General & Common', 'عام ومشترك'],
  'Genel': ['General', 'عام'],

  'Mühendislikler': ['Engineering', 'الهندسة'],
  'Sanat, Tasarım & Mimarlık': ['Art, Design & Architecture', 'الفن والتصميم والعمارة'],
  'İktisadi & İdari Bilimler': ['Economics & Administrative Sciences', 'العلوم الاقتصادية والإدارية'],
  'İnsan & Toplum Bilimleri': ['Humanities & Social Sciences', 'العلوم الإنسانية والاجتماعية'],
  'Eğitim': ['Education', 'التربية'],
  'İslami İlimler': ['Islamic Sciences', 'العلوم الإسلامية'],
  'Lisansüstü': ['Graduate', 'الدراسات العليا'],
  'Genel & Ortak Yetenekler': ['General & common skills', 'مهارات عامة ومشتركة'],
  'Her bölümden': ['From every department', 'من كل الأقسام'],

  // Roller
  'Öğrenci': ['Student', 'طالب'],
  'Kulüp Temsilcisi': ['Club Representative', 'ممثل النادي'],
  'Akademisyen': ['Academic', 'أكاديمي'],

  // Proje türleri / durumları (veritabanında Türkçe saklanır)
  'TEKNOFEST': ['TEKNOFEST', 'TEKNOFEST'],
  'Bitirme Projesi': ['Graduation Project', 'مشروع التخرج'],
  'Akademik/Kongre Çalışması': ['Academic / Conference Work', 'عمل أكاديمي / مؤتمر'],
  'Bağımsız Girişim': ['Independent Venture', 'مشروع مستقل'],
  'Takım Arıyor': ['Looking for Team', 'يبحث عن فريق'],
  'Devam Ediyor': ['In Progress', 'قيد التنفيذ'],
  'Tamamlandı': ['Completed', 'مكتمل'],
};

/** Bilinen Türkçe sabit adı seçili dile çevirir; bilinmeyeni olduğu gibi döndürür. */
export function tn(name, lang = getLang()) {
  if (!name || lang === 'tr') return name || '';
  const row = N[String(name).trim()] || SKILLS[String(name).trim()];
  if (row) return row[lang === 'ar' ? 1 : 0];
  // "3. Sınıf" dışında serbest yazılmış "3. sınıf" vb.
  const m = /^(\d)\.\s*sınıf$/i.exec(String(name).trim());
  if (m && N[`${m[1]}. Sınıf`]) return N[`${m[1]}. Sınıf`][lang === 'ar' ? 1 : 0];
  return name;
}

/** Test/denetim için: çevirisi tanımlı sabit adlar. */
export const KNOWN_NAMES = Object.keys(N);
