import { useCallback, useEffect, useLayoutEffect, useRef, useState } from 'react';
import Modal from './Modal';
import Icon from './Icon';

import { t as tt } from '../../i18n';
const MAX_ZOOM = 4;
const clamp = (v, a, b) => Math.min(b, Math.max(a, v));

/** Gönderi fotoğrafları için hazır oranlar (Instagram / LinkedIn gibi). value: null = fotoğrafın kendi oranı */
export const POST_ASPECTS = [
  { id: 'orig', get label() { return tt('crp.original'); }, value: null },
  { id: '1:1', label: '1:1', value: 1 },
  { id: '4:5', label: '4:5', value: 4 / 5 },
  { id: '16:9', label: '16:9', value: 16 / 9 },
];

/**
 * Instagram tarzı fotoğraf ayarlama penceresi.
 *  - Sürükleyerek konumlandır; kaydırıcı / tekerlek / iki parmakla (veya +/- tuşlarıyla) yakınlaştır.
 *  - 90° döndür, sıfırla. `aspects` verilirse oran seçilebilir (1:1, 4:5, 16:9, orijinal).
 *  - `shape="round"` profil fotoğrafı (kare kırpılır, yuvarlak gösterilir); `shape="rect"` kapak vb.
 *  - Sonuç: seçilen çerçevenin birebir kırpılmış hâli (JPEG) → onDone(blob, { aspect })
 * `source`: File/Blob ya da görsel adresi (mevcut fotoğrafı yeniden ayarlamak için).
 */
export default function ImageCropper({
  open, source, aspect = 1, aspects = null, defaultAspectId = 'orig', shape = 'rect', outWidth = 1200,
  title: titleProp, hint, onCancel, onDone, doneLabel: doneProp,
  allowFit = true, // true: fotoğrafın tamamı çerçeveye sığacak kadar uzaklaştırılabilir (kenarlar ortalama renkle dolar)
  startFit = shape === 'round', // profil fotoğrafı gibi yuvarlak çerçevelerde tüm fotoğraf sığarak açılır
}) {
  const title = titleProp || tt('crp.title');
  const doneLabel = doneProp || tt('crp.apply');
  const [url, setUrl] = useState('');
  const [nat, setNat] = useState(null); // { w, h }
  const [zoom, setZoom] = useState(1);
  const [pos, setPos] = useState({ x: 0, y: 0 }); // görsel merkezinin çerçeve merkezine göre kayması (px)
  const [boxW, setBoxW] = useState(320);
  const [boxH, setBoxH] = useState(520);
  const [aspectId, setAspectId] = useState(defaultAspectId);
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);
  const [bg, setBg] = useState('#0b1220');
  const wrapRef = useRef(null);
  const imgRef = useRef(null);
  const pointers = useRef(new Map());
  const gesture = useRef(null);
  const objectUrls = useRef([]);

  // Etkin oran: seçilebilir listeden ya da sabit `aspect`
  const chosen = aspects ? aspects.find((a) => a.id === aspectId) || aspects[0] : null;
  const effAspect = chosen
    ? (chosen.value == null ? clamp(nat ? nat.w / nat.h : 1, 0.8, 1.91) : chosen.value)
    : aspect;

  // Çerçeve ölçüsü: oranı koruyarak kapsayıcıya ve ekran yüksekliğine sığdır
  let fw = Math.min(boxW, 460);
  let fh = fw / effAspect;
  if (fh > boxH) { fh = boxH; fw = fh * effAspect; }
  fw = Math.round(fw); fh = Math.round(fh);

  const track = (u) => { objectUrls.current.push(u); return u; };
  const freeUrls = () => { objectUrls.current.forEach((u) => URL.revokeObjectURL(u)); objectUrls.current = []; };

  // Kaynağı yükle (dosya → objectURL; adres → blob olarak indir, canvas "tainted" olmasın)
  useEffect(() => {
    if (!open || !source) return undefined;
    let cancelled = false;
    setError(''); setNat(null); setZoom(1); setPos({ x: 0, y: 0 }); setUrl(''); setAspectId(defaultAspectId);
    (async () => {
      try {
        let blob = source;
        if (typeof source === 'string') {
          const res = await fetch(source, { mode: 'cors', cache: 'no-store' });
          if (!res.ok) throw new Error('fetch');
          blob = await res.blob();
        }
        if (!cancelled) setUrl(track(URL.createObjectURL(blob)));
      } catch {
        if (!cancelled) setError(tt('crp.existingFailed'));
      }
    })();
    return () => { cancelled = true; freeUrls(); };
  // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [open, source]);

  // Kullanılabilir alan: kapsayıcı genişliği ve ekran yüksekliği
  useLayoutEffect(() => {
    if (!open) return undefined;
    const el = wrapRef.current;
    if (!el) return undefined;
    const measure = () => {
      setBoxW(Math.max(220, Math.floor(el.clientWidth)));
      setBoxH(Math.max(220, Math.min(560, Math.floor(window.innerHeight * 0.52))));
    };
    measure();
    const ro = typeof ResizeObserver !== 'undefined' ? new ResizeObserver(measure) : null;
    ro?.observe(el);
    window.addEventListener('resize', measure);
    return () => { ro?.disconnect(); window.removeEventListener('resize', measure); };
  }, [open, nat]);

  const minScale = nat ? Math.max(fw / nat.w, fh / nat.h) : 1; // çerçeveyi tamamen dolduran ölçek (cover)
  const fitRatio = nat && allowFit ? Math.min(1, Math.min(fw / nat.w, fh / nat.h) / minScale) : 1; // tümünü sığdıran zoom
  const zoomMin = Math.max(0.05, fitRatio);
  const scale = minScale * zoom;

  const limit = useCallback(
    (p, sc = scale) => {
      if (!nat) return p;
      const mx = Math.max(0, (nat.w * sc - fw) / 2);
      const my = Math.max(0, (nat.h * sc - fh) / 2);
      return { x: clamp(p.x, -mx, mx), y: clamp(p.y, -my, my) };
    },
    [nat, scale, fw, fh]
  );

  // Fotoğraf yüklenince (ya da oran değişince) başlangıç yakınlaştırması: yuvarlak çerçevede tamamı sığar
  useEffect(() => {
    if (!nat) return;
    setZoom(startFit ? zoomMin : 1);
    setPos({ x: 0, y: 0 });
  // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [nat, aspectId, startFit]);

  // Boş kalan kenarlar için fotoğrafın ortalama rengi
  useEffect(() => {
    const el = imgRef.current;
    if (!nat || !el) return;
    try {
      const c = document.createElement('canvas');
      c.width = 8; c.height = 8;
      const ctx = c.getContext('2d', { willReadFrequently: true });
      ctx.drawImage(el, 0, 0, 8, 8);
      const d = ctx.getImageData(0, 0, 8, 8).data;
      let r = 0; let g = 0; let b = 0;
      for (let i = 0; i < d.length; i += 4) { r += d[i]; g += d[i + 1]; b += d[i + 2]; }
      const n = d.length / 4;
      setBg(`rgb(${Math.round(r / n)}, ${Math.round(g / n)}, ${Math.round(b / n)})`);
    } catch { setBg('#0b1220'); }
  }, [nat]);

  // Çerçeve / oran değişince konumu yeniden sınırla
  useEffect(() => { setPos((p) => limit(p)); }, [limit]);

  const applyZoom = (z) => {
    const nz = clamp(z, zoomMin, MAX_ZOOM);
    setZoom(nz);
    setPos((p) => limit(p, minScale * nz));
  };

  const startZoom = startFit ? zoomMin : 1;
  const reset = () => { setZoom(startZoom); setPos({ x: 0, y: 0 }); };

  // 90° saat yönünde döndür: görseli döndürülmüş yeni bir kaynak olarak yeniden oluştur
  const rotate = async () => {
    if (!imgRef.current || !nat || busy) return;
    try {
      const c = document.createElement('canvas');
      c.width = nat.h; c.height = nat.w;
      const ctx = c.getContext('2d');
      ctx.translate(c.width / 2, c.height / 2);
      ctx.rotate(Math.PI / 2);
      ctx.drawImage(imgRef.current, -nat.w / 2, -nat.h / 2);
      const blob = await new Promise((res) => c.toBlob(res, 'image/jpeg', 0.95));
      if (!blob) throw new Error('blob');
      const next = track(URL.createObjectURL(blob));
      setNat(null); setZoom(1); setPos({ x: 0, y: 0 });
      setUrl(next);
    } catch {
      setError(tt('crp.rotateFailed'));
    }
  };

  const onPointerDown = (e) => {
    if (!nat) return;
    e.currentTarget.setPointerCapture?.(e.pointerId);
    pointers.current.set(e.pointerId, { x: e.clientX, y: e.clientY });
    if (pointers.current.size === 1) gesture.current = { type: 'pan', sx: e.clientX, sy: e.clientY, ox: pos.x, oy: pos.y };
    if (pointers.current.size === 2) {
      const [a, b] = [...pointers.current.values()];
      gesture.current = { type: 'pinch', d: Math.hypot(a.x - b.x, a.y - b.y), z: zoom };
    }
  };
  const onPointerMove = (e) => {
    if (!pointers.current.has(e.pointerId)) return;
    pointers.current.set(e.pointerId, { x: e.clientX, y: e.clientY });
    const g = gesture.current;
    if (!g) return;
    if (g.type === 'pan' && pointers.current.size === 1) {
      setPos(limit({ x: g.ox + (e.clientX - g.sx), y: g.oy + (e.clientY - g.sy) }));
    } else if (g.type === 'pinch' && pointers.current.size === 2) {
      const [a, b] = [...pointers.current.values()];
      const d = Math.hypot(a.x - b.x, a.y - b.y);
      if (g.d > 0) applyZoom(g.z * (d / g.d));
    }
  };
  const onPointerUp = (e) => {
    pointers.current.delete(e.pointerId);
    const left = [...pointers.current.values()][0];
    gesture.current = left ? { type: 'pan', sx: left.x, sy: left.y, ox: pos.x, oy: pos.y } : null;
  };
  const frameRef = useRef(null);
  const zoomRef = useRef(zoom);
  zoomRef.current = zoom;
  const applyZoomRef = useRef(applyZoom);
  applyZoomRef.current = applyZoom;
  // Tekerlek olayı pasif olmayan dinleyiciyle bağlanır (sayfa kaymasın)
  useEffect(() => {
    const el = frameRef.current;
    if (!open || !el) return undefined;
    const h = (e) => { e.preventDefault(); applyZoomRef.current(zoomRef.current * (e.deltaY < 0 ? 1.08 : 0.92)); };
    el.addEventListener('wheel', h, { passive: false });
    return () => el.removeEventListener('wheel', h);
  }, [open, nat]);
  const onKeyDown = (e) => {
    const step = e.shiftKey ? 30 : 10;
    const map = { ArrowLeft: [-step, 0], ArrowRight: [step, 0], ArrowUp: [0, -step], ArrowDown: [0, step] };
    if (map[e.key]) { e.preventDefault(); setPos((p) => limit({ x: p.x + map[e.key][0], y: p.y + map[e.key][1] })); }
    if (e.key === '+' || e.key === '=') { e.preventDefault(); applyZoom(zoom + 0.1); }
    if (e.key === '-') { e.preventDefault(); applyZoom(zoom - 0.1); }
  };
  const onDoubleClick = () => applyZoom(zoom > 1.05 ? startZoom : 2);

  const apply = async () => {
    if (!nat || !imgRef.current || busy) return;
    setBusy(true); setError('');
    try {
      const outW = Math.round(outWidth);
      const outH = Math.round(outWidth / effAspect);
      const canvas = document.createElement('canvas');
      canvas.width = outW; canvas.height = outH;
      const ctx = canvas.getContext('2d');
      ctx.fillStyle = bg;
      ctx.fillRect(0, 0, outW, outH);
      ctx.imageSmoothingQuality = 'high';
      const sw = fw / scale;
      const sh = fh / scale;
      const sx = nat.w / 2 - (fw / 2 + pos.x) / scale;
      const sy = nat.h / 2 - (fh / 2 + pos.y) / scale;
      ctx.drawImage(imgRef.current, sx, sy, sw, sh, 0, 0, outW, outH);
      const blob = await new Promise((res) => canvas.toBlob(res, 'image/jpeg', 0.9));
      if (!blob) throw new Error('blob');
      await onDone(blob, { aspect: effAspect, aspectId });
    } catch (e) {
      setError(e?.message && e.message !== 'blob' ? e.message : tt('pce.processFailed'));
    } finally {
      setBusy(false);
    }
  };

  const imgStyle = nat
    ? { width: nat.w * scale, height: nat.h * scale, left: fw / 2 + pos.x - (nat.w * scale) / 2, top: fh / 2 + pos.y - (nat.h * scale) / 2 }
    : { visibility: 'hidden' };

  return (
    <Modal open={open} title={title} onClose={busy ? () => {} : onCancel} size="md">
      <div className="crop" ref={wrapRef}>
        {aspects && aspects.length > 1 && (
          <div className="crop__aspects" role="radiogroup" aria-label={tt('crp.ratio')}>
            {aspects.map((a) => (
              <button
                key={a.id}
                type="button"
                role="radio"
                aria-checked={aspectId === a.id}
                className={`crop__aspect ${aspectId === a.id ? 'is-active' : ''}`}
                onClick={() => { setAspectId(a.id); setPos({ x: 0, y: 0 }); }}
                disabled={busy}
              >
                <span className="crop__aspect-box" data-r={a.id} aria-hidden="true" />
                {a.label}
              </button>
            ))}
          </div>
        )}

        <div
          ref={frameRef}
          className={`crop__frame crop__frame--${shape}`}
          style={{ width: fw, height: fh, background: bg }}
          tabIndex={0}
          role="application"
          aria-label={tt('crp.frameAria')}
          onPointerDown={onPointerDown}
          onPointerMove={onPointerMove}
          onPointerUp={onPointerUp}
          onPointerCancel={onPointerUp}
          onKeyDown={onKeyDown}
          onDoubleClick={onDoubleClick}
        >
          {url && (
            <img
              ref={imgRef}
              src={url}
              alt=""
              draggable={false}
              className="crop__img"
              style={imgStyle}
              onLoad={(e) => setNat({ w: e.currentTarget.naturalWidth, h: e.currentTarget.naturalHeight })}
              onError={() => setError(tt('crp.readFailed'))}
            />
          )}
          {!nat && !error && <span className="crop__loading"><span className="spinner" /></span>}
          <span className={`crop__mask crop__mask--${shape}`} aria-hidden="true" />
          <span className="crop__grid" aria-hidden="true" />
        </div>

        <div className="crop__zoom">
          <button type="button" className="icon-btn" onClick={() => applyZoom(zoom - 0.2)} aria-label={tt('pce.zoomOut')} disabled={!nat || zoom <= zoomMin + 0.001}>
            <Icon name="minus" size={18} />
          </button>
          <input
            type="range"
            min={zoomMin}
            max={MAX_ZOOM}
            step="0.01"
            value={zoom}
            onChange={(e) => applyZoom(+e.target.value)}
            aria-label={tt('pce.zoom')}
            disabled={!nat}
          />
          <button type="button" className="icon-btn" onClick={() => applyZoom(zoom + 0.2)} aria-label={tt('pce.zoomIn')} disabled={!nat || zoom >= MAX_ZOOM}>
            <Icon name="plus" size={18} />
          </button>
        </div>

        <div className="crop__tools">
          <button type="button" className="btn btn--outline btn--sm" onClick={rotate} disabled={!nat || busy}>
            <Icon name="rotateCw" size={16} /> {tt('pce.rotate')}
          </button>
          {allowFit && fitRatio < 0.999 && (
            <button type="button" className="btn btn--outline btn--sm" onClick={() => { setZoom(zoomMin); setPos({ x: 0, y: 0 }); }} disabled={!nat || busy || Math.abs(zoom - zoomMin) < 0.001} title={tt('crp.fitAllTitle')}>
              <Icon name="minimize" size={16} /> {tt('crp.fitAll')}
            </button>
          )}
          <button type="button" className="btn btn--outline btn--sm" onClick={() => { setZoom(1); setPos({ x: 0, y: 0 }); }} disabled={!nat || busy || Math.abs(zoom - 1) < 0.001} title={tt('crp.fillTitle')}>
            <Icon name="maximize" size={16} /> Doldur
          </button>
          <button type="button" className="btn btn--outline btn--sm" onClick={reset} disabled={!nat || busy || (Math.abs(zoom - startZoom) < 0.001 && pos.x === 0 && pos.y === 0)}>
            <Icon name="undo" size={16} /> {tt('pce.reset')}
          </button>
        </div>
        <p className="crop__hint">
          <Icon name="move" size={14} /> {hint || tt('crp.hint')}
        </p>
        {error && <p className="field__error" role="alert">{error}</p>}

        <div className="crop__actions">
          <button type="button" className="btn btn--outline" onClick={onCancel} disabled={busy}>{tt('common.cancel')}</button>
          <button type="button" className="btn btn--primary" onClick={apply} disabled={!nat || busy}>
            {busy ? tt('common.saving') : doneLabel}
          </button>
        </div>
      </div>
    </Modal>
  );
}
