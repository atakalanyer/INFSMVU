import nodemailer from 'nodemailer';

/**
 * Tek e-posta gönderici. Öncelik sırası:
 *  1) RESEND_API_KEY  (+ MAIL_FROM)        -> Resend API
 *  2) SMTP_HOST/SMTP_USER/SMTP_PASS (+ SMTP_PORT, MAIL_FROM)  -> okul / kurumsal SMTP
 *  3) MAIL_USER/MAIL_PASS                  -> Gmail (service: 'gmail' + 16 haneli UYGULAMA ŞİFRESİ)
 * Üstteki yöntem hata verirse sıradaki yönteme düşülür.
 *
 * Sağlamlık:
 *  - Gmail: kullanıcı adı kırpılır, uygulama şifresindeki boşluklar silinir ("abcd efgh ijkl mnop" → "abcdefghijklmnop"),
 *    gönderen adresi kimlik doğrulayan hesapla AYNIDIR (Gmail başka adresi reddeder / değiştirir).
 *  - Her bağlantıda zaman aşımı; geçici ağ hatasında (süre kalırsa) bir kez yeniden denenir.
 *  - `bitis` (ms zaman damgası) verilirse o süreyi aşmaz: Netlify fonksiyonu 10 sn'de kesilir, kayıt kaybolmasın.
 *  - Hata nedeni `hataAcikla()` ile sade Türkçeye çevrilir. ŞİFRE/ANAHTAR hiçbir mesaja, loga yazılmaz.
 */
const AD = 'FSMVÜ Sosyal Ağ';
const env = () => process.env;
const gmailKullanici = () => String(env().MAIL_USER || '').trim();
const gmailSifre = () => String(env().MAIL_PASS || '').replace(/\s+/g, '');

/** Hangi yöntemler ayarlı? (yalnız evet/hayır; değer DÖNDÜRMEZ) */
export function postaYontemleri() {
  const e = env();
  return {
    resend: Boolean(e.RESEND_API_KEY),
    smtp: Boolean(e.SMTP_HOST && e.SMTP_USER && e.SMTP_PASS),
    gmail: Boolean(gmailKullanici() && gmailSifre()),
  };
}

export function postaYapilandirildiMi() {
  const y = postaYontemleri();
  return y.resend || y.smtp || y.gmail;
}

function gonderenler() {
  const y = postaYontemleri();
  return ['resend', 'smtp', 'gmail'].filter((k) => y[k]);
}

const kalan = (bitis) => (bitis ? bitis - Date.now() : 30_000);
const sinirli = (ms, bitis, alt = 1500) => Math.max(alt, Math.min(ms, kalan(bitis) - 300));

async function resendGonder({ to, subject, text, html }, bitis) {
  const from = env().MAIL_FROM || `${AD} <onboarding@resend.dev>`;
  const ctrl = new AbortController();
  const zaman = setTimeout(() => ctrl.abort(), sinirli(9000, bitis));
  try {
    const r = await fetch('https://api.resend.com/emails', {
      method: 'POST',
      headers: { Authorization: `Bearer ${env().RESEND_API_KEY}`, 'Content-Type': 'application/json' },
      body: JSON.stringify({ from, to: [to], subject, text, html }),
      signal: ctrl.signal,
    });
    if (!r.ok) {
      const h = new Error(`Resend ${r.status}: ${(await r.text()).slice(0, 200)}`);
      h.code = `RESEND_${r.status}`;
      throw h;
    }
  } catch (h) {
    if (h.name === 'AbortError') { const z = new Error('Resend zaman aşımı'); z.code = 'ETIMEDOUT'; throw z; }
    throw h;
  } finally {
    clearTimeout(zaman);
  }
}

function tasiyici(ayar, bitis) {
  return nodemailer.createTransport({
    ...ayar,
    connectionTimeout: sinirli(8000, bitis),
    greetingTimeout: sinirli(8000, bitis),
    socketTimeout: sinirli(15000, bitis),
  });
}

async function smtpGonder({ to, subject, text, html }, bitis) {
  const port = Number(env().SMTP_PORT || 587);
  const posta = tasiyici({ host: env().SMTP_HOST, port, secure: port === 465, auth: { user: env().SMTP_USER, pass: env().SMTP_PASS } }, bitis);
  await posta.sendMail({ from: env().MAIL_FROM || `"${AD}" <${env().SMTP_USER}>`, to, subject, text, html });
}

async function gmailGonder({ to, subject, text, html }, bitis) {
  const user = gmailKullanici();
  const posta = tasiyici({ service: 'gmail', auth: { user, pass: gmailSifre() } }, bitis);
  // Gönderen = kimlik doğrulayan hesap (Gmail başka bir "from" adresini reddeder ya da değiştirir)
  await posta.sendMail({ from: { name: AD, address: user }, to, subject, text, html });
}

const yontemler = { resend: resendGonder, smtp: smtpGonder, gmail: gmailGonder };
const GECICI = /ETIMEDOUT|ESOCKET|ECONNECTION|ECONNRESET|EAI_AGAIN|ETIMEOUT|timeout|421|454/i;

/** Mesajdaki olası sır değerlerini (şifre/anahtar) gizler — güvenlik kemeri. */
function sirTemizle(s) {
  let out = String(s || '');
  for (const v of [env().MAIL_PASS, gmailSifre(), env().SMTP_PASS, env().RESEND_API_KEY]) {
    if (v && String(v).length >= 6) out = out.split(String(v)).join('***');
  }
  return out;
}

/**
 * Gönderir; başarılıysa kullanılan yöntemin adını döndürür ('resend' | 'smtp' | 'gmail').
 * Hepsi başarısızsa fırlatılan hatanın `denemeler` alanında [{ yontem, kod, neden }] vardır.
 */
export async function epostaGonder(mesaj, { bitis = null } = {}) {
  const liste = gonderenler();
  if (!liste.length) {
    const h = new Error('E-posta servisi ayarlanmamış');
    h.code = 'AYARSIZ';
    h.denemeler = [];
    throw h;
  }
  const denemeler = [];
  let sonHata;
  for (const y of liste) {
    for (let tur = 0; tur < 2; tur++) {
      if (kalan(bitis) < 1500) break;
      try {
        await yontemler[y](mesaj, bitis);
        return y;
      } catch (h) {
        sonHata = h;
        const kod = String(h.code || h.responseCode || '').slice(0, 30);
        console.error(`E-posta (${y}) başarısız [${kod}]:`, sirTemizle(h.message).slice(0, 300));
        const gecici = GECICI.test(`${h.code || ''} ${h.responseCode || ''} ${h.message || ''}`);
        if (!(gecici && tur === 0 && kalan(bitis) > 4000)) { denemeler.push({ yontem: y, kod, neden: hataAcikla(h, y) }); break; }
        await new Promise((r) => setTimeout(r, 400));
      }
    }
  }
  const h = sonHata || new Error('E-posta gönderilemedi (süre doldu)');
  if (!sonHata) { h.code = 'ETIMEDOUT'; h.sureDoldu = true; }
  h.denemeler = denemeler.length ? denemeler : [{ yontem: liste[0], kod: String(h.code || ''), neden: hataAcikla(h, liste[0]) }];
  throw h;
}

/** Teknik hatayı yöneticinin anlayacağı sade Türkçeye çevirir (sır içermez). */
export function hataAcikla(h, yontem = '') {
  const m = `${h?.code || ''} ${h?.responseCode || ''} ${h?.command || ''} ${h?.message || ''}`;
  if (h?.code === 'AYARSIZ') {
    return 'E-posta ayarı yok: MAIL_USER / MAIL_PASS tanımlı değil. Yerelde frontend\\.env dosyasına ekleyip "netlify dev"i yeniden başlat; canlıda Netlify > Site configuration > Environment variables bölümüne ekle.';
  }
  if (/Daily user sending quota|5\.4\.5|sending limit|quota exceeded/i.test(m)) {
    return 'Gmail günlük gönderim sınırı (yaklaşık 500 e-posta) aşıldı. Kayıtlar duruyor; yarın "Yeniden dene" ile gönderilir.';
  }
  if (/EAUTH|\b535\b|\b534\b|Username and Password not accepted|Invalid login|Application-specific password|BadCredentials/i.test(m) && yontem !== 'resend') {
    return yontem === 'gmail'
      ? 'Gmail kullanıcı adı / uygulama şifresi hatalı veya hesapta 2 adımlı doğrulama kapalı. MAIL_USER tam Gmail adresi (ör. infsmvu@gmail.com), MAIL_PASS ise myaccount.google.com/apppasswords sayfasından alınan 16 haneli uygulama şifresi olmalı (normal Gmail şifresi ÇALIŞMAZ).'
      : 'SMTP sunucusu kullanıcı adı/şifreyi kabul etmedi (SMTP_USER / SMTP_PASS).';
  }
  if (/RESEND_401|RESEND_403|Resend 40[13]/i.test(m)) return 'Resend API anahtarı geçersiz ya da yetkisiz (RESEND_API_KEY).';
  if (/RESEND_422|Resend 422|domain|not verified/i.test(m) && yontem === 'resend') return 'Resend: gönderen adres/alan adı doğrulanmamış (MAIL_FROM). Resend panelinde alan adını doğrula.';
  if (/ENOTFOUND|EAI_AGAIN|getaddrinfo/i.test(m)) return 'Posta sunucusunun adresi bulunamadı (DNS / internet bağlantısı yok). İnterneti kontrol edip biraz sonra yeniden dene.';
  if (/ETIMEDOUT|ETIMEOUT|ESOCKET|ECONNECTION|ECONNRESET|ECONNREFUSED|timeout|zaman aşımı/i.test(m)) {
    return 'Posta sunucusuna bağlanılamadı (bağlantı / zaman aşımı). İnternet bağlantısını, güvenlik duvarını ya da antivirüsün 465/587 portlarını engelleyip engellemediğini kontrol et; biraz sonra yeniden dene.';
  }
  if (/EENVELOPE|\b55[0-3]\b|recipient|Recipient/i.test(m)) return 'Alıcı adresi reddedildi. FEEDBACK_NOTIFY_EMAIL değerini kontrol et (boşsa infsmvu@gmail.com kullanılır).';
  if (/EMESSAGE|message size|too large/i.test(m)) return 'E-posta çok büyük olduğu için reddedildi.';
  return `E-posta gönderilemedi (${yontem || 'bilinmeyen yöntem'}): ${sirTemizle(String(h?.message || 'bilinmeyen hata')).slice(0, 160)}`;
}

/* ---------------- Ortak marka şablonu (OTP + bildirim e-postaları; TR/EN/AR) ---------------- */
export const EPOSTA_METIN = {
  tr: { okul: 'FATİH SULTAN MEHMET VAKIF ÜNİVERSİTESİ', ac: 'Siteyi aç', kapat: 'Bu e-postaları sitedeki Ayarlar > Bildirimler bölümünden kapatabilirsin.',
    kodKonu: 'Doğrulama kodunuz: {kod}', kodBaslik: 'Doğrulama kodunuz', kodSure: 'Bu kod 2 dakika geçerlidir. Bu işlemi siz yapmadıysanız bu e-postayı yok sayın.',
    kodMetin: 'FSMVÜ Sosyal Ağ doğrulama kodunuz: {kod} (2 dakika geçerlidir)', yeni: 'Yeni bildirim' },
  en: { okul: 'FATİH SULTAN MEHMET VAKIF UNIVERSITY', ac: 'Open the site', kapat: 'You can turn these e-mails off in Settings > Notifications on the site.',
    kodKonu: 'Your verification code: {kod}', kodBaslik: 'Your verification code', kodSure: 'This code is valid for 2 minutes. If you did not request it, please ignore this e-mail.',
    kodMetin: 'Your FSMVÜ Sosyal Ağ verification code: {kod} (valid for 2 minutes)', yeni: 'New notification' },
  ar: { okul: 'جامعة فاتح سلطان محمد الوقفية', ac: 'افتح الموقع', kapat: 'يمكنك إيقاف هذه الرسائل من الإعدادات > الإشعارات في الموقع.',
    kodKonu: 'رمز التحقق الخاص بك: {kod}', kodBaslik: 'رمز التحقق الخاص بك', kodSure: 'هذا الرمز صالح لمدة دقيقتين. إن لم تطلبه فتجاهل هذه الرسالة.',
    kodMetin: 'رمز التحقق في FSMVÜ Sosyal Ağ: {kod} (صالح لمدة دقيقتين)', yeni: 'إشعار جديد' },
};
export const dilSec = (d) => (d === 'en' || d === 'ar' ? d : 'tr');
export const metin = (dil, k, vars = {}) => String(EPOSTA_METIN[dilSec(dil)][k] || EPOSTA_METIN.tr[k] || '').replace(/\{(\w+)\}/g, (_, x) => vars[x] ?? '');

/** Lacivert + altın başlıklı marka çerçevesi. `icerik` HTML (çağıran kaçışlar). Arapçada dir="rtl". */
export function markaSablonu(icerik, dil = 'tr') {
  const d = dilSec(dil);
  const yon = d === 'ar' ? 'rtl' : 'ltr';
  return `<div dir="${yon}" lang="${d}" style="font-family:Segoe UI,Arial,sans-serif;max-width:560px;margin:auto;background:#ffffff">
<div style="background:#0f1b33;color:#f3d58a;padding:16px 20px;border-radius:14px 14px 0 0">
<div style="font-weight:800;letter-spacing:.04em;font-size:14px">${metin(d, 'okul')}</div>
<div style="font-size:12px;letter-spacing:.18em;color:#e9e2cf;margin-top:3px" dir="ltr">FSMVÜ SOSYAL AĞ · 1471</div></div>
<div style="padding:22px 20px;border:1px solid #e3e8f2;border-top:0;border-radius:0 0 14px 14px;color:#1c2740">${icerik}</div></div>`;
}
