import { t as tt } from '../i18n';
/**
 * Şarkı arama ve doğrulama. Gerçek şarkılar iTunes Search API'sinden gelir; her şarkının
 * resmî 30 saniyelik önizlemesi (telif hakkına uygun) çalınır.
 */
const ITUNES = 'https://itunes.apple.com/search';
const OK_URL = /^https:\/\/[a-z0-9-]+(\.[a-z0-9-]+)*\.(itunes\.apple\.com|mzstatic\.com|apple\.com)\//i;

const cache = new Map();

const bigger = (u) => (u ? u.replace(/\/\d+x\d+(bb)?\.(jpg|png)/i, '/300x300bb.$2') : '');

/** iTunes sonucunu uygulama biçimine çevirir; çalınabilir önizlemesi yoksa null döner. */
export function toTrack(r) {
  if (!r || !r.previewUrl || !OK_URL.test(r.previewUrl)) return null;
  const artwork = bigger(r.artworkUrl100 || r.artworkUrl60 || '');
  return {
    id: String(r.trackId || r.previewUrl),
    title: String(r.trackName || tt('st.song')).slice(0, 120),
    artist: String(r.artistName || '').slice(0, 120),
    artwork: OK_URL.test(artwork) ? artwork : '',
    preview: r.previewUrl,
  };
}

async function viaItunes(q, signal) {
  const url = `${ITUNES}?term=${encodeURIComponent(q)}&media=music&entity=song&limit=12&country=TR&lang=tr_tr`;
  const res = await fetch(url, { signal });
  if (!res.ok) throw new Error('itunes');
  return (await res.json()).results || [];
}
async function viaServer(q, signal) {
  const res = await fetch(`/api/muzik-ara?q=${encodeURIComponent(q)}`, { signal });
  if (!res.ok) throw new Error('server');
  return (await res.json()).results || [];
}

/** Şarkı ara. Önce doğrudan, olmazsa sunucu fonksiyonu üzerinden dener. */
export async function searchMusic(query, signal) {
  const q = String(query || '').trim();
  if (q.length < 2) return [];
  if (cache.has(q)) return cache.get(q);
  let rows;
  try { rows = await viaItunes(q, signal); }
  catch (e) {
    if (e?.name === 'AbortError') throw e;
    try { rows = await viaServer(q, signal); }
    catch (e2) {
      if (e2?.name === 'AbortError') throw e2;
      throw new Error(tt('music.unreachable'));
    }
  }
  const out = rows.map(toTrack).filter(Boolean);
  cache.set(q, out);
  return out;
}

/** Veritabanına yazılacak/okunan şarkı nesnesini güvenli biçime getirir (geçersizse null). */
export function cleanMusic(m) {
  if (!m || typeof m !== 'object') return null;
  const preview = typeof m.preview === 'string' ? m.preview : m.preview_url;
  if (!preview || !OK_URL.test(preview)) return null;
  const artwork = typeof m.artwork === 'string' ? m.artwork : m.artwork_url || '';
  return {
    title: String(m.title || tt('st.song')).slice(0, 120),
    artist: String(m.artist || '').slice(0, 120),
    preview_url: preview,
    artwork_url: artwork && OK_URL.test(artwork) ? artwork : '',
  };
}

/** Veritabanı satırındaki music → arayüz modeli */
export function fromRow(m) {
  const c = cleanMusic(m);
  return c ? { title: c.title, artist: c.artist, preview: c.preview_url, artwork: c.artwork_url } : null;
}
