const crypto = require('crypto');
const nodemailer = require('nodemailer');

const KOD_UZUNLUGU = 6;
const GECERLILIK_MS = 120 * 1000; // 2 dakika
const TEKRAR_BEKLEME_MS = 45 * 1000; // yeniden göndermek için bekleme
const MAKS_DENEME = 5;

// email -> { hash, bitis, deneme, sonGonderim }
const bekleyenKodlar = new Map();

let tasiyici = null;

function tasiyiciGetir() {
  if (tasiyici) return tasiyici;
  const { MAIL_USER, MAIL_PASS } = process.env;
  if (!MAIL_USER || !MAIL_PASS) return null;

  tasiyici = nodemailer.createTransport({
    service: 'gmail',
    auth: { user: MAIL_USER, pass: MAIL_PASS }
  });
  return tasiyici;
}

function hashle(email, kod) {
  return crypto.createHash('sha256').update(email + ':' + kod + ':' + process.env.JWT_SECRET).digest('hex');
}

function kodUret() {
  return String(crypto.randomInt(10 ** (KOD_UZUNLUGU - 1), 10 ** KOD_UZUNLUGU));
}

function mailHtml(kod) {
  return `
  <div style="font-family:Arial,sans-serif;max-width:420px;margin:auto;padding:24px;border:1px solid #e5e7eb;border-radius:12px">
    <h2 style="margin:0 0 8px;color:#1f2a5a">FSMVÜ Proje Ağı</h2>
    <p style="color:#374151">Giriş doğrulama kodunuz:</p>
    <p style="font-size:34px;letter-spacing:8px;font-weight:bold;color:#1f2a5a;margin:16px 0">${kod}</p>
    <p style="color:#6b7280;font-size:13px">Bu kod 2 dakika geçerlidir. Bu işlemi siz yapmadıysanız bu e-postayı yok sayın.</p>
  </div>`;
}

async function kodGonder(email) {
  const simdi = Date.now();
  const onceki = bekleyenKodlar.get(email);

  if (onceki && simdi - onceki.sonGonderim < TEKRAR_BEKLEME_MS) {
    const kalan = Math.ceil((TEKRAR_BEKLEME_MS - (simdi - onceki.sonGonderim)) / 1000);
    const hata = new Error(`Yeni kod için ${kalan} saniye bekleyin.`);
    hata.status = 429;
    throw hata;
  }

  const kod = kodUret();
  const posta = tasiyiciGetir();

  if (!posta) {
    // MAIL_USER / MAIL_PASS tanımlı değilse gerçek mail gönderilemez; sadece geliştirme için konsola yazılır.
    console.warn('[OTP] MAIL_USER/MAIL_PASS tanımlı değil, mail GÖNDERİLMEDİ. Kod (' + email + '): ' + kod);
    const hata = new Error('E-posta servisi ayarlanmamış. Sunucudaki .env dosyasına MAIL_USER ve MAIL_PASS ekleyin.');
    hata.status = 503;
    throw hata;
  }

  await posta.sendMail({
    from: `"FSMVÜ Proje Ağı" <${process.env.MAIL_USER}>`,
    to: email,
    subject: `Doğrulama kodunuz: ${kod}`,
    text: `FSMVÜ Proje Ağı doğrulama kodunuz: ${kod} (2 dakika geçerlidir)`,
    html: mailHtml(kod)
  });

  bekleyenKodlar.set(email, {
    hash: hashle(email, kod),
    bitis: simdi + GECERLILIK_MS,
    deneme: 0,
    sonGonderim: simdi
  });
}

function kodDogrula(email, kod) {
  const kayit = bekleyenKodlar.get(email);
  if (!kayit) return { ok: false, mesaj: 'Bu e-posta için gönderilmiş bir kod yok. Yeni kod isteyin.' };

  if (Date.now() > kayit.bitis) {
    bekleyenKodlar.delete(email);
    return { ok: false, mesaj: 'Kodun süresi doldu. Yeni bir kod isteyin.' };
  }

  if (kayit.deneme >= MAKS_DENEME) {
    bekleyenKodlar.delete(email);
    return { ok: false, mesaj: 'Çok fazla hatalı deneme. Yeni bir kod isteyin.' };
  }

  kayit.deneme += 1;

  const dogru = crypto.timingSafeEqual(
    Buffer.from(hashle(email, String(kod || ''))),
    Buffer.from(kayit.hash)
  );

  if (!dogru) return { ok: false, mesaj: 'Doğrulama kodu hatalı. Lütfen tekrar deneyin.' };

  bekleyenKodlar.delete(email);
  return { ok: true };
}

// Süresi dolan kayıtları temizle
setInterval(() => {
  const simdi = Date.now();
  for (const [email, kayit] of bekleyenKodlar) {
    if (simdi > kayit.bitis + 60 * 1000) bekleyenKodlar.delete(email);
  }
}, 60 * 1000).unref();

module.exports = { kodGonder, kodDogrula };
