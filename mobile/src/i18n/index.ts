import webDict from './web-dict.json';
import { extras } from './extras';

/**
 * Turkish is the source language: every UI string in the app is written in Turkish and translated by exact lookup.
 * Translations come from the web app's own dictionaries (generated into web-dict.json) plus mobile-only strings (extras.ts).
 */
export type Lang = 'tr' | 'en' | 'ar';
export const LANGS: { id: Lang; label: string; rtl: boolean }[] = [
  { id: 'tr', label: 'Türkçe', rtl: false },
  { id: 'en', label: 'English', rtl: false },
  { id: 'ar', label: 'العربية', rtl: true },
];

type Entry = { en?: string; ar?: string };
const dict = webDict as Record<string, Entry>;
let lang: Lang = 'tr';
const listeners = new Set<() => void>();

export const getLang = () => lang;
export const setLangValue = (l: Lang) => { lang = l; listeners.forEach((f) => f()); };
export const subscribeLang = (f: () => void) => { listeners.add(f); return () => { listeners.delete(f); }; };
export const isRtl = () => lang === 'ar';
export const localeCode = () => ({ tr: 'tr-TR', en: 'en-GB', ar: 'ar' }[lang]);

const fill = (s: string, vars?: Record<string, string | number>) =>
  vars ? s.replace(/\{(\w+)\}/g, (_, k) => (vars[k] === undefined ? `{${k}}` : String(vars[k]))) : s;

function lookup(text: string): string | undefined {
  if (lang === 'tr') return undefined;
  return extras[text]?.[lang] ?? dict[text]?.[lang];
}

/** Translate a Turkish source string. Leading/trailing whitespace is preserved. Unknown strings stay Turkish. */
export function t(text: string, vars?: Record<string, string | number>): string {
  if (!text) return text;
  if (lang === 'tr') return fill(text, vars);
  const m = text.match(/^(\s*)([\s\S]*?)(\s*)$/);
  const core = m ? m[2] : text;
  const hit = lookup(core);
  if (hit) return fill((m ? m[1] : '') + hit + (m ? m[3] : ''), vars);
  // "Başlık: değer" / "Başlık…" forms: translate the label part only
  const colon = core.match(/^(.+?)([:…·]\s*)$/);
  if (colon) {
    const h = lookup(colon[1]);
    if (h) return fill((m ? m[1] : '') + h + colon[2] + (m ? m[3] : ''), vars);
  }
  return fill(text, vars);
}

/** Server messages come back in Turkish; this maps them to the selected language when a translation exists. */
export const tServer = (msg: string) => t(msg);

/** Translate a Turkish source string into a specific language (not the UI language), e.g. to answer in the language the user typed. */
export function tIn(target: Lang, text: string): string {
  if (!text || target === 'tr') return text;
  const hit = extras[text]?.[target] ?? dict[text]?.[target];
  return hit ?? text;
}

/** Same heuristic as the web's guessLang: which language a free-text message is written in (null = unsure). */
export function guessLang(text: string): Lang | null {
  const s = String(text || '');
  if (/[؀-ۿ]/.test(s)) return 'ar';
  const w = ` ${s.toLocaleLowerCase('tr-TR').replace(/[^\p{L}\s]/gu, ' ')} `;
  const has = (list: string[]) => list.some((x) => w.includes(` ${x} `));
  if (/[çğışöüÇĞİŞÖÜ]/.test(s) || has(['ne', 'nasil', 'nedir', 'neden', 'nerede', 'hangi', 'bir', 've', 'icin', 'mi', 'mu', 'var', 'yok', 'merhaba', 'selam', 'ders', 'sinav', 'kulup', 'proje', 'bana', 'beni', 'ben'])) return 'tr';
  if (has(['the', 'what', 'how', 'where', 'why', 'is', 'are', 'can', 'i', 'you', 'my', 'do', 'does', 'help', 'hello', 'hi', 'please', 'club', 'event', 'project', 'exam', 'study'])) return 'en';
  return null;
}
