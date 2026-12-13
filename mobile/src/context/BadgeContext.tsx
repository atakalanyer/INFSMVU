import React, { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState } from 'react';
import { AppState } from 'react-native';

import * as Notifications from 'expo-notifications';
import { useAuth } from './AuthContext';
import { Notif, fetchNotifications, markAllNotifRead, markNotifRead, subscribeNotifications } from '../lib/misc';
import { unreadTotal } from '../lib/messages';
import { supabase } from '../lib/supabase';
import { isRemotePushActive, registerForPush } from '../lib/push';
import { setLiveUser } from '../lib/convLive';
import { touchSeen } from '../lib/presence';

Notifications.setNotificationHandler({
  handleNotification: async () => ({ shouldShowBanner: true, shouldShowList: true, shouldPlaySound: false, shouldSetBadge: true }),
});

type Ctx = { notifs: Notif[]; unreadNotifs: number; unreadMessages: number; markRead: (id: string) => void; markAll: () => void; reload: () => Promise<void>; reloadMessages: () => Promise<void> };
const BadgeCtx = createContext<Ctx | null>(null);

/** Notifications (realtime from the same `notifications` table the web uses) + unread message count + local OS notifications. */
export function BadgeProvider({ children }: { children: React.ReactNode }) {
  const { user } = useAuth();
  const uid = user?.id;
  const [notifs, setNotifs] = useState<Notif[]>([]);
  const [unreadMessages, setUnreadMessages] = useState(0);
  const permAsked = useRef(false);

  const reload = useCallback(async () => { if (uid) { try { setNotifs(await fetchNotifications(uid)); } catch { /* keep old */ } } }, [uid]);
  const reloadMessages = useCallback(async () => { if (uid) { try { setUnreadMessages(await unreadTotal()); } catch { /* keep */ } } }, [uid]);

  useEffect(() => {
    if (!uid) { setNotifs([]); setUnreadMessages(0); return; }
    reload(); reloadMessages();
    const off = subscribeNotifications(uid, (row) => {
      setNotifs((prev) => {
        const isNew = !prev.some((n) => n.id === row.id) && !row.read_at;
        if (isNew && !isRemotePushActive()) Notifications.scheduleNotificationAsync({ content: { title: row.title, body: row.body || undefined, data: { link: row.link } }, trigger: null }).catch(() => {});
        return [row, ...prev.filter((n) => n.id !== row.id)].sort((a, b) => String(b.created_at).localeCompare(String(a.created_at))).slice(0, 50);
      });
    });
    const msgCh = supabase.channel(`badge-msg-${uid}`).on('postgres_changes', { event: '*', schema: 'public', table: 'messages' }, () => reloadMessages()).subscribe();
    const sub = AppState.addEventListener('change', (s) => { if (s === 'active') { reload(); reloadMessages(); } });
    if (!permAsked.current) { permAsked.current = true; registerForPush().then((r) => { if (!r.ok && r.reason === 'denied') Notifications.requestPermissionsAsync().catch(() => {}); }); }
    return () => { off(); supabase.removeChannel(msgCh); sub.remove(); };
  }, [uid, reload, reloadMessages]);

  // Presence: channel owner + "last seen" heartbeat while the app is in the foreground (web touch_seen, every 2 min).
  useEffect(() => {
    setLiveUser(uid || null);
    if (!uid) return undefined;
    const beat = () => { if (AppState.currentState === 'active') touchSeen(); };
    beat();
    const iv = setInterval(beat, 120000);
    const sub = AppState.addEventListener('change', (s) => { if (s === 'active') beat(); });
    return () => { clearInterval(iv); sub.remove(); };
  }, [uid]);

  const unreadNotifs = notifs.filter((n) => !n.read_at).length;
  useEffect(() => { Notifications.setBadgeCountAsync(unreadNotifs + unreadMessages).catch(() => {}); }, [unreadNotifs, unreadMessages]);

  const markRead = useCallback((id: string) => {
    setNotifs((p) => p.map((n) => (n.id === id ? { ...n, read_at: n.read_at || new Date().toISOString() } : n)));
    markNotifRead(id);
  }, []);
  const markAll = useCallback(() => {
    if (!uid) return;
    const now = new Date().toISOString();
    setNotifs((p) => p.map((n) => ({ ...n, read_at: n.read_at || now })));
    markAllNotifRead(uid);
  }, [uid]);

  const value = useMemo(() => ({ notifs, unreadNotifs, unreadMessages, markRead, markAll, reload, reloadMessages }), [notifs, unreadNotifs, unreadMessages, markRead, markAll, reload, reloadMessages]);
  return <BadgeCtx.Provider value={value}>{children}</BadgeCtx.Provider>;
}
export function useBadges() { const c = useContext(BadgeCtx); if (!c) throw new Error('useBadges outside provider'); return c; }
