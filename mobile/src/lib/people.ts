import { supabase } from './supabase';
import { errText } from './errors';
import { PROFILE_COLUMNS, toUser, User } from './mappers';

export type Person = { id: string; name: string; headline: string; role: string; faculty: string; department: string; year: string; avatar: string; skills: string[]; iFollow: boolean; reason?: string; mutual?: number };
const toPerson = (r: any): Person => ({
  id: r.id, name: r.name || 'Kullanıcı', headline: r.headline || '', role: r.role || 'student', faculty: r.faculty || '', department: r.department || '',
  year: r.year || '', avatar: r.avatar_url || '', skills: r.skills || [], iFollow: Boolean(r.i_follow),
});
/** Privacy-aware search (fsm_kisi_ara, ek-21) with the same fallbacks as the web app. */
export async function searchPeople(query: string, limit = 30, offset = 0): Promise<Person[]> {
  const q = String(query || '').trim().slice(0, 60);
  const a = await supabase.rpc('fsm_kisi_ara', { q, lim: limit, skip: offset });
  if (!a.error) return (a.data || []).map(toPerson);
  const b = await supabase.rpc('search_people', { q, lim: limit, skip: offset });
  if (!b.error) return (b.data || []).map(toPerson);
  const safe = q.replace(/[%_\,()]/g, ' ').trim();
  let req = supabase.from('profiles').select('id,name,headline,role,faculty,department,year,avatar_url,skills').order('name').range(offset, offset + limit - 1);
  if (safe) req = req.ilike('name', `%${safe}%`);
  const { data } = await req;
  return (data || []).map(toPerson);
}
export async function followSuggestions(limit = 12): Promise<Person[]> {
  const { data, error } = await supabase.rpc('follow_suggestions', { lim: limit });
  if (error || !data?.length) return [];
  const { data: rows } = await supabase.from('profiles').select('id,name,headline,role,faculty,department,year,avatar_url,skills').in('id', data.map((r: any) => r.id));
  const by = Object.fromEntries((rows || []).map((r: any) => [r.id, r]));
  return data.filter((r: any) => by[r.id]).map((r: any) => ({ ...toPerson(by[r.id]), mutual: r.mutual || 0, reason: r.reason }));
}
export async function setFollow(me: string, other: string, on: boolean) {
  const res = on ? await supabase.from('follows').insert({ follower_id: me, following_id: other }) : await supabase.from('follows').delete().eq('follower_id', me).eq('following_id', other);
  if (res.error && res.error.code !== '23505') throw new Error(errText(res.error, 'İşlem başarısız.'));
}
export async function myFollowingIds(me: string): Promise<string[]> {
  const { data } = await supabase.from('follows').select('following_id').eq('follower_id', me).limit(5000);
  return (data || []).map((r: any) => r.following_id);
}
export async function followCounts(profileId: string, me: string, isMe: boolean) {
  const [a, b, c] = await Promise.all([
    supabase.from('follows').select('follower_id', { count: 'exact', head: true }).eq('following_id', profileId),
    supabase.from('follows').select('following_id', { count: 'exact', head: true }).eq('follower_id', profileId),
    isMe ? Promise.resolve({ data: [] as any[] }) : supabase.from('follows').select('follower_id').eq('follower_id', me).eq('following_id', profileId),
  ]);
  return { followers: a.count || 0, following: b.count || 0, iFollow: ((c as any).data || []).length > 0 };
}
export async function followList(profileId: string, kind: 'followers' | 'following'): Promise<User[]> {
  const col = kind === 'followers' ? 'follower_id' : 'following_id';
  const other = kind === 'followers' ? 'following_id' : 'follower_id';
  const { data } = await supabase.from('follows').select(col).eq(other, profileId).order('created_at', { ascending: false }).limit(300);
  const ids = (data || []).map((r: any) => r[col]);
  if (!ids.length) return [];
  const { data: profs } = await supabase.from('profiles').select(PROFILE_COLUMNS).in('id', ids);
  return (profs || []).map(toUser).filter(Boolean) as User[];
}
export async function fetchProfile(id: string): Promise<User | null> {
  const { data } = await supabase.from('profiles').select(PROFILE_COLUMNS).eq('id', id).maybeSingle();
  return toUser(data);
}
