import { adminIstemci, ayarEksikMi } from './_supabase.mjs';

// Paylaşım önizlemesi: /paylas/kulup/<id> | /paylas/etkinlik/<id> | /paylas/proje/<id>
// WhatsApp/Telegram/X gibi uygulamalar başlık + açıklama gösterir; kişi tıklayınca siteye yönlenir.
const esc = (t) => String(t || '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));

export const handler = async (event) => {
  const m = /\/paylas\/(kulup|etkinlik|proje)\/([0-9a-f-]{36})/i.exec(event.path || '');
  const site = process.env.URL || 'https://infsmvu-proje.netlify.app';
  let baslik = 'FSMVÜ Sosyal Ağ';
  let aciklama = 'Fatih Sultan Mehmet Vakıf Üniversitesi proje ve takım arkadaşı bulma ağı.';
  let hedef = '/';
  if (m && !ayarEksikMi()) {
    const [tur, id] = [m[1].toLowerCase(), m[2]];
    const admin = adminIstemci();
    try {
      if (tur === 'kulup') {
        const { data } = await admin.from('clubs').select('name,tagline').eq('id', id).maybeSingle();
        if (data) { baslik = `${data.name} · FSMVÜ Kulüpleri`; aciklama = data.tagline || aciklama; hedef = `/kulup/${id}`; }
      } else if (tur === 'etkinlik') {
        const { data } = await admin.from('events').select('title,event_date,campus').eq('id', id).maybeSingle();
        if (data) { baslik = data.title; aciklama = `${data.event_date} · ${data.campus || 'FSMVÜ'} — Etkinliğe sosyal ağdan kayıt ol.`; hedef = `/etkinlikler?etkinlik=${id}`; }
      } else {
        const { data } = await admin.from('projects').select('title,description').eq('id', id).maybeSingle();
        if (data) { baslik = data.title; aciklama = String(data.description || '').slice(0, 160); hedef = `/proje/${id}`; }
      }
    } catch { /* varsayılan metin */ }
  }
  const url = site + hedef;
  const html = `<!doctype html><html lang="tr"><head><meta charset="utf-8"><title>${esc(baslik)}</title>
<meta property="og:type" content="website"><meta property="og:site_name" content="FSMVÜ Sosyal Ağ">
<meta property="og:title" content="${esc(baslik)}"><meta property="og:description" content="${esc(aciklama)}">
<meta property="og:url" content="${esc(url)}"><meta property="og:image" content="${site}/icon-512.png">
<meta name="twitter:card" content="summary"><meta name="description" content="${esc(aciklama)}">
<meta http-equiv="refresh" content="0;url=${esc(url)}"></head><body><a href="${esc(url)}">${esc(baslik)}</a>
<script>location.replace(${JSON.stringify(url)})</script></body></html>`;
  return { statusCode: 200, headers: { 'Content-Type': 'text/html; charset=utf-8', 'Cache-Control': 'public, max-age=300' }, body: html };
};
