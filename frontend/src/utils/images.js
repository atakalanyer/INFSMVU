import { supabase, publicUrl, errText } from '../lib/supabase';

import { t as tt } from '../i18n';
const ALLOWED = ['image/jpeg', 'image/png', 'image/webp'];

/** Görseli tarayıcıda küçültüp JPEG'e çevirir (hızlı yükleme + depolama tasarrufu). */
export async function resizeImage(file, { maxSide = 1600, quality = 0.85 } = {}) {
  if (!ALLOWED.includes(file.type)) throw new Error(tt('img.onlyTypes'));
  if (file.size > 15 * 1024 * 1024) throw new Error(tt('img.tooBig'));
  const bitmap = await createImageBitmap(file, { imageOrientation: 'from-image' }).catch(() => null); // EXIF yönü uygulanır (PC/telefon aynı)
  if (!bitmap) throw new Error(tt('img.readFailed'));
  const scale = Math.min(1, maxSide / Math.max(bitmap.width, bitmap.height));
  const canvas = document.createElement('canvas');
  canvas.width = Math.round(bitmap.width * scale);
  canvas.height = Math.round(bitmap.height * scale);
  const ctx = canvas.getContext('2d');
  ctx.fillStyle = '#fff';
  ctx.fillRect(0, 0, canvas.width, canvas.height);
  ctx.drawImage(bitmap, 0, 0, canvas.width, canvas.height);
  const blob = await new Promise((res) => canvas.toBlob(res, 'image/jpeg', quality));
  if (!blob) throw new Error(tt('img.processFailed'));
  return blob;
}

const SIZES = { avatars: 512, covers: 1600, media: 1400 };

/** Seçilen dosyanın türünü/boyutunu denetler (kırpma penceresi açılmadan önce). */
export function checkImageFile(file) {
  if (!file) throw new Error(tt('img.noFile'));
  if (!ALLOWED.includes(file.type)) throw new Error(tt('img.onlyTypes'));
  if (file.size > 15 * 1024 * 1024) throw new Error(tt('img.tooBig'));
}

/** Hazır (kırpılmış) JPEG blob'unu yükler; herkese açık adresi döner. */
export async function uploadBlob(blob, bucket, userId) {
  const path = `${userId}/${Date.now()}-${Math.random().toString(36).slice(2, 8)}.jpg`;
  const { error } = await supabase.storage.from(bucket).upload(path, blob, { contentType: 'image/jpeg', cacheControl: '31536000' });
  if (error) throw new Error(errText(error, tt('img.uploadFailed')));
  return publicUrl(bucket, path);
}

/** Görseli küçültüp `bucket/<kullanıcı>/<ad>.jpg` olarak yükler; herkese açık adresi döner. */
export async function uploadImage(file, bucket, userId) {
  const blob = await resizeImage(file, { maxSide: SIZES[bucket] || 1400 });
  const path = `${userId}/${Date.now()}-${Math.random().toString(36).slice(2, 8)}.jpg`;
  const { error } = await supabase.storage.from(bucket).upload(path, blob, { contentType: 'image/jpeg', cacheControl: '31536000' });
  if (error) throw new Error(errText(error, tt('img.uploadFailed')));
  return publicUrl(bucket, path);
}

/** PDF (CV) yükler; özel depoda saklanır, yalnızca yol döner. */
export async function uploadCv(file, userId) {
  if (file.type !== 'application/pdf' && !/\.pdf$/i.test(file.name)) throw new Error(tt('cv.onlyPdf'));
  if (file.size > 5 * 1024 * 1024) throw new Error(tt('img.pdfMax'));
  const path = `${userId}/${Date.now()}-${Math.random().toString(36).slice(2, 8)}.pdf`;
  const { error } = await supabase.storage.from('cvs').upload(path, file, { contentType: 'application/pdf' });
  if (error) throw new Error(errText(error, tt('img.cvFailed')));
  return path;
}

/* ---------- Rastgele görseller (dış servis gerektirmeyen, üretilen) ---------- */
const PALETTES = [
  ['#1a2a44', '#9b1c31'], ['#0f766e', '#1a2a44'], ['#7a1226', '#c2410c'], ['#312e81', '#0e7490'],
  ['#14532d', '#1a2a44'], ['#831843', '#4c1d95'], ['#78350f', '#9b1c31'], ['#0c4a6e', '#115e59'],
];

const rnd = (n) => Math.floor(Math.random() * n);

/** Rastgele gradyanlı kapak/afiş görseli üretir ve data-URL yerine Blob döner. */
export function randomCoverBlob({ width = 1200, height = 400 } = {}) {
  const [c1, c2] = PALETTES[rnd(PALETTES.length)];
  const canvas = document.createElement('canvas');
  canvas.width = width; canvas.height = height;
  const ctx = canvas.getContext('2d');
  const g = ctx.createLinearGradient(0, 0, width, height);
  g.addColorStop(0, c1); g.addColorStop(1, c2);
  ctx.fillStyle = g; ctx.fillRect(0, 0, width, height);
  for (let i = 0; i < 9; i += 1) {
    ctx.beginPath();
    ctx.fillStyle = `rgba(255,255,255,${0.04 + Math.random() * 0.08})`;
    ctx.arc(Math.random() * width, Math.random() * height, 40 + Math.random() * 170, 0, Math.PI * 2);
    ctx.fill();
  }
  return new Promise((res) => canvas.toBlob(res, 'image/jpeg', 0.85));
}

export async function uploadRandomCover(bucket, userId, size) {
  const blob = await randomCoverBlob(size);
  const path = `${userId}/${Date.now()}-rnd.jpg`;
  const { error } = await supabase.storage.from(bucket).upload(path, blob, { contentType: 'image/jpeg' });
  if (error) throw new Error(errText(error, tt('img.createFailed')));
  return publicUrl(bucket, path);
}

/** Rastgele avatar: DiceBear (çevrimiçi). Yüklenemezse baş harf avatarı zaten yedek olarak çalışır. */
export function randomAvatarUrl() {
  const styles = ['adventurer-neutral', 'thumbs', 'fun-emoji', 'bottts-neutral', 'shapes', 'identicon'];
  const style = styles[rnd(styles.length)];
  const seed = Math.random().toString(36).slice(2, 10);
  return `https://api.dicebear.com/9.x/${style}/png?seed=${seed}&size=256&backgroundColor=b6e3f4,c0aede,d1d4f9,ffd5dc,ffdfbf`;
}

/** Dış adresteki avatarı indirip kendi depomuza kopyalar (kalıcı olsun). */
export async function importAvatar(url, userId) {
  const res = await fetch(url);
  if (!res.ok) throw new Error(tt('img.randomFailed'));
  const blob = await res.blob();
  const file = new File([blob], 'avatar.png', { type: blob.type || 'image/png' });
  return uploadImage(file, 'avatars', userId);
}
