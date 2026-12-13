#!/usr/bin/env node
/**
 * KONTRAST TESTİ — tüm rotaları ve açılır pencereleri açık + koyu temada gezer, görünen her metnin
 * yazı rengi / zemin kontrastını ölçer (WCAG AA: normal ≥ 4.5:1, büyük ≥ 3:1).
 * Zemin degrade ise her renk durağı ayrı ölçülür ve EN KÖTÜSÜ alınır; yarı saydam katmanlar üst üste karıştırılır.
 * Zemini fotoğraf/video olan metinler "ölçülemedi" olarak ayrıca sayılır (hata sayılmaz).
 *
 * Çalıştırma (frontend klasöründe, iki ayrı terminal):
 *   1) VITE_SUPABASE_URL=https://mock-proje.supabase.co VITE_SUPABASE_ANON_KEY=sahte npx vite --port 5199 --strictPort
 *   2) node scripts/kontrast-testi.mjs                 (tümü)
 *      node scripts/kontrast-testi.mjs /etkinlikler     (yalnız verilen rotalar)
 *   Ortam: BASE_URL, THEMES=light,dark, LANGS=tr, WIDTHS=1280,390, CHROME=<chrome yolu>
 * Çıkış kodu: sorun varsa 1.
 */
import { chromium } from 'playwright';
import { BASE, MODALS, PUBLIC_ROUTES, ROUTES, chromePath, gotoAndSettle, newContext, openModal, openPage } from './test-ortami.mjs';

const only = process.argv.slice(2).filter((a) => a.startsWith('/'));
const THEMES = (process.env.THEMES || 'light,dark').split(',');
const LANGS = (process.env.LANGS || 'tr').split(',');
const WIDTHS = (process.env.WIDTHS || '1280,390').split(',').map(Number);

/** Sayfa içinde çalışan ölçüm (Playwright evaluate). */
function measure() {
  const parse = (s) => {
    const m = s && s.match(/rgba?\(([^)]+)\)/);
    if (!m) return null;
    const p = m[1].split(/[\s,/]+/).filter(Boolean).map(Number);
    return [p[0], p[1], p[2], p.length > 3 ? p[3] : 1];
  };
  // color(srgb r g b / a) ve color-mix sonuçları
  const parseAny = (s) => {
    if (!s) return null;
    const c = s.match(/color\(srgb ([\d.]+) ([\d.]+) ([\d.]+)(?: \/ ([\d.]+))?\)/);
    if (c) return [c[1] * 255, c[2] * 255, c[3] * 255, c[4] == null ? 1 : Number(c[4])];
    return parse(s);
  };
  const blend = (top, bot) => {
    const a = top[3];
    return [top[0] * a + bot[0] * (1 - a), top[1] * a + bot[1] * (1 - a), top[2] * a + bot[2] * (1 - a), 1];
  };
  const lum = (c) => {
    const f = (v) => { v /= 255; return v <= 0.03928 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4; };
    return 0.2126 * f(c[0]) + 0.7152 * f(c[1]) + 0.0722 * f(c[2]);
  };
  const ratio = (a, b) => { const x = lum(a), y = lum(b); return (Math.max(x, y) + 0.05) / (Math.min(x, y) + 0.05); };
  // Bir öğenin zemin katmanları (yukarıdan aşağı): her katman = olası renkler listesi
  const gradColors = (img) => {
    const out = [];
    const re = /(rgba?\([^)]+\)|color\(srgb[^)]+\)|#[0-9a-f]{3,8}\b)/gi;
    let m;
    while ((m = re.exec(img))) {
      let v = m[1];
      if (v.startsWith('#')) {
        const h = v.slice(1);
        const full = h.length <= 4 ? h.split('').map((x) => x + x).join('') : h;
        const n = parseInt(full.slice(0, 6), 16);
        out.push([(n >> 16) & 255, (n >> 8) & 255, n & 255, full.length === 8 ? parseInt(full.slice(6), 16) / 255 : 1]);
      } else out.push(parseAny(v));
    }
    return out.filter(Boolean);
  };
  const visible = (el) => {
    const cs = getComputedStyle(el);
    if (cs.visibility === 'hidden' || cs.display === 'none') return false;
    const r = el.getBoundingClientRect();
    return r.width > 1 && r.height > 1;
  };
  const results = { checked: 0, image: 0, issues: [] };
  const seen = new Set();
  // Açık bir pencere (modal) varsa yalnızca onun içi ölçülür: arkası bilerek karartılmış/bulanıklaştırılmıştır
  const dialogs = [...document.querySelectorAll('[role="dialog"], [aria-modal="true"], .modal')].filter((d) => { const r = d.getBoundingClientRect(); return r.width > 0 && r.height > 0 && getComputedStyle(d).visibility !== 'hidden'; });
  const root = dialogs.length ? dialogs[dialogs.length - 1] : document.body;
  const walker = document.createTreeWalker(root, NodeFilter.SHOW_TEXT);
  let node;
  while ((node = walker.nextNode())) {
    const text = node.nodeValue.replace(/\s+/g, ' ').trim();
    if (!text || text.length < 1 || /^[\p{Extended_Pictographic}\s✦·•|/]+$/u.test(text)) continue;
    const el = node.parentElement;
    if (!el || seen.has(el)) continue;
    seen.add(el);
    if (!visible(el)) continue;
    if (el.closest('[aria-hidden="true"], svg, .sr-only, .visually-hidden, script, style, noscript, option, .ekran-testi-yoksay')) continue;
    if (el.closest('button:disabled, input:disabled, [aria-disabled="true"], .is-disabled')) continue; // WCAG: devre dışı öğeler muaf
    const cs = getComputedStyle(el);
    // Saydamlık zinciri
    let opacity = 1;
    for (let x = el; x; x = x.parentElement) opacity *= Number(getComputedStyle(x).opacity);
    if (opacity < 0.05) continue;
    const fg = parseAny(cs.color);
    if (!fg) continue;
    const cl = cs.webkitTextFillColor && cs.webkitTextFillColor !== cs.color ? parseAny(cs.webkitTextFillColor) : null;
    if (cl && cl[3] === 0) continue; // degrade yazı (background-clip:text) — ölçülemez
    // Zemin katmanlarını topla (yukarıdan aşağı)
    const layers = [];
    let hasImage = false;
    for (let x = el; x; x = x.parentElement) {
      const s = getComputedStyle(x);
      const bgImg = s.backgroundImage;
      if (bgImg && bgImg !== 'none') {
        if (/url\(/.test(bgImg) && !/gradient/.test(bgImg)) { hasImage = true; break; }
        const cols = gradColors(bgImg);
        if (cols.length) {
          const base = parseAny(s.backgroundColor);
          layers.push(base && base[3] > 0 ? [...cols.map((c) => blend(c, base[3] >= 1 ? base : [255, 255, 255, 1]))] : cols);
          if (cols.every((c) => c[3] >= 0.99) || (base && base[3] >= 0.99)) break;
          continue;
        }
      }
      if (['IMG', 'VIDEO', 'CANVAS'].includes(x.tagName)) { hasImage = true; break; }
      const bg = parseAny(s.backgroundColor);
      if (bg && bg[3] > 0) { layers.push([bg]); if (bg[3] >= 0.99) break; }
    }
    // Kardeş medya (ör. resim üstü yazı): konumlanmış öğenin altında görsel varsa
    if (!hasImage) {
      const r = el.getBoundingClientRect();
      const cx = r.left + Math.min(r.width / 2, 20), cy = r.top + r.height / 2;
      if (cx >= 0 && cy >= 0 && cx < innerWidth && cy < innerHeight) {
        const stack = document.elementsFromPoint(cx, cy);
        const idx = stack.indexOf(el);
        if (stack.slice(Math.max(idx, 0)).some((s) => ['IMG', 'VIDEO', 'CANVAS'].includes(s.tagName) && !el.contains(s) && !s.closest('.avatar, [class*="avatar"]'))) {
          // yalnız gerçekten üstünde duruyorsa
          const firstOpaque = stack.slice(Math.max(idx, 0)).find((s) => { const b = parseAny(getComputedStyle(s).backgroundColor); return (b && b[3] >= 0.99) || ['IMG', 'VIDEO', 'CANVAS'].includes(s.tagName); });
          if (firstOpaque && ['IMG', 'VIDEO', 'CANVAS'].includes(firstOpaque.tagName)) hasImage = true;
        }
      }
    }
    if (hasImage) { results.image++; continue; }
    const pageBg = parseAny(getComputedStyle(document.body).backgroundColor) || [255, 255, 255, 1];
    // Tüm olası zemin renklerini hesapla (her katmandaki her durak): en kötüsü
    let candidates = [[...pageBg.slice(0, 3), 1]];
    for (let i = layers.length - 1; i >= 0; i--) {
      const next = [];
      for (const top of layers[i]) for (const bot of candidates) next.push(top[3] >= 0.99 ? top : blend(top, bot));
      candidates = next.slice(0, 64);
    }
    const fgFinal = (c) => blend([fg[0], fg[1], fg[2], fg[3] * opacity], c);
    let worst = Infinity, worstBg = null;
    for (const c of candidates) { const r = ratio(fgFinal(c), c); if (r < worst) { worst = r; worstBg = c; } }
    const size = parseFloat(cs.fontSize);
    const bold = Number(cs.fontWeight) >= 700;
    const large = size >= 24 || (size >= 18.66 && bold);
    const need = large ? 3 : 4.5;
    results.checked++;
    if (worst + 0.005 < need) {
      const path = [];
      for (let x = el; x && x !== document.body && path.length < 4; x = x.parentElement) path.unshift(x.tagName.toLowerCase() + (x.classList.length ? '.' + [...x.classList].slice(0, 2).join('.') : ''));
      const hex = (c) => '#' + c.slice(0, 3).map((v) => Math.round(v).toString(16).padStart(2, '0')).join('');
      results.issues.push({ text: text.slice(0, 50), ratio: Math.round(worst * 100) / 100, need, fg: hex(fgFinal(worstBg)), bg: hex(worstBg), sel: path.join(' > ') });
    }
  }
  return results;
}

const browser = await chromium.launch({ executablePath: chromePath() });
let screens = 0, elements = 0, imageSkipped = 0, skippedModals = 0;
const allIssues = new Map();
const errorsAll = [];
const targets = [];
for (const r of [...ROUTES, ...PUBLIC_ROUTES]) if (!only.length || only.includes(r)) targets.push({ route: r, modal: null, name: r });
for (const [r, sel, name] of MODALS) if (!only.length || only.includes(r)) targets.push({ route: r, modal: sel, name: `${r} [${name}]` });

for (const lang of LANGS) for (const theme of THEMES) for (const width of WIDTHS) {
  for (const loggedIn of [true, false]) {
    const group = targets.filter((t) => PUBLIC_ROUTES.includes(t.route) !== loggedIn);
    if (!group.length) continue;
    const ctx = await newContext(browser, { width, theme, lang, loggedIn });
    let { page, errors } = await openPage(ctx);
    for (const t of group) {
      let res;
      try {
        await gotoAndSettle(page, t.route);
        if (t.modal != null) {
          const ok = await openModal(page, t.modal);
          if (!ok) { skippedModals++; if (theme === THEMES[0] && width === WIDTHS[0]) console.log(`  (atlandı: ${t.name} — tetikleyici bulunamadı)`); continue; }
        }
        res = await page.evaluate(measure);
      } catch (e) {
        await page.close().catch(() => {});
        ({ page, errors } = await openPage(ctx));
        try { await gotoAndSettle(page, t.route, 1500); if (t.modal != null) await openModal(page, t.modal); res = await page.evaluate(measure); } catch (e2) { errorsAll.push(`${t.name} ${theme} ${width}: ölçülemedi (${e2.message.slice(0, 60)})`); continue; }
      }
      screens++; elements += res.checked; imageSkipped += res.image;
      for (const i of res.issues) {
        const key = `${theme} | ${i.sel} | ${i.text}`;
        if (!allIssues.has(key)) allIssues.set(key, { ...i, theme, width, lang, where: t.name });
      }
      if (errors.length) { errorsAll.push(`${t.name} ${theme} ${width}: ${errors.join(' || ')}`); errors.length = 0; }
    }
    await ctx.close();
  }
}
await browser.close();

console.log(`\nKONTRAST RAPORU (${BASE})`);
console.log(`Taranan ekran: ${screens} · ölçülen metin öğesi: ${elements} · görsel üstü (ölçülemedi): ${imageSkipped} · açılamayan pencere: ${skippedModals}`);
console.log(`Sorun: ${allIssues.size}`);
for (const i of allIssues.values()) console.log(`  ✘ ${i.where} [${i.theme} ${i.width}px] ${i.ratio}:1 (gerekli ${i.need}) "${i.text}" ${i.fg} / ${i.bg} — ${i.sel}`);
if (errorsAll.length) { console.log(`\nKonsol hataları (${errorsAll.length}):`); errorsAll.slice(0, 30).forEach((e) => console.log('  ! ' + e)); }
process.exit(allIssues.size ? 1 : 0);
