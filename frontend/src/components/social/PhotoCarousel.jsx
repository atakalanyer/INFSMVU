import { useCallback, useEffect, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import Icon from '../common/Icon';

import { t } from '../../i18n';
import { lockScroll } from '../../utils/scrollLock';
import { postBoxRatio, blurBg } from '../../utils/mediaFit';
const clamp = (v, a, b) => Math.min(b, Math.max(a, v));

/** Tam ekran fotoğraf görüntüleyici: ok tuşları, kaydırma, kapatma (Esc). */
function Lightbox({ images, alts = [], start, onClose }) {
  const [i, setI] = useState(start);
  const n = images.length;
  const touch = useRef(null);
  const go = useCallback((d) => setI((c) => (c + d + n) % n), [n]);

  useEffect(() => {
    const onKey = (e) => {
      if (e.key === 'Escape') onClose();
      else if (e.key === 'ArrowRight') go(1);
      else if (e.key === 'ArrowLeft') go(-1);
    };
    document.addEventListener('keydown', onKey);
    const unlockScroll = lockScroll();
    return () => { document.removeEventListener('keydown', onKey); unlockScroll(); };
  }, [go, onClose]);

  return (
    <div className="lb" role="dialog" aria-modal="true" aria-label={t('car.photoOf', { i: i + 1, n })} onClick={onClose}>
      <button type="button" className="lb__close" onClick={onClose} aria-label={t('common.close')}><Icon name="x" size={22} /></button>
      {n > 1 && <span className="lb__count">{i + 1} / {n}</span>}
      <div
        className="lb__stage"
        onClick={(e) => e.stopPropagation()}
        onTouchStart={(e) => { touch.current = e.touches[0].clientX; }}
        onTouchEnd={(e) => {
          if (touch.current == null) return;
          const dx = e.changedTouches[0].clientX - touch.current;
          touch.current = null;
          if (Math.abs(dx) > 50) go(dx < 0 ? 1 : -1);
        }}
      >
        <img src={images[i]} alt={alts[i] || t('car.alt', { i: i + 1 })} draggable={false} />
      </div>
      {n > 1 && (
        <>
          <button type="button" className="lb__nav lb__nav--prev" onClick={(e) => { e.stopPropagation(); go(-1); }} aria-label={t('car.prev')}><Icon name="chevronLeft" size={26} /></button>
          <button type="button" className="lb__nav lb__nav--next" onClick={(e) => { e.stopPropagation(); go(1); }} aria-label={t('car.next')}><Icon name="chevronRight" size={26} /></button>
        </>
      )}
    </div>
  );
}

/**
 * Instagram tarzı kaydırmalı fotoğraf alanı:
 *  - Parmakla/fareyle yana kaydır (yapışarak durur), masaüstünde oklar, altta noktalar, üstte "2/5" sayacı.
 *  - Kutu, ilk fotoğrafın KENDİ oranındadır (en uzun 4:5, en geniş 1.91:1); ekran yüksekliğine bağlı değildir.
 *    Fotoğraf hiç kırpılmaz (contain); sınır dışındaki fotoğrafların kenarı aynı fotoğrafın bulanığıyla dolar.
 *  - Boyut önceden biliniyorsa (media[].w/h) sayfa zıplamaz. Tıklayınca fotoğrafın tamamı tam ekranda açılır.
 * media: [{ src, w, h, alt }]  (eski kullanım için images: [adres] de olur)
 */
export default function PhotoCarousel({ images, media, onDoubleTap }) {
  const items = media?.length ? media : (images || []).map((src) => ({ src, w: 0, h: 0, alt: '' }));
  const srcs = items.map((m) => m.src);
  const trackRef = useRef(null);
  const shownRef = useRef(1);
  const [idx, setIdx] = useState(0);
  const first = items[0] || {};
  const [ratio, setRatio] = useState(first.w && first.h ? first.w / first.h : 1);
  // Her fotoğrafın kendi oranı (meta yoksa yüklenince ölçülür) ve kutunun ekrandaki oranı (ResizeObserver).
  // Kutuyu doldururken (cover) kırpma en fazla ~%12 olacaksa fotoğraf kutuyu doldurur (masaüstünde, ig.css .pcar__slide--fill);
  // daha fazlası gerekiyorsa (ör. 9:16) contain + bulanık arka plan kalır.
  const [natural, setNatural] = useState({});
  const [boxR, setBoxR] = useState(0);
  useEffect(() => {
    const t = trackRef.current;
    if (!t || typeof ResizeObserver === 'undefined') return undefined;
    const ro = new ResizeObserver(() => { if (t.clientWidth && t.clientHeight) setBoxR(t.clientWidth / t.clientHeight); });
    ro.observe(t);
    return () => ro.disconnect();
  }, []);
  const fills = (r) => { const b = boxR || shownRef.current; return r > 0 && b > 0 && 1 - Math.min(r / b, b / r) <= 0.12; };
  const [lb, setLb] = useState(-1);
  const n = items.length;
  const drag = useRef(null);
  const moved = useRef(false);
  const lastTap = useRef(0);
  const tapTimer = useRef(null);
  useEffect(() => () => clearTimeout(tapTimer.current), []);

  // İlk fotoğraf değişirse (düzenleme/sıralama) oranı yenile
  useEffect(() => { if (first.w && first.h) setRatio(first.w / first.h); }, [first.src, first.w, first.h]);

  const onScroll = () => {
    const t = trackRef.current;
    if (!t || !t.clientWidth) return;
    setIdx(clamp(Math.round(t.scrollLeft / t.clientWidth), 0, n - 1));
  };
  const goTo = (i) => {
    const t = trackRef.current;
    if (!t) return;
    const k = clamp(i, 0, n - 1);
    t.scrollTo({ left: k * t.clientWidth, behavior: 'smooth' });
  };

  // Masaüstünde fareyle sürükleyerek kaydırma (dokunmatikte tarayıcı zaten kaydırır)
  const onMouseDown = (e) => {
    if (e.button !== 0 || n < 2) return;
    const t = trackRef.current;
    drag.current = { x: e.clientX, left: t.scrollLeft };
    moved.current = false;
  };
  const onMouseMove = (e) => {
    const d = drag.current;
    if (!d) return;
    const dx = e.clientX - d.x;
    if (Math.abs(dx) > 5) moved.current = true;
    if (moved.current) { trackRef.current.style.scrollSnapType = 'none'; trackRef.current.scrollLeft = d.left - dx; }
  };
  const endDrag = () => {
    const d = drag.current;
    drag.current = null;
    const t = trackRef.current;
    if (d && moved.current && t) {
      t.style.scrollSnapType = '';
      goTo(Math.round(t.scrollLeft / t.clientWidth));
    }
  };

  useEffect(() => { setIdx(0); }, [n]);

  // Kutu YALNIZCA fotoğrafın kendi oranına bağlı (4:5 … 1.91:1); ekran yüksekliği/zoom etkilemez.
  const shown = postBoxRatio(ratio, 1);
  shownRef.current = shown;
  const open = (i) => {
    if (moved.current) return;
    // Çift dokunuş beğenir (Instagram), tek dokunuş fotoğrafı büyütür
    const now = Date.now();
    if (onDoubleTap && now - lastTap.current < 280) { lastTap.current = 0; clearTimeout(tapTimer.current); onDoubleTap(); return; }
    lastTap.current = now;
    clearTimeout(tapTimer.current);
    tapTimer.current = setTimeout(() => setLb(i), onDoubleTap ? 290 : 0);
  };

  return (
    <div className="pcar" style={{ '--r': shown, '--rd': Math.min(1.91, Math.max(0.75, ratio)) }} onMouseUp={endDrag} onMouseLeave={endDrag}>
      <div
        ref={trackRef}
        className="pcar__track"
        style={{ aspectRatio: String(shown) }}
        onScroll={onScroll}
        onMouseDown={onMouseDown}
        onMouseMove={onMouseMove}
        tabIndex={n > 1 ? 0 : -1}
        onKeyDown={(e) => { if (e.key === 'ArrowRight') { e.preventDefault(); goTo(idx + 1); } if (e.key === 'ArrowLeft') { e.preventDefault(); goTo(idx - 1); } }}
        aria-roledescription="carousel"
        aria-label={t('car.photos')}
      >
        {items.map((m, i) => (
          <button
            key={`${m.src}-${i}`}
            type="button"
            className={`pcar__slide${fills(m.w && m.h ? m.w / m.h : (i === 0 ? ratio : natural[i] || 0)) ? ' pcar__slide--fill' : ''}`}
            style={blurBg(m.src)}
            onClick={() => open(i)}
            aria-label={t('car.zoom', { i: i + 1, n })}
          >
            <img
              src={m.src}
              alt={m.alt || t('car.alt', { i: i + 1 })}
              loading="lazy"
              decoding="async"
              draggable={false}
              width={m.w || undefined}
              height={m.h || undefined}
              onLoad={(e) => { const { naturalWidth: w, naturalHeight: h } = e.currentTarget; if (!w || !h) return; if (!(m.w && m.h)) setNatural((o) => (o[i] === w / h ? o : { ...o, [i]: w / h })); if (i === 0 && !(first.w && first.h)) setRatio(w / h); }}
            />
          </button>
        ))}
      </div>

      {n > 1 && (
        <>
          <span className="pcar__count" aria-hidden="true">{idx + 1}/{n}</span>
          {idx > 0 && <button type="button" className="pcar__nav pcar__nav--prev" onClick={() => goTo(idx - 1)} aria-label={t('car.prev')}><Icon name="chevronLeft" size={20} /></button>}
          {idx < n - 1 && <button type="button" className="pcar__nav pcar__nav--next" onClick={() => goTo(idx + 1)} aria-label={t('car.next')}><Icon name="chevronRight" size={20} /></button>}
          <div className="pcar__dots" role="tablist" aria-label={t('car.pick')}>
            {items.map((m, i) => (
              <button key={`${m.src}-${i}`} type="button" role="tab" aria-selected={i === idx} aria-label={t('car.nth', { i: i + 1 })} className={`pcar__dot ${i === idx ? 'is-active' : ''}`} onClick={() => goTo(i)} />
            ))}
          </div>
        </>
      )}

      {lb >= 0 && createPortal(<Lightbox images={srcs} alts={items.map((m) => m.alt)} start={lb} onClose={() => setLb(-1)} />, document.body)}
    </div>
  );
}
