import crypto from 'node:crypto';
import webpush from 'web-push';
import { yanit } from './_otp-ortak.mjs';
import { adminIstemci, ayarEksikMi } from './_supabase.mjs';

// Veritabanındaki bildirim tetikleyicisi çağırır (x-push-secret ile korunur).
export const handler = async (event) => {
  if (event.httpMethod !== 'POST') return yanit(405, { mesaj: 'Yalnızca POST.' });

  const { VAPID_PUBLIC_KEY, VAPID_PRIVATE_KEY, PUSH_SECRET } = process.env;
  // Web push için VAPID anahtarları gerekir; mobil (Expo) bildirimi için gerekmez.
  const webAcik = !!(VAPID_PUBLIC_KEY && VAPID_PRIVATE_KEY);
  if (!PUSH_SECRET || ayarEksikMi()) return yanit(503, { mesaj: 'Ayar eksik.' });

  const gelen = Buffer.from(String(event.headers['x-push-secret'] || ''));
  const beklenen = Buffer.from(PUSH_SECRET);
  if (gelen.length !== beklenen.length || !crypto.timingSafeEqual(gelen, beklenen)) return yanit(401, { mesaj: 'Yetkisiz.' });

  let g;
  try { g = JSON.parse(event.body || '{}'); } catch { return yanit(400, { mesaj: 'İstek hatalı.' }); }
  if (!g.user_id) return yanit(400, { mesaj: 'user_id gerekli.' });

  if (webAcik) webpush.setVapidDetails(process.env.VAPID_SUBJECT || 'mailto:admin@fsm.edu.tr', VAPID_PUBLIC_KEY, VAPID_PRIVATE_KEY);

  const admin = adminIstemci();
  const { data: abonelikler } = webAcik ? await admin.from('push_subscriptions').select('id,endpoint,p256dh,auth').eq('user_id', g.user_id) : { data: [] };
  const yuk = JSON.stringify({
    title: String(g.title || 'FSMVÜ Sosyal Ağ').slice(0, 120),
    body: String(g.body || '').slice(0, 160),
    link: String(g.link || '/').startsWith('/') ? g.link : '/',
  });

  let gonderilen = 0;
  await Promise.all((abonelikler || []).map(async (a) => {
    try {
      await webpush.sendNotification({ endpoint: a.endpoint, keys: { p256dh: a.p256dh, auth: a.auth } }, yuk, { TTL: 86400 });
      gonderilen += 1;
    } catch (h) {
      if (h.statusCode === 404 || h.statusCode === 410) await admin.from('push_subscriptions').delete().eq('id', a.id);
      else console.error('Push gönderilemedi:', h.statusCode, h.message);
    }
  }));
  gonderilen += await mobilGonder(admin, g);
  return yanit(200, { gonderilen });
};

/**
 * Mobil uygulama (iOS/Android): Expo Push Service. Jetonlar device_push_tokens tablosundadır (ek-35).
 * Geçersiz (DeviceNotRegistered) jetonlar silinir. Tablo yoksa sessizce atlanır; web bildirimi etkilenmez.
 */
async function mobilGonder(admin, g) {
  try {
    const { data: jetonlar, error } = await admin.from('device_push_tokens').select('id,token').eq('user_id', g.user_id);
    if (error || !jetonlar?.length) return 0;
    const link = String(g.link || '/').startsWith('/') ? g.link : '/';
    const iletiler = jetonlar.map((j) => ({
      to: j.token,
      title: String(g.title || 'FSMVÜ Sosyal Ağ').slice(0, 120),
      body: String(g.body || '').slice(0, 160),
      data: { link },
      sound: 'default',
      channelId: 'default',
      priority: 'high',
    }));
    const basliklar = { 'Content-Type': 'application/json', Accept: 'application/json' };
    if (process.env.EXPO_ACCESS_TOKEN) basliklar.Authorization = `Bearer ${process.env.EXPO_ACCESS_TOKEN}`;
    const r = await fetch('https://exp.host/--/api/v2/push/send', { method: 'POST', headers: basliklar, body: JSON.stringify(iletiler) });
    if (!r.ok) { console.error('Expo push hatası:', r.status); return 0; }
    const { data: biletler } = await r.json();
    let ok = 0;
    const sil = [];
    (biletler || []).forEach((b, i) => {
      if (b.status === 'ok') ok += 1;
      else if (b.details?.error === 'DeviceNotRegistered') sil.push(jetonlar[i].id);
      else console.error('Expo push bileti:', b.message);
    });
    if (sil.length) await admin.from('device_push_tokens').delete().in('id', sil);
    return ok;
  } catch (h) {
    console.error('Mobil push gönderilemedi:', h.message);
    return 0;
  }
}
