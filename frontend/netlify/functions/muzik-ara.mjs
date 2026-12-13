import { yanit } from './_otp-ortak.mjs';

// Şarkı arama (iTunes Search API). Tarayıcı doğrudan erişemezse (CORS/ağ) yedek olarak kullanılır.
// Yalnızca kısa (30 sn) önizlemeleri ve kapak görsellerini döndürür.
export const handler = async (event) => {
  if (event.httpMethod !== 'GET') return yanit(405, { mesaj: 'Yalnızca GET.' });
  const q = String(event.queryStringParameters?.q || '').trim().slice(0, 80);
  if (q.length < 2) return yanit(400, { mesaj: 'En az 2 karakter yaz.' });
  try {
    const url = `https://itunes.apple.com/search?term=${encodeURIComponent(q)}&media=music&entity=song&limit=12&country=TR&lang=tr_tr`;
    const r = await fetch(url, { signal: AbortSignal.timeout(8000) });
    if (!r.ok) return yanit(502, { mesaj: 'Şarkı servisi yanıt vermedi.' });
    const j = await r.json();
    return {
      statusCode: 200,
      headers: { 'Content-Type': 'application/json; charset=utf-8', 'Cache-Control': 'public, max-age=3600' },
      body: JSON.stringify({ results: j.results || [] }),
    };
  } catch {
    return yanit(502, { mesaj: 'Şarkı servisine ulaşılamadı.' });
  }
};
