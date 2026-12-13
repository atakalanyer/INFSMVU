import React, { createContext, useCallback, useContext, useEffect, useMemo, useState } from 'react';
import { AppState } from 'react-native';

import { useAuth } from './AuthContext';
import * as C from '../lib/clubs';
import { Club, EventItem } from '../lib/mappers';

type Ctx = {
  loading: boolean; error: string; refresh: () => Promise<void>;
  clubs: Club[]; clubById: Record<string, Club>; myClub: Club | null; events: EventItem[]; announcements: C.Announcement[];
  myRegs: string[]; memberships: { clubId: string; status: string }[];
  isRegistered: (id: string) => boolean; toggleRegistration: (id: string) => Promise<void>;
  membershipStatus: (clubId: string) => string | null;
  setClubs: React.Dispatch<React.SetStateAction<Club[]>>; setEvents: React.Dispatch<React.SetStateAction<EventItem[]>>;
  setAnnouncements: React.Dispatch<React.SetStateAction<C.Announcement[]>>;
  setMemberships: React.Dispatch<React.SetStateAction<{ clubId: string; status: string }[]>>;
};
const ClubCtx = createContext<Ctx | null>(null);

export function ClubProvider({ children }: { children: React.ReactNode }) {
  const { user, cacheProfiles } = useAuth();
  const uid = user?.id;
  const [clubs, setClubs] = useState<Club[]>([]);
  const [events, setEvents] = useState<EventItem[]>([]);
  const [announcements, setAnnouncements] = useState<C.Announcement[]>([]);
  const [myRegs, setMyRegs] = useState<string[]>([]);
  const [memberships, setMemberships] = useState<{ clubId: string; status: string }[]>([]);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');

  const refresh = useCallback(async () => {
    if (!uid) return;
    setLoading(true); setError('');
    try {
      const d = await C.loadClubData(uid);
      setClubs(d.clubs); setEvents(d.events); setAnnouncements(d.announcements); setMyRegs(d.myRegs); setMemberships(d.memberships);
      cacheProfiles(d.profiles);
    } catch (e: any) { setError(e.message); }
    setLoading(false);
  }, [uid, cacheProfiles]);

  useEffect(() => {
    if (!uid) { setClubs([]); setEvents([]); setAnnouncements([]); setMyRegs([]); setMemberships([]); return; }
    refresh();
    const sub = AppState.addEventListener('change', (s) => { if (s === 'active') refresh(); });
    return () => sub.remove();
  }, [uid, refresh]);

  const clubById = useMemo(() => Object.fromEntries(clubs.map((c) => [c.id, c])), [clubs]);
  const myClub = useMemo(() => clubs.find((c) => c.ownerId === uid) || null, [clubs, uid]);

  const toggleRegistration = useCallback(async (eventId: string) => {
    if (!uid) return;
    const had = myRegs.includes(eventId);
    await C.setRegistration(uid, eventId, !had);
    setMyRegs((p) => (had ? p.filter((x) => x !== eventId) : [...p, eventId]));
    setEvents((p) => p.map((e) => (e.id === eventId ? { ...e, registered: Math.max(0, e.registered + (had ? -1 : 1)) } : e)));
  }, [uid, myRegs]);

  const value = useMemo<Ctx>(() => ({
    loading, error, refresh, clubs, clubById, myClub, events, announcements, myRegs, memberships,
    isRegistered: (id) => myRegs.includes(id), toggleRegistration,
    membershipStatus: (cid) => memberships.find((m) => m.clubId === cid)?.status || null,
    setClubs, setEvents, setAnnouncements, setMemberships,
  }), [loading, error, refresh, clubs, clubById, myClub, events, announcements, myRegs, memberships, toggleRegistration]);
  return <ClubCtx.Provider value={value}>{children}</ClubCtx.Provider>;
}
export function useClub() { const c = useContext(ClubCtx); if (!c) throw new Error('useClub outside ClubProvider'); return c; }
