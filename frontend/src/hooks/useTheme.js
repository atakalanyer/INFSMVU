import { useCallback, useEffect, useState } from 'react';
import { applyTheme, getThemePref, normalizeTheme } from '../lib/theme';
import { setPref as savePref } from '../lib/prefs';

/** Açık / Koyu tema (iki seçenek). */
export default function useTheme() {
  const [pref, setPref] = useState(getThemePref);
  useEffect(() => { applyTheme(pref); }, [pref]);
  useEffect(() => {
    // Başka bir bileşen temayı değiştirirse (ör. kısayol / hızlı arama / hesap eşitleme) güncellensin
    const sync = () => setPref(getThemePref());
    window.addEventListener('tema:degisti', sync);
    return () => window.removeEventListener('tema:degisti', sync);
  }, []);
  const choose = useCallback((p) => { savePref('tema', normalizeTheme(p)); setPref(getThemePref()); setTimeout(() => window.dispatchEvent(new Event('tema:degisti')), 0); }, []);
  const toggle = useCallback(() => choose(getThemePref() === 'dark' ? 'light' : 'dark'), [choose]);
  return { theme: pref, pref, toggle, choose };
}
