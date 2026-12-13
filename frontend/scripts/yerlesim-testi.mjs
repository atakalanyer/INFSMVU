#!/usr/bin/env node
/**
 * YERLEŞİM TESTİ — her sayfa ve açılır pencere için şu hataları arar:
 *   1) yatay taşma (sayfa ekrandan geniş)          2) kesilen metin (… olmadan kırpılmış yazı)
 *   3) üst üste binen kardeş öğeler (esnek/ızgara düzeninde çakışan kutular)
 * Genişlikler: 360, 390, 768, 820, 1024, 1280, 1440 · Diller: TR / EN / AR (RTL)
 *
 * Çalıştırma (frontend klasöründe; sahte adresli geliştirme sunucusu açıkken, bkz. test-ortami.mjs):
 *   node scripts/yerlesim-testi.mjs                  tümü
 *   node scripts/yerlesim-testi.mjs /alan /ayarlar/hesap
 *   Ortam: WIDTHS=360,1280  LANGS=tr,ar  THEMES=light,dark  SIZES=320x568,390x844 (genişlik×yükseklik; verilirse WIDTHS yerine)
 *          SHOTS=<klasör> (her ekranın görüntüsünü kaydeder)
 * Ek denetimler: 4) avatar baş harfleri dairenin ortasında  5) ekran kenarına yapışık metin (telefonda <4px)
 *   Git Bash'te yol argümanı verirken: MSYS_NO_PATHCONV=1 node scripts/yerlesim-testi.mjs /alan
 * Çıkış kodu: sorun varsa 1.
 */
import { chromium } from 'playwright';
import { mkdirSync } from 'node:fs';
import { join } from 'node:path';
import { BASE, MODALS, PUBLIC_ROUTES, ROUTES, chromePath, gotoAndSettle, newContext, openModal, openPage } from './test-ortami.mjs';

const only = process.argv.slice(2).filter((a) => a.startsWith('/'));
const SIZES = process.env.SIZES ? process.env.SIZES.split(',').map((s) => s.split('x').map(Number)) : (process.env.WIDTHS || '360,390,768,820,1024,1280,1440').split(',').map((w) => [Number(w), undefined]);
const WIDTHS = SIZES.map(([w, h]) => (h ? `${w}x${h}` : w));
const SHOTS = process.env.SHOTS || '';
if (SHOTS) mkdirSync(SHOTS, { recursive: true });
const LANGS = (process.env.LANGS || 'tr,en,ar').split(',');
const THEMES = (process.env.THEMES || 'light').split(',');

function scan() {
  const out = { overflow: null, clipped: [], overlap: [] };
  const iw = window.innerWidth;
  const desc = (el) => {
    const parts = [];
    for (let x = el; x && x !== document.body && parts.length < 3; x = x.parentElement) parts.unshift(x.tagName.toLowerCase() + (x.classList.length ? '.' + [...x.classList].slice(0, 2).join('.') : ''));
    return parts.join(' > ');
  };
  const visible = (el) => {
    const cs = getComputedStyle(el);
    if (cs.display === 'none' || cs.visibility === 'hidden' || Number(cs.opacity) === 0) return false;
    const r = el.getBoundingClientRect();
    return r.width > 0 && r.height > 0;
  };
  // 1) yatay taşma
  const sw = document.documentElement.scrollWidth;
  if (sw > iw + 1) {
    const bad = [...document.querySelectorAll('body *')].filter((el) => {
      const r = el.getBoundingClientRect();
      if (!(r.width > 0) || getComputedStyle(el).position === 'fixed') return false;
      return r.right > iw + 2 || r.left < -2;
    }).filter((el) => ![...el.children].some((c) => { const r = c.getBoundingClientRect(); return r.right > iw + 2 || r.left < -2; }))
      .slice(0, 4).map((el) => `${desc(el)} [${Math.round(el.getBoundingClientRect().left)}…${Math.round(el.getBoundingClientRect().right)}]`);
    out.overflow = `${sw}>${iw} ${bad.join(' | ')}`;
  }
  // 2) kesilen metin: içeriği kutusundan taşan, taşması gizlenmiş ve … kullanılmamış metin öğeleri
  const textEls = [...document.querySelectorAll('body *')].filter((el) => [...el.childNodes].some((n) => n.nodeType === 3 && n.nodeValue.trim().length > 1));
  for (const el of textEls) {
    if (!visible(el) || el.closest('[aria-hidden="true"], .sr-only, .visually-hidden, .ekran-testi-yoksay, textarea, .ProseMirror, select, option')) continue;
    const cs = getComputedStyle(el);
    const clips = (s) => s === 'hidden' || s === 'clip';
    if (cs.textOverflow === 'ellipsis' || cs.webkitLineClamp !== 'none' && cs.webkitLineClamp) continue;
    // Metnin gerçek kutusu (süs/pseudo öğeler sayılmaz)
    const range = document.createRange(); range.selectNodeContents(el);
    const tr = range.getBoundingClientRect();
    const er = el.getBoundingClientRect();
    let clipped = false;
    if ((clips(cs.overflowX) && (tr.right > er.right + 2 || tr.left < er.left - 2)) || (clips(cs.overflowY) && (tr.bottom > er.bottom + 3 || tr.top < er.top - 3))) clipped = true;
    // Ata kırpıyor mu? Arada kaydırılabilir bir kapsayıcı varsa kırpılmış sayılmaz (kaydırarak erişilir)
    if (!clipped) {
      for (let p = el.parentElement, d = 0; p && p !== document.body && d < 4; p = p.parentElement, d++) {
        const pcs = getComputedStyle(p);
        if (/auto|scroll/.test(pcs.overflowX + pcs.overflowY)) break;
        if (clips(pcs.overflowX) || clips(pcs.overflowY)) {
          const pr = p.getBoundingClientRect();
          if (tr.right > pr.right + 2 || tr.left < pr.left - 2 || tr.bottom > pr.bottom + 3) clipped = true;
          break;
        }
      }
    }
    if (clipped) out.clipped.push(`${desc(el)} "${el.textContent.trim().slice(0, 30)}"`);
  }
  // 3) üst üste binen kardeşler (esnek / ızgara düzeni)
  for (const parent of document.querySelectorAll('body *')) {
    const pcs = getComputedStyle(parent);
    if (!/flex|grid/.test(pcs.display) || parent.children.length < 2 || !visible(parent)) continue;
    if (parent.closest('[aria-hidden="true"], .ekran-testi-yoksay, svg')) continue;
    const kids = [...parent.children].filter((c) => {
      if (!visible(c)) return false;
      const cs = getComputedStyle(c);
      return cs.position === 'static' || cs.position === 'relative' || cs.position === 'sticky';
    }).map((c) => ({ c, r: c.getBoundingClientRect() }));
    for (let i = 0; i < kids.length; i++) {
      for (let j = i + 1; j < kids.length; j++) {
        const a = kids[i].r; const b = kids[j].r;
        const ox = Math.min(a.right, b.right) - Math.max(a.left, b.left);
        const oy = Math.min(a.bottom, b.bottom) - Math.max(a.top, b.top);
        if (ox > 3 && oy > 3) {
          // Negatif kenar boşluğuyla bilinçli bindirme (yığılmış avatarlar vb.) hariç
          const mA = parseFloat(getComputedStyle(kids[j].c).marginInlineStart || 0) + parseFloat(getComputedStyle(kids[j].c).marginTop || 0);
          if (mA < 0) continue;
          out.overlap.push(`${desc(parent)} :: ${kids[i].c.className || kids[i].c.tagName} ⟷ ${kids[j].c.className || kids[j].c.tagName} (${Math.round(ox)}×${Math.round(oy)})`);
        }
      }
    }
  }
  // 4) avatar baş harfleri dairenin ortasında
  out.avatar = [];
  for (const f of document.querySelectorAll('.avatar > .avatar__fallback')) {
    if (!visible(f)) continue;
    const a = f.parentElement.getBoundingClientRect(); if (a.width < 18) continue;
    const rg = document.createRange(); rg.selectNodeContents(f); const t = rg.getBoundingClientRect();
    const dy = t.top + t.height / 2 - (a.top + a.height / 2); const dx = t.left + t.width / 2 - (a.left + a.width / 2);
    if (Math.abs(dy) > Math.max(1.5, a.width * 0.06) || Math.abs(dx) > 1.5) out.avatar.push(`${desc(f.parentElement)} (${Math.round(dx)},${Math.round(dy)}@${Math.round(a.width)})`);
  }
  // 5) telefonda ekran kenarına yapışık metin (kaydırılabilir şeritler hariç)
  out.edge = [];
  if (iw <= 480) {
    for (const el of textEls) {
      if (!visible(el) || el.closest('[aria-hidden="true"], .sr-only, .visually-hidden, .ekran-testi-yoksay, .sed, .sv, svg')) continue;
      let scroller = false;
      for (let p = el.parentElement; p && p !== document.body; p = p.parentElement) { const pcs = getComputedStyle(p); if (/auto|scroll/.test(pcs.overflowX) && p.scrollWidth > p.clientWidth + 1) { scroller = true; break; } }
      if (scroller) continue;
      const rg = document.createRange(); rg.selectNodeContents(el); const t = rg.getBoundingClientRect();
      if (t.width > 0 && t.bottom > 0 && t.top < innerHeight && (t.left < 4 || t.right > iw - 4)) out.edge.push(`${desc(el)} "${el.textContent.trim().slice(0, 24)}" [${Math.round(t.left)}…${Math.round(t.right)}]`);
    }
  }
  out.avatar = [...new Set(out.avatar)].slice(0, 8);
  out.edge = [...new Set(out.edge)].slice(0, 8);
  out.clipped = [...new Set(out.clipped)].slice(0, 12);
  out.overlap = [...new Set(out.overlap)].slice(0, 12);
  return out;
}

const browser = await chromium.launch({ executablePath: chromePath() });
const targets = [];
for (const r of [...ROUTES, ...PUBLIC_ROUTES]) if (!only.length || only.includes(r)) targets.push({ route: r, modal: null, name: r });
for (const [r, sel, name] of MODALS) if (!only.length || only.includes(r)) targets.push({ route: r, modal: sel, name: `${r} [${name}]` });

let screens = 0; let skipped = 0;
const issues = new Map();
const add = (kind, key, where) => { const k = `${kind}|${key}`; if (!issues.has(k)) issues.set(k, { kind, key, where: [] }); const it = issues.get(k); if (it.where.length < 6) it.where.push(where); };
for (const lang of LANGS) for (const theme of THEMES) for (const [width, height] of SIZES) {
  for (const loggedIn of [true, false]) {
    const group = targets.filter((t) => PUBLIC_ROUTES.includes(t.route) !== loggedIn);
    if (!group.length) continue;
    const ctx = await newContext(browser, { width, height, theme, lang, loggedIn });
    let { page } = await openPage(ctx);
    for (const t of group) {
      let r;
      try {
        await gotoAndSettle(page, t.route, Number(process.env.WAIT || 900));
        if (t.modal != null && !(await openModal(page, t.modal))) { skipped++; continue; }
        r = await page.evaluate(scan);
      } catch (e) {
        // Sekme çöktüyse (bellek) yenisini aç ve bu ekranı bir kez daha dene
        await page.close().catch(() => {});
        ({ page } = await openPage(ctx));
        try { await gotoAndSettle(page, t.route, 1500); if (t.modal != null) await openModal(page, t.modal); r = await page.evaluate(scan); } catch (e2) { add('HATA', `${t.name}: ${e2.message.slice(0, 80)}`, `${width}px ${lang}`); continue; }
      }
      screens++;
      const where = `${t.name} ${width}${height ? `x${height}` : 'px'} ${lang} ${theme}`;
      if (SHOTS) await page.screenshot({ path: join(SHOTS, `${(t.name.replace(/[^a-z0-9]+/gi, '_') || 'ana')}-${width}x${height || 0}-${theme}-${lang}.png`) }).catch(() => {});
      r.avatar.forEach((c) => add('AVATAR', c, where));
      r.edge.forEach((c) => add('KENAR', c, where));
      if (r.overflow) add('TAŞMA', `${t.name}: ${r.overflow.split(' ').slice(1).join(' ') || r.overflow}`, where);
      r.clipped.forEach((c) => add('KESİK', c, where));
      r.overlap.forEach((o) => add('ÇAKIŞMA', o, where));
    }
    await ctx.close();
  }
}
await browser.close();
console.log(`\nYERLEŞİM RAPORU (${BASE})`);
console.log(`Taranan ekran: ${screens} (genişlik: ${WIDTHS.join(', ')} · dil: ${LANGS.join(', ')}) · açılamayan pencere: ${skipped}`);
console.log(`Sorun: ${issues.size}`);
for (const i of issues.values()) console.log(`  ✘ ${i.kind}: ${i.key}\n      ↳ ${i.where.join(' · ')}`);
process.exit(issues.size ? 1 : 0);
