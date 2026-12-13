/**
 * FSMVÜ Sosyal Ağ — Mock veri katmanı
 * Backend hazır olana kadar tüm ekranlar bu dosyadan beslenir.
 * Kişi adları, projeler ve ünvanlar tamamen kurgusaldır.
 */

/* ------------------------------------------------------------------ */
/* Yardımcılar                                                         */
/* ------------------------------------------------------------------ */

/* ------------------------------------------------------------------ */
/* Sabitler                                                            */
/* ------------------------------------------------------------------ */
export const ROLES = {
  STUDENT: 'student',
  CLUB_REP: 'club_rep',
  ACADEMIC: 'academic',
};

export const ROLE_LABELS = {
  [ROLES.STUDENT]: 'Öğrenci',
  [ROLES.CLUB_REP]: 'Kulüp Temsilcisi',
};

export const EMAIL_DOMAINS = {
  student: 'stu.fsm.edu.tr',
  academic: 'fsm.edu.tr',
};


export const PROJECT_TYPES = [
  'TEKNOFEST',
  'Bitirme Projesi',
  'Akademik/Kongre Çalışması',
  'Bağımsız Girişim',
];

export const PROJECT_STATUSES = {
  RECRUITING: 'Takım Arıyor',
  ONGOING: 'Devam Ediyor',
  DONE: 'Tamamlandı',
};

/**
 * Gerçek FSMVÜ birimleri (fsm.edu.tr, Kasım 2026). `level`: 'lisans' (4 yıl) | 'onlisans' (2 yıl) | 'lisansustu'.
 * Liste okulun sitesinden derlenmiştir; yeni program açılırsa buraya eklenir.
 */
export const FACULTIES = [
  {
    id: 'muh',
    name: 'Mühendislik Fakültesi',
    level: 'lisans',
    departments: [
      'Bilgisayar Mühendisliği',
      'Yazılım Mühendisliği',
      'Yapay Zeka ve Veri Mühendisliği',
      'Robotik ve Otonom Sistemleri Mühendisliği',
      'Elektrik-Elektronik Mühendisliği',
      'Biyomedikal Mühendisliği',
      'İnşaat Mühendisliği',
    ],
  },
  {
    id: 'stm',
    name: 'Sanat, Tasarım ve Mimarlık Fakültesi',
    level: 'lisans',
    departments: [
      'Mimarlık',
      'İç Mimarlık',
      'Grafik Tasarımı',
      'Geleneksel Türk Sanatları',
      'Kültür Varlıklarını Koruma ve Onarım',
    ],
  },
  {
    id: 'iibf',
    name: 'İktisadi ve İdari Bilimler Fakültesi',
    level: 'lisans',
    departments: [
      'İşletme (İngilizce)',
      'İktisat (İngilizce)',
      'Yönetim Bilişim Sistemleri (İngilizce)',
      'Siyaset Bilimi ve Uluslararası İlişkiler (İngilizce)',
    ],
  },
  {
    id: 'itbf',
    name: 'İnsan ve Toplum Bilimleri Fakültesi',
    level: 'lisans',
    departments: [
      'Psikoloji',
      'Tarih',
      'Türk Dili ve Edebiyatı',
      'Bilim Tarihi',
      'Havacılık Yönetimi',
      'Mütercim Tercümanlık (İngilizce)',
    ],
  },
  {
    id: 'egitim',
    name: 'Eğitim Fakültesi',
    level: 'lisans',
    departments: [
      'Rehberlik ve Psikolojik Danışmanlık',
      'Okul Öncesi Öğretmenliği',
      'Sınıf Öğretmenliği',
      'Özel Eğitim Öğretmenliği',
      'Türkçe Öğretmenliği',
      'Arapça Öğretmenliği',
    ],
  },
  {
    id: 'iif',
    name: 'İslami İlimler Fakültesi',
    level: 'lisans',
    departments: ['İslami İlimler (%100 Arapça)', 'İslami İlimler (%30 Arapça)'],
  },
  {
    id: 'hukuk',
    name: 'Hukuk Fakültesi',
    level: 'lisans',
    departments: ['Hukuk'],
  },
  {
    id: 'myo',
    name: 'Meslek Yüksekokulu',
    level: 'onlisans',
    departments: [
      'Ambalaj Tasarımı',
      'Bilgisayar Programcılığı',
      'Bilişim Güvenliği Teknolojisi',
      'Biyomedikal Cihaz Teknolojisi',
      'Cephe Tasarımı ve Teknolojisi',
      'Çocuk Gelişimi',
      'Engelliler için Gölge Öğreticilik',
      'Eser Koruma',
      'Geleneksel El Sanatları',
      'Görsel İletişim',
      'Hava Lojistiği',
      'İç Mekân Tasarımı',
      'İnsansız Araç Teknikerliği',
      'İnşaat Teknolojisi',
      'Lojistik',
      'Mahkeme Büro Hizmetleri',
      'Mimari Restorasyon',
      'Moda Tasarımı',
      'Ofis Teknolojileri ve Veri Yönetimi',
      'Oyun Geliştirme ve Programlama',
      'Robotik ve Yapay Zeka',
      'Siber Güvenlik',
      'Silah Sanayi Teknikerliği',
      'Sivil Havacılık Kabin Hizmetleri',
      'Turist Rehberliği',
      'Uçak Teknolojisi',
      'Yenilenebilir Enerji Teknikerliği',
    ],
  },
  {
    id: 'lisansustu',
    name: 'Lisansüstü Eğitim Enstitüsü',
    level: 'lisansustu',
    departments: [
      'Eğitim Yönetimi (Lisansüstü)',
      'Eğitimde Ölçme ve Değerlendirme (Lisansüstü)',
      'Türkçe Eğitimi (Lisansüstü)',
      'Zihin Engelliler Eğitimi (Lisansüstü)',
      'İslam Bilim Tarihi (Lisansüstü)',
      'Diğer Lisansüstü Programlar',
    ],
  },
];

/** Bölüme göre seçilebilecek sınıf seçenekleri. */
export const YEAR_OPTIONS = {
  lisans: ['Hazırlık', '1. Sınıf', '2. Sınıf', '3. Sınıf', '4. Sınıf', 'Yüksek Lisans'],
  onlisans: ['Hazırlık', '1. Sınıf', '2. Sınıf'],
  lisansustu: ['Yüksek Lisans', 'Doktora'],
};

export const DEPARTMENTS = FACULTIES.flatMap((f) =>
  f.departments.map((d) => ({ name: d, faculty: f.name, facultyId: f.id, level: f.level }))
);

export const SKILL_CATEGORIES = [
  {
    id: 'yazilim',
    label: 'Yazılım & Bilişim',
    hint: 'Bilgisayar, Yazılım, Bilişim Güvenliği, Programcılık',
    skills: [
      'HTML', 'CSS', 'JavaScript', 'React', 'PHP', 'Python', 'Java', 'C#', 'SQL', 'Git',
      'Unity', 'Frontend', 'Backend', 'Mobil Yazılım', 'Veri Analizi', 'Yapay Zekâ',
      'Görüntü İşleme', 'Siber Güvenlik', 'DevOps',
    ],
  },
  {
    id: 'muhendislik',
    label: 'Mühendislik & Teknik',
    hint: 'Makine, İnşaat, Elektrik-Elektronik, Biyomedikal, Havacılık',
    skills: [
      'AutoCAD', 'SolidWorks', 'MATLAB', 'ANSYS', 'Statik', 'Dinamik', 'Teknik Resim',
      'Malzeme Bilgisi', 'Devre Tasarımı', 'Gömülü Sistemler', 'Arduino', 'PLC & Otomasyon',
      '3D Baskı & Prototipleme', 'Metraj & Şantiye', 'Ürün Tasarımı',
    ],
  },
  {
    id: 'mimarlik',
    label: 'Mimarlık & Tasarım',
    hint: 'Mimarlık, İç Mimarlık, Grafik, Güzel Sanatlar',
    skills: [
      'Photoshop', 'Illustrator', 'SketchUp', 'Revit', 'Rhino', '3ds Max', 'Figma',
      'İllüstrasyon', 'Grafik Tasarım', 'UI/UX Tasarım', 'Maket', 'Sanat Yönetimi',
      'Fotoğraf & Video Kurgu', 'Şehir Planlama',
    ],
  },
  {
    id: 'sosyal',
    label: 'Sosyal Bilimler / Diğer',
    hint: 'Hukuk, Psikoloji, Eğitim, İslami İlimler, Tarih, Edebiyat, SBUİ',
    skills: [
      'Hukuki Araştırma', 'Makale Yazımı', 'Teknik Yazarlık', 'Proje Yönetimi', 'Araştırma Yöntemleri',
      'İstatistik (SPSS)', 'Anket & Saha Çalışması', 'Psikolojik Danışmanlık', 'Eğitim Materyali Tasarımı',
      'Arapça & Çeviri', 'Topluluk Önünde Konuşma', 'Etkinlik Organizasyonu', 'Sosyal Medya & İçerik',
      'Sunum Hazırlama',
    ],
  },
];

/** Tüm yetenekler (tekrarsız, kategori sırasıyla) — filtre ve ilan ekranları bu havuzu kullanır. */
export const SKILLS = [...new Set(SKILL_CATEGORIES.flatMap((c) => c.skills))];

/** Bir yeteneğin kategorisi (yoksa null). */
export const skillCategoryOf = (skill) => SKILL_CATEGORIES.find((c) => c.skills.includes(skill))?.id || null;

/** Kullanıcının bölümüne göre varsayılan yetenek kategorisi. */
export function categoryForDepartment(department = '') {
  const d = department.toLocaleLowerCase('tr');
  if (/bilgisayar|yazılım|bilişim/.test(d)) return 'yazilim';
  if (/mimarl|tasarım|grafik|resim|sanat|planlama/.test(d)) return 'mimarlik';
  if (/mühendis|havacılık|elektrik|inşaat|biyomedikal|makine/.test(d)) return 'muhendislik';
  return 'sosyal';
}

/* ------------------------------------------------------------------ */
/* Kullanıcılar                                                        */
/* ------------------------------------------------------------------ */
