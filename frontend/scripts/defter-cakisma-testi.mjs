#!/usr/bin/env node
/**
 * DEFTER ÇAKIŞMA TESTİ — "Bu sayfa başka bir cihazda değişti" uyarısının yalnızca GERÇEK çakışmada çıktığını kanıtlar.
 * Sahte sunucu, ek-24 oa_sayfa_kaydet ile AYNI kuralı uygular (taban sürüm + istemci kimliği) ve yanıtları geciktirir
 * (kayıtlar çizim sürerken uçuşta kalsın diye).
 *
 * Senaryolar:
 *  1) Tek sekme: çok hızlı art arda çizim + otomatik kayıt  → uyarı ÇIKMAZ, tüm vuruşlar sunucuda
 *  2) Aynı sekmede sayfa yenileme, sonra yeniden çizim        → uyarı ÇIKMAZ
 *  3) İnternet kesik çizim (taslak), sonra bağlanınca eşitleme → uyarı ÇIKMAZ, veri kaybı yok
 *  4) İki sekme (aynı cihaz) aynı sayfayı değiştirir          → uyarı ÇIKAR; "Benimkini tut" → iki sürüm de saklanır
 *  5) İki cihaz simülasyonu (ayrı tarayıcı bağlamı)           → uyarı ÇIKAR
 *
 * Çalıştırma: geliştirme sunucusu sahte adresle açıkken (bkz. test-ortami.mjs)  node scripts/defter-cakisma-testi.mjs
 */
import { chromium } from 'playwright';
import { BASE, chromePath, newContext, openPage } from './test-ortami.mjs';

const now = () => new Date().toISOString();
let fails = 0;
const check = (name, ok, extra = '') => { if (!ok) fails++; console.log(`${ok ? '✔' : '✘'} ${name}${extra ? ` — ${extra}` : ''}`); };

function freshState() {
  return {
    nb: { id: 'n1', baslik: 'Test defteri', kagit: 'cizgili', kapak_renk: '#a3162f', sira: 0, sayfa_sayisi: 2, son_acilis: now(), updated_at: now(), klasor_id: null, oa_kagit_renk: 'beyaz', oa_kenar: true, oa_silindi_at: null },
    pages: [
      { id: 'pA', sira: 0, surum: 1, oa_istemci: null, veri: { v: 2, items: [] }, arka: null, updated_at: now() },
      { id: 'pB', sira: 1, surum: 1, oa_istemci: null, veri: { v: 2, items: [] }, arka: null, updated_at: now() },
    ],
    saves: 0, conflicts: 0,
  };
}
let S = freshState();
const DELAY = 350;
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const json = (route, body, status = 200) => route.fulfill({ status, contentType: 'application/json', headers: { 'access-control-allow-origin': '*', 'content-range': '0-0/0' }, body: JSON.stringify(body) });

async function serverRoutes(page) {
  await page.route(/mock-proje\.supabase\.co\/rest\/v1\/(rpc\/oa_sayfa_kaydet|oa_sayfalar|oa_defterler|oa_belgeler)/, async (route) => {
    const req = route.request(); const url = new URL(req.url()); const p = url.pathname;
    const single = (req.headers().accept || '').includes('vnd.pgrst.object');
    if (req.method() === 'OPTIONS') return route.fulfill({ status: 200, headers: { 'access-control-allow-origin': '*', 'access-control-allow-headers': '*', 'access-control-allow-methods': '*' } });
    let body = {}; try { body = JSON.parse(req.postData() || '{}'); } catch { /* */ }
    if (p.endsWith('/rpc/oa_sayfa_kaydet')) {
      await sleep(DELAY);
      const pg = S.pages.find((x) => x.id === body.p_id);
      if (!pg) return json(route, { ok: false, neden: 'yok' });
      if (pg.surum === body.p_taban || pg.oa_istemci === body.p_istemci) {
        pg.veri = body.p_veri; pg.surum += 1; pg.oa_istemci = body.p_istemci; pg.updated_at = now(); S.saves++;
        return json(route, { ok: true, surum: pg.surum, updated_at: pg.updated_at });
      }
      S.conflicts++;
      return json(route, { ok: false, cakisma: true, surum: pg.surum, veri: pg.veri, updated_at: pg.updated_at });
    }
    if (p.endsWith('/oa_belgeler')) return json(route, []);
    if (p.endsWith('/oa_defterler')) {
      if (req.method() === 'PATCH') { Object.assign(S.nb, body); return json(route, [S.nb]); }
      return single ? json(route, S.nb) : json(route, [S.nb]);
    }
    if (p.endsWith('/oa_sayfalar')) {
      if (req.method() === 'GET') {
        const id = (url.searchParams.get('id') || '').replace('eq.', '');
        const rows = (id ? S.pages.filter((x) => x.id === id) : [...S.pages].sort((a, b) => a.sira - b.sira)).map((x) => JSON.parse(JSON.stringify(x)));
        return single ? json(route, rows[0] || null) : json(route, rows);
      }
      if (req.method() === 'POST') {
        const row = { id: `p${S.pages.length + 1}x`, sira: body.sira ?? S.pages.length, surum: 1, oa_istemci: null, veri: body.veri || { v: 1, items: [] }, arka: null, updated_at: now() };
        S.pages.push(row);
        return json(route, single ? row : [row], 201);
      }
      if (req.method() === 'PATCH') {
        const id = (url.searchParams.get('id') || '').replace('eq.', '');
        const pg = S.pages.find((x) => x.id === id); if (pg && typeof body.sira === 'number') pg.sira = body.sira;
        return json(route, []);
      }
      if (req.method() === 'DELETE') return json(route, []);
    }
    return json(route, []);
  });
}

async function open(browser, ctx0) {
  const ctx = ctx0 || await newContext(browser, { width: 1280 });
  const { page, errors } = await openPage(ctx);
  await serverRoutes(page);
  await page.goto(`${BASE}/alan/defter/n1`, { waitUntil: 'domcontentloaded' });
  await page.waitForSelector('.nb-page__live', { timeout: 15000 });
  await page.waitForTimeout(600);
  await page.evaluate(() => { try { localStorage.setItem('defter:arac', JSON.stringify({ tool: 'pen' })); } catch { /* */ } });
  return { ctx, page, errors };
}
async function draw(page, n, { gap = 30, pageIdx = 0 } = {}) {
  const box = await page.locator('.nb-page__live').nth(pageIdx).boundingBox();
  for (let i = 0; i < n; i++) {
    const y = box.y + 40 + (i % 20) * 22; const x = box.x + 40 + Math.floor(i / 20) * 60;
    await page.mouse.move(x, y); await page.mouse.down();
    for (let s = 1; s <= 6; s++) await page.mouse.move(x + s * 25, y + (s % 2) * 4);
    await page.mouse.up();
    await page.waitForTimeout(gap);
  }
}
const conflictShown = (page) => page.locator('.modal').filter({ hasText: /başka bir sekmede|another tab/ }).count();
const waitSaved = async (page, ms = 8000) => { try { await page.waitForSelector('.nb-status--saved', { timeout: ms }); } catch { /* */ } await page.waitForTimeout(200); };

const browser = await chromium.launch({ executablePath: chromePath() });

// 1) Tek sekme, hızlı çizim
S = freshState();
let A = await open(browser);
await draw(A.page, 25, { gap: 220 }); // vuruşlar arası 0,22 sn: kayıtlar çizim sürerken uçuşta kalır
await waitSaved(A.page);
check('1) tek sekme hızlı çizim: çakışma uyarısı yok', (await conflictShown(A.page)) === 0, `sunucuda çakışma=${S.conflicts}`);
check('1) tüm vuruşlar sunucuda (25), birden çok kayıt uçuştayken', S.pages[0].veri.items.length === 25 && S.saves >= 2, `sunucu=${S.pages[0].veri.items.length}, kayıt isteği=${S.saves}`);

// 2) Yenileme sonrası
await A.page.reload({ waitUntil: 'domcontentloaded' });
await A.page.waitForSelector('.nb-page__live'); await A.page.waitForTimeout(800);
await draw(A.page, 5, { gap: 10 });
await waitSaved(A.page);
check('2) yenileme + yeniden çizim: uyarı yok', (await conflictShown(A.page)) === 0 && S.conflicts === 0);
check('2) vuruş sayısı 30', S.pages[0].veri.items.length === 30, `sunucu=${S.pages[0].veri.items.length}`);

// 3) Çevrimdışı çizim, sonra eşitleme
await A.ctx.setOffline(true);
await A.page.evaluate(() => window.dispatchEvent(new Event('offline')));
await draw(A.page, 4, { gap: 10 });
await A.page.waitForTimeout(1600);
const offTxt = await A.page.locator('.nb-status').innerText();
await A.ctx.setOffline(false);
await A.page.evaluate(() => window.dispatchEvent(new Event('online')));
await waitSaved(A.page);
check('3) çevrimdışıyken durum “Çevrimdışı”', /Çevrimdışı|Offline/i.test(offTxt), offTxt);
check('3) bağlanınca eşitlendi, kayıp yok (34), uyarı yok', S.pages[0].veri.items.length === 34 && S.conflicts === 0, `sunucu=${S.pages[0].veri.items.length}`);
// Çevrimdışı çizip sekmeyi yenileme: taslak geri gelmeli
await A.ctx.setOffline(true);
await A.page.evaluate(() => window.dispatchEvent(new Event('offline')));
await draw(A.page, 2, { gap: 10 });
await A.page.waitForTimeout(700);
await A.ctx.setOffline(false);
await A.page.reload({ waitUntil: 'domcontentloaded' });
await A.page.waitForSelector('.nb-page__live'); await A.page.waitForTimeout(800);
await waitSaved(A.page);
check('3b) çevrimdışı taslak yenilemede geri yüklendi ve kaydedildi (36), uyarı yok', S.pages[0].veri.items.length === 36 && (await conflictShown(A.page)) === 0, `sunucu=${S.pages[0].veri.items.length}`);
check('1-3) sayfa hatası yok', A.errors.length === 0, A.errors.join(' | ').slice(0, 300));

// 4) Aynı cihazda iki sekme
const B = await open(browser, A.ctx); // aynı bağlam = aynı cihaz, ayrı sekme
await waitSaved(B.page, 2000);
await draw(A.page, 2, { gap: 10 }); await waitSaved(A.page);
await draw(B.page, 1, { gap: 10 });
await B.page.waitForTimeout(2500);
check('4) iki sekme: eski sürümle yazan sekmede uyarı ÇIKAR', (await conflictShown(B.page)) === 1, `çakışma=${S.conflicts}`);
check('4) diğer sekmede uyarı çıkmaz', (await conflictShown(A.page)) === 0);
const before = S.pages.length;
await B.page.getByRole('button', { name: /Benimkini tut|Keep mine/ }).click();
await waitSaved(B.page);
check('4) "Benimkini tut": iki sürüm de saklandı (kopya sayfa eklendi)', S.pages.length === before + 1, `sayfa ${before}→${S.pages.length}`);
const copy = [...S.pages].sort((a, b) => a.sira - b.sira)[1];
check('4) kopya sayfa diğer sekmenin sürümünü içeriyor (38 vuruş)', copy?.veri?.items?.length === 38, `kopya=${copy?.veri?.items?.length}`);
check('4) asıl sayfa bu sekmenin sürümü (37 vuruş)', S.pages[0].veri.items.length === 37, `asıl=${S.pages[0].veri.items.length}`);
await B.page.close();

// 5) İki cihaz (ayrı tarayıcı bağlamları)
S = freshState();
const D1 = await open(browser);
const D2 = await open(browser);
await draw(D1.page, 3, { gap: 10 }); await waitSaved(D1.page);
await draw(D2.page, 2, { gap: 10 }); await D2.page.waitForTimeout(2500);
check('5) iki cihaz: gerçek çakışmada uyarı çıkar', (await conflictShown(D2.page)) === 1);
await D2.page.getByRole('button', { name: /Diğer sürümü tut|Keep the other/ }).click();
await waitSaved(D2.page);
check('5) "Diğer sürümü tut": sunucu sürümü korunur, bu cihazın çizimi kopya sayfada', S.pages[0].veri.items.length === 3 && S.pages.some((x) => x.sira === 1 && x.veri.items.length === 2), JSON.stringify(S.pages.map((x) => [x.sira, x.veri.items.length])));
// Sonrasında iki cihaz sırayla çalışınca (yeniden yükleyerek) uyarı yok
await D1.page.reload({ waitUntil: 'domcontentloaded' }); await D1.page.waitForSelector('.nb-page__live'); await D1.page.waitForTimeout(800);
const c0 = S.conflicts;
await draw(D1.page, 2, { gap: 10 }); await waitSaved(D1.page);
check('5) güncel sürümü yükleyen cihaz uyarısız kaydeder', S.conflicts === c0 && (await conflictShown(D1.page)) === 0);

await browser.close();
console.log(fails ? `\nBAŞARISIZ: ${fails}` : '\nTÜM DEFTER ÇAKIŞMA TESTLERİ GEÇTİ');
process.exit(fails ? 1 : 0);
