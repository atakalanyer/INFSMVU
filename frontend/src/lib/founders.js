import { useSyncExternalStore } from 'react';
import { supabase } from './supabase';

// Kurucu üyeler tek seferde yüklenir (küçük liste). Tablo yoksa / hata olursa rozet sessizce gösterilmez.
let map = {};
let state = 'idle';
const listeners = new Set();
const emit = () => listeners.forEach((l) => l());

async function load() {
  if (!supabase || state !== 'idle') return;
  state = 'loading';
  try {
    const { data, error } = await supabase.from('founders').select('user_id,title');
    if (!error && data) map = Object.fromEntries(data.map((r) => [r.user_id, r.title || 'Kurucu Üye' /* i18n-yok: veritabanı değeri, ekranda tn() */]));
    state = 'done';
  } catch {
    state = 'done';
  }
  emit();
}

export function resetFounders() { map = {}; state = 'idle'; emit(); }

export function useFounderTitle(userId) {
  const snapshot = useSyncExternalStore(
    (cb) => { listeners.add(cb); load(); return () => listeners.delete(cb); },
    () => map,
  );
  return userId ? snapshot[userId] || null : null;
}
