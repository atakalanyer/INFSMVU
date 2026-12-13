import { useCallback, useEffect, useLayoutEffect, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import Icon from './Icon';
import { averageColor, blurredBackdrop, clampFitOffset, drawFit, smartCrop } from '../../utils/photoSmart';

import { t as tt } from '../../i18n';
import { lockScroll } from '../../utils/scrollLock';
const clamp = (v, a, b) => Math.min(b, Math.max(a, v));
const MAX_SIDE = 2600;
const MIN_BOX = 64; // ekranda çerçevenin en küçük kenarı (px)
const MAX_ZOOM = 5;
const FIT_MIN = 0.6;
const FIT_MAX = 3;
const PAD = 24;
const ADJ0 = { brightness: 0, contrast: 0, saturation: 0 };
const ADJ_LIST = [
  { id: 'brightness', get label() { return tt('pce.brightness'); }, icon: 'sun' },
  { id: 'contrast', get label() { return tt('pce.contrast'); }, icon: 'layers' },
  { id: 'saturation', get label() { return tt('pce.saturation'); }, icon: 'sparkles' },
];
// -100…100 → çarpan
const fac = (v, k = 0.6) => 1 + (v / 100) * k;
const cssFilter = (a) => `brightness(${fac(a.brightness, 0.5)}) contrast(${fac(a.contrast)}) saturate(${fac(a.saturation, 1)})`;

/** Parlaklık/kontrast/doygunluğu piksellere uygular (her tarayıcıda aynı sonuç). */
function applyAdjust(ctx, w, h, a) {
  if (!a.brightness && !a.contrast && !a.saturation) return;
  const img = ctx.getImageData(0, 0, w, h);
  const d = img.data;
  const bf = fac(a.brightness, 0.5); const cf = fac(a.contrast); const sf = fac(a.saturation, 1);
  for (let i = 0; i < d.length; i += 4) {
    let r = d[i] * bf; let g = d[i + 1] * bf; let b = d[i + 2] * bf;
    r = (r - 128) * cf + 128; g = (g - 128) * cf + 128; b = (b - 128) * cf + 128;
    const y = 0.2126 * r + 0.7152 * g + 0.0722 * b;
    d[i] = clamp(y + (r - y) * sf, 0, 255);
    d[i + 1] = clamp(y + (g - y) * sf, 0, 255);
    d[i + 2] = clamp(y + (b - y) * sf, 0, 255);
  }
  ctx.putImageData(img, 0, 0);
}

/** Sonucun sitede nasıl görüneceği (kapak: profil başlığı, avatar: farklı boylarda daire). */
function LivePreview({ kind, canvasRef, aspect }) {
  if (kind === 'avatar') {
    return (
      <div className="pce-prev pce-prev--avatar" aria-label={tt('np.preview')}>
        <span className="pce-prev__label">{tt('np.preview')}</span>
        <div className="pce-prev__avs">
          <canvas ref={canvasRef} className="pce-prev__av pce-prev__av--lg" />
          <span className="pce-prev__mini" data-mirror="lg" />
          <span className="pce-prev__mini pce-prev__mini--sm" data-mirror="sm" />
        </div>
      </div>
    );
  }
  return (
    <div className={`pce-prev ${kind === 'cover' ? 'pce-prev--cover' : 'pce-prev--card'}`} aria-label={tt('np.preview')}>
      <span className="pce-prev__label">{tt('np.preview')}</span>
      <div className="pce-prev__frame" style={{ aspectRatio: String(aspect) }}>
        <canvas ref={canvasRef} />
        {kind === 'cover' && <><span className="pce-prev__avatar" /><span className="pce-prev__lines"><i /><i /></span></>}
      </div>
    </div>
  );
}

/**
 * Tam ekran fotoğraf düzenleyici (profil fotoğrafı, kapak, kulüp/etkinlik görselleri):
 *  - DOLDUR: fotoğrafın tamamı görünür; oranı sabit çerçeve fotoğrafın en ilgi çekici bölgesinde başlar.
 *    Çerçeveyi sürükle / köşelerden boyutlandır, yakınlaştır (kaydırıcı, tekerlek, iki parmak), ok tuşlarıyla kaydır.
 *  - SIĞDIR: fotoğraf bozulmadan çerçeveye yerleşir; kenarlar fotoğrafın bulanık hâli ya da ortalama rengiyle dolar.
 *    (Dikey fotoğraf + geniş kapak gibi oranı çok farklı durumlarda varsayılan budur.)
 *  - AYARLA: parlaklık, kontrast, doygunluk. Her an canlı önizleme.
 * source: File/Blob ya da görsel adresi. onDone(blob) JPEG döner. shape="round" ise yuvarlak çerçeve.
 */
export default function PhotoCropEditor({ open, source, aspect = 1, shape = 'rect', outWidth = 1024, onCancel, onDone }) {
  const stageRef = useRef(null);
  const canvasRef = useRef(null);
  const fitRef = useRef(null);
  const prevRef = useRef(null);
  const boxRef = useRef(null);
  const [work, setWork] = useState(null); // döndürülmüş çalışma tuvali
  const [assets, setAssets] = useState(null); // { backdrop, color }
  const [stage, setStage] = useState({ w: 320, h: 480 });
  const [mode, setMode] = useState('fill'); // 'fill' | 'fit'
  const [zoom, setZoom] = useState(1);
  const [pan, setPan] = useState({ x: 0, y: 0 }); // fotoğrafın sahnedeki sol-üst köşesi (px)
  const [box, setBox] = useState(null); // FOTOĞRAF piksellerinde { x, y, w, h }
  const [fit, setFit] = useState({ scale: 1, x: 0, y: 0, bg: 'blur' });
  const [tab, setTab] = useState('crop');
  const [adj, setAdj] = useState(ADJ0);
  const [adjKey, setAdjKey] = useState('brightness');
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);
  const [hint, setHint] = useState('');
  const drag = useRef(null);
  const busyRef = useRef(false); busyRef.current = busy;
  const cancelRef = useRef(onCancel); cancelRef.current = onCancel;
  const pointers = useRef(new Map());
  const pinch = useRef(null);
  const kind = shape === 'round' ? 'avatar' : aspect >= 2 ? 'cover' : 'card';

  // Kaynağı yükle
  useEffect(() => {
    if (!open || !source) return undefined;
    let dead = false;
    let url = '';
    setWork(null); setBox(null); setError(''); setZoom(1); setAdj(ADJ0); setTab('crop'); setHint('');
    (async () => {
      try {
        let blob = source;
        if (typeof source === 'string') {
          const res = await fetch(source, { mode: 'cors', cache: 'no-store' });
          if (!res.ok) throw new Error('fetch');
          blob = await res.blob();
        }
        url = URL.createObjectURL(blob);
        const img = await new Promise((resolve, reject) => { const i = new Image(); i.onload = () => resolve(i); i.onerror = reject; i.src = url; });
        const k = Math.min(1, MAX_SIDE / Math.max(img.naturalWidth, img.naturalHeight));
        const c = document.createElement('canvas');
        c.width = Math.max(1, Math.round(img.naturalWidth * k)); c.height = Math.max(1, Math.round(img.naturalHeight * k));
        c.getContext('2d').drawImage(img, 0, 0, c.width, c.height);
        if (!dead) setWork(c);
      } catch {
        if (!dead) setError(tt('pce.openFailed'));
      } finally { if (url) URL.revokeObjectURL(url); }
    })();
    return () => { dead = true; };
  }, [open, source]);

  // Sahne ölçüsü
  useLayoutEffect(() => {
    if (!open) return undefined;
    const el = stageRef.current;
    if (!el) return undefined;
    const measure = () => setStage({ w: Math.max(200, el.clientWidth), h: Math.max(200, el.clientHeight) });
    measure();
    const ro = typeof ResizeObserver !== 'undefined' ? new ResizeObserver(measure) : null;
    ro?.observe(el);
    return () => ro?.disconnect();
  }, [open, work]);

  const W = work?.width || 1;
  const H = work?.height || 1;
  const fitScale = Math.min((stage.w - PAD) / W, (stage.h - PAD) / H);
  const s = fitScale * zoom;
  const dw = W * s; const dh = H * s;
  const photoAspect = W / H;
  const mismatch = Math.max(aspect / photoAspect, photoAspect / aspect);
  const canFit = mismatch > 1.12;

  // Sığdır modunda çerçeve (ekran pikseli)
  const fw = Math.max(80, Math.min(stage.w - PAD * 2, (stage.h - PAD * 2) * aspect));
  const fh = fw / aspect;

  /** Fotoğrafı sahnede tut: sahneden küçükse ortala, büyükse kenar boşluğu bırakma. */
  const clampPan = useCallback((p, sc) => {
    const iw = W * sc; const ih = H * sc;
    const x = iw <= stage.w ? (stage.w - iw) / 2 : clamp(p.x, stage.w - iw, 0);
    const y = ih <= stage.h ? (stage.h - ih) / 2 : clamp(p.y, stage.h - ih, 0);
    return { x, y };
  }, [W, H, stage.w, stage.h]);

  // Yeni fotoğraf / oran: akıllı başlangıç bölgesi + uygun mod
  useEffect(() => {
    if (!work) return;
    setZoom(1);
    setBox(smartCrop(work, aspect));
    setAssets({ backdrop: blurredBackdrop(work), color: averageColor(work) });
    setFit({ scale: 1, x: 0, y: 0, bg: 'blur' });
    const pa = work.width / work.height;
    const mm = Math.max(aspect / pa, pa / aspect);
    const startFit = shape !== 'round' && mm >= 1.8 && aspect < 2; // geniş kapaklarda varsayılan: Doldur (bulanık kenar yok)
    setMode(startFit ? 'fit' : 'fill');
    if (shape !== 'round' && mm >= 1.8 && aspect < 2) {
      setHint(pa < aspect ? tt('pce.hintPortrait') : tt('pce.hintFit'));
    } else if (shape !== 'round' && mm > 1.12) {
      setHint(tt('pce.hintAuto'));
    }
  }, [work, aspect, shape]);
  useEffect(() => { setPan((p) => clampPan(p, s)); }, [clampPan, s]);
  useEffect(() => { if (!hint) return undefined; const t = setTimeout(() => setHint(''), 6000); return () => clearTimeout(t); }, [hint]);

  // DOLDUR: fotoğrafı ekrana çiz (ayarlar CSS filtresiyle canlı önizlenir)
  useEffect(() => {
    const c = canvasRef.current;
    if (!c || !work || mode !== 'fill') return;
    const dpr = Math.min(2, window.devicePixelRatio || 1);
    c.width = Math.max(1, Math.round(dw * dpr)); c.height = Math.max(1, Math.round(dh * dpr));
    const ctx = c.getContext('2d');
    ctx.imageSmoothingQuality = 'high';
    ctx.drawImage(work, 0, 0, c.width, c.height);
  }, [work, dw, dh, mode]);

  // SIĞDIR: çerçeveyi çiz
  useEffect(() => {
    const c = fitRef.current;
    if (!c || !work || mode !== 'fit' || !assets) return;
    const dpr = Math.min(2, window.devicePixelRatio || 1);
    c.width = Math.round(fw * dpr); c.height = Math.round(fh * dpr);
    drawFit(c.getContext('2d'), c.width, c.height, work, { scale: fit.scale, ox: fit.x, oy: fit.y, bg: fit.bg, backdrop: assets.backdrop, color: assets.color });
  }, [work, mode, fit, fw, fh, assets]);

  // Canlı önizleme (küçük tuval)
  useEffect(() => {
    const c = prevRef.current;
    if (!c || !work) return undefined;
    const raf = requestAnimationFrame(() => {
      const pw = kind === 'avatar' ? 96 : 240;
      const dpr = Math.min(2, window.devicePixelRatio || 1);
      c.width = Math.round(pw * dpr); c.height = Math.round((pw / aspect) * dpr);
      const ctx = c.getContext('2d');
      ctx.imageSmoothingQuality = 'high';
      if (mode === 'fit' && assets) drawFit(ctx, c.width, c.height, work, { scale: fit.scale, ox: fit.x, oy: fit.y, bg: fit.bg, backdrop: assets.backdrop, color: assets.color });
      else if (box) ctx.drawImage(work, box.x, box.y, box.w, box.h, 0, 0, c.width, c.height);
      c.style.filter = cssFilter(adj);
      // Küçük avatar kopyaları
      const host = c.parentElement;
      host?.querySelectorAll('[data-mirror]').forEach((el) => { el.style.backgroundImage = `url(${c.toDataURL('image/jpeg', 0.7)})`; el.style.filter = cssFilter(adj); });
    });
    return () => cancelAnimationFrame(raf);
  }, [work, box, mode, fit, assets, adj, aspect, kind]);

  /** Yakınlaştır (DOLDUR): verilen ekran noktası (yoksa çerçeve ortası) yerinde kalır. */
  const zoomTo = useCallback((nz, cx, cy) => {
    if (!box) return;
    const z = clamp(nz, 1, MAX_ZOOM);
    const ns = fitScale * z;
    const ax = cx ?? (box.x + box.w / 2) * s + pan.x;
    const ay = cy ?? (box.y + box.h / 2) * s + pan.y;
    const ix = (ax - pan.x) / s; const iy = (ay - pan.y) / s;
    const np = clampPan({ x: ax - ix * ns, y: ay - iy * ns }, ns);
    let b = box;
    const maxW = (stage.w - PAD) / ns; const maxH = (stage.h - PAD) / ns;
    if (b.w > maxW || b.h > maxH) {
      let w = Math.min(b.w, maxW); let h = w / aspect;
      if (h > maxH) { h = maxH; w = h * aspect; }
      const mx = b.x + b.w / 2; const my = b.y + b.h / 2;
      b = { w, h, x: clamp(mx - w / 2, 0, W - w), y: clamp(my - h / 2, 0, H - h) };
      setBox(b);
    }
    setZoom(z); setPan(np);
  }, [box, fitScale, s, pan, clampPan, stage.w, stage.h, aspect, W, H]);

  /** Yakınlaştır (SIĞDIR) */
  const fitZoom = useCallback((nz) => {
    if (!work) return;
    setFit((f) => {
      const scale = clamp(nz, FIT_MIN, FIT_MAX);
      return { ...f, scale, ...clampFitOffset({ x: f.x, y: f.y }, fw, fh, work, scale) };
    });
  }, [work, fw, fh]);

  const rotate = () => {
    if (!work) return;
    const c = document.createElement('canvas');
    c.width = work.height; c.height = work.width;
    const ctx = c.getContext('2d');
    ctx.translate(c.width / 2, c.height / 2);
    ctx.rotate(-Math.PI / 2);
    ctx.drawImage(work, -work.width / 2, -work.height / 2);
    setWork(c);
  };

  const autoAgain = () => {
    if (!work) return;
    if (mode === 'fill') { setZoom(1); setBox(smartCrop(work, aspect)); } else setFit((f) => ({ ...f, scale: 1, x: 0, y: 0 }));
  };

  /* ---------- Sürükleme: çerçeve (taşı / köşeden boyutlandır) ve fotoğraf (kaydır) ---------- */
  const start = (m) => (e) => {
    if (!box || pointers.current.size > 1) return;
    e.preventDefault(); e.stopPropagation();
    e.currentTarget.setPointerCapture?.(e.pointerId);
    drag.current = { mode: m, x: e.clientX, y: e.clientY, box: { ...box }, pan: { ...pan } };
  };
  const move = useCallback((e) => {
    const d = drag.current;
    if (!d || pinch.current) return;
    if (d.mode === 'fitpan') {
      setFit((f) => ({ ...f, ...clampFitOffset({ x: d.fit.x + (e.clientX - d.x) / fw, y: d.fit.y + (e.clientY - d.y) / fh }, fw, fh, work, f.scale) }));
      return;
    }
    const dx = (e.clientX - d.x) / s; const dy = (e.clientY - d.y) / s;
    const b = d.box;
    if (d.mode === 'pan') {
      setPan(clampPan({ x: d.pan.x + (e.clientX - d.x), y: d.pan.y + (e.clientY - d.y) }, s));
      return;
    }
    if (d.mode === 'move') {
      setBox({ ...b, x: clamp(b.x + dx, 0, W - b.w), y: clamp(b.y + dy, 0, H - b.h) });
      return;
    }
    // Köşeden boyutlandır: karşı köşe sabit, oran korunur
    const right = d.mode.includes('e'); const bottom = d.mode.includes('s');
    const ax = right ? b.x : b.x + b.w; const ay = bottom ? b.y : b.y + b.h;
    const rawW = right ? b.w + dx : b.w - dx;
    const rawH = bottom ? b.h + dy : b.h - dy;
    const minW = Math.max(MIN_BOX / s, (MIN_BOX / s) * aspect);
    let w = Math.max(rawW, rawH * aspect);
    const maxW = Math.min(right ? W - ax : ax, (bottom ? H - ay : ay) * aspect);
    w = clamp(w, Math.min(minW, maxW), Math.max(minW, maxW));
    const h = w / aspect;
    setBox({ x: right ? ax : ax - w, y: bottom ? ay : ay - h, w, h });
  }, [s, W, H, aspect, clampPan, fw, fh, work]);
  const end = () => { drag.current = null; };

  // Sahne: iki parmakla yakınlaştır, tek parmakla (yakınken) fotoğrafı kaydır, tekerlekle yakınlaştır
  const onStageDown = (e) => {
    pointers.current.set(e.pointerId, { x: e.clientX, y: e.clientY });
    if (pointers.current.size === 2) {
      const [a, b] = [...pointers.current.values()];
      pinch.current = { d: Math.hypot(a.x - b.x, a.y - b.y), z: mode === 'fit' ? fit.scale : zoom };
      drag.current = null;
    } else if (mode === 'fit' && e.target === fitRef.current) {
      e.currentTarget.setPointerCapture?.(e.pointerId);
      drag.current = { mode: 'fitpan', x: e.clientX, y: e.clientY, fit: { ...fit } };
    } else if (mode === 'fill' && zoom > 1 && e.target === canvasRef.current) {
      e.currentTarget.setPointerCapture?.(e.pointerId);
      drag.current = { mode: 'pan', x: e.clientX, y: e.clientY, box: { ...box }, pan: { ...pan } };
    }
  };
  const onStageMove = (e) => {
    if (!pointers.current.has(e.pointerId)) return;
    pointers.current.set(e.pointerId, { x: e.clientX, y: e.clientY });
    if (pinch.current && pointers.current.size === 2) {
      const [a, b] = [...pointers.current.values()];
      const ratio = Math.hypot(a.x - b.x, a.y - b.y) / (pinch.current.d || 1);
      if (mode === 'fit') { fitZoom(pinch.current.z * ratio); return; }
      const r = stageRef.current.getBoundingClientRect();
      zoomTo(pinch.current.z * ratio, (a.x + b.x) / 2 - r.left, (a.y + b.y) / 2 - r.top);
      return;
    }
    move(e);
  };
  const onStageUp = (e) => {
    pointers.current.delete(e.pointerId);
    if (pointers.current.size < 2) pinch.current = null;
    if (!pointers.current.size) end();
  };
  useEffect(() => {
    const el = stageRef.current;
    if (!open || !el) return undefined;
    const onWheel = (e) => {
      e.preventDefault();
      const k = e.deltaY < 0 ? 1.12 : 1 / 1.12;
      if (mode === 'fit') { fitZoom(fit.scale * k); return; }
      const r = el.getBoundingClientRect();
      zoomTo(zoom * k, e.clientX - r.left, e.clientY - r.top);
    };
    el.addEventListener('wheel', onWheel, { passive: false });
    return () => el.removeEventListener('wheel', onWheel);
  }, [open, zoom, zoomTo, mode, fit.scale, fitZoom]);

  // Klavye: çerçeve odaktayken ok tuşlarıyla kaydır (Shift: hızlı)
  const onBoxKey = (e) => {
    if (!box) return;
    const step = (e.shiftKey ? 0.1 : 0.02) * Math.max(box.w, box.h);
    const map = { ArrowLeft: [-step, 0], ArrowRight: [step, 0], ArrowUp: [0, -step], ArrowDown: [0, step] };
    const m = map[e.key];
    if (!m) return;
    e.preventDefault();
    setBox((b) => ({ ...b, x: clamp(b.x + m[0], 0, W - b.w), y: clamp(b.y + m[1], 0, H - b.h) }));
  };

  const finish = async () => {
    if (!work || busy || (mode === 'fill' && !box)) return;
    setBusy(true); setError('');
    try {
      const c = document.createElement('canvas');
      const ctx = c.getContext('2d');
      ctx.imageSmoothingQuality = 'high';
      if (mode === 'fit') {
        c.width = Math.round(outWidth); c.height = Math.round(outWidth / aspect);
        drawFit(ctx, c.width, c.height, work, { scale: fit.scale, ox: fit.x, oy: fit.y, bg: fit.bg, backdrop: assets?.backdrop, color: assets?.color });
      } else {
        const ow = Math.round(Math.min(outWidth, box.w)); const oh = Math.round(ow / aspect);
        c.width = Math.max(64, ow); c.height = Math.max(64, oh);
        ctx.drawImage(work, box.x, box.y, box.w, box.h, 0, 0, c.width, c.height);
      }
      applyAdjust(ctx, c.width, c.height, adj);
      const blob = await new Promise((res) => c.toBlob(res, 'image/jpeg', 0.92));
      if (!blob) throw new Error('blob');
      await onDone(blob, { aspect, mode });
    } catch (e) {
      setError(e?.message && e.message !== 'blob' ? e.message : tt('pce.processFailed'));
    } finally { setBusy(false); }
  };

  useEffect(() => {
    if (!open) return undefined;
    const onKey = (e) => { if (e.key === 'Escape' && !busyRef.current) { e.stopPropagation(); cancelRef.current?.(); } };
    document.addEventListener('keydown', onKey, true);
    const unlockScroll = lockScroll();
    return () => { document.removeEventListener('keydown', onKey, true); unlockScroll(); };
  }, [open]);

  if (!open) return null;

  const bd = box ? { left: pan.x + box.x * s, top: pan.y + box.y * s, width: box.w * s, height: box.h * s } : null;
  const cur = ADJ_LIST.find((a) => a.id === adjKey);
  const changed = adj.brightness || adj.contrast || adj.saturation;
  const zVal = mode === 'fit' ? fit.scale : zoom;

  return createPortal(
    <div className="pce" role="dialog" aria-modal="true" aria-label={kind === 'avatar' ? tt('pce.editAvatar') : tt('pce.editPhoto')}>
      <div className="pce__top">
        <strong>{kind === 'avatar' ? tt('ep.avatar') : kind === 'cover' ? tt('pce.cover') : tt('pce.image')}</strong>
        {work && (canFit || kind !== 'avatar') && tab === 'crop' && (
          <div className="pce__modes" role="radiogroup" aria-label={tt('pce.layout')}>
            <button type="button" role="radio" aria-checked={mode === 'fill'} className={mode === 'fill' ? 'is-on' : ''} onClick={() => { setMode('fill'); setHint(''); }}>
              <Icon name="crop" size={16} /> {tt('pce.fill')}
            </button>
            <button type="button" role="radio" aria-checked={mode === 'fit'} className={mode === 'fit' ? 'is-on' : ''} onClick={() => { setMode('fit'); setHint(''); }}>
              <Icon name="shrink" size={16} /> {tt('pce.fit')}
            </button>
          </div>
        )}
      </div>

      <div className="pce__main">
        <div
          className={`pce__stage ${mode === 'fill' && zoom > 1 ? 'is-zoomed' : ''} ${mode === 'fit' ? 'is-fit' : ''}`}
          ref={stageRef}
          onPointerDown={onStageDown}
          onPointerMove={onStageMove}
          onPointerUp={onStageUp}
          onPointerCancel={onStageUp}
        >
          {!work && !error && <span className="spinner spinner--lg" aria-label={tt('common.loading')} />}
          {error && <p className="pce__error" role="alert">{error}</p>}
          {work && mode === 'fill' && (
            <>
              <canvas ref={canvasRef} className="pce__canvas" style={{ left: pan.x, top: pan.y, width: dw, height: dh, filter: cssFilter(adj) }} aria-label={tt('dm.photo')} />
              {bd && (
                <div
                  ref={boxRef}
                  className={`pce__box ${shape === 'round' ? 'is-round' : ''} ${tab === 'adjust' ? 'is-quiet' : ''}`}
                  style={bd}
                  tabIndex={0}
                  role="slider"
                  aria-label={tt('pce.frameAria')}
                  aria-valuenow={Math.round(box.x)}
                  onKeyDown={onBoxKey}
                  onPointerDown={start('move')} onPointerMove={move} onPointerUp={end} onPointerCancel={end}
                >
                  {shape !== 'round' && <><i className="pce__g pce__g--v1" /><i className="pce__g pce__g--v2" /><i className="pce__g pce__g--h1" /><i className="pce__g pce__g--h2" /></>}
                  {tab === 'crop' && ['nw', 'ne', 'sw', 'se'].map((m) => (
                    <span key={m} className={`pce__h pce__h--${m}`} onPointerDown={start(m)} onPointerMove={move} onPointerUp={end} onPointerCancel={end} role="presentation" />
                  ))}
                </div>
              )}
            </>
          )}
          {work && mode === 'fit' && (
            <div className={`pce__fit ${shape === 'round' ? 'is-round' : ''}`} style={{ width: fw, height: fh }}>
              <canvas ref={fitRef} style={{ width: fw, height: fh, filter: cssFilter(adj) }} aria-label={tt('pce.fitAria')} />
              <span className="pce__fit-tip" aria-hidden="true"><Icon name="move" size={14} /> {tt('pce.dragZoom')}</span>
            </div>
          )}
          {hint && <p className="pce__hint" role="status"><Icon name="sparkles" size={15} /> {hint}</p>}
        </div>

        {work && <LivePreview kind={kind} canvasRef={prevRef} aspect={aspect} />}
      </div>

      <div className="pce__panel">
        {tab === 'crop' ? (
          <>
            {mode === 'fit' && (
              <div className="pce__chips pce__chips--bg" role="radiogroup" aria-label={tt('pce.edgeFill')}>
                <button type="button" role="radio" aria-checked={fit.bg === 'blur'} className={fit.bg === 'blur' ? 'is-on' : ''} onClick={() => setFit((f) => ({ ...f, bg: 'blur' }))}>
                  <span className="pce__sw pce__sw--blur" /> {tt('pce.blurEdge')}
                </button>
                <button type="button" role="radio" aria-checked={fit.bg === 'color'} className={fit.bg === 'color' ? 'is-on' : ''} onClick={() => setFit((f) => ({ ...f, bg: 'color' }))}>
                  <span className="pce__sw" style={{ background: assets?.color }} /> {tt('pce.photoColor')}
                </button>
              </div>
            )}
            <div className="pce__row">
              <button type="button" className="pce__rot" onClick={rotate} disabled={!work || busy} aria-label={tt('pce.rotate90')} title={tt('pce.rotate')}><Icon name="rotateCw" size={21} /></button>
              <button type="button" className="pce__zbtn" onClick={() => (mode === 'fit' ? fitZoom(fit.scale / 1.2) : zoomTo(zoom / 1.25))} disabled={!work || (mode === 'fill' ? zoom <= 1 : fit.scale <= FIT_MIN)} aria-label={tt('pce.zoomOut')}><Icon name="minus" size={18} /></button>
              <input
                className="pce__range" type="range"
                min={mode === 'fit' ? FIT_MIN : 1} max={mode === 'fit' ? FIT_MAX : MAX_ZOOM} step="0.01" value={zVal}
                onChange={(e) => (mode === 'fit' ? fitZoom(Number(e.target.value)) : zoomTo(Number(e.target.value)))}
                disabled={!work} aria-label={tt('pce.zoom')}
              />
              <button type="button" className="pce__zbtn" onClick={() => (mode === 'fit' ? fitZoom(fit.scale * 1.2) : zoomTo(zoom * 1.25))} disabled={!work || (mode === 'fill' ? zoom >= MAX_ZOOM : fit.scale >= FIT_MAX)} aria-label={tt('pce.zoomIn')}><Icon name="plus" size={18} /></button>
              <button type="button" className="pce__rot" onClick={autoAgain} disabled={!work} aria-label={tt('pce.auto')} title={tt('pce.auto')}><Icon name="wand" size={20} /></button>
            </div>
          </>
        ) : (
          <div className="pce__adj">
            <div className="pce__chips" role="tablist" aria-label={tt('pce.adjust')}>
              {ADJ_LIST.map((a) => (
                <button key={a.id} type="button" role="tab" aria-selected={adjKey === a.id} className={adjKey === a.id ? 'is-on' : ''} onClick={() => setAdjKey(a.id)}>
                  <Icon name={a.icon} size={16} /> {a.label}{adj[a.id] ? <i className="pce__dot" aria-hidden="true" /> : null}
                </button>
              ))}
            </div>
            <div className="pce__row">
              <span className="pce__val" aria-hidden="true">{adj[adjKey] > 0 ? '+' : ''}{adj[adjKey]}</span>
              <input
                className="pce__range"
                type="range" min="-100" max="100" step="1"
                value={adj[adjKey]}
                onChange={(e) => setAdj((p) => ({ ...p, [adjKey]: Number(e.target.value) }))}
                onDoubleClick={() => setAdj((p) => ({ ...p, [adjKey]: 0 }))}
                aria-label={cur.label}
              />
              <button type="button" className="pce__reset" onClick={() => setAdj(ADJ0)} disabled={!changed}>{tt('pce.reset')}</button>
            </div>
          </div>
        )}
      </div>

      <div className="pce__bar">
        <button type="button" className="pce__txt" onClick={onCancel} disabled={busy}>{tt('common.cancel')}</button>
        <div className="pce__tabs" role="tablist" aria-label={tt('pce.editing')}>
          <button type="button" role="tab" aria-selected={tab === 'crop'} className={tab === 'crop' ? 'is-on' : ''} onClick={() => setTab('crop')}>{tt('pce.crop')}</button>
          <button type="button" role="tab" aria-selected={tab === 'adjust'} className={tab === 'adjust' ? 'is-on' : ''} onClick={() => setTab('adjust')}>{tt('pce.adjust')}</button>
        </div>
        <button type="button" className="pce__txt pce__txt--ok" onClick={finish} disabled={!work || (mode === 'fill' && !box) || busy}>{busy ? tt('common.saving') : tt('pce.done')}</button>
      </div>
    </div>,
    document.body
  );
}
