import { useEffect, useRef } from 'react';
import { lockScroll } from '../../utils/scrollLock';

const FOCUSABLE = 'a[href], button:not([disabled]), textarea, input, select, [tabindex]:not([tabindex="-1"])';

/**
 * Açılır pencere davranışı: Esc ile kapanır, odak içeride tutulur, arka plan kaydırması kilitlenir,
 * kapanınca odak eski yerine döner. İç içe pencerelerde yalnızca en üstteki tuşlara tepki verir.
 */
export default function useOverlay(open, onClose, panelRef) {
  const closeRef = useRef(onClose);
  closeRef.current = onClose;

  useEffect(() => {
    if (!open) return undefined;
    const prevFocus = document.activeElement;
    const unlockScroll = lockScroll();
    const t = setTimeout(() => {
      const el = panelRef.current;
      if (!el) return;
      const first = el.querySelector('[data-autofocus]') || el.querySelector(FOCUSABLE);
      (first || el).focus({ preventScroll: true });
    }, 0);

    const onKey = (e) => {
      const layers = document.querySelectorAll('[data-overlay-layer]');
      const top = layers[layers.length - 1];
      if (top && panelRef.current && !top.contains(panelRef.current)) return;
      if (e.key === 'Escape') { e.stopPropagation(); closeRef.current?.(); return; }
      if (e.key !== 'Tab' || !panelRef.current) return;
      const items = [...panelRef.current.querySelectorAll(FOCUSABLE)];
      if (!items.length) return;
      const a = items[0];
      const z = items[items.length - 1];
      if (e.shiftKey && document.activeElement === a) { e.preventDefault(); z.focus(); }
      else if (!e.shiftKey && document.activeElement === z) { e.preventDefault(); a.focus(); }
    };
    document.addEventListener('keydown', onKey);
    return () => {
      clearTimeout(t);
      document.removeEventListener('keydown', onKey);
      unlockScroll();
      prevFocus?.focus?.({ preventScroll: true });
    };
  }, [open, panelRef]);
}
