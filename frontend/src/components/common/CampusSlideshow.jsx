import { useEffect, useRef, useState } from 'react';
import { CAMPUS_FILM, CAMPUS_SLIDES } from '../../config/campusMedia';

import { t } from '../../i18n';
/** Önce resmi fotoğraf, olmazsa yerel dosya, olmazsa yerleşik illüstrasyon. */
export function CampusImage({ slide, className = '', eager = false, alt = '' }) {
  const chain = [slide.photo, slide.local, slide.art].filter(Boolean);
  const [step, setStep] = useState(0);
  return (
    <img
      className={className}
      src={chain[step]}
      alt={alt}
      loading={eager ? 'eager' : 'lazy'}
      decoding="async"
      referrerPolicy="no-referrer"
      onError={() => setStep((s) => (s < chain.length - 1 ? s + 1 : s))}
    />
  );
}

/**
 * Arka plan videosu: resmi tanıtım filmi sessiz ve döngüde oynar. Yalnızca gerçekten oynamaya başladığında
 * görünür (YouTube yerleştirmeyi engellerse, bağlantı yavaşsa, veri tasarrufu veya "hareketi azalt" açıksa
 * hiç gösterilmez ve fotoğraf akışı devam eder).
 */
function VideoBackground() {
  const wrapRef = useRef(null);
  const frameRef = useRef(null);
  const [playing, setPlaying] = useState(false);
  const [enabled, setEnabled] = useState(false);
  const [size, setSize] = useState({ w: 0, h: 0 });

  useEffect(() => {
    const reduce = window.matchMedia?.('(prefers-reduced-motion: reduce)').matches;
    const saveData = navigator.connection?.saveData;
    const wide = window.innerWidth >= 900;
    setEnabled(Boolean(wide && !reduce && !saveData));
  }, []);

  useEffect(() => {
    if (!enabled || !wrapRef.current) return undefined;
    const el = wrapRef.current;
    const measure = () => {
      const { width, height } = el.getBoundingClientRect();
      const w = Math.max(width, (height * 16) / 9);
      setSize({ w, h: (w * 9) / 16 });
    };
    measure();
    const ro = new ResizeObserver(measure);
    ro.observe(el);
    return () => ro.disconnect();
  }, [enabled]);

  useEffect(() => {
    if (!enabled) return undefined;
    const onMessage = (e) => {
      if (!/youtube(-nocookie)?\.com$/.test(new URL(e.origin).hostname.replace(/^www\./, ''))) return;
      let data = e.data;
      if (typeof data === 'string') { try { data = JSON.parse(data); } catch { return; } }
      const state = data?.event === 'onStateChange' ? data.info : data?.info?.playerState;
      if (state === 1) setPlaying(true);
      if (state === 0 || state === -1 || state === 2) setPlaying(state === 1);
    };
    window.addEventListener('message', onMessage);
    return () => window.removeEventListener('message', onMessage);
  }, [enabled]);

  const listen = () => {
    try {
      frameRef.current?.contentWindow?.postMessage(JSON.stringify({ event: 'listening', id: 1, channel: 'widget' }), '*');
      ['onStateChange'].forEach((name) =>
        frameRef.current?.contentWindow?.postMessage(JSON.stringify({ event: 'command', func: 'addEventListener', args: [name] }), '*'));
    } catch { /* yoksay */ }
  };

  if (!enabled) return null;
  const src = `https://www.youtube-nocookie.com/embed/${CAMPUS_FILM.id}?autoplay=1&mute=1&controls=0&loop=1&playlist=${CAMPUS_FILM.id}&modestbranding=1&playsinline=1&rel=0&disablekb=1&iv_load_policy=3&enablejsapi=1&origin=${encodeURIComponent(window.location.origin)}`;
  return (
    <div ref={wrapRef} className={`campus-video ${playing ? 'is-playing' : ''}`} aria-hidden="true">
      <iframe
        ref={frameRef}
        title={t('film.bgTitle')}
        src={src}
        allow="autoplay; encrypted-media"
        tabIndex={-1}
        onLoad={listen}
        style={{ width: size.w, height: size.h }}
      />
    </div>
  );
}

/**
 * Hafif, yarı saydam koyu overlay'li kampüs arka planı: fotoğraf akışı + (oynatılabiliyorsa) okul filmi.
 * Performans: yalnızca opacity/transform animasyonu, sekme gizliyken durur.
 */
export default function CampusSlideshow({ interval = 6500, showCaption = true, withVideo = true }) {
  const [index, setIndex] = useState(0);

  useEffect(() => {
    if (window.matchMedia?.('(prefers-reduced-motion: reduce)').matches) return undefined;
    const id = setInterval(() => {
      if (!document.hidden) setIndex((i) => (i + 1) % CAMPUS_SLIDES.length);
    }, interval);
    return () => clearInterval(id);
  }, [interval]);

  return (
    <div className="campus-slideshow" aria-hidden="true">
      {CAMPUS_SLIDES.map((s, i) => (
        <CampusImage key={s.id} slide={s} className={`campus-slide ${i === index ? 'is-active' : ''}`} eager={i === 0} />
      ))}
      {withVideo && <VideoBackground />}
      <div className="campus-slideshow__overlay" />
      {showCaption && (
        <div className="campus-slideshow__caption">
          <span />
          {CAMPUS_SLIDES[index].title}
        </div>
      )}
    </div>
  );
}
