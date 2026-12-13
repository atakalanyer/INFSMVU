/** Port of the web's components/story/storyFx.js (same limits as the database guard in ek-33/ek-34). Drawing/crop overlays are not rendered natively (no SVG dependency) but are preserved when stories from the web are shown. */
export const FILTERS: { id: string; label: string; tint: string; alpha: number }[] = [
  { id: 'none', label: 'Filtre yok', tint: '#000000', alpha: 0 },
  { id: 'warm', label: 'Sıcak', tint: '#ff9a3c', alpha: 0.18 },
  { id: 'cool', label: 'Soğuk', tint: '#3a86ff', alpha: 0.16 },
  { id: 'vivid', label: 'Canlı', tint: '#ff2d95', alpha: 0.07 },
  { id: 'fade', label: 'Soluk', tint: '#ffffff', alpha: 0.22 },
  { id: 'bw', label: 'Siyah-beyaz', tint: '#808080', alpha: 0.45 },
  { id: 'dramatic', label: 'Dramatik', tint: '#000000', alpha: 0.2 },
];
export const FILTER_IDS = FILTERS.map((f) => f.id);
export const filterOf = (id: string) => FILTERS.find((f) => f.id === id) || FILTERS[0];

export const TEXT_COLORS = ['#ffffff', '#111827', '#f6c95e', '#ff9f1c', '#ff5d73', '#e1306c', '#c77dff', '#4cc9f0', '#3a86ff', '#7bd88f', '#2ec4b6', '#a3162f'];
export const TEXT_BGS = ['none', 'dark', 'light', 'color'] as const;
export const TEXT_ALIGNS = ['center', 'left', 'right'] as const;
export const TEXT_FONTS = ['sans', 'modern', 'bold', 'serif', 'mono', 'hand', 'neon'] as const;
export const EMOJIS = ['😀', '😂', '🥹', '😍', '🥰', '😎', '🤩', '🥳', '🤔', '😴', '❤️', '🔥', '💯', '👍', '👏', '🙌', '🙏', '💪', '👀', '🎓', '📚', '💻', '🧠', '💡', '📌', '🎉', '🎂', '🏆', '🎮', '🎵', '🎤', '📸', '⚽', '🏀', '☕', '🍕', '🍔', '🍩', '☀️', '🌙', '⭐', '✨', '⚡', '🌈', '🌸', '🐱', '🐶', '✅', '❌', '⚠️', '❓', '💬', '📍', '🚀', '⏳'];
export const LOC_VARIANTS = ['white', 'whiteLower', 'color', 'colorLower'] as const;
export const SLIDER_EMOJIS = ['😍', '🔥', '😂', '😮', '👏', '💯', '❤️', '🤩'];

export const SIZE_RANGE: Record<string, [number, number]> = {
  text: [3, 15], emoji: [8, 40], mention: [3, 10], poll: [2.6, 6], question: [2.6, 6], slider: [2.6, 6], countdown: [2.6, 6], clock: [4, 22], location: [3, 10],
};
export const DEF_SIZE: Record<string, number> = { text: 6.5, emoji: 18, mention: 4.2, poll: 4, question: 4, slider: 4, countdown: 4, clock: 11, location: 4.4 };
export const MAX_OVERLAYS = 20;
export const LIM = { text: 120, q: 80, opt: 25, loc: 60, cd: 40 };
export const NEW_KINDS = ['poll', 'question', 'slider', 'countdown', 'clock', 'location', 'draw', 'crop'];

export type Overlay = { id: string; idx: number; k: string; x: number; y: number; rot: number; size?: number; [key: string]: any };

export const cleanPlace = (v: any) => String(v ?? '').replace(/[<>{}`]/g, '').replace(/[\u0000-\u001f\u007f]/g, ' ').replace(/\s+/g, ' ').trim().slice(0, LIM.loc);
const num = (v: any, a: number, b: number, d: number) => (Number.isFinite(+v) ? Math.min(b, Math.max(a, +v)) : d);
const str = (v: any, n: number) => String(v ?? '').slice(0, n);
const hex = (v: any, d: string) => (/^#[0-9a-f]{6}$/i.test(v || '') ? v : d);

export function cleanOverlays(raw: any): Overlay[] {
  if (!Array.isArray(raw)) return [];
  return raw.slice(0, MAX_OVERLAYS).map((o: any, i: number): Overlay | null => {
    if (!o || typeof o !== 'object') return null;
    const base = { id: `o${i}`, idx: i, x: num(o.x, 0, 100, 50), y: num(o.y, 0, 100, 50), rot: Math.round(num(o.rot, -180, 180, 0)) };
    const size = (k: string) => num(o.size, SIZE_RANGE[k][0], SIZE_RANGE[k][1], DEF_SIZE[k]);
    switch (o.k) {
      case 'text': return { ...base, k: 'text', text: str(o.text, LIM.text), color: hex(o.color, '#ffffff'), bg: (TEXT_BGS as readonly string[]).includes(o.bg) ? o.bg : 'none', font: (TEXT_FONTS as readonly string[]).includes(o.font) ? o.font : 'sans', align: (TEXT_ALIGNS as readonly string[]).includes(o.align) ? o.align : 'center', size: num(o.size, 3, 16, 7) };
      case 'emoji': return { ...base, k: 'emoji', e: str(o.e, 16), size: size('emoji') };
      case 'mention': return /^[0-9a-f-]{36}$/i.test(o.uid || '') ? { ...base, k: 'mention', uid: o.uid, name: str(o.name, 60), size: size('mention') } : null;
      case 'poll': return { ...base, k: 'poll', q: str(o.q, LIM.q), a: str(o.a, LIM.opt), b: str(o.b, LIM.opt), size: size('poll') };
      case 'question': return { ...base, k: 'question', q: str(o.q, LIM.q), size: size('question') };
      case 'slider': return { ...base, k: 'slider', q: str(o.q, LIM.q), e: str(o.e, 16) || '😍', size: size('slider') };
      case 'countdown': return { ...base, k: 'countdown', q: str(o.q, LIM.cd), at: num(o.at, 0, 4102444800000, 0), size: size('countdown') };
      case 'clock': return { ...base, k: 'clock', t: num(o.t, 0, 4102444800000, 0), v: o.v === 'date' ? 'date' : 'time', size: size('clock') };
      case 'location': return { ...base, k: 'location', text: cleanPlace(o.text), variant: (LOC_VARIANTS as readonly string[]).includes(o.variant) ? o.variant : 'white', size: size('location') };
      case 'crop': return { ...base, x: 50, y: 50, rot: 0, k: 'crop', z: num(o.z, 0.5, 4, 1), cx: num(o.cx, -150, 150, 0), cy: num(o.cy, -150, 150, 0), r: Math.round(num(o.r, -180, 180, 0)), fit: o.fit === 'cover' ? 'cover' : 'contain' };
      case 'draw': return Array.isArray(o.s) && o.s.length ? { ...base, x: 50, y: 50, rot: 0, k: 'draw', s: o.s } : null;
      default: return null;
    }
  }).filter(Boolean) as Overlay[];
}
const isEmpty = (o: Overlay) => {
  if (o.k === 'text' || o.k === 'location') return !String(o.text).trim();
  if (o.k === 'poll') return !String(o.a).trim() || !String(o.b).trim();
  if (o.k === 'question') return !String(o.q).trim();
  if (o.k === 'countdown') return !String(o.q).trim() || !o.at;
  return false;
};
/** Local ids removed, empty items dropped, numbers rounded — exactly what is stored in stories.overlays. */
export function packOverlays(list: any): any[] {
  const r1 = (v: number) => Math.round(v * 10) / 10;
  return cleanOverlays(list).filter((o) => !isEmpty(o)).map((full) => {
    const { id, idx, ...rest } = full; // eslint-disable-line @typescript-eslint/no-unused-vars
    const o: any = { ...rest, x: r1(rest.x), y: r1(rest.y) };
    if (typeof o.size === 'number') o.size = Math.round(o.size * 100) / 100;
    if (o.k === 'location' && o.variant === 'white') delete o.variant;
    if (o.k === 'text' && o.align === 'center') delete o.align;
    return o;
  });
}
export const overlayTexts = (list: Overlay[]) => list.flatMap((o) => {
  if (o.k === 'text' || o.k === 'location') return [o.text];
  if (o.k === 'poll') return [o.q, o.a, o.b];
  if (['question', 'slider', 'countdown'].includes(o.k)) return [o.q];
  return [];
}).filter((s) => s && String(s).trim());
export const usesNewKinds = (packed: any[]) => packed.length > 12 || packed.some((o) => NEW_KINDS.includes(o.k));

/** Keep a dragged sticker's anchor inside the visible story frame (percent coordinates, small margin so it can't be lost off-screen). */
export const DRAG_MARGIN = 3;
export const clampPct = (v: number) => Math.min(100 - DRAG_MARGIN, Math.max(DRAG_MARGIN, v));
/** New position (percent) after a finger moved dx/dy pixels from the start position inside a W x H frame. */
export function dragPosition(start: { x: number; y: number }, dx: number, dy: number, W: number, H: number) {
  if (!(W > 0) || !(H > 0)) return { x: start.x, y: start.y };
  return { x: clampPct(start.x + (dx / W) * 100), y: clampPct(start.y + (dy / H) * 100) };
}
