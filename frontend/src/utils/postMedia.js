import { supabase, publicUrl, errText } from '../lib/supabase';
import { resizeImage } from './images';

import { t as tt } from '../i18n';
export const MAX_POST_IMAGES = 10;
export const MAX_VIDEO_MB = 25;
export const MAX_VIDEO_SECONDS = 90;
const VIDEO_TYPES = ['video/mp4', 'video/webm', 'video/quicktime'];
const IMAGE_TYPES = ['image/jpeg', 'image/png', 'image/webp'];

const rand = () => Math.random().toString(36).slice(2, 8);

export function checkPostImage(file) {
  if (!IMAGE_TYPES.includes(file.type)) throw new Error(tt('pm.onlyTypes'));
  if (file.size > 15 * 1024 * 1024) throw new Error(tt('pm.photoMax'));
}

/** Fotoğrafı verilen orana göre ortadan kırpar (JPEG File). ratio = genişlik / yükseklik */
export function cropCenter(file, ratio, maxWidth = 1600) {
  return new Promise((resolve, reject) => {
    const url = URL.createObjectURL(file);
    const img = new Image();
    img.onerror = () => { URL.revokeObjectURL(url); reject(new Error(tt('pm.readFailed'))); };
    img.onload = () => {
      try {
        const sw = img.naturalWidth; const sh = img.naturalHeight;
        let cw = sw; let ch = sh;
        if (sw / sh > ratio) cw = Math.round(sh * ratio); else ch = Math.round(sw / ratio);
        const sx = Math.round((sw - cw) / 2); const sy = Math.round((sh - ch) / 2);
        const outW = Math.min(maxWidth, cw);
        const outH = Math.round(outW / ratio);
        const c = document.createElement('canvas');
        c.width = outW; c.height = outH;
        const ctx = c.getContext('2d');
        ctx.fillStyle = '#fff'; ctx.fillRect(0, 0, outW, outH);
        ctx.imageSmoothingQuality = 'high';
        ctx.drawImage(img, sx, sy, cw, ch, 0, 0, outW, outH);
        c.toBlob((b) => {
          URL.revokeObjectURL(url);
          if (!b) reject(new Error(tt('pce.processFailed')));
          else resolve(new File([b], 'foto.jpg', { type: 'image/jpeg' }));
        }, 'image/jpeg', 0.9);
      } catch (e) { URL.revokeObjectURL(url); reject(e); }
    };
    img.src = url;
  });
}

/** Videonun süresini (sn) ve ilk karesini (JPEG blob) okur. */
export function inspectVideo(file) {
  return new Promise((resolve, reject) => {
    const url = URL.createObjectURL(file);
    const v = document.createElement('video');
    v.preload = 'metadata';
    v.muted = true;
    v.playsInline = true;
    const cleanup = () => URL.revokeObjectURL(url);
    const fail = () => { cleanup(); reject(new Error(tt('pm.videoRead'))); };
    v.onerror = fail;
    v.onloadedmetadata = () => {
      const duration = v.duration;
      const seekTo = Math.min(0.5, Math.max(0, (duration || 1) / 4));
      v.onseeked = () => {
        try {
          const w = v.videoWidth || 640;
          const h = v.videoHeight || 360;
          const scale = Math.min(1, 960 / Math.max(w, h));
          const c = document.createElement('canvas');
          c.width = Math.round(w * scale); c.height = Math.round(h * scale);
          c.getContext('2d').drawImage(v, 0, 0, c.width, c.height);
          c.toBlob((blob) => { cleanup(); resolve({ duration, poster: blob }); }, 'image/jpeg', 0.8);
        } catch { cleanup(); resolve({ duration, poster: null }); }
      };
      try { v.currentTime = seekTo; } catch { cleanup(); resolve({ duration, poster: null }); }
    };
    v.src = url;
  });
}

export async function checkPostVideo(file) {
  if (!VIDEO_TYPES.includes(file.type)) throw new Error(tt('pm.videoType'));
  if (file.size > MAX_VIDEO_MB * 1024 * 1024) throw new Error(tt('pm.videoMb', { n: MAX_VIDEO_MB }));
  const info = await inspectVideo(file);
  if (info.duration && info.duration > MAX_VIDEO_SECONDS) throw new Error(tt('pm.videoSec', { n: MAX_VIDEO_SECONDS }));
  return info;
}

async function putFile(path, body, contentType) {
  const opts = { contentType, cacheControl: '31536000' };
  let { error } = await supabase.storage.from('posts').upload(path, body, opts);
  // Oturum belirteci süresi dolmuş olabilir: bir kez yenileyip tekrar dene.
  if (error && /JWT|expired|\bexp\b|InvalidJWT|Compact JWS|Unauthorized|401/i.test(error.message || '')) {
    try { await supabase.auth.refreshSession(); } catch { /* yoksay */ }
    ({ error } = await supabase.storage.from('posts').upload(path, body, opts));
  }
  if (error) {
    console.error('[yükleme hatası]', error.message || error, { path, contentType, size: body?.size });
    const base = errText(error, tt('pm.uploadFailed'));
    const raw = String(error.message || '').slice(0, 120);
    const known = base !== tt('pm.uploadFailed');
    throw new Error(known || !raw ? base : `${base} (${raw})`);
  }
  return path;
}

/** Görselin gerçek boyutunu okur ({ w, h }). */
export function readImageSize(src) {
  return new Promise((resolve) => {
    const isBlob = typeof src !== 'string';
    const url = isBlob ? URL.createObjectURL(src) : src;
    const img = new Image();
    img.onload = () => { if (isBlob) URL.revokeObjectURL(url); resolve({ w: img.naturalWidth || 0, h: img.naturalHeight || 0 }); };
    img.onerror = () => { if (isBlob) URL.revokeObjectURL(url); resolve({ w: 0, h: 0 }); };
    img.src = url;
  });
}

/** Tek fotoğrafı küçültüp (kırpmadan, oranını koruyarak) 'posts' deposuna yükler. */
export async function uploadPostImage(file, userId) {
  const blob = await resizeImage(file, { maxSide: 1600, quality: 0.86 });
  const { w, h } = await readImageSize(blob);
  const path = await putFile(`${userId}/${Date.now()}-${rand()}.jpg`, blob, 'image/jpeg');
  return { path, w, h };
}

/** Fotoğrafları sırayla yükler; [{ path, w, h }] döner. Hata olursa yüklenenleri siler. */
export async function uploadPostImages(files, userId) {
  const done = [];
  try {
    for (const f of files) done.push(await uploadPostImage(f, userId));
  } catch (e) {
    await removePostFiles(done.map((d) => d.path));
    throw e;
  }
  return done;
}

/** Fotoğraf kutusunun oranı: Instagram gibi en uzun 4:5, en geniş 1.91:1. */
export const MIN_RATIO = 0.8;
export const MAX_RATIO = 1.91;
export const boxRatio = (w, h) => (w > 0 && h > 0 ? Math.min(MAX_RATIO, Math.max(MIN_RATIO, w / h)) : 1);

export async function uploadPostVideo(file, posterBlob, userId) {
  const ext = file.type === 'video/webm' ? 'webm' : file.type === 'video/quicktime' ? 'mov' : 'mp4';
  const stamp = `${Date.now()}-${rand()}`;
  const video = await putFile(`${userId}/${stamp}.${ext}`, file, file.type);
  let poster = null;
  if (posterBlob) {
    try { poster = await putFile(`${userId}/${stamp}-poster.jpg`, posterBlob, 'image/jpeg'); } catch { poster = null; }
  }
  return { video, poster };
}

export const postMediaUrl = (path) => (path ? publicUrl('posts', path) : '');

/** Yüklenmiş ama gönderiye bağlanamamış dosyaları temizlemeyi dener (hata verirse yoksayar). */
export async function removePostFiles(paths) {
  const list = (paths || []).filter(Boolean);
  if (!list.length) return;
  try { await supabase.storage.from('posts').remove(list); } catch { /* yoksay */ }
}

/* ---- Hikâyeler (24 saat): dosyalar 'posts' kovasında <kullanıcı>/hikaye-... yoluna yazılır ---- */
export const MAX_STORY_SECONDS = 15;

export async function checkStoryVideo(file) {
  const info = await checkPostVideo(file);
  if (info.duration && info.duration > MAX_STORY_SECONDS) throw new Error(tt('pm.storySec', { n: MAX_STORY_SECONDS }));
  return info;
}

/**
 * Hikâye dosyasını yükler. tag='boom' → Boomerang videosu: dosya adı "hikaye-boom-…" olur; izleyici bunu
 * görünce videoyu sessiz ve döngülü oynatır (veritabanında yeni sütun gerekmez).
 */
export async function uploadStoryMedia(file, kind, posterBlob, userId, { tag = '' } = {}) {
  const stamp = `${tag === 'boom' ? 'boom-' : ''}${Date.now()}-${rand()}`;
  if (kind === 'image') {
    const blob = await resizeImage(file, { maxSide: 1440, quality: 0.85 });
    return { media: await putFile(`${userId}/hikaye-${stamp}.jpg`, blob, 'image/jpeg'), poster: null };
  }
  const ext = file.type === 'video/webm' ? 'webm' : file.type === 'video/quicktime' ? 'mov' : 'mp4';
  const media = await putFile(`${userId}/hikaye-${stamp}.${ext}`, file, file.type);
  let poster = null;
  if (posterBlob) {
    try { poster = await putFile(`${userId}/hikaye-${stamp}-poster.jpg`, posterBlob, 'image/jpeg'); } catch { poster = null; }
  }
  return { media, poster };
}

/**
 * Hikâye fotoğrafını elle ayarlanan boyut/konum/açıyla 9:16 tuvale işler (editördeki görünümün aynısı:
 * arkada bulanık dolgu, önde 'cover' ya da 'contain' fotoğraf × yakınlaştırma + kaydırma + döndürme).
 */
export async function bakeStoryImage(file, view) {
  const W = 810; const H = 1440;
  const bmp = await createImageBitmap(file).catch(() => null);
  if (!bmp) throw new Error(tt('img.readFailed'));
  const c = document.createElement('canvas'); c.width = W; c.height = H;
  const ctx = c.getContext('2d');
  ctx.fillStyle = '#000'; ctx.fillRect(0, 0, W, H);
  // bulanık arka plan (cover)
  const cs = Math.max(W / bmp.width, H / bmp.height);
  try { ctx.filter = 'blur(26px) brightness(0.55)'; } catch { /* yoksay */ }
  ctx.drawImage(bmp, (W - bmp.width * cs) / 2, (H - bmp.height * cs) / 2, bmp.width * cs, bmp.height * cs);
  ctx.filter = 'none';
  // ön plan: (cover ya da contain) × z, merkez (x%, y%) kadar kaymış, r derece döndürülmüş — editördeki CSS dönüşümünün aynısı
  const base = view.fit === 'cover' ? Math.max(W / bmp.width, H / bmp.height) : Math.min(W / bmp.width, H / bmp.height);
  const s0 = base * (view.z || 1);
  const dw = bmp.width * s0; const dh = bmp.height * s0;
  ctx.save();
  ctx.translate(W / 2 + ((view.x || 0) / 100) * W, H / 2 + ((view.y || 0) / 100) * H);
  if (view.r) ctx.rotate((view.r * Math.PI) / 180);
  ctx.drawImage(bmp, -dw / 2, -dh / 2, dw, dh);
  ctx.restore();
  const blob = await new Promise((res) => c.toBlob(res, 'image/jpeg', 0.9));
  if (!blob) throw new Error(tt('img.processFailed'));
  return new File([blob], 'hikaye.jpg', { type: 'image/jpeg' });
}

/** Yazı (Aa) modu: seçilen degrade arka planı 9:16 JPEG'e çevirir (yazılar ayrı öğe olarak üstünde kalır). */
export async function bakeBackdrop(stops) {
  const W = 810; const H = 1440;
  const c = document.createElement('canvas'); c.width = W; c.height = H;
  const ctx = c.getContext('2d');
  if (!ctx) throw new Error(tt('img.processFailed'));
  // CSS'teki 160° degradenin aynısı
  const a = (160 - 90) * (Math.PI / 180);
  const len = Math.abs(W * Math.cos(a)) + Math.abs(H * Math.sin(a));
  const dx = (Math.cos(a) * len) / 2; const dy = (Math.sin(a) * len) / 2;
  const g = ctx.createLinearGradient(W / 2 - dx, H / 2 - dy, W / 2 + dx, H / 2 + dy);
  const list = stops && stops.length ? stops : ['#111', '#333'];
  list.forEach((col, i) => g.addColorStop(list.length === 1 ? 0 : i / (list.length - 1), col));
  ctx.fillStyle = g; ctx.fillRect(0, 0, W, H);
  const blob = await new Promise((res) => c.toBlob(res, 'image/jpeg', 0.9));
  if (!blob) throw new Error(tt('img.processFailed'));
  return new File([blob], 'hikaye-yazi.jpg', { type: 'image/jpeg' });
}
