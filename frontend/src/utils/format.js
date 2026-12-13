import { locale, t } from '../i18n';
/** "3 saat önce" gibi göreli zaman metni üretir. */
export function timeAgo(iso) {
  const diff = Date.now() - new Date(iso).getTime();
  const minutes = Math.floor(diff / 60000);
  if (minutes < 1) return t('time.now');
  if (minutes < 60) return t('time.min', { n: minutes });
  const hours = Math.floor(minutes / 60);
  if (hours < 24) return t('time.hour', { n: hours });
  const days = Math.floor(hours / 24);
  if (days < 7) return t('time.day', { n: days });
  const weeks = Math.floor(days / 7);
  if (weeks < 5) return t('time.week', { n: weeks });
  return new Date(iso).toLocaleDateString(locale(), { day: 'numeric', month: 'long' });
}

/** İsimden baş harfleri çıkarır (unvanları atlar). */
export function getInitials(name = '') {
  const skip = new Set(['prof.', 'doç.', 'dr.', 'öğr.', 'üyesi']); // i18n-yok (unvan kısaltmaları)
  const parts = name
    .split(' ')
    .filter(Boolean)
    .filter((p) => !skip.has(p.toLocaleLowerCase('tr-TR')));
  const first = parts[0]?.[0] || '';
  const last = parts.length > 1 ? parts[parts.length - 1][0] : '';
  return (first + last).toLocaleUpperCase('tr-TR');
}

/** Sayıyı 1,2 B / 3,4 K biçiminde kısaltır. */
export function compactNumber(n) {
  return new Intl.NumberFormat(locale(), { notation: 'compact', maximumFractionDigits: 1 }).format(Number(n) || 0);
}

/** İsimden sabit bir renk indeksi üretir (avatar yedek rengi). */
export function colorFromString(value = '') {
  const palette = ['#1a2a44', '#9b1c31', '#0f766e', '#4a5fc1', '#7a4fb5', '#b45309', '#0e7490'];
  let hash = 0;
  for (let i = 0; i < value.length; i += 1) hash = (hash * 31 + value.charCodeAt(i)) >>> 0;
  return palette[hash % palette.length];
}
