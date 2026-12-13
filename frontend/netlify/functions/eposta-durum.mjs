import { yanit } from './_supabase.mjs';

// GÜVENLİK: Bu uç nokta eskiden bir e-postanın kayıtlı olup olmadığını söylüyordu (hesap listeleme riski)
// ve veritabanı hata mesajını dışarı veriyordu. Artık hiçbir bilgi vermez ve veritabanına sormaz.
// Arayüz bu uca sormaz: "hesap var / yok" bilgisi yalnızca e-postaya gelen kodu doğrulayan kişiye,
// kayıt veya parola sıfırlama adımının sonunda söylenir.
export const handler = async (event) => {
  if (event.httpMethod !== 'POST') return yanit(405, { mesaj: 'Yalnızca POST.' });
  return yanit(410, { mesaj: 'Bu işlem artık kullanılmıyor.' });
};
