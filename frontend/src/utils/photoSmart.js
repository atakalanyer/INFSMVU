/**
 * Fotoğraf yardımcıları (tarayıcıda, sunucusuz):
 *  - smartCrop: fotoğrafın en "ilgi çekici" bölgesini (kenar yoğunluğu + ten rengi + merkez) verilen oranda bulur
 *  - blurredBackdrop: kenar dolgusu için fotoğrafın yumuşak bulanık hâli (her tarayıcıda çalışır; ctx.filter gerekmez)
 *  - averageColor: fotoğrafın ortalama rengi (koyulaştırılmış, metin okunur kalsın)
 *  - drawFit: fotoğrafı bozmadan çerçeveye sığdırır, kenarları bulanık/renk ile doldurur
 */

const clamp = (v, a, b) => Math.min(b, Math.max(a, v));

function small(src, maxSide) {
  const W = src.width || src.naturalWidth; const H = src.height || src.naturalHeight;
  const k = Math.min(1, maxSide / Math.max(W, H));
  const c = document.createElement('canvas');
  c.width = Math.max(2, Math.round(W * k)); c.height = Math.max(2, Math.round(H * k));
  const ctx = c.getContext('2d', { willReadFrequently: true });
  ctx.imageSmoothingQuality = 'high';
  ctx.drawImage(src, 0, 0, c.width, c.height);
  return { c, ctx, k };
}

/** Verilen oranda en büyük kırpma kutusu; fotoğrafın ilgi çekici bölgesine yerleştirilir. */
export function smartCrop(src, aspect) {
  const W = src.width; const H = src.height;
  let w = W; let h = w / aspect;
  if (h > H) { h = H; w = h * aspect; }
  const box = { x: (W - w) / 2, y: (H - h) / 2, w, h };
  if (W - w < 2 && H - h < 2) return box;
  try {
    const { c, ctx, k } = small(src, 120);
    const sw = c.width; const sh = c.height;
    const d = ctx.getImageData(0, 0, sw, sh).data;
    const gray = new Float32Array(sw * sh);
    const skin = new Uint8Array(sw * sh);
    for (let i = 0, p = 0; i < d.length; i += 4, p += 1) {
      const r = d[i]; const g = d[i + 1]; const b = d[i + 2];
      gray[p] = 0.299 * r + 0.587 * g + 0.114 * b;
      const mx = Math.max(r, g, b); const mn = Math.min(r, g, b);
      // Ten rengi: RGB kuralı + YCbCr aralığı (bej duvar/kum gibi yanlış eşleşmeleri eler)
      const cb = 128 - 0.1687 * r - 0.3313 * g + 0.5 * b;
      const cr = 128 + 0.5 * r - 0.4187 * g - 0.0813 * b;
      skin[p] = r > 95 && g > 40 && b > 20 && r > g && r > b && Math.abs(r - g) > 15 && mx - mn > 15
        && cr >= 141 && cr <= 175 && cb >= 77 && cb <= 127 ? 1 : 0;
    }
    const horizontal = W - w >= 2; // pencere yatayda mı kayacak
    const n = horizontal ? sw : sh;
    const sums = new Float64Array(n);
    for (let y = 1; y < sh - 1; y += 1) {
      for (let x = 1; x < sw - 1; x += 1) {
        const p = y * sw + x;
        const gx = gray[p + 1] - gray[p - 1];
        const gy = gray[p + sw] - gray[p - sw];
        // Merkez ve (dikey fotoğrafta) üst-orta bölge biraz öncelikli: yüzler genelde orada
        const cx = Math.abs(x / sw - 0.5); const cy = Math.abs(y / sh - (horizontal ? 0.5 : 0.42));
        const bias = 1.15 - (horizontal ? cx : cy) * 0.6;
        const e = (Math.abs(gx) + Math.abs(gy)) * bias + skin[p] * 38;
        sums[horizontal ? x : y] += e;
      }
    }
    const win = Math.max(1, Math.round((horizontal ? w : h) * k));
    // Ten rengi kümesi belirginse (yüz/kişi): pencereyi onun etrafına kur (dikeyde yüz üst üçte bire gelsin)
    let skinN = 0; let skinPos = 0;
    for (let y = 0; y < sh; y += 1) for (let x = 0; x < sw; x += 1) if (skin[y * sw + x]) { skinN += 1; skinPos += horizontal ? x : y; }
    if (skinN > sw * sh * 0.006) {
      const cpos = skinPos / skinN;
      const at2 = horizontal ? cpos - win / 2 : cpos - win * 0.42;
      const p2 = clamp(at2, 0, n - win);
      if (horizontal) box.x = clamp(p2 / k, 0, W - w); else box.y = clamp(p2 / k, 0, H - h);
      return box;
    }
    let acc = 0;
    for (let i = 0; i < win && i < n; i += 1) acc += sums[i];
    let best = acc; let at = 0;
    for (let i = win; i < n; i += 1) {
      acc += sums[i] - sums[i - win];
      if (acc > best) { best = acc; at = i - win + 1; }
    }
    // Merkezden çok farklı değilse ortada bırak (gereksiz kaymayı önle)
    const center = (n - win) / 2;
    const pos = Math.abs(at - center) < n * 0.04 ? center : at;
    if (horizontal) box.x = clamp(pos / k, 0, W - w); else box.y = clamp(pos / k, 0, H - h);
  } catch { /* ortada kalsın */ }
  return box;
}

/** Yumuşak bulanık arka plan kaynağı (küçük tuval; büyütülünce bulanık görünür). */
export function blurredBackdrop(src) {
  const a = small(src, 18).c;
  const b = document.createElement('canvas');
  b.width = a.width * 4; b.height = a.height * 4;
  const bc = b.getContext('2d');
  bc.imageSmoothingQuality = 'high';
  bc.drawImage(a, 0, 0, b.width, b.height);
  const c = document.createElement('canvas');
  c.width = b.width * 3; c.height = b.height * 3;
  const cc = c.getContext('2d');
  cc.imageSmoothingQuality = 'high';
  cc.drawImage(b, 0, 0, c.width, c.height);
  return c;
}

/** Ortalama renk (biraz koyulaştırılmış) → 'rgb(r, g, b)' */
export function averageColor(src) {
  try {
    const { ctx } = small(src, 24);
    const d = ctx.getImageData(0, 0, ctx.canvas.width, ctx.canvas.height).data;
    let r = 0; let g = 0; let b = 0; let n = 0;
    for (let i = 0; i < d.length; i += 4) { r += d[i]; g += d[i + 1]; b += d[i + 2]; n += 1; }
    const f = 0.82;
    return `rgb(${Math.round((r / n) * f)}, ${Math.round((g / n) * f)}, ${Math.round((b / n) * f)})`;
  } catch {
    return 'rgb(23, 41, 79)';
  }
}

/**
 * Sığdır: fotoğraf çerçeveye bozulmadan yerleşir. scale=1 tam sığar; offset çerçeve oranı cinsinden (−0.5…0.5).
 * bg: 'blur' (bulanık kenar) | 'color' (ortalama renk)
 */
export function drawFit(ctx, w, h, src, { scale = 1, ox = 0, oy = 0, bg = 'blur', backdrop, color } = {}) {
  const W = src.width; const H = src.height;
  ctx.save();
  ctx.imageSmoothingQuality = 'high';
  if (bg === 'blur' && backdrop) {
    const s = Math.max(w / backdrop.width, h / backdrop.height) * 1.08;
    const bw = backdrop.width * s; const bh = backdrop.height * s;
    ctx.drawImage(backdrop, (w - bw) / 2, (h - bh) / 2, bw, bh);
    ctx.fillStyle = 'rgba(0, 0, 0, 0.14)';
    ctx.fillRect(0, 0, w, h);
  } else {
    ctx.fillStyle = color || '#17294f';
    ctx.fillRect(0, 0, w, h);
  }
  const s0 = Math.min(w / W, h / H) * scale;
  const dw = W * s0; const dh = H * s0;
  const x = (w - dw) / 2 + ox * w; const y = (h - dh) / 2 + oy * h;
  // Fotoğrafın altına çok hafif gölge: kenardan ayrışsın
  if (dw < w - 2 || dh < h - 2) {
    ctx.shadowColor = 'rgba(0, 0, 0, 0.28)';
    ctx.shadowBlur = Math.round(Math.min(w, h) * 0.04);
  }
  ctx.drawImage(src, x, y, dw, dh);
  ctx.restore();
}

/** Sığdır modunda fotoğrafın çerçeveden tamamen kaçmasını önler. */
export function clampFitOffset(o, w, h, src, scale) {
  const s0 = Math.min(w / src.width, h / src.height) * scale;
  const rx = (src.width * s0) / w; const ry = (src.height * s0) / h;
  const lx = Math.max(0, (rx + 1) / 2 - 0.2); const ly = Math.max(0, (ry + 1) / 2 - 0.2);
  return { x: clamp(o.x, -lx, lx), y: clamp(o.y, -ly, ly) };
}
