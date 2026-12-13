// Uçtan uca: geri bildirim formu isteği → (sahte) veritabanı → GERÇEK e-posta fonksiyonu kodu → (sahte) SMTP sunucusu
// Çalıştırma (frontend klasöründe):  node --import ./scripts/eposta-testi/register.mjs scripts/eposta-testi/run.mjs
// Gerçek Gmail'e / Supabase'e BAĞLANMAZ; .env OKUNMAZ. Port 2526 boş olmalı.
import net from 'node:net';
import { fileURLToPath, pathToFileURL } from 'node:url';
const FN = process.argv[2] || fileURLToPath(new URL('../../netlify/functions', import.meta.url));
const { db } = await import('./fake-supabase.mjs');
const mail = []; let mode = 'ok';
const srv = net.createServer((s) => {
  if (mode === 'hang') return; // hiç selam vermez → zaman aşımı
  let buf = '', data = false, cur = { rcpt: [] };
  const w = (l) => s.write(l + '\r\n');
  w('220 sahte-smtp hazir');
  s.on('data', (d) => {
    buf += d.toString('latin1');
    let i;
    while ((i = buf.indexOf('\r\n')) >= 0) {
      const line = buf.slice(0, i); buf = buf.slice(i + 2);
      if (data) { if (line === '.') { data = false; mail.push(cur); cur = { rcpt: [] }; w('250 kabul'); } else cur.raw = (cur.raw || '') + line + '\n'; continue; }
      const c = line.toUpperCase();
      if (c.startsWith('EHLO') || c.startsWith('HELO')) { s.write('250-sahte\r\n250-AUTH PLAIN LOGIN\r\n250 OK\r\n'); }
      else if (c.startsWith('AUTH PLAIN')) { const cred = Buffer.from(line.slice(11), 'base64').toString().split('\0'); cur.auth = cred; w(mode === 'authfail' || cred[2] !== 'dogrusifre' ? '535 5.7.8 Username and Password not accepted' : '235 ok'); }
      else if (c.startsWith('MAIL FROM')) { cur.from = line; w('250 ok'); }
      else if (c.startsWith('RCPT TO')) { cur.rcpt.push(line); w('250 ok'); }
      else if (c === 'DATA') { data = true; w('354 devam'); }
      else if (c === 'QUIT') { w('221 bye'); s.end(); }
      else w('250 ok');
    }
  });
  s.on('error', () => {});
});
await new Promise((r) => srv.listen(2526, '127.0.0.1', r));

Object.assign(process.env, { SUPABASE_URL: 'https://sahte.supabase.co', SUPABASE_ANON_KEY: 'anon', SUPABASE_SERVICE_ROLE_KEY: 'svc', OTP_SECRET: 'x'.repeat(40),
  SMTP_HOST: '127.0.0.1', SMTP_PORT: '2526', SMTP_USER: 'bot@okul.test', SMTP_PASS: 'dogrusifre', URL: 'https://site.test' });
delete process.env.MAIL_USER; delete process.env.MAIL_PASS; delete process.env.RESEND_API_KEY; delete process.env.FEEDBACK_NOTIFY_EMAIL;
const { handler } = await import(pathToFileURL(FN + '/eposta-bildirim.mjs').href);

db.users = { tokOgr: 'u-ogr', tokAdm: 'u-adm' };
db.tables.profiles.push({ id: 'u-ogr', name: 'Ayşe Çağlar Öztürk', department: 'Bilgisayar Programcılığı', faculty: 'Meslek Yüksekokulu', year: '2. Sınıf', is_admin: false },
  { id: 'u-adm', name: 'Yönetici', is_admin: true });
const call = async (tok, body) => { const r = await handler({ httpMethod: 'POST', headers: { authorization: `Bearer ${tok}` }, body: JSON.stringify(body) }); return { s: r.statusCode, j: JSON.parse(r.body) }; };
const fb = (o = {}) => ({ tur: 'geri-bildirim', kategori: 'oneri', puan: 4, mesaj: 'Şöyle güzel bir öneri: ğüşıöç İĞÜŞÖÇ — mesajlaşmaya çıkartma eklensin!', adimi_paylas: false, yanit_istiyor: false, arastirma_izni: true, gorseller: [], ...o });
const decQP = (s) => s.replace(/=\r?\n/g, '').replace(/(=[0-9A-F]{2})+/g, (m) => Buffer.from(m.split('=').slice(1).map((h) => parseInt(h, 16))).toString('utf8'));
const subj = (raw) => { const m = /^Subject: (.*(?:\n[ \t].*)*)/m.exec(raw); if (!m) return ''; return m[1].replace(/\?=\s+=\?/g, '?==?').replace(/\n[ \t]/g, '').replace(/=\?UTF-8\?Q\?(.*?)\?=/gi, (_, q) => decQP(q.replace(/_/g, ' '))).replace(/=\?UTF-8\?B\?(.*?)\?=/gi, (_, b) => Buffer.from(b, 'base64').toString()); };
const body = (raw) => { const parts = raw.split(/\n--/); return parts.map((p) => (/base64/i.test(p.split('\n\n')[0]) ? Buffer.from(p.split('\n\n').slice(1).join(''), 'base64').toString('utf8') : decQP(p))).join('\n'); };
let ok = 0, fail = 0;
const check = (ad, kosul, ek = '') => { if (kosul) { ok++; console.log('  ✓', ad); } else { fail++; console.log('  ✗', ad, ek); } };
const png = Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a, 1, 2, 3]).toString('base64');

console.log('1) Anonim + görsel + Türkçe karakter');
let r = await call('tokOgr', fb({ gorseller: [{ tip: 'image/png', veri: png }] }));
check('200 + ok + eposta=gonderildi', r.s === 200 && r.j.ok && r.j.eposta === 'gonderildi', JSON.stringify(r.j));
let m = mail.at(-1); let b = body(m.raw);
check('alıcı infsmvu@gmail.com', m.rcpt.join().includes('infsmvu@gmail.com'));
check('konu biçimi', subj(m.raw) === '[FSMVÜ Sosyal Ağ] Yeni geri bildirim — Öneri — 4/5', subj(m.raw));
check('gövde tam metin (Türkçe karakter bozulmadan)', b.includes('ğüşıöç İĞÜŞÖÇ'));
check('Anonim yazıyor', b.includes('Anonim'));
check('kimlik YOK (ad/bölüm/sınıf)', !b.includes('Ayşe') && !b.includes('Programcılığı') && !b.includes('2. Sınıf'));
check('görsel bağlantısı (anonim/ yolu)', /storage\/v1\/sign\/feedback\/anonim\//.test(b));
check('Türkiye saati', b.includes('Türkiye saati'));
check('panel bağlantısı', b.includes('https://site.test/yonetim?sekme=geri'));
check('kayıt gonderildi + depoda anonim/ yolu', db.tables.fsm_geri_bildirim[0].eposta_durum === 'gonderildi' && Object.keys(db.storage)[0].startsWith('anonim/'));
check('günlükte başarı (smtp)', db.tables.fsm_eposta_gunlugu.at(-1)?.basarili === true && db.tables.fsm_eposta_gunlugu.at(-1)?.yontem === 'smtp');

console.log('2) Adı paylaşılan');
r = await call('tokOgr', fb({ adimi_paylas: true, yanit_istiyor: true, puan: 5, kategori: 'tesekkur', mesaj: 'Çok teşekkürler, harika olmuş!' }));
m = mail.at(-1); b = body(m.raw);
check('konu', subj(m.raw) === '[FSMVÜ Sosyal Ağ] Yeni geri bildirim — Teşekkür — 5/5', subj(m.raw));
check('ad soyad + "şu yorumu yaptı"', b.includes('Ayşe Çağlar Öztürk') && b.includes('şu yorumu yaptı'));
check('bölüm · fakülte · sınıf', b.includes('Bilgisayar Programcılığı · Meslek Yüksekokulu · 2. Sınıf'));
check('yanıt bekliyor', b.includes('Yanıt bekliyor'));

console.log('3) SMTP kimlik hatası → kayıt kaybolmaz, öğrenciye hata yok');
mode = 'authfail';
r = await call('tokOgr', fb({ mesaj: 'Hata sırasında gelen mesaj' }));
check('200 ok (öğrenciye hata yok)', r.s === 200 && r.j.ok === true, JSON.stringify(r.j));
let row = db.tables.fsm_geri_bildirim.at(-1);
check('kayıt gonderilemedi, deneme=1', row.eposta_durum === 'gonderilemedi' && row.eposta_deneme === 1, JSON.stringify(row));
check('günlükte sade Türkçe neden', /kullanıcı adı\/şifreyi kabul etmedi/.test(db.tables.fsm_eposta_gunlugu.at(-1).neden || ''));
let d = await call('tokAdm', { tur: 'gb-durum' });
check('durum: gonderilemeyen=1, son_hata dolu, sır yok', d.j.gonderilemeyen === 1 && d.j.son_hata && !JSON.stringify(d.j).includes('dogrusifre') && d.j.yontemler.smtp === true && d.j.alici === 'infsmvu@gmail.com', JSON.stringify(d.j));
let tst = await call('tokAdm', { tur: 'gb-test' });
check('test e-postası başarısız → sade neden', tst.j.ok === false && /SMTP sunucusu/.test(tst.j.neden), JSON.stringify(tst.j));
check('öğrenci durum/test çağıramaz', (await call('tokOgr', { tur: 'gb-durum' })).s === 403 && (await call('tokOgr', { tur: 'gb-test' })).s === 403);

console.log('4) Ayar düzeldi → sonraki geri bildirimde OTOMATİK yeniden deneme (toplu özet)');
mode = 'ok';
const n0 = mail.length;
r = await call('tokOgr', fb({ mesaj: 'Düzeldikten sonra gelen mesaj', puan: 3 }));
m = mail.at(-1); b = body(m.raw);
check('tek e-posta, 2 kayıt özet', mail.length === n0 + 1 && /2 yeni geri bildirim/.test(subj(m.raw)), subj(m.raw));
check('eski kayıt da içinde', b.includes('Hata sırasında gelen mesaj') && b.includes('Düzeldikten sonra gelen mesaj'));
check('ikisi de ozette', db.tables.fsm_geri_bildirim.slice(-2).every((x) => x.eposta_durum === 'ozette'));

console.log('5) Yönetici: test e-postası + tek kayıt yeniden gönder');
tst = await call('tokAdm', { tur: 'gb-test' });
check('test ok', tst.j.ok === true && tst.j.yontem === 'smtp' && /Test e-postası/.test(subj(mail.at(-1).raw)), JSON.stringify(tst.j));
mode = 'authfail'; await call('tokOgr', fb({ mesaj: 'Tekil yeniden gönderilecek' })); mode = 'ok';
row = db.tables.fsm_geri_bildirim.at(-1);
const y = await call('tokAdm', { tur: 'gb-yeniden', id: row.id });
check('gb-yeniden id → gonderildi', y.j.eposta === 'gonderildi' && row.eposta_durum === 'gonderildi', JSON.stringify(y.j));
d = await call('tokAdm', { tur: 'gb-durum' });
check('durum: son_basari dolu, son_hata yok (başarı daha yeni)', d.j.son_basari && !d.j.son_hata && d.j.gonderilemeyen === 0, JSON.stringify(d.j));

console.log('6) Ayar YOK');
const keep = { h: process.env.SMTP_HOST }; delete process.env.SMTP_HOST;
r = await call('tokOgr', fb({ mesaj: 'Ayar yokken gelen' }));
row = db.tables.fsm_geri_bildirim.at(-1);
check('öğrenciye ok, eposta=ayarsiz', r.j.ok && r.j.eposta === 'ayarsiz');
check('kayıt gonderilemedi, deneme sayılmadı', row.eposta_durum === 'gonderilemedi' && row.eposta_deneme === 0);
tst = await call('tokAdm', { tur: 'gb-test' });
check('test: MAIL_USER/MAIL_PASS tanımlı değil açıklaması', tst.j.ok === false && /MAIL_USER \/ MAIL_PASS tanımlı değil/.test(tst.j.neden) && /netlify dev/.test(tst.j.neden), tst.j.neden);
process.env.SMTP_HOST = keep.h;
await call('tokAdm', { tur: 'gb-yeniden' });
check('yönetici "hepsini yeniden dene" → gönderildi', row.eposta_durum === 'gonderildi' || row.eposta_durum === 'ozette');

console.log('7) Zaman aşımı (sunucu cevap vermiyor) → istek 10 sn sınırını aşmaz, kayıt kaybolmaz');
mode = 'hang';
const t0 = Date.now();
r = await call('tokOgr', fb({ mesaj: 'Sunucu donukken gelen' }));
const sure = Date.now() - t0;
row = db.tables.fsm_geri_bildirim.at(-1);
check(`süre < 9.5 sn (${(sure / 1000).toFixed(1)} sn)`, sure < 9500);
check('öğrenciye ok', r.j.ok === true);
check('kayıt bekliyor/gonderilemedi (kaybolmadı)', ['bekliyor', 'gonderilemedi'].includes(row.eposta_durum), row.eposta_durum);
check('neden: bağlantı/zaman aşımı', /bağlanılamadı|zaman aşımı/.test(db.tables.fsm_eposta_gunlugu.at(-1).neden || ''), db.tables.fsm_eposta_gunlugu.at(-1).neden);
mode = 'ok';

console.log('8) Doğrulama hataları (kod ile)');
r = await call('tokOgr', fb({ mesaj: 'küfür içeren mesaj' }));
check('uygunsuz → 400 kod=uygunsuz', r.s === 400 && r.j.kod === 'uygunsuz');
r = await call('tokOgr', fb({ gorseller: [{ tip: 'image/gif', veri: png }] }));
check('gif → 400 kod=gorsel-tur', r.s === 400 && r.j.kod === 'gorsel-tur');
r = await call('yok', fb());
check('oturumsuz → 401', r.s === 401);

console.log('9) ek-27 çalışmamışsa durum yine çalışır');
db.noGunluk = true;
d = await call('tokAdm', { tur: 'gb-durum' });
check('gunluk=false, son_basari yaklaşık', d.j.ok && d.j.gunluk === false && d.j.son_basari?.yaklasik === true, JSON.stringify(d.j));
db.noGunluk = false;

console.log('10) Gmail: uygulama şifresindeki boşluklar silinir, gönderen = hesap');
delete process.env.SMTP_HOST;
process.env.MAIL_USER = '  infsmvu@gmail.com ';
process.env.MAIL_PASS = 'abcd efgh ijkl mnop';
const nm = (await import('nodemailer')).default;
const orig = nm.createTransport; let opts, from;
nm.createTransport = (o) => { opts = o; return { sendMail: async (msg) => { from = msg.from; } }; };
tst = await call('tokAdm', { tur: 'gb-test' });
nm.createTransport = orig;
check('service=gmail', opts?.service === 'gmail');
check('şifre boşluksuz', opts?.auth?.pass === 'abcdefghijklmnop');
check('kullanıcı kırpılmış', opts?.auth?.user === 'infsmvu@gmail.com');
check('from = hesap', from?.address === 'infsmvu@gmail.com' && from?.name === 'FSMVÜ Sosyal Ağ');
check('zaman aşımları ayarlı', opts?.connectionTimeout > 0 && opts?.socketTimeout > 0);
check('yanıtta gmail', tst.j.ok && tst.j.yontem === 'gmail');
process.env.MAIL_PASS = 'yanlis sifre';
nm.createTransport = () => ({ sendMail: async () => { const e = new Error('Invalid login: 535-5.7.8 Username and Password not accepted'); e.code = 'EAUTH'; e.responseCode = 535; throw e; } });
tst = await call('tokAdm', { tur: 'gb-test' });
nm.createTransport = orig;
check('Gmail kimlik hatası → "uygulama şifresi hatalı veya 2 adımlı doğrulama kapalı"', /uygulama şifresi hatalı veya hesapta 2 adımlı doğrulama kapalı/.test(tst.j.neden), tst.j.neden);
check('yanıtta şifre YOK', !JSON.stringify(tst.j).includes('yanlis') && !JSON.stringify(tst.j).includes('yanlissifre'));

console.log(`\nSONUÇ: ${ok} geçti, ${fail} kaldı`);
srv.close();
process.exit(fail ? 1 : 0);
