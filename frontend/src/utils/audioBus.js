import { useSyncExternalStore } from 'react';

/**
 * Tek ortak ses oynatıcı: sayfada aynı anda yalnızca tek şarkı çalar.
 * Gönderi şarkıları, hikâye şarkıları ve videoyla birlikte çalan şarkılar bunu kullanır.
 */
let audio = null;
let owner = null;
let seg = null; // hikâye şarkısı: { from, to } — önizlemenin seçilen bölümünü döngüde çalar
let state = 'idle|'; // "durum|sahip" — useSyncExternalStore için karşılaştırılabilir değer
const subs = new Set();
const emit = () => {
  state = `${audio && !audio.paused ? 'play' : 'idle'}|${owner || ''}`;
  subs.forEach((f) => f());
};

function ensure() {
  if (!audio && typeof Audio !== 'undefined') {
    audio = new Audio();
    audio.preload = 'none';
    audio.addEventListener('ended', () => { emit(); });
    audio.addEventListener('pause', emit);
    audio.addEventListener('play', emit);
    audio.addEventListener('timeupdate', () => {
      if (!seg) return;
      const t = audio.currentTime;
      if (t >= seg.to || t < seg.from - 0.6) { try { audio.currentTime = seg.from; } catch { /* yoksay */ } }
    });
  }
  return audio;
}

/** Şarkıyı çal. who: çalanın kimliği. Başarılıysa true döner. */
export async function playClip(src, who, { loop = false, muted = false, volume = 1, start = 0 } = {}) {
  const a = ensure();
  if (!a || !src) return false;
  const from = Math.max(0, Math.min(25, Number(start) || 0));
  const fresh = owner !== who || a.src !== src;
  if (fresh) { a.pause(); a.src = src; a.currentTime = 0; }
  // start > 0: yalnız hikâyelerde kullanılır; diğer çağrılar eskisi gibi baştan çalar
  const moved = from > 0 && (!seg || seg.from !== from);
  seg = from > 0 ? { from, to: from + 15 } : null;
  if (fresh || moved) {
    if (from > 0) {
      const seek = () => { try { a.currentTime = from; } catch { /* yoksay */ } };
      if (a.readyState >= 1) seek(); else a.addEventListener('loadedmetadata', seek, { once: true });
    }
  }
  owner = who;
  a.loop = loop; a.muted = muted; a.volume = volume;
  try { await a.play(); emit(); return true; } catch { emit(); return false; }
}
export function pauseClip(who) {
  if (audio && (who == null || owner === who)) { audio.pause(); emit(); }
}
export function stopClip(who) {
  if (audio && (who == null || owner === who)) { seg = null; audio.pause(); audio.removeAttribute('src'); audio.load(); owner = null; emit(); }
}
export function setClipMuted(who, m) {
  if (audio && owner === who) audio.muted = m;
}

const subscribe = (cb) => { subs.add(cb); return () => subs.delete(cb); };
/** who için şu an çalıyor mu? */
export function useClipPlaying(who) {
  const snap = useSyncExternalStore(subscribe, () => state, () => 'idle|');
  return snap === `play|${who}`;
}
