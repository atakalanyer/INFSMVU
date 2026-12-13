import { useEffect } from 'react';
import { prefersReducedMotion } from '../utils/celebrate';

/** Kaydırınca yumuşakça belirecek öğeler (sayfa kodunu değiştirmeden, tüm sitede). */
const SELECTOR = [
  '.card', '.post-card', '.spost', '.campus-card', '.project-card', '.club-card', '.event-card', '.ann-card',
  '.ptile', '.people-card', '.heritage__item', '.stat-tile', '[data-reveal]',
].join(',');
const SKIP = '.dm, .ig-layer, .modal, .pce, .sv, .sed, .lb, .ta, .user-menu__panel, .notif-pop, [data-no-reveal]';

/**
 * Ana içerikteki kartlar ekrana girince alttan hafifçe süzülür. İlk ekranda görünenler beklemeden,
 * sırayla (kademeli) belirir. Gözlemci yoksa ya da "hareketi azalt" açıksa hiçbir şey yapmaz (içerik hep görünür).
 */
export default function useAutoReveal(rootSelector = '#main', key = '') {
  useEffect(() => {
    const root = document.querySelector(rootSelector);
    if (!root || prefersReducedMotion() || typeof IntersectionObserver === 'undefined') return undefined;
    let batch = 0;
    let batchTimer = 0;
    const io = new IntersectionObserver((entries) => {
      entries.forEach((en) => {
        if (!en.isIntersecting) return;
        const el = en.target;
        io.unobserve(el);
        el.style.setProperty('--rv-d', `${Math.min(batch, 6) * 55}ms`);
        batch += 1;
        clearTimeout(batchTimer);
        batchTimer = setTimeout(() => { batch = 0; }, 120);
        el.classList.add('rv-in');
      });
    }, { rootMargin: '0px 0px -6% 0px', threshold: 0.04 });

    const scan = (scope) => {
      const list = scope.matches?.(SELECTOR) ? [scope, ...scope.querySelectorAll(SELECTOR)] : [...scope.querySelectorAll(SELECTOR)];
      list.forEach((el) => {
        if (el.classList.contains('rv') || el.closest(SKIP)) return;
        // İç içe kartlarda yalnızca dıştaki hareket etsin
        if (el.parentElement?.closest('.rv')) return;
        const r = el.getBoundingClientRect();
        // Zaten ekranın çok üstünde kalanlara dokunma
        if (r.bottom < 0) return;
        el.classList.add('rv');
        io.observe(el);
      });
    };
    scan(root);
    const mo = new MutationObserver((muts) => {
      for (const m of muts) m.addedNodes.forEach((n) => { if (n.nodeType === 1) scan(n); });
    });
    mo.observe(root, { childList: true, subtree: true });
    // Güvenlik ağı: herhangi bir nedenle görünmez kalan olursa 2.5 sn sonra göster
    const safety = setTimeout(() => root.querySelectorAll('.rv:not(.rv-in)').forEach((el) => {
      const r = el.getBoundingClientRect();
      if (r.top < window.innerHeight) el.classList.add('rv-in');
    }), 2500);
    return () => { io.disconnect(); mo.disconnect(); clearTimeout(safety); clearTimeout(batchTimer); };
  }, [rootSelector, key]);
}
