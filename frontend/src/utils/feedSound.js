import { useEffect, useSyncExternalStore } from 'react';
import { pauseClip, playClip } from './audioBus';

/**
 * Akışta şarkıların kendiliğinden çalması (Instagram gibi):
 *  - Ekranda en çok görünen (en az %60) şarkılı gönderinin şarkısı çalar; kaydırıp geçince durur.
 *  - Tarayıcılar ilk dokunuş/tıklama/tuştan önce sesli oynatmaya izin vermez; ilk etkileşimden sonra başlar.
 *  - Ses tercihi (açık/kapalı) bu cihazda hatırlanır. Aynı anda tek ses çalar (audioBus).
 *  - Kullanıcının elle durdurduğu şarkı kendiliğinden tekrar başlamaz.
 *  - Sesli video oynarken ya da hikâye izlenirken şarkılar susar.
 */
const KEY = 'akis:ses';
const read = () => { try { return localStorage.getItem(KEY) !== 'kapali'; } catch { return true; } };

let soundOn = read();
let interacted = false;
let blockers = 0; // sesli video / hikâye izleyici açıkken > 0
const cands = new Map(); // who -> { ratio, src }
const userPaused = new Set();
let active = null;
let snap = `${soundOn}|${interacted}|${active}`;
const subs = new Set();
const emit = () => { snap = `${soundOn}|${interacted}|${active}`; subs.forEach((f) => f()); };

function stopActive() {
  if (active) { pauseClip(active); active = null; }
}

function pick() {
  if (!soundOn || !interacted || blockers > 0 || (typeof document !== 'undefined' && document.hidden)) { stopActive(); emit(); return; }
  let best = null;
  cands.forEach((c, who) => {
    if (c.ratio >= 0.6 && !userPaused.has(who) && (!best || c.ratio > best.ratio)) best = { who, ...c };
  });
  if (!best) { stopActive(); emit(); return; }
  if (best.who !== active) {
    stopActive();
    active = best.who;
    const who = best.who;
    playClip(best.src, who, { loop: true }).then((ok) => {
      // Tarayıcı yine de engellediyse bir sonraki dokunuşu bekle
      if (!ok && active === who) { active = null; interacted = false; emit(); }
    });
  }
  emit();
}

if (typeof window !== 'undefined') {
  const onAct = () => { if (!interacted) { interacted = true; pick(); } };
  ['pointerdown', 'keydown', 'touchend'].forEach((ev) => window.addEventListener(ev, onAct, { capture: true, passive: true }));
  document.addEventListener('visibilitychange', () => pick());
}

export function setFeedSound(on) {
  soundOn = on;
  try { localStorage.setItem(KEY, on ? 'acik' : 'kapali'); } catch { /* yoksay */ }
  if (on) { interacted = true; userPaused.clear(); }
  pick();
}
/** Elle oynat/durdur (şarkı etiketine dokununca). */
export function markUserPaused(who, paused) {
  if (paused) { userPaused.add(who); if (active === who) active = null; }
  else { userPaused.delete(who); active = who; }
  emit();
}
/** Sesli video / hikâye izleyici açıkken şarkıları sustur. */
export function blockFeedMusic(on) {
  blockers = Math.max(0, blockers + (on ? 1 : -1));
  pick();
}

const subscribe = (cb) => { subs.add(cb); return () => subs.delete(cb); };
export function useFeedSound() {
  const s = useSyncExternalStore(subscribe, () => snap, () => 'true|false|null');
  const [on, inter] = s.split('|');
  return { soundOn: on === 'true', ready: inter === 'true' };
}

/**
 * Gönderi kartına bağlanır: kart ekranda göründükçe aday olur.
 * ref: kartın kök elemanı. music: { preview } | null. who: audioBus kimliği.
 */
export function useAutoMusic(ref, music, who) {
  const src = music?.preview || '';
  useEffect(() => {
    const el = ref.current;
    if (!el || !src || typeof IntersectionObserver === 'undefined') return undefined;
    const io = new IntersectionObserver(([e]) => {
      // Uzun gönderilerde ekranın büyük kısmını kaplıyorsa da "görünüyor" say
      const viewH = window.innerHeight || 1;
      const ratio = Math.max(e.intersectionRatio, e.intersectionRect.height / Math.min(viewH, e.boundingClientRect.height || viewH) * 0.999);
      cands.set(who, { ratio: e.isIntersecting ? ratio : 0, src });
      pick();
    }, { threshold: [0, 0.25, 0.5, 0.6, 0.75, 0.9, 1] });
    io.observe(el);
    return () => {
      io.disconnect();
      cands.delete(who);
      userPaused.delete(who);
      if (active === who) { pauseClip(who); active = null; }
      pick();
    };
  }, [ref, src, who]);
}
