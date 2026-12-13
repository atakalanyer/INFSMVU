import {
  yanit, ayarEksikMi, adminIstemci, govdeOku, temizEposta, PAROLA_KURALI, PAROLA_MESAJI,
} from './_supabase.mjs';
import { kodDogrulaSinirli, koduTuket } from './_guvenlik.mjs';

// Doğrulama kodu doğruysa yeni parolayı kaydeder.
export const handler = async (event) => {
  if (event.httpMethod !== 'POST') return yanit(405, { mesaj: 'Yalnızca POST.' });
  if (ayarEksikMi()) return yanit(503, { mesaj: 'Sunucu ayarı eksik.' });
  const govde = govdeOku(event);
  if (!govde) return yanit(400, { mesaj: 'İstek hatalı.' });

  const email = temizEposta(govde.email);
  if (!PAROLA_KURALI(String(govde.password || ''))) return yanit(400, { mesaj: PAROLA_MESAJI });
  const kod = await kodDogrulaSinirli(govde.otp_token, email, govde.code);
  if (!kod.ok) return yanit(kod.durum || 400, { mesaj: kod.mesaj });

  const admin = adminIstemci();
  const { data: profil } = await admin.from('profiles').select('id').eq('email', email).maybeSingle();
  if (!profil) return yanit(404, { mesaj: 'Bu e-posta ile kayıtlı hesap bulunamadı.' });

  const { error } = await admin.auth.admin.updateUserById(profil.id, { password: String(govde.password) });
  if (error) return yanit(500, { mesaj: 'Parola güncellenemedi.' });
  await koduTuket(kod.anahtar); // aynı kod tekrar kullanılamaz
  return yanit(200, { mesaj: 'Parolanız güncellendi.' });
};
