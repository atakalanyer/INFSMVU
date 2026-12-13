import { t } from '../i18n';
// Ported 1:1 from frontend/src/utils/contentFilter.js (client-side hint; the database trigger is the real guard).
/**
 * İçerik filtresi (küfür / müstehcen / "+18"). Veritabanındaki `public.is_inappropriate` ile aynı mantık;
 * kullanıcıya hatayı yazarken hemen göstermek içindir. Asıl güvence veritabanındaki denetimdir.
 */
const SINGLE = /\b(amk|aq|amq|sikik|sikim|sikis|sikeyim|sikerim|sikti|sikmek|yarak|yarrak|amina|aminakoyim|amcik|ibne|gavat|kahpe|surtuk|porno|porn|xxx|nsfw|fuck|fucking|bitch|pussy|whore|slut|asshole|nigger|nigga)\b/;
const ROOTS = /(orospu|orosbu|siktir|yarrak|amcik|pezevenk|pornografi|gotveren|gotunu|fuck|nigger)/;
const PLUS18 = /(\+\s*18|18\s*\+)/;

const fold = (s: string) =>
  s
    .replace(/[İIı]/g, 'i')
    .replace(/[Ğğ]/g, 'g')
    .replace(/[Üü]/g, 'u')
    .replace(/[Şş]/g, 's')
    .replace(/[Öö]/g, 'o')
    .replace(/[Çç]/g, 'c')
    .toLowerCase()
    .replace(/(.)\1{2,}/g, '$1$1');

export function isInappropriate(text?: string | null): boolean {
  if (!text || !text.trim()) return false;
  const t = fold(text);
  const compact = t.replace(/[^a-z0-9]/g, '');
  return PLUS18.test(t) || SINGLE.test(t) || ROOTS.test(compact);
}

export const INAPPROPRIATE_MSG = 'Metninde uygunsuz ifadeler var. Lütfen saygılı bir dille yeniden yaz.';
/** Seçili dilde uygunsuz içerik uyarısı (arayüzde bunu kullan). */
export const inappropriateMsg = () => t(INAPPROPRIATE_MSG);
