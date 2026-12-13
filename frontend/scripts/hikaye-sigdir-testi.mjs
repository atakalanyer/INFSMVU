#!/usr/bin/env node
/**
 * HİKÂYE "SIĞDIR" TESTİ — fotoğraf hiç kırpılmadan tam görünüyor mu, boşlukları bulanık kopya dolduruyor mu,
 * editörde görünen = izleyicide görünen mi? (sahte Supabase; gerçek veriye dokunmaz)
 *
 * Test fotoğrafları: 3:4, 9:16, 4:3, 1:1, panorama (4:1), çok dar dikey (1:4). Her birinde 6px KIRMIZI kenarlık
 * (dört kenarın da ekranda görünmesi = kırpma yok) ve YEŞİL işaret (editör ↔ izleyici konum karşılaştırması) vardır.
 *
 * Çalıştırma (frontend klasöründe; sahte sunucu açıkken): node scripts/hikaye-sigdir-testi.mjs
 * Ortam: OUT, SIZES=360x640,..., THEMES=light,dark, LANGS=tr,ar
 */
import { chromium } from 'playwright';
import { mkdirSync } from 'node:fs';
import { join } from 'node:path';
import { BASE, ME, chromePath, newContext, openPage } from './test-ortami.mjs';

const OUT = process.env.OUT || 'hikaye-sigdir';
const SIZES = (process.env.SIZES || '360x640,390x844,430x932,466x651,540x960,768x1024,1024x768,1280x800,1920x1080').split(',').map((s) => s.split('x').map(Number));
const THEMES = (process.env.THEMES || 'light,dark').split(',');
const LANGS = (process.env.LANGS || 'tr,ar').split(',');
const PHOTOS = [['3x4', 900, 1200], ['9x16', 900, 1600], ['4x3', 1200, 900], ['1x1', 1000, 1000], ['pano', 2400, 600], ['dar', 400, 1600]];
mkdirSync(OUT, { recursive: true });

const fails = [];
let passed = 0;
const ok = (cond, msg) => { if (cond) passed += 1; else { fails.push(msg); console.log('  ✗', msg); } };
const TOP = 56; const BOTTOM = 96; // StoryCreator TOP_PAD / BOTTOM_PAD ile aynı (Görev 6: alt bölüm inceldi)

/** Sayfada test fotoğrafı üretir: degrade + "çay bardağı" + kırmızı kenarlık + yeşil işaret. */
async function makePhoto(page, w, h) {
  const b64 = await page.evaluate(([W, H]) => {
    const c = document.createElement('canvas'); c.width = W; c.height = H; const g = c.getContext('2d');
    const gr = g.createLinearGradient(0, 0, W, H); gr.addColorStop(0, '#6b4f3a'); gr.addColorStop(0.5, '#c9a27e'); gr.addColorStop(1, '#3d5a73');
    g.fillStyle = gr; g.fillRect(0, 0, W, H);
    const m = Math.min(W, H);
    g.fillStyle = '#f2efe9'; g.beginPath(); g.ellipse(W / 2, H * 0.62, m * 0.32, m * 0.08, 0, 0, Math.PI * 2); g.fill(); // tabak
    g.fillStyle = 'rgba(255,255,255,.75)'; g.fillRect(W / 2 - m * 0.12, H * 0.62 - m * 0.34, m * 0.24, m * 0.34); // bardak
    g.fillStyle = '#9c2f12'; g.fillRect(W / 2 - m * 0.1, H * 0.62 - m * 0.24, m * 0.2, m * 0.22); // çay
    g.fillStyle = '#00ff00'; g.fillRect(W * 0.1, H * 0.1, m * 0.08, m * 0.08); // yeşil işaret
    g.strokeStyle = '#ff0000'; g.lineWidth = Math.max(8, Math.max(W, H) * 0.012); g.strokeRect(g.lineWidth / 2, g.lineWidth / 2, W - g.lineWidth, H - g.lineWidth);
    return c.toDataURL('image/jpeg', 0.92).split(',')[1];
  }, [w, h]);
  return Buffer.from(b64, 'base64');
}

/** Ekran görüntüsünü tarayıcıda çözer: kenar şeritleri, kırmızı kenarlık görünürlüğü, yeşil işaretin merkezi. */
async function pixels(page, png, f, c) {
  return page.evaluate(async ({ b64, f, c }) => {
    const img = await createImageBitmap(await (await fetch(`data:image/png;base64,${b64}`)).blob());
    const cv = new OffscreenCanvas(img.width, img.height); const g = cv.getContext('2d'); g.drawImage(img, 0, 0);
    const k = img.width / innerWidth;
    const get = (x, y, w, h) => g.getImageData(Math.round(x * k), Math.round(y * k), Math.max(1, Math.round(w * k)), Math.max(1, Math.round(h * k))).data;
    const flat = (x, y, w, h) => {
      const d = get(x, y, w, h); const n = d.length / 4; const m = [0, 0, 0]; const q = [0, 0, 0];
      for (let i = 0; i < d.length; i += 4) for (let j = 0; j < 3; j += 1) { m[j] += d[i + j]; q[j] += d[i + j] ** 2; }
      const mean = m.map((v) => v / n); const sd = Math.max(...q.map((v, j) => Math.sqrt(Math.max(0, v / n - mean[j] ** 2))));
      const lum = (mean[0] + mean[1] + mean[2]) / 3; const spread = Math.max(...mean) - Math.min(...mean);
      return sd < 2.5 && spread < 12 && (lum < 25 || lum > 230 || spread < 6);
    };
    const red = (x, y, w, h) => { // kırmızı kenarlık oranı
      const d = get(x, y, w, h); let n = 0; let r = 0;
      for (let i = 0; i < d.length; i += 4) { n += 1; if (d[i] > 45 && d[i] > 2.4 * Math.max(d[i + 1], d[i + 2], 8)) r += 1; }
      return r / n;
    };
    const t = 4;
    const out = { edges: { bottom: flat(f.l + 2, f.b - t, f.w - 4, t), top: flat(f.l + 2, f.t, f.w - 4, t), left: flat(f.l, f.t + 2, t, f.h - 4), right: flat(f.r - t, f.t + 2, t, f.h - 4) } };
    if (c) {
      const bw = Math.max(2, Math.min(c.w, c.h) * 0.008);
      const L = Math.max(f.l, c.l); const R = Math.min(f.r, c.r); const T = Math.max(f.t, c.t); const B = Math.min(f.b, c.b);
      out.red = { top: red(L + 8, c.t + 0.5, R - L - 16, bw), bottom: red(L + 8, c.b - bw - 0.5, R - L - 16, bw), left: red(c.l + 0.5, T + 8, bw, B - T - 16), right: red(c.r - bw - 0.5, T + 8, bw, B - T - 16) };
    }
    // yeşil işaretin merkezi (tüm ekranda)
    const d = g.getImageData(0, 0, img.width, img.height).data; let sx = 0; let sy = 0; let n = 0;
    for (let y = 0; y < img.height; y += 2) for (let x = 0; x < img.width; x += 2) { const i = (y * img.width + x) * 4; if (d[i + 1] > 170 && d[i] < 90 && d[i + 2] < 90) { sx += x; sy += y; n += 1; } }
    out.green = n > 4 ? { x: sx / n / k, y: sy / n / k, n } : null;
    return out;
  }, { b64: png.toString('base64'), f, c });
}

/** Editördeki fotoğrafın görünen (contain) dikdörtgeni ve diğer ölçüler. */
const measure = (page) => page.evaluate(() => {
  const r = (e) => { if (!e) return null; const b = e.getBoundingClientRect(); return { l: b.left, t: b.top, r: b.right, b: b.bottom, w: b.width, h: b.height }; };
  const img = document.querySelector('.sed__canvas > img');
  const box = r(img); const nw = img.naturalWidth; const nh = img.naturalHeight;
  const s = Math.min(box.w / nw, box.h / nh); const w = nw * s; const h = nh * s;
  const content = { l: box.l + (box.w - w) / 2, t: box.t + (box.h - h) / 2, w, h };
  content.r = content.l + w; content.b = content.t + h;
  const tops = [...document.querySelectorAll('.sed__top button')].map(r);
  return {
    f: r(document.querySelector('.sed__col')), cv: r(document.querySelector('.sed__canvas')), bg: r(document.querySelector('.sed__canvas > .sv__mbg')),
    content, nw, nh, cap: r(document.querySelector('.sed__cap textarea')), bar: r(document.querySelector('.sed__bar')),
    topB: Math.max(...tops.map((x) => x.b)), fitOn: document.querySelector('.sed__fitbtn')?.getAttribute('aria-pressed'),
  };
});

async function openEditorWith(page, files) {
  await page.goto(`${BASE}/`, { waitUntil: 'domcontentloaded' });
  await page.waitForTimeout(1200);
  await page.locator('.rail__plus').first().click();
  await page.locator('.sed__pick').waitFor({ timeout: 8000 });
  await page.locator('.sed input[type=file][multiple]').first().setInputFiles(files);
  await page.locator('.sed__canvas > img').waitFor();
  await page.waitForTimeout(600);
}
async function goSlide(page, i) {
  if ((await page.locator('.sed__chev').getAttribute('aria-expanded')) !== 'true') await page.locator('.sed__chev').click();
  await page.locator('.sed__count').click();
  await page.locator('.sed__slide > button').nth(i).click();
  await page.locator('.sed__sheet .sed__chip--ok').click();
  await page.waitForTimeout(350);
}

const browser = await chromium.launch({ executablePath: chromePath() });
try {
  const tmp = await browser.newPage();
  const photos = [];
  for (const [name, w, h] of PHOTOS) photos.push({ name, w, h, buf: await makePhoto(tmp, w, h) });
  await tmp.close();

  /* ---------------- 1) Her çerçeve × tema × dil × fotoğraf oranı ---------------- */
  for (const [W, H] of SIZES) for (const theme of THEMES) for (const lang of LANGS) {
    const tag = `${W}x${H}-${theme}-${lang}`;
    console.log(`▶ ${tag}`);
    const ctx = await newContext(browser, { width: W, height: H, theme, lang });
    const { page, errors } = await openPage(ctx);
    try {
      await openEditorWith(page, photos.map((p) => ({ name: `${p.name}.jpg`, mimeType: 'image/jpeg', buffer: p.buf })));
      for (let i = 0; i < photos.length; i += 1) {
        const p = photos[i];
        if (i > 0) await goSlide(page, i - 0);
        const m = await measure(page);
        const T = `${tag} ${p.name}`;
        const f = m.f;
        const visAr = f.w / f.h; const ar = p.w / p.h;
        const near = Math.abs(ar / visAr - 1) < 0.08;
        ok(Math.abs(m.content.w / m.content.h - ar) * m.content.h <= 1, `${T}: oran korunuyor`);
        ok(m.bg.l <= f.l && m.bg.t <= f.t && m.bg.r >= f.r && m.bg.b >= f.b, `${T}: bulanık arka plan çerçeveyi kaplıyor`);
        if (near) {
          ok(m.content.l >= f.l - 1 && m.content.t >= f.t - 1 && m.content.r <= f.r + 1 && m.content.b <= f.b + 1, `${T}: oran çerçeveye yakın → kırpmadan tüm alana sığdı`);
          ok(m.content.w >= f.w * 0.92 - 1 && m.content.h >= f.h * 0.92 - 1, `${T}: oran yakın → çerçeveyi neredeyse tamamen dolduruyor (${Math.round(m.content.w)}×${Math.round(m.content.h)})`);
        } else {
          const inner = { t: f.t + TOP, b: f.b - BOTTOM };
          ok(m.content.l >= f.l - 1 && m.content.r <= f.r + 1 && m.content.t >= inner.t - 1 && m.content.b <= inner.b + 1, `${T}: fotoğraf iç alana TAM sığıyor (kırpma yok) [${Math.round(m.content.l)},${Math.round(m.content.t)},${Math.round(m.content.r)},${Math.round(m.content.b)}]`);
          ok(Math.abs(m.content.w - f.w) <= 1.5 || Math.abs(m.content.h - (inner.b - inner.t)) <= 1.5, `${T}: alana en büyük boyutla sığdırıldı`);
          ok(m.topB <= m.content.t + 1 && m.cap.t >= m.content.b - 1, `${T}: üst/alt kontroller fotoğrafın üstüne binmiyor`);
        }
        const png = await page.screenshot(i <= 2 ? { path: join(OUT, `${tag}-${p.name}.png`) } : {});
        const px = await pixels(page, png, f, m.content);
        for (const [k, v] of Object.entries(px.edges)) ok(!v, `${T}: ${k} kenarında düz şerit yok`);
        for (const [k, v] of Object.entries(px.red)) ok(v > 0.35, `${T}: fotoğrafın ${k} kenarı görünüyor (kırmızı ${Math.round(v * 100)}%)`);
      }
      // Doldur / Sığdır geçişi (son fotoğraf: çok dar dikey)
      if ((await page.locator('.sed__chev').getAttribute('aria-expanded')) !== 'true') await page.locator('.sed__chev').click();
      await page.locator('.sed__fitbtn').click(); await page.waitForTimeout(250);
      let m = await measure(page);
      ok(m.content.l <= m.f.l + 1 && m.content.t <= m.f.t + 1 && m.content.r >= m.f.r - 1 && m.content.b >= m.f.b - 1, `${tag}: "Doldur" çerçeveyi kaplıyor`);
      await page.locator('.sed__chev').click(); await page.locator('.sed__fitbtn').click(); await page.waitForTimeout(250);
      m = await measure(page);
      ok(m.content.t >= m.f.t + TOP - 1 && m.content.b <= m.f.b - BOTTOM + 1, `${tag}: "Sığdır"a geri dönüyor`);
      ok(!errors.length, `${tag}: konsolda hata yok${errors.length ? `: ${errors.join(' | ')}` : ''}`);
    } catch (e) { ok(false, `${tag}: ${e.message.split('\n')[0]}`); }
    await ctx.close();
  }

  /* ---------------- 2) Jestler + boyut değişimi ---------------- */
  {
    console.log('▶ jestler ve yeniden boyutlanma');
    const ctx = await newContext(browser, { width: 466, height: 651 });
    const { page, errors } = await openPage(ctx);
    await openEditorWith(page, [{ name: 'a.jpg', mimeType: 'image/jpeg', buffer: photos[2].buf }]);
    let m = await measure(page);
    // Pencere/cihaz değişimi: otomatik yeniden hesap
    await page.setViewportSize({ width: 390, height: 844 }); await page.waitForTimeout(500);
    m = await measure(page);
    ok(m.content.l >= -1 && m.content.r <= 391 && m.content.t >= TOP - 1 && m.content.b <= 844 - BOTTOM + 1 && Math.abs(m.content.w - 390) <= 1.5, 'boyut değişince fotoğraf yeniden sığdırıldı (kaymadı)');
    // Sürükle
    const c0 = { ...m.content };
    await page.mouse.move(195, 420); await page.mouse.down(); await page.mouse.move(245, 470, { steps: 6 }); await page.mouse.up();
    m = await measure(page);
    ok(Math.abs(m.content.l - c0.l - 50) < 3 && Math.abs(m.content.t - c0.t - 50) < 3, `sürükleme fotoğrafı taşıyor (${Math.round(m.content.l - c0.l)}, ${Math.round(m.content.t - c0.t)})`);
    ok(await page.locator('.sed__selbar .sed__chip', { hasText: 'Sığdır' }).count() === 1, 'elle değişince "Sığdır / Doldur" çipleri çıkıyor');
    // İki parmak (CDP)
    const cdp = await ctx.newCDPSession(page);
    const P = (d) => [{ x: 195 - d / 2, y: 430, id: 1 }, { x: 195 + d / 2, y: 430, id: 2 }];
    await cdp.send('Input.dispatchTouchEvent', { type: 'touchStart', touchPoints: P(60) });
    for (let i = 1; i <= 8; i += 1) { await cdp.send('Input.dispatchTouchEvent', { type: 'touchMove', touchPoints: P(60 + i * 15) }); await page.waitForTimeout(16); }
    await cdp.send('Input.dispatchTouchEvent', { type: 'touchEnd', touchPoints: [] });
    await page.waitForTimeout(200);
    const m2 = await measure(page);
    ok(m2.content.w > m.content.w * 1.5, `iki parmakla yakınlaştırma (${Math.round(m.content.w)} → ${Math.round(m2.content.w)})`);
    await page.locator('.sed__selbar .sed__chip', { hasText: 'Sığdır' }).click(); await page.waitForTimeout(200);
    const m3 = await measure(page);
    ok(Math.abs(m3.content.w - 390) <= 1.5 && m3.content.t >= TOP - 1, '"Sığdır" çipi tam fotoğrafa döndürüyor');
    ok(!errors.length, `konsolda hata yok${errors.length ? `: ${errors.join(' | ')}` : ''}`);
    await ctx.close();
  }

  /* ---------------- 3) WYSIWYG: editörde görünen = izleyicide görünen ---------------- */
  for (const [EW, EH] of [[466, 651], [390, 844], [1280, 800]]) {
    console.log(`▶ editör ${EW}x${EH} → izleyici`);
    const ctx = await newContext(browser, { width: EW, height: EH });
    const { page, errors } = await openPage(ctx);
    let uploaded = null; let row = null;
    await page.route(/mock-proje\.supabase\.co\/storage\/v1\/object\/posts\//, (r) => {
      const b = r.request().postDataBuffer() || Buffer.alloc(0);
      const s = b.indexOf(Buffer.from([0xff, 0xd8, 0xff])); const e = b.lastIndexOf(Buffer.from([0xff, 0xd9]));
      if (s >= 0 && e > s) uploaded = b.subarray(s, e + 2);
      return r.fulfill({ status: 200, contentType: 'application/json', headers: { 'access-control-allow-origin': '*' }, body: '{"Key":"posts/x"}' });
    });
    await page.route(/mock-proje\.supabase\.co\/rest\/v1\/stories(\?|$)/, (r) => {
      const req = r.request();
      if (req.method() !== 'POST') return r.fulfill({ status: 200, contentType: 'application/json', headers: { 'access-control-allow-origin': '*' }, body: '[]' });
      const body = JSON.parse(req.postData() || '{}');
      row = { id: 'w1', view_count: 0, created_at: new Date().toISOString(), expires_at: new Date(Date.now() + 864e5).toISOString(), music: null, ...body };
      return r.fulfill({ status: 201, contentType: 'application/json', headers: { 'access-control-allow-origin': '*' }, body: JSON.stringify(row) });
    });
    await openEditorWith(page, [{ name: 'a.jpg', mimeType: 'image/jpeg', buffer: photos[2].buf }]);
    await page.locator('.sed__rail button').nth(1).click();
    await page.locator('.sed__emojis button').first().click();
    await page.mouse.click(30, EH * 0.5); // seçimi kaldır
    await page.waitForTimeout(300);
    const em = await measure(page);
    const ePng = await page.screenshot();
    const ePx = await pixels(page, ePng, em.f, null);
    const eSt = await page.locator('.sol .so--emoji').boundingBox();
    const norm = (pt, c) => ({ x: (pt.x - c.l) / c.w, y: (pt.y - c.t) / c.h });
    const eGreen = norm(ePx.green, em.cv); const eEmo = norm({ x: eSt.x + eSt.width / 2, y: eSt.y + eSt.height / 2 }, em.cv);
    await page.locator('.sed__go').click();
    await page.locator('.sed').waitFor({ state: 'detached', timeout: 10000 }).catch(() => {});
    ok(Boolean(uploaded && row), 'hikâye paylaşıldı (9:16 resim yüklendi)');
    await ctx.close();
    if (!uploaded || !row) continue;
    for (const [VW, VH] of [[390, 844], [1280, 800]]) {
      const vctx = await newContext(browser, { width: VW, height: VH });
      const v = await openPage(vctx);
      await v.page.route(/mock-proje\.supabase\.co\/storage\/v1\/object\/public\//, (r) => r.fulfill({ status: 200, contentType: 'image/jpeg', body: uploaded }));
      await v.page.route(/mock-proje\.supabase\.co\/rest\/v1\/stories(\?|$)/, (r) => r.fulfill({ status: 200, contentType: 'application/json', headers: { 'access-control-allow-origin': '*' }, body: JSON.stringify([{ ...row, author_id: ME }]) }));
      await v.page.goto(`${BASE}/`, { waitUntil: 'domcontentloaded' });
      await v.page.waitForTimeout(1500);
      await v.page.locator('.rail__ring.is-live').first().click();
      await v.page.locator('.sv__canvas img').waitFor();
      await v.page.locator('.sv__pause').click(); // duraklat
      await v.page.waitForTimeout(600);
      const vc = await v.page.evaluate(() => { const b = document.querySelector('.sv__canvas').getBoundingClientRect(); return { l: b.left, t: b.top, r: b.right, b: b.bottom, w: b.width, h: b.height }; });
      const vPng = await v.page.screenshot({ path: join(OUT, `wysiwyg-${EW}x${EH}-to-${VW}x${VH}.png`) });
      const vPx = await pixels(v.page, vPng, vc, null);
      const vSt = await v.page.locator('.sv .so--emoji').boundingBox();
      const vGreen = norm(vPx.green, vc); const vEmo = norm({ x: vSt.x + vSt.width / 2, y: vSt.y + vSt.height / 2 }, vc);
      const dG = Math.hypot(vGreen.x - eGreen.x, vGreen.y - eGreen.y); const dE = Math.hypot(vEmo.x - eEmo.x, vEmo.y - eEmo.y);
      ok(dG < 0.015, `${EW}x${EH}→${VW}x${VH}: fotoğraf izleyicide aynı yerde (fark %${(dG * 100).toFixed(2)})`);
      ok(dE < 0.015, `${EW}x${EH}→${VW}x${VH}: çıkartma izleyicide aynı yerde (fark %${(dE * 100).toFixed(2)})`);
      const vf = await v.page.evaluate(() => { const b = document.querySelector('.sv__stage').getBoundingClientRect(); return { l: b.left, t: b.top, r: b.right, b: b.bottom, w: b.width, h: b.height }; });
      const vEdges = (await pixels(v.page, vPng, vf, null)).edges;
      // alt kenar izleyicinin kendi eylem çubuğunun altında kalır; üst/sol/sağ bulanık dolgulu olmalı
      ok(!vEdges.top && !vEdges.left && !vEdges.right, `${VW}x${VH}: izleyicide düz şerit yok`);
      ok(!v.errors.length, `izleyici konsol hatasız${v.errors.length ? `: ${v.errors.join(' | ')}` : ''}`);
      await vctx.close();
    }
    ok(!errors.length, `konsolda hata yok${errors.length ? `: ${errors.join(' | ')}` : ''}`);
  }
} finally {
  await browser.close();
}
console.log(`\nSONUÇ: ${passed} kontrol geçti, ${fails.length ? `${fails.length} sorun` : 'sorun yok'}  (ekran görüntüleri: ${OUT})`);
if (fails.length) { fails.slice(0, 60).forEach((f) => console.log(' -', f)); process.exit(1); }
