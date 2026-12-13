import crypto from 'node:crypto';

export const GECERLILIK_SANIYE = 120;
// GİRİŞ ve parola sıfırlama: eskiden @fsm.edu.tr ile açılmış hesaplar kilitlenmesin diye iki uzantı da kabul edilir.
// YENİ KAYIT yalnızca @stu.fsm.edu.tr (kayitIzinliMi; ayrıca veritabanında ek-25 fsm_kayit_eposta_bekci).
const IZINLI_UZANTILAR = ['@stu.fsm.edu.tr', '@fsm.edu.tr'];
export const KAYIT_UZANTISI = '@stu.fsm.edu.tr';
export function kayitIzinliMi(email) {
  return typeof email === 'string' && email.endsWith(KAYIT_UZANTISI) && /^[a-z0-9]+(?:[._-][a-z0-9]+)*@stu\.fsm\.edu\.tr$/.test(email);
}

export function gizliAnahtar() {
  return process.env.OTP_SECRET || process.env.JWT_SECRET || '';
}

export function yanit(durum, govde) {
  return {
    statusCode: durum,
    headers: { 'Content-Type': 'application/json; charset=utf-8' },
    body: JSON.stringify(govde),
  };
}

export function epostaIzinliMi(email) {
  return IZINLI_UZANTILAR.some((u) => email.endsWith(u)) && /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email);
}

const hmac = (veri) => crypto.createHmac('sha256', gizliAnahtar()).update(veri).digest('base64url');

/** Kodun kendisini içermeyen, imzalı ve süreli jeton üretir. */
export function jetonUret(email, kod) {
  const yuk = Buffer.from(
    JSON.stringify({ e: email, x: Date.now() + GECERLILIK_SANIYE * 1000, h: hmac(`${email}:${kod}`) })
  ).toString('base64url');
  return `${yuk}.${hmac(yuk)}`;
}

export function jetonDogrula(jeton, email, kod) {
  const [yuk, imza] = String(jeton || '').split('.');
  if (!yuk || !imza) return { ok: false, mesaj: 'Önce yeni bir kod isteyin.' };

  const beklenen = Buffer.from(hmac(yuk));
  const gelen = Buffer.from(imza);
  if (beklenen.length !== gelen.length || !crypto.timingSafeEqual(beklenen, gelen)) {
    return { ok: false, mesaj: 'Geçersiz doğrulama isteği. Yeni kod isteyin.' };
  }

  let veri;
  try {
    veri = JSON.parse(Buffer.from(yuk, 'base64url').toString());
  } catch {
    return { ok: false, mesaj: 'Geçersiz doğrulama isteği. Yeni kod isteyin.' };
  }

  if (Date.now() > veri.x) return { ok: false, mesaj: 'Kodun süresi doldu. Yeni bir kod isteyin.' };
  if (veri.e !== email) return { ok: false, mesaj: 'Bu kod başka bir e-posta için gönderilmişti.' };

  const a = Buffer.from(hmac(`${email}:${String(kod || '')}`));
  const b = Buffer.from(veri.h);
  if (a.length !== b.length || !crypto.timingSafeEqual(a, b)) {
    return { ok: false, mesaj: 'Doğrulama kodu hatalı. Lütfen tekrar deneyin.' };
  }
  return { ok: true };
}
