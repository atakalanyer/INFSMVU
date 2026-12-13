#!/usr/bin/env node
/**
 * HİKÂYE TESTİ — hikâye editörünü ve izleyicisini sahte Supabase ile açar, adım adım dener, ekran görüntüsü alır.
 * Gerçek veritabanına DOKUNMAZ. Konum (geolocation) ve OpenStreetMap Nominatim yanıtları da sahtedir.
 *
 * Çalıştırma (frontend klasöründe, iki ayrı terminal):
 *   1) VITE_SUPABASE_URL=https://mock-proje.supabase.co VITE_SUPABASE_ANON_KEY=sahte npx vite --port 5199 --strictPort
 *   2) node scripts/hikaye-testi.mjs
 *   Ortam: OUT=<ekran görüntüsü klasörü> (varsayılan: ./hikaye-ekran), ONLY=<adım adı parçası, ör. konum>
 *          SIZES=360x640,390x844,430x932,466x651,768x1024,1280x800  THEMES=light,dark
 * Çıkış kodu: hata varsa 1.
 */
import { chromium } from 'playwright';
import { mkdirSync } from 'node:fs';
import { join } from 'node:path';
import { BASE, ME, OTHER, chromePath, newContext, openPage } from './test-ortami.mjs';

const OUT = process.env.OUT || 'hikaye-ekran';
const SIZES = (process.env.SIZES || '360x640,390x844,430x932,466x651,768x1024,1280x800').split(',').map((s) => s.split('x').map(Number));
const THEMES = (process.env.THEMES || 'light,dark').split(',');
mkdirSync(OUT, { recursive: true });

const fails = [];
const ok = (cond, msg) => { if (!cond) { fails.push(msg); console.log('  ✗', msg); } else console.log('  ✓', msg); };
const iso = (ms) => new Date(Date.now() + ms).toISOString();
const LAT = 41.0186; const LON = 28.9497; // sahte konum (Fatih)

const STORIES = [
  { id: 's-me', author_id: ME, media_path: `${ME}/hikaye-1.jpg`, media_type: 'image', poster_path: null, caption: null, music: null, filter: 'none', view_count: 3, created_at: iso(-3600e3), expires_at: iso(20 * 3600e3),
    overlays: [{ k: 'poll', q: 'Final mi vize mi?', a: 'Final', b: 'Vize', x: 50, y: 30, size: 4 }, { k: 'slider', q: 'Bugün ne kadar yorgunsun?', e: '😴', x: 50, y: 62, size: 4 }] },
  { id: 's-old', author_id: OTHER, media_path: `${OTHER}/hikaye-2.jpg`, media_type: 'image', poster_path: null, caption: null, music: null, filter: 'warm', view_count: 0, created_at: iso(-7200e3), expires_at: iso(10 * 3600e3),
    overlays: [{ k: 'text', text: 'Eski hikâye yazısı', color: '#ffffff', bg: 'dark', font: 'bold', size: 8, x: 50, y: 30 }, { k: 'emoji', e: '🔥', size: 18, x: 30, y: 60, rot: 15 }, { k: 'mention', uid: ME, name: 'Deniz Yılmaz', x: 60, y: 80 }] },
  { id: 's-new', author_id: OTHER, media_path: `${OTHER}/hikaye-3.jpg`, media_type: 'image', poster_path: null, caption: 'Kampüste güzel bir gün', music: null, filter: 'none', view_count: 0, created_at: iso(-600e3), expires_at: iso(23 * 3600e3),
    overlays: [
      { k: 'poll', q: 'Kampüs kafesi mi?', a: 'Evet', b: 'Hayır', x: 50, y: 22, size: 4 },
      { k: 'question', q: 'Bana bir soru sor', x: 50, y: 46, size: 4, rot: -4 },
      { k: 'slider', q: 'Ne kadar heyecanlısın?', e: '🔥', x: 50, y: 68, size: 4 },
      { k: 'clock', t: Date.now(), v: 'time', x: 18, y: 8, size: 8 },
      { k: 'location', text: 'Fatih, İstanbul', variant: 'color', x: 72, y: 8, size: 3.6 },
      { k: 'draw', x: 50, y: 50, s: [{ c: '#f6c95e', w: 1.6, p: [10, 90, 20, 85, 30, 92, 40, 86] }, { c: '#4cc9f0', w: 3, h: 1, p: [60, 90, 80, 90] }] },
    ] },
];

const REVERSE = { name: 'Fatih Sultan Mehmet Vakıf Üniversitesi', address: { amenity: 'FSMVÜ', suburb: 'Balat', city_district: 'Fatih', city: 'İstanbul', country: 'Türkiye' }, lat: String(LAT), lon: String(LON) };
const SEARCH = [
  { name: 'Galata Kulesi', display_name: 'Galata Kulesi, Beyoğlu, İstanbul, Türkiye', address: { city_district: 'Beyoğlu', city: 'İstanbul', country: 'Türkiye' }, lat: '41.0256', lon: '28.9741' },
  { name: 'Galata Köprüsü', display_name: 'Galata Köprüsü, Fatih, İstanbul, Türkiye', address: { city_district: 'Fatih', city: 'İstanbul', country: 'Türkiye' }, lat: '41.02', lon: '28.97' },
];

async function fakeJpeg(page) {
  const b64 = await page.evaluate(() => {
    const c = document.createElement('canvas'); c.width = 1200; c.height = 900; // yatay fotoğraf: "doldur" ile kenardan kenara
    const g = c.getContext('2d');
    const gr = g.createLinearGradient(0, 0, 1200, 900); gr.addColorStop(0, '#2b5876'); gr.addColorStop(1, '#f5af19');
    g.fillStyle = gr; g.fillRect(0, 0, 1200, 900);
    g.fillStyle = '#fff'; g.font = 'bold 90px sans-serif'; g.fillText('FSMVÜ', 380, 470);
    return c.toDataURL('image/jpeg', 0.85).split(',')[1];
  });
  return Buffer.from(b64, 'base64');
}

async function routeStories(page, jpeg, log, { guard = 34, nominatim = 'ok' } = {}) {
  const h = { 'access-control-allow-origin': '*', 'content-range': '0-0/0' };
  await page.route(/mock-proje\.supabase\.co\/storage\/v1\/object\/public\//, (r) => r.fulfill({ status: 200, contentType: 'image/jpeg', body: jpeg }));
  await page.route(/mock-proje\.supabase\.co\/storage\/v1\/object\/posts\//, (r) => { log.uploads.push(r.request().url()); return r.fulfill({ status: 200, contentType: 'application/json', headers: h, body: JSON.stringify({ Key: 'posts/x', Id: 'x' }) }); });
  await page.route(/mock-proje\.supabase\.co\/rest\/v1\/(stories|story_views|story_poll_votes|story_highlights)(\?|$)/, async (r) => {
    const req = r.request();
    const table = new URL(req.url()).pathname.split('/')[3];
    if (req.method() === 'OPTIONS') return r.fulfill({ status: 200, headers: { ...h, 'access-control-allow-headers': '*', 'access-control-allow-methods': '*' } });
    if (req.method() === 'POST') {
      let body = {}; try { body = JSON.parse(req.postData() || '{}'); } catch { /* */ }
      if (table === 'stories') { log.inserts.push(body); log.raw.push(req.postData() || ''); }
      if (table === 'story_poll_votes') log.votes.push(body);
      const row = { id: `yeni-${log.inserts.length}`, view_count: 0, created_at: new Date().toISOString(), expires_at: iso(24 * 3600e3), ...(Array.isArray(body) ? body[0] : body) };
      return r.fulfill({ status: 201, contentType: 'application/json', headers: h, body: JSON.stringify((req.headers().accept || '').includes('vnd.pgrst.object') ? row : [row]) });
    }
    if (table === 'stories') return r.fulfill({ status: 200, contentType: 'application/json', headers: h, body: JSON.stringify(STORIES) });
    if (table === 'story_poll_votes') return r.fulfill({ status: 200, contentType: 'application/json', headers: h, body: JSON.stringify([{ idx: 0, voter_id: OTHER, choice: 1 }]) });
    return r.fulfill({ status: 200, contentType: 'application/json', headers: h, body: '[]' });
  });
  await page.route(/mock-proje\.supabase\.co\/rest\/v1\/rpc\/story_poll_results/, (r) => {
    let p = {}; try { p = JSON.parse(r.request().postData() || '{}'); } catch { /* */ }
    const rows = p.p_story === 's-me' ? [{ idx: 0, p0: 60, p1: 40, n: 5, c0: 3, c1: 2 }, { idx: 1, avg: 72, n: 4 }] : (log.votes.length ? [{ idx: 0, my: log.votes[0].choice, p0: 35, p1: 65 }] : []);
    return r.fulfill({ status: 200, contentType: 'application/json', headers: h, body: JSON.stringify(rows) });
  });
  await page.route(/mock-proje\.supabase\.co\/rest\/v1\/rpc\/story_guard_version/, (r) => (guard
    ? r.fulfill({ status: 200, contentType: 'application/json', headers: h, body: String(guard) })
    : r.fulfill({ status: 404, contentType: 'application/json', headers: h, body: JSON.stringify({ code: 'PGRST202', message: 'Could not find the function' }) })));
  await page.route(/nominatim\.openstreetmap\.org/, (r) => {
    const u = new URL(r.request().url());
    log.nominatim.push(u.pathname + u.search);
    if (nominatim === 'fail') return r.abort('internetdisconnected');
    const body = u.pathname.startsWith('/reverse') ? REVERSE : SEARCH;
    return r.fulfill({ status: 200, contentType: 'application/json', headers: { 'access-control-allow-origin': '*' }, body: JSON.stringify(body) });
  });
}

const shot = (page, name) => page.screenshot({ path: join(OUT, `${name}.png`) });
const newLog = () => ({ inserts: [], raw: [], uploads: [], votes: [], nominatim: [] });

async function openEditor(page) {
  await page.goto(`${BASE}/`, { waitUntil: 'domcontentloaded' });
  await page.waitForTimeout(1200);
  await page.locator('.rail__plus').first().click();
  await page.locator('.sed__pick').waitFor({ timeout: 8000 });
}
async function pickFiles(page, jpeg, n = 1) {
  await page.locator('.sed input[type=file][multiple]').first().setInputFiles(Array.from({ length: n }, (_, i) => ({ name: `f${i}.jpg`, mimeType: 'image/jpeg', buffer: jpeg })));
  await page.locator('.sed__canvas').waitFor();
  await page.waitForTimeout(400);
}
const tool = (page, label) => page.locator(`.sed__rail button[aria-label="${label}"]`);
async function more(page) { if ((await page.locator('.sed__chev').getAttribute('aria-expanded')) !== 'true') await page.locator('.sed__chev').click(); }
const rect = (page, sel) => page.evaluate((s) => { const b = document.querySelector(s)?.getBoundingClientRect(); return b ? { l: b.left, t: b.top, r: b.right, b: b.bottom, w: b.width, h: b.height } : null; }, sel);

async function editorFlow(browser, [width, height], theme, jpeg) {
  const tag = `${width}x${height}-${theme}`;
  console.log(`\n▶ Editör ${tag}`);
  const ctx = await newContext(browser, { width, height, theme });
  const { page, errors } = await openPage(ctx);
  const log = newLog();
  await routeStories(page, jpeg, log);
  await openEditor(page);
  await shot(page, `01-secim-${tag}`);
  await pickFiles(page, jpeg, 2);
  ok((await page.locator('.sed__pager').textContent()) === '1/2', 'çoklu seçim: 1/2 göstergesi');

  // A) Tam ekran: medya kenardan kenara, siyah/gri boşluk yok, alt çubuk tamamen görünür
  const cv = await rect(page, '.sed__canvas'); const col = await rect(page, '.sed__col'); const bar = await rect(page, '.sed__bar');
  // Görev 8: tuval izleyiciyle aynı (9:16 sığdır) → telefonda tam GENİŞLİK, yanlar 0; üst/alt boşlukta bulanık arka plan
  if (width < 700) ok(cv.l >= -0.5 && cv.r <= width + 0.5 && cv.t >= -0.5 && cv.b <= height + 0.5 && (Math.abs(cv.w - width) <= 0.75 || Math.abs(cv.h - height) <= 0.75) && Math.abs(cv.w / cv.h - 9 / 16) < 0.01 && col.w === width && col.h === height, `telefonda medya 9:16, bir kenardan kenara, taşmıyor (${Math.round(cv.w)}×${Math.round(cv.h)})`);
  else ok(Math.abs(col.l + col.w / 2 - width / 2) < 2 && Math.abs(col.w / col.h - 9 / 16) < 0.01 && cv.l <= col.l + 0.5 && cv.r >= col.r - 0.5, `masaüstünde ortada 9:16 sütun (x=${Math.round(col.l)}, ${Math.round(col.w)}×${Math.round(col.h)})`);
  ok(bar.b <= height + 0.5 && bar.t >= 0 && bar.h >= 44, `alt çubuk tam görünüyor (alt=${Math.round(bar.b)}/${height})`);
  ok(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth), 'yatay taşma yok');
  const rail = await rect(page, '.sed__rail');
  ok(rail.r <= col.r && rail.l >= col.l + col.w / 2, 'araç sütunu sağ kenarda');
  const overlaps = await page.evaluate(() => {
    const els = [...document.querySelectorAll('.sed__rail > button, .sed__top button, .sed__bar button, .sed__cap textarea')].filter((e) => e.offsetParent);
    const R = els.map((e) => e.getBoundingClientRect());
    let n = 0;
    for (let i = 0; i < R.length; i += 1) for (let j = i + 1; j < R.length; j += 1) { const a = R[i]; const b = R[j]; if (a.left < b.right - 1 && b.left < a.right - 1 && a.top < b.bottom - 1 && b.top < a.bottom - 1) n += 1; }
    const cut = R.filter((r) => r.left < -0.5 || r.top < -0.5 || r.right > innerWidth + 0.5 || r.bottom > innerHeight + 0.5).length;
    return { n, cut };
  });
  ok(overlaps.n === 0 && overlaps.cut === 0, `düğmeler üst üste binmiyor ve kesilmiyor (${overlaps.n} çakışma, ${overlaps.cut} kesik)`);
  await shot(page, `02-editor-${tag}`);
  await more(page);
  await shot(page, `03-diger-araclar-${tag}`);
  await page.locator('.sed__chev').click();

  // Açıklama alanı
  await page.locator('.sed__cap textarea').fill('Kampüste bir gün');
  ok((await page.locator('.sed__cap textarea').inputValue()) === 'Kampüste bir gün', 'açıklama yazılabiliyor (boşluk dahil)');

  // Yazı aracı: stil, hizalama, arka plan, renk; boşluk tuşu çalışsın
  await tool(page, 'Yazı ekle').click();
  ok(await page.locator('.sed__bottom').count() === 0, 'yazı düzenlerken alt çubuk gizleniyor');
  await page.locator('.sed__txta').pressSequentially('Merhaba kampüs');
  ok((await page.locator('.sed__txta').inputValue()) === 'Merhaba kampüs', 'yazarken boşluk tuşu çalışıyor');
  await page.locator('.sed__txchip', { hasText: 'Neon' }).click();
  await page.locator('.sed__txbg').click(); await page.locator('.sed__txbg').click(); await page.locator('.sed__txbg').click(); // yok→siyah→beyaz→vurgulu
  await page.locator('.sed__txwheel').click();
  await page.locator('.sed__txcolor').nth(5).click();
  await page.waitForTimeout(200);
  const tbox = await rect(page, '.sed__txbox'); const tools = await rect(page, '.sed__txtools');
  ok(tbox.b <= tools.t, `yazı düzenlerken araçların üstünde kalıyor (yazı alt=${Math.round(tbox.b)}, araçlar üst=${Math.round(tools.t)})`);
  ok(tbox.t >= 0 && tbox.l >= 0 && tbox.r <= width, 'düzenlenen yazı ekranda görünüyor');
  ok(tools.h <= Math.max(110, height * 0.16), `araç bloğu kompakt (${Math.round(tools.h)}/${height})`);
  await shot(page, `04-yazi-${tag}`);
  await page.locator('.sed__done').click();
  ok(await page.locator('.sed__bottom').count() === 1, 'Bitti ile alt çubuk geri geliyor');

  // Çıkartmalar
  const openStk = async () => { await tool(page, 'Çıkartmalar').click(); await page.locator('.sed__tiles').waitFor(); };
  await openStk();
  await shot(page, `05-cikartmalar-${tag}`);
  await page.locator('.sed__tile--poll').click(); await page.locator('.sed__panel input').first().fill('Hangisi?'); await page.locator('.sed__panel button[type=submit]').click();
  await openStk(); await page.locator('.sed__tile--countdown').click(); await page.locator('.sed__panel input').first().fill('Bahar şenliği'); await page.locator('.sed__panel button[type=submit]').click();
  await openStk(); await page.locator('.sed__tile--clock').click();
  await openStk(); await page.locator('.sed__panel input[type=search]').fill('kalp'); await page.waitForTimeout(150);
  await page.locator('.sed__emojis button').first().click();
  ok(await page.locator('.sol [data-k="poll"]').count() === 1 && await page.locator('.sol [data-k="countdown"]').count() === 1, 'anket ve geri sayım eklendi');
  // Seçim: ince çerçeve + 4 tutamak; boş yere dokununca kalkar
  ok(await page.locator('.sol .so.is-sel .so__h').count() === 4, 'seçili öğede 4 köşe tutamağı');
  const vis = await page.evaluate(() => { const c = document.querySelector('.sed__col').getBoundingClientRect(); return [...document.querySelectorAll('.sol .so')].every((e) => { const r = e.getBoundingClientRect(); const x = r.left + r.width / 2; const y = r.top + r.height / 2; return x > c.left && x < c.right && y > c.top && y < c.bottom; }); });
  ok(vis, 'tüm çıkartmaların merkezi ekranın görünen alanında');
  await shot(page, `06-cikartmali-${tag}`);
  await page.mouse.click(col.l + col.w * 0.12, col.t + col.h * 0.5);
  await page.waitForTimeout(150);
  ok(await page.locator('.sol .so.is-sel').count() === 0, 'boş yere dokununca seçim kalkıyor');

  // Sürükle + güvenli alan: öğe ekran dışına sürüklenemez
  const clk = page.locator('.sol [data-k="clock"]');
  const cb = await clk.boundingBox();
  await page.mouse.move(cb.x + cb.width / 2, cb.y + cb.height / 2); await page.mouse.down();
  await page.mouse.move(-200, -200, { steps: 6 }); await page.mouse.up();
  const cb2 = await clk.boundingBox();
  ok(cb2.x + cb2.width / 2 >= col.l && cb2.y + cb2.height / 2 >= col.t, `öğe güvenli alanda kaldı (${Math.round(cb2.x + cb2.width / 2)}, ${Math.round(cb2.y + cb2.height / 2)})`);

  // Geri al / yinele (küçük üst ikonlar)
  await page.waitForTimeout(500);
  const n0 = await page.locator('.sol .so').count();
  await page.locator('.sed__mini[aria-label="Geri al"]').click(); await page.waitForTimeout(80);
  await page.locator('.sed__mini[aria-label="Geri al"]').click(); await page.waitForTimeout(80);
  const n1 = await page.locator('.sol .so').count();
  await page.locator('.sed__mini[aria-label="Yinele"]').click(); await page.locator('.sed__mini[aria-label="Yinele"]').click(); await page.waitForTimeout(80);
  ok(n1 < n0 && (await page.locator('.sol .so').count()) === n0, `geri al/yinele (${n0}→${n1}→${await page.locator('.sol .so').count()})`);

  // Çizim: kalem, fosforlu, kalınlık kaydırıcısı
  await more(page); await tool(page, 'Çizim').click();
  await page.locator('.sdraw--pad').waitFor();
  const draw = async (y) => { await page.mouse.move(col.l + col.w * 0.2, col.t + col.h * y); await page.mouse.down(); for (let i = 1; i <= 10; i += 1) await page.mouse.move(col.l + col.w * (0.2 + i * 0.05), col.t + col.h * (y + Math.sin(i / 2) * 0.03)); await page.mouse.up(); };
  await draw(0.45);
  await page.locator('.sed__sheet .sed__chip', { hasText: 'Fosforlu' }).click();
  await page.locator('.sed__sheet input[type=range]').fill('3');
  await draw(0.55);
  await shot(page, `07-cizim-${tag}`);
  await page.locator('.sed__sheet .sed__chip--ok').click();
  ok(await page.locator('.sol canvas.sdraw').count() === 1, 'çizim katmanda görünüyor');

  // Sığdır / doldur
  await more(page); await tool(page, 'Doldur').click();
  await more(page);
  ok((await page.locator('.sed__fitbtn').getAttribute('aria-pressed')) === 'true', 'sığdır/doldur geçişi (varsayılan sığdır, düğmeyle doldur)');

  // Paylaş (ilk iki hikâye) — fotoğraf "sığdır" dahil 9:16'ya işlenir
  await page.locator('.sed__go').click();
  await page.locator('.sed').waitFor({ state: 'detached', timeout: 10000 }).catch(() => {});
  ok(log.inserts.length === 2 && log.uploads.length === 2, `2 hikâye paylaşıldı (yükleme ${log.uploads.length}, kayıt ${log.inserts.length})`);
  if (log.inserts[0]) ok(log.inserts[0].caption === 'Kampüste bir gün', 'açıklama kaydedildi');
  ok(!errors.length, `konsolda hata yok${errors.length ? ': ' + errors.join(' | ') : ''}`);
  await ctx.close();
}

/** Konum çıkartması: izin verildi → yakın yerler → seç → paylaş; lat/lng veritabanına gitmez. */
async function locationGranted(browser, jpeg, [width, height] = [390, 844], lang = 'tr') {
  console.log(`\n▶ Konum: izin verildi (${width}x${height}, ${lang})`);
  const ctx = await newContext(browser, { width, height, lang });
  await ctx.grantPermissions(['geolocation'], { origin: BASE });
  await ctx.setGeolocation({ latitude: LAT, longitude: LON, accuracy: 20 });
  const { page, errors } = await openPage(ctx);
  const log = newLog();
  await routeStories(page, jpeg, log);
  await page.addInitScript(() => { try { localStorage.removeItem('hikaye-konum-bilgi'); } catch { /* */ } });
  await openEditor(page);
  await pickFiles(page, jpeg);
  await page.locator('.sed__rail button').nth(1).click();
  await page.locator('.sed__tile--location').click();
  ok(await page.locator('.sed__privacy').count() === 1, 'ilk kullanımda gizlilik bilgisi gösterildi');
  await page.locator('.sed__places li').first().waitFor({ timeout: 8000 });
  const names = await page.locator('.sed__places b').allTextContents();
  ok(names.includes('Fatih, İstanbul') && names.length >= 3, `yakın yer önerileri: ${names.join(' | ')}`);
  ok(log.nominatim.some((u) => u.includes(`accept-language=${lang}`)), 'Nominatim isteği uygulama diliyle');
  await shot(page, `20-konum-liste-${width}-${lang}`);
  // Arama (400 ms bekleme) → seç
  await page.locator('.sed__loc input[type=search]').fill('Galata');
  await page.locator('.sed__places b', { hasText: 'Galata Kulesi' }).waitFor({ timeout: 6000 });
  ok(log.nominatim.some((u) => u.startsWith('/search') && u.includes('q=Galata')), 'yazarak arama çalışıyor');
  await page.locator('.sed__places button', { hasText: 'Galata Kulesi' }).click();
  const st = page.locator('.sol [data-k="location"]');
  ok((await st.textContent()).includes('Galata Kulesi'), 'konum çıkartması eklendi');
  // Dokununca görünüm değişir (beyaz → beyaz küçük harf)
  const sb = await st.boundingBox();
  await page.mouse.click(sb.x + sb.width / 2, sb.y + sb.height / 2);
  await page.waitForTimeout(150);
  ok(await st.evaluate((e) => e.className.includes('so--loc-whiteLower')), 'dokununca görünüm değişiyor');
  await shot(page, `21-konum-cikartma-${width}-${lang}`);
  // İki parmakla büyütme+döndürme (dokunmatik)
  const cx = sb.x + sb.width / 2; const cy = sb.y + sb.height / 2;
  const cdp = await page.context().newCDPSession(page);
  await cdp.send('Input.dispatchTouchEvent', { type: 'touchStart', touchPoints: [{ x: cx, y: cy, id: 1 }] });
  await cdp.send('Input.dispatchTouchEvent', { type: 'touchStart', touchPoints: [{ x: cx, y: cy, id: 1 }, { x: cx + 50, y: cy + 8, id: 2 }] });
  for (let i = 1; i <= 8; i += 1) { const a = (i / 8) * 0.5; const d = 50 + i * 10; await cdp.send('Input.dispatchTouchEvent', { type: 'touchMove', touchPoints: [{ x: cx, y: cy, id: 1 }, { x: cx + d * Math.cos(a), y: cy + 8 + d * Math.sin(a), id: 2 }] }); await page.waitForTimeout(16); }
  await cdp.send('Input.dispatchTouchEvent', { type: 'touchEnd', touchPoints: [] });
  await page.waitForTimeout(150);
  const tr = await st.evaluate((e) => ({ s: parseFloat(e.style.getPropertyValue('--s')), t: e.style.transform }));
  ok(tr.s > 4.4 && /rotate\((?!0deg)/.test(tr.t), `konum çıkartması iki parmakla büyüyüp dönüyor (--s=${tr.s.toFixed(2)})`);
  // Paylaş → overlays'te yalnız yer adı; lat/lng YOK
  await page.locator('.sed__go').click();
  await page.locator('.sed').waitFor({ state: 'detached', timeout: 10000 }).catch(() => {});
  const ov = log.inserts[0]?.overlays || [];
  const locO = ov.find((o) => o.k === 'location');
  ok(Boolean(locO) && locO.text === 'Galata Kulesi', 'konumlu hikâye paylaşıldı');
  ok(locO && Object.keys(locO).every((k) => ['k', 'x', 'y', 'size', 'rot', 'text', 'variant'].includes(k)), `konum öğesinde yalnız izinli alanlar (${locO ? Object.keys(locO).join(',') : '-'})`);
  const raw = log.raw.join(' ');
  const keys = new Set();
  const walk = (v) => { if (Array.isArray(v)) v.forEach(walk); else if (v && typeof v === 'object') Object.entries(v).forEach(([k, x]) => { keys.add(k.toLowerCase()); walk(x); }); };
  log.inserts.forEach(walk);
  const bad = [...keys].filter((k) => /^(lat|lng|lon|long|latitude|longitude|coords?|coordinates|geo|gps|accuracy)$/.test(k));
  ok(!bad.length && !raw.includes(String(LAT)) && !raw.includes(String(LON)) && !raw.includes('41.0256') && !raw.includes('28.9741'), `veritabanına giden JSON'da enlem/boylam yok${bad.length ? ` (${bad})` : ''}`);
  ok(!errors.length, `konsolda hata yok${errors.length ? ': ' + errors.join(' | ') : ''}`);
  await ctx.close();
}

/** Konum hataları: izin yok / zaman aşımı / çevrimdışı / ek-34 yok. Hepsinde elle ekleme mümkün, ekran çökmez. */
async function locationErrors(browser, jpeg) {
  const cases = [
    { name: 'izin reddedildi', expect: 'Konum izni verilmedi', setup: async (ctx) => { await ctx.clearPermissions(); }, init: () => { navigator.geolocation.getCurrentPosition = (ok, err) => setTimeout(() => err({ code: 1, message: 'denied' }), 50); } },
    { name: 'zaman aşımı', expect: 'zamanında alınamadı', init: () => { navigator.geolocation.getCurrentPosition = (ok, err) => setTimeout(() => err({ code: 3, message: 'timeout' }), 50); } },
    { name: 'çevrimdışı (Nominatim yok)', expect: 'kendin ekleyebilirsin', nominatim: 'fail', granted: true },
  ];
  for (const c of cases) {
    console.log(`\n▶ Konum: ${c.name}`);
    const ctx = await newContext(browser, { width: 390, height: 844 });
    if (c.granted) { await ctx.grantPermissions(['geolocation'], { origin: BASE }); await ctx.setGeolocation({ latitude: LAT, longitude: LON }); }
    if (c.setup) await c.setup(ctx);
    if (c.init) await ctx.addInitScript(c.init);
    const { page, errors } = await openPage(ctx);
    const log = newLog();
    await routeStories(page, jpeg, log, { nominatim: c.nominatim || 'ok' });
    await openEditor(page);
    await pickFiles(page, jpeg);
    await page.locator('.sed__rail button').nth(1).click();
    await page.locator('.sed__tile--location').click();
    await page.locator('.sed__locmsg.is-warn').waitFor({ timeout: 15000 });
    const msg = await page.locator('.sed__locmsg').textContent();
    ok(msg.includes(c.expect), `anlaşılır mesaj: “${msg.trim().slice(0, 70)}”`);
    await shot(page, `22-konum-${c.name.split(' ')[0]}`);
    await page.locator('.sed__loc input[type=search]').fill('Kütüphane');
    await page.locator('.sed__placeown').waitFor({ timeout: 6000 });
    await page.locator('.sed__placeown').click();
    ok((await page.locator('.sol [data-k="location"]').textContent()).includes('Kütüphane'), 'yer adı elle eklenebildi');
    ok(!errors.length, `konsolda hata yok${errors.length ? ': ' + errors.join(' | ') : ''}`);
    await ctx.close();
  }
  console.log('\n▶ Konum: ek-34 kurulu değil');
  const ctx = await newContext(browser, { width: 390, height: 844 });
  await ctx.addInitScript(() => { navigator.geolocation.getCurrentPosition = (ok, err) => setTimeout(() => err({ code: 1 }), 30); });
  const { page, errors } = await openPage(ctx);
  const log = newLog();
  await routeStories(page, jpeg, log, { guard: 0 });
  await openEditor(page);
  await pickFiles(page, jpeg);
  await page.locator('.sed__rail button').nth(1).click();
  await page.locator('.sed__tile--location').click();
  await page.locator('.sed__warn').waitFor({ timeout: 5000 });
  ok((await page.locator('.sed__warn').textContent()).includes('ek-34'), 'panelde "ek-34 gerekiyor" uyarısı');
  await page.locator('.sed__loc input[type=search]').fill('Kampüs');
  await page.locator('.sed__placeown').click();
  await page.locator('.sed__go').click();
  await page.locator('.sed__toast').waitFor({ timeout: 6000 });
  ok((await page.locator('.sed__toast').textContent()).includes('ek-34') && log.inserts.length === 0 && log.uploads.length === 0, 'paylaşım engellendi, içerik kaybolmadı');
  ok(await page.locator('.sol [data-k="location"]').count() === 1, 'çıkartma editörde duruyor');
  ok(!errors.length, `konsolda hata yok${errors.length ? ': ' + errors.join(' | ') : ''}`);
  await ctx.close();
}

async function textMode(browser, jpeg) {
  console.log('\n▶ Yazı (Aa) modu + çoklu paylaşım (390)');
  const ctx = await newContext(browser, { width: 390, height: 844 });
  const { page, errors } = await openPage(ctx);
  const log = newLog();
  await routeStories(page, jpeg, log);
  await openEditor(page);
  await page.locator('.sed__modes button', { hasText: 'Yazı' }).click();
  await page.locator('.sed__txta').fill('Yazılı hikâye');
  await page.locator('.sed__done').click();
  await tool(page, 'Efektler').click();
  await page.locator('.sed__bd').nth(3).click();
  await page.locator('.sed__sheet .sed__chip--ok').click();
  await shot(page, '08-yazi-modu');
  ok(await page.locator('.sed__backdrop').count() === 1, 'yazı modu: degrade arka plan');
  await more(page); await tool(page, 'Seçilen hikâyeler').click();
  await page.locator('.sed input[type=file][multiple]').first().setInputFiles([{ name: 'a.jpg', mimeType: 'image/jpeg', buffer: jpeg }, { name: 'b.jpg', mimeType: 'image/jpeg', buffer: jpeg }]);
  await page.waitForTimeout(400);
  ok((await page.locator('.sed__pager').textContent()) === '2/3', 'dosya ekleme menüden çalışıyor (2/3)');
  ok((await page.locator('.sed__go').getAttribute('aria-label')).includes('3'), 'paylaş düğmesi "3 hikâyeyi paylaş"');
  await page.locator('.sed__go').click();
  await page.locator('.sed').waitFor({ state: 'detached', timeout: 10000 }).catch(() => {});
  ok(log.inserts.length === 3 && log.inserts[0].overlays?.[0]?.k === 'text', `3 hikâye sırayla paylaşıldı (${log.inserts.length})`);
  ok(!errors.length, `konsolda hata yok${errors.length ? ': ' + errors.join(' | ') : ''}`);
  await ctx.close();
}

async function boomerang(browser) {
  console.log('\n▶ Boomerang (sahte kamera)');
  const ctx = await newContext(browser, { width: 390, height: 844 });
  await ctx.grantPermissions(['camera']);
  const { page, errors } = await openPage(ctx);
  const log = newLog();
  await page.goto(`${BASE}/`);
  const jpeg = await fakeJpeg(page);
  await routeStories(page, jpeg, log);
  await openEditor(page);
  const btn = page.locator('.sed__modes button', { hasText: 'Boomerang' });
  if (!(await btn.count())) { console.log('  – Boomerang bu tarayıcıda desteklenmiyor (düğme gizli) — atlandı'); await ctx.close(); return; }
  await btn.click();
  await page.locator('.cam__shutter:not([disabled])').waitFor({ timeout: 10000 });
  await page.waitForTimeout(800);
  await page.locator('.cam__shutter').click();
  await page.locator('.cam__bar .btn--primary').waitFor({ timeout: 20000 });
  await page.locator('.cam__bar .btn--primary').click();
  await page.locator('.sed__canvas video').waitFor({ timeout: 5000 });
  ok(await page.locator('.sed__badge').count() === 1, 'Boomerang editöre geldi');
  await page.locator('.sed__go').click();
  await page.locator('.sed').waitFor({ state: 'detached', timeout: 10000 }).catch(() => {});
  const crop = (log.inserts[0]?.overlays || []).find((o) => o.k === 'crop');
  ok(log.uploads.some((u) => /hikaye-boom-/.test(u)) && log.inserts[0]?.media_type === 'video' && Boolean(crop) && (crop.fit || 'contain') === 'contain', 'Boomerang video olarak, "sığdır" ayarıyla yüklendi');
  ok(!errors.length, `konsolda hata yok${errors.length ? ': ' + errors.join(' | ') : ''}`);
  await ctx.close();
}

async function viewerFlow(browser, [width, height], theme, jpeg) {
  const tag = `${width}x${height}-${theme}`;
  console.log(`\n▶ İzleyici ${tag}`);
  const ctx = await newContext(browser, { width, height, theme });
  const { page, errors } = await openPage(ctx);
  const log = newLog();
  await routeStories(page, jpeg, log);
  await page.goto(`${BASE}/`, { waitUntil: 'domcontentloaded' });
  await page.waitForTimeout(1500);
  await page.locator('.rail__btn2').first().click();
  await page.locator('.sv').waitFor();
  await page.locator('.sv__pause').click();
  await page.waitForTimeout(400);
  ok(await page.locator('.sv .so--text').count() === 1 && await page.locator('.sv .so--emoji').count() === 1 && await page.locator('.sv .so--mention').count() === 1, 'eski hikâye öğeleri bozulmadan görünüyor');
  await page.keyboard.press('ArrowRight');
  await page.waitForTimeout(500);
  ok(await page.locator('.sv .stk--poll').count() === 1 && await page.locator('.sv .so--loc-color').count() === 1 && await page.locator('.sv canvas.sdraw').count() === 1, 'yeni çıkartmalar, konum ve çizim izleyicide');
  const before = page.url();
  await page.locator('.sv .so--location').click();
  await page.waitForTimeout(300);
  ok(page.url() === before && await page.locator('.sv').count() === 1, 'konum çıkartmasına dokununca hiçbir yere gidilmiyor');
  await shot(page, `10-izleyici-${tag}`);
  await page.locator('.sv .stk__opt').nth(1).click();
  await page.waitForTimeout(600);
  ok(log.votes.length === 1 && log.votes[0].idx === 0, 'anket oyu gönderildi');
  ok(!errors.length, `konsolda hata yok${errors.length ? ': ' + errors.join(' | ') : ''}`);
  await ctx.close();
}

async function profilePlus(browser, width, theme) {
  console.log(`\n▶ Profil "+" ${width}-${theme}`);
  const ctx = await newContext(browser, { width, theme });
  const { page, errors } = await openPage(ctx);
  await page.goto(`${BASE}/profil`, { waitUntil: 'domcontentloaded' });
  await page.waitForTimeout(1500);
  ok(await page.locator('.pf-avatar__add').count() === 1, 'kendi profilimde "+" var');
  await page.locator('.pf-avatar__add').click();
  ok(await page.locator('.sed__pick').waitFor({ timeout: 8000 }).then(() => true).catch(() => false), '"+" hikâye ekranını açıyor');
  await page.keyboard.press('Escape');
  await page.goto(`${BASE}/profil/${OTHER}`, { waitUntil: 'domcontentloaded' });
  await page.waitForTimeout(1500);
  ok(await page.locator('.pf-avatar__add').count() === 0, 'başkasının profilinde "+" yok');
  ok(!errors.length, `konsolda hata yok${errors.length ? ': ' + errors.join(' | ') : ''}`);
  await ctx.close();
}

const browser = await chromium.launch({ executablePath: chromePath(), args: ['--use-fake-device-for-media-stream', '--use-fake-ui-for-media-stream'] });
const ONLY = process.env.ONLY || '';
const run = async (name, fn) => { if (ONLY && !name.includes(ONLY)) return; try { await fn(); } catch (e) { fails.push(`${name}: ${e.message.split('\n')[0]}`); console.log('  ✗ HATA', name, e.message.split('\n')[0]); } };
try {
  const tmp = await browser.newPage();
  const jpeg = await fakeJpeg(tmp);
  await tmp.close();
  for (const sz of SIZES) for (const th of THEMES) await run(`editör ${sz.join('x')}-${th}`, () => editorFlow(browser, sz, th, jpeg));
  for (const sz of [[390, 844], [1280, 800]]) for (const th of THEMES) await run(`izleyici ${sz.join('x')}-${th}`, () => viewerFlow(browser, sz, th, jpeg));
  await run('konum izin', () => locationGranted(browser, jpeg));
  await run('konum AR', () => locationGranted(browser, jpeg, [360, 640], 'ar'));
  await run('konum hatalar', () => locationErrors(browser, jpeg));
  await run('yazı modu', () => textMode(browser, jpeg));
  await run('boomerang', () => boomerang(browser));
  for (const th of THEMES) await run(`profil ${th}`, async () => { await profilePlus(browser, 390, th); await profilePlus(browser, 1280, th); });
} finally {
  await browser.close();
}
console.log(`\nSONUÇ: ${fails.length ? `${fails.length} sorun` : 'sorun yok'}  (ekran görüntüleri: ${OUT})`);
if (fails.length) { fails.forEach((f) => console.log(' -', f)); process.exit(1); }
