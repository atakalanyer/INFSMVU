import React, { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState } from 'react';
import { ActivityIndicator, I18nManager, View, useColorScheme } from 'react-native';
import { reloadAppAsync } from 'expo';
import * as SecureStore from 'expo-secure-store';
import { ACCENTS, applyScheme, colors, Scheme } from '../theme';
import { Lang, LANGS, setLangValue } from '../i18n';
import { directionPlan, isRtlLang } from '../lib/direction';

export type ThemePref = 'system' | 'light' | 'dark';
const KEY = 'infsmvu.prefs.v1';
const rtlOf = isRtlLang;

type Stored = { lang: Lang; theme: ThemePref; rtlTry?: string; accent?: string };
type Ctx = { lang: Lang; themePref: ThemePref; scheme: Scheme; ready: boolean; applying: boolean; setLang: (l: Lang) => void; setThemePref: (t: ThemePref) => void; accent: string; setAccent: (a: string) => void };
const PrefsCtx = createContext<Ctx | null>(null);

const write = (p: Stored) => SecureStore.setItemAsync(KEY, JSON.stringify(p)).catch(() => {});

/**
 * React Native fixes the native layout direction at app start: I18nManager.forceRTL() only takes effect after the JS
 * bundle is reloaded. When the language change flips the direction (e.g. ar <-> tr/en) we persist the choice, set the
 * native direction and reload the app in place (session tokens live in SecureStore, so the user stays signed in).
 */
export function PrefsProvider({ children }: { children: React.ReactNode }) {
  const system = useColorScheme();
  const [lang, setL] = useState<Lang>('tr');
  const [themePref, setT] = useState<ThemePref>('system');
  const [accent, setA] = useState('bordo');
  const [ready, setReady] = useState(false);
  const [applying, setApplying] = useState(false);
  const stored = useRef<Stored>({ lang: 'tr', theme: 'system' });
  const scheme: Scheme = themePref === 'system' ? (system === 'dark' ? 'dark' : 'light') : themePref;
  // Applied during render so every child already sees the right palette on its first paint.
  applyScheme(scheme, accent);

  const reload = useCallback(async () => {
    setApplying(true);
    try { await reloadAppAsync('layout direction changed'); } catch { setApplying(false); }
  }, []);

  useEffect(() => {
    (async () => {
      let s: Stored = { lang: 'tr', theme: 'system' };
      try {
        const raw = await SecureStore.getItemAsync(KEY);
        if (raw) {
          const p = JSON.parse(raw);
          if (LANGS.some((l) => l.id === p.lang)) s.lang = p.lang;
          if (['system', 'light', 'dark'].includes(p.theme)) s.theme = p.theme;
          s.rtlTry = p.rtlTry;
          if (ACCENTS.some((a) => a.id === p.accent)) { s.accent = p.accent; setA(p.accent); }
        }
      } catch { /* defaults */ }
      setL(s.lang); setLangValue(s.lang); setT(s.theme);
      const want = rtlOf(s.lang);
      if (I18nManager.isRTL !== want) {
        // Native direction is out of sync with the saved language (e.g. interrupted switch): fix it once, then reload.
        if (s.rtlTry !== String(want)) {
          s = { ...s, rtlTry: String(want) }; stored.current = s; await write(s);
          I18nManager.allowRTL(want); I18nManager.forceRTL(want); I18nManager.swapLeftAndRightInRTL(want);
          await reload();
          return;
        }
      } else if (s.rtlTry) { s = { ...s, rtlTry: undefined }; await write(s); }
      stored.current = s;
      setReady(true);
    })();
  }, [reload]);

  const setLang = useCallback(async (l: Lang) => {
    const { target: want, needsReload } = directionPlan(I18nManager.isRTL, l);
    setL(l); setLangValue(l);
    const next: Stored = { ...stored.current, lang: l, rtlTry: needsReload ? String(want) : undefined };
    stored.current = next;
    await write(next);
    if (needsReload) {
      I18nManager.allowRTL(want); I18nManager.forceRTL(want); I18nManager.swapLeftAndRightInRTL(want);
      await reload();
    }
  }, [reload]);
  const setThemePref = useCallback((t: ThemePref) => { setT(t); stored.current = { ...stored.current, theme: t }; write(stored.current); }, []);

  const setAccent = useCallback((a: string) => { if (!ACCENTS.some((x) => x.id === a)) return; setA(a); stored.current = { ...stored.current, accent: a }; write(stored.current); }, []);
  const value = useMemo(() => ({ lang, themePref, scheme, ready, applying, setLang, setThemePref, accent, setAccent }), [lang, themePref, scheme, ready, applying, setLang, setThemePref, accent, setAccent]);
  return (
    <PrefsCtx.Provider value={value}>
      {ready ? children : <View style={{ flex: 1, backgroundColor: colors.bg }} />}
      {applying ? (
        <View style={{ position: 'absolute', top: 0, left: 0, right: 0, bottom: 0, backgroundColor: colors.bg, alignItems: 'center', justifyContent: 'center' }} pointerEvents="auto">
          <ActivityIndicator size="large" color={colors.primary} />
        </View>
      ) : null}
    </PrefsCtx.Provider>
  );
}
export const usePrefs = () => { const c = useContext(PrefsCtx); if (!c) throw new Error('usePrefs outside PrefsProvider'); return c; };
