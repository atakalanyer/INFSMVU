import { supabase } from './supabase';
import { errText } from './errors';
import { t } from '../i18n';
import { PROFILE_COLUMNS, PROJECT_SELECT, Project, toProject } from './mappers';
import { PostView, hydratePosts } from './social';

/* ---- Profile sections (profile_entries, ek-10) — same kinds/fields as the web ProfileSections ---- */
export type SectionCfg = {
  kind: string; title: string; icon: string; add: string; fTitle: string; fOrg: string; ph: string; phOrg?: string;
  dates?: boolean; current?: string; loc?: boolean; desc?: boolean; dateOne?: string; url?: string; levels?: string[]; empty?: string;
};
export const LEVELS = ['Başlangıç', 'Orta', 'İleri', 'Ana dil'];
export const SECTIONS: SectionCfg[] = [
  { kind: 'experience', title: 'Deneyim', icon: 'briefcase-outline', add: 'Deneyim ekle', fTitle: 'Pozisyon', fOrg: 'Kurum / şirket', ph: 'Örn. Yazılım Stajyeri', phOrg: 'Örn. ASELSAN', dates: true, current: 'Hâlâ bu pozisyondayım', loc: true, desc: true, empty: 'Staj, yarı zamanlı iş, kulüp görevi ya da proje rolünü ekle.' },
  { kind: 'education', title: 'Eğitim', icon: 'school-outline', add: 'Eğitim ekle', fTitle: 'Bölüm / program', fOrg: 'Okul', ph: 'Örn. Bilgisayar Mühendisliği (Lisans)', phOrg: 'Örn. Fatih Sultan Mehmet Vakıf Üniversitesi', dates: true, current: 'Hâlâ okuyorum', desc: true, empty: 'Okulunu, bölümünü ve tarihleri ekle.' },
  { kind: 'volunteer', title: 'Gönüllülük', icon: 'people-outline', add: 'Gönüllülük ekle', fTitle: 'Rol', fOrg: 'Kuruluş', ph: 'Örn. Eğitim gönüllüsü', phOrg: 'Örn. TEGV', dates: true, current: 'Hâlâ devam ediyor', desc: true },
  { kind: 'certificate', title: 'Lisans ve sertifikalar', icon: 'ribbon-outline', add: 'Sertifika ekle', fTitle: 'Sertifika adı', fOrg: 'Veren kurum', ph: 'Örn. Google Data Analytics', phOrg: 'Örn. Coursera', dateOne: 'Veriliş tarihi', url: 'Doğrulama bağlantısı' },
  { kind: 'award', title: 'Onurlar ve ödüller', icon: 'star-outline', add: 'Ödül ekle', fTitle: 'Ödül', fOrg: 'Veren', ph: 'Örn. TEKNOFEST Finalisti', phOrg: 'Örn. T3 Vakfı', dateOne: 'Tarih', desc: true },
  { kind: 'language', title: 'Diller', icon: 'globe-outline', add: 'Dil ekle', fTitle: 'Dil', fOrg: 'Seviye', ph: 'Örn. İngilizce', levels: LEVELS },
  { kind: 'publication', title: 'Yayınlar', icon: 'document-text-outline', add: 'Yayın ekle', fTitle: 'Başlık', fOrg: 'Yayıncı / dergi', ph: 'Örn. Derin öğrenme ile ...', phOrg: 'Örn. IEEE', dateOne: 'Yayın tarihi', url: 'Bağlantı', desc: true },
];
export const sectionOf = (kind: string) => SECTIONS.find((s) => s.kind === kind);
export type Entry = { id: string; kind: string; title: string; org: string; location: string; start: string; end: string; current: boolean; description: string; url: string };
const toEntry = (r: any): Entry => ({
  id: r.id, kind: r.kind, title: r.title || '', org: r.org || '', location: r.location || '', start: r.start_date ? String(r.start_date).slice(0, 7) : '',
  end: r.end_date ? String(r.end_date).slice(0, 7) : '', current: Boolean(r.is_current), description: r.description || '', url: r.url || '',
});
export async function fetchEntries(userId: string): Promise<Entry[]> {
  const { data, error } = await supabase.from('profile_entries').select('*').eq('user_id', userId)
    .order('is_current', { ascending: false }).order('start_date', { ascending: false, nullsFirst: false }).order('created_at', { ascending: false });
  return error ? [] : (data || []).map(toEntry);
}
/** Validates a form like the web EntryForm; returns a message or '' when ok. Month format is YYYY-MM. */
export function validateEntry(sec: SectionCfg, f: { title: string; start: string; end: string; current: boolean; url: string }): string {
  if (!f.title.trim()) return t('{x} gerekli.', { x: t(sec.fTitle) });
  const ym = /^\d{4}-(0[1-9]|1[0-2])$/;
  if (f.start && !ym.test(f.start)) return t('Tarih YYYY-AA biçiminde olmalı.');
  if (f.end && !f.current && !ym.test(f.end)) return t('Tarih YYYY-AA biçiminde olmalı.');
  if (f.url && !/^https?:\/\/\S+\.\S+/i.test(f.url.trim())) return 'Bağlantı https:// ile başlamalı.';
  if (f.start && f.end && !f.current && f.end < f.start) return 'Bitiş tarihi başlangıçtan önce olamaz.';
  return '';
}
export function entryRow(userId: string, sec: SectionCfg, f: Entry | Omit<Entry, 'id' | 'kind'>) {
  return {
    user_id: userId, kind: sec.kind, title: f.title.trim(), org: f.org.trim() || null,
    location: sec.loc ? f.location.trim() || null : null,
    start_date: f.start ? `${f.start}-01` : null,
    end_date: sec.dates && !f.current && f.end ? `${f.end}-01` : null,
    is_current: Boolean(sec.dates && f.current),
    description: sec.desc ? f.description.trim() || null : null,
    url: sec.url ? f.url.trim() || null : null,
  };
}
export async function saveEntry(userId: string, sec: SectionCfg, f: Omit<Entry, 'id' | 'kind'>, id?: string) {
  const row = entryRow(userId, sec, f);
  const res = id ? await supabase.from('profile_entries').update(row).eq('id', id).eq('user_id', userId) : await supabase.from('profile_entries').insert(row);
  if (res.error) throw new Error(/relation|schema cache/i.test(res.error.message) ? 'Bu bölüm için yöneticinin ek-10 SQL dosyasını çalıştırması gerekiyor.' : errText(res.error, 'Kaydedilemedi.'));
}
export async function deleteEntry(userId: string, id: string) {
  const { error } = await supabase.from('profile_entries').delete().eq('id', id).eq('user_id', userId);
  if (error) throw new Error(errText(error, 'Silinemedi.'));
}

/* ---- Badges are derived from profile data (no table), exactly as web computeBadges ---- */
export function computeBadges(p: { founder?: string | null; owned: number; joined: number; likes: number; checkins: number }) {
  const b: { id: string; icon: string; label: string }[] = [];
  if (p.founder) b.push({ id: 'founder', icon: 'star', label: p.founder });
  if (p.owned >= 1) b.push({ id: 'owner', icon: 'ribbon', label: 'Proje sahibi' });
  if (p.owned >= 3) b.push({ id: 'builder', icon: 'ribbon', label: 'Üretken (3+ proje)' });
  if (p.joined >= 1) b.push({ id: 'team', icon: 'person-add', label: 'Takım oyuncusu' });
  if (p.likes >= 10) b.push({ id: 'popular', icon: 'star', label: 'Beğenilen (10+ beğeni)' });
  if (p.checkins >= 1) b.push({ id: 'attendee', icon: 'qr-code', label: 'Etkinlik katılımcısı' });
  if (p.checkins >= 5) b.push({ id: 'regular', icon: 'qr-code', label: 'Kampüs gönüllüsü (5+ etkinlik)' });
  return b;
}
export const hostOf = (u: string) => { try { return new URL(u).hostname.replace(/^www\./, ''); } catch { return u; } };
/** Bio is cut at 220 chars / 4 lines with a "devamı" toggle, as on the web. */
export const BIO_MAX = 220;
export const isLongBio = (bio: string) => bio.length > BIO_MAX || bio.split('\n').length > 4;
export const shortBio = (bio: string) => `${bio.slice(0, BIO_MAX).trimEnd()}…`;
export const safeUrl = (u: string) => (/^https?:\/\//i.test(u) ? u : `https://${u}`);

/* ---- Social extras (all existing tables / RPCs; every failure degrades to empty) ---- */
export type Social = { followsMe: boolean; location: string; website: string; mutual: { ids: string[]; total: number }; checkins: { eventId: string; title: string; date: string }[]; founder: string | null; club: { id: string; name: string } | null; storyAuthor: boolean; storySeen: boolean };
export async function fetchSocial(profileId: string, me: string, isMe: boolean): Promise<{ social: Social; mutualProfiles: any[] }> {
  const safe = async <T,>(p: PromiseLike<T>, d: T): Promise<T> => { try { return await p; } catch { return d; } };
  const [c, d, e, f, g, h] = await Promise.all([
    isMe ? { data: [] as any[] } : safe(supabase.from('follows').select('follower_id').eq('follower_id', profileId).eq('following_id', me) as any, { data: [] as any[] } as any),
    safe(supabase.from('profiles').select('location,website').eq('id', profileId).maybeSingle() as any, { data: null, error: true } as any),
    isMe ? { data: [] as any[], error: null } : safe(supabase.rpc('mutual_followers', { target: profileId, lim: 3 }) as any, { data: [], error: true } as any),
    safe(supabase.from('event_checkins').select('event_id,created_at,events(id,title,event_date)').eq('user_id', profileId) as any, { data: [] } as any),
    safe(supabase.from('founders').select('title').eq('user_id', profileId).maybeSingle() as any, { data: null } as any),
    safe(supabase.from('stories').select('id').eq('author_id', profileId).gt('expires_at', new Date().toISOString()).limit(20) as any, { data: [] } as any),
  ]);
  const club: any = await safe(supabase.from('clubs').select('id,name').eq('owner_id', profileId).limit(1).maybeSingle() as any, { data: null } as any);
  const live: string[] = (((h as any).data || []) as any[]).map((r) => r.id);
  let seenAll = true;
  if (live.length && !isMe) { const v: any = await safe(supabase.from('story_views').select('story_id').eq('viewer_id', me).in('story_id', live) as any, { data: [] } as any); seenAll = live.every((id) => ((v.data || []) as any[]).some((r) => r.story_id === id)); }
  const mrows: any[] = (e as any).error ? [] : (e as any).data || [];
  let mutualProfiles: any[] = [];
  if (mrows.length) { const { data } = await supabase.from('profiles').select(PROFILE_COLUMNS).in('id', mrows.map((r) => r.id)); mutualProfiles = data || []; }
  const dd: any = d;
  return {
    mutualProfiles,
    social: {
      followsMe: Boolean(((c as any).data || []).length),
      location: !dd.error && dd.data ? dd.data.location || '' : '', website: !dd.error && dd.data ? dd.data.website || '' : '',
      mutual: { ids: mrows.map((r) => r.id), total: mrows[0]?.total || 0 },
      checkins: (((f as any).data || []) as any[]).filter((r) => r.events).map((r) => ({ eventId: r.event_id, title: r.events.title, date: r.events.event_date })),
      founder: (g as any).data?.title || null,
      club: club.data ? { id: club.data.id, name: club.data.name } : null, storyAuthor: live.length > 0, storySeen: isMe ? false : seenAll,
    },
  };
}
export async function fetchJoinedProjects(profileId: string, ownedIds: string[]): Promise<Project[]> {
  const { data: rows } = await supabase.from('project_team').select('project_id').eq('user_id', profileId);
  const ids = (rows || []).map((r: any) => r.project_id as string).filter((id) => !ownedIds.includes(id));
  if (!ids.length) return [];
  const { data } = await supabase.from('projects').select(PROJECT_SELECT).in('id', ids);
  return (data || []).map(toProject);
}
export async function fetchTagged(userId: string, personId: string, from = 0): Promise<{ posts: PostView[]; profiles: any[] }> {
  const { data, error } = await supabase.from('posts').select('*').contains('tagged', [personId]).order('created_at', { ascending: false }).range(from, from + 19);
  if (error) return { posts: [], profiles: [] };
  return hydratePosts(data || [], userId);
}
