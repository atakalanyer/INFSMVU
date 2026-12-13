/**
 * Ekran testleri için ortak düzenek (kontrast-testi.mjs, yerlesim-testi.mjs kullanır).
 *
 * Gerçek veritabanına DOKUNMAZ: tarayıcıdaki Supabase istekleri sahte verilerle yanıtlanır.
 * Bunun için geliştirme sunucusu sahte adresle açılmalıdır:
 *   VITE_SUPABASE_URL=https://mock-proje.supabase.co VITE_SUPABASE_ANON_KEY=sahte npx vite --port 5199 --strictPort
 *
 * Tarayıcı: `npx playwright install chromium` ya da bilgisayarda kurulu bir Playwright Chromium'u (otomatik bulunur).
 */
import { existsSync, readdirSync } from 'node:fs';
import { join } from 'node:path';
import os from 'node:os';

export const BASE = process.env.BASE_URL || 'http://localhost:5199';
export const ME = '11111111-1111-1111-1111-111111111111';
export const OTHER = '22222222-2222-2222-2222-222222222222';

/** Uygulamadaki rotalar (oturum açık). Yeni sayfa eklenince buraya da ekle. */
export const ROUTES = [
  '/', '/kesfet', '/etkinlikler', '/kulupler', '/kulup/c1', '/kampus', '/vitrin', '/mesajlar', '/mesajlar/' + OTHER,
  '/profil', '/profil/' + OTHER, '/gonderi-ekle', '/gonderi/p0', '/etiket/kampus', '/kisiler', '/videolar',
  '/yeni-proje', '/proje/pr1', '/geri-bildirim', '/yonetim', '/kulup-paneli',
  '/ayarlar/gorunum', '/ayarlar/dil', '/ayarlar/bildirimler', '/ayarlar/ses', '/ayarlar/gizlilik', '/ayarlar/hesap', '/ayarlar/hakkinda',
];
// Not: Öğrenci Alanım (/alan…) bayrakla kapalı (src/config/features.js); açılırsa rotaları buraya geri ekle.
/** Oturumsuz rotalar. */
export const PUBLIC_ROUTES = ['/giris', '/kvkk', '/kullanim-sartlari'];

/**
 * Açılır pencereler: [rota, tıklanacak seçiciler (| ile sırayla), ad].
 * Seçici bulunamazsa o pencere "atlandı" olarak raporlanır (test kırılmaz).
 */
export const MODALS = [
  ['/', '[data-tour="bildirim"] > button', 'bildirimler'],
  ['/', '[data-tour^="arama"]:visible', 'hizli-arama'],
  ['/', '[data-tour="paylas"]:visible, [data-tour="paylas-mobil"]:visible', 'paylas-secimi'],
  ['/geri-bildirim', '', 'geri-bildirim-formu'],
  ['/giris', '.auth-card__tabs [role="tab"] >> nth=1|[data-legal="kvkk"]', 'kvkk-penceresi'],
  ['/giris', '.auth-card__tabs [role="tab"] >> nth=1', 'kayit-formu'],
  ['/yonetim', '[data-admin-tab="geri"]', 'yonetim-geri-bildirim'],
  ['/etkinlikler', '.event-card__open', 'etkinlik-ayrinti'],
  ['/ayarlar/hesap', '.set-card .btn--danger', 'hesap-silme'],
  ['/', '.rail__plus', 'hikaye-editoru'],
  ['/profil', '.pf-avatar__add', 'hikaye-editoru-profil'],
  ['/', '[data-tour="menu-mobil"]:visible', 'menu-alt-sayfa'],
];

export function chromePath() {
  if (process.env.CHROME) return process.env.CHROME;
  const dir = process.env.PLAYWRIGHT_BROWSERS_PATH || join(os.homedir(), 'AppData', 'Local', 'ms-playwright');
  const alt = join(os.homedir(), '.cache', 'ms-playwright');
  for (const d of [dir, alt]) {
    if (!existsSync(d)) continue;
    const c = readdirSync(d).filter((x) => /^chromium-\d+$/.test(x)).sort((a, b) => Number(b.split('-')[1]) - Number(a.split('-')[1]));
    for (const x of c) {
      for (const exe of [join(d, x, 'chrome-win', 'chrome.exe'), join(d, x, 'chrome-linux', 'chrome'), join(d, x, 'chrome-mac', 'Chromium.app', 'Contents', 'MacOS', 'Chromium')]) {
        if (existsSync(exe)) return exe;
      }
    }
  }
  return undefined; // Playwright'ın kendi varsayılanı
}

const b64 = (o) => Buffer.from(JSON.stringify(o)).toString('base64url');
const exp = Math.floor(Date.now() / 1000) + 3600 * 24;
const jwt = `${b64({ alg: 'HS256', typ: 'JWT' })}.${b64({ sub: ME, exp, role: 'authenticated', aud: 'authenticated', email: 'test.ogrenci@stu.fsm.edu.tr' })}.sig`;
export const SESSION = { access_token: jwt, token_type: 'bearer', expires_in: 86400, expires_at: exp, refresh_token: 'r', user: { id: ME, aud: 'authenticated', role: 'authenticated', email: 'test.ogrenci@stu.fsm.edu.tr', app_metadata: {}, user_metadata: {}, created_at: '2026-01-01T00:00:00Z' } };

const now = new Date().toISOString();
const profiles = [
  { id: ME, name: 'Deniz Yılmaz', role: process.env.TEST_ROL || 'student', faculty: 'Mühendislik Fakültesi', department: 'Bilgisayar Mühendisliği', year: '3. sınıf', headline: 'Yazılım ve yapay zekâ meraklısı', bio: 'Haliç kampüsünde okuyorum. Mobil uygulama ve veri bilimi projelerinde takım arkadaşı arıyorum.', avatar_url: null, cover_url: null, skills: ['React', 'Python', 'UI Tasarım'], interests: ['Robotik'], created_at: '2026-02-01T10:00:00Z', is_admin: process.env.TEST_ADMIN !== '0' },
  { id: OTHER, name: 'Elif Kaya', role: 'club_rep', faculty: 'Edebiyat Fakültesi', department: 'Psikoloji', year: '2. sınıf', headline: 'Psikoloji Kulübü başkanı', bio: '', avatar_url: null, cover_url: null, skills: [], interests: [], created_at: '2026-03-01T10:00:00Z' },
];
const posts = Array.from({ length: 8 }, (_, i) => ({
  id: `p${i}`, author_id: i % 2 ? OTHER : ME, body: ['Bugün Haliç kampüsünde harika bir seminer vardı! #kampus', 'Final haftası için birlikte çalışacak arkadaş arıyorum 📚', 'Kulübümüzün yeni dönem tanışma etkinliğine herkesi bekleriz.'][i % 3],
  media: [], media_urls: [], created_at: new Date(Date.now() - i * 3.6e6).toISOString(), like_count: 3 + i, comment_count: i % 4, kind: 'text',
}));
const events = [0, 1, 2].map((i) => ({
  id: `e${i}`, title: ['Yapay Zekâ Atölyesi', 'Kariyer Günleri', 'Satranç Turnuvası'][i], description: 'Kulübümüzün dönem etkinliği; herkes davetlidir. Kontenjan sınırlıdır.', club_id: 'c1', club_name: 'Bilişim Kulübü',
  category: ['Atölye', 'Seminer', 'Sosyal'][i], campus: 'Haliç', location: 'B-204', event_date: new Date(Date.now() + (i + 1) * 864e5).toISOString().slice(0, 10), time_start: '14:00', capacity: 40, created_at: now, status: 'published',
}));
const clubs = [{ id: 'c1', name: 'Bilişim Kulübü', category: 'Teknoloji', description: 'Yazılım, donanım ve yapay zekâ üzerine çalışan öğrenci topluluğu.', campus: 'Haliç', created_at: now, rep_id: OTHER, owner_id: process.env.TEST_ROL === 'club_rep' ? ME : OTHER, verified: true }];
const notebooks = [
  { id: 'n1', baslik: 'Fizik I — Ders notları', kagit: 'kareli', kapak_renk: '#a3162f', sira: 0, sayfa_sayisi: 3, son_acilis: now, updated_at: now, klasor_id: 'f1', oa_sabit: true },
  { id: 'n2', baslik: 'Kalkülüs', kagit: 'cizgili', kapak_renk: '#1d4ed8', sira: 1, sayfa_sayisi: 12, son_acilis: now, updated_at: now, klasor_id: null },
  { id: 'n3', baslik: 'Türk Dili ve Edebiyatı', kagit: 'bos', kapak_renk: '#047857', sira: 2, sayfa_sayisi: 5, son_acilis: null, updated_at: now, klasor_id: null },
];
const docs = [
  { id: 'b1', baslik: 'Staj raporu', govde: '<h1>Staj raporu</h1><p>Bu rapor <strong>yaz stajı</strong> boyunca yaptığım çalışmaları anlatır.</p><ul><li>Hafta 1</li><li>Hafta 2</li></ul>', kelime: 14, surum: 1, updated_at: now, son_acilis: now, klasor_id: null, sabit: false, silindi_at: null, yerlesim: 'a4' },
  { id: 'b2', baslik: 'Kompozisyon taslağı', govde: '<p>Giriş paragrafı…</p>', kelime: 2, surum: 1, updated_at: now, son_acilis: null, klasor_id: 'f1', sabit: true, silindi_at: null, yerlesim: 'genis' },
];

const json = (route, body, status = 200) => route.fulfill({ status, contentType: 'application/json', headers: { 'content-range': '0-0/0', 'access-control-allow-origin': '*', 'access-control-expose-headers': 'content-range' }, body: JSON.stringify(body) });

export async function mockSupabase(page) {
  await page.route(/mock-proje\.supabase\.co/, async (route) => {
    const req = route.request();
    const url = new URL(req.url());
    const p = url.pathname;
    const single = (req.headers().accept || '').includes('vnd.pgrst.object');
    if (req.method() === 'OPTIONS') return route.fulfill({ status: 200, headers: { 'access-control-allow-origin': '*', 'access-control-allow-headers': '*', 'access-control-allow-methods': '*' } });
    if (p.startsWith('/auth/')) return json(route, p.includes('/user') ? SESSION.user : {});
    if (p.startsWith('/storage/')) return json(route, p.includes('/sign') ? { signedURL: '/x' } : { error: 'yok' }, p.includes('/sign') ? 200 : 404);
    if (p.startsWith('/rest/v1/rpc/')) {
      const fn = p.split('/').pop();
      const R = {
        fsm_benim: { email: 'test.ogrenci@stu.fsm.edu.tr', phone: '', hosgeldin_bitti_at: now, tercihler: {}, aramada_gizle: false, iletisim_acik: false },
        is_admin: process.env.TEST_ADMIN !== '0', unread_total: 0, inbox: [], search_people: [], oa_kullanim: { kullanilan: 12582912, kota: 209715200 },
        oa_kaydet: { ok: true, surum: 2 }, oa_belge_kaydet: { ok: true, surum: 2 },
      };
      return json(route, fn in R ? R[fn] : (fn.startsWith('fsm_') || fn.startsWith('oa_') ? [] : null));
    }
    if (p.startsWith('/rest/v1/')) {
      const table = p.split('/')[3];
      const id = (url.searchParams.get('id') || '').replace('eq.', '');
      if (req.method() !== 'GET' && req.method() !== 'HEAD') {
        let body = {}; try { body = JSON.parse(req.postData() || '{}'); } catch { /* */ }
        const row = { id: 'yeni-' + Math.random().toString(36).slice(2, 7), surum: 2, updated_at: now, sira: 0, veri: { v: 1, items: [] }, ...(Array.isArray(body) ? body[0] : body) };
        return json(route, single ? row : [row], 201);
      }
      const T = {
        profiles: () => (id ? profiles.filter((x) => (id.startsWith('in.(') ? id.slice(4, -1).split(',').map((v) => v.replace(/"/g, '')).includes(x.id) : x.id === id)) : profiles),
        posts: () => posts,
        events: () => events,
        clubs: () => clubs,
        oa_defterler: () => (id ? notebooks.filter((x) => x.id === id) : notebooks),
        oa_belgeler: () => (id ? docs.filter((x) => x.id === id) : docs),
        oa_klasorler: () => [{ id: 'f1', ad: 'Güz dönemi', renk: '#a3162f', sira: 0 }],
        oa_sayfalar: () => [0, 1].map((i) => ({ id: 'pg' + i, sira: i, surum: 1, updated_at: now, arka: null, veri: { v: 2, items: i === 0 ? [{ id: 'a', t: 'text', x: 140, y: 60, w: 700, s: 40, c: '#1d4ed8', txt: 'Newton’un hareket yasaları' }, { id: 'b', t: 's', tool: 'hl', c: '#facc15', w: 16, p: [140, 140, 0.5, 640, 140, 0.5] }] : [] } })),
        oa_dosyalar: () => [{ id: 'd1', ad: 'Fizik-I-slaytlar.pdf', yol: 'u/d1.pdf', mime: 'application/pdf', boyut: 2400000, created_at: now, klasor_id: 'f1', tur: 'dosya' }, { id: 'd2', ad: 'Proje raporu.docx', yol: 'u/d2.docx', mime: 'application/vnd.openxmlformats-officedocument.wordprocessingml.document', boyut: 380000, created_at: now, klasor_id: null, tur: 'dosya' }],
        founders: () => [{ user_id: ME, title: 'Kurucu Üye' }],
        fsm_moduller: () => [{ ad: 'cekirdek' }, { ad: 'ogrenci_alani' }, { ad: 'oa_belgeler' }, { ad: 'geri_bildirim_v2' }],
        fsm_geri_bildirim: () => [
          { id: 'fb1', kategori: 'oneri', puan: 4, mesaj: 'Mesajlarda karanlık mod çok güzel olmuş, teşekkürler!', created_at: now, durum: 'yeni', adimi_paylas: false, arastirma_izni: true, gorseller: [], eposta_durum: 'gonderildi' },
          { id: 'fb2', kategori: 'hata', puan: 2, mesaj: 'Telefonda bildirimler bazen geç geliyor.', created_at: now, durum: 'okundu', adimi_paylas: true, ad: 'Deniz Yılmaz', bolum: 'Bilgisayar Mühendisliği', yanit_istiyor: true, user_id: ME, arastirma_izni: false, gorseller: [], eposta_durum: 'gonderilemedi', yanit: 'Teşekkürler, inceliyoruz.' },
        ],
      };
      const rows = T[table] ? T[table]() : [];
      if (single) return rows.length ? json(route, rows[0]) : json(route, { code: 'PGRST116', message: 'yok' }, 406);
      return json(route, rows);
    }
    return route.fulfill({ status: 404, body: '' });
  });
}

/** Tarayıcı bağlamı: oturum, tema, dil hazır. */
export async function newContext(browser, { width = 1280, height, theme = 'light', lang = 'tr', loggedIn = true } = {}) {
  const ctx = await browser.newContext({ viewport: { width, height: height || (width <= 430 ? 860 : width <= 1024 ? 1000 : 900) }, hasTouch: width <= 1024, reducedMotion: 'reduce' });
  await ctx.addInitScript(([s, th, lg, li, me]) => {
    try {
      if (li) localStorage.setItem('fsmvu_auth', s);
      localStorage.setItem('fsmvu_theme', th);
      localStorage.setItem('dil', lg);
      sessionStorage.removeItem('karsilama:bekliyor');
      localStorage.setItem('karsilandi:' + me, '1');
      localStorage.setItem('tur:bitti:' + me, '1');
      localStorage.setItem('asistan-selam', 'kapali');
    } catch { /* */ }
  }, [JSON.stringify(SESSION), theme, lang, loggedIn, ME]);
  return ctx;
}

export async function openPage(ctx) {
  const page = await ctx.newPage();
  const errors = [];
  page.on('console', (m) => { if (m.type() === 'error' && !/ERR_NAME_NOT_RESOLVED|WebSocket|Failed to load resource|realtime|status of 40[46]/i.test(m.text())) errors.push(m.text().slice(0, 200)); });
  page.on('pageerror', (e) => errors.push(`PAGEERROR ${e.message.slice(0, 300)}`));
  await mockSupabase(page);
  return { page, errors };
}

export async function gotoAndSettle(page, path, wait = Number(process.env.WAIT || 1200)) {
  await page.goto(BASE + path, { waitUntil: 'domcontentloaded' });
  await page.waitForTimeout(wait);
}

/** Bir açılır pencereyi açmayı dener; true = açıldı. */
export async function openModal(page, selectors) {
  if (!selectors) return true;
  for (const sel of selectors.split('|')) {
    const el = page.locator(sel).first();
    if (!(await el.count())) return false;
    try { await el.click({ timeout: 2000 }); } catch { return false; }
    await page.waitForTimeout(600);
  }
  return true;
}
