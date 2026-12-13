import { createVideoPlayer, VideoPlayer } from 'expo-video';

/* ---- single shared preview player: only one song plays at a time ---- */
let player: VideoPlayer | null = null;
let current: string | null = null;
const subs = new Set<() => void>();
const emit = () => subs.forEach((f) => f());
export const subscribePlaying = (f: () => void) => { subs.add(f); return () => { subs.delete(f); }; };
export const playingKey = () => current;
export function stopPreview() {
  try { player?.pause(); } catch { /* ignore */ }
  current = null; emit();
}
export function togglePreview(key: string, url: string) {
  if (current === key) { stopPreview(); return; }
  try {
    if (!player) player = createVideoPlayer(url);
    else player.replace(url);
    player.loop = true;
    player.play();
    current = key;
  } catch { current = null; }
  emit();
}
export function playPreview(key: string, url: string) { if (current !== key) togglePreview(key, url); }
