#!/usr/bin/env node
/**
 * HİKÂYE İZLEYİCİSİ TESTİ — Instagram düzeni (ölçüm + işlev). Sahte Supabase; gerçek veriye dokunmaz.
 * Üç kişilik sahte hikâye verisi: ben, Elif (eski + yeni çıkartmalı), Can (açıklamalı).
 *
 * Çalıştırma (frontend klasöründe; sahte sunucu açıkken): node scripts/hikaye-izleyici-testi.mjs
 * Ortam: OUT, SIZES=360x640,..., THEMES=light,dark, LANGS=tr,ar
 */
import { chromium } from 'playwright';
import { mkdirSync } from 'node:fs';
import { join } from 'node:path';
import { BASE, ME, OTHER, chromePath, newContext, openPage } from './test-ortami.mjs';

const OUT = process.env.OUT || 'hikaye-izleyici';
const SIZES = (process.env.SIZES || '360x640,390x844,430x932,466x651,768x1024,1280x800,1920x1080').split(',').map((s) => s.split('x').map(Number));
const THEMES = (process.env.THEMES || 'light,dark').split(',');
const LANGS = (process.env.LANGS || 'tr,ar').split(',');
mkdirSync(OUT, { recursive: true });
const THIRD = '33333333-3333-3333-3333-333333333333';

const fails = [];
let passed = 0;
const ok = (cond, msg) => { if (cond) { passed += 1; if (process.env.VERBOSE) console.log('  ✓', msg); } else { fails.push(msg); console.log('  ✗', msg); } };
const iso = (ms) => new Date(Date.now() + ms).toISOString();
const MUSIC = { title: 'Kampüs Şarkısı', artist: 'FSMVÜ Korosu', preview_url: 'https://audio-ssl.itunes.apple.com/x/preview.m4a', artwork_url: '' };

const STORIES = [
  { id: 's-me', author_id: ME, media_path: `${ME}/hikaye-1.jpg`, media_type: 'image', poster_path: null, caption: null, music: null, filter: 'none', view_count: 4, created_at: iso(-3 * 3600e3), expires_at: iso(20 * 3600e3),
    overlays: [{ k: 'poll', q: 'Final mi vize mi?', a: 'Final', b: 'Vize', x: 50, y: 40, size: 4 }] },
  { id: 's-old', author_id: OTHER, media_path: `${OTHER}/hikaye-2.jpg`, media_type: 'image', poster_path: null, caption: null, music: MUSIC, filter: 'none', view_count: 0, created_at: iso(-22e3), expires_at: iso(23 * 3600e3),
    overlays: [{ k: 'text', text: 'Eski hikâye yazısı', color: '#ffffff', bg: 'dark', font: 'bold', size: 8, x: 50, y: 30 }, { k: 'mention', uid: ME, name: 'Deniz Yılmaz', x: 50, y: 60 }] },
  { id: 's-new', author_id: OTHER, media_path: `${OTHER}/hikaye-3.jpg`, media_type: 'image', poster_path: null, caption: null, music: null, filter: 'none', view_count: 0, created_at: iso(-5 * 60e3), expires_at: iso(23 * 3600e3),
    overlays: [{ k: 'location', text: 'Fatih, İstanbul', x: 50, y: 30, size: 4.4 }, { k: 'poll', q: 'Kampüs kafesi mi?', a: 'Evet', b: 'Hayır', x: 50, y: 55, size: 4 }] },
  { id: 's-can', author_id: THIRD, media_path: `${THIRD}/hikaye-4.jpg`, media_type: 'image', poster_path: null, caption: 'Kütüphanede bir gün', music: null, filter: 'none', view_count: 0, created_at: iso(-2 * 86400e3 + 3600e3), expires_at: iso(3600e3), overlays: [] },
];
const PROFILES = [
  { id: ME, name: 'Deniz Yılmaz', role: 'student', avatar_url: null, created_at: '2026-01-01T00:00:00Z' },
  { id: OTHER, name: 'Elif Kaya', role: 'club_rep', avatar_url: null, created_at: '2026-01-01T00:00:00Z' },
  { id: THIRD, name: 'Can Demir', role: 'student', avatar_url: null, created_at: '2026-01-01T00:00:00Z' },
];

async function setup(page, jpeg, log) {
  const h = { 'access-control-allow-origin': '*', 'content-range': '0-0/0' };
  const J = (r, body, status = 200) => r.fulfill({ status, contentType: 'application/json', headers: h, body: JSON.stringify(body) });
  await page.route(/mock-proje\.supabase\.co\/storage\/v1\/object\/public\//, (r) => r.fulfill({ status: 200, contentType: 'image/jpeg', body: jpeg }));
  await page.route(/(itunes\.apple\.com|mzstatic\.com)/, (r) => r.fulfill({ status: 204, body: '' }));
  await page.route(/mock-proje\.supabase\.co\/rest\/v1\/profiles(\?|$)/, (r) => {
    // Tek kayıt istenirse (oturum sahibinin profili) harness'teki tam profile bırak
    if ((r.request().headers().accept || '').includes('vnd.pgrst.object') || r.request().method() !== 'GET') return r.fallback();
    const u = new URL(r.request().url());
    const ids = (u.searchParams.get('id') || '').replace(/^in\.\(|\)$/g, '').replace(/^eq\./, '').split(',').filter(Boolean);
    return J(r, ids.length ? PROFILES.filter((p) => ids.includes(p.id)) : PROFILES);
  });
  await page.route(/mock-proje\.supabase\.co\/rest\/v1\/(stories|story_views|story_poll_votes|messages|conversations)(\?|$)/, async (r) => {
    const req = r.request(); const table = new URL(req.url()).pathname.split('/')[3];
    if (req.method() === 'OPTIONS') return r.fulfill({ status: 200, headers: { ...h, 'access-control-allow-headers': '*', 'access-control-allow-methods': '*' } });
    if (req.method() === 'DELETE') { log.deleted.push(req.url()); return J(r, []); }
    if (req.method() === 'POST') {
      let body = {}; try { body = JSON.parse(req.postData() || '{}'); } catch { /* */ }
      if (table === 'messages') log.messages.push(body);
      if (table === 'story_poll_votes') log.votes.push(body);
      const row = { id: `m${Date.now()}`, created_at: new Date().toISOString(), ...(Array.isArray(body) ? body[0] : body) };
      return J(r, (req.headers().accept || '').includes('vnd.pgrst.object') ? row : [row], 201);
    }
    if (table === 'stories') return J(r, STORIES);
    return J(r, []);
  });
  await page.route(/mock-proje\.supabase\.co\/rest\/v1\/rpc\/(start_conversation|story_poll_results)/, (r) => J(r, r.request().url().includes('poll') ? [] : 'c-1'));
}

const rect = (page, sel) => page.evaluate((s) => { const e = document.querySelector(s); if (!e || !e.getClientRects().length) return null; const b = e.getBoundingClientRect(); return { l: b.left, t: b.top, r: b.right, b: b.bottom, w: b.width, h: b.height }; }, sel);
const inside = (a, f) => a && a.l >= f.l - 0.5 && a.t >= f.t - 0.5 && a.r <= f.r + 0.5 && a.b <= f.b + 0.5;
const name = async (page) => { const h = await page.locator('.sv .sv__who').getAttribute('href'); return h.includes(OTHER) ? 'Elif' : h.includes(THIRD) ? 'Can' : 'me'; };
const barW = (page, i) => page.locator('.sv__bar i').nth(i).evaluate((e) => parseFloat(e.style.width) || 0);

async function openViewer(page, who = 'Elif') {
  await page.goto(`${BASE}/`, { waitUntil: 'domcontentloaded' });
  await page.waitForTimeout(1500);
  if (who === 'me') await page.locator('.rail__ring.is-live').first().click();
  else await page.locator('.rail__btn2').nth(who === 'Can' ? 1 : 0).click();
  await page.locator('.sv.sv--ig .sv__frame').waitFor({ timeout: 8000 });
  await page.waitForTimeout(300);
}
const pause = async (page) => { if ((await page.locator('.sv__pause').getAttribute('aria-pressed')) !== 'true') await page.locator('.sv__pause').click(); };

const browser = await chromium.launch({ executablePath: chromePath() });
try {
  const tmp = await browser.newPage();
  const jpeg = Buffer.from(await tmp.evaluate(() => {
    const c = document.createElement('canvas'); c.width = 1200; c.height = 900; const g = c.getContext('2d');
    const gr = g.createLinearGradient(0, 0, 1200, 900); gr.addColorStop(0, '#2b5876'); gr.addColorStop(1, '#f5af19'); g.fillStyle = gr; g.fillRect(0, 0, 1200, 900);
    g.fillStyle = '#fff'; g.font = 'bold 90px sans-serif'; g.fillText('FSMVÜ', 380, 470);
    return c.toDataURL('image/jpeg', 0.9).split(',')[1];
  }), 'base64');
  await tmp.close();

  /* ---------------- 1) Yerleşim ölçümü: her boyut × tema × dil ---------------- */
  for (const [W, H] of SIZES) for (const theme of THEMES) for (const lang of LANGS) {
    const tag = `${W}x${H}-${theme}-${lang}`;
    console.log(`▶ ${tag}`);
    const ctx = await newContext(browser, { width: W, height: H, theme, lang });
    const { page, errors } = await openPage(ctx);
    const log = { messages: [], votes: [], deleted: [] };
    await setup(page, jpeg, log);
    try {
      await openViewer(page);
      await pause(page);
      const f = await rect(page, '.sv__frame');
      if (W < 700) ok(Math.abs(f.l) < 0.5 && Math.abs(f.t) < 0.5 && Math.abs(f.w - W) < 0.5 && Math.abs(f.h - H) < 0.5, `${tag}: telefonda kart tam ekran (${f.l},${f.t},${f.w}×${f.h})`);
      else {
        ok(Math.abs(f.l + f.w / 2 - W / 2) <= 1 && Math.abs(f.w - (f.h * 9) / 16) <= 1, `${tag}: kart ortada ve 9:16 (${f.w.toFixed(1)}×${f.h.toFixed(1)})`);
        ok(f.h <= H && f.h >= H - 40, `${tag}: kart yüksekliği ≈ ekran (${f.h}/${H})`);
      }
      const m = await page.evaluate(() => {
        const R = (e) => { const b = e.getBoundingClientRect(); return { l: b.left, t: b.top, r: b.right, b: b.bottom, w: b.width, h: b.height }; };
        const fr = document.querySelector('.sv__frame');
        const els = [...fr.querySelectorAll('button, input, a.sv__who')].filter((e) => e.getClientRects().length && getComputedStyle(e).visibility !== 'hidden');
        const B = els.map(R);
        let overlap = 0;
        for (let i = 0; i < B.length; i += 1) for (let j = i + 1; j < B.length; j += 1) {
          if (els[i].contains(els[j]) || els[j].contains(els[i]) || els[i].closest('.sol') || els[j].closest('.sol')) continue;
          const a = B[i]; const b = B[j]; if (a.l < b.r - 1 && b.l < a.r - 1 && a.t < b.b - 1 && b.t < a.b - 1) overlap += 1;
        }
        const small = els.filter((e, i) => e.tagName === 'BUTTON' && !e.closest('.sol') && (B[i].w < 40 || B[i].h < 40)).map((e) => e.className || e.getAttribute('aria-label'));
        const f = R(fr);
        const out = B.filter((b) => b.l < f.l - 0.5 || b.t < f.t - 0.5 || b.r > f.r + 0.5 || b.b > f.b + 0.5).length;
        const vp = [...document.querySelectorAll('.sv button')].filter((e) => e.getClientRects().length).map(R).filter((b) => b.l < -0.5 || b.t < -0.5 || b.r > innerWidth + 0.5 || b.b > innerHeight + 0.5).length;
        const lacking = [...document.querySelectorAll('.sv button')].filter((e) => e.getClientRects().length && !e.getAttribute('aria-label') && !e.textContent.trim()).length;
        return { n: B.length, overlap, out, vp, small, lacking };
      });
      ok(m.overlap === 0, `${tag}: ${m.n} öğe — üst üste binen yok (${m.overlap})`);
      ok(m.out === 0 && m.vp === 0, `${tag}: tüm düğmeler kartın ve ekranın içinde (kart dışı ${m.out}, ekran dışı ${m.vp})`);
      ok(m.small.length === 0, `${tag}: dokunma hedefleri ≥ 40px ${m.small.length ? m.small.join(',') : ''}`);
      ok(m.lacking === 0, `${tag}: ikon düğmelerinin hepsinde aria-label`);
      // Başlık: avatar + ad + süre + şarkı satırı; sağda araçlar
      const bars = await rect(page, '.sv__bars'); const who = await rect(page, '.sv__who'); const tools = await rect(page, '.sv__tools');
      ok(bars.l - f.l >= 11 && f.r - bars.r >= 11 && bars.h <= 3, `${tag}: ilerleme çubukları kenarlardan 12px, ince`);
      ok(who.t >= bars.b && Math.abs((who.t + who.b) / 2 - (tools.t + tools.b) / 2) <= 8, `${tag}: başlık satırı çubukların altında, araçlarla hizalı`);
      ok(await page.locator('.sv__song').count() === 1 && (await page.locator('.sv__song').textContent()).includes('Kampüs Şarkısı'), `${tag}: şarkı satırı`);
      ok(/^\d+\s?\D+$/.test((await page.locator('.sv__ago').textContent()).trim()), `${tag}: kısa süre biçimi (${(await page.locator('.sv__ago').textContent()).trim()})`);
      const side = lang === 'ar' ? who.r > tools.r : who.l < tools.l;
      ok(side, `${tag}: başlık ${lang === 'ar' ? 'aynalı (RTL)' : 'solda, araçlar sağda'}`);
      // Alt satır: yanıt kutusu + kalp + gönder aynı satırda
      const inp = await rect(page, '.sv__reply input'); const heart = await rect(page, '.sv__heart'); const send = await rect(page, '.sv__send');
      const cy = (r) => (r.t + r.b) / 2;
      ok(Math.abs(cy(inp) - cy(heart)) <= 1 && Math.abs(cy(inp) - cy(send)) <= 1, `${tag}: yanıt kutusu, kalp ve gönder aynı satırda`);
      ok(f.b - inp.b >= 12 && inp.l - f.l >= 11, `${tag}: alt satır kenara yapışmıyor`);
      ok(await page.locator('.sv__send').evaluate((e) => e.disabled && !e.classList.contains('is-on')), `${tag}: yazı yokken gönder sönük`);
      // Klavye açık benzetimi (visualViewport payı)
      await page.evaluate(() => document.querySelector('.sv').style.setProperty('--kb', '280px'));
      const inp2 = await rect(page, '.sv__reply input');
      ok(inp2.b <= H - 280 + 0.5 && inp2.t >= 0, `${tag}: klavye açıkken yanıt kutusu görünür (alt=${Math.round(inp2.b)})`);
      await page.evaluate(() => document.querySelector('.sv').style.removeProperty('--kb'));
      // Masaüstü / telefon farkları
      if (W >= 700) {
        ok(await page.locator('.sv__nav--prev').isVisible() && await page.locator('.sv__nav--next').isVisible(), `${tag}: önceki/sonraki ok düğmeleri`);
        const np = await rect(page, '.sv__nav--prev'); const nn = await rect(page, '.sv__nav--next');
        const [lft, rgt] = lang === 'ar' ? [nn, np] : [np, nn];
        ok(lft.r <= f.l - 4 && rgt.l >= f.r + 4, `${tag}: oklar kartın iki yanında`);
        ok(!(await page.locator('.sv__tools .sv__x').isVisible()) && await page.locator('.sv__xpage').isVisible(), `${tag}: kapat düğmesi sayfanın köşesinde`);
        if (W / H >= 4 / 3) {
          const pp = await rect(page, '.sv__peer--prev'); const pn = await rect(page, '.sv__peer--next');
          ok(pp && pn && pp.h < f.h * 0.7 && pp.h > f.h * 0.5 && pp.l >= 0 && pn.r <= W, `${tag}: yan kişi kartları küçük ve ekranda`);
          ok((await page.locator('.sv__peer--next strong').textContent()).trim().length > 0 && (await page.locator('.sv__peer--next small').textContent()).trim().length > 0, `${tag}: sonraki kişi kartında ad ve süre`);
        }
      } else {
        ok(!(await page.locator('.sv__nav--prev').isVisible()) && !(await page.locator('.sv__peer--prev').isVisible()), `${tag}: telefonda yan kart/ok yok`);
        ok(await page.locator('.sv__tools .sv__x').isVisible(), `${tag}: telefonda sağ üstte kapat`);
      }
      await page.screenshot({ path: join(OUT, `${tag}.png`) });
      // Kendi hikâyem: Görüntüleyenler + menü
      await page.keyboard.press('Escape');
      await openViewer(page, 'me');
      await pause(page);
      ok(await page.locator('.sv__views').isVisible() && await page.locator('.sv__mine .sv__icon').isVisible(), `${tag}: kendi hikâyende "Görüntüleyenler" ve menü`);
      const v = await rect(page, '.sv__views'); const mm = await rect(page, '.sv__mine .sv__icon');
      ok(Math.abs(cy(v) - cy(mm)) <= 1 && (lang === 'ar' ? v.l > mm.l : v.l < mm.l), `${tag}: görüntüleyenler ve menü aynı satırda`);
      if (W === 390 || W === 1280) await page.screenshot({ path: join(OUT, `${tag}-mine.png`) });
      ok(!errors.length, `${tag}: konsolda hata yok${errors.length ? `: ${errors.join(' | ')}` : ''}`);
    } catch (e) { ok(false, `${tag}: ${e.message.split('\n')[0]}`); }
    await ctx.close();
  }

  /* ---------------- 2) İşlevler ---------------- */
  for (const [W, H] of [[390, 844], [1280, 800]]) {
    const tag = `${W}x${H}`;
    console.log(`▶ işlevler ${tag}`);
    const ctx = await newContext(browser, { width: W, height: H });
    const { page, errors } = await openPage(ctx);
    const log = { messages: [], votes: [], deleted: [] };
    await setup(page, jpeg, log);
    try {
      await openViewer(page);
      ok((await name(page)).includes('Elif'), `${tag}: Elif'in hikâyesi açıldı`);
      // Duraklat / oynat
      await pause(page);
      const w0 = await barW(page, 0); await page.waitForTimeout(700); const w1 = await barW(page, 0);
      ok(Math.abs(w1 - w0) < 0.5, `${tag}: duraklat ilerlemeyi durduruyor`);
      await page.locator('.sv__pause').click(); await page.waitForTimeout(700);
      ok((await barW(page, 0)) > w1, `${tag}: oynat ilerlemeyi sürdürüyor`);
      // Ses aç/kapa (müzikli hikâye)
      await page.locator('.sv__mute').click();
      ok((await page.locator('.sv__mute').getAttribute('aria-pressed')) === 'true', `${tag}: ses kapatıldı`);
      await page.locator('.sv__mute').click();
      // Sonraki / önceki hikâye: dokunma ve klavye
      await pause(page);
      const st = await rect(page, '.sv__stage');
      await page.mouse.click(st.l + st.w * 0.8, st.t + st.h * 0.5);
      await page.waitForTimeout(300);
      ok((await barW(page, 0)) === 100 && await page.locator('.sv .so--location').count() === 1, `${tag}: sağa dokununca sonraki hikâye`);
      await page.keyboard.press('ArrowLeft'); await page.waitForTimeout(300);
      ok(await page.locator('.sv .so--mention').count() === 1, `${tag}: ← önceki hikâye`);
      await page.keyboard.press('ArrowRight'); await page.waitForTimeout(200);
      // Konum çıkartmasına dokun → hiçbir şey olmaz
      const url0 = page.url();
      await page.locator('.sv .so--location').click(); await page.waitForTimeout(250);
      ok(page.url() === url0 && await page.locator('.sv .so--location').count() === 1, `${tag}: konum çıkartmasına dokununca bir şey olmuyor`);
      // Anket oylama
      await page.locator('.sv .stk__opt').nth(0).click(); await page.waitForTimeout(400);
      ok(log.votes.length === 1, `${tag}: anket oyu gitti`);
      // Kalp
      await page.locator('.sv__heart').click(); await page.waitForTimeout(500);
      ok(await page.locator('.sv__heart').evaluate((e) => e.classList.contains('is-on')) && log.messages.some((m) => String(m.body || m.content || JSON.stringify(m)).includes('❤️')), `${tag}: kalp dolu kırmızı ve tepki gönderildi`);
      // Yanıt gönder
      await page.locator('.sv__reply input').fill('Çok güzel olmuş');
      ok(await page.locator('.sv__send').evaluate((e) => !e.disabled && e.classList.contains('is-on')), `${tag}: yazı varken gönder aktif`);
      ok(await page.locator('.sv__react button').count() === 5, `${tag}: odaklanınca hızlı tepkiler`);
      const wf = await barW(page, 1); await page.waitForTimeout(500);
      ok(Math.abs((await barW(page, 1)) - wf) < 0.5, `${tag}: yazarken ilerleme duruyor`);
      await page.locator('.sv__send').click(); await page.waitForTimeout(600);
      ok(log.messages.some((m) => JSON.stringify(m).includes('Çok güzel olmuş')), `${tag}: yanıt gönderildi`);
      await page.locator('.sv__reply input').blur();
      // Kullanıcılar arası geçiş
      if (W >= 700) {
        await page.locator('.sv__nav--next').click(); await page.waitForTimeout(300);
        ok((await name(page)).includes('Can'), `${tag}: > ile sonraki kişi`);
        ok(await page.locator('.sv__nav--next').count() === 0, `${tag}: son kişide > gizli`);
        await page.locator('.sv__peer--prev').click(); await page.waitForTimeout(300);
        ok((await name(page)).includes('Elif'), `${tag}: yan karta tıklayınca o kişi`);
        await page.locator('.sv__nav--prev').click(); await page.waitForTimeout(300);
        ok(await page.locator('.sv__nav--prev').count() === 0, `${tag}: ilk kişide < gizli`);
        await page.keyboard.press('ArrowRight'); await page.waitForTimeout(300);
        ok((await name(page)).includes('Elif'), `${tag}: → klavyeyle sonraki kişi`);
      } else {
        await page.keyboard.press('ArrowRight'); await page.waitForTimeout(300); // Elif'in son hikâyesinden → Can
        ok((await name(page)).includes('Can'), `${tag}: sonraki kişiye geçiş`);
        await page.keyboard.press('ArrowLeft'); await page.waitForTimeout(300);
        ok((await name(page)).includes('Elif'), `${tag}: önceki kişiye geçiş`);
      }
      // Üç nokta menüsü (başkasının hikâyesi)
      await pause(page);
      await page.locator('.sv__more').click();
      ok(await page.locator('.sv__menu button').count() >= 3, `${tag}: üç nokta menüsü açıldı`);
      await page.keyboard.press('Escape'); await page.waitForTimeout(200);
      ok(await page.locator('.sv__menu').count() === 0 && await page.locator('.sv').count() === 1, `${tag}: Esc menüyü kapatır, izleyici açık kalır`);
      // Etiket → profil (Elif'in ilk hikâyesindeyiz)
      await page.locator('.sv .so--mention').click(); await page.waitForTimeout(500);
      ok(page.url().includes(`/profil/${ME}`) && await page.locator('.sv').count() === 0, `${tag}: etikete dokununca profile gidildi`);
      // Kendi hikâyem: görüntüleyenler, menüden sil
      await openViewer(page, 'me');
      await pause(page);
      await page.locator('.sv__views').click();
      ok(await page.locator('.sv__sheet').isVisible(), `${tag}: görüntüleyenler sayfası`);
      await page.locator('.sv__sheethead button').click();
      await page.locator('.sv__mine .sv__icon').click();
      await page.locator('.sv__menu button.is-danger').click();
      if (process.env.VERBOSE) page.on('request', (rq) => { if (rq.method() !== 'GET') console.log('    istek', rq.method(), rq.url().slice(0, 120)); });
      await page.locator('.sv__confirm .is-danger').click(); await page.waitForTimeout(500);
      ok(log.deleted.some((u) => u.includes('id=eq.s-me')), `${tag}: menüden sil (onaylı) çalışıyor (${log.deleted.length})`);
      // Kapat
      if (await page.locator('.sv').count()) {
        await page.locator(W >= 700 ? '.sv__xpage' : '.sv__tools .sv__x').click(); await page.waitForTimeout(300);
      }
      ok(await page.locator('.sv').count() === 0, `${tag}: kapat`);
      ok(!errors.length, `${tag}: konsolda hata yok${errors.length ? `: ${errors.join(' | ')}` : ''}`);
    } catch (e) { ok(false, `${tag}: ${e.message.split('\n')[0]}`); }
    await ctx.close();
  }
} finally {
  await browser.close();
}
console.log(`\nSONUÇ: ${passed} kontrol geçti, ${fails.length ? `${fails.length} sorun` : 'sorun yok'}  (ekran görüntüleri: ${OUT})`);
if (fails.length) { fails.slice(0, 80).forEach((f) => console.log(' -', f)); process.exit(1); }
