// Gönderi/önizleme/hikâye medyası için tek kaynak: kutu oranı yalnızca fotoğrafın kendi oranına bağlıdır
// (ekran yüksekliğine/zoom'a değil). Instagram sınırları: en uzun 4:5, en geniş 1.91:1.
export const POST_MIN_RATIO = 0.8;
export const POST_MAX_RATIO = 1.91;

/** Fotoğraf oranını (w/h) gönderi kutusunun sınırlarına sıkıştırır. */
export function postBoxRatio(w, h) {
  const r = w > 0 && h > 0 ? w / h : 1;
  return Math.min(POST_MAX_RATIO, Math.max(POST_MIN_RATIO, r));
}

/** Bulanık arka plan için CSS değişkeni (fotoğraf kırpılmaz, kenarlar aynı fotoğrafın bulanığıyla dolar). */
export const blurBg = (src) => (src ? { '--bg': `url("${String(src).replace(/"/g, '%22')}")` } : undefined);
