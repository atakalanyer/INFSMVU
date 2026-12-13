import { useEffect, useRef } from 'react';

/**
 * Hikâye çizimi. Noktalar çerçevenin yüzdesi (0–100) olarak saklanır; kalınlık çerçeve genişliğinin yüzdesidir.
 * Böylece çizim her ekran boyutunda aynı yerde ve aynı kalınlıkta görünür.
 * Silgi, yalnızca çizimi siler (fotoğrafa dokunmaz): ayrı tuvalde 'destination-out' ile çizilir.
 */
export function paintStrokes(ctx, W, H, strokes) {
  ctx.clearRect(0, 0, W, H);
  for (const s of strokes || []) {
    const p = s.p;
    if (!p || p.length < 2) continue;
    ctx.save();
    ctx.globalCompositeOperation = s.e ? 'destination-out' : 'source-over';
    ctx.globalAlpha = s.h && !s.e ? 0.45 : 1; // fosforlu kalem yarı saydam
    ctx.strokeStyle = s.e ? '#000' : s.c;
    ctx.fillStyle = s.e ? '#000' : s.c;
    ctx.lineWidth = Math.max(1, (s.w / 100) * W);
    ctx.lineCap = s.h && !s.e ? 'square' : 'round';
    ctx.lineJoin = 'round';
    const X = (i) => (p[i] / 100) * W;
    const Y = (i) => (p[i + 1] / 100) * H;
    if (p.length === 2) {
      ctx.beginPath(); ctx.arc(X(0), Y(0), ctx.lineWidth / 2, 0, Math.PI * 2); ctx.fill();
    } else {
      ctx.beginPath();
      ctx.moveTo(X(0), Y(0));
      for (let i = 2; i < p.length - 2; i += 2) {
        const mx = (X(i) + X(i + 2)) / 2; const my = (Y(i) + Y(i + 2)) / 2;
        ctx.quadraticCurveTo(X(i), Y(i), mx, my);
      }
      ctx.lineTo(X(p.length - 2), Y(p.length - 2));
      ctx.stroke();
    }
    ctx.restore();
  }
}

/** Tuvali kutusunun boyutuna (ekran yoğunluğuyla) uydurur ve her değişimde yeniden çizer. */
function useFitCanvas(ref, draw) {
  const drawRef = useRef(draw);
  drawRef.current = draw;
  useEffect(() => {
    const c = ref.current;
    if (!c) return undefined;
    const fit = () => {
      const r = c.getBoundingClientRect();
      const dpr = Math.min(2, window.devicePixelRatio || 1);
      const w = Math.max(1, Math.round(r.width * dpr)); const h = Math.max(1, Math.round(r.height * dpr));
      if (c.width !== w || c.height !== h) { c.width = w; c.height = h; }
      drawRef.current?.();
    };
    fit();
    let ro = null;
    try { ro = new ResizeObserver(fit); ro.observe(c); } catch { window.addEventListener('resize', fit); }
    return () => { if (ro) ro.disconnect(); else window.removeEventListener('resize', fit); };
  }, [ref]);
}

/** Kaydedilmiş çizimi gösterir (izleyici ve editör). */
export function DrawCanvas({ strokes }) {
  const ref = useRef(null);
  const draw = () => {
    const c = ref.current;
    const ctx = c?.getContext('2d');
    if (ctx) paintStrokes(ctx, c.width, c.height, strokes);
  };
  useFitCanvas(ref, draw);
  useEffect(draw); // eslint-disable-line react-hooks/exhaustive-deps
  return <canvas ref={ref} className="sdraw" aria-hidden="true" />;
}

/**
 * Çizim yüzeyi (editör, kalem modu): parmak/fareyle çizer. Bitince onStroke({ c, w, e, p }) çağrılır.
 * left: kalan nokta hakkı; bitince onLimit() çağrılır ve yeni nokta eklenmez.
 */
export function DrawPad({ strokes, color, width, eraser, marker = false, left, onStroke, onLimit }) {
  const ref = useRef(null);
  const cur = useRef(null);
  const draw = () => {
    const c = ref.current;
    const ctx = c?.getContext('2d');
    if (ctx) paintStrokes(ctx, c.width, c.height, cur.current ? [...strokes, cur.current] : strokes);
  };
  useFitCanvas(ref, draw);
  useEffect(draw); // eslint-disable-line react-hooks/exhaustive-deps

  const pos = (e) => {
    const r = ref.current.getBoundingClientRect();
    const x = Math.min(100, Math.max(0, ((e.clientX - r.left) / r.width) * 100));
    const y = Math.min(100, Math.max(0, ((e.clientY - r.top) / r.height) * 100));
    return [Math.round(x * 10) / 10, Math.round(y * 10) / 10];
  };
  const down = (e) => {
    if (cur.current || !e.isPrimary) return;
    e.preventDefault(); e.stopPropagation();
    if (left <= 0) { onLimit?.(); return; }
    try { e.currentTarget.setPointerCapture(e.pointerId); } catch { /* yoksay */ }
    cur.current = { id: e.pointerId, c: color, w: width, e: eraser ? 1 : 0, ...(marker && !eraser ? { h: 1 } : {}), p: pos(e) };
    draw();
  };
  const move = (e) => {
    const s = cur.current;
    if (!s || s.id !== e.pointerId) return;
    e.preventDefault();
    if (s.p.length / 2 >= left) return;
    const [x, y] = pos(e);
    const lx = s.p[s.p.length - 2]; const ly = s.p[s.p.length - 1];
    if (Math.hypot(x - lx, (y - ly) * 1.78) < 0.45) return; // çok sık noktayı at (9:16 oranını hesaba kat)
    s.p.push(x, y);
    draw();
  };
  const up = (e) => {
    const s = cur.current;
    if (!s || s.id !== e.pointerId) return;
    cur.current = null;
    const { id, ...stroke } = s; // eslint-disable-line no-unused-vars
    onStroke?.(stroke);
    if (stroke.p.length / 2 >= left) onLimit?.();
  };
  return (
    <canvas
      ref={ref}
      className="sdraw sdraw--pad"
      onPointerDown={down}
      onPointerMove={move}
      onPointerUp={up}
      onPointerCancel={up}
      aria-hidden="true"
    />
  );
}
