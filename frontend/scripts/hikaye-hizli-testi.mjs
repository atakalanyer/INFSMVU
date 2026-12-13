#!/usr/bin/env node
/**
 * HİKÂYE HIZLI TESTİ (Görev 8) — hedefli ölçümler, sahte Supabase ile.
 *  İş 1: Gönderi fotoğraf kutusu oranı yalnızca fotoğraf oranına bağlı (4:5…1.91:1), zoom/pencere boyutundan bağımsız; kırpma yok.
 *  İş 2: Hikâye ekleme sekmeleri (HİKÂYE · BUMERANG · Aa YAZI) her zaman var (kamera API'si yokken de), 320px'de taşmıyor.
 *  İş 3: Hikâye editöründe fotoğrafın sol/sağ boşluğu 0 px (5 oran × 5 ekran).
 *  İş 5: Avatar halkaları eş merkezli (4 yönde eşit kalınlık).
 * Çalıştırma: sahte sunucu açıkken  node scripts/hikaye-hizli-testi.mjs   (OUT=klasör, THEMES=light,dark)
 */
import { chromium } from 'playwright';
import { mkdirSync } from 'node:fs';
import { join } from 'node:path';
import { BASE, OTHER, chromePath, newContext, openPage } from './test-ortami.mjs';

const OUT = process.env.OUT || 'hikaye-hizli-ekran';
const THEMES = (process.env.THEMES || 'light,dark').split(',');
mkdirSync(OUT, { recursive: true });
const fails = [];
let checks = 0;
const ok = (c, m) => { checks += 1; if (!c) { fails.push(m); console.log('  ✗', m); } else if (process.env.VERBOSE) console.log('  ✓', m); };
const r2 = (v) => Math.round(v * 100) / 100;

async function jpeg(page, w, h) {
  const b64 = await page.evaluate(([W, H]) => {
    const c = document.createElement('canvas'); c.width = W; c.height = H;
    const g = c.getContext('2d'); const gr = g.createLinearGradient(0, 0, W, H); gr.addColorStop(0, '#2b6cb0'); gr.addColorStop(1, '#f5af19');
    g.fillStyle = gr; g.fillRect(0, 0, W, H); g.fillStyle = '#fff'; g.font = `bold ${Math.round(Math.min(W, H) / 6)}px sans-serif`; g.fillText('FSMVÜ', W * 0.1, H * 0.55);
    return c.toDataURL('image/jpeg', 0.85).split(',')[1];
  }, [w, h]);
  return Buffer.from(b64, 'base64');
}
const RATIOS = { '9:16': [540, 960], '3:4': [720, 960], '1:1': [800, 800], '4:3': [960, 720], '16:9': [1280, 720], '3:1': [1500, 500], '1:3': [400, 1200] };
const clampR = (r) => Math.min(1.91, Math.max(0.8, r));

/* ------------------------------- İş 1 ------------------------------- */
async function post(browser) {
  const ZOOMS = [0.67, 0.8, 1, 1.25, 1.5];
  const WIDTHS = [360, 390, 768, 1280, 1920];
  for (const theme of THEMES) {
    for (const W of WIDTHS) {
      for (const z of ZOOMS) {
        if (theme === 'dark' && z !== 1) continue; // koyu modda yalnız 100%
        const H = W <= 430 ? 844 : 900;
        // Tarayıcı yakınlaştırması = CSS görünüm alanı W/z × H/z, deviceScaleFactor z
        const ctx = await newContext(browser, { width: Math.round(W / z), height: Math.round(H / z), theme });
        const { page } = await openPage(ctx);
        await page.goto(`${BASE}/gonderi-ekle`, { waitUntil: 'domcontentloaded' });
        await page.waitForTimeout(900);
        for (const [name, [w, h]] of Object.entries(RATIOS)) {
          if (z !== 1 && !['3:4', '16:9', '1:3'].includes(name)) continue;
          const buf = await jpeg(page, w, h);
          // önceki fotoğrafları kaldır
          await page.evaluate(() => { document.querySelectorAll('.cmp__thumb-x, [aria-label*="Kaldır"], [aria-label*="Remove"]').forEach((b) => b.click()); });
          await page.locator('input[type=file][accept^="image/jpeg"]').first().setInputFiles([{ name: `${name.replace(':', 'x')}.jpg`, mimeType: 'image/jpeg', buffer: buf }]);
          await page.locator('.pcar__track').first().waitFor({ timeout: 6000 }).catch(() => {});
          await page.waitForTimeout(350);
          const m = await page.evaluate(() => {
            const t = [...document.querySelectorAll('.pcar__track')].pop(); if (!t) return null;
            const b = t.getBoundingClientRect(); const img = t.querySelector('img'); const s = t.querySelector('.pcar__slide');
            const st = getComputedStyle(img);
            return { r: b.width / b.height, fit: st.objectFit, mh: getComputedStyle(t).maxHeight, bg: getComputedStyle(s, '::before').content, n: document.querySelectorAll('.cmp__media li, .cmp__thumbs li').length };
          });
          const want = clampR(w / h);
          const tag = `İş1 ${W}px zoom${Math.round(z * 100)}% ${theme} ${name}`;
          ok(m && Math.abs(m.r - want) < 0.02, `${tag}: kutu oranı ${m ? r2(m.r) : '-'} = beklenen ${r2(want)}`);
          ok(m && m.fit === 'contain', `${tag}: fotoğraf kırpılmıyor (object-fit ${m?.fit})`);
          ok(m && m.bg !== 'none', `${tag}: kenarlarda bulanık arka plan var`);
          if (W === 1280 && z === 1 && name === '1:3') await page.locator('.pcar').last().screenshot({ path: join(OUT, `is1-onizleme-${theme}.png`) });
          await page.reload({ waitUntil: 'domcontentloaded' }); await page.waitForTimeout(700);
        }
        await ctx.close();
      }
    }
  }
}

/* ------------------------------- İş 2 ------------------------------- */
async function tabs(browser) {
  for (const [W, H] of [[320, 568], [360, 640], [390, 844], [1280, 800]]) {
    for (const lang of ['tr', 'ar']) {
      for (const theme of THEMES) {
        for (const noCam of [false, true]) {
          if (lang === 'ar' && theme === 'dark') continue;
          const ctx = await newContext(browser, { width: W, height: H, theme, lang });
          // http://192.168.x.x gibi güvenli olmayan bağlam: navigator.mediaDevices yoktur
          if (noCam) await ctx.addInitScript(() => { try { Object.defineProperty(Navigator.prototype, 'mediaDevices', { get: () => undefined, configurable: true }); } catch { /* */ } });
          const { page } = await openPage(ctx);
          await page.goto(`${BASE}/`, { waitUntil: 'domcontentloaded' });
          await page.waitForTimeout(1100);
          await page.locator('.rail__plus').first().click();
          await page.locator('.sed__pick').waitFor({ timeout: 8000 });
          await page.waitForTimeout(300);
          const m = await page.evaluate(() => {
            const bar = document.querySelector('.sed__modes'); const bs = [...bar.querySelectorAll('button')];
            return { n: bs.length, txt: bs.map((b) => b.textContent.trim()), out: bs.filter((b) => { const r = b.getBoundingClientRect(); return r.left < -0.5 || r.right > innerWidth + 0.5; }).length, sw: bar.scrollWidth, cw: bar.clientWidth };
          });
          const tag = `İş2 ${W}x${H} ${lang} ${theme}${noCam ? ' (kamera API yok)' : ''}`;
          ok(m.n === 3, `${tag}: 3 sekme var (${m.txt.join(' | ')})`);
          ok(m.out === 0 && m.sw <= m.cw + 1, `${tag}: sekmeler taşmıyor (${m.sw}/${m.cw})`);
          if (noCam) {
            await page.locator('.sed__modes button').nth(1).click();
            await page.waitForTimeout(250);
            ok(await page.locator('.sed__err').isVisible(), `${tag}: Bumerang'a basınca açıklama mesajı görünüyor`);
          }
          if (W <= 390 && noCam) await page.screenshot({ path: join(OUT, `is2-${W}-${lang}-${theme}.png`) });
          await ctx.close();
        }
      }
    }
  }
}

/* ------------------------------- İş 3 ------------------------------- */
async function storyFit(browser) {
  for (const [W, H] of [[360, 640], [390, 844], [412, 915], [430, 932], [1280, 800]]) {
    for (const theme of THEMES) {
      const ctx = await newContext(browser, { width: W, height: H, theme });
      const { page } = await openPage(ctx);
      for (const name of ['9:16', '3:4', '1:1', '4:3', '16:9']) {
        const [w, h] = RATIOS[name];
        const buf = await jpeg(page, w, h);
        await page.goto(`${BASE}/`, { waitUntil: 'domcontentloaded' });
        await page.waitForTimeout(1000);
        await page.locator('.rail__plus').first().click();
        await page.locator('.sed__pick').waitFor({ timeout: 8000 });
        await page.locator('.sed input[type=file][multiple]').first().setInputFiles([{ name: 'a.jpg', mimeType: 'image/jpeg', buffer: buf }]);
        await page.locator('.sed__canvas').waitFor();
        await page.waitForTimeout(600);
        const m = await page.evaluate(() => {
          const c = document.querySelector('.sed__canvas').getBoundingClientRect();
          const img = document.querySelector('.sed__canvas img').getBoundingClientRect();
          const vl = Math.max(0, c.left); const vr = Math.min(innerWidth, c.right);
          return { l: img.left - vl, r: vr - img.right, cl: c.left, cr: c.right, cw: c.width, vw: vr - vl, top: img.top, bot: img.bottom, ch: c.height };
        });
        const tag = `İş3 ${W}x${H} ${theme} ${name}`;
        ok(Math.abs(m.l) < 1 && Math.abs(m.r) < 1, `${tag}: fotoğraf yan boşluğu sol=${r2(m.l)} sağ=${r2(m.r)} px`);
        ok(m.cl >= -0.5 && m.cr <= W + 0.5, `${tag}: editör tuvali yatayda tam görünüyor (izleyiciyle aynı = WYSIWYG) (${r2(m.cl)}…${r2(m.cr)})`);
        if (['9:16', '16:9'].includes(name) && W !== 412) await page.screenshot({ path: join(OUT, `is3-${W}-${theme}-${name.replace(':', 'x')}.png`) });
      }
      await ctx.close();
    }
  }
}

/* ------------------------------- İş 5 ------------------------------- */
async function rings(browser) {
  for (const [W, H] of [[360, 640], [390, 844], [430, 932], [1280, 800]]) {
    for (const theme of THEMES) {
      const ctx = await newContext(browser, { width: W, height: H, theme });
      const { page } = await openPage(ctx);
      for (const path of ['/', `/profil/${OTHER}`, '/profil', '/kisiler', '/mesajlar']) {
        await page.goto(`${BASE}${path}`, { waitUntil: 'domcontentloaded' });
        await page.waitForTimeout(1100);
        const bad = await page.evaluate(() => {
          const out = []; let n = 0;
          for (const ring of document.querySelectorAll('.rail__ring, .pf-avatar__ring, .profile__story, .sv__peerring')) {
            const av = ring.querySelector(':scope > .avatar'); if (!av || !ring.offsetParent) continue;
            const a = av.getBoundingClientRect(); const r = ring.getBoundingClientRect(); n += 1;
            const g = [a.left - r.left, r.right - a.right, a.top - r.top, r.bottom - a.bottom];
            if (Math.max(...g) - Math.min(...g) > 0.75 || Math.abs(a.width - a.height) > 0.5) out.push(`${ring.className.split(' ')[0]} ${g.map((v) => v.toFixed(1)).join('/')} av=${a.width.toFixed(1)}x${a.height.toFixed(1)}`);
            const img = av.querySelector('img, .avatar__fallback'); if (img) { const b = img.getBoundingClientRect(); if (Math.abs((b.left + b.right) / 2 - (r.left + r.right) / 2) > 0.75 || Math.abs((b.top + b.bottom) / 2 - (r.top + r.bottom) / 2) > 0.75) out.push(`${ring.className.split(' ')[0]} içerik merkez dışı`); }
          }
          return { n, out };
        });
        ok(bad.out.length === 0, `İş5 ${W}x${H} ${theme} ${path}: ${bad.n} halka eş merkezli${bad.out.length ? ` — ${bad.out.join('; ')}` : ''}`);
        if (W === 390 && path.startsWith('/profil/')) await page.screenshot({ path: join(OUT, `is5-profil-${theme}.png`) });
      }
      await ctx.close();
    }
  }
}

const browser = await chromium.launch({ executablePath: chromePath() });
const ONLY = process.env.ONLY || '';
try {
  if (!ONLY || ONLY.includes('1')) { console.log('İş 1 — gönderi fotoğraf kutusu'); await post(browser); }
  if (!ONLY || ONLY.includes('2')) { console.log('İş 2 — hikâye sekmeleri'); await tabs(browser); }
  if (!ONLY || ONLY.includes('3')) { console.log('İş 3 — hikâye yan boşluk'); await storyFit(browser); }
  if (!ONLY || ONLY.includes('5')) { console.log('İş 5 — avatar halkaları'); await rings(browser); }
} finally { await browser.close(); }
console.log(`\n${checks} ölçüm, ${fails.length} hata`);
process.exit(fails.length ? 1 : 0);
