import crypto from 'node:crypto';
import { yanit } from './_otp-ortak.mjs';
import { adminIstemci, ayarEksikMi } from './_supabase.mjs';
import { epostaGonder, postaYapilandirildiMi, markaSablonu, metin, dilSec } from './_posta.mjs';
import { bildirimCevir } from './_bildirim-metin.mjs';
import { geriBildirimGonder, geriBildirimYeniden, geriBildirimDurum, geriBildirimTest } from './_geri-bildirim.mjs';

// 1) Veritabanı tetikleyicisi çağırır (x-push-secret ile korunur). Önemli bildirimleri Gmail'e de iletir.
// 2) Geri bildirim 2.0 (öğrenci oturumuyla): { tur: 'geri-bildirim' }; yönetici: "yeniden dene" { tur: 'gb-yeniden' },
//    "E-posta durumu" { tur: 'gb-durum' }, "Test e-postası gönder" { tur: 'gb-test' }
//    Ayrıntı: _geri-bildirim.mjs
const KULLANICI_GUNLUK = 6;   // kişi başına günlük en fazla e-posta
const GENEL_GUNLUK = 350;     // Gmail 500/gün sınırı; OTP kodlarına pay bırakılır

const esc = (t) => String(t || '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));

export const handler = async (event) => {
  if (event.httpMethod !== 'POST') return yanit(405, { mesaj: 'Yalnızca POST.' });
  if ((event.body || '').length > 5_500_000) return yanit(413, { mesaj: 'İstek çok büyük.' });
  let g0 = null;
  try { g0 = JSON.parse(event.body || '{}'); } catch { /* aşağıda ele alınır */ }
  if (g0?.tur === 'geri-bildirim') return geriBildirimGonder(event, g0);
  if (g0?.tur === 'gb-yeniden') return geriBildirimYeniden(event, g0);
  if (g0?.tur === 'gb-durum') return geriBildirimDurum(event);
  if (g0?.tur === 'gb-test') return geriBildirimTest(event);
  const { PUSH_SECRET } = process.env;
  if (!PUSH_SECRET || ayarEksikMi() || !postaYapilandirildiMi()) return yanit(503, { mesaj: 'Ayar eksik.' });

  const gelen = Buffer.from(String(event.headers['x-push-secret'] || ''));
  const beklenen = Buffer.from(PUSH_SECRET);
  if (gelen.length !== beklenen.length || !crypto.timingSafeEqual(gelen, beklenen)) return yanit(401, { mesaj: 'Yetkisiz.' });

  let g;
  try { g = JSON.parse(event.body || '{}'); } catch { return yanit(400, { mesaj: 'İstek hatalı.' }); }
  if (!g.user_id) return yanit(400, { mesaj: 'user_id gerekli.' });

  const admin = adminIstemci();
  const { data: tercih } = await admin.from('notification_prefs').select('email_on').eq('user_id', g.user_id).maybeSingle();
  // Alıcının arayüz dili (ek-21 profiles.fsm_tercihler.dil); yoksa Türkçe
  let dil = 'tr';
  try {
    const { data: pr } = await admin.from('profiles').select('fsm_tercihler').eq('id', g.user_id).maybeSingle();
    dil = dilSec(pr?.fsm_tercihler?.dil);
  } catch { /* ek-21 yoksa Türkçe */ }
  if (tercih && tercih.email_on === false) return yanit(200, { gonderildi: false, neden: 'tercih' });

  const dun = new Date(Date.now() - 24 * 3600 * 1000).toISOString();
  const [{ count: kisi }, { count: genel }] = await Promise.all([
    admin.from('email_log').select('id', { count: 'exact', head: true }).eq('user_id', g.user_id).gte('created_at', dun),
    admin.from('email_log').select('id', { count: 'exact', head: true }).gte('created_at', dun),
  ]);
  if ((kisi || 0) >= KULLANICI_GUNLUK || (genel || 0) >= GENEL_GUNLUK) return yanit(200, { gonderildi: false, neden: 'limit' });

  const { data: u, error } = await admin.auth.admin.getUserById(g.user_id);
  const adres = u?.user?.email;
  if (error || !adres) return yanit(200, { gonderildi: false, neden: 'adres' });

  const site = process.env.URL || process.env.SITE_URL || 'https://infsmvu-proje.netlify.app';
  const link = String(g.link || '/').startsWith('/') ? site + g.link : site;
  const baslik = bildirimCevir(String(g.title || metin(dil, 'yeni')).slice(0, 140), dil);
  const govde = bildirimCevir(String(g.body || '').slice(0, 400), dil);
  const html = markaSablonu(`<h2 style="margin:0 0 10px;font-size:18px">${esc(baslik)}</h2>
${govde ? `<p style="margin:0 0 18px;line-height:1.55;color:#44506b">${esc(govde)}</p>` : ''}
<a href="${esc(link)}" style="display:inline-block;background:#9d1c33;color:#fff;text-decoration:none;padding:10px 18px;border-radius:10px;font-weight:600">${metin(dil, 'ac')}</a>
<p style="margin:22px 0 0;font-size:12px;color:#8a94aa">${metin(dil, 'kapat')}</p>`, dil);

  try {
    await epostaGonder({ to: adres, subject: baslik, text: `${baslik}\n\n${govde}\n\n${link}`, html });
  } catch (h) {
    console.error('E-posta bildirimi gönderilemedi:', h.message);
    return yanit(200, { gonderildi: false, neden: 'gonderim' });
  }
  await admin.from('email_log').insert({ user_id: g.user_id });
  return yanit(200, { gonderildi: true });
};
