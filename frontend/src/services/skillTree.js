/**
 * Kademeli yetenek etiketleri:  Kategori (fakülte / MYO)  →  Bölüm  →  Yetenekler.
 * Bölüm listesi `FACULTIES`ten gelir (okulun sitesindeki aktif programlar); burada her bölüm için yetenekler tanımlıdır.
 * Yeni bölüm eklenirse: önce `mockData.js > FACULTIES`, sonra aşağıda `DEPT_SKILLS` içine eklenir.
 * Her yetenek bir metin (etiket) olarak saklanır; veritabanı değişikliği gerekmez.
 */
import { FACULTIES } from './mockData';

const s = (txt) => txt.split('|').map((x) => x.trim()).filter(Boolean);

/** Bir kategorideki TÜM bölümlerin ortak kullanabildiği yetenekler. */
export const FACULTY_COMMON = {
  muh: s('Ürün Tasarımı|AutoCAD|SolidWorks|MATLAB|ANSYS|Teknik Resim|3D Baskı & Prototipleme|Arduino|Matematiksel Modelleme|Teknik Rapor Yazımı|Proje Yönetimi'),
  stm: s('Photoshop|Illustrator|Figma|Sunum Paftası Hazırlama|Eskiz & El Çizimi|Renk & Kompozisyon|Fotoğraf & Video Kurgu|Sanat Yönetimi|Portfolyo Hazırlama'),
  iibf: s('Excel (İleri)|Power BI|Araştırma Yöntemleri|İstatistik (SPSS)|Sunum Hazırlama|Rapor Yazımı|Girişimcilik|Proje Yönetimi'),
  itbf: s('Makale Yazımı|Araştırma Yöntemleri|İstatistik (SPSS)|Anket & Saha Çalışması|Sunum Hazırlama|Editörlük & Redaksiyon|İçerik Yazarlığı|Yabancı Dil'),
  egitim: s('Eğitim Materyali Tasarımı|Sınıf Yönetimi|Ölçme & Değerlendirme|Eğitim Teknolojileri|Drama|Etkinlik Hazırlama|Ders Planı Hazırlama|Araştırma Yöntemleri'),
  iif: s('Akademik Araştırma|Makale Yazımı|Arapça Okuma & Çeviri|Hitabet & Konuşma|Etkinlik Organizasyonu|Din Eğitimi & Rehberlik'),
  hukuk: s('Hukuki Araştırma|Mevzuat & İçtihat Tarama|Hukuki Yazım|Dilekçe & Sözleşme Yazımı|Münazara & Savunma'),
  myo: s('Proje Yönetimi|Takım Çalışması|Sunum Hazırlama|Teknik Rapor Yazımı|Staj & Uygulama Deneyimi'),
  lisansustu: s('Akademik Yazım|Araştırma Yöntemleri|İstatistik (SPSS)|Makale Yazımı|Bildiri Sunumu|Literatür Tarama'),
};

/** Bölüm adı → yetenekler. */
export const DEPT_SKILLS = {
  /* ---------- Mühendislik Fakültesi ---------- */
  'Bilgisayar Mühendisliği': s('Python|Java|C++|C#|JavaScript|SQL|Veri Yapıları & Algoritmalar|İşletim Sistemleri|Bilgisayar Ağları|Veritabanı Yönetimi|Git|HTML|CSS|React|Frontend|Backend|Mobil Yazılım|Yapay Zekâ|Makine Öğrenmesi|Görüntü İşleme|Siber Güvenlik|Bulut Bilişim|DevOps|Gömülü Sistemler|Oyun Geliştirme|Unity|Linux|Veri Analizi'),
  'Yazılım Mühendisliği': s('Yazılım Mimarisi|Yazılım Testi & Kalite|UML & Yazılım Modelleme|Gereksinim Analizi|Çevik Yöntemler (Scrum)|React|Node.js|Java Spring|.NET|REST API|Frontend|Backend|Mobil Yazılım|Flutter|Kotlin|Swift|Docker|CI/CD|Git|SQL|UI/UX Tasarım|DevOps|Python|PHP'),
  'Yapay Zeka ve Veri Mühendisliği': s('Makine Öğrenmesi|Derin Öğrenme|Doğal Dil İşleme|Görüntü İşleme|Yapay Zekâ|Veri Analizi|Veri Madenciliği|Büyük Veri|TensorFlow|PyTorch|Pandas & NumPy|İstatistik|Veri Görselleştirme|Power BI|MLOps|Pekiştirmeli Öğrenme|Python|SQL'),
  'Robotik ve Otonom Sistemleri Mühendisliği': s('ROS|Robot Kinematiği|Kontrol Sistemleri|Sensör & Algılama|Gömülü Sistemler|Raspberry Pi|Bilgisayarlı Görü|Otonom Araçlar|İHA & Drone|Mekatronik|SLAM & Haritalama|Python|C++|PLC & Otomasyon|Yapay Zekâ'),
  'Elektrik-Elektronik Mühendisliği': s('Devre Analizi & Tasarımı|Analog Elektronik|Dijital Elektronik|Mikrodenetleyici Programlama|PLC & Otomasyon|Güç Elektroniği|Elektrik Makineleri|Sinyal İşleme|Haberleşme Sistemleri|Kontrol Sistemleri|PCB Tasarımı|Simulink|Gömülü Sistemler|Yenilenebilir Enerji|Anten & RF|Devre Tasarımı'),
  'Biyomedikal Mühendisliği': s('Biyosinyal İşleme|Tıbbi Görüntüleme|Biyomalzemeler|Tıbbi Cihaz Tasarımı|Biyomekanik|Medikal Elektronik|Klinik Mühendislik|Biyoinformatik|Görüntü İşleme|Sağlık Verisi Analizi|Protez & Ortez Tasarımı|Gömülü Sistemler|Python'),
  'İnşaat Mühendisliği': s('Statik|Dinamik|Yapı Analizi|Betonarme|Çelik Yapılar|Geoteknik & Zemin Mekaniği|Hidrolik|Ulaştırma Mühendisliği|Yapı Malzemeleri|Metraj & Keşif|Metraj & Şantiye|Şantiye Yönetimi|Revit|SAP2000 & ETABS|Primavera & MS Project|Haritacılık & Ölçme|Deprem Mühendisliği|BIM|Malzeme Bilgisi'),

  /* ---------- Sanat, Tasarım ve Mimarlık Fakültesi ---------- */
  'Mimarlık': s('Mimari Tasarım|Mimari Proje|ArchiCAD|Revit|SketchUp|Rhino|Rhino & Grasshopper|3ds Max|Lumion & V-Ray|Maket|Şehir Planlama|Peyzaj Tasarımı|Yapı Bilgisi|Mimarlık Tarihi|Sürdürülebilir Tasarım|Rölöve|Mimari Fotoğraf|Parametrik Tasarım'),
  'İç Mimarlık': s('İç Mekân Tasarımı|Mobilya Tasarımı|Aydınlatma Tasarımı|Malzeme & Doku Seçimi|SketchUp|3ds Max|V-Ray|Revit|Teknik Çizim|Maket|Ergonomi|Ticari Mekân Tasarımı|Konsept Tasarım'),
  'Grafik Tasarımı': s('InDesign|After Effects|Premiere Pro|Logo & Kurumsal Kimlik|Tipografi|Afiş & Poster|Ambalaj Tasarımı|İllüstrasyon|UI/UX Tasarım|Motion Graphics|Fotoğrafçılık|Video Kurgu|Blender (3D)|Dijital Pazarlama Görselleri|Sosyal Medya Tasarımı|Grafik Tasarım|Canva'),
  'Geleneksel Türk Sanatları': s('Tezhip|Hat|Ebru|Minyatür|Çini|Cilt Sanatı|Ahşap Oyma|Motif & Desen Tasarımı|Seramik|Geleneksel Dokuma|Sanat Tarihi|Kündekâri|Rölöve & Desen Çizimi'),
  'Kültür Varlıklarını Koruma ve Onarım': s('Restorasyon|Konservasyon|Malzeme Analizi|Rölöve|Belgeleme & Dokümantasyon|Arkeometri|Taş Koruma|Ahşap Koruma|Seramik Onarımı|Boya & Sıva Analizi|Arkeoloji|Müzecilik|Mimari Restorasyon|Fotogrametri'),

  /* ---------- İktisadi ve İdari Bilimler Fakültesi ---------- */
  'İşletme (İngilizce)': s('Pazarlama|Finansal Analiz|Muhasebe|Yönetim & Organizasyon|İnsan Kaynakları|Dijital Pazarlama|Operasyon & Tedarik Zinciri|İş Planı Hazırlama|Satış & Müşteri İlişkileri|Stratejik Yönetim|Pazar Araştırması|E-ticaret|ERP (SAP)|Bütçe Planlama|Marka Yönetimi'),
  'İktisat (İngilizce)': s('Mikro İktisat|Makro İktisat|Ekonometri|Veri Analizi (Python/R)|Para & Bankacılık|Uluslararası Ticaret|Kalkınma Ekonomisi|Kamu Ekonomisi|Finansal Piyasalar|Ekonomik Araştırma|Stata|EViews|Ekonomik Modelleme'),
  'Yönetim Bilişim Sistemleri (İngilizce)': s('Veritabanı Yönetimi|SQL|İş Zekâsı|ERP (SAP)|İş Süreçleri Modelleme|Sistem Analizi|Python|Web Geliştirme|E-ticaret|Bilgi Güvenliği|Veri Analizi|UI/UX Tasarım|Dijital Dönüşüm|Proje Yönetimi|Backend|Frontend'),
  'Siyaset Bilimi ve Uluslararası İlişkiler (İngilizce)': s('Uluslararası İlişkiler|Dış Politika Analizi|Siyasi Tarih|Karşılaştırmalı Siyaset|Diplomasi & Protokol|Model BM|Politika Analizi|Çatışma & Güvenlik Çalışmaları|Kamu Yönetimi|Müzakere & İletişim|İngilizce|Arapça|Medya Okuryazarlığı|Düşünce Kuruluşu Çalışmaları'),

  /* ---------- İnsan ve Toplum Bilimleri Fakültesi ---------- */
  'Psikoloji': s('Psikometri|Deneysel Psikoloji|Klinik Psikoloji|Gelişim Psikolojisi|Sosyal Psikoloji|Nöropsikoloji|Örgütsel Psikoloji|Danışma Becerileri|Test Uygulama & Değerlendirme|Grup Çalışması & Moderasyon|Psikoeğitim|SPSS & Veri Analizi|Araştırma Etiği'),
  'Tarih': s('Arşiv Araştırması|Osmanlı Türkçesi|Paleografya|Tarih Yazımı|Sözlü Tarih|Tarihi Mekân & Saha Çalışması|Kaynak Analizi|Müzecilik|Belgesel Hazırlama|Dijital Beşeri Bilimler|Tarih Eğitimi'),
  'Türk Dili ve Edebiyatı': s('Edebi Eleştiri|Metin Analizi|Yaratıcı Yazarlık|Dil Bilimi|Eski Türk Edebiyatı|Halk Edebiyatı|Osmanlı Türkçesi|Şiir & Öykü Yazımı|Kitap İncelemesi|Sunuculuk|Seslendirme & Okuma|Yayıncılık'),
  'Bilim Tarihi': s('Bilim Tarihi Araştırması|İslam Bilim Tarihi|Yazma Eser Okuma|Osmanlı Türkçesi|Arapça|Kaynak Analizi|Bilim Felsefesi|Arşiv Çalışması|Müzecilik|El Yazması Kataloglama|Çeviri'),
  'Havacılık Yönetimi': s('Havalimanı Yönetimi|Havacılık Mevzuatı (SHGM)|Uçuş Operasyonları|Hava Trafik Yönetimi|Havayolu Pazarlama|Havacılık Güvenliği|Hava Kargo & Lojistik|Havacılık İngilizcesi|Kriz Yönetimi|Yer Hizmetleri|Planlama & Çizelgeleme|İHA (Drone) Operasyonları'),
  'Mütercim Tercümanlık (İngilizce)': s('Yazılı Çeviri|Ardıl Çeviri|Simültane Çeviri|CAT Araçları (Trados)|Terminoloji|Altyazı Çevirisi|Redaksiyon|Edebi Çeviri|Teknik Çeviri|Hukuki Çeviri|Yerelleştirme|İkinci Yabancı Dil|Arapça & Çeviri'),

  /* ---------- Eğitim Fakültesi ---------- */
  'Rehberlik ve Psikolojik Danışmanlık': s('Psikolojik Danışma Becerileri|Psikolojik Danışmanlık|Grup Rehberliği|Kariyer Danışmanlığı|Psikometrik Test Uygulama|Okul Rehberliği|Aile Danışmanlığı|Kriz Müdahalesi|Bireyi Tanıma Teknikleri|Psikoeğitim Programı|SPSS & Veri Analizi'),
  'Okul Öncesi Öğretmenliği': s('Oyun Temelli Öğrenme|Çocuk Gelişimi|Masal & Hikâye Anlatımı|Müzik & Ritim|El İşi & Sanat|Aile Katılımı|Erken Okuryazarlık|Okul Öncesi STEM|Materyal Tasarımı|Çocuk Etkinliği Planlama'),
  'Sınıf Öğretmenliği': s('İlkokuma Yazma|Matematik Öğretimi|Fen Öğretimi|Sosyal Bilgiler Öğretimi|Okuma Becerileri|Proje Tabanlı Öğrenme|Kodlama Eğitimi (İlkokul)|Materyal Tasarımı|Çocuk Edebiyatı'),
  'Özel Eğitim Öğretmenliği': s('Bireysel Eğitim Programı (BEP)|Uygulamalı Davranış Analizi|Otizm Eğitimi|Zihinsel Yetersizlik|İşaret Dili|Duyusal Bütünleme|Destek Eğitim Materyali|Kaynaştırma Eğitimi|Aile Eğitimi|Erken Müdahale|Yardımcı Teknoloji'),
  'Türkçe Öğretmenliği': s('Türkçe Öğretimi|Okuma & Yazma Eğitimi|Dil Bilgisi|Yazma Becerileri|Edebiyat Öğretimi|Yabancılara Türkçe Öğretimi|Konuşma & Hitabet|Kompozisyon Eğitimi|Materyal Tasarımı'),
  'Arapça Öğretmenliği': s('Arapça Dil Bilgisi (Nahiv)|Arapça Konuşma|Arapça Yazma|Arapça Okuma|Arapça Öğretim Yöntemleri|Arapça Çeviri|Klasik Arapça Metinler|Materyal Tasarımı'),

  /* ---------- İslami İlimler Fakültesi ---------- */
  'İslami İlimler (%100 Arapça)': s('Tefsir|Hadis|Fıkıh|Kelam|Tasavvuf|İslam Felsefesi|İslam Tarihi|Arap Dili ve Belagati|Arapça Konuşma|Arapça Çeviri|Osmanlı Türkçesi|Kur’an Okuma & Tecvid|İslam Sanatları & Musiki|Siyer|Dinler Tarihi|Hitabet & Vaaz'),
  'İslami İlimler (%30 Arapça)': s('Tefsir|Hadis|Fıkıh|Kelam|Tasavvuf|İslam Felsefesi|İslam Tarihi|Arap Dili ve Belagati|Arapça Konuşma|Arapça Çeviri|Osmanlı Türkçesi|Kur’an Okuma & Tecvid|İslam Sanatları & Musiki|Siyer|Dinler Tarihi|Hitabet & Vaaz'),

  /* ---------- Hukuk Fakültesi ---------- */
  'Hukuk': s('Medeni Hukuk|Ceza Hukuku|Anayasa Hukuku|İdare Hukuku|Ticaret Hukuku|Borçlar Hukuku|Uluslararası Hukuk|İş Hukuku|Hukuk Felsefesi|Moot Court (Simülasyon)|Arabuluculuk & Uzlaştırma|KVKK & Bilişim Hukuku|Fikri Mülkiyet Hukuku|Hukuki Danışmanlık|Vergi Hukuku|İcra ve İflas Hukuku|Hukuk Klinikleri'),

  /* ---------- Meslek Yüksekokulu ---------- */
  'Ambalaj Tasarımı': s('Ambalaj Tasarımı|Illustrator|Photoshop|Etiket Tasarımı|Baskı Teknikleri|Malzeme Bilgisi|3D Mockup|Kutu Dizaynı|Marka Kimliği|CorelDRAW'),
  'Bilgisayar Programcılığı': s('Python|Java|C#|JavaScript|HTML|CSS|PHP|SQL|Git|Web Programlama|Mobil Uygulama Geliştirme|Veritabanı Yönetimi|Nesne Yönelimli Programlama|Algoritma & Programlama'),
  'Bilişim Güvenliği Teknolojisi': s('Ağ Güvenliği|Sızma Testi (Temel)|Linux|Kriptografi|Güvenlik Duvarı & IDS|Adli Bilişim|Zafiyet Analizi|Bilgisayar Ağları|Windows Sistem Yönetimi|Siber Güvenlik|Python'),
  'Biyomedikal Cihaz Teknolojisi': s('Tıbbi Cihaz Bakım & Onarım|Medikal Elektronik|Cihaz Kalibrasyonu|Tıbbi Görüntüleme Cihazları|Biyomedikal Ölçüm|İş Sağlığı & Güvenliği|Devre Okuma|Klinik Cihaz Kullanımı'),
  'Cephe Tasarımı ve Teknolojisi': s('Cephe Sistemleri|AutoCAD|Revit|Cam & Alüminyum Doğrama|Yalıtım Sistemleri|Metraj & Keşif|Şantiye Uygulaması|Teknik Çizim|Yapı Malzemeleri'),
  'Çocuk Gelişimi': s('Çocuk Gelişimi|Oyun & Etkinlik Planlama|Masal & Hikâye Anlatımı|Aile Eğitimi|Çocuk Sağlığı & İlk Yardım|Erken Çocukluk Eğitimi|Müzik & Drama|El İşi & Sanat|Gözlem & Değerlendirme'),
  'Engelliler için Gölge Öğreticilik': s('Gölge Öğretmenlik|Otizm Destek Eğitimi|Davranış Yönetimi|Kaynaştırma Uygulamaları|İşaret Dili|Bireysel Eğitim Planı|Aile Görüşmeleri|Yardımcı Teknoloji'),
  'Eser Koruma': s('Restorasyon|Konservasyon|Malzeme Analizi|Belgeleme & Dokümantasyon|Seramik Onarımı|Metal Eser Koruma|Kâğıt & Tekstil Koruma|Rölöve|Fotoğraf Belgeleme'),
  'Geleneksel El Sanatları': s('Seramik|Ahşap Oyma|Dokuma|Tezhip|Çini|Ebru|Hat|Keçe & Tekstil|Metal İşleme|Motif & Desen Tasarımı'),
  'Görsel İletişim': s('Photoshop|Illustrator|InDesign|Premiere Pro|After Effects|Fotoğrafçılık|Video Çekimi & Kurgu|Sosyal Medya Tasarımı|Web Tasarımı|Animasyon|Grafik Tasarım|Canva'),
  'Hava Lojistiği': s('Hava Kargo Operasyonları|Gümrük & Dış Ticaret|Depo & Stok Yönetimi|Tehlikeli Madde Taşımacılığı|Havalimanı Yer Hizmetleri|Lojistik Planlama|Tedarik Zinciri|Havacılık İngilizcesi|ERP (SAP)'),
  'İç Mekân Tasarımı': s('İç Mekân Tasarımı|AutoCAD|SketchUp|3ds Max|V-Ray|Mobilya Tasarımı|Aydınlatma Tasarımı|Malzeme & Doku Seçimi|Teknik Çizim|Maket|Dekorasyon'),
  'İnsansız Araç Teknikerliği': s('İHA & Drone Pilotluğu|Drone Montaj & Bakım|Otopilot Sistemleri|Pil & Güç Sistemleri|Gömülü Sistemler|Arduino|Elektronik Devre|Uçuş Planlama|Hava Aracı Mevzuatı|Fotogrametri & Haritalama|3D Baskı & Prototipleme'),
  'İnşaat Teknolojisi': s('AutoCAD|Revit|Metraj & Keşif|Şantiye Yönetimi|Yapı Malzemeleri|Statik (Temel)|Teknik Resim|Betonarme Uygulama|İş Sağlığı & Güvenliği|Haritacılık & Ölçme|Yapı Denetimi'),
  'Lojistik': s('Lojistik Planlama|Tedarik Zinciri|Depo & Stok Yönetimi|Gümrük & Dış Ticaret|Taşımacılık Yönetimi|ERP (SAP)|Dış Ticaret Belgeleri|Excel (İleri)|Envanter Yönetimi|E-ticaret Lojistiği'),
  'Mahkeme Büro Hizmetleri': s('Adli Yazışmalar|UYAP Kullanımı|Hukuki Terminoloji|Dava Dosyası Hazırlama|Duruşma Tutanağı Hazırlama|İcra İşlemleri|Büro Yönetimi|Arşivleme|Hukuki Yazım|Noterlik İşlemleri'),
  'Mimari Restorasyon': s('Rölöve|Restorasyon Projesi|AutoCAD|Yapı Malzemeleri|Tarihi Yapı Analizi|Belgeleme & Dokümantasyon|Fotogrametri|Tarihi Yapı Onarımı|Mimarlık Tarihi|Metraj & Keşif'),
  'Moda Tasarımı': s('Moda İllüstrasyonu|Kalıp Hazırlama|Dikim Teknikleri|Kumaş Bilgisi|Koleksiyon Tasarımı|Photoshop|Illustrator|Moda Fotoğrafı & Stil|Tekstil Boyama|Modelistlik|Aksesuar Tasarımı'),
  'Ofis Teknolojileri ve Veri Yönetimi': s('Excel (İleri)|Word & PowerPoint|Veri Girişi & Yönetimi|Büro Yönetimi|Veritabanı Yönetimi|Raporlama|Yazışma & Protokol|Arşivleme|Sekreterlik|Google Workspace|Power BI'),
  'Oyun Geliştirme ve Programlama': s('Unity|Unreal Engine|C#|C++|Oyun Tasarımı|2D Oyun Geliştirme|3D Modelleme (Blender)|Oyun Fiziği & Yapay Zekâ|Level Tasarımı|Animasyon|Mobil Oyun|Oyun Sesi & Müzik'),
  'Robotik ve Yapay Zeka': s('Robot Programlama|Arduino|Raspberry Pi|Sensör & Algılama|Yapay Zekâ|Python|Makine Öğrenmesi (Temel)|Görüntü İşleme|Otomasyon|3D Baskı & Prototipleme|Mekatronik|PLC & Otomasyon'),
  'Siber Güvenlik': s('Ağ Güvenliği|Sızma Testi|Etik Hackerlık|Linux|Kriptografi|Zafiyet Analizi|Adli Bilişim|Python|SOC (Güvenlik Operasyonları)|Web Uygulama Güvenliği|Bilgisayar Ağları|Siber Güvenlik'),
  'Silah Sanayi Teknikerliği': s('Teknik Resim|CAD/CAM|CNC Tezgâh Kullanımı|Metal İşleme|Malzeme Bilgisi|Kalite Kontrol|Üretim Planlama|İş Sağlığı & Güvenliği|Savunma Sanayii Süreçleri|SolidWorks|Mekanik Montaj'),
  'Sivil Havacılık Kabin Hizmetleri': s('Kabin Hizmetleri|İlk Yardım & Acil Durum|Havacılık Güvenliği|Müşteri İlişkileri|Havacılık İngilizcesi|İkinci Yabancı Dil|Protokol & Nezaket|İletişim Becerileri|Kriz Yönetimi|Sunum & Hitabet'),
  'Turist Rehberliği': s('Rehberlik Teknikleri|Tarih & Kültür Bilgisi|Turizm Mevzuatı|İngilizce Rehberlik|Arapça Rehberlik|Seyahat Planlama|Hitabet & Anlatım|İkinci Yabancı Dil|Müzecilik|Alan Rehberliği|Sosyal Medya & İçerik'),
  'Uçak Teknolojisi': s('Uçak Bakım Temelleri|Havacılık Mevzuatı (SHGM)|Uçak Sistemleri|Aviyonik|Teknik Resim|Havacılık İngilizcesi|Malzeme Bilgisi|CAD/CAM|Kalite Güvencesi|Hava Aracı Yapısı'),
  'Yenilenebilir Enerji Teknikerliği': s('Güneş Enerjisi Sistemleri (PV)|Rüzgâr Enerjisi|Enerji Verimliliği|Elektrik Tesisatı|Devre Okuma|PLC & Otomasyon|Enerji Depolama|AutoCAD|Proje Hazırlama|İş Sağlığı & Güvenliği|Enerji Yönetimi'),

  /* ---------- Lisansüstü ---------- */
  'Eğitim Yönetimi (Lisansüstü)': s('Eğitim Yönetimi|Eğitim Politikaları|Okul Geliştirme|Eğitim Planlama|Liderlik|Eğitimde Denetim|Eğitim Ekonomisi'),
  'Eğitimde Ölçme ve Değerlendirme (Lisansüstü)': s('Ölçme Araçları Geliştirme|Test Geliştirme|Psikometri|SPSS & Veri Analizi|Madde Analizi|Eğitimde Program Değerlendirme|R & Python (Temel)'),
  'Türkçe Eğitimi (Lisansüstü)': s('Türkçe Öğretimi|Okuma Eğitimi|Yazma Eğitimi|Dil Bilgisi Öğretimi|Çocuk Edebiyatı|Yabancılara Türkçe Öğretimi|Eğitimde Dil Araştırmaları'),
  'Zihin Engelliler Eğitimi (Lisansüstü)': s('Zihinsel Yetersizlik|Uygulamalı Davranış Analizi|Bireysel Eğitim Programı (BEP)|Erken Müdahale|Yardımcı Teknoloji|Aile Eğitimi|Tek Denekli Desenler'),
  'İslam Bilim Tarihi (Lisansüstü)': s('İslam Bilim Tarihi|Yazma Eser Okuma|Osmanlı Türkçesi|Arapça|Kaynak Analizi|Bilim Felsefesi|El Yazması Kataloglama|Çeviri'),
  'Diğer Lisansüstü Programlar': s('Tez Yazımı|Bilimsel Yayın|Proje Hazırlama (TÜBİTAK vb.)|Veri Analizi|Laboratuvar Çalışması|Alan Araştırması'),
};

/** Her fakültenin gösterim adı (menüde kısa). */
const CATEGORY_LABEL = {
  muh: 'Mühendislikler',
  stm: 'Sanat, Tasarım & Mimarlık',
  iibf: 'İktisadi & İdari Bilimler',
  itbf: 'İnsan & Toplum Bilimleri',
  egitim: 'Eğitim',
  iif: 'İslami İlimler',
  hukuk: 'Hukuk',
  myo: 'Meslek Yüksekokulu',
  lisansustu: 'Lisansüstü',
};

/** Hiçbir bölüme bağlı olmayan genel yetenekler (her bölümden öğrenci kullanabilir). */
export const GENERAL_SKILLS = s('Proje Yönetimi|Takım Çalışması|Liderlik|Sunum Hazırlama|Topluluk Önünde Konuşma|Etkinlik Organizasyonu|Sosyal Medya & İçerik|Video Kurgu|Fotoğrafçılık|Teknik Yazarlık|Makale Yazımı|Araştırma Yöntemleri|İstatistik (SPSS)|Anket & Saha Çalışması|İngilizce|Arapça|Almanca|Excel|Word & PowerPoint|Canva|Notion & Trello|Bütçe Planlama|Sponsorluk & Fon Bulma|Girişimcilik|Medya İlişkileri|Gönüllülük & Sosyal Sorumluluk|Fotoğraf & Video Kurgu|Sanat Yönetimi|Eğitim Materyali Tasarımı|Psikolojik Danışmanlık|Hukuki Araştırma|Arapça & Çeviri|Teknik Resim|Tasarım Düşüncesi');

/**
 * Üç kademe:  [{ id, label, groups: [{ id, label, skills }] }]
 * 1) Kategori   2) Bölüm (group)   3) Yetenekler.   Her kategorinin ilk grubu o kategorinin "Ortak" yetenekleridir.
 */
export const SKILL_TREE = [
  ...FACULTIES.map((f) => ({
    id: f.id,
    label: CATEGORY_LABEL[f.id] || f.name,
    fullName: f.name,
    groups: [
      { id: `${f.id}:ortak`, label: 'Ortak (tüm bölümler)', common: true, skills: FACULTY_COMMON[f.id] || [] },
      ...f.departments.map((d) => ({ id: `${f.id}:${d}`, label: d, department: d, skills: DEPT_SKILLS[d] || [] })),
    ],
  })),
  { id: 'genel', label: 'Genel & Ortak Yetenekler', fullName: 'Genel & Ortak Yetenekler', groups: [{ id: 'genel:hepsi', label: 'Her bölümden', common: true, skills: GENERAL_SKILLS }] },
];

/** Tüm yetenekler (tekrarsız). */
export const ALL_SKILLS = [...new Set(SKILL_TREE.flatMap((c) => c.groups.flatMap((g) => g.skills)))];

const norm = (x) => x.toLocaleLowerCase('tr');
const _byLower = new Map(ALL_SKILLS.map((x) => [norm(x), x]));
/** Büyük/küçük harfe bakmadan havuzdaki yazımı döndürür. */
export const canonicalSkill = (name) => _byLower.get(norm(name)) || null;

/** Kullanıcının bölümünü içeren kategori ve grup kimlikleri (yoksa null). */
export function locateDepartment(department = '') {
  for (const c of SKILL_TREE) {
    const g = c.groups.find((x) => x.department === department);
    if (g) return { categoryId: c.id, groupId: g.id };
  }
  return null;
}

/** Bir yeteneğin geçtiği tüm "Kategori › Bölüm" yolları. */
export function pathsOfSkill(skill) {
  const out = [];
  SKILL_TREE.forEach((c) => c.groups.forEach((g) => { if (g.skills.includes(skill)) out.push(`${c.label} › ${g.label}`); }));
  return out;
}
