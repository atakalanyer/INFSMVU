/**
 * Küçük, zarif kutlama efekti (konfeti / kıvılcım). Kanvas yok: birkaç DOM parçacığı, yalnızca transform+opacity.
 * "Hareketi azalt" açıksa hiç çalışmaz. Aynı anda tek kutlama.
 *  celebrate({ x, y })            → verilen noktadan (ör. düğmenin ortası)
 *  celebrate({ from: element })   → öğenin ortasından
 *  kind: 'confetti' (varsayılan) | 'sparkle' (küçük, beğeni gibi) | 'plane' (mesaj gönderildi)
 */
const COLORS = ['#9b1c31', '#c9475b', '#f6c95e', '#17294f', '#3b82c4', '#0b7a54'];
let busy = false;

export function prefersReducedMotion() {
  try { return window.matchMedia('(prefers-reduced-motion: reduce)').matches; } catch { return false; }
}

export function celebrate({ x, y, from, kind = 'confetti' } = {}) {
  if (typeof document === 'undefined' || busy || prefersReducedMotion()) return;
  if (document.documentElement.dataset.ozel === 'ataturk') return; // anma gününde kutlama yok
  let cx = x; let cy = y;
  if (from?.getBoundingClientRect) { const r = from.getBoundingClientRect(); cx = r.left + r.width / 2; cy = r.top + r.height / 2; }
  if (cx == null) { cx = window.innerWidth / 2; cy = window.innerHeight * 0.35; }
  busy = true;
  const layer = document.createElement('div');
  layer.className = `fx-layer fx-layer--${kind}`;
  layer.setAttribute('aria-hidden', 'true');
  const n = kind === 'sparkle' ? 10 : kind === 'plane' ? 8 : 26;
  for (let i = 0; i < n; i += 1) {
    const p = document.createElement('i');
    const ang = kind === 'confetti' ? (-Math.PI / 2) + (Math.random() - 0.5) * Math.PI * 1.3 : (Math.PI * 2 * i) / n;
    const dist = kind === 'sparkle' ? 26 + Math.random() * 18 : kind === 'plane' ? 34 + Math.random() * 20 : 90 + Math.random() * 130;
    const dx = Math.cos(ang) * dist;
    const dy = Math.sin(ang) * dist + (kind === 'confetti' ? 40 + Math.random() * 80 : 0);
    p.style.left = `${cx}px`;
    p.style.top = `${cy}px`;
    p.style.setProperty('--dx', `${dx.toFixed(1)}px`);
    p.style.setProperty('--dy', `${dy.toFixed(1)}px`);
    p.style.setProperty('--rot', `${Math.round((Math.random() - 0.5) * 720)}deg`);
    p.style.setProperty('--c', COLORS[i % COLORS.length]);
    p.style.animationDelay = `${Math.random() * 60}ms`;
    layer.appendChild(p);
  }
  document.body.appendChild(layer);
  setTimeout(() => { layer.remove(); busy = false; }, kind === 'confetti' ? 1500 : 800);
}
