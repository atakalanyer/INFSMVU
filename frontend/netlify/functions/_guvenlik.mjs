import crypto from 'node:crypto';
import { adminIstemci, gizliAnahtar, jetonDogrula } from './_supabase.mjs';

/**
 * Deneme sınırları (ek-12 SQL):
 *  - Doğrulama kodu: 5 yanlış denemeden sonra kod geçersiz; işlem tamamlanınca tek kullanımlık.
 *  - Giriş: aynı e-posta için 15 dakikada 5, aynı IP için 30 başarısız deneme.
 * E-posta / IP / jeton veritabanına düz değil, gizli anahtarla (HMAC) özetlenerek yazılır.
 */
const ozet = (tur, deger) => crypto.createHmac('sha256', gizliAnahtar()).update(`${tur}:${deger}`).digest('base64url');

// ek-12 henüz çalıştırılmadıysa (fonksiyon yok) siteyi kilitlememek için eski davranışa düş ve logla.
const fonksiyonYok = (e) => Boolean(e) && (e.code === 'PGRST202' || e.code === '42883' || /could not find the function|does not exist/i.test(e.message || ''));
let uyarildi = false;
const uyar = () => { if (!uyarildi) { uyarildi = true; console.warn('ek-12 SQL çalıştırılmamış: deneme sınırları devre dışı.'); } };

const MESAJ = {
  kilit: 'Çok fazla hatalı deneme yapıldı; bu kod artık geçersiz. Yeni bir kod isteyin.',
  kullanildi: 'Bu kod zaten kullanıldı. Yeni bir kod isteyin.',
  servis: 'Şu an doğrulama yapılamıyor. Lütfen biraz sonra tekrar deneyin.',
};

/**
 * Kodu deneme sınırıyla doğrular. Dönüş: { ok, mesaj?, durum?, anahtar }.
 * Doğru kodda deneme hakkı geri verilir; yanlışta sayılır. İşlem bitince koduTuket(anahtar) çağrılmalı.
 */
export async function kodDogrulaSinirli(jeton, email, kod) {
  const j = String(jeton || '');
  // Biçimi bozuk jeton: sayaç tutmaya gerek yok (imzası zaten tutmaz)
  if (!j.includes('.')) return jetonDogrula(j, email, kod);
  const anahtar = ozet('otp', j);
  const admin = adminIstemci();
  const { data: durum, error } = await admin.rpc('otp_try', { p_hash: anahtar });
  if (error) {
    if (fonksiyonYok(error)) { uyar(); return { ...jetonDogrula(j, email, kod), anahtar: null }; }
    console.error('otp_try hatası:', error.code);
    return { ok: false, durum: 503, mesaj: MESAJ.servis };
  }
  if (durum === 'used') return { ok: false, mesaj: MESAJ.kullanildi };
  if (durum === 'locked') return { ok: false, durum: 429, mesaj: MESAJ.kilit };
  const sonuc = jetonDogrula(j, email, kod);
  if (sonuc.ok) {
    await admin.rpc('otp_success', { p_hash: anahtar });
    return { ok: true, anahtar };
  }
  return { ...sonuc, anahtar };
}

/** İşlem başarıyla bittiğinde kodu bir daha kullanılamaz yapar. */
export async function koduTuket(anahtar) {
  if (!anahtar) return;
  const { error } = await adminIstemci().rpc('otp_consume', { p_hash: anahtar });
  if (error && !fonksiyonYok(error)) console.error('otp_consume hatası:', error.code);
}

/** İsteği yapanın IP adresi (Netlify başlıkları). */
export function istemciIp(event) {
  const h = event.headers || {};
  return String(h['x-nf-client-connection-ip'] || String(h['x-forwarded-for'] || '').split(',')[0] || h['client-ip'] || '').trim();
}

/** Giriş denenebilir mi? Dönüş: beklenmesi gereken saniye (0 = serbest). */
export async function girisBekleme(email, ip) {
  const { data, error } = await adminIstemci().rpc('login_wait', {
    p_email_hash: ozet('giris-eposta', email), p_ip_hash: ip ? ozet('giris-ip', ip) : null,
  });
  if (error) {
    if (fonksiyonYok(error)) { uyar(); return 0; }
    console.error('login_wait hatası:', error.code);
    return 0;
  }
  return Number(data) || 0;
}

/** Giriş sonucunu kaydeder (başarısızsa sayaç artar, başarılıysa e-posta sayacı sıfırlanır). */
export async function girisKaydet(email, ip, basarili) {
  const { error } = await adminIstemci().rpc('login_record', {
    p_email_hash: ozet('giris-eposta', email), p_ip_hash: ip ? ozet('giris-ip', ip) : null, p_ok: Boolean(basarili),
  });
  if (error && !fonksiyonYok(error)) console.error('login_record hatası:', error.code);
}

export const beklemeMesaji = (sn) => `Çok fazla başarısız giriş denemesi. Güvenliğin için lütfen ${Math.max(1, Math.ceil(sn / 60))} dakika sonra tekrar dene.`;
