/**
 * Defter çizim motoru (vektör). Sayfa koordinatları: 1000 × 1414 (A4). Ekrana ölçekle çizilir.
 * Öğe biçimleri (sayfa.veri.items):
 *   { t:'s', tool:'pen'|'hl', c:'#rrggbb', w:kalınlık, p:[x,y,basınç, …], pr:bool(basınç var mı) }  serbest çizgi
 *   { t:'line'|'rect'|'ellipse'|'tri', c, w, x1,y1,x2,y2 }                                       düzeltilmiş şekil
 *   { t:'text', x, y, w, s:yazıBoyutu, c, txt, b?:kalın, i?:italik }                             metin kutusu
 *   { t:'img', x, y, w, h, dosya:'<oa_dosyalar.id>' }                                            görsel
 * Her öğenin benzersiz kısa kimliği vardır: id
 *
 * ÇİZİM İLKELERİ
 *  - Kalem: noktalar Catmull-Rom eğrisiyle sık örneklenir; her örnek bir daire + komşu daireye teğet dörtgen olarak
 *    TEK bir yola eklenir ve TEK seferde doldurulur → kopukluk/eklem izi yok, kalınlık basınçla yumuşak değişir.
 *  - Fosforlu: sabit kalınlık, düz uç; tüm fosforlu çizgiler ayrı bir katmanda TAM opak çizilir ve katman bir kez,
 *    yarı saydam + "multiply" ile kâğıda basılır → üst üste binen yerler koyulaşmaz, mürekkebin altında kalır.
 */
import { PAGE_H, PAGE_W } from '../../lib/oa';

export const uid = () => Math.random().toString(36).slice(2, 10);
export const r1 = (v) => Math.round(v * 10) / 10;
export const HL_ALPHA = 0.38;

/* ---------------- Kâğıt ---------------- */
export const PAPER_BG = { beyaz: '#ffffff', krem: '#fbf5e6', koyu: '#1b2333' };
export function paperIsDark(renk) { return renk === 'koyu'; }

/** opts: { renk:'beyaz'|'krem'|'koyu', kenar:boolean } */
export function drawPaper(g, kagit, k, opts = {}) {
  const renk = opts.renk || 'beyaz';
  const dark = paperIsDark(renk);
  const W = PAGE_W * k; const H = PAGE_H * k;
  g.fillStyle = PAPER_BG[renk] || PAPER_BG.beyaz;
  g.fillRect(0, 0, W, H);
  const line = dark ? 'rgba(170,190,230,.22)' : renk === 'krem' ? 'rgba(120,95,40,.2)' : 'rgba(40,80,160,.17)';
  const strong = dark ? 'rgba(255,130,150,.45)' : 'rgba(200,40,60,.38)';
  g.lineWidth = Math.max(1, k * 1.1);
  const margin = opts.kenar || kagit === 'cornell';
  if (kagit === 'kareli') {
    const s = 40 * k;
    g.strokeStyle = line;
    g.beginPath();
    for (let x = s; x < W; x += s) { g.moveTo(Math.round(x) + 0.5, 0); g.lineTo(Math.round(x) + 0.5, H); }
    for (let y = s; y < H; y += s) { g.moveTo(0, Math.round(y) + 0.5); g.lineTo(W, Math.round(y) + 0.5); }
    g.stroke();
  } else if (kagit === 'cizgili' || kagit === 'cornell') {
    const s = 44 * k; const top = 120 * k;
    g.strokeStyle = line;
    g.beginPath();
    for (let y = top; y < H - 40 * k; y += s) { g.moveTo(0, Math.round(y) + 0.5); g.lineTo(W, Math.round(y) + 0.5); }
    g.stroke();
    if (kagit === 'cornell') {
      g.strokeStyle = strong;
      g.beginPath(); g.moveTo(0, H - 300 * k); g.lineTo(W, H - 300 * k); g.stroke();
    }
  } else if (kagit === 'noktali') {
    const s = 40 * k; const r = Math.max(1, 1.8 * k);
    g.fillStyle = dark ? 'rgba(170,190,230,.4)' : 'rgba(40,70,140,.3)';
    g.beginPath();
    for (let x = s; x < W; x += s) for (let y = s; y < H; y += s) { g.moveTo(x + r, y); g.arc(x, y, r, 0, Math.PI * 2); }
    g.fill();
  }
  if (margin) {
    const mx = Math.round((kagit === 'cornell' ? 300 : 110) * k) + 0.5;
    g.strokeStyle = strong;
    g.beginPath(); g.moveTo(mx, 0); g.lineTo(mx, kagit === 'cornell' ? H - 300 * k : H); g.stroke();
  }
}

/* ---------------- Eğri örnekleme ---------------- */
/** [x,y,p,…] → yumuşatılmış, sık örneklenmiş noktalar [{x,y,p}] (uniform Catmull-Rom). */
export function smoothPoints(p, step = 2.2) {
  const n = p.length / 3;
  const pts = [];
  for (let i = 0; i < n; i++) pts.push({ x: p[i * 3], y: p[i * 3 + 1], p: p[i * 3 + 2] });
  if (n < 3) return pts;
  // Basıncı hafif yumuşat (titreme olmasın)
  for (let i = 1; i < n; i++) pts[i].p = pts[i - 1].p * 0.55 + pts[i].p * 0.45;
  const out = [pts[0]];
  for (let i = 0; i < n - 1; i++) {
    const p0 = pts[Math.max(0, i - 1)]; const p1 = pts[i]; const p2 = pts[i + 1]; const p3 = pts[Math.min(n - 1, i + 2)];
    const seg = Math.hypot(p2.x - p1.x, p2.y - p1.y);
    const m = Math.max(1, Math.min(24, Math.ceil(seg / step)));
    for (let j = 1; j <= m; j++) {
      const t = j / m; const t2 = t * t; const t3 = t2 * t;
      const x = 0.5 * (2 * p1.x + (-p0.x + p2.x) * t + (2 * p0.x - 5 * p1.x + 4 * p2.x - p3.x) * t2 + (-p0.x + 3 * p1.x - 3 * p2.x + p3.x) * t3);
      const y = 0.5 * (2 * p1.y + (-p0.y + p2.y) * t + (2 * p0.y - 5 * p1.y + 4 * p2.y - p3.y) * t2 + (-p0.y + 3 * p1.y - 3 * p2.y + p3.y) * t3);
      out.push({ x, y, p: p1.p + (p2.p - p1.p) * t });
    }
  }
  return out;
}

/** Kalem: basınca duyarlı, tek dolgu yol (daire + teğet dörtgen birleşimi). */
function fillPenStroke(g, it, k) {
  const pts = smoothPoints(it.p, 2.2 / Math.max(k, 0.25));
  const rad = (q) => Math.max(0.35, (it.w * (it.pr ? 0.35 + 0.95 * Math.min(1, Math.max(0.05, q.p)) : 1) * k) / 2);
  g.beginPath();
  let prev = null;
  for (const q of pts) {
    const x = q.x * k; const y = q.y * k; const r = rad(q);
    g.moveTo(x + r, y); g.arc(x, y, r, 0, Math.PI * 2);
    if (prev) {
      const dx = x - prev.x; const dy = y - prev.y; const d = Math.hypot(dx, dy);
      if (d > 0.01) {
        const nx = -dy / d; const ny = dx / d;
        // Dörtgen, dairelerle (arc: saat yönü) AYNI yönde çizilmeli; yoksa "nonzero" dolguda delik kalır
        const q = [
          [prev.x + nx * prev.r, prev.y + ny * prev.r], [x + nx * r, y + ny * r],
          [x - nx * r, y - ny * r], [prev.x - nx * prev.r, prev.y - ny * prev.r],
        ];
        let area = 0;
        for (let i = 0; i < 4; i++) { const a = q[i]; const b = q[(i + 1) % 4]; area += a[0] * b[1] - b[0] * a[1]; }
        if (area < 0) q.reverse();
        g.moveTo(q[0][0], q[0][1]); g.lineTo(q[1][0], q[1][1]); g.lineTo(q[2][0], q[2][1]); g.lineTo(q[3][0], q[3][1]);
        g.closePath();
      }
    }
    prev = { x, y, r };
  }
  g.fill('nonzero');
}

/** Fosforlu / sabit kalınlıklı yol (tek stroke çağrısı; kendi üstüne binince koyulaşmaz). */
function strokeSmoothPath(g, it, k) {
  const pts = smoothPoints(it.p, 3 / Math.max(k, 0.25));
  g.beginPath();
  if (pts.length === 1) { g.moveTo(pts[0].x * k - 0.01, pts[0].y * k); g.lineTo(pts[0].x * k + 0.01, pts[0].y * k); }
  else { g.moveTo(pts[0].x * k, pts[0].y * k); for (let i = 1; i < pts.length; i++) g.lineTo(pts[i].x * k, pts[i].y * k); }
  g.stroke();
}

const inkFor = (c, darkPaper) => (darkPaper && /^#(0{3}|0{6}|1[0-2][0-9a-f]{4}|111827)$/i.test(c || '') ? '#e8edf7' : c || '#111');

/** Bir öğeyi çizer. ctx: { darkPaper, images, hlLayer:true (fosforlu katman içindeyiz) } */
export function drawItem(g, it, k, ctx = {}) {
  g.save();
  g.lineCap = 'round'; g.lineJoin = 'round';
  const color = inkFor(it.c, ctx.darkPaper);
  g.strokeStyle = color; g.fillStyle = color;
  if (it.t === 's') {
    if (it.tool === 'hl') {
      g.lineCap = 'butt'; g.lineJoin = 'round';
      g.lineWidth = it.w * k;
      g.strokeStyle = it.c;
      if (!ctx.hlLayer) g.globalAlpha = HL_ALPHA;
      strokeSmoothPath(g, it, k);
    } else {
      fillPenStroke(g, it, k);
    }
  } else if (it.t === 'line' || it.t === 'rect' || it.t === 'ellipse' || it.t === 'tri') {
    g.lineWidth = it.w * k;
    const x1 = it.x1 * k; const y1 = it.y1 * k; const x2 = it.x2 * k; const y2 = it.y2 * k;
    g.beginPath();
    if (it.t === 'line') { g.moveTo(x1, y1); g.lineTo(x2, y2); }
    else if (it.t === 'rect') g.rect(Math.min(x1, x2), Math.min(y1, y2), Math.abs(x2 - x1), Math.abs(y2 - y1));
    else if (it.t === 'ellipse') g.ellipse((x1 + x2) / 2, (y1 + y2) / 2, Math.abs(x2 - x1) / 2, Math.abs(y2 - y1) / 2, 0, 0, Math.PI * 2);
    else { g.moveTo((x1 + x2) / 2, Math.min(y1, y2)); g.lineTo(Math.max(x1, x2), Math.max(y1, y2)); g.lineTo(Math.min(x1, x2), Math.max(y1, y2)); g.closePath(); }
    g.stroke();
  } else if (it.t === 'text') {
    const size = (it.s || 28) * k;
    g.font = textFont(it, size);
    g.textBaseline = 'top';
    wrapText(g, it.txt || '', it.x * k, it.y * k, (it.w || 600) * k, size * 1.3);
  } else if (it.t === 'img') {
    const bmp = ctx.images?.get(it.dosya);
    if (bmp) g.drawImage(bmp, it.x * k, it.y * k, it.w * k, it.h * k);
    else {
      g.fillStyle = ctx.darkPaper ? 'rgba(255,255,255,.06)' : 'rgba(0,0,0,.05)';
      g.fillRect(it.x * k, it.y * k, it.w * k, it.h * k);
    }
  }
  g.restore();
}

export const textFont = (it, size) => `${it.i ? 'italic ' : ''}${it.b ? 700 : 500} ${size}px "Inter Variable", system-ui, sans-serif`;

export function wrapText(g, text, x, y, maxW, lh) {
  const lines = String(text).split('\n');
  let yy = y;
  lines.forEach((ln) => {
    const words = ln.split(' ');
    let cur = '';
    words.forEach((w) => {
      const test = cur ? `${cur} ${w}` : w;
      if (g.measureText(test).width > maxW && cur) { if (g.fillText) g.fillText(cur, x, yy); yy += lh; cur = w; } else cur = test;
    });
    if (g.fillText) g.fillText(cur, x, yy);
    yy += lh;
  });
  return yy - y;
}

let measureCtx = null;
/** Metin kutusunun sayfa birimindeki yüksekliği (sarma dahil). */
export function measureTextHeight(it) {
  if (!measureCtx) measureCtx = document.createElement('canvas').getContext('2d');
  const s = it.s || 28;
  measureCtx.font = textFont(it, s);
  const fake = { measureText: (t) => measureCtx.measureText(t), fillText: null };
  return Math.max(s * 1.3, wrapText(fake, it.txt || '', 0, 0, it.w || 600, s * 1.3));
}

/* ---------------- Sınırlar ve isabet ---------------- */
export function bbox(it) {
  if (it.t === 's') {
    let x0 = Infinity; let y0 = Infinity; let x1 = -Infinity; let y1 = -Infinity;
    for (let i = 0; i < it.p.length; i += 3) { const x = it.p[i]; const y = it.p[i + 1]; if (x < x0) x0 = x; if (y < y0) y0 = y; if (x > x1) x1 = x; if (y > y1) y1 = y; }
    const m = it.w / 2;
    return { x0: x0 - m, y0: y0 - m, x1: x1 + m, y1: y1 + m };
  }
  if (it.t === 'text') return { x0: it.x, y0: it.y, x1: it.x + (it.w || 600), y1: it.y + (it.h || (it.s || 28) * 1.4) };
  if (it.t === 'img') return { x0: it.x, y0: it.y, x1: it.x + it.w, y1: it.y + it.h };
  return { x0: Math.min(it.x1, it.x2) - it.w, y0: Math.min(it.y1, it.y2) - it.w, x1: Math.max(it.x1, it.x2) + it.w, y1: Math.max(it.y1, it.y2) + it.w };
}
export function unionBox(items) {
  let x0 = Infinity; let y0 = Infinity; let x1 = -Infinity; let y1 = -Infinity;
  items.forEach((it) => { const b = bbox(it); x0 = Math.min(x0, b.x0); y0 = Math.min(y0, b.y0); x1 = Math.max(x1, b.x1); y1 = Math.max(y1, b.y1); });
  return { x0, y0, x1, y1 };
}

const distSeg = (px, py, ax, ay, bx, by) => {
  const dx = bx - ax; const dy = by - ay;
  const l = dx * dx + dy * dy;
  let t = l ? ((px - ax) * dx + (py - ay) * dy) / l : 0;
  t = Math.max(0, Math.min(1, t));
  return Math.hypot(px - (ax + t * dx), py - (ay + t * dy));
};

/** Vuruş silgisi: noktanın r yarıçapına değen öğe var mı? */
export function hits(it, x, y, r) {
  const b = bbox(it);
  if (x < b.x0 - r || x > b.x1 + r || y < b.y0 - r || y > b.y1 + r) return false;
  if (it.t === 's') {
    const p = it.p; const rr = r + it.w / 2;
    if (p.length === 3) return Math.hypot(p[0] - x, p[1] - y) <= rr;
    for (let i = 3; i < p.length; i += 3) if (distSeg(x, y, p[i - 3], p[i - 2], p[i], p[i + 1]) <= rr) return true;
    return false;
  }
  if (it.t === 'line') return distSeg(x, y, it.x1, it.y1, it.x2, it.y2) <= r + it.w;
  if (it.t === 'rect' || it.t === 'ellipse' || it.t === 'tri') {
    const pts = shapeToPoints(it);
    for (let i = 3; i < pts.length; i += 3) if (distSeg(x, y, pts[i - 3], pts[i - 2], pts[i], pts[i + 1]) <= r + it.w / 2) return true;
    return false;
  }
  return true; // metin/görsel: kutu içi
}

/** Şekli serbest çizgi noktalarına çevir (parça silgisi için). */
export function shapeToPoints(it) {
  const { x1, y1, x2, y2 } = it; const out = [];
  const add = (x, y) => out.push(r1(x), r1(y), 0.5);
  if (it.t === 'line') { add(x1, y1); add(x2, y2); return out; }
  const L = Math.min(x1, x2); const R = Math.max(x1, x2); const T = Math.min(y1, y2); const B = Math.max(y1, y2);
  if (it.t === 'rect') { add(L, T); add(R, T); add(R, B); add(L, B); add(L, T); return out; }
  if (it.t === 'tri') { add((L + R) / 2, T); add(R, B); add(L, B); add((L + R) / 2, T); return out; }
  const cx = (L + R) / 2; const cy = (T + B) / 2; const a = (R - L) / 2; const b = (B - T) / 2;
  for (let i = 0; i <= 64; i++) { const t = (i / 64) * Math.PI * 2; add(cx + a * Math.cos(t), cy + b * Math.sin(t)); }
  return out;
}

/** Noktaları en fazla `max` aralıklı olacak şekilde sıklaştır. */
function densify(p, max = 2) {
  const out = [p[0], p[1], p[2]];
  for (let i = 3; i < p.length; i += 3) {
    const ax = p[i - 3]; const ay = p[i - 2]; const ap = p[i - 1]; const bx = p[i]; const by = p[i + 1]; const bp = p[i + 2];
    const d = Math.hypot(bx - ax, by - ay); const m = Math.max(1, Math.ceil(d / max));
    for (let j = 1; j <= m; j++) { const t = j / m; out.push(ax + (bx - ax) * t, ay + (by - ay) * t, ap + (bp - ap) * t); }
  }
  return out;
}

/**
 * Parça (piksel) silgisi: daireye giren kısımları keser, çizgiyi parçalara böler.
 * Serbest çizgi ve şekillere uygulanır; metin/görsel etkilenmez. Değişmezse null döner.
 */
export function eraseSegment(it, x, y, r) {
  if (it.t === 'text' || it.t === 'img') return null;
  const b = bbox(it);
  if (x < b.x0 - r || x > b.x1 + r || y < b.y0 - r || y > b.y1 + r) return null;
  const base = it.t === 's' ? it : { id: it.id, t: 's', tool: 'pen', c: it.c, w: it.w, p: shapeToPoints(it), pr: false };
  const p = densify(base.p, Math.max(1, Math.min(3, r / 3)));
  const rr = r + base.w / 2;
  const parts = []; let cur = []; let cut = false;
  for (let i = 0; i < p.length; i += 3) {
    if (Math.hypot(p[i] - x, p[i + 1] - y) <= rr) { cut = true; if (cur.length >= 6) parts.push(cur); cur = []; }
    else cur.push(r1(p[i]), r1(p[i + 1]), Math.round(p[i + 2] * 100) / 100);
  }
  if (cur.length >= 6) parts.push(cur);
  if (!cut) return null;
  return parts.map((pp, i) => ({ ...base, id: i === 0 ? base.id : uid(), p: simplify(pp, 0.25) }));
}

/** Kement: çokgen içindeki nokta (ışın yöntemi) */
export function inPoly(x, y, poly) {
  let inside = false;
  for (let i = 0, j = poly.length - 2; i < poly.length; j = i, i += 2) {
    const xi = poly[i]; const yi = poly[i + 1]; const xj = poly[j]; const yj = poly[j + 1];
    if ((yi > y) !== (yj > y) && x < ((xj - xi) * (y - yi)) / (yj - yi) + xi) inside = !inside;
  }
  return inside;
}
export function itemInLasso(it, poly) {
  if (it.t === 's') {
    let n = 0; let c = 0;
    for (let i = 0; i < it.p.length; i += 3) { n++; if (inPoly(it.p[i], it.p[i + 1], poly)) c++; }
    return c / n > 0.6;
  }
  const b = bbox(it);
  return inPoly((b.x0 + b.x1) / 2, (b.y0 + b.y1) / 2, poly);
}
export function itemInRect(it, r) {
  const b = bbox(it);
  const x0 = Math.min(r.x0, r.x1); const x1 = Math.max(r.x0, r.x1); const y0 = Math.min(r.y0, r.y1); const y1 = Math.max(r.y0, r.y1);
  const cx = (b.x0 + b.x1) / 2; const cy = (b.y0 + b.y1) / 2;
  return cx >= x0 && cx <= x1 && cy >= y0 && cy <= y1;
}
export function moveItem(it, dx, dy) {
  if (!dx && !dy) return it;
  if (it.t === 's') { const p = it.p.slice(); for (let i = 0; i < p.length; i += 3) { p[i] = r1(p[i] + dx); p[i + 1] = r1(p[i + 1] + dy); } return { ...it, p }; }
  if (it.t === 'text' || it.t === 'img') return { ...it, x: r1(it.x + dx), y: r1(it.y + dy) };
  return { ...it, x1: r1(it.x1 + dx), y1: r1(it.y1 + dy), x2: r1(it.x2 + dx), y2: r1(it.y2 + dy) };
}
/** (ox,oy) noktasına göre s katı ölçekle. */
export function scaleItem(it, s, ox, oy) {
  if (s === 1) return it;
  const X = (v) => r1(ox + (v - ox) * s); const Y = (v) => r1(oy + (v - oy) * s);
  if (it.t === 's') { const p = it.p.slice(); for (let i = 0; i < p.length; i += 3) { p[i] = X(p[i]); p[i + 1] = Y(p[i + 1]); } return { ...it, p, w: r1(Math.max(0.5, it.w * s)) }; }
  if (it.t === 'text') return { ...it, x: X(it.x), y: Y(it.y), w: r1(it.w * s), s: Math.round(Math.min(160, Math.max(8, it.s * s))), h: it.h ? r1(it.h * s) : it.h };
  if (it.t === 'img') return { ...it, x: X(it.x), y: Y(it.y), w: r1(it.w * s), h: r1(it.h * s) };
  return { ...it, x1: X(it.x1), y1: Y(it.y1), x2: X(it.x2), y2: Y(it.y2) };
}

/* ---------------- Sadeleştirme ve şekil tanıma ---------------- */
/** Ramer–Douglas–Peucker: görünümü bozmadan nokta sayısını azaltır (kayıt boyutu küçülür). */
export function simplify(p, eps = 0.35) {
  const n = p.length / 3;
  if (n <= 2) return p.map((v, i) => (i % 3 === 2 ? Math.round(v * 100) / 100 : r1(v)));
  const keep = new Uint8Array(n); keep[0] = 1; keep[n - 1] = 1;
  const stack = [[0, n - 1]];
  while (stack.length) {
    const [a, b] = stack.pop();
    let max = 0; let idx = -1;
    for (let i = a + 1; i < b; i++) {
      let d = distSeg(p[i * 3], p[i * 3 + 1], p[a * 3], p[a * 3 + 1], p[b * 3], p[b * 3 + 1]);
      // basınç değişimi de korunur
      d = Math.max(d, Math.abs(p[i * 3 + 2] - (p[a * 3 + 2] + p[b * 3 + 2]) / 2) * 6);
      if (d > max) { max = d; idx = i; }
    }
    if (max > eps && idx > 0) { keep[idx] = 1; stack.push([a, idx], [idx, b]); }
  }
  const out = [];
  for (let i = 0; i < n; i++) if (keep[i]) out.push(r1(p[i * 3]), r1(p[i * 3 + 1]), Math.round(p[i * 3 + 2] * 100) / 100);
  return out;
}

/**
 * Elle çizilmiş çizgiyi düz çizgi / dikdörtgen / elips / üçgen olarak tanı (tanınmazsa null).
 * Tutarlılık için: çok kısa, çok kıvrımlı ya da kapanmayan çizgiler tanınmaz.
 */
export function recognize(it) {
  const p = it.p; const n = p.length / 3;
  if (n < 2) return null;
  const xs = []; const ys = [];
  for (let i = 0; i < p.length; i += 3) { xs.push(p[i]); ys.push(p[i + 1]); }
  const x0 = Math.min(...xs); const x1 = Math.max(...xs); const y0 = Math.min(...ys); const y1 = Math.max(...ys);
  const w = x1 - x0; const h = y1 - y0; const size = Math.hypot(w, h);
  if (size < 40) return null;
  const sx = xs[0]; const sy = ys[0]; const ex = xs[n - 1]; const ey = ys[n - 1];
  let len = 0; for (let i = 1; i < n; i++) len += Math.hypot(xs[i] - xs[i - 1], ys[i] - ys[i - 1]);
  const chord = Math.hypot(ex - sx, ey - sy);
  const base = { id: it.id, c: it.c, w: it.w };
  // Düz çizgi: yol uzunluğu ≈ uç noktaları arası mesafe ve sapma küçük
  if (len > 0 && chord / len > 0.93) {
    let maxDev = 0; for (let i = 0; i < n; i++) maxDev = Math.max(maxDev, distSeg(xs[i], ys[i], sx, sy, ex, ey));
    if (maxDev < Math.max(6, chord * 0.05)) {
      let ax2 = ex; let ay2 = ey;
      const ang = Math.abs(Math.atan2(ey - sy, ex - sx) * 180 / Math.PI);
      if (ang < 7 || ang > 173) ay2 = sy; else if (Math.abs(ang - 90) < 7) ax2 = sx;
      return { ...base, t: 'line', x1: r1(sx), y1: r1(sy), x2: r1(ax2), y2: r1(ay2) };
    }
    return null;
  }
  if (n < 8 || chord > size * 0.2 || len < size * 1.6) return null; // kapalı şekil değil
  if (w < 20 || h < 20) return null;
  const cx = (x0 + x1) / 2; const cy = (y0 + y1) / 2;
  let errE = 0;
  for (let i = 0; i < n; i++) { const dx = (xs[i] - cx) / (w / 2); const dy = (ys[i] - cy) / (h / 2); errE += Math.abs(Math.hypot(dx, dy) - 1); }
  errE = (errE / n) * 0.18;
  let errR = 0;
  for (let i = 0; i < n; i++) errR += Math.min(Math.abs(xs[i] - x0), Math.abs(xs[i] - x1), Math.abs(ys[i] - y0), Math.abs(ys[i] - y1)) / size;
  errR /= n;
  const tx = [cx, x1, x0]; const ty = [y0, y1, y1];
  let errT = 0;
  for (let i = 0; i < n; i++) errT += Math.min(distSeg(xs[i], ys[i], tx[0], ty[0], tx[1], ty[1]), distSeg(xs[i], ys[i], tx[1], ty[1], tx[2], ty[2]), distSeg(xs[i], ys[i], tx[2], ty[2], tx[0], ty[0])) / size;
  errT /= n;
  const best = Math.min(errE, errR, errT);
  if (best > 0.04) return null;
  const box = { x1: r1(x0), y1: r1(y0), x2: r1(x1), y2: r1(y1) };
  if (best === errR) return { ...base, t: 'rect', ...box };
  if (best === errT) return { ...base, t: 'tri', ...box };
  return { ...base, t: 'ellipse', ...box };
}

/* ---------------- Sayfa çizimi ---------------- */
let sharedHl = null;
/**
 * Tüm sayfayı (kâğıt + PDF arka planı + fosforlu katman + mürekkep) verilen ölçekte çizer.
 * ctx: { paper:{renk,kenar}, bg, images, skip:Set, hlCanvas }
 */
export function renderPage(g, page, kagit, k, ctx = {}) {
  const paper = ctx.paper || {};
  const darkPaper = paperIsDark(paper.renk);
  drawPaper(g, kagit, k, paper);
  if (ctx.bg) g.drawImage(ctx.bg, 0, 0, PAGE_W * k, PAGE_H * k);
  const items = (page.veri?.items || []).filter((it) => !ctx.skip?.has(it.id));
  const hls = items.filter((it) => it.t === 's' && it.tool === 'hl');
  if (hls.length) {
    const W = g.canvas.width; const H = g.canvas.height;
    let c = ctx.hlCanvas;
    if (!c) { sharedHl = sharedHl || document.createElement('canvas'); c = sharedHl; }
    if (c.width !== W || c.height !== H) { c.width = W; c.height = H; }
    const h = c.getContext('2d');
    h.setTransform(1, 0, 0, 1, 0, 0);
    h.clearRect(0, 0, W, H);
    hls.forEach((it) => drawItem(h, it, k, { hlLayer: true }));
    g.save();
    g.setTransform(1, 0, 0, 1, 0, 0);
    g.globalAlpha = darkPaper ? 0.45 : HL_ALPHA;
    g.globalCompositeOperation = darkPaper ? 'source-over' : 'multiply';
    g.drawImage(c, 0, 0);
    g.restore();
  }
  const ictx = { images: ctx.images, darkPaper };
  for (const it of items) if (!(it.t === 's' && it.tool === 'hl')) drawItem(g, it, k, ictx);
}

/** Sayfa verisinin JSON boyutu (bayt, yaklaşık). */
export const pageBytes = (veri) => new Blob([JSON.stringify(veri)]).size;
