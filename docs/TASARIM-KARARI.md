# FSMVÜ Sosyal Ağ — Tasarım Kararı (Aralık 2026, "dönüm noktası" turu)

## 1. Ne öğrendik? (kısa ürün araştırması)
| Ürün | Öğrenciyi geri getiren şey | Bizim için ders |
|---|---|---|
| Instagram | Hikâye halkası, görsel ağırlıklı akış, mikro etkileşim (çift dokun-beğen) | Hikâye şeridi + görsel kartlar kalır; animasyon kısa ve anlamlı |
| LinkedIn | Profil = kimlik/özgeçmiş, bağlantı önerisi, "kim kimdir" | Profil kartı, beceriler, projeler; kişisel iletişim bilgisi gizli |
| Notion | Düzenli, sakin tipografi, sol menü daraltma, Ctrl+K | Daraltılabilir sol menü, komut paleti, sade ayarlar |
| Samsung Notes / GoodNotes | Kâğıt türü, kalem basıncı, avuç içi reddi, PDF üstüne not | "Öğrenci Alanı" defteri: vektör çizgi, kalem modu, PDF içe aktarma |
| Kampüs uygulamaları (ör. üniversite mobil uygulamaları, Unibuddy, Fizz) | Takvim/sınav hatırlatması, kulüp-etkinlik, anonim değil **doğrulanmış** topluluk | Yaklaşan sınav/etkinlik bandı, kulüpler, okul e-postasıyla doğrulama |

Sonuç: Öğrenciyi her gün getiren şey **"işimi kolaylaştırıyor"** hissidir (defter, dosyalar, takvim, kütüphane, asistan) + **"kampüste ne oluyor"** merakı (akış, hikâye, etkinlik). Baskı yaratan oyunlaştırma (seri günü) **geri getirmez, bıktırır** → kaldırıldı.

## 2. Tasarım dili
- **Kişilik:** Kurumsal ama sıcak; "premium akademik". Gösterişli değil, derinlikli.
- **Renk (okul rengi korunur):**
  - Marka lacivert `--brand-navy` #13254a (güven, akademi)
  - Marka bordo `--brand` #a3162f (FSMVÜ kırmızısı, vurgu/aksiyon)
  - Altın `--gold` #c8922a (rozet, başarı, mezuniyet)
  - Kategori renkleri (etiketler için, düşük doygunlukta): proje=indigo, etkinlik=turkuaz, kulüp=mor, duyuru=amber, soru=yeşil.
  - Vurgu rengi kullanıcıya bırakılabilir (Ayarlar > Görünüm: Bordo / Lacivert / Zümrüt / Mor / Gün batımı). Tüm vurgular tek değişkenden (`--brand`) gelir.
- **Koyu tema:** Siyah değil, derin gece laciverti (#0b1324) + hafif cam yüzeyler.
- **Tipografi:** Inter Variable (paketle gelir, Google'a bağlanmaz). Arapça için Noto Sans Arabic Variable (yalnızca AR seçilince yüklenir). Ölçek: 12 / 13 / 14 / 15 (gövde) / 17 / 20 / 24 / 30 / 38. Başlıklarda -0.02em harf aralığı.
- **Boşluk ölçeği:** 4'ün katları (4, 8, 12, 16, 20, 24, 32, 40, 56).
- **Köşe:** 8 (küçük), 12 (düğme/alan), 16 (kart), 24 (büyük panel), 999 (hap).
- **Gölge/yükseklik:** 3 kademe (`--e1` kart, `--e2` açılır panel, `--e3` modal) — gölgeler lacivert tonlu, griye kaçmaz.
- **Yüzeyler:** Kartlar düz; üst çubuk, alt çubuk, açılır menüler **cam** (blur + yarı saydam); karşılama alanları **degrade + okul deseni**.
- **İkon:** Tek set lucide-react (1.85 çizgi). Marka logoları elle.
- **İllüstrasyon:** Kendi çizdiğimiz SVG'ler (kampüs silüeti, kitap, kep, kalem, defter). Hazır logo/telifli görsel yok.

## 3. Hareket ilkeleri
1. Her hareket bir **nedene** bağlı: yeni içerik geldi, durum değişti, yer değişti.
2. Süreler: mikro 120–180 ms, geçiş 220–320 ms, büyük perde ≤ 450 ms. Eğri: `cubic-bezier(.22,1,.36,1)` (yumuşak çıkış).
3. Zıplama (spring) yalnızca **onay** anlarında (beğeni, doğru cevap).
4. Yalnızca `transform` ve `opacity` canlandırılır (düşük cihazda akıcı).
5. `prefers-reduced-motion: reduce` → tüm animasyonlar kapanır, yalnızca renk geçişi kalır.
6. Çocuksu konfeti/yağmur yok. (Konfeti sadece turu bitirince, bir kez ve ince.)

## 4. Bilgi mimarisi (menü)
**Sol menü (masaüstü/tablet, daraltılabilir):**
- Ana: Akış · Keşfet · Mesajlar · Bildirimler (üst çubukta)
- Kampüs: Etkinlikler · Kulüpler · Kampüs · Vitrin
- Benim alanım: **Öğrenci Alanı** (defter + dosyalar + ders programı) · **Kütüphane**
- Alt: Profil · Ayarlar · (Yönetim — yalnız yönetici) · Geri bildirim
- Daraltılınca yalnız ikon + ipucu balonu; durum `ui:menu-dar` anahtarında saklanır.

**Telefon:** Alt çubuk 5 öğe (Akış · Keşfet · Paylaş · Mesajlar · Menü). "Menü" çekmece açar: tüm bölümler + profil + ayarlar.

**Üst çubuk:** Logo · arama (Ctrl+K) · mesaj · bildirim · avatar menüsü. Tema düğmesi **kaldırıldı** → Ayarlar > Görünüm.

## 5. Neyi neden yaptık / yapmadık
**Yaptık:**
- Öğrenci Alanı (defter + dosyalar + ders programı): her gün açılacak gerçek fayda.
- Kütüphane: yalnız kamu malı / açık lisanslı / okulun kendi içeriği; lisans her kayıtta saklı.
- Gemini asistanı: sunucu tarafında, oturum + günlük kota ile; kişisel veri gönderilmez.
- Genel Kültür kartı: 10 gönderide bir, kapatılabilir; baskı yok, puan tablosu yok.
- 3 dil (TR/EN/AR + sağdan sola).
- Marka yükleme perdesi: yalnız gerçek bekleme anında, sahte bekleme yok.

**Yapmadık (bilerek):**
- Seri/streak, rozet avcılığı, "X gündür girmedin" baskısı → kaldırıldı.
- Yemekhane menüsü: güvenilir veri kaynağı yok; uydurma menü göstermek yanlış olur.
- İkinci el/ev arkadaşı panosu: moderasyon yükü ve dolandırıcılık riski yüksek; pilot sonrası okul onayıyla.
- Anonim itiraf sayfası: zorbalık riski.
- Yapay zekâ ile otomatik içerik üretimi (akışa bot gönderisi): sahte etkileşim.

## 6. Erişilebilirlik
- Kontrast AA (gövde metni ≥ 4.5:1), odak halkası her yerde görünür (`--ring`).
- Dokunma hedefi ≥ 44 px (tablette 48 px), kalemle kullanım için büyük araç düğmeleri.
- Tüm ikon düğmelerinde `aria-label`; diyaloglarda odak tuzağı ve Esc.
