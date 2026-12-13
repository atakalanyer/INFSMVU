import { locale, t as tt } from '../../i18n';
/** Mesajlaşma yardımcıları: tarih etiketleri, gruplama, emoji ve bağlantı algılama. */

export const QUICK_REACTIONS = ['❤️', '😂', '😮', '😢', '👍', '🔥', '🙏', '👏'];
export const GROUP_GAP_MS = 5 * 60 * 1000;

const sameDay = (a, b) => a.toDateString() === b.toDateString();

export function dayLabel(iso) {
  const d = new Date(iso);
  const today = new Date();
  if (sameDay(d, today)) return tt('common.today');
  if (sameDay(d, new Date(Date.now() - 864e5))) return tt('dm.yesterday');
  if (Date.now() - d.getTime() < 6 * 864e5) return d.toLocaleDateString(locale(), { weekday: 'long' });
  return d.toLocaleDateString(locale(), { day: 'numeric', month: 'long', year: d.getFullYear() === today.getFullYear() ? undefined : 'numeric' });
}

export const hhmm = (iso) => new Date(iso).toLocaleTimeString(locale(), { hour: '2-digit', minute: '2-digit' });

/** Sohbet listesindeki kısa zaman: 14:05 · Dün · Pzt · 3 Ara */
export function shortWhen(iso) {
  if (!iso) return '';
  const d = new Date(iso);
  const now = new Date();
  if (sameDay(d, now)) return hhmm(iso);
  if (sameDay(d, new Date(Date.now() - 864e5))) return tt('dm.yesterday');
  if (now - d < 6 * 864e5) return d.toLocaleDateString(locale(), { weekday: 'short' });
  return d.toLocaleDateString(locale(), { day: 'numeric', month: 'short' });
}

/** "Son görülme 5 dk önce" metni */
export function lastSeenText(iso) {
  if (!iso) return '';
  const min = Math.floor((Date.now() - new Date(iso).getTime()) / 60000);
  if (min < 3) return tt('dm.online');
  if (min < 60) return tt('dm.activeMin', { n: min });
  const h = Math.floor(min / 60);
  if (h < 24) return tt('dm.activeHour', { n: h });
  const d = new Date(iso);
  if (h < 48) return tt('dm.activeYesterday', { x: hhmm(iso) });
  return tt('dm.activeOn', { x: d.toLocaleDateString(locale(), { day: 'numeric', month: 'short' }) });
}

/** 1–3 emojiden oluşan mesaj büyük gösterilir. */
export function emojiOnlyCount(text) {
  const t = String(text || '').trim();
  if (!t || t.length > 24) return 0;
  if (!/^(?:\p{Extended_Pictographic}|\p{Emoji_Modifier}|\p{Regional_Indicator}|‍|️|\s)+$/u.test(t)) return 0;
  let n = 0;
  try {
    const seg = new Intl.Segmenter('tr', { granularity: 'grapheme' });
    for (const s of seg.segment(t.replace(/\s+/g, ''))) if (s.segment) n += 1;
  } catch {
    n = [...t.replace(/\s+/g, '')].length;
  }
  return n <= 3 ? n : 0;
}

const URL_RE = /(https?:\/\/[^\s<>"']+[^\s<>"'.,;:!?)\]])/gi;
/** Metni [{t:'text'|'url', v}] parçalarına ayırır (bağlantılar tıklanabilir gösterilir). */
export function splitLinks(text) {
  const out = [];
  let last = 0;
  String(text || '').replace(URL_RE, (m, _u, idx) => {
    if (idx > last) out.push({ t: 'text', v: text.slice(last, idx) });
    out.push({ t: 'url', v: m });
    last = idx + m.length;
    return m;
  });
  if (last < String(text || '').length) out.push({ t: 'text', v: text.slice(last) });
  return out;
}

/** Mesajın kısa önizlemesi (yanıt kutusu için). */
export function snippet(m) {
  if (!m) return '';
  if (m.deletedAt) return tt('dm.unsentMsg');
  if (m.attachment?.type?.startsWith('image/') && /^📷/.test(m.body)) return `📷 ${tt('dm.photo')}`;
  return String(m.body || '').replace(/\s+/g, ' ').slice(0, 120);
}

export const isAttachmentLabel = (m) => Boolean(m.attachment && /^(📷|📎)/.test(m.body || ''));

export function fileSize(bytes) {
  if (!bytes && bytes !== 0) return '';
  if (bytes < 1024) return `${bytes} B`;
  if (bytes < 1024 * 1024) return `${Math.round(bytes / 1024)} KB`;
  return `${(bytes / 1024 / 1024).toFixed(1)} MB`;
}

export const isCoarsePointer = () => {
  try { return window.matchMedia('(pointer: coarse)').matches; } catch { return false; }
};
