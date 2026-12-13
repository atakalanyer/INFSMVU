/**
 * Hafif, anahtar tabanlı çeviri (kütüphanesiz).
 *  - Türkçe sözlük pakette; EN/AR sözlükleri yalnızca seçilince tembel yüklenir.
 *  - Bulunamayan anahtar Türkçeye, o da yoksa anahtarın kendisine düşer.
 *  - Arapça seçilince <html dir="rtl" lang="ar">; düzen CSS mantıksal özellikler + [dir=rtl] kurallarıyla aynalanır.
 * Kullanım:  const { t, lang } = useT();  t('menu.feed')  ·  t('feed.hello', { ad: 'Ali' })  →  "{ad}" yer tutucusu
 */
import { createElement, Fragment, useSyncExternalStore } from 'react';
import tr from './tr';
import { getPref, setPref } from '../lib/prefs';

export const LANGS = [
  { id: 'tr', label: 'Türkçe', short: 'TR', dir: 'ltr' },
  { id: 'en', label: 'English', short: 'EN', dir: 'ltr' },
  { id: 'ar', label: 'العربية', short: 'AR', dir: 'rtl' },
];
const LOADERS = { en: () => import('./en'), ar: () => import('./ar') };

let lang = 'tr';
let dict = tr;
let version = 0;
const listeners = new Set();
const emit = () => { version++; listeners.forEach((l) => l()); };

function format(str, vars) {
  if (!vars) return str;
  return str.replace(/\{(\w+)\}/g, (m, k) => (vars[k] !== undefined && vars[k] !== null ? String(vars[k]) : m));
}

export function t(key, vars) {
  const v = dict[key] ?? tr[key];
  if (v === undefined) return key;
  return format(v, vars);
}

/**
 * Çoğul biçim: tc('prof.posts', 3) → "3 posts". Sözlükte `${key}.one`, `.two`, `.few`, `.many`, `.zero`, `.other`
 * (Intl.PluralRules kuralına göre) aranır; yoksa `${key}.other`, o da yoksa `key`. {n} yer tutucusu sayıyla doldurulur
 * (sayı seçili dilin biçimiyle yazılır). Türkçede yalnız `.other` yeterlidir.
 */
const pluralCache = {};
export function tc(key, n, vars) {
  const loc = locale();
  const rules = pluralCache[loc] || (pluralCache[loc] = new Intl.PluralRules(loc));
  const rule = rules.select(Number(n) || 0);
  const k = [`${key}.${rule}`, `${key}.other`, key].find((x) => dict[x] !== undefined || tr[x] !== undefined) || `${key}.other`;
  return t(k, { n: fmtNum(n), ...(vars || {}) });
}

/** Sayıyı seçili dilin biçimiyle yazar (1.234 / 1,234 / ١٬٢٣٤). */
export const fmtNum = (n) => (typeof n === 'number' ? n.toLocaleString(locale()) : n);

/**
 * Cümle içine React öğesi gömmek için (bağlantı, kalın yazı): tj('au.consentLine', { terms: <button…/>, kvkk: <button…/> }).
 * Kelime sırası dile göre sözlükte belirlenir; {ad} yer tutucuları verilen öğelerle değiştirilir.
 */
export function tj(key, parts = {}) {
  const s = t(key);
  const out = [];
  let last = 0;
  s.replace(/\{(\w+)\}/g, (m, k, i) => {
    out.push(s.slice(last, i));
    out.push(parts[k] !== undefined ? parts[k] : m);
    last = i + m.length;
    return m;
  });
  out.push(s.slice(last));
  return out.filter((x) => x !== '').map((x, i) => createElement(Fragment, { key: i }, x));
}

/** Belirli bir dilde metin (sözlük gerekirse yüklenir). Asistan yedeği mesajın dilinde yanıt verirken kullanır. */
const dictCache = { tr };
export async function tIn(lng, key, vars) {
  const id = LANGS.some((l) => l.id === lng) ? lng : 'tr';
  if (!dictCache[id]) { try { dictCache[id] = (await LOADERS[id]()).default; } catch { dictCache[id] = tr; } }
  const v = dictCache[id][key] ?? tr[key];
  return v === undefined ? key : format(v, vars);
}

/** Metnin dilini kabaca tahmin eder: Arap harfi → ar, Türkçe harf/sözcük → tr, İngilizce sözcük → en, yoksa null. */
export function guessLang(text) {
  const s = String(text || '');
  if (/[؀-ۿ]/.test(s)) return 'ar';
  const w = ` ${s.toLocaleLowerCase('tr-TR').replace(/[^\p{L}\s]/gu, ' ')} `;
  const has = (list) => list.some((x) => w.includes(` ${x} `));
  if (/[çğışöüÇĞİŞÖÜ]/.test(s) || has(['ne', 'nasil', 'nedir', 'neden', 'nerede', 'hangi', 'bir', 've', 'icin', 'mi', 'mu', 'var', 'yok', 'merhaba', 'selam', 'ders', 'sinav', 'kulup', 'proje', 'bana', 'beni', 'ben'])) return 'tr';
  if (has(['the', 'what', 'how', 'where', 'why', 'is', 'are', 'can', 'i', 'you', 'my', 'do', 'does', 'help', 'hello', 'hi', 'please', 'club', 'event', 'project', 'exam', 'study'])) return 'en';
  return null;
}

/** Seçili dilden bağımsız TÜRKÇE metin (veritabanına Türkçe kaydedilen değerler için; ör. şikâyet nedeni). */
export function tTr(key, vars) {
  const v = tr[key];
  return v === undefined ? key : format(v, vars);
}

/** Dili uygular (gerekirse sözlüğü yükler). */
export async function setLang(next, { persist = true } = {}) {
  const id = LANGS.some((l) => l.id === next) ? next : 'tr';
  if (id !== 'tr') {
    try {
      const m = await LOADERS[id]();
      dict = m.default;
    } catch {
      dict = tr; // çevrimdışı vb.: Türkçe kalır
    }
    if (id === 'ar') import('@fontsource-variable/noto-sans-arabic').catch(() => {});
  } else dict = tr;
  lang = id;
  const meta = LANGS.find((l) => l.id === id);
  document.documentElement.lang = id;
  document.documentElement.dir = meta.dir;
  if (persist && getPref('dil') !== id) setPref('dil', id);
  emit();
}

export function initI18n() {
  const saved = getPref('dil');
  return setLang(saved, { persist: false });
}

export const getLang = () => lang;
export const isRtl = () => lang === 'ar';

/** Bileşenlerde: dil değişince yeniden çizilir. */
export function useT() {
  useSyncExternalStore((cb) => { listeners.add(cb); return () => listeners.delete(cb); }, () => version);
  return { t, tc, lang, dir: lang === 'ar' ? 'rtl' : 'ltr', setLang };
}

/** Tarih/sayı biçimi için yerel ayar kodu. */
export const locale = () => ({ tr: 'tr-TR', en: 'en-GB', ar: 'ar' }[lang] || 'tr-TR');
