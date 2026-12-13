import { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState } from 'react';
import { supabase, errText } from '../lib/supabase';
import { PLACEHOLDER_USER, PROFILE_COLUMNS, toUser, userPatchToRow } from '../lib/mappers';
import { deleteAccountWithCode } from '../services/authService';

import { t as tt } from '../i18n';
import { serverText } from '../i18n/serverText';
import { isAdminEmail } from '../utils/validators';
const AuthContext = createContext(null);

export function AuthProvider({ children }) {
  const [user, setUser] = useState(null);
  const [ready, setReady] = useState(!supabase);
  const [profiles, setProfiles] = useState({});
  const pending = useRef(new Set());
  const timer = useRef(null);

  /** Profil satırlarını önbelleğe alır (arayüz başka kullanıcıları buradan okur). */
  const cacheProfiles = useCallback((rows) => {
    const list = (rows || []).filter(Boolean).map((r) => (r.avatar !== undefined ? r : toUser(r)));
    if (!list.length) return;
    setProfiles((prev) => {
      const next = { ...prev };
      list.forEach((p) => { next[p.id] = p; });
      return next;
    });
  }, []);

  const loadProfile = useCallback(async (id) => {
    const { data } = await supabase.from('profiles').select(PROFILE_COLUMNS).eq('id', id).maybeSingle();
    const u = toUser(data);
    if (!u) return u;
    // Kendi gizli bilgilerin (e-posta, telefon, tercihler): ek-21 varsa güvenli RPC, yoksa eski yöntem
    const { data: mine, error } = await supabase.rpc('fsm_benim');
    if (!error && mine) {
      u.email = mine.email || '';
      u.phone = mine.phone || '';
      u.fsm = { hazir: true, hosgeldinBitti: mine.hosgeldin_bitti_at || null, tercihler: mine.tercihler || {}, aramadaGizle: Boolean(mine.aramada_gizle), iletisimAcik: Boolean(mine.iletisim_acik) };
    } else {
      const { data: s } = await supabase.auth.getSession();
      u.email = s.session?.user?.email || '';
      const { data: ph } = await supabase.from('profiles').select('phone').eq('id', id).maybeSingle();
      u.phone = ph?.phone || '';
      u.fsm = { hazir: false, hosgeldinBitti: null, tercihler: {}, aramadaGizle: false, iletisimAcik: false };
    }
    return u;
  }, []);

  /** Yalnızca kullanıcının kendi nesnesinde yerel güncelleme (ör. tur bitti, gizlilik tercihi). */
  const patchSelf = useCallback((patch) => {
    setUser((prev) => (prev ? { ...prev, ...patch, fsm: { ...prev.fsm, ...(patch.fsm || {}) } } : prev));
  }, []);

  // Oturumu başlat ve değişiklikleri dinle
  useEffect(() => {
    if (!supabase) return undefined;
    let alive = true;

    (async () => {
      const { data } = await supabase.auth.getSession();
      if (data.session?.user) {
        const profile = await loadProfile(data.session.user.id);
        if (alive) setUser(profile);
      }
      if (alive) setReady(true);
    })();

    const { data: sub } = supabase.auth.onAuthStateChange((event) => {
      if (event === 'SIGNED_OUT') setUser(null);
    });
    return () => {
      alive = false;
      sub.subscription.unsubscribe();
    };
  }, [loadProfile]);

  /** Sunucudan gelen jetonlarla oturum açar. */
  const signInWithTokens = useCallback(async ({ access_token, refresh_token }, expectedRole) => {
    const { data, error } = await supabase.auth.setSession({ access_token, refresh_token });
    if (error || !data.session) throw new Error(errText(error, tt('actx.signIn')));
    const profile = await loadProfile(data.session.user.id);
    if (!profile) throw new Error(tt('actx.noProfile'));
    // İkinci savunma hattı: asıl kontrol sunucuda (giris-baslat/giris-bitir). Seçilen rol gerçek rolle uyuşmazsa oturum kapatılır.
    if (expectedRole && !isAdminEmail(profile.email)) {
      const rep = profile.role === 'club_rep';
      if ((expectedRole === 'club_rep') !== rep) {
        try { await supabase.auth.signOut({ scope: 'local' }); } catch { /* yoksay */ }
        throw new Error(rep
          ? serverText("Bu hesap kulüp temsilcisi hesabı. 'Kulüp Temsilcisi' seçeneğiyle giriş yap.")
        : serverText("Bu hesap öğrenci hesabı. 'Öğrenci' seçeneğiyle giriş yap."));
      }
    }
    // Başarılı giriş/kayıt: uygulama açılınca markalı karşılama ekranı + asistan selamı gösterilsin (sayfa yenilemede DEĞİL)
    try { sessionStorage.setItem('karsilama:bekliyor', '1'); } catch { /* özel pencere */ }
    setUser(profile);
    return profile;
  }, [loadProfile]);

  const signOut = useCallback(async () => {
    setUser(null);
    try {
      await supabase.auth.signOut();
    } catch {
      /* yoksay */
    }
  }, []);

  /** E-postaya gelen kod doğrulandıktan sonra hesabı ve tüm verileri sunucuda kalıcı siler. */
  const deleteAccount = useCallback(async ({ code, token }) => {
    const { data } = await supabase.auth.getSession();
    const accessToken = data.session?.access_token;
    if (!accessToken) throw new Error(tt('actx.noSession'));
    await deleteAccountWithCode({ code, token, accessToken });
    try {
      await supabase.auth.signOut({ scope: 'local' });
    } catch {
      /* hesap zaten silindi */
    }
    setUser(null);
    window.location.replace('/giris');
  }, []);

  /** Profil alanlarını veritabanında günceller. */
  const updateProfile = useCallback(async (patch) => {
    if (!user) return;
    const row = userPatchToRow(patch);
    const { error } = await supabase.from('profiles').update(row).eq('id', user.id);
    if (error) throw new Error(errText(error, tt('ep.saveFailed')));
    setUser((prev) => {
      if (!prev) return prev;
      const next = { ...prev, ...patch, links: { ...prev.links, ...(patch.links || {}) } };
      return next;
    });
  }, [user]);

  /** Herhangi bir kullanıcıyı id ile getirir; bilinmiyorsa arka planda yükler. */
  const getUser = useCallback(
    (id) => {
      if (!id) return null;
      if (user && user.id === id) return user;
      if (profiles[id]) return profiles[id];
      if (!pending.current.has(id) && supabase) {
        pending.current.add(id);
        clearTimeout(timer.current);
        timer.current = setTimeout(async () => {
          const ids = [...pending.current];
          const { data } = await supabase.from('profiles').select(PROFILE_COLUMNS).in('id', ids);
          cacheProfiles(data);
        }, 40);
      }
      return PLACEHOLDER_USER(id);
    },
    [user, profiles, cacheProfiles]
  );

  const value = useMemo(
    () => ({
      user, ready, isAuthenticated: Boolean(user), signInWithTokens, signOut, deleteAccount, updateProfile,
      getUser, cacheProfiles, patchSelf,
    }),
    [user, ready, signInWithTokens, signOut, deleteAccount, updateProfile, getUser, cacheProfiles, patchSelf]
  );

  return <AuthContext.Provider value={value}>{children}</AuthContext.Provider>;
}

export function useAuth() {
  const ctx = useContext(AuthContext);
  if (!ctx) throw new Error('useAuth must be used within AuthProvider.');
  return ctx;
}
