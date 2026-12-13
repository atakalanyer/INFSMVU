/**
 * Hukuki metin ayarları.
 * İÇ NOT (kullanıcıya GÖSTERİLMEZ): `taslak: true` = metinler okulun hukuk birimince henüz onaylanmadı;
 * yayından önce onaylatılmalı. Onaylanınca false yapın. İletişim e-postası belli olunca `iletisim` alanına yazın.
 */
export const LEGAL = {
  taslak: true,
  guncelleme: '2026-11-13', // ISO; ekranda seçili dilin tarih biçimiyle yazılır
  iletisim: '',
  platform: 'FSMVÜ Sosyal Ağ', // i18n-yok (marka)
  kurum: 'Fatih Sultan Mehmet Vakıf Üniversitesi', // i18n-yok (resmî ad; ekranda tn() ile)
};
