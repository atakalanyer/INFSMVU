/**
 * Çeviri (i18n) denetimi — üç bölüm:
 *  (a) KAYNAK: JSX/JS kaynak kodunda çeviri dışında kalmış Türkçe sabit metinleri bulur (AST ile; yorumlar sayılmaz).
 *  (b) SÖZLÜK: tr / en / ar sözlükleri arasında eksik ya da fazla anahtar, boş değer, {yer tutucu} uyuşmazlığı.
 *  (c) EKRAN: Playwright ile tüm rotaları ve açılır pencereleri EN ve AR'da gezer; görünen metinde Türkçe kalıntı arar
 *      (kullanıcı içeriği ve özel adlar hariç: [translate="no"], [lang="tr"], kullanıcı içeriği alanları, izin listesi).
 *
 * Çalıştırma (frontend klasöründe):
 *   node scripts/i18n-testi.mjs              → (a) + (b)   (sunucu gerekmez)
 *   node scripts/i18n-testi.mjs --ekran      → (a) + (b) + (c)  önce sahte sunucu:
 *       VITE_SUPABASE_URL=https://mock-proje.supabase.co VITE_SUPABASE_ANON_KEY=sahte npx vite --port 5199 --strictPort
 *   Ayrıntı: --ayrinti (her bulguyu yazar), --dosya=ProfilePage (yalnız eşleşen dosyalar).
 *
 * Bir satırı bilerek Türkçe bırakmak için o satıra ya da bir üst satıra `i18n-yok` yorumu yaz (ör. veritabanı değeri karşılaştırması).
 * Çıkış kodu: bulgu varsa 1.
 */
import { readFileSync, readdirSync, statSync } from 'node:fs';
import { join, relative } from 'node:path';
import { fileURLToPath } from 'node:url';

const ROOT = fileURLToPath(new URL('..', import.meta.url));
const SRC = join(ROOT, 'src');
const args = process.argv.slice(2);
const AYRINTI = args.includes('--ayrinti');
const EKRAN = args.includes('--ekran');
const DOSYA = (args.find((a) => a.startsWith('--dosya=')) || '').split('=')[1] || '';

/** Türkçe çeviri gerektirmeyen dosyalar (gerekçeleriyle). */
const HARIC = [
  /[\\/]i18n[\\/]/,                       // sözlükler ve çeviri tabloları
  /[\\/]data[\\/]genelKultur\.js$/,       // Türkçe genel kültür soruları: yalnız TR arayüzde gösterilir (QuizCard EN/AR'de gizli)
  /[\\/]services[\\/]mockData\.js$/,      // fakülte/bölüm/sınıf ADLARI (veritabanı değeri) → i18n/names.js tn() ile çevrilir
  /[\\/]services[\\/]skillTree\.js$/,     // beceri adları (kullanıcının profilinde seçtiği etiketler; özel ad gibi kalır)
  /[\\/]services[\\/]assistantBrain\.js$/,// eski yerel asistan (TR); yerine Assistant.jsx site rehberi (TR/EN/AR)
  /[\\/]utils[\\/]assistantEngine\.js$/,  // aynı: Türkçe yerel yanıt motoru, EN/AR'de site rehberi kullanılır
  /[\\/]utils[\\/]contentFilter\.js$/,    // küfür/uygunsuz içerik sözcük listesi
  /[\\/]common[\\/]TeamAssistant\.jsx$/,  // kullanılmıyor (CLAUDE.md)
  /[\\/]feed[\\/]StreakCard\.jsx$/,       // arayüzden kaldırıldı (dosya duruyor)
  /[\\/]pages[\\/]legalText\.jsx$/,      // hukuki metinler: TR/EN/AR tam sürümleri bilinçli olarak yan yana
];

const TR_HARF = /[çğıöşüÇĞİÖŞÜ]/;
// Türkçe harf içermeyen sık arayüz sözcükleri (tam sözcük)
const TR_SOZ = /\b(Kaydet|Kapat|Vazge[cç]|Tamam|Devam|Takip|Takipte|Yeni|Ara|Ekle|Sil|Yorum|Yorumlar|Proje|Projeler|Kul[uü]p|Etkinlik|Etkinlikler|Duyuru|Duyurular|Bildirim|Bildirimler|Ayarlar|Hesap|Mesaj|Mesajlar|Profil|Profilim|Medya|Kaydedilenler|Hakk[ıi]nda|Beceriler|Tanıt|Yaz|Yazı|Kopyala|Bağlantı|Anket|Konum|Etiket|Dosya|Fotoğraf|Gönder|Payla[sş]|Kat[ıi]l|Ba[sş]vur|Onayla|Reddet|Yükle|Daha|fazla|hepsi|t[uü]m[uü]|veya|ile|için|olarak|henüz|yok|var|bir|bu|şu|ve|ama|gibi|kadar|sonra|önce|bug[uü]n|d[uü]n|yar[ıi]n|saat|dakika|g[uü]n|hafta|ay|y[ıi]l|kişi|ki[sş]i|kişiler|takipçi|gönderi)\b/;
const KOD_BENZERI = /^[\w\-./:#?=&%@+*[\]{}()|,;<>!~^$\\]*$/; // boşluksuz anahtar/yol/sınıf adı

function* dosyalar(dir) {
  for (const ad of readdirSync(dir)) {
    const p = join(dir, ad);
    const st = statSync(p);
    if (st.isDirectory()) yield* dosyalar(p);
    else if (/\.(jsx?|mjs)$/.test(ad)) yield p;
  }
}

const MARKA = /FSMVÜ Sosyal Ağ|FSMVÜ SOSYAL AĞ|SOSYAL AĞ|Fatih Sultan Mehmet Vakıf Üniversitesi|FATİH SULTAN MEHMET|VAKIF ÜNİVERSİTESİ|FATİH|SULTAN|MEHMET|FSMVÜ/g;
function turkceMi(s) {
  const v = String(s).replace(MARKA, '').trim();
  if (!v || v.length < 2) return false;
  if (/^(var|calc|url|rgba?|hsla?|translate|scale)\(/.test(v)) return false; // CSS değeri
  if (TR_HARF.test(v)) return true;
  if (KOD_BENZERI.test(v) && !/^[A-ZÇĞİÖŞÜ][a-zçğıöşü]+$/.test(v)) return false;
  return TR_SOZ.test(v) && /[a-zçğıöşü]{2,}/.test(v) && !/^[a-z]+(?:[A-Z][a-z]+)+$/.test(v);
}

// ----------------------------------------------------------------- (a) kaynak taraması
async function kaynakTara() {
  let parser; let traverse;
  try {
    parser = await import('@babel/parser');
    traverse = (await import('@babel/traverse')).default;
    if (traverse.default) traverse = traverse.default;
  } catch {
    console.log('  (uyarı) @babel/parser bulunamadı; kaynak taraması atlandı.');
    return { bulgular: [], dosyaSayisi: 0 };
  }
  const bulgular = [];
  let dosyaSayisi = 0;
  for (const f of dosyalar(SRC)) {
    if (HARIC.some((r) => r.test(f))) continue;
    if (DOSYA && !DOSYA.split(',').some((d) => f.split(String.fromCharCode(92)).join('/').includes(d))) continue;
    dosyaSayisi++;
    const kod = readFileSync(f, 'utf8');
    const satirlar = kod.split('\n');
    let ast;
    try { ast = parser.parse(kod, { sourceType: 'module', plugins: ['jsx'] }); } catch (e) { bulgular.push({ f, line: 0, s: `AYRIŞTIRILAMADI: ${e.message}` }); continue; }
    const yoksay = (line) => /i18n-yok/.test(satirlar[line - 1] || '') || /i18n-yok/.test(satirlar[line - 2] || '');
    const translateNo = (path) => {
      let p = path;
      while (p) {
        if (p.node?.type === 'JSXElement') {
          const at = p.node.openingElement.attributes || [];
          if (at.some((a) => a.type === 'JSXAttribute' && ((a.name?.name === 'translate' && a.value?.value === 'no') || (a.name?.name === 'lang' && a.value?.value === 'tr')))) return true;
        }
        p = p.parentPath;
      }
      return false;
    };
    const cagriIcinde = (path) => {
      let p = path.parentPath;
      for (let i = 0; i < 4 && p; i++, p = p.parentPath) {
        const n = p.node;
        if (n?.type === 'CallExpression') {
          const c = n.callee;
          const ad = c.type === 'Identifier' ? c.name : c.type === 'MemberExpression' ? `${c.object?.name || ''}.${c.property?.name || ''}` : '';
          if (/^(tn|serverText|notifText|console\.\w+|t|tt)$/.test(ad) || /^console\./.test(ad)) return true;
        }
        if (n?.type === 'ImportDeclaration' || n?.type === 'ExportNamedDeclaration' && false) return true;
      }
      return false;
    };
    const ekle = (node, s, path) => {
      const line = node.loc?.start.line || 0;
      if (!turkceMi(s) || yoksay(line) || translateNo(path) || cagriIcinde(path)) return;
      // Nesne anahtarı (ör. { 'Haliç Kampüsü': … }) ve karşılaştırma/tür değeri değil, görünen metin aranır
      if (path.parentPath?.node?.type === 'ObjectProperty' && path.parentPath.node.key === node) return;
      if (path.parentPath?.node?.type === 'ImportDeclaration') return;
      bulgular.push({ f: relative(ROOT, f), line, s: s.trim().replace(/\s+/g, ' ').slice(0, 110) });
    };
    traverse(ast, {
      StringLiteral(path) { ekle(path.node, path.node.value, path); },
      TemplateLiteral(path) { path.node.quasis.forEach((q) => ekle(q, q.value.cooked || '', path)); },
      JSXText(path) { ekle(path.node, path.node.value, path); },
    });
  }
  return { bulgular, dosyaSayisi };
}

// ----------------------------------------------------------------- (b) sözlük karşılaştırması
async function sozlukKarsilastir() {
  const yukle = async (d) => (await import(new URL(`../src/i18n/${d}.js`, import.meta.url).href)).default;
  let tr; let en; let ar;
  try {
    [tr, en, ar] = await Promise.all(['tr', 'en', 'ar'].map(yukle));
  } catch (e) {
    return { hata: `Sözlükler yüklenemedi: ${e.message}` };
  }
  const ph = (s) => [...String(s).matchAll(/\{(\w+)\}/g)].map((m) => m[1]).sort().join(',');
  const sonuc = { anahtar: Object.keys(tr).length, eksikEn: [], eksikAr: [], fazlaEn: [], fazlaAr: [], bos: [], yerTutucu: [], ayniEn: [] };
  for (const k of Object.keys(tr)) {
    if (!(k in en)) sonuc.eksikEn.push(k);
    if (!(k in ar)) sonuc.eksikAr.push(k);
    for (const [d, dict] of [['tr', tr], ['en', en], ['ar', ar]]) if (k in dict && !String(dict[k]).trim()) sonuc.bos.push(`${d}:${k}`);
    if (k in en && ph(en[k]) !== ph(tr[k])) sonuc.yerTutucu.push(`en:${k}`);
    if (k in ar && ph(ar[k]) !== ph(tr[k])) sonuc.yerTutucu.push(`ar:${k}`);
    // Özel adlar (yer/kişi/marka) İngilizcede de Türkçe yazılır
    const OZEL = /FSMVÜ|Sosyal Ağ|SOSYAL AĞ|Vakıf|Fatih|Haliç|Halıcıoğlu|Beyoğlu|Üsküdar|Topkapı|Gülhane|Yenikapı|Mevlevihanesi|Mevlevi|Soğukçeşme|Humbaracı|Sütlüce|Zeytinburnu|Atatürk|Türkiye|Türkçe|Türk|Çelebi|Şımarık|Toptaşı|Kalanyer|ÜNİVERSİTESİ|FATİH|İ/g;
    if (k in en && TR_HARF.test(String(en[k]).replace(OZEL, ''))) sonuc.ayniEn.push(k);
  }
  // Çoğul ekleri (.one/.two/.few/.many/.zero) dile göre değişir: TR'de yalnız .other olabilir
  const cogulMu = (k) => /\.(zero|one|two|few|many)$/.test(k) && `${k.replace(/\.(zero|one|two|few|many)$/, '')}.other` in tr;
  for (const k of Object.keys(en)) if (!(k in tr) && !cogulMu(k)) sonuc.fazlaEn.push(k);
  for (const k of Object.keys(ar)) if (!(k in tr) && !cogulMu(k)) sonuc.fazlaAr.push(k);
  return sonuc;
}

// ----------------------------------------------------------------- (c) ekran taraması
/** Ekranda Türkçe kalsa da sorun olmayan metinler (özel adlar, marka, kullanıcı içeriği örnekleri). */
const IZIN = [
  /FSMVÜ/, /Sosyal Ağ/i, /Fatih Sultan Mehmet/i, /Vakıf/i, /SOSYAL AĞ/, /ÜNİVERSİTESİ/, /Türkçe/, /العربية/,
  /Haliç|Topkapı|Üsküdar|Gülhane|Ayasofya|Halıcıoğlu|Beyoğlu|Yenikapı|Mevlevi|Soğukçeşme|Humbaracı|Çelebi|Ağa|Abdülaziz|TÜBİTAK|Çini|Kündekâri/,
  /^Video$/, // İngilizcede de aynı sözcük /stu\.fsm\.edu\.tr/, /@/, /^#/,
  // sahte test verisindeki kullanıcı içerikleri ve adlar
  /Deniz Yılmaz|Elif Kaya|Bilişim Kulübü|Yazılım, donanım ve yapay zekâ|Yapay Zekâ Atölyesi|Kariyer Günleri|Satranç Turnuvası|Psikoloji Kulübü|Yazılım ve yapay zekâ meraklısı/,
  /Bugün Haliç kampüsünde|Final haftası|Kulübümüzün|Mesajlarda karanlık mod|Telefonda bildirimler|Teşekkürler, inceliyoruz|B-204|Güz dönemi|Fizik|Kalkülüs|Staj raporu|Kompozisyon|Türk Dili ve Edebiyatı|Newton/,
];
async function ekranTara() {
  const { chromium } = await import('playwright');
  const ortam = await import('./test-ortami.mjs');
  const browser = await chromium.launch({ executablePath: ortam.chromePath() });
  const bulgular = [];
  const toplaJs = () => {
    const ATLA = 'script,style,noscript,[translate="no"],[lang="tr"],[data-user-content],.post-card__body,.sp-body,.chat-msg__text,.dm-msg__text,textarea,input,.adm-fb__msg,.fb-mine p,code,pre';
    const out = [];
    const w = document.createTreeWalker(document.body, NodeFilter.SHOW_TEXT);
    let n;
    while ((n = w.nextNode())) {
      const el = n.parentElement;
      if (!el || el.closest(ATLA)) continue;
      const cs = getComputedStyle(el);
      if (cs.display === 'none' || cs.visibility === 'hidden' || el.closest('[aria-hidden="true"]') && !el.closest('button,a')) continue;
      const s = n.nodeValue.trim();
      if (s) out.push(s);
    }
    for (const el of document.querySelectorAll('[placeholder],[aria-label],[title]')) {
      if (el.closest('[translate="no"],[lang="tr"],[data-user-content]')) continue;
      for (const a of ['placeholder', 'aria-label', 'title']) { const v = el.getAttribute(a); if (v) out.push(v); }
    }
    out.push(document.title);
    return out;
  };
  for (const lang of ['en', 'ar']) {
    for (const [rolAd, env] of [['ogrenci', {}]]) {
      void rolAd; void env;
      const ctx = await ortam.newContext(browser, { width: 1280, lang });
      const { page, errors } = await ortam.openPage(ctx);
      const gez = async (ad, yol, ac = '') => {
        await ortam.gotoAndSettle(page, yol, 1300);
        if (ac && !(await ortam.openModal(page, ac))) return;
        const metinler = await page.evaluate(toplaJs);
        for (const s of new Set(metinler)) {
          if (!turkceMi(s) || IZIN.some((r) => r.test(s))) continue;
          bulgular.push({ lang, ad, s: s.slice(0, 100) });
        }
      };
      for (const r of ortam.ROUTES) await gez(r, r);
      for (const [r, sel, ad] of ortam.MODALS) if (!r.startsWith('/giris')) await gez(`${r} › ${ad}`, r, sel);
      [...new Set(errors)].forEach((e) => bulgular.push({ lang, ad: 'KONSOL/SAYFA HATASI', s: e }));
      await ctx.close();
      const ctx2 = await ortam.newContext(browser, { width: 1280, lang, loggedIn: false });
      const { page: p2 } = await ortam.openPage(ctx2);
      for (const r of ortam.PUBLIC_ROUTES) {
        await ortam.gotoAndSettle(p2, r, 1300);
        for (const s of new Set(await p2.evaluate(toplaJs))) if (turkceMi(s) && !IZIN.some((x) => x.test(s))) bulgular.push({ lang, ad: r, s: s.slice(0, 100) });
      }
      for (const [r, sel, ad] of ortam.MODALS) {
        if (!r.startsWith('/giris')) continue;
        await ortam.gotoAndSettle(p2, r, 1300);
        if (!(await ortam.openModal(p2, sel))) continue;
        for (const s of new Set(await p2.evaluate(toplaJs))) if (turkceMi(s) && !IZIN.some((x) => x.test(s))) bulgular.push({ lang, ad: `${r} › ${ad}`, s: s.slice(0, 100) });
      }
      await ctx2.close();
    }
  }
  await browser.close();
  return bulgular;
}

// ----------------------------------------------------------------- rapor
const a = await kaynakTara();
const grup = {};
a.bulgular.forEach((b) => { (grup[b.f] ||= []).push(b); });
console.log(`\n(a) KAYNAK: ${a.dosyaSayisi} dosya tarandı · çeviri dışında kalmış Türkçe metin: ${a.bulgular.length}`);
Object.entries(grup).sort((x, y) => y[1].length - x[1].length).forEach(([f, l]) => {
  console.log(`   ${String(l.length).padStart(4)}  ${f}`);
  if (AYRINTI) l.forEach((b) => console.log(`         ${b.line}: ${b.s}`));
});

const b = await sozlukKarsilastir();
if (b.hata) console.log(`\n(b) SÖZLÜK: ${b.hata}`);
else {
  console.log(`\n(b) SÖZLÜK: ${b.anahtar} anahtar (tr) · EN eksik ${b.eksikEn.length} · AR eksik ${b.eksikAr.length} · fazla EN ${b.fazlaEn.length} / AR ${b.fazlaAr.length} · boş ${b.bos.length} · {yer tutucu} uyuşmazlığı ${b.yerTutucu.length} · EN'de Türkçe kalmış ${b.ayniEn.length}`);
  for (const [ad, l] of [['EN eksik', b.eksikEn], ['AR eksik', b.eksikAr], ['fazla EN', b.fazlaEn], ['fazla AR', b.fazlaAr], ['boş', b.bos], ['yer tutucu', b.yerTutucu], ["EN'de Türkçe", b.ayniEn]]) {
    if (l.length) console.log(`   ${ad}: ${l.slice(0, AYRINTI ? 500 : 15).join(', ')}${!AYRINTI && l.length > 15 ? ' …' : ''}`);
  }
}

let c = [];
if (EKRAN) {
  c = await ekranTara();
  const byLang = { en: c.filter((x) => x.lang === 'en'), ar: c.filter((x) => x.lang === 'ar') };
  console.log(`\n(c) EKRAN: EN'de ${byLang.en.length}, AR'de ${byLang.ar.length} Türkçe kalıntı`);
  const tekil = new Map();
  c.forEach((x) => { const k = `${x.lang}|${x.s}`; if (!tekil.has(k)) tekil.set(k, x); });
  [...tekil.values()].slice(0, AYRINTI ? 1000 : 40).forEach((x) => console.log(`   [${x.lang}] ${x.ad}: ${x.s}`));
}

const sorun = a.bulgular.length + (b.hata ? 1 : b.eksikEn.length + b.eksikAr.length + b.bos.length + b.yerTutucu.length) + c.length;
console.log(`\nSONUÇ: ${sorun ? `${sorun} sorun` : 'sorun yok'}`);
process.exit(sorun ? 1 : 0);
