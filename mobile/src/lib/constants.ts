export const PROJECT_TYPES: string[] = [
  'TEKNOFEST',
  'Bitirme Projesi',
  'Akademik/Kongre Çalışması',
  'Bağımsız Girişim',
];

export const PROJECT_STATUSES: Record<string, string> = {
  RECRUITING: 'Takım Arıyor',
  ONGOING: 'Devam Ediyor',
  DONE: 'Tamamlandı',
};


export const FACULTIES: { id: string; name: string; level: string; departments: string[] }[] = [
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


export const YEAR_OPTIONS: Record<string, string[]> = {
  lisans: ['Hazırlık', '1. Sınıf', '2. Sınıf', '3. Sınıf', '4. Sınıf', 'Yüksek Lisans'],
  onlisans: ['Hazırlık', '1. Sınıf', '2. Sınıf'],
  lisansustu: ['Yüksek Lisans', 'Doktora'],
};

export const SKILL_CATEGORIES: { id: string; label: string; skills: string[] }[] = [
 {
  "id": "yazilim",
  "label": "Yazılım & Bilişim",
  "skills": [
   "HTML",
   "CSS",
   "JavaScript",
   "React",
   "PHP",
   "Python",
   "Java",
   "C#",
   "SQL",
   "Git",
   "Unity",
   "Frontend",
   "Backend",
   "Mobil Yazılım",
   "Veri Analizi",
   "Yapay Zekâ",
   "Görüntü İşleme",
   "Siber Güvenlik",
   "DevOps"
  ]
 },
 {
  "id": "muhendislik",
  "label": "Mühendislik & Teknik",
  "skills": [
   "AutoCAD",
   "SolidWorks",
   "MATLAB",
   "ANSYS",
   "Statik",
   "Dinamik",
   "Teknik Resim",
   "Malzeme Bilgisi",
   "Devre Tasarımı",
   "Gömülü Sistemler",
   "Arduino",
   "PLC & Otomasyon",
   "3D Baskı & Prototipleme",
   "Metraj & Şantiye",
   "Ürün Tasarımı"
  ]
 },
 {
  "id": "mimarlik",
  "label": "Mimarlık & Tasarım",
  "skills": [
   "Photoshop",
   "Illustrator",
   "SketchUp",
   "Revit",
   "Rhino",
   "3ds Max",
   "Figma",
   "İllüstrasyon",
   "Grafik Tasarım",
   "UI/UX Tasarım",
   "Maket",
   "Sanat Yönetimi",
   "Fotoğraf & Video Kurgu",
   "Şehir Planlama"
  ]
 },
 {
  "id": "sosyal",
  "label": "Sosyal Bilimler / Diğer",
  "skills": [
   "Hukuki Araştırma",
   "Makale Yazımı",
   "Teknik Yazarlık",
   "Proje Yönetimi",
   "Araştırma Yöntemleri",
   "İstatistik (SPSS)",
   "Anket & Saha Çalışması",
   "Psikolojik Danışmanlık",
   "Eğitim Materyali Tasarımı",
   "Arapça & Çeviri",
   "Topluluk Önünde Konuşma",
   "Etkinlik Organizasyonu",
   "Sosyal Medya & İçerik",
   "Sunum Hazırlama"
  ]
 }
];
export const SKILLS: string[] = [...new Set(SKILL_CATEGORIES.flatMap((c) => c.skills))];
export const ROLE_LABELS: Record<string, string> = { student: 'Öğrenci', club_rep: 'Kulüp Temsilcisi', academic: 'Akademisyen' };
export const EVENT_CAMPUSES = ['Haliç Kampüsü', 'Topkapı Kampüsü', 'Üsküdar Kampüsü', 'Gülhane Kampüsü', 'Ayasofya Kampüsü'];
export const EVENT_CATEGORIES = ['Hackathon & Yarışma', 'Çalıştay', 'Seminer & Konferans', 'Sergi & Fuar', 'Girişimcilik', 'Workshop', 'Sosyal & Kültürel', 'Spor & Turnuva'];
export const REACTIONS = [
 { id: 'like', emoji: '❤️' }, { id: 'celebrate', emoji: '👏' }, { id: 'support', emoji: '🤝' },
 { id: 'love', emoji: '😍' }, { id: 'insightful', emoji: '💡' }, { id: 'funny', emoji: '😂' },
];
