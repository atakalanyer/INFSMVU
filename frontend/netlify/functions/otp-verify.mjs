import { yanit, ayarEksikMi } from './_supabase.mjs';
import { kodDogrulaSinirli } from './_guvenlik.mjs';

export const handler = async (event) => {
  if (event.httpMethod !== 'POST') return yanit(405, { mesaj: 'Yalnızca POST.' });
  if (ayarEksikMi()) return yanit(503, { mesaj: 'Sunucu ayarı eksik.' });

  let govde = {};
  try {
    govde = JSON.parse(event.body || '{}');
  } catch {
    return yanit(400, { mesaj: 'İstek hatalı.' });
  }

  const email = String(govde.email || '').trim().toLowerCase();
  // 5 yanlış denemeden sonra kod geçersiz olur (ek-12)
  const sonuc = await kodDogrulaSinirli(govde.otp_token, email, govde.code);
  if (!sonuc.ok) return yanit(sonuc.durum || 400, { mesaj: sonuc.mesaj });
  return yanit(200, { mesaj: 'Kod doğrulandı.' });
};
