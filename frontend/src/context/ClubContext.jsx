import { createContext, useCallback, useContext, useEffect, useMemo, useState } from 'react';
import { supabase, errText } from '../lib/supabase';
import { PROFILE_COLUMNS, toAnnouncement, toClub, toEvent } from '../lib/mappers';
import { useAuth } from './AuthContext';

import { t as tt } from '../i18n';
const ClubContext = createContext(null);
const unique = (arr) => [...new Set(arr.filter(Boolean))];

export function ClubProvider({ children }) {
  const { user, cacheProfiles } = useAuth();
  const userId = user?.id;
  const [clubs, setClubs] = useState([]);
  const [events, setEvents] = useState([]);
  const [announcements, setAnnouncements] = useState([]);
  const [myRegs, setMyRegs] = useState([]); // kayıtlı olduğum etkinlik id'leri
  const [myMemberships, setMyMemberships] = useState([]); // {clubId,status}
  const [loading, setLoading] = useState(false);

  const clubById = useMemo(() => Object.fromEntries(clubs.map((c) => [c.id, c])), [clubs]);

  const load = useCallback(async () => {
    if (!userId) return;
    setLoading(true);
    const [c, e, a, r, m] = await Promise.all([
      supabase.from('clubs').select('*').order('created_at', { ascending: true }),
      supabase.from('events').select('*').order('event_date', { ascending: true }).limit(500),
      supabase.from('announcements').select('*').order('created_at', { ascending: false }).limit(100),
      supabase.from('event_registrations').select('event_id').eq('user_id', userId),
      supabase.from('club_members').select('club_id,status').eq('user_id', userId),
    ]);
    const clubList = (c.data || []).map(toClub);
    setClubs(clubList);
    const map = Object.fromEntries(clubList.map((x) => [x.id, x]));
    setEvents((e.data || []).map((row) => toEvent(row, map[row.club_id])));
    const anns = (a.data || []).map(toAnnouncement);
    setAnnouncements(anns);
    setMyRegs((r.data || []).map((x) => x.event_id));
    setMyMemberships((m.data || []).map((x) => ({ clubId: x.club_id, status: x.status })));
    const authorIds = unique(anns.map((x) => x.authorId));
    if (authorIds.length) {
      const { data: profs } = await supabase.from('profiles').select(PROFILE_COLUMNS).in('id', authorIds);
      cacheProfiles(profs || []);
    }
    setLoading(false);
  }, [userId, cacheProfiles]);

  useEffect(() => {
    if (!userId) {
      setClubs([]); setEvents([]); setAnnouncements([]); setMyRegs([]); setMyMemberships([]);
      return undefined;
    }
    load();
    const t = setInterval(() => { if (document.visibilityState === 'visible') load(); }, 90000);
    return () => clearInterval(t);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [userId]);

  // Etkinlik listesi zenginleştirilmiş (kulüp adı güncel kalsın)
  const allEvents = useMemo(
    () => events.map((ev) => ({ ...ev, club: clubById[ev.clubId]?.name || ev.club, clubVerified: Boolean(clubById[ev.clubId]?.verified) })),
    [events, clubById]
  );

  const myClub = useMemo(() => clubs.find((c) => c.ownerId === userId) || null, [clubs, userId]);

  /* ---------------- Kulüp profili ---------------- */
  const saveClub = useCallback(
    async (patch) => {
      if (!myClub) throw new Error(tt('cl.notFound'));
      const row = {};
      const map = {
        name: 'name', tagline: 'tagline', description: 'description', category: 'category', logo: 'logo_url',
        cover: 'cover_url', instagram: 'instagram', website: 'website', contactEmail: 'contact_email',
      };
      Object.entries(map).forEach(([k, col]) => { if (k in patch) row[col] = patch[k] === '' ? null : patch[k]; });
      const { data, error } = await supabase.from('clubs').update(row).eq('id', myClub.id).select('*').single();
      if (error) {
        if (/duplicate|unique/i.test(error.message)) throw new Error(tt('cl.err.dupName'));
        throw new Error(errText(error, tt('cl.err.save')));
      }
      setClubs((prev) => prev.map((c) => (c.id === data.id ? toClub(data) : c)));
    },
    [myClub]
  );

  const createMyClub = useCallback(
    async (name) => {
      const { data, error } = await supabase.from('clubs').insert({ owner_id: userId, name, contact_email: user.email }).select('*').single();
      if (error) throw new Error(/duplicate|unique/i.test(error.message) ? tt('cl.err.dupName') : errText(error));
      setClubs((prev) => [...prev, toClub(data)]);
    },
    [userId, user]
  );

  /* ---------------- Etkinlikler ---------------- */
  const eventRow = (f) => ({
    title: f.title, category: f.category || null, campus: f.campus || null, location: f.location || null,
    event_date: f.dateISO, time_start: f.timeStart || null, time_end: f.timeEnd || null,
    spots: Number(f.spots) || 0, description: f.description || null, image_url: f.image || null,
  });

  const createEvent = useCallback(
    async (fields) => {
      if (!myClub) throw new Error(tt('cl.err.completeFirst'));
      const { data, error } = await supabase
        .from('events').insert({ ...eventRow(fields), club_id: myClub.id, owner_id: userId }).select('*').single();
      if (error) throw new Error(errText(error, tt('cl.err.eventSave')));
      setEvents((prev) => [...prev, toEvent(data, myClub)].sort((a, b) => a.dateISO.localeCompare(b.dateISO)));
    },
    [myClub, userId]
  );

  const updateEvent = useCallback(
    async (id, fields) => {
      const { data, error } = await supabase.from('events').update(eventRow(fields)).eq('id', id).select('*').single();
      if (error) throw new Error(errText(error, tt('cl.err.eventUpdate')));
      setEvents((prev) => prev.map((e) => (e.id === id ? toEvent(data, myClub) : e)));
    },
    [myClub]
  );

  const deleteEvent = useCallback(async (id) => {
    const { error } = await supabase.from('events').delete().eq('id', id);
    if (error) throw new Error(errText(error, tt('cl.err.eventDelete')));
    setEvents((prev) => prev.filter((e) => e.id !== id));
  }, []);

  const isRegistered = useCallback((eventId) => myRegs.includes(eventId), [myRegs]);

  const toggleRegistration = useCallback(
    async (eventId) => {
      const had = myRegs.includes(eventId);
      const { error } = had
        ? await supabase.from('event_registrations').delete().eq('event_id', eventId).eq('user_id', userId)
        : await supabase.from('event_registrations').insert({ event_id: eventId, user_id: userId });
      if (error) throw new Error(errText(error, tt('cl.err.register')));
      setMyRegs((prev) => (had ? prev.filter((x) => x !== eventId) : [...prev, eventId]));
      setEvents((prev) => prev.map((e) => (e.id === eventId ? { ...e, registered: Math.max(0, e.registered + (had ? -1 : 1)) } : e)));
    },
    [myRegs, userId]
  );

  const participantsOf = useCallback(
    async (eventId) => {
      const { data } = await supabase.from('event_registrations').select('user_id,created_at').eq('event_id', eventId);
      const ids = (data || []).map((r) => r.user_id);
      if (!ids.length) return [];
      const { data: profs } = await supabase.from('profiles').select(PROFILE_COLUMNS).in('id', ids);
      cacheProfiles(profs || []);
      return (profs || []).map((p) => p.id);
    },
    [cacheProfiles]
  );

  /* ---------------- Duyurular ---------------- */
  const publishAnnouncement = useCallback(
    async ({ title, body }) => {
      if (!myClub) throw new Error(tt('cl.notFound'));
      const { data, error } = await supabase
        .from('announcements').insert({ club_id: myClub.id, author_id: userId, title, body }).select('*').single();
      if (error) throw new Error(errText(error, tt('cl.err.annPublish')));
      setAnnouncements((prev) => [toAnnouncement(data), ...prev]);
    },
    [myClub, userId]
  );

  const deleteAnnouncement = useCallback(async (id) => {
    const { error } = await supabase.from('announcements').delete().eq('id', id);
    if (error) throw new Error(errText(error, tt('cl.err.annDelete')));
    setAnnouncements((prev) => prev.filter((a) => a.id !== id));
  }, []);

  /* ---------------- Üyelik ---------------- */
  const membershipStatus = useCallback(
    (clubId) => myMemberships.find((m) => m.clubId === clubId)?.status || null,
    [myMemberships]
  );

  const applyToClub = useCallback(
    async (clubId, message, position) => {
      const { error } = await supabase.from('club_members').insert({
        club_id: clubId, user_id: userId, message: message || null,
        position_id: position?.id || null, position_title: position?.title || null,
      });
      if (error) throw new Error(/duplicate/i.test(error.message) ? tt('cl.err.already') : errText(error, tt('cl.err.apply')));
      setMyMemberships((prev) => [...prev, { clubId, status: 'pending' }]);
    },
    [userId]
  );

  const leaveClub = useCallback(
    async (clubId) => {
      const { error } = await supabase.from('club_members').delete().eq('club_id', clubId).eq('user_id', userId);
      if (error) throw new Error(errText(error));
      setMyMemberships((prev) => prev.filter((m) => m.clubId !== clubId));
    },
    [userId]
  );

  /** Kulübün üyeleri (onaylılar herkese; bekleyenler yalnızca kulüp sahibine görünür). */
  const fetchMembers = useCallback(
    async (clubId) => {
      const { data } = await supabase.from('club_members').select('*').eq('club_id', clubId).order('created_at', { ascending: false });
      const ids = (data || []).map((m) => m.user_id);
      if (ids.length) {
        const { data: profs } = await supabase.from('profiles').select(PROFILE_COLUMNS).in('id', ids);
        cacheProfiles(profs || []);
      }
      return (data || []).map((m) => ({ clubId: m.club_id, userId: m.user_id, status: m.status, message: m.message, positionTitle: m.position_title, createdAt: m.created_at }));
    },
    [cacheProfiles]
  );

  const reviewMembership = useCallback(async (clubId, memberId, status) => {
    const { error } = status === 'removed'
      ? await supabase.from('club_members').delete().eq('club_id', clubId).eq('user_id', memberId)
      : await supabase.from('club_members').update({ status }).eq('club_id', clubId).eq('user_id', memberId);
    if (error) throw new Error(errText(error, tt('common.error')));
  }, []);

  /* ---------------- Pozisyon ilanları ---------------- */
  const fetchPositions = useCallback(async (clubId) => {
    const { data } = await supabase.from('club_positions').select('*').eq('club_id', clubId).order('created_at', { ascending: false });
    return (data || []).map((p) => ({ id: p.id, clubId: p.club_id, title: p.title, description: p.description || '', isOpen: p.is_open }));
  }, []);
  const addPosition = useCallback(async (clubId, title, description) => {
    const { error } = await supabase.from('club_positions').insert({ club_id: clubId, title, description: description || null });
    if (error) throw new Error(errText(error, 'Pozisyon eklenemedi.'));
  }, []);
  const setPositionOpen = useCallback(async (id, isOpen) => {
    const { error } = await supabase.from('club_positions').update({ is_open: isOpen }).eq('id', id);
    if (error) throw new Error(errText(error, tt('adm.common.updateFailed')));
  }, []);
  const deletePosition = useCallback(async (id) => {
    const { error } = await supabase.from('club_positions').delete().eq('id', id);
    if (error) throw new Error(errText(error, 'Silinemedi.'));
  }, []);

  const value = useMemo(
    () => ({
      loading, refresh: load,
      clubs, clubById, myClub, saveClub, createMyClub,
      announcements, publishAnnouncement, deleteAnnouncement,
      allEvents, createEvent, updateEvent, deleteEvent, isRegistered, toggleRegistration, participantsOf,
      membershipStatus, applyToClub, leaveClub, fetchMembers, reviewMembership,
      fetchPositions, addPosition, setPositionOpen, deletePosition,
    }),
    [loading, load, clubs, clubById, myClub, saveClub, createMyClub, announcements, publishAnnouncement, deleteAnnouncement,
      allEvents, createEvent, updateEvent, deleteEvent, isRegistered, toggleRegistration, participantsOf,
      membershipStatus, applyToClub, leaveClub, fetchMembers, reviewMembership, fetchPositions, addPosition, setPositionOpen, deletePosition]
  );

  return <ClubContext.Provider value={value}>{children}</ClubContext.Provider>;
}

export function useClub() {
  const ctx = useContext(ClubContext);
  if (!ctx) throw new Error('useClub must be used within ClubProvider.');
  return ctx;
}
