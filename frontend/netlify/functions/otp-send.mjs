import crypto from 'node:crypto';
import { epostaGonder, postaYapilandirildiMi, markaSablonu, metin, dilSec } from './_posta.mjs';
import { yanit, epostaIzinliMi, jetonUret, gizliAnahtar, GECERLILIK_SANIYE } from './_otp-ortak.mjs';

export const handler = async (event) => {
  if (event.httpMethod !== 'POST') return yanit(405, { mesaj: 'Yalnızca POST.' });

  if (!postaYapilandirildiMi() || !gizliAnahtar()) {
    return yanit(503, { mesaj: 'E-posta servisi ayarlanmamış (Netlify ortam değişkenleri eksik).' });
  }

  let govde = {};
  try {
    govde = JSON.parse(event.body || '{}');
  } catch {
    return yanit(400, { mesaj: 'İstek hatalı.' });
  }

  const email = String(govde.email || '').trim().toLowerCase();
  if (!epostaIzinliMi(email)) {
    return yanit(400, { mesaj: 'Yalnızca okul e-postasına (@stu.fsm.edu.tr) kod gönderilir.' });
  }

  const kod = String(crypto.randomInt(100000, 1000000));

  // E-posta dili: istemcinin seçili arayüz dili (x-dil başlığı ya da gövdedeki "dil")
  const dil = dilSec(String(govde.dil || event.headers?.['x-dil'] || 'tr'));
  try {
    await epostaGonder({
      to: email,
      subject: metin(dil, 'kodKonu', { kod }),
      text: metin(dil, 'kodMetin', { kod }),
      html: markaSablonu(`<p style="margin:0 0 6px;color:#374151">${metin(dil, 'kodBaslik')}:</p>
<p dir="ltr" style="font-size:34px;letter-spacing:8px;font-weight:bold;color:#0f1b33;margin:16px 0">${kod}</p>
<p style="color:#6b7280;font-size:13px;margin:0">${metin(dil, 'kodSure')}</p>`, dil),
    });
  } catch (hata) {
    console.error('Doğrulama maili gönderilemedi:', hata.message);
    return yanit(502, { mesaj: 'Doğrulama e-postası gönderilemedi. Daha sonra tekrar deneyin.' });
  }

  return yanit(200, {
    mesaj: 'Doğrulama kodu e-posta adresinize gönderildi.',
    gecerlilik_saniye: GECERLILIK_SANIYE,
    otp_token: jetonUret(email, kod),
  });
};
