// Tema: yalnızca 'light' | 'dark'. Tercih tarayıcıda saklanır; ilk boyamadan önce public/tema-baslat.js uygular.
// Eski sürümlerden kalan 'system' ya da bilinmeyen bir değer sessizce 'light' sayılır.
const KEY = 'fsmvu_theme';

export function normalizeTheme(v) { return v === 'dark' ? 'dark' : 'light'; }
export function getThemePref() {
  try { return normalizeTheme(localStorage.getItem(KEY)); } catch { return 'light'; }
}
export function resolveTheme(pref = getThemePref()) { return normalizeTheme(pref); }
export function applyTheme(pref = getThemePref()) {
  const t = normalizeTheme(pref);
  const root = document.documentElement;
  root.setAttribute('data-theme', t);
  root.style.colorScheme = t;
  const meta = document.querySelector('meta[name="theme-color"]');
  if (meta) meta.setAttribute('content', t === 'dark' ? '#0e1729' : '#17294f');
  return t;
}
export function setThemePref(pref) {
  const t = normalizeTheme(pref);
  try { localStorage.setItem(KEY, t); } catch { /* özel pencere */ }
  return applyTheme(t);
}
