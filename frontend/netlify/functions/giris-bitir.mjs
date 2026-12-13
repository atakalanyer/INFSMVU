import { yanit, ayarEksikMi, govdeOku, temizEposta, parolaIleGiris, adminIstemci, rolKontrol, oturumuIptalEt } from './_supabase.mjs';
import { kodDogrulaSinirli, koduTuket, istemciIp, girisBekleme, girisKaydet, beklemeMesaji } from './_guvenlik.mjs';

// 2. adım: doğrulama kodu doğruysa oturum jetonlarını verir.
export const handler = async (event) => {
  if (event.httpMethod !== 'POST') return yanit(405, { mesaj: 'Yalnızca POST.' });
  if (ayarEksikMi()) return yanit(503, { mesaj: 'Sunucu ayarı eksik.' });
  const govde = govdeOku(event);
  if (!govde) return yanit(400, { mesaj: 'İstek hatalı.' });

  const email = temizEposta(govde.email);
  const ip = istemciIp(event);
  const bekle = await girisBekleme(email, ip);
  if (bekle > 0) return yanit(429, { mesaj: beklemeMesaji(bekle) });

  const kod = await kodDogrulaSinirli(govde.otp_token, email, govde.code);
  if (!kod.ok) return yanit(kod.durum || 400, { mesaj: kod.mesaj });

  const oturum = await parolaIleGiris(email, String(govde.password || ''));
  await girisKaydet(email, ip, Boolean(oturum));
  if (!oturum) return yanit(401, { mesaj: 'E-posta veya parola hatalı.' });

  // Seçilen rol gerçek rolle (sunucuda) uyuşmalı; uyuşmazsa oturum geri alınır.
  const admin0 = adminIstemci();
  const rk = await rolKontrol(admin0, oturum.user_id, govde.role);
  if (!rk.ok) {
    await oturumuIptalEt(admin0, oturum.access_token);
    return yanit(rk.durum, { mesaj: rk.mesaj, kod: rk.kod });
  }
  await koduTuket(kod.anahtar);

  // Giriş kaydı (yönetim paneli için). Başarısız olsa bile girişi engellemez.
  try {
    const admin = adminIstemci();
    const { data: kisi } = await admin.auth.getUser(oturum.access_token);
    await admin.from('giris_kayitlari').insert({
      user_id: kisi?.user?.id || null,
      email,
      user_agent: String(event.headers?.['user-agent'] || '').slice(0, 200),
    });
  } catch (h) {
    console.error('Giriş kaydı yazılamadı:', h.message);
  }
  return yanit(200, { access_token: oturum.access_token, refresh_token: oturum.refresh_token });
};
