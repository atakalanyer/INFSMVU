import { SPECIAL_DAYS, TERM_EVENTS, type CalItem } from './calendarData';
import { localeCode, t } from '../i18n';

/** Official academic calendar page (same link as the web feed banner). */
export const CALENDAR_SOURCE = 'https://ogrenci.fsm.edu.tr/Ogrenci-Isleri-Direktorlugu-Akademik-Takvim--2026-2027-Akademik-Takvim';

/** Today's date in Istanbul (YYYY-MM-DD). */
export function todayTR(now = new Date()): string {
  return new Intl.DateTimeFormat('en-CA', { timeZone: 'Europe/Istanbul', year: 'numeric', month: '2-digit', day: '2-digit' }).format(now);
}
const dayDiff = (a: string, b: string) => Math.round((Date.parse(`${b}T00:00:00Z`) - Date.parse(`${a}T00:00:00Z`)) / 86400000);
export const fmtDay = (iso: string) => new Date(`${iso}T12:00:00Z`).toLocaleDateString(localeCode(), { day: 'numeric', month: 'long', timeZone: 'UTC' });
export const fmtRange = (a: string, b: string) => (a === b ? fmtDay(a) : `${fmtDay(a)} – ${fmtDay(b)}`);

export type TermNotice = CalItem & { state: 'now' | 'soon'; days: number; text: string };

/** Running term event (e.g. finals) → "now"; otherwise the first event within 21 days → countdown. Same rule as the web. */
export function termNotice(now = new Date()): TermNotice | null {
  const day = todayTR(now);
  const current = TERM_EVENTS.find((e) => e.start <= day && day <= e.end);
  if (current) {
    const left = dayDiff(day, current.end);
    return { ...current, title: t(current.title), state: 'now', days: left, text: current.start === current.end ? t('Bugün') : left === 0 ? t('Son gün') : t('{n} gün sürecek', { n: left + 1 }) };
  }
  const next = TERM_EVENTS.find((e) => e.start > day);
  if (!next) return null;
  const d = dayDiff(day, next.start);
  if (d > 21) return null;
  return { ...next, title: t(next.title), state: 'soon', days: d, text: d === 1 ? t('Yarın') : t('{n} gün kaldı', { n: d }) };
}

/** Public holiday / remembrance day banner for today, if any. */
export function specialDay(now = new Date()): CalItem | null {
  const day = todayTR(now);
  const s = SPECIAL_DAYS.find((e) => e.start <= day && day <= e.end);
  return s ? { ...s, title: t(s.title) } : null;
}

/** Greeting key by Istanbul hour (same buckets as the web). */
export function greetingKey(now = new Date()): string {
  const hour = Number(new Date(now).toLocaleString('en-GB', { hour: 'numeric', hour12: false, timeZone: 'Europe/Istanbul' }));
  return hour < 5 ? 'İyi geceler, {ad}' : hour < 12 ? 'Günaydın, {ad}' : hour < 18 ? 'İyi günler, {ad}' : 'İyi akşamlar, {ad}';
}
export const firstName = (name?: string) => (name || '').replace(/^(Prof\.|Doç\.|Dr\.|Öğr\.|Üyesi)\s*/gi, '').split(' ')[0];
