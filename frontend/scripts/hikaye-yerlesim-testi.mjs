#!/usr/bin/env node
/**
 * HİKÂYE EDİTÖRÜ YERLEŞİM TESTİ — "tek parça çerçeve" kuralını KOD İLE ÖLÇER (sahte Supabase, gerçek veriye dokunmaz).
 *  - <700px: editör çerçevesi viewport ile birebir aynı (0,0,w,h).
 *  - ≥700px: çerçeve ortada, 9:16 (±1px), yüksekliği viewport yüksekliğine eşit.
 *  - Alt çubuk, paylaş oku, "Hikâyelerin", açıklama alanı, araç sütunu, geri düğmesi çerçevenin İÇİNDE.
 *  - Hiçbir düğme viewport dışında değil, hiçbiri bir başkasının üstüne binmiyor.
 *  - Ekran görüntüsünde çerçevenin 4 kenarında ve fotoğraf alanında düz siyah/gri/beyaz şerit yok (piksel örnekleme).
 *  - Yazı paneli açılınca panel çerçevenin içinde, alt çubuk gizli.
 *
 * Çalıştırma (frontend klasöründe; sahte sunucu açıkken, bkz. test-ortami.mjs):
 *   node scripts/hikaye-yerlesim-testi.mjs
 *   Ortam: OUT=<klasör>, SIZES=360x640,..., THEMES=light,dark, LANGS=tr,ar
 * Çıkış kodu: sorun varsa 1.
 */
import { chromium } from 'playwright';
import { mkdirSync } from 'node:fs';
import { join } from 'node:path';
import { BASE, chromePath, newContext, openPage } from './test-ortami.mjs';

const OUT = process.env.OUT || 'hikaye-yerlesim';
const SIZES = (process.env.SIZES || '360x640,390x844,430x932,466x651,540x960,768x1024,1024x768,1280x800,1440x900,1920x1080').split(',').map((s) => s.split('x').map(Number));
const THEMES = (process.env.THEMES || 'light,dark').split(',');
const LANGS = (process.env.LANGS || 'tr,ar').split(',');
mkdirSync(OUT, { recursive: true });

const fails = [];
let passed = 0;
const ok = (cond, msg) => { if (cond) passed += 1; else { fails.push(msg); console.log('  ✗', msg); } };

/** Ekran görüntüsünü tarayıcıda çözüp kenar şeritlerini ve fotoğraf alanını inceler. */
async function analyse(page, png, f) {
  return page.evaluate(async ({ b64, f }) => {
    const img = await createImageBitmap(await (await fetch(`data:image/png;base64,${b64}`)).blob());
    const c = new OffscreenCanvas(img.width, img.height);
    const g = c.getContext('2d');
    g.drawImage(img, 0, 0);
    const k = img.width / innerWidth; // ekran yoğunluğu
    const band = (x, y, w, h) => {
      const d = g.getImageData(Math.round(x * k), Math.round(y * k), Math.max(1, Math.round(w * k)), Math.max(1, Math.round(h * k))).data;
      const n = d.length / 4; const m = [0, 0, 0]; const q = [0, 0, 0];
      for (let i = 0; i < d.length; i += 4) for (let j = 0; j < 3; j += 1) { m[j] += d[i + j]; q[j] += d[i + j] * d[i + j]; }
      const mean = m.map((v) => v / n); const sd = q.map((v, j) => Math.sqrt(Math.max(0, v / n - mean[j] * mean[j])));
      const lum = (mean[0] + mean[1] + mean[2]) / 3; const spread = Math.max(...mean) - Math.min(...mean);
      const flat = Math.max(...sd) < 2.5; // tek renk şerit
      const neutral = spread < 12 && (lum < 25 || lum > 230 || (lum > 100 && lum < 200 && spread < 6)); // siyah / beyaz / gri
      return { flat: flat && neutral, mean: mean.map(Math.round), sd: Math.round(Math.max(...sd) * 10) / 10 };
    };
    const t = 4;
    return {
      bottom: band(f.l + 2, f.b - t, f.w - 4, t), top: band(f.l + 2, f.t, f.w - 4, t),
      left: band(f.l, f.t + 2, t, f.h - 4), right: band(f.r - t, f.t + 2, t, f.h - 4),
      photo: band(f.l + f.w * 0.15, f.t + f.h * 0.35, f.w * 0.3, f.h * 0.25),
    };
  }, { b64: png.toString('base64'), f });
}

const R = (page, sels) => page.evaluate((list) => Object.fromEntries(list.map((s) => {
  const e = document.querySelector(s);
  if (!e || !e.offsetParent && getComputedStyle(e).position !== 'fixed') return [s, null];
  const b = e.getBoundingClientRect();
  return [s, { l: b.left, t: b.top, r: b.right, b: b.bottom, w: b.width, h: b.height }];
})), sels);
const inside = (a, f) => a && a.l >= f.l - 0.5 && a.t >= f.t - 0.5 && a.r <= f.r + 0.5 && a.b <= f.b + 0.5;

const browser = await chromium.launch({ executablePath: chromePath() });
try {
  const tmp = await browser.newPage();
  const jpeg = Buffer.from(await tmp.evaluate(() => {
    const c = document.createElement('canvas'); c.width = 1200; c.height = 900; const g = c.getContext('2d');
    const gr = g.createLinearGradient(0, 0, 1200, 900); gr.addColorStop(0, '#2b5876'); gr.addColorStop(0.5, '#c06c84'); gr.addColorStop(1, '#f5af19');
    g.fillStyle = gr; g.fillRect(0, 0, 1200, 900);
    return c.toDataURL('image/jpeg', 0.9).split(',')[1];
  }), 'base64');
  await tmp.close();

  for (const [w, h] of SIZES) for (const theme of THEMES) for (const lang of LANGS) {
    const tag = `${w}x${h}-${theme}-${lang}`;
    console.log(`▶ ${tag}`);
    const ctx = await newContext(browser, { width: w, height: h, theme, lang });
    const { page, errors } = await openPage(ctx);
    try {
      await page.goto(`${BASE}/`, { waitUntil: 'domcontentloaded' });
      await page.waitForTimeout(1200);
      await page.locator('.rail__plus').first().click();
      await page.locator('.sed__pick').waitFor({ timeout: 8000 });
      await page.locator('.sed input[type=file][multiple]').first().setInputFiles([{ name: 'a.jpg', mimeType: 'image/jpeg', buffer: jpeg }]);
      await page.locator('.sed__canvas').waitFor();
      await page.waitForTimeout(500);

      const S = ['.sed', '.sed__col', '.sed__canvas', '.sed__bottom', '.sed__bar', '.sed__go', '.sed__yours', '.sed__cap textarea', '.sed__rail', '.sed__back', '.sed__hist'];
      const r = await R(page, S);
      const f = r['.sed__col'];
      if (w < 700) {
        ok(Math.abs(f.l) < 0.5 && Math.abs(f.t) < 0.5 && Math.abs(f.w - w) < 0.5 && Math.abs(f.h - h) < 0.5, `${tag}: çerçeve = viewport (${f.l},${f.t},${f.w},${f.h})`);
        ok(Math.abs(r['.sed'].w - w) < 0.5 && Math.abs(r['.sed'].h - h) < 0.5, `${tag}: editör katmanı = viewport`);
      } else {
        ok(Math.abs(f.l + f.w / 2 - w / 2) <= 1, `${tag}: çerçeve ortalı (merkez ${Math.round(f.l + f.w / 2)} / ${w / 2})`);
        ok(Math.abs(f.w - (f.h * 9) / 16) <= 1, `${tag}: çerçeve 9:16 (${f.w.toFixed(1)}×${f.h.toFixed(1)})`);
        ok(Math.abs(f.h - h) < 0.5 && f.t >= -0.5, `${tag}: çerçeve yüksekliği = viewport (${f.h}/${h})`);
      }
      const cv = r['.sed__canvas'];
      // Görev 8: tuval izleyiciyle aynı 9:16 sığdırılır; dar ekranda tam genişlik, geniş ekranda tam yükseklik (dışı bulanık)
      ok(cv.l >= f.l - 0.5 && cv.r <= f.r + 0.5 && cv.t >= f.t - 0.5 && cv.b <= f.b + 0.5 && (Math.abs(cv.w - f.w) < 0.75 || Math.abs(cv.h - f.h) < 0.75), `${tag}: tuval çerçeveye sığıyor ve bir kenardan kenara (${Math.round(cv.w)}×${Math.round(cv.h)})`);
      for (const s of ['.sed__bottom', '.sed__bar', '.sed__go', '.sed__yours', '.sed__cap textarea', '.sed__rail', '.sed__back', '.sed__hist']) ok(inside(r[s], f), `${tag}: ${s} çerçevenin içinde`);
      const go = r['.sed__go']; const yo = r['.sed__yours'];
      ok(Math.abs((go.t + go.b) / 2 - (yo.t + yo.b) / 2) <= 1, `${tag}: "Hikâyelerin" ve paylaş oku aynı satırda ortalı`);
      ok(r['.sed__cap textarea'].b <= Math.min(go.t, yo.t), `${tag}: açıklama alanı çubuğun üstünde`);
      const side = lang === 'ar' ? r['.sed__rail'].l - f.l : f.r - r['.sed__rail'].r;
      ok(side >= 8 && side <= 20, `${tag}: araç sütunu ${lang === 'ar' ? 'solda' : 'sağda'} (${Math.round(side)}px)`);
      const pad = { l: r['.sed__cap textarea'].l - f.l, r: f.r - r['.sed__cap textarea'].r, b: f.b - Math.max(go.b, yo.b) };
      // Açıklama (Görev 6): başlangıç kenarında küçük tek satır; kapalıyken en fazla %72 genişlik (sağı öğe tutmaya açık)
      const st = lang === 'ar' ? pad.r : pad.l; const en = lang === 'ar' ? pad.l : pad.r;
      ok(st >= 12 && st <= 16.5 && en >= 12 && pad.b >= 8, `${tag}: alt kısım kenara yapışmıyor (başlangıç ${st}, son ${Math.round(en)}, alt ${pad.b})`);

      const geo = await page.evaluate(() => {
        const els = [...document.querySelectorAll('.sed button, .sed input, .sed textarea')].filter((e) => e.offsetParent && getComputedStyle(e).visibility !== 'hidden');
        const B = els.map((e) => e.getBoundingClientRect());
        let overlap = 0;
        for (let i = 0; i < B.length; i += 1) for (let j = i + 1; j < B.length; j += 1) {
          const a = B[i]; const b = B[j];
          if (els[i].contains(els[j]) || els[j].contains(els[i])) continue;
          if (a.left < b.right - 1 && b.left < a.right - 1 && a.top < b.bottom - 1 && b.top < a.bottom - 1) overlap += 1;
        }
        const out = B.filter((b) => b.left < -0.5 || b.top < -0.5 || b.right > innerWidth + 0.5 || b.bottom > innerHeight + 0.5).length;
        const below = document.elementFromPoint(innerWidth / 2, innerHeight * 0.45)?.closest('.sed__canvas, .sol');
        return { overlap, out, n: B.length, gestureFree: Boolean(below) };
      });
      ok(geo.overlap === 0 && geo.out === 0, `${tag}: ${geo.n} düğme — çakışma ${geo.overlap}, ekran dışı ${geo.out}`);
      ok(geo.gestureFree, `${tag}: fotoğrafın ortası jestlere açık (üstünde görünmez katman yok)`);
      ok(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth), `${tag}: yatay taşma yok`);

      const png = await page.screenshot({ path: join(OUT, `${tag}.png`) });
      const px = await analyse(page, png, f);
      for (const k of ['bottom', 'top', 'left', 'right', 'photo']) ok(!px[k].flat, `${tag}: ${k} kenarında düz şerit yok (ort ${px[k].mean}, sapma ${px[k].sd})`);

      // Yazı düzenleyici (satır içi): çerçevenin içinde, araçlar altta, alt çubuk gizlenir
      await page.locator('.sed__rail button').first().click();
      await page.locator('.sed__txta').waitFor();
      await page.waitForTimeout(300);
      const p2 = await R(page, ['.sed__tx', '.sed__txtools', '.sed__bottom']);
      ok(inside(p2['.sed__tx'], f) && Math.abs(p2['.sed__txtools'].b - f.b) < 1, `${tag}: yazı düzenleyici çerçevenin içinde, araçlar altta`);
      ok(!p2['.sed__bottom'], `${tag}: yazı düzenlerken alt çubuk gizli`);
      if (w === 466 || w === 1280) await page.screenshot({ path: join(OUT, `${tag}-panel.png`) });
      ok(!errors.length, `${tag}: konsolda hata yok${errors.length ? `: ${errors.join(' | ')}` : ''}`);
    } catch (e) {
      ok(false, `${tag}: ${e.message.split('\n')[0]}`);
    }
    await ctx.close();
  }
} finally {
  await browser.close();
}
console.log(`\nSONUÇ: ${passed} kontrol geçti, ${fails.length ? `${fails.length} sorun` : 'sorun yok'}  (ekran görüntüleri: ${OUT})`);
if (fails.length) { fails.forEach((f) => console.log(' -', f)); process.exit(1); }
