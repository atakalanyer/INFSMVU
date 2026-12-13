#!/usr/bin/env node
/**
 * HİKÂYE DOKUNMATİK TESTİ (Görev 7) — gerçek telefondaki gibi ÇOK PARMAKLI dokunma, sahte Supabase ile.
 * Playwright'ın fare/tek dokunma taklidi yerine CDP Input.dispatchTouchEvent kullanır (birden çok touchPoint, kimlikli):
 * Chromium bundan gerçek pointerdown/move/up/cancel dizileri üretir (telefondaki gibi örtük yakalama dahil).
 *
 * Senaryolar (her biri yazı öğesi üzerinde):
 *   1 dokun → düzenleyici açılır → Bitti → sürüklenebilir     2 tek parmak sürükle ×3
 *   3 iki parmak büyüt/döndür → ikisini AYNI anda bırak       4 iki parmak, sırayla bırak (1→2 ve 2→1)
 *   5 iki parmak → biri kalkar → kalanla sürükle (zıplamasız)  6 üç parmak değ/bırak
 *   7 hareket sırasında touchCancel (sistem hareketi)         8 hareket sırasında blur / visibilitychange
 *   9 uzun basış (700 ms): seçim yok, bağlam menüsü yok        10 çöp kutusuna bırak (silinir) / dışına bırak (kalır)
 *   11 kenarlara sürükle: görünen alanın dışına çıkmaz
 * Her senaryodan sonra: (a) jest durumu boşta (b) çöp kutusu + "Silmek için sürükle" gizli (c) kılavuz çizgisi yok
 *   (d) kontroller sönük değil (karartma yok) (e) aynı yazı hemen tek parmakla yeniden sürüklenebiliyor.
 * Ayrıca masaüstü (fare) regresyonu: tıkla → düzenle, sürükle, çöpe bırak.
 *
 * Çalıştırma (frontend klasöründe): önce sahte sunucu
 *   VITE_SUPABASE_URL=https://mock-proje.supabase.co VITE_SUPABASE_ANON_KEY=sahte npx vite --port 5199 --strictPort
 *   node scripts/hikaye-dokunmatik-testi.mjs
 *   Ortam: OUT=<klasör> (varsayılan ./hikaye-dokunmatik-ekran), SIZES=390x844,412x915,360x640,320x568, THEMES=light,dark,
 *          LANGS=tr,ar, ROUNDS=2, ONLY=<senaryo no listesi, ör. 3,5>, DESKTOP=0 (masaüstünü atla), VERBOSE=1
 * Çıkış kodu: hata varsa 1.
 */
import { chromium } from 'playwright';
import { mkdirSync } from 'node:fs';
import { join } from 'node:path';
import { BASE, chromePath, newContext, openPage } from './test-ortami.mjs';

const OUT = process.env.OUT || 'hikaye-dokunmatik-ekran';
const SIZES = (process.env.SIZES || '390x844,412x915,360x640,320x568').split(',').map((s) => s.split('x').map(Number));
const THEMES = (process.env.THEMES || 'light,dark').split(',');
const LANGS = (process.env.LANGS || 'tr,ar').split(',');
const ROUNDS = Number(process.env.ROUNDS || 2);
const ONLY = (process.env.ONLY || '').split(',').filter(Boolean).map(Number);
mkdirSync(OUT, { recursive: true });

const fails = [];
let checks = 0;
const ok = (cond, msg) => { checks += 1; if (!cond) { fails.push(msg); console.log('  ✗', msg); } else if (process.env.VERBOSE) console.log('  ✓', msg); return cond; };
const r1 = (v) => Math.round(v * 10) / 10;
const wait = (page, ms) => page.waitForTimeout(ms);

// Bağlam menüsü olaylarını kaydet (pencerede en son çalışan dinleyici: defaultPrevented kesin)
const PROBE = () => {
  window.__cm = [];
  window.addEventListener('contextmenu', (e) => { window.__cm.push(e.defaultPrevented); });
};

async function fakeJpeg(page, w, h, dark) {
  const b64 = await page.evaluate(([W, Hh, D]) => {
    const c = document.createElement('canvas'); c.width = W; c.height = Hh;
    const g = c.getContext('2d');
    if (D) { // koyu ekran görüntüsü (Görev 7-C): üst çubuk + e-posta satırı
      g.fillStyle = '#0d0f14'; g.fillRect(0, 0, W, Hh);
      g.fillStyle = '#1b1f2a'; g.fillRect(0, 0, W, Hh * 0.06);
      g.fillStyle = '#c9d1e0'; g.font = `${Math.round(W * 0.04)}px sans-serif`; g.fillText('ogrenci@stu.fsm.edu.tr', W * 0.06, Hh * 0.12);
      g.fillStyle = '#2a3140'; for (let i = 0; i < 6; i += 1) g.fillRect(W * 0.06, Hh * (0.2 + i * 0.1), W * 0.88, Hh * 0.06);
    } else {
      const gr = g.createLinearGradient(0, 0, W, Hh); gr.addColorStop(0, '#f2f2f2'); gr.addColorStop(1, '#f5af19');
      g.fillStyle = gr; g.fillRect(0, 0, W, Hh); g.fillStyle = '#123'; g.font = 'bold 90px sans-serif'; g.fillText('FSMVÜ', W / 2 - 200, Hh / 2);
    }
    return c.toDataURL('image/jpeg', 0.85).split(',')[1];
  }, [w, h, dark]);
  return Buffer.from(b64, 'base64');
}

async function openEditor(page, jpeg) {
  await page.goto(`${BASE}/`, { waitUntil: 'domcontentloaded' });
  await wait(page, 1100);
  await page.locator('.rail__plus').first().click();
  await page.locator('.sed__pick').waitFor({ timeout: 8000 });
  await page.locator('.sed input[type=file][multiple]').first().setInputFiles([{ name: 'a.jpg', mimeType: 'image/jpeg', buffer: jpeg }]);
  await page.locator('.sed__canvas').waitFor();
  await wait(page, 450);
}

const textEl = (page) => page.locator('.sol .so--text').first();
async function center(page) {
  const b = (await page.locator('.sol .so--text').count()) ? await textEl(page).boundingBox() : null;
  return b ? { x: b.x + b.width / 2, y: b.y + b.height / 2, w: b.width, h: b.height, l: b.x, r: b.x + b.width, t: b.y, b: b.y + b.height } : null;
}
async function addText(page, txt) {
  await page.locator('.sed__rail button').first().click();
  await page.locator('.sed__tx').waitFor();
  await page.keyboard.type(txt);
  await page.locator('.sed__done').click();
  await page.locator('.sed__tx').waitFor({ state: 'detached' });
  await wait(page, 200);
}

/** CDP çok parmaklı dokunma. pts: [{ id, x, y }] — o anda ekrandaki TÜM parmaklar (CDP farkı olay olaya üretir). */
function fingers(page) {
  let cdp = null;
  const T = async (type, pts = []) => {
    cdp = cdp || await page.context().newCDPSession(page);
    await cdp.send('Input.dispatchTouchEvent', { type, touchPoints: pts.map((p) => ({ x: p.x, y: p.y, id: p.id, radiusX: 6, radiusY: 6, force: 1 })) });
  };
  const F = {
    T,
    start: (pts) => T('touchStart', pts),
    move: (pts) => T('touchMove', pts),
    // CDP: touchEnd listesindeki parmaklar kalkar, diğerleri ekranda kalır; boş liste = hepsi kalkar
    end: (released = []) => T('touchEnd', released),
    cancel: () => T('touchCancel', []),
    /** Tek parmak sürükleme (id=1), isteğe bağlı bekleme ile. */
    async drag(x0, y0, x1, y1, { steps = 10, hold, end = true } = {}) {
      await F.start([{ id: 1, x: x0, y: y0 }]);
      for (let i = 1; i <= steps; i += 1) { await F.move([{ id: 1, x: x0 + ((x1 - x0) * i) / steps, y: y0 + ((y1 - y0) * i) / steps }]); await wait(page, 16); }
      if (hold) await hold();
      if (end) await F.end([]);
      await wait(page, 80);
    },
    /** Yazının üstünde iki parmak (yatay), d: aralığı büyütme, rot: ikinci parmağın dikey kayması (döndürme). */
    async pinchOn(c, { grow = 60, rot = 24, steps = 8 } = {}) {
      const off = Math.max(8, Math.min(c.w / 3, c.w / 2 - 6));
      const a = { id: 1, x: c.x - off, y: c.y }; const b = { id: 2, x: c.x + off, y: c.y };
      await F.start([a]); await wait(page, 30);
      await F.start([a, b]); await wait(page, 30);
      for (let i = 1; i <= steps; i += 1) {
        const k = i / steps;
        a.x = c.x - off - (grow / 2) * k; b.x = c.x + off + (grow / 2) * k; b.y = c.y + rot * k; a.y = c.y - rot * k;
        await F.move([a, b]); await wait(page, 16);
      }
      return { a, b };
    },
  };
  return F;
}

/** Görsel/jest durumu: hiçbir kalıntı kalmamalı. */
async function assertClean(page, tag) {
  await wait(page, 280); // çöp kutusu geçişi .18s
  const s = await page.evaluate(() => {
    const op = (q) => { const e = document.querySelector(q); return e ? +getComputedStyle(e).opacity : 1; };
    const tr = document.querySelector('.sed__trash'); const ts = tr ? getComputedStyle(tr) : null;
    const lbl = document.querySelector('.sed__trashlbl'); const ls = lbl ? getComputedStyle(lbl) : null;
    return {
      sed: document.querySelector('.sed')?.classList.contains('is-dragging') || document.querySelector('.sed')?.classList.contains('is-over-trash'),
      sol: Boolean(document.querySelector('.sol.is-dragging')),
      so: document.querySelectorAll('.sol .so.is-drag, .sol .so.is-trash').length,
      phase: document.querySelector('.sol')?.dataset.phase ?? '-',
      trash: ts ? ts.visibility !== 'hidden' && +ts.opacity > 0.01 : false,
      lbl: ls ? ls.visibility !== 'hidden' && +getComputedStyle(lbl.parentElement).opacity > 0.01 : false,
      guides: document.querySelectorAll('.sol__guide').length,
      dim: Math.min(op('.sed__top'), op('.sed__rail'), op('.sed__bottom'), op('.sed__shade--top')),
      sel: getSelection()?.toString() || '',
    };
  });
  ok(!s.sed && !s.sol && !s.so && (s.phase === '-' || s.phase === 'idle'), `${tag}: (a) sürükleme/jest durumu sıfır (sed=${s.sed} sol=${s.sol} öğe=${s.so} faz=${s.phase})`);
  ok(!s.trash && !s.lbl, `${tag}: (b) çöp kutusu ve "Silmek için sürükle" gizli`);
  ok(s.guides === 0, `${tag}: (c) ortalama kılavuz çizgisi yok (${s.guides})`);
  ok(s.dim > 0.95, `${tag}: (d) karartma/sönük kontrol yok (en düşük opaklık ${s.dim})`);
  ok(!s.sel, `${tag}: yazı seçimi yok ("${s.sel.slice(0, 20)}")`);
  return s;
}

/** (e) Aynı yazı hemen tek parmakla sürüklenebiliyor ve parmağı izliyor. */
async function assertRedrag(page, F, tag, W, H) {
  const c = await center(page);
  if (!ok(Boolean(c), `${tag}: (e) yazı yerinde`)) return;
  // Ekranın ortasına doğru dikey (büyütülmüş yazı yatayda kenar sınırına takılabilir; o ayrı denetleniyor)
  const dx = 0; const dy = c.y < H / 2 ? 52 : -52;
  await F.drag(c.x, c.y, c.x + dx, c.y + dy, { steps: 8 });
  await wait(page, 60);
  const c2 = await center(page);
  if (!ok(Boolean(c2), `${tag}: (e) yeniden sürüklemeden sonra yazı hâlâ var (başlangıç ${r1(c.x)},${r1(c.y)}; düzenleyici açık=${await page.locator(".sed__tx").count()}, öğe=${await page.locator(".sol .so").count()})`)) return;
  const ex = c2.x - c.x; const ey = c2.y - c.y;
  ok(Math.abs(ex - dx) < 12 && Math.abs(ey - dy) < 12, `${tag}: (e) yeniden tek parmakla sürüklenebiliyor (beklenen ${dx},${dy} → ${r1(ex)},${r1(ey)})`);
  ok(await page.locator('.sed__tx').count() === 0, `${tag}: (e) sürükleme düzenleyiciyi açmadı`);
  await assertClean(page, `${tag} (e) sonrası`);
}

async function closeEditorIfOpen(page) {
  if (await page.locator('.sed__tx').count()) { await page.locator('.sed__done').click(); await page.locator('.sed__tx').waitFor({ state: 'detached' }); await wait(page, 150); }
}

/** Yazıyı ekranın ortasına geri getir (senaryolar birbirini etkilemesin). */
async function recenter(page, F, W, H) {
  const c = await center(page);
  if (!c) return;
  const tx = W / 2 + 0.5; const ty = H * 0.42;
  if (Math.hypot(c.x - tx, c.y - ty) > 20) await F.drag(c.x, c.y, tx, ty, { steps: 8 });
  await wait(page, 120);
}

async function touchFlow(browser, [W, H], theme, lang, round, jpeg) {
  const tag0 = `${W}x${H}-${theme}-${lang}-t${round}`;
  console.log(`\n▶ Dokunmatik ${tag0}`);
  const ctx = await newContext(browser, { width: W, height: H, theme, lang });
  await ctx.addInitScript(PROBE);
  const { page, errors } = await openPage(ctx);
  await page.route(/mock-proje\.supabase\.co\/storage\/v1\/object\/public\//, (r) => r.fulfill({ status: 200, contentType: 'image/jpeg', body: jpeg }));
  await openEditor(page, jpeg);
  await addText(page, 'Merhaba kampüs');
  const F = fingers(page);
  const col = await page.locator('.sed__col').boundingBox();
  const shot = (n) => (round === 1 ? page.screenshot({ path: join(OUT, `${n}-${tag0}.png`) }) : null);
  const run = (n) => !ONLY.length || ONLY.includes(n);

  // Statik: sürükleme katmanında dokunma/seçim kapalı
  const css = await textEl(page).evaluate((e) => { const s = getComputedStyle(e); return { ta: s.touchAction, us: s.userSelect || s.webkitUserSelect }; });
  ok(css.ta === 'none' && css.us === 'none', `${tag0}: yazı öğesi touch-action:none + user-select:none (${css.ta}/${css.us})`);
  await assertClean(page, `${tag0} başlangıç`);

  if (run(1)) { // 1) tek dokunuş → düzenleyici → Bitti → sürüklenebilir
    const t = `${tag0} S1-dokun`;
    const c = await center(page);
    await F.start([{ id: 1, x: c.x, y: c.y }]); await wait(page, 60); await F.end([]); await wait(page, 250);
    ok(await page.locator('.sed__tx').count() === 1, `${t}: dokununca yazı düzenleyici açıldı`);
    await closeEditorIfOpen(page);
    await assertClean(page, t); await assertRedrag(page, F, t, W, H); await shot('s01'); await recenter(page, F, W, H);
  }
  if (run(2)) { // 2) sürükle → bırak ×3
    const t = `${tag0} S2-surukle3`;
    for (let i = 0; i < 3; i += 1) {
      const c = await center(page);
      const dy = i % 2 ? -60 : 60;
      await F.drag(c.x, c.y, c.x + 20, c.y + dy);
      const c2 = await center(page);
      ok(Math.abs(c2.y - c.y - dy) < 12, `${t}: ${i + 1}. sürükleme yazıyı taşıdı (${r1(c2.y - c.y)} / ${dy})`);
      await assertClean(page, `${t} #${i + 1}`);
    }
    await assertRedrag(page, F, t, W, H); await shot('s02'); await recenter(page, F, W, H);
    // 2b) yazı seçiliyken fotoğrafı tek parmakla kaydır (tuval parmağı yakalar), sonra yazıyı sürükle
    const t2 = `${tag0} S2b-foto-sonra-yazi`;
    const c = await center(page);
    await F.start([{ id: 1, x: c.x, y: c.y }]); await F.end([]); await wait(page, 250); // seç (düzenleyici açılırsa kapat)
    await closeEditorIfOpen(page);
    const py = c.y < H / 2 ? H * 0.7 : H * 0.25;
    await F.drag(W / 2, py, W / 2 + 30, py + 30, { steps: 6 });
    await assertClean(page, `${t2} foto`); await assertRedrag(page, F, t2, W, H); await recenter(page, F, W, H);
  }
  if (run(3)) { // 3) iki parmak büyüt/döndür → ikisi aynı anda kalkar
    const t = `${tag0} S3-pinch-birlikte`;
    const c = await center(page);
    const s0 = await textEl(page).evaluate((e) => parseFloat(getComputedStyle(e).getPropertyValue('--s')));
    await F.pinchOn(c);
    await F.end([]); await wait(page, 120);
    const s1 = await textEl(page).evaluate((e) => ({ s: parseFloat(getComputedStyle(e).getPropertyValue('--s')), tr: e.style.transform }));
    ok(s1.s > s0 + 0.2, `${t}: iki parmak büyüttü (${r1(s0)} → ${r1(s1.s)})`);
    ok(/rotate\((?!0deg)/.test(s1.tr), `${t}: iki parmak döndürdü (${s1.tr})`);
    await assertClean(page, t); await assertRedrag(page, F, t, W, H); await shot('s03'); await recenter(page, F, W, H);
  }
  if (run(4)) { // 4) sırayla bırak: önce 1 sonra 2; sonra tersi
    for (const order of [[1, 2], [2, 1]]) {
      const t = `${tag0} S4-sirali-${order.join('')}`;
      const c = await center(page);
      const { a, b } = await F.pinchOn(c, { grow: 20, rot: 8 });
      const first = order[0] === 1 ? a : b; // önce kalkan
      await F.end([first]); await wait(page, 120);
      await F.end([]); await wait(page, 60);
      await assertClean(page, t); await assertRedrag(page, F, t, W, H); await recenter(page, F, W, H);
    }
    await shot('s04');
  }
  if (run(5)) { // 5) iki parmak → biri kalkar → kalanla devam (zıplama yok)
    const t = `${tag0} S5-iki-bir`;
    const c = await center(page);
    const { a, b } = await F.pinchOn(c, { grow: 16, rot: 0 });
    await F.end([a]); await wait(page, 100); // 1. parmak kalkar, 2. ekranda
    const c0 = await center(page);
    b.x += 3; b.y += 3; await F.move([b]); await wait(page, 60); // eşik altı küçük kıpırdama
    const cj = await center(page);
    ok(Math.hypot(cj.x - c0.x, cj.y - c0.y) < 8, `${t}: kalan parmağa geçişte zıplama yok (${r1(cj.x - c0.x)},${r1(cj.y - c0.y)})`);
    const dy = c0.y < H / 2 ? 56 : -56;
    const fx = b.x; const fy = b.y;
    for (let i = 1; i <= 8; i += 1) { b.y = fy + (dy * i) / 8; b.x = fx; await F.move([b]); await wait(page, 16); }
    await wait(page, 60);
    const c1 = await center(page);
    ok(Math.abs(c1.y - cj.y - dy) < 12, `${t}: kalan parmakla sürükleme parmağı izliyor (${r1(c1.y - cj.y)} / ${dy})`);
    await F.end([]); await wait(page, 60);
    await assertClean(page, t); await assertRedrag(page, F, t, W, H); await shot('s05'); await recenter(page, F, W, H);
  }
  if (run(6)) { // 6) üç parmak
    for (const v of ['birlikte', 'tek-tek']) {
      const t = `${tag0} S6-uc-${v}`;
      const c = await center(page);
      const off = Math.max(8, Math.min(c.w / 3, c.w / 2 - 6));
      const pts = [{ id: 1, x: c.x - off, y: c.y }, { id: 2, x: c.x + off, y: c.y }, { id: 3, x: W / 2, y: Math.max(col.y + 140, H * 0.2) }];
      await F.start(pts.slice(0, 1)); await F.start(pts.slice(0, 2)); await F.start(pts); await wait(page, 30);
      for (let i = 1; i <= 5; i += 1) { pts[0].x -= 3; pts[1].x += 3; pts[2].y += 4; await F.move(pts); await wait(page, 16); }
      if (v === 'birlikte') await F.end([]);
      else { await F.end([pts[1]]); await wait(page, 40); await F.end([pts[0]]); await wait(page, 40); await F.end([]); }
      await wait(page, 80);
      await assertClean(page, t); await assertRedrag(page, F, t, W, H); await recenter(page, F, W, H);
    }
    await shot('s06');
  }
  if (run(7)) { // 7) touchCancel (sistem hareketi / bildirim çekme / ana ekran çubuğu)
    for (const v of ['surukle', 'pinch']) {
      const t = `${tag0} S7-cancel-${v}`;
      const c = await center(page);
      if (v === 'surukle') await F.drag(c.x, c.y, c.x + 10, c.y + 70, { end: false });
      else await F.pinchOn(c, { grow: 20, rot: 6 });
      await F.cancel(); await wait(page, 60);
      await assertClean(page, t); await assertRedrag(page, F, t, W, H); await recenter(page, F, W, H);
    }
    await shot('s07');
  }
  if (run(8)) { // 8) blur / visibilitychange sırasında
    for (const v of ['blur', 'hidden']) {
      const t = `${tag0} S8-${v}`;
      const c = await center(page);
      await F.drag(c.x, c.y, c.x + 10, c.y + 70, { end: false });
      await page.evaluate((kind) => {
        if (kind === 'blur') window.dispatchEvent(new Event('blur'));
        else { Object.defineProperty(document, 'visibilityState', { configurable: true, get: () => 'hidden' }); Object.defineProperty(document, 'hidden', { configurable: true, get: () => true }); document.dispatchEvent(new Event('visibilitychange')); }
      }, v);
      await assertClean(page, `${t} (parmak hâlâ ekranda, sayfa arka planda)`);
      await page.evaluate(() => { delete document.visibilityState; delete document.hidden; window.dispatchEvent(new Event('focus')); document.dispatchEvent(new Event('visibilitychange')); });
      await F.end([]); await wait(page, 80); // geri gelince eski parmağın bırakılışı zararsız olmalı
      await assertClean(page, `${t} geri gelince`); await assertRedrag(page, F, t, W, H); await recenter(page, F, W, H);
    }
    await shot('s08');
  }
  if (run(9)) { // 9) uzun basış
    const t = `${tag0} S9-uzun-bas`;
    const c = await center(page);
    await page.evaluate(() => { window.__cm = []; });
    await F.start([{ id: 1, x: c.x, y: c.y }]); await wait(page, 700);
    // Headless Chromium uzun basışta contextmenu üretmeyebilir: Android'deki gibi biz gönderiyoruz
    let cm = await page.evaluate(() => window.__cm.length);
    if (!cm) {
      await page.evaluate(([x, y]) => { const el = document.elementFromPoint(x, y); el?.dispatchEvent(new PointerEvent('contextmenu', { bubbles: true, cancelable: true, clientX: x, clientY: y, pointerId: 1, pointerType: 'touch', button: 0 })); }, [c.x, c.y]);
      cm = 1;
    }
    const prevented = await page.evaluate(() => window.__cm.every(Boolean));
    ok(prevented, `${t}: bağlam menüsü engellendi`);
    const mid = await page.evaluate(() => getSelection()?.toString() || '');
    ok(!mid, `${t}: uzun basışta yazı seçilmedi`);
    // Basılı tutup sonra sürüklemek (Instagram gibi) çalışmaya devam etmeli
    const dy = c.y < H / 2 ? 50 : -50;
    for (let i = 1; i <= 6; i += 1) { await F.move([{ id: 1, x: c.x, y: c.y + (dy * i) / 6 }]); await wait(page, 16); }
    const c1 = await center(page);
    ok(Math.abs(c1.y - c.y - dy) < 12, `${t}: basılı tut + sürükle çalışıyor (${r1(c1.y - c.y)} / ${dy})`);
    await F.end([]); await wait(page, 200);
    ok(await page.locator('.sed__tx').count() === 0, `${t}: uzun basış + sürükleme düzenleyiciyi açmadı`);
    await closeEditorIfOpen(page);
    // Saf uzun basış → bırak
    const c2 = await center(page);
    await F.start([{ id: 1, x: c2.x, y: c2.y }]); await wait(page, 700);
    await page.evaluate(([x, y]) => { const el = document.elementFromPoint(x, y); el?.dispatchEvent(new PointerEvent('contextmenu', { bubbles: true, cancelable: true, clientX: x, clientY: y, pointerId: 1, pointerType: 'touch', button: 0 })); }, [c2.x, c2.y]);
    await F.end([]); await wait(page, 200);
    await closeEditorIfOpen(page);
    await assertClean(page, t); await assertRedrag(page, F, t, W, H); await shot('s09'); await recenter(page, F, W, H);
  }
  if (run(10)) { // 10) çöp kutusu
    const t = `${tag0} S10-cop`;
    const tb = await page.locator('.sed__trashbtn').boundingBox();
    const tc = { x: tb.x + tb.width / 2, y: tb.y + tb.height / 2 };
    // dışına bırak → kalır
    let c = await center(page);
    const ox = tc.x + (tc.x > W / 2 ? -1 : 1) * Math.min(130, W * 0.3);
    // Çöpün yan-üstüne bırak (büyütülmüş yazının merkezi yatay sınırla çöpe yakın kalmasın)
    await F.drag(c.x, c.y, ox, tc.y - 90, { steps: 12 });
    ok(await page.locator('.sol .so--text').count() === 1, `${t}: çöp dışına bırakılınca silinmedi`);
    await assertClean(page, `${t} dışarı`); await assertRedrag(page, F, `${t} dışarı`, W, H);
    // üstüne bırak → silinir
    c = await center(page);
    let shown = null;
    await F.drag(c.x, c.y, tc.x, tc.y, { steps: 14, hold: async () => { shown = await page.evaluate(() => document.querySelector('.sed').classList.contains('is-over-trash')); await shot('s10-ustunde'); } });
    ok(shown, `${t}: çöpün üstünde vurgulandı`);
    ok(await page.locator('.sol .so--text').count() === 0, `${t}: çöpe bırakılınca silindi`);
    await assertClean(page, `${t} silindi`);
    await addText(page, 'Merhaba kampüs');
    await assertClean(page, `${t} yeni yazı`); await assertRedrag(page, F, `${t} yeni yazı`, W, H); await recenter(page, F, W, H);
  }
  if (run(11)) { // 11) kenarlar
    const tb = await page.locator('.sed__trashbtn').boundingBox();
    const targets = [['ust', W / 2 + 30, -60], ['alt-sol', col.x + 20, H + 60], ['sol', -60, H * 0.45], ['sag', W + 60, H * 0.55], ['alt-sag', col.x + col.width - 20, H + 60]];
    for (const [n, x, y] of targets) {
      const t = `${tag0} S11-kenar-${n}`;
      const c = await center(page);
      await F.drag(c.x, c.y, x, y, { steps: 14 });
      const c2 = await center(page);
      ok(await page.locator('.sol .so--text').count() === 1, `${t}: kenara bırakınca silinmedi`);
      if (!c2) continue;
      ok(c2.y >= -0.5 && c2.y <= H + 0.5, `${t}: merkez ekranın içinde (y=${r1(c2.y)})`);
      ok(c2.l >= col.x - 0.5 && c2.r <= col.x + col.width + 0.5, `${t}: yatayda kesilmiyor (${r1(c2.l)}-${r1(c2.r)})`);
      void tb;
      await assertClean(page, t); await shot(`s11-${n}`);
      await assertRedrag(page, F, t, W, H); await recenter(page, F, W, H);
    }
  }
  ok(errors.length === 0, `${tag0}: konsol hatası yok (${errors.slice(0, 2).join(' | ')})`);
  await ctx.close();
}

async function desktopFlow(browser, jpeg) {
  const tag = 'masaustu-1280x800';
  console.log(`\n▶ ${tag} (fare)`);
  const ctx = await newContext(browser, { width: 1280, height: 800 });
  const { page, errors } = await openPage(ctx);
  await page.route(/mock-proje\.supabase\.co\/storage\/v1\/object\/public\//, (r) => r.fulfill({ status: 200, contentType: 'image/jpeg', body: jpeg }));
  await openEditor(page, jpeg);
  await addText(page, 'Merhaba kampüs');
  const M = page.mouse;
  const mdrag = async (x0, y0, x1, y1, hold) => { await M.move(x0, y0); await M.down(); for (let i = 1; i <= 10; i += 1) { await M.move(x0 + ((x1 - x0) * i) / 10, y0 + ((y1 - y0) * i) / 10); await wait(page, 16); } if (hold) await hold(); await M.up(); await wait(page, 120); };
  let c = await center(page);
  await mdrag(c.x, c.y, c.x + 60, c.y - 80);
  let c2 = await center(page);
  ok(Math.abs(c2.x - c.x - 60) < 10 && Math.abs(c2.y - c.y + 80) < 10, `${tag}: fareyle sürükleme (${r1(c2.x - c.x)},${r1(c2.y - c.y)})`);
  ok(await page.locator('.sed__tx').count() === 0, `${tag}: sürükleme düzenleyiciyi açmadı`);
  await assertClean(page, `${tag} sürükleme`);
  c = await center(page);
  await M.click(c.x, c.y); await wait(page, 250); // projede dblclick işleyicisi yok: düzenleme tek tıkla açılır
  ok(await page.locator('.sed__tx').count() === 1, `${tag}: tıkla → düzenleyici açıldı`);
  await closeEditorIfOpen(page);
  await assertClean(page, `${tag} düzenleme`);
  c = await center(page);
  await page.mouse.move(c.x, c.y); await page.mouse.wheel(0, -200); await wait(page, 150);
  const tb = await page.locator('.sed__trashbtn').boundingBox();
  c = await center(page);
  let shown = null;
  await mdrag(c.x, c.y, tb.x + tb.width / 2, tb.y + tb.height / 2, async () => { shown = await page.evaluate(() => document.querySelector('.sed').classList.contains('is-dragging')); });
  ok(shown, `${tag}: sürüklerken çöp kutusu çıktı`);
  ok(await page.locator('.sol .so--text').count() === 0, `${tag}: çöpe bırakınca silindi`);
  await assertClean(page, `${tag} çöp`);
  await page.screenshot({ path: join(OUT, `masaustu.png`) });
  ok(errors.length === 0, `${tag}: konsol hatası yok (${errors.slice(0, 2).join(' | ')})`);
  await ctx.close();
}

/** Görev 7-C: koyu, dikey ekran görüntüsü — karartma yalnız etkin sürüklemede. */
async function darkPhotoFlow(browser, jpegDark) {
  const tag = 'koyu-foto-390x844';
  console.log(`\n▶ ${tag}`);
  const ctx = await newContext(browser, { width: 390, height: 844, theme: 'dark' });
  const { page } = await openPage(ctx);
  await page.route(/mock-proje\.supabase\.co\/storage\/v1\/object\/public\//, (r) => r.fulfill({ status: 200, contentType: 'image/jpeg', body: jpegDark }));
  await openEditor(page, jpegDark);
  await addText(page, 'Merhaba kampüs');
  const F = fingers(page);
  const dimState = () => page.evaluate(() => {
    const img = document.querySelector('.sed__canvas img'); const s = getComputedStyle(img);
    const op = (q) => { const e = document.querySelector(q); return e ? +getComputedStyle(e).opacity : 1; };
    return { filter: s.filter, opacity: +s.opacity, top: op('.sed__top'), drag: document.querySelector('.sed').classList.contains('is-dragging') };
  });
  const before = await dimState();
  await page.screenshot({ path: join(OUT, 'c-koyu-normal.png') });
  const c = await center(page);
  let during = null;
  await F.drag(c.x, c.y, c.x, c.y + 80, { hold: async () => { during = await dimState(); await page.screenshot({ path: join(OUT, 'c-koyu-surukleme.png') }); } });
  const after = await dimState();
  await page.screenshot({ path: join(OUT, 'c-koyu-sonra.png') });
  ok(before.filter === 'none' && before.opacity === 1 && before.top > 0.95 && !before.drag, `${tag}: normal durumda karartma yok (${before.filter}, ${before.opacity})`);
  ok(during.drag && during.top < 0.05, `${tag}: yalnız sürüklerken kontroller söner`);
  ok(after.filter === before.filter && after.opacity === 1 && after.top > 0.95 && !after.drag, `${tag}: sürükleme bitince eski hâline döndü`);
  await assertClean(page, tag);
  await ctx.close();
}

const browser = await chromium.launch({ executablePath: chromePath() });
try {
  const probe = await browser.newPage();
  const jpeg = await fakeJpeg(probe, 1200, 900, false);
  const jpegDark = await fakeJpeg(probe, 1080, 2160, true);
  await probe.close();
  for (let round = 1; round <= ROUNDS; round += 1) {
    for (const size of SIZES) for (const lang of LANGS) for (const theme of THEMES) await touchFlow(browser, size, theme, lang, round, jpeg);
  }
  if (process.env.DESKTOP !== '0') { await desktopFlow(browser, jpeg); await darkPhotoFlow(browser, jpegDark); }
} finally {
  await browser.close();
}
console.log(`\n${checks} denetim, ${fails.length} hata.`);
if (fails.length) { console.log('HATALAR:'); for (const f of [...new Set(fails)]) console.log(' -', f); process.exit(1); }
