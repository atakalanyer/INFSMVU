import { supabase } from '../lib/supabase';
import { PROFILE_COLUMNS, toUser } from '../lib/mappers';

import { t, tc } from '../i18n';
/** Kayıtlı kullanıcıları (asistan ve öneriler için) veritabanından getirir. */
export async function listPeople(limit = 400) {
  if (!supabase) return [];
  const { data, error } = await supabase
    .from('profiles')
    .select(PROFILE_COLUMNS)
    .order('created_at', { ascending: false })
    .limit(limit);
  if (error) return [];
  return (data || []).map(toUser);
}

const toPerson = (r) => ({
  id: r.id,
  name: r.name || t('user.fallbackName'),
  headline: r.headline || '',
  role: r.role || 'student',
  faculty: r.faculty || '',
  department: r.department || '',
  year: r.year || '',
  avatar: r.avatar_url || '',
  skills: r.skills || [],
  followers: r.followers ?? null,
  iFollow: Boolean(r.i_follow),
});

/**
 * Kişi ara (ad, başlık, bölüm, fakülte, beceri). E-posta/telefon dönmez.
 * Önce güvenli veritabanı fonksiyonu (ek-10), yoksa yalnızca ada göre basit arama.
 */
export async function searchPeople(query, { limit = 30, offset = 0 } = {}) {
  if (!supabase) return [];
  const q = String(query || '').trim().slice(0, 60);
  // ek-21: gizlilik tercihine saygılı arama; yoksa ek-10 search_people
  const a = await supabase.rpc('fsm_kisi_ara', { q, lim: limit, skip: offset });
  if (!a.error) return (a.data || []).map(toPerson);
  const { data, error } = await supabase.rpc('search_people', { q, lim: limit, skip: offset });
  if (!error) return (data || []).map(toPerson);
  const safe = q.replace(/[%_\,()]/g, ' ').trim();
  let req = supabase.from('profiles').select('id,name,headline,role,faculty,department,year,avatar_url,skills').order('name').range(offset, offset + limit - 1);
  if (safe) req = req.ilike('name', `%${safe}%`);
  const { data: rows } = await req;
  return (rows || []).map(toPerson);
}

/** Takip önerileri: ortak takip, aynı bölüm/fakülte, yeni katılanlar. */
export async function followSuggestions(limit = 12) {
  if (!supabase) return [];
  const { data, error } = await supabase.rpc('follow_suggestions', { lim: limit });
  if (error || !data?.length) return [];
  const ids = data.map((r) => r.id);
  const { data: rows } = await supabase.from('profiles').select('id,name,headline,role,faculty,department,year,avatar_url,skills').in('id', ids);
  const byId = Object.fromEntries((rows || []).map((r) => [r.id, r]));
  return data.filter((r) => byId[r.id]).map((r) => ({ ...toPerson(byId[r.id]), mutual: r.mutual || 0, reason: r.reason }));
}

export const SUGGEST_REASON = {
  mutual: (n) => tc('people.mutual', n),
  department: () => t('people.sameDept'),
  faculty: () => t('people.sameFaculty'),
  new: () => t('people.newMember'),
};

/** Takip et / bırak. */
export async function setFollow(meId, otherId, on) {
  const res = on
    ? await supabase.from('follows').insert({ follower_id: meId, following_id: otherId })
    : await supabase.from('follows').delete().eq('follower_id', meId).eq('following_id', otherId);
  if (res.error && res.error.code !== '23505') throw new Error(t('common.actionFailed'));
}
