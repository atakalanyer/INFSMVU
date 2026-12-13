import { useEffect, useSyncExternalStore } from 'react';
import { supabase } from './supabase';

/**
 * Per-conversation live channel (Supabase Realtime broadcast + presence, no database objects) — port of the web's lib/convLive.js:
 * "typing…" indicator and "the other person has this chat open". The channel name is the conversation id (known only to its two members).
 */
const TYPING_MS = 5000;
type Chan = { ch: any; refs: number; trackRefs: number; ready: boolean; typing: Map<string, number>; here: Set<string> };
const chans = new Map<string, Chan>();
const listeners = new Set<() => void>();
let version = 0;
let me: string | null = null;
const emit = () => { version += 1; listeners.forEach((l) => l()); };
const subscribe = (l: () => void) => { listeners.add(l); return () => { listeners.delete(l); }; };
const snapshot = () => version;

export function setLiveUser(id: string | null) {
  if (me === id) return;
  me = id;
  chans.forEach((c) => { try { if (c.ch) supabase.removeChannel(c.ch); } catch { /* ignore */ } });
  chans.clear();
  emit();
}

function ensure(convId: string): Chan {
  let c = chans.get(convId);
  if (c) return c;
  const chan: Chan = { ch: null, refs: 0, trackRefs: 0, ready: false, typing: new Map(), here: new Set() };
  c = chan;
  chans.set(convId, chan);
  try {
    const ch = supabase.channel(`sohbet:${convId}`, { config: { broadcast: { self: false }, presence: { key: me || 'misafir' } } });
    ch.on('broadcast', { event: 'yaziyor' }, ({ payload }: any) => {
      if (!payload?.u || payload.u === me) return;
      if (payload.t) chan.typing.set(payload.u, Date.now() + TYPING_MS); else chan.typing.delete(payload.u);
      emit();
      setTimeout(emit, TYPING_MS + 100);
    });
    ch.on('presence', { event: 'sync' }, () => {
      try { chan.here = new Set(Object.keys(ch.presenceState()).filter((k) => k !== me)); } catch { chan.here = new Set(); }
      emit();
    });
    ch.subscribe((status: string) => {
      if (status === 'SUBSCRIBED') { chan.ready = true; if (chan.trackRefs > 0) ch.track({ at: Date.now() }).then(() => {}, () => {}); }
    });
    chan.ch = ch;
  } catch { chan.ch = null; }
  return chan;
}

function release(convId: string, track: boolean) {
  const c = chans.get(convId);
  if (!c) return;
  if (track) { c.trackRefs -= 1; if (c.trackRefs <= 0 && c.ready) c.ch?.untrack().then(() => {}, () => {}); }
  c.refs -= 1;
  if (c.refs <= 0) { try { if (c.ch) supabase.removeChannel(c.ch); } catch { /* ignore */ } chans.delete(convId); emit(); }
}

/** Joins the channels of the given conversations and re-renders on change. track: also announce "I'm in this chat" (open chat screen). */
export function useConvLive(convIds: (string | null | undefined)[], { track = false } = {}) {
  const key = convIds.filter(Boolean).join(',');
  useEffect(() => {
    if (!me || !key) return undefined;
    const ids = key.split(',');
    ids.forEach((id) => {
      const c = ensure(id);
      c.refs += 1;
      if (track) { c.trackRefs += 1; if (c.ready) c.ch?.track({ at: Date.now() }).then(() => {}, () => {}); }
    });
    return () => ids.forEach((id) => release(id, track));
  }, [key, track]);
  useSyncExternalStore(subscribe, snapshot, snapshot);
}
export function isTyping(convId: string): boolean {
  const c = chans.get(convId);
  if (!c) return false;
  const now = Date.now();
  for (const until of c.typing.values()) if (until > now) return true;
  return false;
}
export const isHere = (convId: string) => Boolean(chans.get(convId)?.here.size);
export function sendTyping(convId: string, on: boolean) {
  const c = chans.get(convId);
  if (!c?.ch || !c.ready || !me) return;
  try { c.ch.send({ type: 'broadcast', event: 'yaziyor', payload: { u: me, t: Boolean(on) } }).then(() => {}, () => {}); } catch { /* ignore */ }
}
