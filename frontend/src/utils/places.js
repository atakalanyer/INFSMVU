/**
 * Yer adı bulma (hikâye "Konum" çıkartması) — OpenStreetMap Nominatim.
 *  - Kullanım kuralı: en fazla 1 istek/sn (sıraya alınır), sonuçlar kısa süre önbellekte tutulur.
 *    Tarayıcı User-Agent başlığını değiştirmeye izin vermez; site adresi Referer ile gider (Referrer-Policy: strict-origin-when-cross-origin).
 *  - GİZLİLİK: koordinatlar yalnız yer adını bulmak için bu isteklere eklenir; hiçbir yerde saklanmaz, veritabanına gitmez.
 *    Uygulamaya yalnız yer adı metinleri döner.
 */
import { cleanPlace } from '../components/story/storyFx';

const BASE = 'https://nominatim.openstreetmap.org';
const GAP = 1100; // ms — 1 istek/sn sınırına güvenli pay
const TTL = 10 * 60 * 1000;
const cache = new Map();
let last = 0;
let chain = Promise.resolve();

const wait = (ms) => new Promise((r) => { setTimeout(r, ms); });

/** İstekleri sıraya koyar: ikisi arasında en az GAP ms. */
function queued(url, signal) {
  const hit = cache.get(url);
  if (hit && Date.now() - hit.t < TTL) return Promise.resolve(hit.v);
  const run = chain.then(async () => {
    if (signal?.aborted) throw new DOMException('aborted', 'AbortError');
    const left = last + GAP - Date.now();
    if (left > 0) await wait(left);
    if (signal?.aborted) throw new DOMException('aborted', 'AbortError');
    last = Date.now();
    const res = await fetch(url, { signal, headers: { Accept: 'application/json' }, referrerPolicy: 'strict-origin-when-cross-origin' });
    if (!res.ok) throw new Error(`http ${res.status}`);
    const v = await res.json();
    cache.set(url, { t: Date.now(), v });
    return v;
  });
  chain = run.catch(() => {});
  return run;
}

const pick = (a, keys) => keys.map((k) => a?.[k]).find((v) => v && String(v).trim());

/** Konumdan öneriler: yakın mekân, mahalle, ilçe + il, il, ülke (yalnız adlar). */
export async function reversePlaces(lat, lon, lang, signal) {
  const la = Number(lat).toFixed(5); const lo = Number(lon).toFixed(5);
  const url = `${BASE}/reverse?format=jsonv2&addressdetails=1&zoom=18&lat=${la}&lon=${lo}&accept-language=${encodeURIComponent(lang || 'tr')}`;
  const r = await queued(url, signal);
  const a = r?.address || {};
  const city = pick(a, ['city', 'province', 'state', 'town', 'municipality']);
  const district = pick(a, ['city_district', 'district', 'town', 'county', 'municipality']);
  const hood = pick(a, ['neighbourhood', 'quarter', 'suburb', 'village', 'hamlet']);
  const poi = r?.name && String(r.name).trim();
  const list = [
    poi && { name: poi, sub: [district, city].filter(Boolean).join(', ') },
    hood && { name: [hood, district && district !== hood ? district : null].filter(Boolean).join(', '), sub: city || '' },
    district && city && district !== city && { name: `${district}, ${city}`, sub: a.country || '' },
    city && { name: city, sub: a.country || '' },
    a.country && { name: a.country, sub: '' },
  ].filter(Boolean);
  return dedupe(list);
}

/** Yazarak arama; konum biliniyorsa yakın sonuçlar öne çıkar. */
export async function searchPlaces(q, lang, near, signal) {
  const term = String(q || '').trim().slice(0, 80);
  if (term.length < 2) return [];
  let url = `${BASE}/search?format=jsonv2&addressdetails=1&limit=10&q=${encodeURIComponent(term)}&accept-language=${encodeURIComponent(lang || 'tr')}`;
  if (near) {
    const d = 0.25;
    url += `&viewbox=${(near.lon - d).toFixed(3)},${(near.lat + d).toFixed(3)},${(near.lon + d).toFixed(3)},${(near.lat - d).toFixed(3)}`;
  }
  const rows = await queued(url, signal);
  return dedupe((Array.isArray(rows) ? rows : []).map((r) => {
    const parts = String(r.display_name || '').split(',').map((x) => x.trim()).filter(Boolean);
    const name = (r.name && String(r.name).trim()) || parts[0] || '';
    const a = r.address || {};
    const sub = [pick(a, ['city_district', 'district', 'town', 'county']), pick(a, ['city', 'province', 'state']), a.country].filter((x) => x && x !== name).slice(0, 2).join(', ');
    return { name, sub };
  }));
}

function dedupe(list) {
  const seen = new Set();
  return list.map((p) => ({ name: cleanPlace(p.name), sub: cleanPlace(p.sub) })).filter((p) => {
    const k = p.name.toLocaleLowerCase();
    if (!p.name || seen.has(k)) return false;
    seen.add(k);
    return true;
  });
}

/** Cihaz konumu (izin ister). Hata kodu: 'unsupported' | 'denied' | 'unavailable' | 'timeout'. */
export function currentPosition() {
  return new Promise((resolve, reject) => {
    try {
      if (typeof window === 'undefined' || !window.isSecureContext || !navigator.geolocation) { reject(Object.assign(new Error('unsupported'), { code: 'unsupported' })); return; }
      let done = false;
      // Bazı tarayıcılar izin penceresinde zaman aşımını saymaz: ek güvenlik süresi
      const guard = setTimeout(() => { if (!done) { done = true; reject(Object.assign(new Error('timeout'), { code: 'timeout' })); } }, 12000);
      navigator.geolocation.getCurrentPosition(
        (p) => { if (done) return; done = true; clearTimeout(guard); resolve({ lat: p.coords.latitude, lon: p.coords.longitude }); },
        (e) => {
          if (done) return; done = true; clearTimeout(guard);
          const code = e?.code === 1 ? 'denied' : e?.code === 3 ? 'timeout' : 'unavailable';
          reject(Object.assign(new Error(code), { code }));
        },
        { enableHighAccuracy: true, timeout: 8000, maximumAge: 60000 },
      );
    } catch { reject(Object.assign(new Error('unsupported'), { code: 'unsupported' })); }
  });
}
