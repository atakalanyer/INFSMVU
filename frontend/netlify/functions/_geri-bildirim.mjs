/**
 * Geri bildirim 2.0 sunucu tarafı (eposta-bildirim.mjs içinden çağrılır; ayrı bir Netlify uç noktası DEĞİLDİR).
 *  - Öğrencinin oturumu sunucuda doğrulanır (Authorization: Bearer <oturum jetonu>).
 *  - Anonim gönderide görseller sunucu anahtarıyla "anonim/<rastgele>" yoluna yüklenir → depoda yükleyen kimliği tutulmaz.
 *  - Kayıt ÖNCE veritabanına yazılır (ek-25 fsm_gb_sunucu_ekle); e-posta başarısız olursa kayıt kaybolmaz,
 *    "gonderilemedi" işaretlenir ve SONRAKİ geri bildirimde otomatik ya da yöneticinin "yeniden dene"siyle tekrar denenir.
 *  - E-posta süresi sınırlıdır (Netlify 10 sn'de keser): süre dolarsa kayıt "bekliyor" kalır, öğrenciye yine "gönderildi" denir.
 *  - Her kayıt hemen iletilir; birden çok bekleyen varsa TOPLU ÖZET. Saatte 30+ (kötüye kullanım) ve günlük 350 sınırı vardır.
 *  - Hedef adres: FEEDBACK_NOTIFY_EMAIL (varsayılan infsmvu@gmail.com). Görsellere 7 gün geçerli imzalı bağlantı verilir.
 *  - Her deneme sonucu (sır içermeden) ek-27 fsm_eposta_gunlugu tablosuna yazılır → panelde "E-posta durumu".
 *  - ANONİM kayıtta kimlik bilgisi veritabanında da yoktur; e-postaya ve panele HİÇ yazılmaz.
 */
import crypto from 'node:crypto';
import { yanit } from './_otp-ortak.mjs';
import { adminIstemci, ayarEksikMi } from './_supabase.mjs';
import { epostaGonder, postaYapilandirildiMi, postaYontemleri, hataAcikla } from './_posta.mjs';

const HEDEF = () => String(process.env.FEEDBACK_NOTIFY_EMAIL || '').trim() || 'infsmvu@gmail.com';
const SAATLIK_SINIR = 30;       // saatte bundan fazla e-posta: kötüye kullanım koruması (bekletilir, sonra özet)
const GENEL_GUNLUK = 350;       // tüm site e-postaları (Gmail 500/gün; OTP'ye pay)
const GORSEL_MAX = 1.6 * 1024 * 1024;
const KATEGORI = { oneri: 'Öneri', hata: 'Hata bildirimi', tesekkur: 'Teşekkür', diger: 'Diğer' };
const esc = (t) => String(t ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const site = () => String(process.env.URL || process.env.SITE_URL || 'https://infsmvu-proje.netlify.app').replace(/\/+$/, '');
const trSaat = (iso) => new Date(iso).toLocaleString('tr-TR', { timeZone: 'Europe/Istanbul', day: 'numeric', month: 'long', year: 'numeric', hour: '2-digit', minute: '2-digit', weekday: 'long' });
const yildiz = (n) => `${'★'.repeat(n)}${'☆'.repeat(Math.max(0, 5 - n))}`;

const IMZA = { 'image/jpeg': [[0xff, 0xd8, 0xff], 'jpg'], 'image/png': [[0x89, 0x50, 0x4e, 0x47], 'png'], 'image/webp': [[0x52, 0x49, 0x46, 0x46], 'webp'] };

async function kullanici(admin, event) {
  const h = event.headers.authorization || event.headers.Authorization || '';
  const token = h.startsWith('Bearer ') ? h.slice(7) : '';
  if (!token) return null;
  const { data, error } = await admin.auth.getUser(token);
  return error ? null : data?.user || null;
}

/** ek-27 günlüğü (yoksa sessizce geçer). Sır/İçerik YAZILMAZ. */
async function gunlukYaz(admin, { tur, basarili, yontem = null, neden = null, adet = 1 }) {
  try {
    await admin.from('fsm_eposta_gunlugu').insert({ tur, basarili, yontem, neden: neden ? String(neden).slice(0, 400) : null, adet });
    if (Math.random() < 0.1) await admin.from('fsm_eposta_gunlugu').delete().lt('created_at', new Date(Date.now() - 90 * 864e5).toISOString());
  } catch { /* ek-27 çalışmamış olabilir */ }
}

/** POST { tur:'geri-bildirim', kategori, puan, mesaj, adimi_paylas, yanit_istiyor, arastirma_izni, gorseller:[{tip, veri(base64)}] } */
export async function geriBildirimGonder(event, g) {
  const t0 = Date.now();
  if (ayarEksikMi()) return yanit(503, { mesaj: 'Sunucu ayarı eksik.', kod: 'sunucu-ayar' });
  const admin = adminIstemci();
  const u = await kullanici(admin, event);
  if (!u) return yanit(401, { mesaj: 'Oturum gerekli.', kod: 'oturum' });

  const paylas = g.adimi_paylas === true;
  const gorseller = Array.isArray(g.gorseller) ? g.gorseller.slice(0, 4) : [];
  if (gorseller.length > 3) return yanit(400, { mesaj: 'En fazla 3 görsel eklenebilir.', kod: 'gorsel-sayi' });
  const yollar = [];
  try {
    for (const gr of gorseller) {
      const tip = String(gr?.tip || '');
      const imza = IMZA[tip];
      if (!imza) throw Object.assign(new Error('Yalnızca JPG, PNG veya WebP görsel eklenebilir.'), { kod: 'gorsel-tur' });
      const buf = Buffer.from(String(gr?.veri || ''), 'base64');
      if (!buf.length || buf.length > GORSEL_MAX) throw Object.assign(new Error('Görsel çok büyük (en fazla 1,5 MB; tarayıcı otomatik küçültür).'), { kod: 'gorsel-boyut' });
      if (!imza[0].every((b, i) => buf[i] === b)) throw Object.assign(new Error('Görsel dosyası bozuk ya da türü uyuşmuyor.'), { kod: 'gorsel-bozuk' });
      const yol = `${paylas ? u.id : 'anonim'}/${crypto.randomUUID()}.${imza[1]}`;
      const { error } = await admin.storage.from('feedback').upload(yol, buf, { contentType: tip, upsert: false });
      if (error) throw Object.assign(new Error('Görsel yüklenemedi.'), { kod: 'gorsel-yukleme' });
      yollar.push(yol);
    }
  } catch (h) {
    if (yollar.length) await admin.storage.from('feedback').remove(yollar);
    return yanit(400, { mesaj: h.message, kod: h.kod || 'gorsel' });
  }

  const { data: id, error } = await admin.rpc('fsm_gb_sunucu_ekle', {
    p_uid: u.id, p_kategori: String(g.kategori || 'oneri'), p_puan: Number(g.puan) || 0, p_mesaj: g.mesaj ? String(g.mesaj).slice(0, 2000) : null,
    p_adimi_paylas: paylas, p_yanit_istiyor: paylas && g.yanit_istiyor === true, p_arastirma: g.arastirma_izni === true, p_gorseller: yollar,
  });
  if (error) {
    if (yollar.length) await admin.storage.from('feedback').remove(yollar);
    const m = error.message || '';
    return yanit(400, { mesaj: /[ğüşöçıİ]/i.test(m) && m.length < 160 ? m : 'Geri bildirim kaydedilemedi.', kod: dbKod(m) });
  }
  // Kayıt güvende. E-posta en geç ~8 sn içinde denenir; olmazsa kayıt bekler (sonraki gönderimde / panelden yeniden).
  const eposta = await bekleyenleriGonder(admin, { bitis: t0 + 8200 }).catch((h) => { console.error('Geri bildirim e-postası:', h.message); return 'hata'; });
  return yanit(200, { ok: true, id, eposta });
}

/** Veritabanı hata metnini istemcide çevrilebilir bir koda eşler (metin Türkçe kalır, istemci koda göre çevirir). */
function dbKod(m) {
  if (/uygunsuz/i.test(m)) return 'uygunsuz';
  if (/en fazla 5 geri bildirim/i.test(m)) return 'gunluk-sinir';
  if (/en az 3 karakter/i.test(m)) return 'kisa';
  if (/2000 karakter/i.test(m)) return 'uzun';
  if (/puan/i.test(m)) return 'puan';
  if (/kategori/i.test(m)) return 'kategori';
  return 'kayit';
}

async function yoneticiMi(admin, event) {
  const u = await kullanici(admin, event);
  if (!u) return { durum: 401, mesaj: 'Oturum gerekli.' };
  const { data: p } = await admin.from('profiles').select('is_admin').eq('id', u.id).maybeSingle();
  if (!p?.is_admin) return { durum: 403, mesaj: 'Bu işlem için yetkin yok.' };
  return null;
}

/**
 * POST { tur:'gb-yeniden', id? } — yalnız yönetici: bekleyen / gönderilemeyen e-postaları yeniden dener.
 * id verilirse yalnız o kayıt; verilmezse hepsi (deneme sınırı yok sayılır, toplu özet).
 */
export async function geriBildirimYeniden(event, g = {}) {
  const t0 = Date.now();
  if (ayarEksikMi()) return yanit(503, { mesaj: 'Sunucu ayarı eksik.' });
  const admin = adminIstemci();
  const red = await yoneticiMi(admin, event);
  if (red) return yanit(red.durum, { mesaj: red.mesaj });
  const id = typeof g.id === 'string' && /^[0-9a-f-]{36}$/i.test(g.id) ? g.id : null;
  const ayrinti = {};
  const sonuc = await bekleyenleriGonder(admin, { zorla: true, id, bitis: t0 + 9000, ayrinti }).catch((h) => { console.error(h.message); return 'hata'; });
  return yanit(200, { ok: true, eposta: sonuc, neden: ayrinti.neden || null });
}

/**
 * POST { tur:'gb-durum' } — yalnız yönetici. "E-posta durumu" kutusu için:
 * hangi yöntem ayarlı (yalnız evet/hayır), alıcı adres, son başarılı gönderim, son hata, bekleyen/gönderilemeyen sayısı.
 * ŞİFRE / ANAHTAR / kullanıcı adı DÖNDÜRMEZ.
 */
export async function geriBildirimDurum(event) {
  if (ayarEksikMi()) return yanit(503, { mesaj: 'Sunucu ayarı eksik.' });
  const admin = adminIstemci();
  const red = await yoneticiMi(admin, event);
  if (red) return yanit(red.durum, { mesaj: red.mesaj });
  const yontemler = postaYontemleri();
  const sayi = async (durum) => {
    const { count } = await admin.from('fsm_geri_bildirim').select('id', { count: 'exact', head: true }).eq('eposta_durum', durum);
    return count || 0;
  };
  let sonBasari = null; let sonHata = null; let gunluk = false;
  try {
    const [b, h] = await Promise.all([
      admin.from('fsm_eposta_gunlugu').select('created_at,yontem,tur').eq('basarili', true).order('created_at', { ascending: false }).limit(1),
      admin.from('fsm_eposta_gunlugu').select('created_at,yontem,neden,tur').eq('basarili', false).order('created_at', { ascending: false }).limit(1),
    ]);
    if (!b.error && !h.error) {
      gunluk = true;
      sonBasari = b.data?.[0] || null;
      sonHata = h.data?.[0] || null;
    }
  } catch { /* ek-27 yok */ }
  if (!gunluk) {
    // ek-27 yoksa: e-postayla iletilmiş en son geri bildirimin zamanı (yaklaşık)
    try {
      const { data } = await admin.from('fsm_geri_bildirim').select('created_at').in('eposta_durum', ['gonderildi', 'ozette']).order('created_at', { ascending: false }).limit(1);
      if (data?.[0]) sonBasari = { created_at: data[0].created_at, yontem: null, yaklasik: true };
    } catch { /* yoksay */ }
  }
  const [bekleyen, gonderilemeyen] = await Promise.all([sayi('bekliyor'), sayi('gonderilemedi')]);
  return yanit(200, {
    ok: true,
    posta: postaYapilandirildiMi(),
    yontemler,
    alici: HEDEF(),
    alici_varsayilan: !String(process.env.FEEDBACK_NOTIFY_EMAIL || '').trim(),
    son_basari: sonBasari,
    son_hata: sonHata && (!sonBasari || sonHata.created_at > sonBasari.created_at) ? sonHata : null,
    gunluk,
    bekleyen,
    gonderilemeyen,
  });
}

/** POST { tur:'gb-test' } — yalnız yönetici: alıcı adrese GERÇEK bir test e-postası gönderir, sonucu sade Türkçe döndürür. */
export async function geriBildirimTest(event) {
  const t0 = Date.now();
  if (ayarEksikMi()) return yanit(503, { mesaj: 'Sunucu ayarı eksik.' });
  const admin = adminIstemci();
  const red = await yoneticiMi(admin, event);
  if (red) return yanit(red.durum, { mesaj: red.mesaj });
  const zaman = trSaat(new Date().toISOString());
  const html = sablon(`<p style="margin:0 0 12px;font-size:16px;font-weight:700;color:#1c2740">Test e-postası başarıyla ulaştı ✅</p>
<p style="margin:0 0 10px;line-height:1.6;color:#334061">Bu e-postayı görüyorsan geri bildirim formundan gönderilen mesajlar da bu adrese gelecek.</p>
<p style="margin:0;font-size:13px;color:#5d6a84">Gönderim zamanı (Türkiye saati): ${esc(zaman)}</p>`, `${site()}/yonetim?sekme=geri`);
  try {
    const yontem = await epostaGonder({
      to: HEDEF(),
      subject: '[FSMVÜ Sosyal Ağ] Test e-postası — e-posta ayarı çalışıyor',
      text: `Test e-postası başarıyla ulaştı.\nBu e-postayı görüyorsan geri bildirim formundan gönderilen mesajlar da bu adrese gelecek.\nZaman: ${zaman}`,
      html,
    }, { bitis: t0 + 9000 });
    await gunlukYaz(admin, { tur: 'test', basarili: true, yontem });
    // Ayar düzeldiyse bekleyen kayıtları da göndermeyi dene (süre kaldıysa)
    let bekleyen = 'yok';
    if (Date.now() - t0 < 5000) bekleyen = await bekleyenleriGonder(admin, { zorla: true, bitis: t0 + 9000 }).catch(() => 'hata');
    return yanit(200, { ok: true, yontem, alici: HEDEF(), sure_ms: Date.now() - t0, bekleyen });
  } catch (h) {
    const denemeler = h.denemeler || [{ yontem: null, neden: hataAcikla(h) }];
    await gunlukYaz(admin, { tur: 'test', basarili: false, yontem: denemeler[0]?.yontem || null, neden: denemeler.map((d) => d.neden).join(' | ') });
    return yanit(200, { ok: false, alici: HEDEF(), neden: denemeler[0]?.neden || hataAcikla(h), denemeler });
  }
}

function sablon(icerik, panel) {
  return `<div style="font-family:Segoe UI,Arial,sans-serif;max-width:640px;margin:auto;background:#ffffff">
<div style="background:#0f1b33;color:#f3d58a;padding:16px 20px;border-radius:14px 14px 0 0">
<div style="font-weight:800;letter-spacing:.04em;font-size:15px">FATİH SULTAN MEHMET VAKIF ÜNİVERSİTESİ</div>
<div style="font-size:12px;letter-spacing:.18em;color:#e9e2cf;margin-top:2px">FSMVÜ SOSYAL AĞ</div></div>
<div style="padding:20px;border:1px solid #e3e8f2;border-top:0;border-radius:0 0 14px 14px">${icerik}
${panel ? `<p style="margin:18px 0 0"><a href="${esc(panel)}" style="display:inline-block;background:#9d1c33;color:#fff;text-decoration:none;padding:10px 18px;border-radius:10px;font-weight:600">Yönetim panelinde aç</a></p>` : ''}
<p style="margin:18px 0 0;font-size:12px;color:#8a94aa">Bu e-posta kişisel bilgi içerebilir; başkalarıyla paylaşmayın. Anonim gönderilerde kimlik bilgisi hiç tutulmaz.</p></div></div>`;
}

const sinifYaz = (y) => {
  const s = String(y || '').trim();
  if (!s) return '';
  return /sınıf|hazırlık|lisans/i.test(s) ? s : `${s}. sınıf`;
};

/**
 * Bekleyen kayıtları e-postayla iletir: 1 kayıt → tekil, birden çok → toplu özet.
 * Dönüş: 'gonderildi' | 'bekliyor' | 'yok' | 'ayarsiz' | 'hata'   (ayrinti.neden: sade Türkçe hata nedeni)
 */
export async function bekleyenleriGonder(admin, { zorla = false, id = null, bitis = null, ayrinti = {} } = {}) {
  let q = admin.from('fsm_geri_bildirim')
    .select('id,created_at,kategori,puan,mesaj,adimi_paylas,user_id,ad,bolum,yanit_istiyor,arastirma_izni,gorseller,eposta_deneme')
    .in('eposta_durum', ['bekliyor', 'gonderilemedi']);
  if (id) q = q.eq('id', id);
  else if (!zorla) q = q.lt('eposta_deneme', 6);   // otomatik denemede sınır; yönetici "hepsini yeniden dene" sınırsız
  const { data: rows } = await q.order('created_at', { ascending: true }).limit(60);
  if (!rows?.length) return 'yok';
  // Posta ayarı yoksa: kayıt "gönderilemedi" kalır (panelde görünür), deneme sayılmaz; ayar yapılınca otomatik gider.
  if (!postaYapilandirildiMi()) {
    await isaretle(admin, rows, 'gonderilemedi', { say: false });
    ayrinti.neden = hataAcikla({ code: 'AYARSIZ' });
    await gunlukYaz(admin, { tur: 'geri-bildirim', basarili: false, neden: ayrinti.neden, adet: rows.length });
    return 'ayarsiz';
  }

  const saatOnce = new Date(Date.now() - 3600 * 1000).toISOString();
  const dun = new Date(Date.now() - 24 * 3600 * 1000).toISOString();
  const [{ count: saatlik }, { count: genel }] = await Promise.all([
    admin.from('fsm_geri_bildirim').select('id', { count: 'exact', head: true }).in('eposta_durum', ['gonderildi', 'ozette']).gte('created_at', saatOnce),
    admin.from('email_log').select('id', { count: 'exact', head: true }).gte('created_at', dun),
  ]);
  if ((genel || 0) >= GENEL_GUNLUK) { ayrinti.neden = 'Günlük e-posta sınırına ulaşıldı; yarın yeniden denenecek.'; return 'bekliyor'; }
  // Her geri bildirim HEMEN iletilir (birden çok bekleyen varsa tek e-postada toplanır).
  // Yalnız olağan dışı yoğunlukta (saatte 30+, ör. kötüye kullanım) bekletilir; sonraki gönderim ya da panel hepsini özetler.
  if (!zorla && (saatlik || 0) >= SAATLIK_SINIR) { ayrinti.neden = 'Bu saat çok fazla geri bildirim geldi; sonraki gönderimde toplu özet olarak iletilecek.'; return 'bekliyor'; }

  // Adını paylaşanlar için sınıf bilgisi (profilden; anonimde user_id zaten YOK)
  const kimlikler = [...new Set(rows.filter((r) => r.adimi_paylas && r.user_id).map((r) => r.user_id))];
  const profil = {};
  if (kimlikler.length) {
    try {
      const { data } = await admin.from('profiles').select('id,name,department,faculty,year').in('id', kimlikler);
      (data || []).forEach((p) => { profil[p.id] = p; });
    } catch { /* yoksay */ }
  }

  const liste = await Promise.all(rows.map(async (r) => {
    let linkler = [];
    if (r.gorseller?.length) {
      try {
        const { data } = await admin.storage.from('feedback').createSignedUrls(r.gorseller, 7 * 24 * 3600);
        linkler = (data || []).map((d) => d.signedUrl).filter(Boolean);
      } catch { /* bağlantı üretilemezse panelden bakılır */ }
    }
    return { ...r, linkler, p: r.adimi_paylas ? profil[r.user_id] || null : null };
  }));
  const panel = `${site()}/yonetim?sekme=geri`;
  const tekil = liste.length === 1;
  const kat = (r) => KATEGORI[r.kategori] || r.kategori;
  const konu = tekil
    ? `[FSMVÜ Sosyal Ağ] Yeni geri bildirim — ${kat(liste[0])} — ${liste[0].puan}/5`
    : `[FSMVÜ Sosyal Ağ] ${liste.length} yeni geri bildirim (toplu özet)`;

  const kimBilgi = (r) => {
    if (!r.adimi_paylas) return { ad: 'Anonim', ayrinti: 'Öğrenci adını gizledi; kimlik bilgisi tutulmadı.' };
    const ad = r.ad || r.p?.name || 'Öğrenci';
    const parca = [r.p?.department, r.p?.faculty, sinifYaz(r.p?.year)].filter(Boolean);
    const detay = parca.length ? parca.join(' · ') : (r.bolum || 'Bölüm bilgisi profilde yok');
    return { ad, ayrinti: detay };
  };
  const satir = (k, v) => `<tr><td style="padding:5px 12px 5px 0;color:#5d6a84;white-space:nowrap;vertical-align:top;font-size:13px">${k}</td><td style="padding:5px 0;color:#1c2740;font-size:14px">${v}</td></tr>`;
  const blok = (r) => {
    const k = kimBilgi(r);
    return `<div style="border:1px solid #e3e8f2;border-radius:12px;padding:16px;margin:0 0 14px">
<p style="margin:0 0 10px;font-size:16px;color:#1c2740"><b>${esc(k.ad)}</b> ${r.adimi_paylas ? 'şu yorumu yaptı:' : 'bir öğrenci şu yorumu yaptı:'}</p>
<blockquote style="margin:0 0 12px;padding:12px 14px;background:#f6f3ea;border-left:4px solid #c9a24a;border-radius:8px;white-space:pre-wrap;line-height:1.6;color:#1c2740;font-size:15px">${esc(r.mesaj || '(Yorum yazılmadı, yalnızca puan verdi.)')}</blockquote>
<table style="border-collapse:collapse">
${satir('Kim', `${esc(k.ad)}${r.adimi_paylas ? '' : ' (adını paylaşmadı)'}`)}
${satir(r.adimi_paylas ? 'Bölüm / sınıf' : 'Not', esc(k.ayrinti))}
${satir('Kategori', esc(kat(r)))}
${satir('Puan', `<span style="color:#b8860b">${yildiz(r.puan)}</span> ${r.puan}/5`)}
${satir('Tarih', `${esc(trSaat(r.created_at))} (Türkiye saati)`)}
${r.adimi_paylas ? satir('Yanıt', r.yanit_istiyor ? 'Yanıt bekliyor (panelden yanıtlarsan uygulama içi bildirim gider)' : 'Yanıt istemedi') : ''}
${satir('Araştırma izni', r.arastirma_izni ? 'Var (anonim olarak kullanılabilir)' : 'Yok')}
${r.linkler.length ? satir('Görseller', `${r.linkler.map((l, i) => `<a href="${esc(l)}">Görsel ${i + 1}</a>`).join(' · ')} <span style="color:#8a94aa;font-size:12px">(bağlantılar 7 gün geçerli)</span>`) : ''}
</table></div>`;
  };
  const html = sablon(`<p style="margin:0 0 14px;font-size:15px;color:#334061">${tekil ? 'Geri bildirim formundan yeni bir mesaj geldi.' : `Geri bildirim formundan <b>${liste.length}</b> yeni mesaj geldi (yoğunluk nedeniyle tek e-postada toplandı).`}</p>${liste.map(blok).join('')}`, panel);
  const text = liste.map((r) => {
    const k = kimBilgi(r);
    return [
      `${k.ad} ${r.adimi_paylas ? 'şu yorumu yaptı:' : '(anonim) bir öğrenci şu yorumu yaptı:'}`,
      `"${r.mesaj || '(Yorum yazılmadı, yalnızca puan verdi.)'}"`,
      `Kim: ${k.ad} — ${k.ayrinti}`,
      `Kategori: ${kat(r)} · Puan: ${r.puan}/5`,
      `Tarih: ${trSaat(r.created_at)} (Türkiye saati)`,
      r.adimi_paylas ? `Yanıt: ${r.yanit_istiyor ? 'istiyor' : 'istemedi'}` : '',
      `Araştırma izni: ${r.arastirma_izni ? 'var' : 'yok'}`,
      ...r.linkler.map((l, i) => `Görsel ${i + 1} (7 gün): ${l}`),
    ].filter(Boolean).join('\n');
  }).join('\n\n---\n\n') + `\n\nYönetim paneli: ${panel}`;

  let yontem;
  try {
    yontem = await epostaGonder({ to: HEDEF(), subject: konu, text, html }, { bitis });
  } catch (h) {
    const neden = (h.denemeler || []).map((d) => d.neden).join(' | ') || hataAcikla(h);
    ayrinti.neden = neden;
    // Süre dolduysa (hiç deneme yapılamadıysa) "bekliyor" kalır; gerçek hatada "gönderilemedi" + deneme sayılır
    const sureDoldu = h.sureDoldu === true;   // hiç deneme yapılamadan süre bitti
    await isaretle(admin, rows, sureDoldu ? 'bekliyor' : 'gonderilemedi');
    await gunlukYaz(admin, { tur: 'geri-bildirim', basarili: false, yontem: h.denemeler?.[0]?.yontem || null, neden, adet: rows.length });
    throw h;
  }
  await isaretle(admin, rows, tekil ? 'gonderildi' : 'ozette');
  await admin.from('email_log').insert({ user_id: null });
  await gunlukYaz(admin, { tur: 'geri-bildirim', basarili: true, yontem, adet: rows.length });
  return 'gonderildi';
}

async function isaretle(admin, rows, durum, { say = true } = {}) {
  await Promise.all(rows.map((r) => admin.from('fsm_geri_bildirim')
    .update({ eposta_durum: durum, eposta_deneme: (r.eposta_deneme || 0) + (durum === 'gonderilemedi' && say ? 1 : 0) })
    .eq('id', r.id)));
}
