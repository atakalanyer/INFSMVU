import { yanit, ayarEksikMi, adminIstemci, govdeOku } from './_supabase.mjs';
import { kodDogrulaSinirli, koduTuket } from './_guvenlik.mjs';

const KOVALAR = ['avatars', 'covers', 'media', 'cvs'];

async function klasoruTemizle(admin, kova, klasor) {
  // Alt klasörlere de inmek için basit, sınırlı bir tarama
  const silinecek = [];
  const tara = async (yol, derinlik) => {
    if (derinlik > 3) return;
    const { data } = await admin.storage.from(kova).list(yol, { limit: 1000 });
    for (const o of data || []) {
      if (o.id) silinecek.push(`${yol}/${o.name}`);
      else await tara(`${yol}/${o.name}`, derinlik + 1);
    }
  };
  await tara(klasor, 0);
  for (let i = 0; i < silinecek.length; i += 100) {
    await admin.storage.from(kova).remove(silinecek.slice(i, i + 100));
  }
}

// Oturum açmış kullanıcı + e-postasına gelen kod doğruysa hesabı ve TÜM verilerini kalıcı siler.
export const handler = async (event) => {
  if (event.httpMethod !== 'POST') return yanit(405, { mesaj: 'Yalnızca POST.' });
  if (ayarEksikMi()) return yanit(503, { mesaj: 'Sunucu ayarı eksik.' });
  const govde = govdeOku(event);
  if (!govde) return yanit(400, { mesaj: 'İstek hatalı.' });

  const yetki = String(event.headers.authorization || event.headers.Authorization || '');
  const jeton = yetki.replace(/^Bearer\s+/i, '');
  if (!jeton) return yanit(401, { mesaj: 'Oturum gerekli.' });

  const admin = adminIstemci();
  const { data: kisi, error } = await admin.auth.getUser(jeton);
  if (error || !kisi?.user) return yanit(401, { mesaj: 'Oturum geçersiz. Yeniden giriş yapın.' });

  const email = String(kisi.user.email || '').toLowerCase();
  const kod = await kodDogrulaSinirli(govde.otp_token, email, govde.code);
  if (!kod.ok) return yanit(kod.durum || 400, { mesaj: kod.mesaj });
  await koduTuket(kod.anahtar);

  const id = kisi.user.id;
  for (const kova of KOVALAR) {
    try {
      await klasoruTemizle(admin, kova, id);
    } catch (e) {
      console.error('Dosya temizliği', kova, e.message);
    }
  }
  const { error: silHata } = await admin.auth.admin.deleteUser(id);
  if (silHata) return yanit(500, { mesaj: 'Hesap silinemedi. Lütfen tekrar deneyin.' });
  return yanit(200, { mesaj: 'Hesabınız ve verileriniz silindi.' });
};
