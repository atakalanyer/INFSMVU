#!/usr/bin/env node
/**
 * HİKÂYE "INSTAGRAM" TESTİ (Görev 6) — ölçümlü (getBoundingClientRect) denetimler, sahte Supabase ile.
 *  - Satır içi yazı düzenleme: tek kutu, canlı yazı görünen alanın ortasında, klavye açıkken de tam görünür,
 *    kontroller odağı çalmaz (klavye kapanmaz), boyut kaydırıcısı, Bitti → editördeki satır kırılımı aynen kalır.
 *  - Sürükleme: üst ve alt kenara kadar, yatayda kesilmeden; sürüklerken kontroller söner, çöp kutusu çıkar, bırakınca silinir;
 *    ±6px merkez yapışması; iki parmakla büyütme (CDP dokunma) / fare tekerleği; "Düzenle/Sil" yüzen düğmesi yok.
 *  - Alt bölüm: çerçevesiz tek satır açıklama (≤40px), eylem çubuğu ≤64px, toplam ≤ ekranın %15'i.
 *  - Profil düğmeleri hizası (320-430px) ve avatar baş harflerinin ortalanması (menü + sayfalar).
 * Klavye iki şekilde taklit edilir: 'resize' (görünüm küçülür: Android resizes-content) ve 'vv' (yalnız visualViewport küçülür: iOS / Chrome).
 *
 * Çalıştırma (frontend klasöründe): önce sahte sunucu (bkz. hikaye-testi.mjs), sonra
 *   node scripts/hikaye-instagram-testi.mjs
 *   Ortam: OUT=<klasör> (varsayılan ./hikaye-ig-ekran), SIZES=390x844,..., THEMES=light,dark, LANGS=tr,ar, ONLY=<ad parçası>
 * Çıkış kodu: hata varsa 1.
 */
import { chromium } from 'playwright';
import { mkdirSync } from 'node:fs';
import { join } from 'node:path';
import { BASE, OTHER, chromePath, newContext, openPage } from './test-ortami.mjs';

const OUT = process.env.OUT || 'hikaye-ig-ekran';
const PHONES = '320x568,360x640,375x667,390x844,412x915,430x932';
const SIZES = (process.env.SIZES || `${PHONES},768x1024,1024x768,1280x800`).split(',').map((s) => s.split('x').map(Number));
const THEMES = (process.env.THEMES || 'light,dark').split(',');
const LANGS = (process.env.LANGS || 'tr').split(',');
const ONLY = process.env.ONLY || '';
mkdirSync(OUT, { recursive: true });

const fails = [];
let checks = 0;
const ok = (cond, msg) => { checks += 1; if (!cond) { fails.push(msg); console.log('  ✗', msg); } else if (process.env.VERBOSE) console.log('  ✓', msg); };
const shot = (page, name) => page.screenshot({ path: join(OUT, `${name}.png`) });
const R = (page, sel) => page.evaluate((s) => { const e = typeof s === 'string' ? document.querySelector(s) : null; if (!e) return null; const b = e.getBoundingClientRect(); return { l: b.left, t: b.top, r: b.right, b: b.bottom, w: b.width, h: b.height, cx: b.left + b.width / 2, cy: b.top + b.height / 2 }; }, sel);
const r1 = (v) => Math.round(v * 10) / 10;

// Sahte visualViewport: klavye açılınca yalnız görünen alan küçülür (iOS Safari / Android Chrome "resizes-visual")
const FAKE_VV = () => {
  const et = new EventTarget(); let H = null;
  Object.defineProperties(et, {
    height: { get: () => (H == null ? window.innerHeight : H) }, width: { get: () => window.innerWidth },
    offsetTop: { get: () => 0 }, offsetLeft: { get: () => 0 }, pageTop: { get: () => 0 }, pageLeft: { get: () => 0 }, scale: { get: () => 1 },
  });
  Object.defineProperty(window, 'visualViewport', { configurable: true, get: () => et });
  window.addEventListener('resize', () => et.dispatchEvent(new Event('resize')));
  window.__kb = (h) => { H = h; et.dispatchEvent(new Event('resize')); };
};

async function fakeJpeg(page, w = 1200, h = 900) {
  const b64 = await page.evaluate(([W, Hh]) => {
    const c = document.createElement('canvas'); c.width = W; c.height = Hh;
    const g = c.getContext('2d'); const gr = g.createLinearGradient(0, 0, W, Hh); gr.addColorStop(0, '#f2f2f2'); gr.addColorStop(1, '#f5af19');
    g.fillStyle = gr; g.fillRect(0, 0, W, Hh); g.fillStyle = '#123'; g.font = 'bold 90px sans-serif'; g.fillText('FSMVÜ', W / 2 - 200, Hh / 2);
    return c.toDataURL('image/jpeg', 0.85).split(',')[1];
  }, [w, h]);
  return Buffer.from(b64, 'base64');
}
async function routeStories(page, jpeg, log) {
  const h = { 'access-control-allow-origin': '*', 'content-range': '0-0/0' };
  await page.route(/mock-proje\.supabase\.co\/storage\/v1\/object\/public\//, (r) => r.fulfill({ status: 200, contentType: 'image/jpeg', body: jpeg }));
  await page.route(/mock-proje\.supabase\.co\/storage\/v1\/object\/posts\//, (r) => { log.uploads.push(1); return r.fulfill({ status: 200, contentType: 'application/json', headers: h, body: '{"Key":"posts/x"}' }); });
  await page.route(/mock-proje\.supabase\.co\/rest\/v1\/(stories|story_views)(\?|$)/, (r) => {
    const req = r.request();
    if (req.method() === 'OPTIONS') return r.fulfill({ status: 200, headers: { ...h, 'access-control-allow-headers': '*', 'access-control-allow-methods': '*' } });
    if (req.method() === 'POST') {
      let body = {}; try { body = JSON.parse(req.postData() || '{}'); } catch { /* */ }
      if (req.url().includes('/stories')) log.inserts.push(body);
      const row = { id: `y${log.inserts.length}`, view_count: 0, created_at: new Date().toISOString(), expires_at: new Date(Date.now() + 864e5).toISOString(), ...(Array.isArray(body) ? body[0] : body) };
      return r.fulfill({ status: 201, contentType: 'application/json', headers: h, body: JSON.stringify((req.headers().accept || '').includes('vnd.pgrst.object') ? row : [row]) });
    }
    return r.fulfill({ status: 200, contentType: 'application/json', headers: h, body: '[]' });
  });
  const cors = { 'access-control-allow-origin': '*' };
  await page.route(/itunes\.apple\.com\/search/, (r) => r.fulfill({ status: 200, contentType: 'application/json', headers: cors, body: JSON.stringify({ results: [{ trackId: 7, trackName: 'Kampüs Şarkısı', artistName: 'FSM Grubu', artworkUrl100: 'https://is1-ssl.mzstatic.com/x/100x100bb.jpg', previewUrl: 'https://audio-ssl.itunes.apple.com/x/a.m4a' }] }) }));
  await page.route(/mzstatic\.com|audio-ssl\.itunes\.apple\.com/, (r) => (r.request().url().endsWith('.jpg') ? r.fulfill({ status: 200, contentType: 'image/jpeg', body: jpeg }) : r.fulfill({ status: 204, body: '' })));
  await page.route(/nominatim\.openstreetmap\.org/, (r) => r.abort('internetdisconnected'));
  await page.route(/mock-proje\.supabase\.co\/rest\/v1\/rpc\/story_guard_version/, (r) => r.fulfill({ status: 200, contentType: 'application/json', headers: h, body: '34' }));
}

/** Dokunmatikte gerçek dokunma (CDP), masaüstünde fare. */
function input(page, touch) {
  let cdp = null;
  const T = async (type, pts) => { cdp = cdp || await page.context().newCDPSession(page); await cdp.send('Input.dispatchTouchEvent', { type, touchPoints: pts.map(([x, y], i) => ({ x, y, id: i + 1 })) }); };
  return {
    async tap(x, y) { if (touch) { await T('touchStart', [[x, y]]); await T('touchEnd', []); } else await page.mouse.click(x, y); await page.waitForTimeout(120); },
    async drag(x0, y0, x1, y1, { steps = 12, hold } = {}) {
      if (touch) { await T('touchStart', [[x0, y0]]); for (let i = 1; i <= steps; i += 1) { await T('touchMove', [[x0 + ((x1 - x0) * i) / steps, y0 + ((y1 - y0) * i) / steps]]); await page.waitForTimeout(16); } }
      else { await page.mouse.move(x0, y0); await page.mouse.down(); for (let i = 1; i <= steps; i += 1) { await page.mouse.move(x0 + ((x1 - x0) * i) / steps, y0 + ((y1 - y0) * i) / steps); await page.waitForTimeout(16); } }
      if (hold) await hold();
      if (touch) await T('touchEnd', []); else await page.mouse.up();
      await page.waitForTimeout(150);
    },
    async pinch(cx, cy, d0, d1) {
      if (!touch) return;
      await T('touchStart', [[cx - d0 / 2, cy]]); await T('touchStart', [[cx - d0 / 2, cy], [cx + d0 / 2, cy]]);
      for (let i = 1; i <= 8; i += 1) { const d = d0 + ((d1 - d0) * i) / 8; await T('touchMove', [[cx - d / 2, cy], [cx + d / 2, cy]]); await page.waitForTimeout(16); }
      await T('touchEnd', []); await page.waitForTimeout(150);
    },
  };
}

async function openEditor(page, jpeg) {
  await page.goto(`${BASE}/`, { waitUntil: 'domcontentloaded' });
  await page.waitForTimeout(1100);
  await page.locator('.rail__plus').first().click();
  await page.locator('.sed__pick').waitFor({ timeout: 8000 });
  await page.locator('.sed input[type=file][multiple]').first().setInputFiles([{ name: 'a.jpg', mimeType: 'image/jpeg', buffer: jpeg }]);
  await page.locator('.sed__canvas').waitFor();
  await page.waitForTimeout(450);
}
const active = (page) => page.evaluate(() => document.activeElement?.className || document.activeElement?.tagName || '');
const textEl = (page) => page.locator('.sol .so--text').first();

/** Yazı düzenleyici ölçümleri: kutu görünen alanın ortasında, tam görünür, araçlar alt kenarda ve kesilmiyor. */
async function checkTextEditor(page, W, Hvis, tag) {
  const tx = await R(page, '.sed__tx'); const mid = await R(page, '.sed__txmid'); const sol = await R(page, '.sed__txsol');
  // Uzun/büyük yazı alana sığmazsa (Instagram gibi) yazı alanı kendi içinde kayar: görünen kutu = kaydırma alanı ∩ yazı
  const raw = await R(page, '.sed__txbox');
  const box = { ...raw, t: Math.max(raw.t, sol.t), b: Math.min(raw.b, sol.b) };
  const scrolls = raw.h > sol.h + 1;
  ok(sol.t >= mid.t - 0.5 && sol.b <= mid.b + 0.5, `${tag}: yazı alanı görünen bölgenin içinde${scrolls ? ' (uzun yazı kendi içinde kayıyor)' : ''}`);
  if (scrolls) {
    const caret = await page.evaluate(() => { const s = document.querySelector('.sed__txsol'); return Math.abs(s.scrollTop + s.clientHeight - s.scrollHeight) < 4; });
    ok(caret, `${tag}: uzun yazıda imleç (son satır) görünür`);
  }
  const tools = await R(page, '.sed__txtools'); const done = await R(page, '.sed__done');
  ok(tx && Math.abs(tx.b - Hvis) < 2, `${tag}: yazı katmanı görünen alanın altına oturuyor (alt=${r1(tx?.b)}, görünen=${Hvis})`);
  ok(box && box.t >= mid.t - 0.5 && box.b <= tools.t + 0.5 && box.l >= -0.5 && box.r <= W + 0.5, `${tag}: yazı tam görünüyor, araçların/klavyenin altında kalmıyor (yazı ${r1(box?.t)}-${r1(box?.b)}, araçlar üst=${r1(tools?.t)})`);
  ok(scrolls || Math.abs(raw.cy - mid.cy) < 3, `${tag}: yazı görünen alanın dikey ortasında (fark ${r1(raw.cy - mid.cy)}px)`);
  ok(tools.b <= Hvis + 0.5 && done.t >= 0 && done.r <= W + 0.5, `${tag}: Bitti ve araç çubuğu ekranda`);
  const cut = await page.evaluate(() => [...document.querySelectorAll('.sed__txbar > button, .sed__done, .sed__txsize')].filter((e) => { const r = e.getBoundingClientRect(); return r.left < -0.5 || r.right > innerWidth + 0.5 || r.top < -0.5 || r.width < 40 || r.height < 40; }).length);
  ok(cut === 0, `${tag}: araç düğmeleri kesilmiyor ve ≥40px dokunma alanı (${cut} sorun)`);
  const bar = await page.evaluate(() => { const bs = [...document.querySelectorAll('.sed__txbar > button')].map((e) => e.getBoundingClientRect()); return { rows: new Set(bs.map((r) => Math.round(r.top + r.height / 2))).size, n: bs.length }; });
  ok(bar.rows === 1, `${tag}: ikon araç çubuğu tek satır (${bar.n} düğme)`);
  ok(await page.locator('.sed__sheet').count() === 0 && await page.locator('.sed .sed__txta').count() === 1, `${tag}: panel giriş kutusu yok, tek yazı alanı`);
}

async function editorFlow(browser, [W, H], theme, lang, jpeg, kbMode) {
  const touch = W <= 1024;
  const tag = `${W}x${H}-${theme}-${lang}${kbMode ? `-kb-${kbMode}` : ''}`;
  console.log(`\n▶ Editör ${tag}`);
  const ctx = await newContext(browser, { width: W, height: H, theme, lang });
  if (kbMode === 'vv') await ctx.addInitScript(FAKE_VV);
  const { page, errors } = await openPage(ctx);
  const log = { inserts: [], uploads: [] };
  await routeStories(page, jpeg, log);
  await openEditor(page, jpeg);
  const io = input(page, touch);
  const col = await R(page, '.sed__col');
  const tr = (k) => page.evaluate((x) => window.__t?.(x), k);
  void tr;

  // --- C) Alt bölüm: çerçevesiz tek satır açıklama + eylem çubuğu, toplam ≤ %15
  const bot = await R(page, '.sed__bottom'); const cap = await R(page, '.sed__cap textarea'); const bar = await R(page, '.sed__bar');
  // Dikey ekranda ≤ %15; yatay telefonda (yükseklik <560) 44px dokunma hedefleriyle %15 olanaksız → ≤ 92px
  ok(W > H && H < 560 ? bot.h <= 92 : bot.h <= H * 0.15 + 0.5, `alt bölüm ${W > H && H < 560 ? '≤92px (yatay)' : '≤ %15'} (${r1(bot.h)}px / ${r1(H * 0.15)})`);
  ok(cap.h <= 40 && bar.h <= 64, `açıklama ≤40px (${r1(cap.h)}), çubuk ≤64px (${r1(bar.h)})`);
  const capSt = await page.locator('.sed__cap textarea').evaluate((e) => { const s = getComputedStyle(e); return { bg: s.backgroundColor, bw: s.borderTopWidth, fs: parseFloat(s.fontSize) }; });
  ok(/rgba\(0, 0, 0, 0\)|transparent/.test(capSt.bg) && capSt.bw === '0px' && capSt.fs >= 14 && capSt.fs <= 15.5, `açıklama çerçevesiz/arka plansız, ${capSt.fs}px`);
  ok(bot.b <= H + 0.5 && bar.b <= H + 0.5, 'alt çubuk ekranda');
  const lay = await page.evaluate(() => {
    const els = [...document.querySelectorAll('.sed__rail > button, .sed__top button, .sed__bar button, .sed__cap textarea')].filter((e) => e.offsetParent);
    const B = els.map((e) => e.getBoundingClientRect()); let n = 0;
    for (let i = 0; i < B.length; i += 1) for (let j = i + 1; j < B.length; j += 1) { const a = B[i]; const b = B[j]; if (a.left < b.right - 1 && b.left < a.right - 1 && a.top < b.bottom - 1 && b.top < a.bottom - 1) n += 1; }
    return { n, cut: B.filter((r) => r.left < -0.5 || r.top < -0.5 || r.right > innerWidth + 0.5 || r.bottom > innerHeight + 0.5).length, ov: document.documentElement.scrollWidth > innerWidth };
  });
  ok(lay.n === 0 && lay.cut === 0 && !lay.ov, `kontroller çakışmıyor/kesilmiyor, yatay taşma yok (${lay.n}/${lay.cut}/${lay.ov})`);
  await shot(page, `01-editor-${tag}`);
  // Açıklama: dokununca açılır, boşluk ve Türkçe karakter
  await page.locator('.sed__cap textarea').click();
  await page.keyboard.type('Kampüste güzel bir gün ğüşİ');
  ok((await page.locator('.sed__cap textarea').inputValue()) === 'Kampüste güzel bir gün ğüşİ', 'açıklama yazılıyor (boşluk, Türkçe)');
  await page.locator('.sed__cap textarea').evaluate((e) => e.blur());

  // --- A) Satır içi yazı
  await page.locator('.sed__rail button').first().click();
  await page.locator('.sed__tx').waitFor();
  ok((await active(page)).includes('sed__txta'), 'yazı alanı otomatik odaklandı (klavye açık)');
  if (kbMode === 'resize') { await page.setViewportSize({ width: W, height: Math.round(H * 0.58) }); await page.waitForTimeout(350); }
  if (kbMode === 'vv') { await page.evaluate((h) => window.__kb(h), Math.round(H * 0.58)); await page.waitForTimeout(250); }
  const Hv = kbMode ? Math.round(H * 0.58) : H;
  await page.keyboard.type('Merhaba kampüs ğüşıöç İ 😀');
  ok((await page.locator('.sed__txta').inputValue()) === 'Merhaba kampüs ğüşıöç İ 😀', 'yazı: boşluk, Türkçe karakter, emoji');
  const fs = await page.locator('.sed__txbox').evaluate((e) => parseFloat(getComputedStyle(e).fontSize));
  const cw = (await R(page, '.sed__canvas')).w;
  ok(Math.abs(fs - cw * 0.065) < 0.6, `varsayılan boyut 6.5 birim = ${r1(fs)}px (tuval ${r1(cw)}px)`);
  if (W >= 380 && W <= 430 && !kbMode) ok(fs >= 28 && fs <= 34.5, `390-430 genişlikte varsayılan yazı 28-34px (${r1(fs)})`);
  await checkTextEditor(page, W, Hv, 'yazı');
  await shot(page, `02-yazi-${tag}`);
  // Stil çipi, renk çarkı → palet, renk, hizalama, arka plan: hepsinde odak yazıda kalır
  const keepFocus = async (label, fn) => { await fn(); await page.waitForTimeout(60); ok((await active(page)).includes('sed__txta'), `${label}: klavye kapanmadı (odak yazıda)`); };
  await keepFocus('stil çipi', () => page.locator('.sed__txchip').nth(3).click());
  ok(await page.locator('.sed__txbox.so--f-serif').count() === 1, 'stil değişti (Klasik)');
  await keepFocus('renk çarkı', () => page.locator('.sed__txwheel').click());
  ok(await page.locator('.sed__txcolor').count() >= 10, 'renk çarkı → renk şeridi açıldı');
  await keepFocus('renk', () => page.locator('.sed__txcolor').nth(4).click());
  await keepFocus('hizalama', () => page.locator('.sed__txbar .sed__txbtn').nth(2).click());
  await keepFocus('arka plan', () => page.locator('.sed__txbg').click());
  ok(await page.locator('.sed__txbox.so--bg-dark.so--a-left').count() === 1, 'hizalama sola, arka plan siyah');
  await keepFocus('arka plan 2', () => page.locator('.sed__txbg').click());
  await keepFocus('stil satırı', () => page.locator('.sed__txbar .sed__txbtn').first().click());
  ok(await page.locator('.sed__txchip').count() >= 5, 'Aa → stil çipleri geri geldi');
  const strip = await page.evaluate(() => { const s = document.querySelector('.sed__txstrip').getBoundingClientRect(); const bar = document.querySelector('.sed__txbar').getBoundingClientRect(); return { s, bar }; });
  ok(strip.s.bottom <= strip.bar.top + 0.5 && strip.s.left >= -0.5 && strip.s.right <= W + 0.5, 'stil şeridi ikon çubuğunun hemen üstünde, kesilmiyor');
  // Dikey boyut kaydırıcısı (dokununca klavye kapanmaz)
  const sl = await R(page, '.sed__txsize');
  await io.drag(sl.cx, sl.cy, sl.cx, sl.t + 1, { steps: 6 });
  const fsMax = await page.locator('.sed__txbox').evaluate((e) => parseFloat(getComputedStyle(e).fontSize));
  ok(Math.abs(fsMax - cw * 0.15) < 1, `kaydırıcı en üstte en büyük boyut (${r1(fsMax)}px)`);
  ok((await active(page)).includes('sed__txta'), 'kaydırıcı: klavye kapanmadı');
  await checkTextEditor(page, W, Hv, 'büyük yazı');
  await shot(page, `03-yazi-buyuk-${tag}`);
  await io.drag(sl.cx, sl.t + 2, sl.cx, sl.b - 1, { steps: 6 });
  const fsMin = await page.locator('.sed__txbox').evaluate((e) => parseFloat(getComputedStyle(e).fontSize));
  ok(Math.abs(fsMin - cw * 0.03) < 1, `kaydırıcı en altta en küçük boyut (${r1(fsMin)}px)`);
  await io.drag(sl.cx, sl.b - 2, sl.cx, sl.cy, { steps: 4 });
  // Çok uzun yazı: taşmaz, kesilmez
  await page.locator('.sed__txta').fill('Bu çok uzun bir hikâye yazısıdır; satır sonu ile kaymalı ve ekranın dışına taşmamalı. Instagram gibi ortalanmış görünmeli, değil mi? Evet');
  await page.waitForTimeout(80);
  await checkTextEditor(page, W, Hv, 'uzun yazı');
  await shot(page, `04-yazi-uzun-${tag}`);
  // Bitti → satır kırılımı editördekiyle aynı
  await page.locator('.sed__txta').fill('Merhaba kampüs bugün güzel');
  await page.locator('.sed__txbg').click(); await page.locator('.sed__txbg').click(); await page.locator('.sed__txbg').click(); // → yok
  await page.waitForTimeout(60);
  const ebox = await R(page, '.sed__txbox');
  if (kbMode === 'resize') { await page.setViewportSize({ width: W, height: H }); await page.waitForTimeout(350); }
  const eboxFull = kbMode === 'resize' ? await R(page, '.sed__txbox') : ebox;
  await page.locator('.sed__done').click();
  if (kbMode === 'vv') { await page.evaluate((h) => window.__kb(h), H); await page.waitForTimeout(150); }
  await page.waitForTimeout(150);
  ok(await page.locator('.sed__tx').count() === 0, 'Bitti: düzenleyici kapandı');
  const item = await textEl(page).boundingBox();
  ok(item && Math.abs(item.width - eboxFull.w) < 3 && Math.abs(item.height - eboxFull.h) < 3, `Bitti: hikâyedeki yazı editördekiyle aynı boyut/satır (${r1(eboxFull.w)}×${r1(eboxFull.h)} → ${r1(item?.width)}×${r1(item?.height)})`);
  ok(item.x >= col.l - 0.5 && item.x + item.width <= col.r + 0.5, 'yazı yatayda kesilmiyor');
  await shot(page, `05-yazi-bitti-${tag}`);

  // --- B) Sürükleme: tek dokunuş düzenler, üst/alt kenar, çöp kutusu
  const vis = { t: 0, b: H, l: col.l, r: col.r };
  let b0 = await textEl(page).boundingBox();
  // en üste
  await io.drag(b0.x + b0.width / 2, b0.y + b0.height / 2, b0.x + b0.width / 2, vis.t - 40);
  let b1 = await textEl(page).boundingBox();
  ok(b1.y + b1.height / 2 <= vis.t + 16, `yazı en üst kenara sürüklenebiliyor (merkez y=${r1(b1.y + b1.height / 2)})`);
  ok(await page.locator('.sed__tx').count() === 0, 'sürüklemek düzenleyiciyi açmıyor');
  // en alta (çöp kutusunun yanına, sola)
  const tx0 = vis.l + (vis.r - vis.l) * 0.22;
  await io.drag(b1.x + b1.width / 2, b1.y + b1.height / 2, tx0, vis.b + 40, {
    hold: async () => {
      const st = await page.evaluate(() => {
        const op = (s) => { const e = document.querySelector(s); return e ? +getComputedStyle(e).opacity : 1; };
        return { top: op('.sed__top'), rail: op('.sed__rail'), bottom: op('.sed__bottom'), trash: op('.sed__trash'), drag: document.querySelector('.sed').classList.contains('is-dragging'), lbl: document.querySelector('.sed__trashlbl')?.textContent };
      });
      ok(st.drag && st.top < 0.05 && st.rail < 0.05 && st.bottom < 0.05 && st.trash > 0.95 && Boolean(st.lbl), `sürüklerken kontroller söndü, "${st.lbl}" + çöp kutusu çıktı`);
      await shot(page, `06-surukle-${tag}`);
    },
  });
  b1 = await textEl(page).boundingBox();
  ok(b1.y + b1.height / 2 >= vis.b - 16, `yazı en alt kenara sürüklenebiliyor (merkez y=${r1(b1.y + b1.height / 2)} / ${H})`);
  ok(b1.x >= vis.l - 0.5, `en altta sola: yazı kesilmiyor (sol=${r1(b1.x)})`);
  ok(await page.evaluate(() => +getComputedStyle(document.querySelector('.sed__bottom')).opacity) > 0.95 && await page.locator('.sed.is-dragging').count() === 0, 'bırakınca kontroller geri geldi');
  await shot(page, `07-yazi-altta-${tag}`);
  // sağ kenara: kesilmez
  await io.drag(b1.x + b1.width / 2, b1.y + b1.height / 2, vis.r + 60, (vis.t + vis.b) / 2);
  b1 = await textEl(page).boundingBox();
  ok(b1.x + b1.width <= vis.r + 0.5, `sağ kenara sürüklenince kesilmiyor (sağ=${r1(b1.x + b1.width)} / ${r1(vis.r)})`);
  // merkeze ±6px yapışma
  const midX = (vis.l + vis.r) / 2;
  await io.drag(b1.x + b1.width / 2, b1.y + b1.height / 2, midX + 4, vis.b * 0.35);
  b1 = await textEl(page).boundingBox();
  ok(Math.abs(b1.x + b1.width / 2 - midX) < 1, `ortaya yaklaşınca yapışıyor (fark ${r1(b1.x + b1.width / 2 - midX)}px)`);
  // tek dokunuş → düzenleme (yüzen Düzenle/Sil yok)
  await io.tap(b1.x + b1.width / 2, b1.y + b1.height / 2);
  ok(await page.locator('.sed__tx').count() === 1, 'yazıya tek dokunuş düzenleyiciyi açıyor');
  await page.locator('.sed__done').click(); await page.waitForTimeout(120);
  // iki parmakla büyüt (dokunmatik) / tekerlek (masaüstü)
  b1 = await textEl(page).boundingBox();
  const s0 = await textEl(page).evaluate((e) => parseFloat(e.style.getPropertyValue('--s')));
  if (touch) await io.pinch(b1.x + b1.width / 2, b1.y + b1.height / 2, 60, 130);
  else { await page.mouse.move(b1.x + b1.width / 2, b1.y + b1.height / 2); await page.mouse.wheel(0, -200); await page.mouse.wheel(0, -200); await page.waitForTimeout(120); }
  const s1 = await textEl(page).evaluate((e) => parseFloat(e.style.getPropertyValue('--s')));
  ok(s1 > s0 + 0.3, `${touch ? 'iki parmakla' : 'fare tekerleğiyle'} büyüyor (${r1(s0)} → ${r1(s1)})`);
  // çöp kutusuna bırak → silinir
  b1 = await textEl(page).boundingBox();
  const trash = await R(page, '.sed__trashbtn');
  await io.drag(b1.x + b1.width / 2, b1.y + b1.height / 2, trash.cx, trash.cy, {
    hold: async () => { ok(await page.locator('.sed.is-over-trash').count() === 1, 'çöp kutusunun üstünde: büyüdü (is-over-trash)'); await shot(page, `08-cop-${tag}`); },
  });
  ok(await page.locator('.sol .so--text').count() === 0, 'çöp kutusuna bırakılan yazı silindi');
  // boş yazı → Bitti: öğe eklenmez
  await page.locator('.sed__rail button').first().click(); await page.locator('.sed__tx').waitFor();
  await page.locator('.sed__done').click(); await page.waitForTimeout(120);
  ok(await page.locator('.sol .so--text').count() === 0, 'boş yazıda Bitti: öğe kaldırıldı');
  // emoji: dokununca yüzen Düzenle/Sil çıkmaz
  await page.locator('.sed__rail button').nth(1).click(); await page.locator('.sed__emojis button').first().click();
  const em = await page.locator('.sol .so--emoji').boundingBox();
  await io.tap(em.x + em.width / 2, em.y + em.height / 2);
  ok(await page.locator('.sed__selbar .sed__chip--danger, .sed__selbar .sed__chip--sm:has-text("Düzenle")').count() === 0, 'öğeye dokununca yüzen "Düzenle / Sil" düğmeleri yok');
  // Kontrolün altındaki öğe: dokunmak düğmeye basar, sürüklemek öğeyi taşır
  const aa = await R(page, '.sed__rail button:first-child');
  const emb = await page.locator('.sol .so--emoji').boundingBox();
  await io.drag(emb.x + emb.width / 2, emb.y + emb.height / 2, aa.cx, aa.cy);
  const under = await page.evaluate(([x, y]) => document.elementsFromPoint(x, y).some((e) => e.classList?.contains('so--emoji')), [aa.cx, aa.cy]);
  await io.tap(aa.cx, aa.cy);
  ok(under && await page.locator('.sed__tx').count() === 1, 'öğe "Aa" düğmesinin altındayken dokunmak yine yazı aracını açıyor');
  await page.locator('.sed__done').click(); await page.waitForTimeout(120);
  await io.drag(aa.cx, aa.cy, (col.l + col.r) / 2, H * 0.4);
  const em2 = await page.locator('.sol .so--emoji').boundingBox();
  ok(Math.abs(em2.y + em2.height / 2 - H * 0.4) < 12, `düğmenin altındaki öğe sürüklenerek çıkarılabiliyor (y=${r1(em2.y + em2.height / 2)})`);
  // anket: tek dokunuş → form, formda çöp ikonu ile silinir
  await page.locator('.sed__rail button').nth(1).click(); await page.locator('.sed__tile--poll').click();
  await page.locator('.sed__panel button[type=submit]').click(); await page.waitForTimeout(100);
  const pb = await page.locator('.sol [data-k="poll"]').boundingBox();
  await io.tap(pb.x + pb.width / 2, pb.y + 8);
  ok(await page.locator('.sed__sheet--form').count() === 1, 'ankete tek dokunuş düzenleme formunu açıyor');
  await page.locator('.sed__sheet--form .sed__chip--danger').click(); await page.waitForTimeout(100);
  ok(await page.locator('.sol [data-k="poll"]').count() === 0, 'formdaki çöp ikonu anketi siliyor');
  // Diğer araçlar: geri sayım, saat, konum (elle), çizim, müzik — her biri eklenir, kontroller çakışmaz
  const stk = async (tile) => { await page.locator('.sed__rail button').nth(1).click(); await page.locator(`.sed__tile--${tile}`).click(); };
  await stk('countdown'); await page.locator('.sed__panel input').first().fill('Bahar şenliği'); await page.locator('.sed__panel button[type=submit]').click();
  await stk('clock');
  await stk('location'); await page.locator('.sed__loc input[type=search]').fill('Kütüphane'); await page.locator('.sed__placeown').click();
  if ((await page.locator('.sed__chev').getAttribute('aria-expanded')) !== 'true') await page.locator('.sed__chev').click();
  await page.locator('.sed__rail button[aria-label="Çizim"], .sed__rail button[aria-label="رسم"], .sed__rail button[aria-label="Draw"]').first().click();
  await page.locator('.sdraw--pad').waitFor();
  await io.drag(col.l + col.w * 0.25, H * 0.42, col.l + col.w * 0.7, H * 0.47, { steps: 10 });
  await page.locator('.sed__sheet .sed__chip--ok').click();
  await page.locator('.sed__rail button').nth(2).click();
  await page.locator('.mpick__search input').fill('kampus');
  await page.locator('.mpick__row .btn--primary').first().click({ timeout: 8000 });
  await page.waitForTimeout(250);
  ok(await page.locator('.sed__mchip').count() === 1, 'müzik eklendi (üstte şarkı çipi)');
  const kinds = await page.evaluate(() => [...document.querySelectorAll('.sol [data-k]')].map((e) => e.dataset.k).sort().join(','));
  ok(['clock', 'countdown', 'emoji', 'location'].every((k) => kinds.includes(k)) && await page.locator('.sol canvas.sdraw').count() === 1, `geri sayım, saat, konum, çizim eklendi (${kinds})`);
  const lay2 = await page.evaluate(() => {
    const els = [...document.querySelectorAll('.sed__rail > button, .sed__top button, .sed__bar button, .sed__cap textarea, .sed__mchip')].filter((e) => e.offsetParent);
    const B = els.map((e) => e.getBoundingClientRect()); let n = 0;
    for (let i = 0; i < B.length; i += 1) for (let j = i + 1; j < B.length; j += 1) { if (els[i].contains(els[j]) || els[j].contains(els[i])) continue; const a = B[i]; const b = B[j]; if (a.left < b.right - 1 && b.left < a.right - 1 && a.top < b.bottom - 1 && b.top < a.bottom - 1) n += 1; }
    return n;
  });
  ok(lay2 === 0, `müzik çipi ve kontroller çakışmıyor (${lay2})`);
  await shot(page, `09-son-${tag}`);
  // paylaş: açıklama, öğeler ve müzik kaydedilir
  await page.locator('.sed__go').click();
  await page.locator('.sed').waitFor({ state: 'detached', timeout: 10000 }).catch(() => {});
  const ins = log.inserts[0] || {}; const ks = (ins.overlays || []).map((o) => o.k);
  ok(log.inserts.length === 1 && ins.caption === 'Kampüste güzel bir gün ğüşİ' && ['emoji', 'countdown', 'clock', 'location', 'draw'].every((k) => ks.includes(k)) && ins.music?.title === 'Kampüs Şarkısı', `paylaşıldı (açıklama + ${ks.join(',')} + müzik)`);
  ok(!errors.length, `konsolda hata yok${errors.length ? `: ${errors.join(' | ')}` : ''}`);
  await ctx.close();
}

/** D) Profil düğmeleri: ana düğmeler eşit, ikonlar yan yana, hiçbiri kesilmiyor / taşmıyor. */
async function profileButtons(browser, W, theme, lang) {
  const tag = `${W}-${theme}-${lang}`;
  console.log(`\n▶ Profil düğmeleri ${tag}`);
  const ctx = await newContext(browser, { width: W, theme, lang });
  const { page, errors } = await openPage(ctx);
  for (const [path, name] of [['/profil', 'ben'], [`/profil/${OTHER}`, 'baskasi']]) {
    await page.goto(BASE + path, { waitUntil: 'domcontentloaded' }); await page.waitForTimeout(1300);
    await page.locator('.pf-cta').scrollIntoViewIfNeeded();
    const m = await page.evaluate(() => {
      const cta = document.querySelector('.pf-cta'); const c = cta.getBoundingClientRect();
      const kids = [...cta.children].map((e) => { const r = e.getBoundingClientRect(); const rg = document.createRange(); rg.selectNodeContents(e); const t = rg.getBoundingClientRect(); return { r, icon: e.classList.contains('pf-cta__icon'), over: t.width > 0 && (t.left < r.left - 1 || t.right > r.right + 1) }; }).sort((x, y) => x.r.left - y.r.left); // metnin gerçek kutusu (RTL'de süs katmanı scrollWidth'i şişirir)
      const main = kids.filter((k) => !k.icon); const icons = kids.filter((k) => k.icon);
      const out = kids.filter((k) => k.r.left < c.left - 0.5 || k.r.right > c.right + 0.5).length;
      const eq = main.length < 2 || Math.abs(main[0].r.width - main[1].r.width) < 1;
      const mainRow = main.length < 2 || Math.abs(main[0].r.top - main[1].r.top) < 1;
      const iconsRow = icons.length < 2 || Math.abs(icons[0].r.top - icons[1].r.top) < 1;
      const adj = icons.length < 2 || Math.abs(icons[1].r.left - icons[0].r.right) <= 8;
      const sameLine = icons.length && Math.abs(icons[0].r.top - main[0].r.top) < 1;
      const centered = sameLine || !icons.length || Math.abs((icons[0].r.left + icons[icons.length - 1].r.right) / 2 - (c.left + c.right) / 2) < 1.5;
      const sq = icons.every((k) => k.r.width >= 40 && k.r.height >= 40);
      return { out, eq, mainRow, iconsRow, adj, centered, sq, over: kids.filter((k) => k.over).length, sameLine: Boolean(sameLine), n: kids.length, hov: document.documentElement.scrollWidth > innerWidth };
    });
    ok(m.out === 0 && m.over === 0 && !m.hov, `${name}: düğmeler kartın içinde, yazı kesilmiyor (${m.out}/${m.over})`);
    ok((W > 640 || m.eq) && m.mainRow, `${name}: ana düğmeler ${W <= 640 ? 'eşit genişlikte ' : ''}tek satır`);
    ok(m.iconsRow && m.adj && m.centered && m.sq, `${name}: ikon düğmeleri yan yana, ${m.sameLine ? 'aynı satırın sonunda' : 'altta ortalı'}`);
    await shot(page, `20-profil-${name}-${tag}`);
  }
  // E) Menü avatarı ve sayfadaki avatar baş harfleri ortada
  if (W < 900) {
    await page.locator('[data-tour="menu-mobil"]').click(); await page.waitForTimeout(450);
    await shot(page, `21-menu-${tag}`);
  }
  const av = await page.evaluate(() => [...document.querySelectorAll('.avatar .avatar__fallback')].filter((f) => f.offsetParent && f.getBoundingClientRect().width >= 18).map((f) => {
    const a = f.parentElement.getBoundingClientRect(); const rg = document.createRange(); rg.selectNodeContents(f); const t = rg.getBoundingClientRect();
    return { dy: t.top + t.height / 2 - (a.top + a.height / 2), dx: t.left + t.width / 2 - (a.left + a.width / 2), w: a.width, inMenu: Boolean(f.closest('.mm')) };
  }));
  const bad = av.filter((a) => Math.abs(a.dy) > Math.max(1.5, a.w * 0.06) || Math.abs(a.dx) > 1.5);
  ok(av.length > 0 && bad.length === 0, `avatar baş harfleri ortada (${av.length} avatar${bad.length ? `, sorun: ${bad.map((b) => `${r1(b.dx)}/${r1(b.dy)}@${b.w}`).join(' ')}` : ''})`);
  if (W < 900) {
    const mm = await page.evaluate(() => { const a = document.querySelector('.mm__me .avatar').getBoundingClientRect(); const h = document.querySelector('.mm__head').getBoundingClientRect(); const s = document.querySelector('.mm__me strong').getBoundingClientRect(); return { l: a.left, t: a.top, b: a.bottom, ht: h.top, mid: Math.abs((a.top + a.bottom) / 2 - (s.top + s.bottom) / 2 - 0), sh: s.height }; });
    ok(mm.l >= 12 && mm.t >= mm.ht - 0.5, `menü avatarı tam görünür, kenara yapışık değil (sol=${r1(mm.l)})`);
  }
  ok(!errors.length, `konsolda hata yok${errors.length ? `: ${errors.join(' | ')}` : ''}`);
  await ctx.close();
}

const browser = await chromium.launch({ executablePath: chromePath() });
const run = async (name, fn) => { if (ONLY && !name.includes(ONLY)) return; try { await fn(); } catch (e) { fails.push(`${name}: ${e.message.split('\n')[0]}`); console.log('  ✗ HATA', name, e.message.split('\n')[0]); } };
try {
  const tmp = await browser.newPage();
  const jpeg = await fakeJpeg(tmp);
  await tmp.close();
  for (const lang of LANGS) for (const sz of SIZES) for (const th of THEMES) await run(`editör ${sz.join('x')}-${th}-${lang}`, () => editorFlow(browser, sz, th, lang, jpeg));
  for (const sz of SIZES.filter(([w]) => w <= 430)) for (const kb of ['vv', 'resize']) await run(`klavye ${kb} ${sz.join('x')}`, () => editorFlow(browser, sz, 'dark', LANGS[0], jpeg, kb));
  for (const lang of LANGS) for (const w of [320, 360, 375, 390, 412, 430, 768, 1280]) for (const th of THEMES) await run(`profil ${w}-${th}-${lang}`, () => profileButtons(browser, w, th, lang));
} finally {
  await browser.close();
}
console.log(`\nSONUÇ: ${checks} ölçüm, ${fails.length ? `${fails.length} sorun` : 'sorun yok'}  (ekran görüntüleri: ${OUT})`);
if (fails.length) { fails.forEach((f) => console.log(' -', f)); process.exit(1); }
