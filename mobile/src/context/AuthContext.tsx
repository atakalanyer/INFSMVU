import React, { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState } from 'react';
import { unregisterPush } from '../lib/push';
import { supabase } from '../lib/supabase';
import { errText } from '../lib/errors';
import { PROFILE_COLUMNS, User, placeholderUser, toUser } from '../lib/mappers';
import { isAdminEmail, isConfigured } from '../lib/config';
import { loginStart } from '../lib/api';

type Ctx = {
  user: User | null; ready: boolean; configured: boolean;
  signInWithPassword: (email: string, password: string, role: 'student' | 'club_rep') => Promise<User>;
  signInWithTokens: (t: { access_token: string; refresh_token: string }) => Promise<User>;
  signOut: () => Promise<void>;
  refreshUser: () => Promise<void>;
  updateProfile: (patch: Record<string, any>) => Promise<void>;
  getUser: (id: string) => User;
  cacheProfiles: (rows: any[]) => void;
  isAdmin: boolean;
};
const AuthContext = createContext<Ctx | null>(null);

async function loadProfile(id: string): Promise<User | null> {
  const { data } = await supabase.from('profiles').select(PROFILE_COLUMNS).eq('id', id).maybeSingle();
  const u = toUser(data);
  if (!u) return null;
  // Own private data (e-mail, phone, prefs) comes from the SECURITY DEFINER rpc fsm_benim, like the web app.
  const { data: mine, error } = await supabase.rpc('fsm_benim');
  if (!error && mine) {
    u.email = mine.email || ''; u.phone = mine.phone || '';
    u.prefs = { aramadaGizle: Boolean(mine.aramada_gizle), iletisimAcik: Boolean(mine.iletisim_acik), tercihler: mine.tercihler || {}, welcomeDone: mine.hosgeldin_bitti_at || null, ready: true };
  } else {
    const { data: s } = await supabase.auth.getSession();
    u.email = s.session?.user?.email || '';
  }
  const adm = await supabase.rpc('is_admin');
  u.isAdmin = !adm.error && adm.data === true;
  return u;
}

export function AuthProvider({ children }: { children: React.ReactNode }) {
  const [user, setUser] = useState<User | null>(null);
  const [ready, setReady] = useState(!isConfigured);
  const [profiles, setProfiles] = useState<Record<string, User>>({});
  const pending = useRef(new Set<string>());
  const timer = useRef<ReturnType<typeof setTimeout> | null>(null);

  const cacheProfiles = useCallback((rows: any[]) => {
    const list = (rows || []).filter(Boolean).map((r) => (r.avatar !== undefined ? r : toUser(r))).filter(Boolean) as User[];
    if (!list.length) return;
    setProfiles((prev) => { const n = { ...prev }; list.forEach((p) => { n[p.id] = p; }); return n; });
  }, []);

  useEffect(() => {
    if (!isConfigured) return;
    let alive = true;
    (async () => {
      try {
        const { data } = await supabase.auth.getSession();
        if (data.session?.user) {
          const p = await loadProfile(data.session.user.id);
          if (alive) setUser(p);
        }
      } catch { /* offline at start: stay signed out of UI but keep the stored session */ }
      if (alive) setReady(true);
    })();
    const { data: sub } = supabase.auth.onAuthStateChange((event) => { if (event === 'SIGNED_OUT') setUser(null); });
    return () => { alive = false; sub.subscription.unsubscribe(); };
  }, []);

  const signInWithTokens = useCallback(async ({ access_token, refresh_token }: { access_token: string; refresh_token: string }) => {
    const { data, error } = await supabase.auth.setSession({ access_token, refresh_token });
    if (error || !data.session) throw new Error(errText(error, 'Giriş yapılamadı.'));
    const p = await loadProfile(data.session.user.id);
    if (!p) throw new Error('Profil bulunamadı.');
    setUser(p);
    return p;
  }, []);

  const signInWithPassword = useCallback(async (email: string, password: string, role: 'student' | 'club_rep') => {
    const tokens = await loginStart(email.trim().toLowerCase(), password, role);
    const p = await signInWithTokens(tokens);
    // Second line of defence (the server already enforces it): selected role must match the real role.
    if (!isAdminEmail(p.email) && !p.isAdmin) {
      const rep = p.role === 'club_rep';
      if ((role === 'club_rep') !== rep) {
        try { await supabase.auth.signOut({ scope: 'local' }); } catch { /* ignore */ }
        setUser(null);
        throw new Error(rep ? "Bu hesap kulüp temsilcisi hesabı. 'Kulüp Temsilcisi' seçeneğiyle giriş yap." : "Bu hesap öğrenci hesabı. 'Öğrenci' seçeneğiyle giriş yap.");
      }
    }
    return p;
  }, [signInWithTokens]);

  const signOut = useCallback(async () => {
    setUser(null);
    await unregisterPush();
    try { await supabase.auth.signOut(); } catch { /* ignore */ }
  }, []);

  const refreshUser = useCallback(async () => {
    const { data } = await supabase.auth.getSession();
    if (data.session?.user) { const p = await loadProfile(data.session.user.id); if (p) setUser(p); }
  }, []);

  const updateProfile = useCallback(async (patch: Record<string, any>) => {
    if (!user) return;
    const map: Record<string, string> = {
      name: 'name', faculty: 'faculty', department: 'department', year: 'year', headline: 'headline', bio: 'bio',
      avatar: 'avatar_url', cover: 'cover_url', skills: 'skills', interests: 'interests', phone: 'phone', github: 'github', linkedin: 'linkedin',
    };
    const row: Record<string, any> = {};
    Object.entries(map).forEach(([k, col]) => {
      if (k in patch) row[col] = patch[k] === '' && ['avatar_url', 'cover_url', 'github', 'linkedin'].includes(col) ? null : patch[k];
    });
    const { error } = await supabase.from('profiles').update(row).eq('id', user.id);
    if (error) throw new Error(errText(error, 'Profil kaydedilemedi.'));
    setUser((prev) => (prev ? { ...prev, ...patch } : prev));
  }, [user]);

  const getUser = useCallback((id: string): User => {
    if (user && user.id === id) return user;
    if (profiles[id]) return profiles[id];
    if (!pending.current.has(id)) {
      pending.current.add(id);
      if (timer.current) clearTimeout(timer.current);
      timer.current = setTimeout(async () => {
        const ids = [...pending.current];
        const { data } = await supabase.from('profiles').select(PROFILE_COLUMNS).in('id', ids);
        cacheProfiles(data || []);
      }, 40);
    }
    return placeholderUser(id);
  }, [user, profiles, cacheProfiles]);

  const value = useMemo<Ctx>(() => ({
    user, ready, configured: isConfigured, signInWithPassword, signInWithTokens, signOut, refreshUser, updateProfile, getUser, cacheProfiles,
    isAdmin: Boolean(user?.isAdmin),
  }), [user, ready, signInWithPassword, signInWithTokens, signOut, refreshUser, updateProfile, getUser, cacheProfiles]);

  return <AuthContext.Provider value={value}>{children}</AuthContext.Provider>;
}

export function useAuth() {
  const c = useContext(AuthContext);
  if (!c) throw new Error('useAuth must be used within AuthProvider');
  return c;
}
