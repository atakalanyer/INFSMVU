import { locale, t } from '../i18n';
/**
 * FSMVÜ 2026-2027 lisans akademik takvimi (kaynak: ogrenci.fsm.edu.tr › Akademik Takvim 2026-2027).
 * Tarihler YYYY-AA-GG (İstanbul). Yeni yılın takvimi yayımlanınca yalnızca bu listeyi güncelle.
 */
export const CALENDAR_SOURCE = 'https://ogrenci.fsm.edu.tr/Ogrenci-Isleri-Direktorlugu-Akademik-Takvim--2026-2027-Akademik-Takvim';

export const TERM_EVENTS = [
  { id: 'guz-kayit', start: '2026-09-16', end: '2026-09-18', get title() { return t('cal.guz-kayit'); }, icon: 'file' },
  { id: 'guz-baslangic', start: '2026-09-21', end: '2026-09-21', get title() { return t('cal.guz-baslangic'); }, icon: 'sparkles', tone: 'celebrate' },
  { id: 'guz-ekle-birak', start: '2026-09-28', end: '2026-09-29', get title() { return t('cal.guz-ekle-birak'); }, icon: 'edit' },
  { id: 'guz-vize', start: '2026-10-26', end: '2026-11-13', get title() { return t('cal.guz-vize'); }, icon: 'target', tone: 'exam' },
  { id: 'guz-son-ders', start: '2026-12-11', end: '2026-12-11', get title() { return t('cal.guz-son-ders'); }, icon: 'calendar' },
  { id: 'guz-final', start: '2026-12-12', end: '2026-12-26', get title() { return t('cal.guz-final'); }, icon: 'target', tone: 'exam' },
  { id: 'guz-but', start: '2027-01-04', end: '2027-01-09', get title() { return t('cal.guz-but'); }, icon: 'target', tone: 'exam' },
  { id: 'bahar-kayit', start: '2027-01-20', end: '2027-01-22', get title() { return t('cal.bahar-kayit'); }, icon: 'file' },
  { id: 'bahar-baslangic', start: '2027-01-25', end: '2027-01-25', get title() { return t('cal.bahar-baslangic'); }, icon: 'sparkles', tone: 'celebrate' },
  { id: 'bahar-ekle-birak', start: '2027-02-01', end: '2027-02-02', get title() { return t('cal.bahar-ekle-birak'); }, icon: 'edit' },
  { id: 'bahar-vize', start: '2027-03-01', end: '2027-03-26', get title() { return t('cal.bahar-vize'); }, icon: 'target', tone: 'exam' },
  { id: 'bahar-son-ders', start: '2027-04-22', end: '2027-04-22', get title() { return t('cal.bahar-son-ders'); }, icon: 'calendar' },
  { id: 'bahar-final', start: '2027-04-24', end: '2027-05-08', get title() { return t('cal.bahar-final'); }, icon: 'target', tone: 'exam' },
  { id: 'bahar-but', start: '2027-05-24', end: '2027-05-29', get title() { return t('cal.bahar-but'); }, icon: 'target', tone: 'exam' },
  { id: 'mezuniyet', start: '2027-06-03', end: '2027-06-03', get title() { return t('cal.mezuniyet'); }, icon: 'award', tone: 'celebrate' },
];

/** Resmî tatiller ve anma günleri (banner için; saygılı, sade metinler). */
export const SPECIAL_DAYS = [
  { id: 'cumhuriyet', start: '2026-10-29', end: '2026-10-29', get title() { return t('cal.cumhuriyet'); }, tone: 'national' },
  { id: 'ataturk', start: '2026-11-10', end: '2026-11-10', get title() { return t('cal.ataturk'); }, tone: 'memorial' },
  { id: 'yilbasi', start: '2027-01-01', end: '2027-01-01', get title() { return t('cal.yilbasi'); }, tone: 'celebrate' },
  { id: 'ramazan', start: '2027-03-09', end: '2027-03-11', get title() { return t('cal.ramazan'); }, tone: 'celebrate' },
  { id: '23nisan', start: '2027-04-23', end: '2027-04-23', get title() { return t('cal.23nisan'); }, tone: 'national' },
  { id: '1mayis', start: '2027-05-01', end: '2027-05-01', get title() { return t('cal.1mayis'); }, tone: 'celebrate' },
  { id: 'kurban', start: '2027-05-16', end: '2027-05-19', get title() { return t('cal.kurban'); }, tone: 'celebrate' },
  { id: '19mayis', start: '2027-05-19', end: '2027-05-19', get title() { return t('cal.19mayis'); }, tone: 'national' },
];

/** İstanbul saatine göre bugünün tarihi (YYYY-AA-GG). */
export function todayTR(now = new Date()) {
  return new Intl.DateTimeFormat('en-CA', { timeZone: 'Europe/Istanbul', year: 'numeric', month: '2-digit', day: '2-digit' }).format(now);
}
const dayDiff = (a, b) => Math.round((Date.parse(`${b}T00:00:00Z`) - Date.parse(`${a}T00:00:00Z`)) / 86400000);
export const fmtDay = (iso) => new Date(`${iso}T12:00:00Z`).toLocaleDateString(locale(), { day: 'numeric', month: 'long', timeZone: 'UTC' });
export const fmtRange = (a, b) => (a === b ? fmtDay(a) : `${fmtDay(a)} – ${fmtDay(b)}`);

/**
 * Akışta gösterilecek takvim hatırlatması:
 *  - Şu an süren bir dönem olayı varsa (ör. finaller) → "şu an" bildirimi.
 *  - Yoksa 21 gün içindeki ilk olay → geri sayım.
 */
export function termNotice(now = new Date()) {
  const day = todayTR(now);
  const current = TERM_EVENTS.find((e) => e.start <= day && day <= e.end);
  if (current) {
    const left = dayDiff(day, current.end);
    return { ...current, state: 'now', days: left, text: current.start === current.end ? t('common.today') : left === 0 ? t('cal.lastDay') : t('cal.lasts', { n: left + 1 }) };
  }
  const next = TERM_EVENTS.find((e) => e.start > day);
  if (!next) return null;
  const d = dayDiff(day, next.start);
  if (d > 21) return null;
  return { ...next, state: 'soon', days: d, text: d === 1 ? t('cal.tomorrow') : t('cal.daysLeft', { n: d }) };
}

/** Bugün özel bir gün mü? */
export function specialDay(now = new Date()) {
  const t = todayTR(now);
  return SPECIAL_DAYS.find((e) => e.start <= t && t <= e.end) || null;
}
