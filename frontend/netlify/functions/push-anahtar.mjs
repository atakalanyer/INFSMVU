import { yanit } from './_otp-ortak.mjs';

// Tarayıcının bildirim aboneliği için gereken herkese açık (public) VAPID anahtarını verir.
export const handler = async () => {
  const key = process.env.VAPID_PUBLIC_KEY;
  if (!key || !process.env.VAPID_PRIVATE_KEY) return yanit(503, { mesaj: 'Anlık bildirim henüz ayarlanmadı.' });
  return yanit(200, { key });
};
