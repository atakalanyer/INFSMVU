/**
 * Cihaz tercihleri (tarayıcıda kalıcı) + hesapla eşitleme (ek-21: fsm_tercih_kaydet).
 * Anahtarlar `fsmvu_` önekiyle BAŞLAMAZ (main.jsx açılışta o önekli anahtarları siler); tema anahtarı istisna (eski).
 */
import { useSyncExternalStore } from 'react';
import { supabase } from './supabase';
import { applyTheme } from './theme';

export const PREF_KEYS = {
  tema: 'fsmvu_theme',      // 'light' | 'dark' (eski anahtar, main.jsx korur)
  vurgu: 'vurgu',           // 'bordo' | 'lacivert' | 'zumrut' | 'mor' | 'gunbatimi'
  dil: 'dil',               // 'tr' | 'en' | 'ar'
  ses: 'akis:ses',          // 'acik' | 'kapali' (akışta şarkı otomatik çalma)
  genelKultur: 'genel-kultur', // 'acik' | 'kapali'
  hareket: 'hareket',       // 'tam' | 'az'
  selam: 'asistan-selam',   // 'acik' | 'kapali' (girişten sonra asistan selamı)
  menuDar: 'ui:menu-dar',   // '1' | '0'  (yalnız cihaz)
};

const DEFAULTS = { tema: 'light', vurgu: 'bordo', dil: 'tr', ses: 'acik', genelKultur: 'acik', hareket: 'tam', selam: 'acik', menuDar: '0' };
const SYNCED = ['tema', 'vurgu', 'dil', 'ses', 'genelKultur', 'hareket', 'selam'];

const listeners = new Set();
let version = 0;
const emit = () => { version++; listeners.forEach((l) => l()); };

export function getPref(name) {
  try { return localStorage.getItem(PREF_KEYS[name]) || DEFAULTS[name]; } catch { return DEFAULTS[name]; }
}

let syncTimer = null;
let pending = {};
export function setPref(name, value, { sync = true } = {}) {
  try { localStorage.setItem(PREF_KEYS[name], String(value)); } catch { /* özel pencere */ }
  applyDocumentPrefs();
  emit();
  window.dispatchEvent(new CustomEvent('tercih:degisti', { detail: { name, value } }));
  if (sync && SYNCED.includes(name) && supabase) {
    pending[name] = String(value);
    clearTimeout(syncTimer);
    syncTimer = setTimeout(() => {
      const p = pending; pending = {};
      supabase.rpc('fsm_tercih_kaydet', { p }).then(() => {}, () => {});
    }, 600);
  }
}

/** Hesaptaki tercihleri (başka cihazda seçilmiş) bu cihaza uygular. */
export function adoptAccountPrefs(t) {
  if (!t || typeof t !== 'object') return;
  let changed = false;
  SYNCED.forEach((k) => {
    let v = t[k];
    if (k === 'tema' && typeof v === 'string') v = v === 'dark' ? 'dark' : 'light';
    if (typeof v === 'string' && v && v !== getPref(k)) {
      try { localStorage.setItem(PREF_KEYS[k], v); changed = true; } catch { /* yoksay */ }
    }
  });
  if (changed) { applyDocumentPrefs(); emit(); window.dispatchEvent(new CustomEvent('tercih:degisti', { detail: {} })); window.dispatchEvent(new Event('tema:degisti')); }
}

export function usePref(name) {
  return useSyncExternalStore(
    (cb) => { listeners.add(cb); return () => listeners.delete(cb); },
    () => `${version}:${getPref(name)}`,
  ).split(':').slice(1).join(':');
}

/** <html> üzerindeki tema dışı öznitelikler: vurgu rengi, azaltılmış hareket. */
export function applyDocumentPrefs() {
  const root = document.documentElement;
  applyTheme(getPref('tema'));
  root.dataset.vurgu = getPref('vurgu');
  if (getPref('hareket') === 'az') root.dataset.hareket = 'az'; else delete root.dataset.hareket;
}
