import { supabase } from './supabase';
import { errText } from './errors';
import { Club, EventItem, PROFILE_COLUMNS, toClub, toEvent, unique } from './mappers';

export type Announcement = { id: string; clubId: string; authorId: string; title: string; body: string; createdAt: string };
const toAnn = (r: any): Announcement => ({ id: r.id, clubId: r.club_id, authorId: r.author_id, title: r.title, body: r.body, createdAt: r.created_at });

export async function loadClubData(userId: string) {
  const [c, e, a, r, m] = await Promise.all([
    supabase.from('clubs').select('*').order('created_at', { ascending: true }),
    supabase.from('events').select('*').order('event_date', { ascending: true }).limit(500),
    supabase.from('announcements').select('*').order('created_at', { ascending: false }).limit(100),
    supabase.from('event_registrations').select('event_id').eq('user_id', userId),
    supabase.from('club_members').select('club_id,status').eq('user_id', userId),
  ]);
  const err = c.error || e.error;
  if (err) throw new Error(errText(err, 'Kulüp verileri yüklenemedi.'));
  const anns = (a.data || []).map(toAnn);
  const ids = unique(anns.map((x) => x.authorId));
  const { data: profs } = ids.length ? await supabase.from('profiles').select(PROFILE_COLUMNS).in('id', ids) : { data: [] as any[] };
  return {
    clubs: (c.data || []).map(toClub) as Club[], events: (e.data || []).map(toEvent) as EventItem[], announcements: anns,
    myRegs: (r.data || []).map((x: any) => x.event_id as string),
    memberships: (m.data || []).map((x: any) => ({ clubId: x.club_id as string, status: x.status as string })),
    profiles: profs || [],
  };
}
const eventRow = (f: EventForm) => ({
  title: f.title, category: f.category || null, campus: f.campus || null, location: f.location || null, event_date: f.dateISO,
  time_start: f.timeStart || null, time_end: f.timeEnd || null, spots: Number(f.spots) || 0, description: f.description || null, image_url: f.image || null,
});
export type EventForm = { title: string; category: string; campus: string; location: string; dateISO: string; timeStart: string; timeEnd: string; spots: string | number; description: string; image: string };
export async function createEvent(clubId: string, ownerId: string, f: EventForm) {
  const { data, error } = await supabase.from('events').insert({ ...eventRow(f), club_id: clubId, owner_id: ownerId }).select('*').single();
  if (error) throw new Error(errText(error, 'Etkinlik kaydedilemedi.'));
  return toEvent(data);
}
export async function updateEvent(id: string, f: EventForm) {
  const { data, error } = await supabase.from('events').update(eventRow(f)).eq('id', id).select('*').single();
  if (error) throw new Error(errText(error, 'Etkinlik güncellenemedi.'));
  return toEvent(data);
}
export async function deleteEvent(id: string) {
  const { error } = await supabase.from('events').delete().eq('id', id);
  if (error) throw new Error(errText(error, 'Etkinlik silinemedi.'));
}
export async function setRegistration(userId: string, eventId: string, on: boolean) {
  const { error } = on ? await supabase.from('event_registrations').insert({ event_id: eventId, user_id: userId }) : await supabase.from('event_registrations').delete().eq('event_id', eventId).eq('user_id', userId);
  if (error) throw new Error(errText(error, 'Kayıt işlemi başarısız.'));
}
export async function participantsOf(eventId: string) {
  const { data } = await supabase.from('event_registrations').select('user_id').eq('event_id', eventId);
  const ids = (data || []).map((r: any) => r.user_id);
  if (!ids.length) return [];
  const { data: profs } = await supabase.from('profiles').select(PROFILE_COLUMNS).in('id', ids);
  return profs || [];
}
export async function checkinCode(eventId: string): Promise<string | null> {
  const { data } = await supabase.from('event_checkin_codes').select('code').eq('event_id', eventId).maybeSingle();
  return data?.code ?? null;
}
export async function eventCheckin(eventId: string, code: string) {
  const { data, error } = await supabase.rpc('event_checkin', { p_event: eventId, p_code: code });
  if (error) throw new Error(errText(error, 'Yoklama alınamadı.'));
  return data;
}
export async function saveClub(clubId: string, patch: Partial<Club>) {
  const map: Record<string, string> = { name: 'name', tagline: 'tagline', description: 'description', category: 'category', logo: 'logo_url', cover: 'cover_url', instagram: 'instagram', website: 'website', contactEmail: 'contact_email' };
  const row: Record<string, any> = {};
  Object.entries(map).forEach(([k, col]) => { if (k in patch) row[col] = (patch as any)[k] === '' ? null : (patch as any)[k]; });
  const { data, error } = await supabase.from('clubs').update(row).eq('id', clubId).select('*').single();
  if (error) throw new Error(/duplicate|unique/i.test(error.message) ? 'Bu isimde bir kulüp zaten var.' : errText(error, 'Kulüp kaydedilemedi.'));
  return toClub(data);
}
export async function createMyClub(userId: string, name: string, email: string) {
  const { data, error } = await supabase.from('clubs').insert({ owner_id: userId, name, contact_email: email }).select('*').single();
  if (error) throw new Error(/duplicate|unique/i.test(error.message) ? 'Bu isimde bir kulüp zaten var.' : errText(error));
  return toClub(data);
}
export async function publishAnnouncement(clubId: string, authorId: string, title: string, body: string) {
  const { data, error } = await supabase.from('announcements').insert({ club_id: clubId, author_id: authorId, title, body }).select('*').single();
  if (error) throw new Error(errText(error, 'Duyuru yayınlanamadı.'));
  return toAnn(data);
}
export async function deleteAnnouncement(id: string) {
  const { error } = await supabase.from('announcements').delete().eq('id', id);
  if (error) throw new Error(errText(error, 'Duyuru silinemedi.'));
}
export async function applyToClub(clubId: string, userId: string, message: string, position?: { id: string; title: string } | null) {
  const { error } = await supabase.from('club_members').insert({ club_id: clubId, user_id: userId, message: message || null, position_id: position?.id || null, position_title: position?.title || null });
  if (error) throw new Error(/duplicate/i.test(error.message) ? 'Zaten başvurdun veya üyesin.' : errText(error, 'Başvuru gönderilemedi.'));
}
export async function leaveClub(clubId: string, userId: string) {
  const { error } = await supabase.from('club_members').delete().eq('club_id', clubId).eq('user_id', userId);
  if (error) throw new Error(errText(error));
}
export type Member = { userId: string; status: string; message: string | null; positionTitle: string | null; createdAt: string };
export async function fetchMembers(clubId: string) {
  const { data } = await supabase.from('club_members').select('*').eq('club_id', clubId).order('created_at', { ascending: false });
  const ids = (data || []).map((m: any) => m.user_id);
  const { data: profs } = ids.length ? await supabase.from('profiles').select(PROFILE_COLUMNS).in('id', ids) : { data: [] as any[] };
  return { list: (data || []).map((m: any): Member => ({ userId: m.user_id, status: m.status, message: m.message, positionTitle: m.position_title, createdAt: m.created_at })), profiles: profs || [] };
}
export async function reviewMembership(clubId: string, memberId: string, status: 'approved' | 'rejected' | 'removed') {
  const { error } = status === 'removed' ? await supabase.from('club_members').delete().eq('club_id', clubId).eq('user_id', memberId) : await supabase.from('club_members').update({ status }).eq('club_id', clubId).eq('user_id', memberId);
  if (error) throw new Error(errText(error));
}
export type Position = { id: string; title: string; description: string; isOpen: boolean };
export async function fetchPositions(clubId: string): Promise<Position[]> {
  const { data } = await supabase.from('club_positions').select('*').eq('club_id', clubId).order('created_at', { ascending: false });
  return (data || []).map((p: any) => ({ id: p.id, title: p.title, description: p.description || '', isOpen: p.is_open }));
}
export async function addPosition(clubId: string, title: string, description: string) {
  const { error } = await supabase.from('club_positions').insert({ club_id: clubId, title, description: description || null });
  if (error) throw new Error(errText(error, 'Pozisyon eklenemedi.'));
}
export async function setPositionOpen(id: string, open: boolean) {
  const { error } = await supabase.from('club_positions').update({ is_open: open }).eq('id', id);
  if (error) throw new Error(errText(error, 'Güncellenemedi.'));
}
export async function deletePosition(id: string) {
  const { error } = await supabase.from('club_positions').delete().eq('id', id);
  if (error) throw new Error(errText(error, 'Silinemedi.'));
}
