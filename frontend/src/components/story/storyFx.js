import { t as tt } from '../../i18n';
/** Hikâye efektleri: filtreler, yazı stilleri, renkler, emojiler, çıkartmalar ve güvenli temizleme. */
export const FILTERS = [
  { id: 'none', get label() { return tt('fx.f.none'); }, css: '' },
  { id: 'warm', get label() { return tt('fx.f.warm'); }, css: 'sepia(.32) saturate(1.3) hue-rotate(-8deg) brightness(1.03)' },
  { id: 'cool', get label() { return tt('fx.f.cool'); }, css: 'saturate(1.1) hue-rotate(14deg) brightness(1.03)' },
  { id: 'vivid', get label() { return tt('fx.f.vivid'); }, css: 'saturate(1.6) contrast(1.1)' },
  { id: 'fade', get label() { return tt('fx.f.fade'); }, css: 'contrast(.86) brightness(1.1) saturate(.8)' },
  { id: 'bw', get label() { return tt('fx.f.bw'); }, css: 'grayscale(1) contrast(1.08)' },
  { id: 'dramatic', get label() { return tt('fx.f.dramatic'); }, css: 'contrast(1.35) saturate(1.15) brightness(.92)' },
];
export const filterCss = (id) => FILTERS.find((f) => f.id === id)?.css || '';
export const FILTER_IDS = FILTERS.map((f) => f.id);

export const TEXT_FONTS = [
  { id: 'sans', get label() { return tt('fx.font.sans'); } },
  { id: 'modern', get label() { return tt('fx.font.modern'); } },
  { id: 'bold', get label() { return tt('fx.font.bold'); } },
  { id: 'serif', get label() { return tt('fx.font.serif'); } },
  { id: 'mono', get label() { return tt('fx.font.mono'); } },
  { id: 'hand', get label() { return tt('fx.font.hand'); } },
  { id: 'neon', get label() { return tt('fx.font.neon'); } },
];
export const TEXT_COLORS = ['#ffffff', '#111827', '#f6c95e', '#ff9f1c', '#ff5d73', '#e1306c', '#c77dff', '#4cc9f0', '#3a86ff', '#7bd88f', '#2ec4b6', '#a3162f'];
/** Yazı arka planı: yok / siyah / beyaz / vurgulu (seçili renk zemin olur). */
export const TEXT_BGS = ['none', 'dark', 'light', 'color'];
export const TEXT_ALIGNS = ['center', 'left', 'right'];

/** Renk koyu mu? (vurgulu arka planda yazının siyah mı beyaz mı olacağına karar verir) */
export function isDark(hex) {
  const m = /^#([0-9a-f]{6})$/i.exec(hex || '');
  if (!m) return true;
  const n = parseInt(m[1], 16);
  const r = (n >> 16) & 255; const g = (n >> 8) & 255; const b = n & 255;
  return (0.299 * r + 0.587 * g + 0.114 * b) < 150;
}

/** Yazı (Aa) modu arka planları: CSS ve tuval için aynı renk durakları. */
export const TEXT_BACKDROPS = [
  { id: 'fsm', stops: ['#5c0d1c', '#a3162f', '#e1435f'] },
  { id: 'sunset', stops: ['#f58529', '#dd2a7b', '#8134af'] },
  { id: 'ocean', stops: ['#1d2b64', '#2b5876', '#4e4376'] },
  { id: 'mint', stops: ['#0b7a6f', '#11998e', '#38ef7d'] },
  { id: 'fire', stops: ['#c31432', '#f12711', '#f5af19'] },
  { id: 'berry', stops: ['#4a00e0', '#8e2de2', '#c471ed'] },
  { id: 'night', stops: ['#0f2027', '#203a43', '#2c5364'] },
  { id: 'peach', stops: ['#b24592', '#f15f79', '#ffb88c'] },
  { id: 'black', stops: ['#0b0b0f', '#1c1c24'] },
];
export const backdropCss = (id) => {
  const b = TEXT_BACKDROPS.find((x) => x.id === id) || TEXT_BACKDROPS[0];
  return `linear-gradient(160deg, ${b.stops.join(', ')})`;
};

/** Emoji kataloğu: kategori adı ve arama sözcükleri sözlükte (st.ec.* / st.eck.*). */
export const EMOJI_GROUPS = [
  { id: 'faces', list: ['😀', '😃', '😄', '😁', '😆', '😅', '😂', '🤣', '🥹', '😊', '😇', '🙂', '😉', '😍', '🥰', '😘', '😋', '😜', '🤪', '😎', '🤩', '🥳', '😏', '😌', '😴', '🤔', '🫡', '🤗', '🤭', '😮', '😱', '😳', '🥺', '😢', '😭', '😤', '😡', '🤯', '🥶', '🥵', '🤒', '🤡', '👻', '💀', '🤖', '👽'] },
  { id: 'hearts', list: ['❤️', '🧡', '💛', '💚', '💙', '💜', '🖤', '🤍', '🤎', '💖', '💗', '💓', '💞', '💕', '💘', '💝', '❤️‍🔥', '💔', '💯', '💋'] },
  { id: 'hands', list: ['👍', '👎', '👏', '🙌', '🙏', '🤝', '💪', '✌️', '🤞', '🤟', '🤙', '👌', '👋', '✋', '👉', '👈', '☝️', '👀', '🫶', '✍️'] },
  { id: 'school', list: ['🎓', '📚', '📖', '✏️', '📝', '💻', '🖥️', '📱', '🧠', '🔬', '🧪', '📐', '📊', '🗓️', '⏰', '🏫', '🎒', '💡', '📌', '🧾'] },
  { id: 'fun', list: ['🎉', '🎊', '🎈', '🎁', '🎂', '🏆', '🥇', '🎯', '🎮', '🎲', '🎵', '🎶', '🎤', '🎧', '🎬', '📸', '⚽', '🏀', '🏐', '🎾', '🏃', '🚴', '🏊', '♟️'] },
  { id: 'food', list: ['☕', '🍵', '🧋', '🥤', '🍕', '🍔', '🌯', '🥙', '🍟', '🍩', '🍪', '🍫', '🍦', '🍰', '🍎', '🍉', '🍓', '🥐', '🍜', '🧃'] },
  { id: 'nature', list: ['☀️', '🌙', '⭐', '🌟', '✨', '⚡', '🔥', '🌈', '☁️', '🌧️', '❄️', '🌊', '🌸', '🌻', '🌹', '🍀', '🌿', '🐱', '🐶', '🦋', '🐝', '🌍'] },
  { id: 'symbols', list: ['✅', '❌', '⚠️', '❗', '❓', '💬', '📍', '🔔', '🚀', '⏳', '🕐', '🔗', '🆕', '🔝', '🆒', '🏁', '♻️', '➕', '➡️', '⬆️'] },
];
export const EMOJIS = EMOJI_GROUPS.flatMap((g) => g.list);
/** Konum çıkartması görünümleri (dokununca sırayla değişir). */
export const LOC_VARIANTS = ['white', 'whiteLower', 'color', 'colorLower'];
export const SLIDER_EMOJIS = ['😍', '🔥', '😂', '😮', '👏', '💯', '❤️', '🤩'];

/** Öğe başına boyut aralığı (çerçeve genişliğinin yüzdesi, cqw) ve varsayılanı. */
export const SIZE_RANGE = {
  text: [3, 15], emoji: [8, 40], mention: [3, 10], poll: [2.6, 6], question: [2.6, 6], slider: [2.6, 6],
  countdown: [2.6, 6], clock: [4, 22], location: [3, 10],
};
export const DEF_SIZE = { text: 6.5, emoji: 18, mention: 4.2, poll: 4, question: 4, slider: 4, countdown: 4, clock: 11, location: 4.4 };

/** Veritabanı (ek-33) ile aynı sınırlar. */
export const MAX_OVERLAYS = 20;
export const MAX_DRAW_POINTS = 4000;
export const MAX_STROKES = 300;
export const DRAW_WIDTHS = [0.8, 1.6, 3.2];
export const LIM = { text: 120, q: 80, opt: 25, loc: 60, cd: 40 };
/** Yer adı: HTML/betik karakterleri ve kontrol karakterleri atılır, en fazla 60 karakter. */
export const cleanPlace = (v) => String(v ?? '').replace(/[<>{}\`]/g, '').replace(/[\u0000-\u001f\u007f]/g, ' ').replace(/\s+/g, ' ').trim().slice(0, LIM.loc);

const num = (v, a, b, d) => (Number.isFinite(+v) ? Math.min(b, Math.max(a, +v)) : d);
const str = (v, n) => String(v ?? '').slice(0, n);
const hex = (v, d) => (/^#[0-9a-f]{6}$/i.test(v || '') ? v : d);

function cleanStrokes(raw) {
  if (!Array.isArray(raw)) return [];
  let left = MAX_DRAW_POINTS;
  const out = [];
  for (const s of raw.slice(0, MAX_STROKES)) {
    if (!s || typeof s !== 'object' || !Array.isArray(s.p) || left <= 0) continue;
    const pts = [];
    for (let i = 0; i + 1 < s.p.length && pts.length / 2 < left; i += 2) {
      if (!Number.isFinite(+s.p[i]) || !Number.isFinite(+s.p[i + 1])) continue;
      pts.push(num(s.p[i], 0, 100, 0), num(s.p[i + 1], 0, 100, 0));
    }
    if (!pts.length) continue;
    left -= pts.length / 2;
    const st = { c: hex(s.c, '#ffffff'), w: num(s.w, 0.3, 6, 1.6), e: s.e ? 1 : 0, p: pts };
    if (s.h && !st.e) st.h = 1; // fosforlu kalem (yarı saydam)
    out.push(st);
  }
  return out;
}
export const drawPointCount = (strokes) => (strokes || []).reduce((n, s) => n + s.p.length / 2, 0);

/** Veritabanından gelen öğeleri ekranda güvenle göstermek için temizler. idx = veritabanındaki sıra (anket oyları için). */
export function cleanOverlays(raw) {
  if (!Array.isArray(raw)) return [];
  return raw.slice(0, MAX_OVERLAYS).map((o, i) => {
    if (!o || typeof o !== 'object') return null;
    const base = { id: `o${i}`, idx: i, x: num(o.x, 0, 100, 50), y: num(o.y, 0, 100, 50), rot: Math.round(num(o.rot, -180, 180, 0)) };
    const size = (k) => num(o.size, SIZE_RANGE[k][0], SIZE_RANGE[k][1], DEF_SIZE[k]);
    switch (o.k) {
      case 'text':
        return {
          ...base, k: 'text', text: str(o.text, LIM.text), color: hex(o.color, '#ffffff'),
          bg: TEXT_BGS.includes(o.bg) ? o.bg : 'none',
          font: TEXT_FONTS.some((f) => f.id === o.font) ? o.font : 'sans',
          align: TEXT_ALIGNS.includes(o.align) ? o.align : 'center',
          size: num(o.size, 3, 16, 7),
        };
      case 'emoji': return { ...base, k: 'emoji', e: str(o.e, 16), size: size('emoji') };
      case 'mention':
        return /^[0-9a-f-]{36}$/i.test(o.uid || '') ? { ...base, k: 'mention', uid: o.uid, name: str(o.name, 60), size: size('mention') } : null;
      case 'poll': return { ...base, k: 'poll', q: str(o.q, LIM.q), a: str(o.a, LIM.opt), b: str(o.b, LIM.opt), size: size('poll') };
      case 'question': return { ...base, k: 'question', q: str(o.q, LIM.q), size: size('question') };
      case 'slider': return { ...base, k: 'slider', q: str(o.q, LIM.q), e: str(o.e, 16) || '😍', size: size('slider') };
      case 'countdown': return { ...base, k: 'countdown', q: str(o.q, LIM.cd), at: num(o.at, 0, 4102444800000, 0), size: size('countdown') };
      case 'clock': return { ...base, k: 'clock', t: num(o.t, 0, 4102444800000, 0), v: o.v === 'date' ? 'date' : 'time', size: size('clock') };
      case 'location': { // yalnız yer adı saklanır; enlem/boylam gibi başka alanlar bilerek atılır
        const text = cleanPlace(o.text);
        return { ...base, k: 'location', text, variant: LOC_VARIANTS.includes(o.variant) ? o.variant : 'white', size: size('location') };
      }
      case 'crop': // video yakınlaştırma/kaydırma (görünmez öğe)
        return { ...base, x: 50, y: 50, rot: 0, k: 'crop', z: num(o.z, 0.5, 4, 1), cx: num(o.cx, -150, 150, 0), cy: num(o.cy, -150, 150, 0), r: Math.round(num(o.r, -180, 180, 0)), fit: o.fit === 'cover' ? 'cover' : 'contain' };
      case 'draw': {
        const s = cleanStrokes(o.s);
        return s.length ? { ...base, x: 50, y: 50, rot: 0, k: 'draw', s } : null;
      }
      default: return null;
    }
  }).filter(Boolean);
}

/** Boş kalmış öğe mi? (kaydederken atılır) */
function empty(o) {
  if (o.k === 'text' || o.k === 'location') return !o.text.trim();
  if (o.k === 'poll') return !o.a.trim() || !o.b.trim();
  if (o.k === 'question') return !o.q.trim();
  if (o.k === 'countdown') return !o.q.trim() || !o.at;
  if (o.k === 'draw') return !o.s.length;
  return false;
}

/** Kaydetmeden önce: yerel kimlikleri at, boş öğeleri çıkar, sayıları yuvarla. */
export function packOverlays(list) {
  const r1 = (v) => Math.round(v * 10) / 10;
  return cleanOverlays(list)
    .filter((o) => !empty(o))
    .map(({ id, idx, ...rest }) => { // eslint-disable-line no-unused-vars
      const o = { ...rest, x: r1(rest.x), y: r1(rest.y) };
      if (typeof o.size === 'number') o.size = Math.round(o.size * 100) / 100;
      if (o.k === 'crop') { o.z = Math.round(o.z * 100) / 100; o.cx = r1(o.cx); o.cy = r1(o.cy); delete o.rot; if (!o.r) delete o.r; if (o.fit === 'contain') delete o.fit; }
      if (o.k === 'location' && o.variant === 'white') delete o.variant; // eski biçimle aynı
      if (o.k === 'draw') o.s = o.s.map((s) => ({ ...s, w: Math.round(s.w * 100) / 100, p: s.p.map(r1) }));
      if (o.k === 'text') {
        for (const [k, d] of [['align', 'center']]) if (o[k] === d) delete o[k]; // eski biçimle aynı kalsın
      }
      return o;
    });
}

/** Paylaşmadan önce uygunsuz içerik denetimi için öğelerdeki tüm yazılar. */
export const overlayTexts = (list) => (list || []).flatMap((o) => {
  if (o.k === 'text' || o.k === 'location') return [o.text];
  if (o.k === 'poll') return [o.q, o.a, o.b];
  if (o.k === 'question' || o.k === 'slider' || o.k === 'countdown') return [o.q];
  return [];
}).filter((s) => s && s.trim());

/** Yeni (ek-33 gerektiren) öğe türleri kullanılıyor mu? */
export const NEW_KINDS = ['poll', 'question', 'slider', 'countdown', 'clock', 'location', 'draw', 'crop'];
