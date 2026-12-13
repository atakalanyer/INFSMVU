/**
 * Sohbet başına canlı kanal (Supabase Realtime, veritabanı gerektirmez):
 *  - "yazıyor…" göstergesi (broadcast)
 *  - karşı taraf şu an bu sohbeti açık tutuyor mu (presence, yalnızca 2 kişi)
 * Aynı sohbet için tek kanal açılır (sayaçlı); son kullanan ayrılınca kapanır.
 * Kanal adı sohbet kimliğidir (yalnızca iki üyenin bildiği rastgele UUID).
 * Bağlantı kurulamazsa sessizce hiçbir şey göstermez.
 */
import { useEffect, useSyncExternalStore } from 'react';
import { supabase } from './supabase';

const TYPING_MS = 5000;
const chans = new Map(); // convId -> { ch, refs, trackRefs, ready, typing: Map<uid, until>, here: Set<uid> }
const listeners = new Set();
let version = 0;
let me = null;

const emit = () => { version += 1; listeners.forEach((l) => l()); };
const subscribe = (l) => { listeners.add(l); return () => listeners.delete(l); };
const snapshot = () => version;

export function setLiveUser(id) {
  if (me === id) return;
  me = id;
  // Kullanıcı değişti: tüm kanalları kapat
  chans.forEach((c) => { try { if (c.ch) supabase.removeChannel(c.ch); } catch { /* yoksay */ } });
  chans.clear();
  emit();
}

function ensure(convId) {
  let c = chans.get(convId);
  if (c) return c;
  c = { ch: null, refs: 0, trackRefs: 0, ready: false, typing: new Map(), here: new Set() };
  chans.set(convId, c);
  try {
    const ch = supabase.channel(`sohbet:${convId}`, { config: { broadcast: { self: false }, presence: { key: me || 'misafir' } } });
    ch.on('broadcast', { event: 'yaziyor' }, ({ payload }) => {
      if (!payload?.u || payload.u === me) return;
      if (payload.t) c.typing.set(payload.u, Date.now() + TYPING_MS); else c.typing.delete(payload.u);
      emit();
      setTimeout(emit, TYPING_MS + 100);
    });
    ch.on('presence', { event: 'sync' }, () => {
      try { c.here = new Set(Object.keys(ch.presenceState()).filter((k) => k !== me)); } catch { c.here = new Set(); }
      emit();
    });
    ch.subscribe((status) => {
      if (status === 'SUBSCRIBED') {
        c.ready = true;
        if (c.trackRefs > 0) ch.track({ at: Date.now() }).then(() => {}, () => {});
      }
    });
    c.ch = ch;
  } catch {
    c.ch = null;
  }
  return c;
}

function release(convId, track) {
  const c = chans.get(convId);
  if (!c) return;
  if (track) {
    c.trackRefs -= 1;
    if (c.trackRefs <= 0 && c.ready) c.ch?.untrack().then(() => {}, () => {});
  }
  c.refs -= 1;
  if (c.refs <= 0) {
    try { if (c.ch) supabase.removeChannel(c.ch); } catch { /* yoksay */ }
    chans.delete(convId);
    emit();
  }
}

/**
 * Verilen sohbetlerin kanallarına bağlanır ve değişince bileşeni yeniden çizer.
 * track: true ise "bu sohbetteyim" bilgisini karşı tarafa yayar (açık sohbet ekranı).
 */
export function useConvLive(convIds, { track = false } = {}) {
  const key = (convIds || []).filter(Boolean).join(',');
  useEffect(() => {
    if (!me || !key) return undefined;
    const ids = key.split(',');
    ids.forEach((id) => {
      const c = ensure(id);
      c.refs += 1;
      if (track) {
        c.trackRefs += 1;
        if (c.ready) c.ch?.track({ at: Date.now() }).then(() => {}, () => {});
      }
    });
    return () => ids.forEach((id) => release(id, track));
  }, [key, track]);
  useSyncExternalStore(subscribe, snapshot, snapshot);
}

/** Bu sohbette karşı taraf yazıyor mu? */
export function isTyping(convId) {
  const c = chans.get(convId);
  if (!c) return false;
  const now = Date.now();
  for (const until of c.typing.values()) if (until > now) return true;
  return false;
}

/** Karşı taraf şu an bu sohbeti açık tutuyor mu? */
export function isHere(convId) {
  return Boolean(chans.get(convId)?.here.size);
}

/** "Yazıyorum" / "bıraktım" bildirimi (çağıran taraf sıklığı sınırlar). */
export function sendTyping(convId, on) {
  const c = chans.get(convId);
  if (!c?.ch || !c.ready || !me) return;
  try { c.ch.send({ type: 'broadcast', event: 'yaziyor', payload: { u: me, t: Boolean(on) } }).then(() => {}, () => {}); } catch { /* yoksay */ }
}
