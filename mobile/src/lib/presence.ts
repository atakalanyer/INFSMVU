import { supabase } from './supabase';
import { localeCode, t } from '../i18n';

export const ONLINE_MS = 180_000;
/** Last-seen of people I chat with (privacy is enforced in the database: seen_status returns nothing when either side hides their status). */
export async function fetchSeen(ids: string[]): Promise<Record<string, string>> {
  if (!ids.length) return {};
  const { data, error } = await supabase.rpc('seen_status', { ids: ids.slice(0, 50) });
  if (error || !data) return {};
  const out: Record<string, string> = {};
  (data as any[]).forEach((r) => { out[r.user_id] = r.last_seen_at; });
  return out;
}
export const touchSeen = () => supabase.rpc('touch_seen').then(() => {}, () => {});
export const isOnline = (iso?: string) => Boolean(iso && Date.now() - new Date(iso).getTime() < ONLINE_MS);

const hhmm = (iso: string) => new Date(iso).toLocaleTimeString(localeCode(), { hour: '2-digit', minute: '2-digit' });
export function lastSeenText(iso?: string): string {
  if (!iso) return '';
  const min = Math.floor((Date.now() - new Date(iso).getTime()) / 60000);
  if (min < 3) return t('Çevrimiçi');
  if (min < 60) return t('{n} dk önce aktifti', { n: min });
  const h = Math.floor(min / 60);
  if (h < 24) return t('{n} sa önce aktifti', { n: h });
  if (h < 48) return t('Dün {x} aktifti', { x: hhmm(iso) });
  return t('{x} aktifti', { x: new Date(iso).toLocaleDateString(localeCode(), { day: 'numeric', month: 'short' }) });
}
export function dayLabel(iso: string): string {
  const d = new Date(iso); const now = new Date();
  const same = (a: Date, b: Date) => a.toDateString() === b.toDateString();
  if (same(d, now)) return t('Bugün');
  if (same(d, new Date(Date.now() - 864e5))) return t('Dün');
  if (Date.now() - d.getTime() < 6 * 864e5) return d.toLocaleDateString(localeCode(), { weekday: 'long' });
  return d.toLocaleDateString(localeCode(), { day: 'numeric', month: 'long', year: d.getFullYear() === now.getFullYear() ? undefined : 'numeric' });
}
/** 1–3 emoji only → shown large (web emojiOnlyCount). */
export function emojiOnlyCount(text: string): number {
  const s = String(text || '').trim();
  if (!s || s.length > 24) return 0;
  if (!/^(?:\p{Extended_Pictographic}|\p{Emoji_Modifier}|\p{Regional_Indicator}|‍|️|\s)+$/u.test(s)) return 0;
  const n = [...s.replace(/\s+/g, '')].filter((c) => !/[‍️]/.test(c) && !/\p{Emoji_Modifier}/u.test(c)).length;
  return n >= 1 && n <= 3 ? n : 0;
}
