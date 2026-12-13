import { memo, useCallback, useEffect, useLayoutEffect, useRef, useState } from 'react';
import { PAGE_H, PAGE_W } from '../../lib/oa';
import {
  HL_ALPHA, drawItem, eraseSegment, hits, itemInLasso, itemInRect, moveItem, paperIsDark, r1, recognize, renderPage, scaleItem, simplify, uid, unionBox,
} from './engine';

const MAX_CANVAS_W = 2600;
const HOLD_MS = 600;

/**
 * Tek defter sayfası. İki katman:
 *  - alt tuval: kâğıt + PDF + kayıtlı öğeler (yalnız veri değişince çizilir)
 *  - canlı tuval: çizilmekte olan çizgi, silgi imleci, seçim kutusu, taşınan öğeler (her karede, requestAnimationFrame)
 * Dokunma: Pointer Events. Tuvalde `touch-action: none` → tarayıcı kaydırma/yakınlaştırma yapmaz; kaydırmayı biz yaparız:
 *  - "Yalnız kalem" açıkken: kalem çizer, parmak sayfayı kaydırır (avuç içi reddi).
 *  - El aracında: parmak/fare kaydırır.  - İki parmak: üst bileşen yakınlaştırır/kaydırır (çizim iptal).
 */
function PageCanvas({
  page, kagit, paper, cssW, tool, eraserMode, selMode, color, width, penOnly, autoShape, images, bg,
  onCommit, onTextEdit, selection, setSelection, onVisible, onPenSeen, index, scrollRef,
}) {
  const wrapRef = useRef(null);
  const baseRef = useRef(null);
  const liveRef = useRef(null);
  const hlRef = useRef(null);
  const [near, setNear] = useState(index < 2);
  const k = cssW / PAGE_W;
  const cssH = PAGE_H * k;
  const dpr = Math.min(window.devicePixelRatio || 1, MAX_CANVAS_W / cssW);
  const st = useRef({ pointers: new Map() });
  const raf = useRef(0);
  const darkPaper = paperIsDark(paper?.renk);
  const items = () => page.veri?.items || [];

  // Görünürlük (sanallaştırma + "şu anki sayfa")
  useEffect(() => {
    const el = wrapRef.current;
    if (!el) return undefined;
    const io = new IntersectionObserver((ents) => ents.forEach((e) => setNear(e.isIntersecting)), { rootMargin: '900px 0px' });
    const io2 = new IntersectionObserver((ents) => ents.forEach((e) => { if (e.isIntersecting) onVisible(index, e.intersectionRatio); }), { threshold: [0.35, 0.6, 0.9] });
    io.observe(el); io2.observe(el);
    return () => { io.disconnect(); io2.disconnect(); };
  }, [index, onVisible]);

  /** Alt tuvali çiz (isteğe bağlı: bazı öğeleri atla / geçici öğe listesi kullan). */
  const renderBase = useCallback((opts = {}) => {
    const c = baseRef.current;
    if (!c || !c.width) return;
    if (!hlRef.current) hlRef.current = document.createElement('canvas');
    const g = c.getContext('2d');
    g.setTransform(1, 0, 0, 1, 0, 0);
    const pg = opts.items ? { veri: { items: opts.items } } : page;
    renderPage(g, pg, kagit, k * dpr, { images, bg, skip: opts.skip, paper, hlCanvas: hlRef.current });
  }, [page, kagit, k, dpr, images, bg, paper]);

  useLayoutEffect(() => {
    const c = baseRef.current; const l = liveRef.current;
    if (!c || !l) return;
    if (!near) { c.width = 0; c.height = 0; l.width = 0; l.height = 0; if (hlRef.current) { hlRef.current.width = 0; hlRef.current.height = 0; } return; }
    const W = Math.round(cssW * dpr); const H = Math.round(cssH * dpr);
    if (c.width !== W || c.height !== H) { c.width = W; c.height = H; }
    if (l.width !== W || l.height !== H) { l.width = W; l.height = H; }
    const s = st.current;
    renderBase({ skip: s.hidden || null, items: s.work || null });
    drawLive();
  }, [near, cssW, cssH, dpr, renderBase]); // eslint-disable-line react-hooks/exhaustive-deps

  // Seçim değişince (ör. araç çubuğundan renk/sil) canlı katmanı yenile
  useEffect(() => { drawLive(); }); // eslint-disable-line react-hooks/exhaustive-deps

  const toPage = (e) => {
    const r = liveRef.current.getBoundingClientRect();
    return { x: ((e.clientX - r.left) / r.width) * PAGE_W, y: ((e.clientY - r.top) / r.height) * PAGE_H };
  };

  const selItems = () => (selection?.pageId === page.id ? items().filter((it) => selection.ids.includes(it.id)) : []);
  const selTransform = (it) => {
    const s = st.current;
    let x = it;
    if (s.drag) x = moveItem(x, s.drag.dx, s.drag.dy);
    if (s.resize) x = scaleItem(x, s.resize.s, s.resize.ox, s.resize.oy);
    return x;
  };

  /** Canlı katman: o an çizilen çizgi, şekil önizlemesi, kement/dikdörtgen, seçim ve tutamaç, silgi imleci. */
  function drawLive() {
    const c = liveRef.current;
    if (!c || !c.width) return;
    const g = c.getContext('2d');
    g.setTransform(1, 0, 0, 1, 0, 0);
    g.clearRect(0, 0, c.width, c.height);
    const kk = k * dpr;
    const s = st.current;
    if (s.stroke) {
      const it = s.preview || s.stroke;
      if (it.tool === 'hl') {
        g.save(); g.globalAlpha = darkPaper ? 0.45 : HL_ALPHA;
        drawItem(g, it, kk, { hlLayer: true });
        g.restore();
      } else drawItem(g, it, kk, { darkPaper, images });
    }
    if (s.lasso) {
      g.save(); g.setLineDash([6 * dpr, 5 * dpr]); g.strokeStyle = '#2563eb'; g.lineWidth = 1.5 * dpr; g.fillStyle = 'rgba(37,99,235,.07)';
      g.beginPath(); for (let i = 0; i < s.lasso.length; i += 2) { const x = s.lasso[i] * kk; const y = s.lasso[i + 1] * kk; if (i) g.lineTo(x, y); else g.moveTo(x, y); }
      g.closePath(); g.fill(); g.stroke(); g.restore();
    }
    if (s.rectSel) {
      const r = s.rectSel;
      g.save(); g.setLineDash([6 * dpr, 5 * dpr]); g.strokeStyle = '#2563eb'; g.lineWidth = 1.5 * dpr; g.fillStyle = 'rgba(37,99,235,.07)';
      g.fillRect(Math.min(r.x0, r.x1) * kk, Math.min(r.y0, r.y1) * kk, Math.abs(r.x1 - r.x0) * kk, Math.abs(r.y1 - r.y0) * kk);
      g.strokeRect(Math.min(r.x0, r.x1) * kk, Math.min(r.y0, r.y1) * kk, Math.abs(r.x1 - r.x0) * kk, Math.abs(r.y1 - r.y0) * kk);
      g.restore();
    }
    const sel = selItems();
    if (sel.length) {
      const shown = sel.map(selTransform);
      if (s.hidden) shown.forEach((it) => drawItem(g, it, kk, { darkPaper, images }));
      const b = unionBox(shown);
      const pad = 6;
      g.save(); g.setLineDash([5 * dpr, 4 * dpr]); g.strokeStyle = '#2563eb'; g.lineWidth = 1.5 * dpr;
      g.strokeRect((b.x0 - pad) * kk, (b.y0 - pad) * kk, (b.x1 - b.x0 + pad * 2) * kk, (b.y1 - b.y0 + pad * 2) * kk);
      g.setLineDash([]); g.fillStyle = '#fff';
      const hx = (b.x1 + pad) * kk; const hy = (b.y1 + pad) * kk; const hr = 7 * dpr;
      g.beginPath(); g.arc(hx, hy, hr, 0, Math.PI * 2); g.fill(); g.stroke();
      g.restore();
    }
    if (s.eraserAt) {
      g.save(); g.strokeStyle = 'rgba(100,116,139,.9)'; g.fillStyle = 'rgba(148,163,184,.12)'; g.lineWidth = 1.2 * dpr;
      g.beginPath(); g.arc(s.eraserAt.x * kk, s.eraserAt.y * kk, s.eraserR * kk, 0, Math.PI * 2); g.fill(); g.stroke(); g.restore();
    }
  }
  const scheduleLive = () => {
    if (raf.current) return;
    raf.current = requestAnimationFrame(() => { raf.current = 0; drawLive(); });
  };
  useEffect(() => () => cancelAnimationFrame(raf.current), []);

  const nearHandle = (pt) => {
    const sel = selItems();
    if (!sel.length) return null;
    const b = unionBox(sel);
    const tol = 22 / (k || 1);
    if (Math.hypot(pt.x - (b.x1 + 6), pt.y - (b.y1 + 6)) <= tol) return b;
    return null;
  };
  const insideSelection = (pt) => {
    const sel = selItems();
    if (!sel.length) return false;
    const b = unionBox(sel);
    return pt.x >= b.x0 - 10 && pt.x <= b.x1 + 10 && pt.y >= b.y0 - 10 && pt.y <= b.y1 + 10;
  };

  /* ---------------- Kaydırma (parmak / el aracı) ---------------- */
  const startPan = (e) => {
    const s = st.current;
    s.pan = { x: e.clientX, y: e.clientY, t: performance.now(), vx: 0, vy: 0 };
    cancelAnimationFrame(s.inertia);
  };
  const doPan = (e) => {
    const s = st.current; const el = scrollRef?.current;
    if (!s.pan || !el) return;
    const dx = e.clientX - s.pan.x; const dy = e.clientY - s.pan.y; const now = performance.now(); const dt = Math.max(1, now - s.pan.t);
    el.scrollLeft -= dx; el.scrollTop -= dy;
    s.pan = { x: e.clientX, y: e.clientY, t: now, vx: 0.8 * (dx / dt) + 0.2 * s.pan.vx, vy: 0.8 * (dy / dt) + 0.2 * s.pan.vy };
  };
  const endPan = () => {
    const s = st.current; const el = scrollRef?.current;
    if (!s.pan || !el) { s.pan = null; return; }
    let { vx, vy } = s.pan; s.pan = null;
    const step = () => {
      vx *= 0.94; vy *= 0.94;
      if (Math.abs(vx) < 0.02 && Math.abs(vy) < 0.02) return;
      el.scrollLeft -= vx * 16; el.scrollTop -= vy * 16;
      s.inertia = requestAnimationFrame(step);
    };
    s.inertia = requestAnimationFrame(step);
  };

  const cancelGesture = () => {
    const s = st.current;
    clearTimeout(s.holdTimer);
    s.stroke = null; s.preview = null; s.lasso = null; s.rectSel = null; s.active = null;
    if (s.erasing || s.work) { s.erasing = null; s.work = null; renderBase(); }
    if (s.hidden) { s.hidden = null; s.drag = null; s.resize = null; renderBase(); }
    drawLive();
  };

  /* ---------------- İşaretçi olayları ---------------- */
  const capture = (e) => { try { e.currentTarget.setPointerCapture(e.pointerId); } catch { /* sentetik/iptal edilmiş işaretçi */ } };
  const down = (e) => {
    const s = st.current;
    if (e.pointerType === 'mouse' && e.button !== 0) return;
    if (e.pointerType === 'pen') onPenSeen?.();
    s.pointers.set(e.pointerId, e.pointerType);
    const touches = [...s.pointers.values()].filter((x) => x === 'touch').length;
    if (e.pointerType === 'touch' && touches >= 2) { cancelGesture(); s.pan = null; return; } // iki parmak: yakınlaştırma (üst bileşen)
    if (e.pointerType === 'touch' && (penOnly || tool === 'hand')) { capture(e); s.active = e.pointerId; s.mode = 'pan'; startPan(e); return; }
    if (tool === 'hand') { capture(e); s.active = e.pointerId; s.mode = 'pan'; startPan(e); return; }
    if (s.active != null && s.active !== e.pointerId) return;
    e.preventDefault();
    const pt = toPage(e);
    capture(e);
    s.active = e.pointerId; s.mode = tool; s.start = pt; s.moved = false;
    const pr = e.pointerType === 'pen' ? (e.pressure || 0.5) : 0.5;
    if (tool === 'pen' || tool === 'hl') {
      if (selection) setSelection(null);
      s.stroke = { id: uid(), t: 's', tool, c: color, w: tool === 'hl' ? width * 5 : width, p: [r1(pt.x), r1(pt.y), pr], pr: e.pointerType === 'pen' };
      s.hold = { x: pt.x, y: pt.y };
      armHold();
      scheduleLive();
    } else if (tool === 'eraser') {
      s.eraserR = Math.max(6, width * 3);
      if (eraserMode === 'pixel') s.work = items().slice(); else s.erasing = new Set();
      eraseAt(pt);
    } else if (tool === 'lasso') {
      const hb = nearHandle(pt);
      if (hb) { s.resizeFrom = { b: hb }; s.resize = { s: 1, ox: hb.x0, oy: hb.y0 }; hideSelection(); }
      else if (insideSelection(pt)) { s.dragFrom = pt; s.drag = { dx: 0, dy: 0 }; hideSelection(); }
      else {
        if (selection) setSelection(null);
        if (selMode === 'rect') s.rectSel = { x0: pt.x, y0: pt.y, x1: pt.x, y1: pt.y }; else s.lasso = [pt.x, pt.y];
      }
      scheduleLive();
    } else if (tool === 'text') {
      const hit = [...items()].reverse().find((it) => it.t === 'text' && hits(it, pt.x, pt.y, 4));
      onTextEdit(page.id, hit || { id: uid(), t: 'text', x: r1(Math.min(pt.x, PAGE_W - 160)), y: r1(pt.y - 14), w: Math.max(160, Math.min(560, PAGE_W - pt.x - 30)), s: 28, c: color, txt: '' }, !hit);
      s.active = null;
    }
  };

  const hideSelection = () => {
    const s = st.current;
    s.hidden = new Set(selection.ids);
    renderBase({ skip: s.hidden });
  };

  const armHold = () => {
    const s = st.current;
    clearTimeout(s.holdTimer);
    if (!autoShape) return;
    s.holdTimer = setTimeout(() => {
      if (!s.stroke || s.stroke.tool !== 'pen') return;
      const shape = recognize({ ...s.stroke, p: simplify(s.stroke.p, 0.8) });
      if (shape) { s.preview = shape; s.shapeLocked = true; scheduleLive(); }
    }, HOLD_MS);
  };

  const eraseAt = (pt) => {
    const s = st.current;
    s.eraserAt = pt;
    if (s.work) {
      let changed = false; const next = [];
      for (const it of s.work) {
        const r = eraseSegment(it, pt.x, pt.y, s.eraserR);
        if (r) { changed = true; next.push(...r); } else next.push(it);
      }
      if (changed) { s.work = next; s.workChanged = true; renderBase({ items: next }); }
    } else if (s.erasing) {
      let changed = false;
      items().forEach((it) => { if (!s.erasing.has(it.id) && hits(it, pt.x, pt.y, s.eraserR)) { s.erasing.add(it.id); changed = true; } });
      if (changed) renderBase({ skip: s.erasing });
    }
    scheduleLive();
  };

  const move = (e) => {
    const s = st.current;
    if (tool === 'eraser' && s.active == null && e.pointerType !== 'touch') { s.eraserR = Math.max(6, width * 3); s.eraserAt = toPage(e); scheduleLive(); return; }
    if (s.active !== e.pointerId) return;
    if (s.mode === 'pan') { doPan(e); return; }
    e.preventDefault();
    const evs = e.getCoalescedEvents ? e.getCoalescedEvents() : [];
    const list = evs.length ? evs : [e];
    if (s.stroke) {
      if (s.shapeLocked) {
        // Şekil kilitliyken sürüklemek şekli büyütür (Samsung Notes davranışı)
        const pt = toPage(e);
        const sh = s.preview;
        if (sh.t === 'line') s.preview = { ...sh, x2: r1(pt.x), y2: r1(pt.y) };
        else s.preview = { ...sh, x2: r1(pt.x), y2: r1(pt.y) };
        scheduleLive();
        return;
      }
      const p = s.stroke.p;
      for (const ev of list) {
        const pt = toPage(ev);
        const pr = ev.pointerType === 'pen' ? (ev.pressure || 0.5) : 0.5;
        if (Math.hypot(pt.x - p[p.length - 3], pt.y - p[p.length - 2]) < 0.5) continue;
        p.push(r1(pt.x), r1(pt.y), Math.round(pr * 100) / 100);
      }
      // Basılı tutma: yalnızca kalem gerçekten durursa (küçük titremeler sayılmaz)
      const last = { x: p[p.length - 3], y: p[p.length - 2] };
      if (Math.hypot(last.x - s.hold.x, last.y - s.hold.y) > 4) { s.hold = last; armHold(); }
      scheduleLive();
    } else if (s.work || s.erasing) {
      for (const ev of list) eraseAt(toPage(ev));
    } else if (s.lasso) {
      const pt = toPage(e); s.lasso.push(r1(pt.x), r1(pt.y)); scheduleLive();
    } else if (s.rectSel) {
      const pt = toPage(e); s.rectSel.x1 = pt.x; s.rectSel.y1 = pt.y; scheduleLive();
    } else if (s.drag) {
      const pt = toPage(e); s.drag = { dx: r1(pt.x - s.dragFrom.x), dy: r1(pt.y - s.dragFrom.y) }; s.moved = true; scheduleLive();
    } else if (s.resize) {
      const pt = toPage(e); const b = s.resizeFrom.b;
      const sx = (pt.x - b.x0) / Math.max(1, b.x1 - b.x0); const sy = (pt.y - b.y0) / Math.max(1, b.y1 - b.y0);
      s.resize = { ...s.resize, s: Math.max(0.15, Math.min(6, Math.max(sx, sy))) }; s.moved = true; scheduleLive();
    }
  };

  const up = (e) => {
    const s = st.current;
    s.pointers.delete(e.pointerId);
    if (s.active !== e.pointerId) return;
    s.active = null;
    clearTimeout(s.holdTimer);
    if (s.mode === 'pan') { if (e.type === 'pointerup') endPan(); else s.pan = null; return; }
    if (e.type === 'pointercancel') { cancelGesture(); return; }
    if (s.stroke) {
      let item = s.preview || { ...s.stroke, p: simplify(s.stroke.p, s.stroke.tool === 'hl' ? 0.6 : 0.3) };
      if (!s.preview && autoShape && s.stroke.tool === 'pen') item = recognize(item) || item;
      s.stroke = null; s.preview = null; s.shapeLocked = false;
      onCommit(page.id, [...items(), item]);
      drawLive();
    } else if (s.work) {
      const next = s.work; const changed = s.workChanged; s.work = null; s.workChanged = false;
      s.eraserAt = e.pointerType === 'mouse' ? s.eraserAt : null;
      if (changed) onCommit(page.id, next); else renderBase();
      drawLive();
    } else if (s.erasing) {
      const gone = s.erasing; s.erasing = null; s.eraserAt = e.pointerType === 'mouse' ? s.eraserAt : null;
      if (gone.size) onCommit(page.id, items().filter((it) => !gone.has(it.id)));
      drawLive();
    } else if (s.lasso || s.rectSel) {
      const poly = s.lasso; const rect = s.rectSel; s.lasso = null; s.rectSel = null;
      let ids = [];
      if (poly && poly.length >= 6) ids = items().filter((it) => itemInLasso(it, poly)).map((it) => it.id);
      if (rect && Math.abs(rect.x1 - rect.x0) + Math.abs(rect.y1 - rect.y0) > 6) ids = items().filter((it) => itemInRect(it, rect)).map((it) => it.id);
      if (!ids.length && s.start) {
        // Dokunma (sürüklemeden): üstteki öğeyi seç; metinse düzenle
        const hit = [...items()].reverse().find((it) => hits(it, s.start.x, s.start.y, 6));
        if (hit?.t === 'text' && poly && poly.length <= 8 && !rect) { onTextEdit(page.id, hit, false); drawLive(); return; }
        if (hit) ids = [hit.id];
      }
      setSelection(ids.length ? { pageId: page.id, ids } : null);
      drawLive();
    } else if (s.drag || s.resize) {
      const { drag, resize, moved } = s;
      s.drag = null; s.resize = null; s.dragFrom = null; s.resizeFrom = null; s.hidden = null;
      const ids = selection?.ids || [];
      if (moved) {
        onCommit(page.id, items().map((it) => {
          if (!ids.includes(it.id)) return it;
          let x = it;
          if (drag) x = moveItem(x, drag.dx, drag.dy);
          if (resize) x = scaleItem(x, resize.s, resize.ox, resize.oy);
          return x;
        }));
      } else {
        renderBase();
        // Seçili metne dokunuldu: düzenle
        const one = ids.length === 1 && items().find((it) => it.id === ids[0]);
        if (one?.t === 'text' && drag) onTextEdit(page.id, one, false);
      }
      drawLive();
    }
  };

  const leave = (e) => {
    const s = st.current;
    if (e.pointerType !== 'touch' && s.eraserAt && s.active == null) { s.eraserAt = null; scheduleLive(); }
  };

  return (
    <div ref={wrapRef} className={`nb-page nb-paper--${paper?.renk || 'beyaz'}`} style={{ width: cssW, height: cssH }} data-page={index}>
      <canvas ref={baseRef} className="nb-page__base" style={{ width: cssW, height: cssH }} aria-hidden="true" />
      <canvas
        ref={liveRef}
        className={`nb-page__live nb-cur--${tool}`}
        style={{ width: cssW, height: cssH }}
        onPointerDown={down}
        onPointerMove={move}
        onPointerUp={up}
        onPointerCancel={up}
        onPointerLeave={leave}
        onContextMenu={(e) => e.preventDefault()}
        role="img"
        aria-label={`Sayfa ${index + 1}`}
      />
      <span className="nb-page__no" aria-hidden="true">{index + 1}</span>
    </div>
  );
}

export default memo(PageCanvas);
