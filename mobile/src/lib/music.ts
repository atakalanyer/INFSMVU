import { API_URL } from './config';

/** Same rules as the web app's utils/music.js: real songs from the iTunes Search API, only official 30 s previews. */
export type Music = { title: string; artist: string; preview: string; artwork: string };
export type MusicTrack = Music & { id: string };

const OK_URL = /^https:\/\/[a-z0-9-]+(\.[a-z0-9-]+)*\.(itunes\.apple\.com|mzstatic\.com|apple\.com)\//i;
const bigger = (u: string) => (u ? u.replace(/\/\d+x\d+(bb)?\.(jpg|png)/i, '/300x300bb.$2') : '');

export function toTrack(r: any): MusicTrack | null {
  if (!r || !r.previewUrl || !OK_URL.test(r.previewUrl)) return null;
  const artwork = bigger(r.artworkUrl100 || r.artworkUrl60 || '');
  return {
    id: String(r.trackId || r.previewUrl), title: String(r.trackName || 'Şarkı').slice(0, 120), artist: String(r.artistName || '').slice(0, 120),
    artwork: OK_URL.test(artwork) ? artwork : '', preview: r.previewUrl,
  };
}
const cache = new Map<string, MusicTrack[]>();
export async function searchMusic(query: string): Promise<MusicTrack[]> {
  const q = query.trim();
  if (q.length < 2) return [];
  if (cache.has(q)) return cache.get(q)!;
  let rows: any[];
  try {
    const r = await fetch(`https://itunes.apple.com/search?term=${encodeURIComponent(q)}&media=music&entity=song&limit=12&country=TR&lang=tr_tr`);
    if (!r.ok) throw new Error('itunes');
    rows = (await r.json()).results || [];
  } catch {
    try {
      const r = await fetch(`${API_URL}/api/muzik-ara?q=${encodeURIComponent(q)}`);
      if (!r.ok) throw new Error('server');
      rows = (await r.json()).results || [];
    } catch { throw new Error('Şarkı servisine ulaşılamadı. Bağlantını kontrol edip tekrar dene.'); }
  }
  const out = rows.map(toTrack).filter(Boolean) as MusicTrack[];
  cache.set(q, out);
  return out;
}

/** Database JSON (posts.music / stories.music) -> safe object or null. Mirrors web cleanMusic. */
export function cleanMusic(m: any): { title: string; artist: string; preview_url: string; artwork_url: string } | null {
  if (!m || typeof m !== 'object') return null;
  const preview = typeof m.preview === 'string' ? m.preview : m.preview_url;
  if (!preview || !OK_URL.test(preview)) return null;
  const artwork = typeof m.artwork === 'string' ? m.artwork : m.artwork_url || '';
  return { title: String(m.title || 'Şarkı').slice(0, 120), artist: String(m.artist || '').slice(0, 120), preview_url: preview, artwork_url: artwork && OK_URL.test(artwork) ? artwork : '' };
}
export function fromRow(m: any): Music | null {
  const c = cleanMusic(m);
  return c ? { title: c.title, artist: c.artist, preview: c.preview_url, artwork: c.artwork_url } : null;
}
export const toRow = cleanMusic;

