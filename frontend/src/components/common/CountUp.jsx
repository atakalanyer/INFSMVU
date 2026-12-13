import { useEffect, useRef, useState } from 'react';
import { prefersReducedMotion } from '../../utils/celebrate';

const fmt = (n, decimals) => Number(n).toLocaleString('tr-TR', { minimumFractionDigits: decimals, maximumFractionDigits: decimals });

/**
 * Görünür olunca 0'dan hedefe yumuşakça sayan sayı. Değer sonradan değişirse eski değerden yenisine akar.
 * "Hareketi azalt" açıksa doğrudan son değeri gösterir. Ekran okuyucu her zaman son değeri okur.
 */
export default function CountUp({ value = 0, duration = 1100, decimals = 0, prefix = '', suffix = '', className = '' }) {
  const target = Number(value) || 0;
  const ref = useRef(null);
  const from = useRef(0);
  const [shown, setShown] = useState(() => (prefersReducedMotion() ? target : 0));
  const [seen, setSeen] = useState(false);

  useEffect(() => {
    const el = ref.current;
    if (!el || seen) return undefined;
    if (typeof IntersectionObserver === 'undefined') { setSeen(true); return undefined; }
    const io = new IntersectionObserver((entries) => {
      if (entries.some((e) => e.isIntersecting)) { setSeen(true); io.disconnect(); }
    }, { threshold: 0.2 });
    io.observe(el);
    return () => io.disconnect();
  }, [seen]);

  useEffect(() => {
    if (!seen) return undefined;
    if (prefersReducedMotion() || Math.abs(target - from.current) < 1e-9) { setShown(target); from.current = target; return undefined; }
    const start = performance.now();
    const a = from.current;
    let raf = 0;
    const step = (t) => {
      const p = Math.min(1, (t - start) / duration);
      const e = 1 - (1 - p) ** 3; // yavaşlayarak dur
      setShown(a + (target - a) * e);
      if (p < 1) raf = requestAnimationFrame(step);
      else from.current = target;
    };
    raf = requestAnimationFrame(step);
    return () => { cancelAnimationFrame(raf); from.current = target; };
  }, [seen, target, duration]);

  return (
    <span ref={ref} className={`countup ${className}`} aria-label={`${prefix}${fmt(target, decimals)}${suffix}`}>
      <span aria-hidden="true">{prefix}{fmt(decimals ? shown : Math.round(shown), decimals)}{suffix}</span>
    </span>
  );
}
