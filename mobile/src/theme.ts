/** İNFSMVÜ design tokens (taken from the web app's global.css), with a light and a dark palette. */
export type Scheme = 'light' | 'dark';

const light = {
  navy900: '#0c1730', navy800: '#101f3f', navy700: '#17294f', navy600: '#223a6a',
  primary: '#9b1c31', primaryDark: '#7a1226', primaryLight: '#c9475b', primarySoft: '#f8e3e6', primaryFaint: '#fcf3f4',
  bg: '#f2f5f9', surface: '#ffffff', surface2: '#f7f9fc', border: '#e1e7f0', borderStrong: '#cdd6e3',
  text: '#172238', textSoft: '#46556f', muted: '#566580', placeholder: '#8a97ad', header: '#101f3f', heading: '#17294f',
  success: '#0b7a54', successBg: '#e4f6ee', danger: '#c0392b', dangerBg: '#fdecea', like: '#e0245e', gold: '#b7791f', goldBg: '#fdf3dc',
};
const dark: typeof light = {
  navy900: '#070d1c', navy800: '#0b1429', navy700: '#1a2b52', navy600: '#2a4378',
  primary: '#d4546a', primaryDark: '#b53a50', primaryLight: '#e27a8c', primarySoft: '#3a1b25', primaryFaint: '#2a1820',
  bg: '#0a1020', surface: '#131c32', surface2: '#18233f', border: '#243252', borderStrong: '#33446b',
  text: '#e8edf7', textSoft: '#b4c0d6', muted: '#93a1bb', placeholder: '#6f7d98', header: '#0b1429', heading: '#dbe5f7',
  success: '#3ccf97', successBg: '#12332a', danger: '#ff7b6b', dangerBg: '#3a1c1a', like: '#ff5c8a', gold: '#f0b44a', goldBg: '#3a2c10',
};

/** Mutable palette: screens read `colors.x` while rendering, so switching scheme remounts the navigator. */
export const colors: typeof light = { ...light };
let current: Scheme = 'light';
/** Accent palettes from the web (ds.css [data-vurgu]): brand, brand-2, brand-3, brand-ink, brand-soft-2. 'bordo' = default palette above. */
export const ACCENTS: { id: string; color: string; p: [string, string, string, string, string] }[] = [
  { id: 'bordo', color: '#a3162f', p: ['#a3162f', '#c92a46', '#e0566c', '#8c1028', '#f5d3d9'] },
  { id: 'lacivert', color: '#1d4ed8', p: ['#1d4ed8', '#3b6cf0', '#6b91f5', '#173ea8', '#cfdcfd'] },
  { id: 'zumrut', color: '#047857', p: ['#047857', '#0a9a72', '#34c095', '#065f46', '#c3ecdd'] },
  { id: 'mor', color: '#6d28d9', p: ['#6d28d9', '#8346ea', '#a678f2', '#5b21b6', '#e0d2fd'] },
  { id: 'gunbatimi', color: '#c2410c', p: ['#c2410c', '#e2591d', '#f2884f', '#9a3412', '#fdd9c2'] },
];
const mix = (a: string, b: string, w: number) => {
  const h = (x: string) => [1, 3, 5].map((i) => parseInt(x.slice(i, i + 2), 16));
  const [r1, g1, b1] = h(a); const [r2, g2, b2] = h(b);
  const m = (p: number, q: number) => Math.round(p * w + q * (1 - w)).toString(16).padStart(2, '0');
  return `#${m(r1, r2)}${m(g1, g2)}${m(b1, b2)}`;
};
export function applyScheme(s: Scheme, accent = 'bordo') {
  current = s;
  const base = s === 'dark' ? dark : light;
  Object.assign(colors, base);
  const a = ACCENTS.find((x) => x.id === accent);
  if (!a || a.id === 'bordo') return;
  const [b1, b2, b3, ink, soft2] = a.p;
  if (s === 'dark') Object.assign(colors, { primary: b3, primaryDark: b2, primaryLight: mix(b3, '#ffffff', 0.8), primarySoft: mix(b1, dark.surface, 0.28), primaryFaint: mix(b1, dark.surface, 0.16) });
  else Object.assign(colors, { primary: b1, primaryDark: ink, primaryLight: b3, primarySoft: mix(soft2, '#ffffff', 0.6), primaryFaint: mix(soft2, '#ffffff', 0.25) });
}
export const currentScheme = () => current;

export const radius = { sm: 8, md: 14, lg: 20, pill: 999 };
export const space = { xs: 4, sm: 8, md: 12, lg: 16, xl: 24 };
export const shadow = { shadowColor: '#101b30', shadowOpacity: 0.07, shadowRadius: 12, shadowOffset: { width: 0, height: 4 }, elevation: 2 };
