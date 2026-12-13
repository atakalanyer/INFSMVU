import { yanit, ayarEksikMi, govdeOku, temizEposta, parolaIleGiris, adminIstemci, rolKontrol, oturumuIptalEt } from './_supabase.mjs';
import { istemciIp, girisBekleme, girisKaydet, beklemeMesaji } from './_guvenlik.mjs';

// Giriş: e-posta + parola doğruysa oturum jetonlarını verir (doğrulama kodu istenmez).
export const handler = async (event) => {
  if (event.httpMethod !== 'POST') return yanit(405, { mesaj: 'Yalnızca POST.' });
  if (ayarEksikMi()) return yanit(503, { mesaj: 'Sunucu ayarı eksik.' });
  const govde = govdeOku(event);
  if (!govde) return yanit(400, { mesaj: 'İstek hatalı.' });

  // Deneme sınırı: aynı e-posta 15 dk'da 5, aynı IP 15 dk'da 30 başarısız deneme (ek-12)
  const email = temizEposta(govde.email);
  const ip = istemciIp(event);
  const bekle = await girisBekleme(email, ip);
  if (bekle > 0) return yanit(429, { mesaj: beklemeMesaji(bekle) });

  const oturum = await parolaIleGiris(email, String(govde.password || ''));
  await girisKaydet(email, ip, Boolean(oturum));
  if (!oturum) return yanit(401, { mesaj: 'E-posta veya parola hatalı.' });

  // Seçilen rol gerçek rolle (sunucuda) uyuşmalı; uyuşmazsa oturum geri alınır, giriş reddedilir.
  const admin0 = adminIstemci();
  const rk = await rolKontrol(admin0, oturum.user_id, govde.role);
  if (!rk.ok) {
    await oturumuIptalEt(admin0, oturum.access_token);
    return yanit(rk.durum, { mesaj: rk.mesaj, kod: rk.kod });
  }

  // Giriş kaydı (yönetim paneli için). Başarısız olsa bile girişi engellemez.
  try {
    const admin = adminIstemci();
    const { data: kisi } = await admin.auth.getUser(oturum.access_token);
    await admin.from('giris_kayitlari').insert({
      user_id: kisi?.user?.id || null,
      email: temizEposta(govde.email),
      user_agent: String(event.headers?.['user-agent'] || '').slice(0, 200),
    });
  } catch (h) {
    console.error('Giriş kaydı yazılamadı:', h.message);
  }
  return yanit(200, { access_token: oturum.access_token, refresh_token: oturum.refresh_token });
};
