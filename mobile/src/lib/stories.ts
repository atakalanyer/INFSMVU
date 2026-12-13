import { supabase } from './supabase';
import { PROFILE_COLUMNS, postMediaUrl } from './mappers';
import { errText } from './errors';
import { Picked, putFile, removePostFiles, resizeJpeg } from './upload';
import { Music, cleanMusic, fromRow } from './music';
import { FILTER_IDS, Overlay, cleanOverlays, packOverlays, usesNewKinds } from './storyFx';

export type Story = {
  id: string; authorId: string; type: 'image' | 'video'; src: string; poster: string; caption: string;
  views: number; createdAt: string; expiresAt: string; paths: string[];
  music: Music | null; overlays: Overlay[]; filter: string;
};
export type StoryGroup = { authorId: string; stories: Story[]; allSeen: boolean };

export const toStory = (r: any): Story => ({
  id: r.id, authorId: r.author_id, type: r.media_type, src: postMediaUrl(r.media_path), poster: postMediaUrl(r.poster_path),
  caption: r.caption || '', views: r.view_count || 0, createdAt: r.created_at, expiresAt: r.expires_at,
  paths: [r.media_path, r.poster_path].filter(Boolean),
  music: fromRow(r.music), overlays: cleanOverlays(r.overlays), filter: FILTER_IDS.includes(r.filter) ? r.filter : 'none',
});

/** Groups stories per author, own first, then unseen, then newest (same ordering rule as the web StoriesContext). */
export function groupStories(stories: Story[], seen: Set<string>, me: string): StoryGroup[] {
  const by = new Map<string, Story[]>();
  for (const s of stories) (by.get(s.authorId) || by.set(s.authorId, []).get(s.authorId)!).push(s);
  const groups = [...by.entries()].map(([authorId, list]) => {
    list.sort((a, b) => +new Date(a.createdAt) - +new Date(b.createdAt));
    return { authorId, stories: list, allSeen: list.every((s) => seen.has(s.id) || s.authorId === me) };
  });
  const last = (g: StoryGroup) => +new Date(g.stories[g.stories.length - 1].createdAt);
  return groups.sort((a, b) => (a.authorId === me ? -1 : b.authorId === me ? 1 : Number(a.allSeen) - Number(b.allSeen) || last(b) - last(a)));
}

/** Active (not yet expired) stories visible to the signed-in user; RLS (stories_select) decides what is returned. */
export async function fetchStoryGroups(me: string) {
  const { data, error } = await supabase.from('stories').select('*').gt('expires_at', new Date().toISOString()).order('created_at', { ascending: true }).limit(400);
  if (error) return { groups: [] as StoryGroup[], profiles: [] as any[], seen: new Set<string>() }; // ek-7 not installed: no stories
  const rows = data || [];
  const authors = [...new Set(rows.map((r) => r.author_id))];
  const [profs, views] = await Promise.all([
    authors.length ? supabase.from('profiles').select(PROFILE_COLUMNS).in('id', authors) : Promise.resolve({ data: [] as any[] }),
    rows.length ? supabase.from('story_views').select('story_id').eq('viewer_id', me).in('story_id', rows.map((r) => r.id)) : Promise.resolve({ data: [] as any[] }),
  ]);
  const seen = new Set<string>((views.data || []).map((v: any) => v.story_id));
  return { groups: groupStories(rows.map(toStory), seen, me), profiles: profs.data || [], seen };
}

export async function markStorySeen(story: Story, me: string) {
  if (story.authorId === me) return;
  try { await supabase.from('story_views').insert({ story_id: story.id, viewer_id: me }); } catch { /* duplicate / expired: ignore */ }
}

const rand = () => Math.random().toString(36).slice(2, 8);
export type NewStory = { caption?: string; music?: Music | null; overlays?: Overlay[]; filter?: string };
/** ek-34 (location stickers) must be installed for 'location' overlays; story_guard_version tells us. */
let guardVer = 0;
export async function locationReady() {
  if (guardVer >= 34) return true;
  try { const { data, error } = await supabase.rpc('story_guard_version'); if (!error && Number(data) >= 34) { guardVer = Number(data); return true; } } catch { /* ignore */ }
  return false;
}
/** Uploads to the `posts` bucket as <uid>/hikaye-<ts>-<rand>.<ext> (same convention as web) and inserts the row with music/overlays/filter. */
export async function createStory(me: string, p: Picked & { kind: 'image' | 'video' }, o: NewStory = {}) {
  const packed = packOverlays(o.overlays || []);
  if (packed.some((x) => x.k === 'location') && !(await locationReady())) throw new Error('Konum çıkartması için sunucu güncellemesi (ek-34) gerekiyor. Yönetici SQL güncellemesini çalıştırınca kullanılabilir.');
  const stamp = `${Date.now()}-${rand()}`;
  let media: string;
  if (p.kind === 'image') {
    const out = await resizeJpeg(p, 1440, 0.85);
    media = await putFile('posts', `${me}/hikaye-${stamp}.jpg`, out.uri, 'image/jpeg');
  } else {
    const ext = p.mimeType === 'video/quicktime' ? 'mov' : p.mimeType === 'video/webm' ? 'webm' : 'mp4';
    media = await putFile('posts', `${me}/hikaye-${stamp}.${ext}`, p.uri, p.mimeType || 'video/mp4');
  }
  const music = cleanMusic(o.music);
  const { data, error } = await supabase.from('stories').insert({
    author_id: me, media_path: media, media_type: p.kind, poster_path: null, caption: (o.caption || '').trim() || null,
    overlays: packed, filter: FILTER_IDS.includes(o.filter || '') ? o.filter : 'none', ...(music ? { music } : {}),
  }).select('*').single();
  if (error) {
    await removePostFiles([media]);
    const needs = /Geçersiz hikâye öğesi|stories_overlays_ok/i.test(String(error.message)) && usesNewKinds(packed);
    throw new Error(needs ? 'Bu çıkartmalar için sunucu güncellemesi (ek-33) gerekiyor.' : errText(error, 'Hikâye paylaşılamadı.'));
  }
  return toStory(data);
}

export async function deleteStory(s: Story) {
  const { error } = await supabase.from('stories').delete().eq('id', s.id);
  if (error) throw new Error(errText(error, 'Hikâye silinemedi.'));
  await removePostFiles(s.paths);
}

export async function fetchStoryViewers(storyId: string) {
  const { data, error } = await supabase.from('story_views').select('viewer_id,viewed_at').eq('story_id', storyId).order('viewed_at', { ascending: false }).limit(200);
  if (error) throw new Error(errText(error, 'Liste yüklenemedi.'));
  const ids = (data || []).map((r: any) => r.viewer_id);
  const { data: profs } = ids.length ? await supabase.from('profiles').select(PROFILE_COLUMNS).in('id', ids) : { data: [] as any[] };
  return { rows: data || [], profiles: profs || [] };
}

/* ------------------------- Archive & highlights (same tables/policies as web) ------------------------- */
/** My own stories including expired ones (kept 30 days by the web cleanup), newest first. */
export async function fetchArchive(me: string) {
  const { data, error } = await supabase.from('stories').select('*').eq('author_id', me).order('created_at', { ascending: false }).limit(200);
  if (error) throw new Error(errText(error, 'Arşiv yüklenemedi.'));
  return (data || []).map(toStory);
}
export type Highlight = { id: string; ownerId: string; title: string; coverStoryId: string | null; cover: Story | null; stories: Story[] };
export async function fetchHighlights(ownerId: string, me: string): Promise<Highlight[]> {
  const { data: hs, error } = await supabase.from('story_highlights').select('*').eq('owner_id', ownerId).order('position').order('created_at');
  if (error || !hs?.length) return [];
  const { data: items } = await supabase.from('story_highlight_items').select('highlight_id,story_id,added_at').in('highlight_id', hs.map((h: any) => h.id)).order('added_at');
  const sids = [...new Set((items || []).map((i: any) => i.story_id as string))];
  const { data: rows } = sids.length ? await supabase.from('stories').select('*').in('id', sids) : { data: [] as any[] };
  const byId: Record<string, Story> = Object.fromEntries((rows || []).map((r: any) => [r.id, toStory(r)]));
  return hs.map((h: any) => {
    const list = (items || []).filter((i: any) => i.highlight_id === h.id).map((i: any) => byId[i.story_id]).filter(Boolean).sort((a: Story, b: Story) => +new Date(a.createdAt) - +new Date(b.createdAt));
    return { id: h.id, ownerId: h.owner_id, title: h.title, coverStoryId: h.cover_story_id, cover: byId[h.cover_story_id] || list[list.length - 1] || null, stories: list };
  }).filter((h: Highlight) => h.stories.length || h.ownerId === me);
}
export async function createHighlight(me: string, title: string, storyIds: string[] = [], coverStoryId: string | null = null) {
  const { data, error } = await supabase.from('story_highlights').insert({ owner_id: me, title: title.trim().slice(0, 30), cover_story_id: coverStoryId || storyIds[storyIds.length - 1] || null }).select('*').single();
  if (error) throw new Error(/relation|schema cache/i.test(error.message) ? 'Öne çıkanlar için sunucu güncellemesi gerekiyor.' : errText(error, 'Öne çıkan oluşturulamadı.'));
  if (storyIds.length) {
    const { error: e2 } = await supabase.from('story_highlight_items').insert(storyIds.map((sid) => ({ highlight_id: data.id, story_id: sid })));
    if (e2) throw new Error(errText(e2, 'Hikâyeler eklenemedi.'));
  }
  return data.id as string;
}
export async function updateHighlight(id: string, p: { title?: string; coverStoryId?: string | null; add?: string[]; remove?: string[] }) {
  const patch: Record<string, any> = {};
  if (p.title !== undefined) patch.title = p.title.trim().slice(0, 30);
  if (p.coverStoryId !== undefined) patch.cover_story_id = p.coverStoryId;
  if (Object.keys(patch).length) { const { error } = await supabase.from('story_highlights').update(patch).eq('id', id); if (error) throw new Error(errText(error, 'Öne çıkan güncellenemedi.')); }
  if (p.add?.length) { const { error } = await supabase.from('story_highlight_items').upsert(p.add.map((sid) => ({ highlight_id: id, story_id: sid })), { onConflict: 'highlight_id,story_id', ignoreDuplicates: true }); if (error) throw new Error(errText(error, 'Hikâye eklenemedi.')); }
  if (p.remove?.length) { const { error } = await supabase.from('story_highlight_items').delete().eq('highlight_id', id).in('story_id', p.remove); if (error) throw new Error(errText(error, 'Hikâye çıkarılamadı.')); }
}
export async function deleteHighlight(id: string) {
  const { error } = await supabase.from('story_highlights').delete().eq('id', id);
  if (error) throw new Error(errText(error, 'Öne çıkan silinemedi.'));
}

/* ------------------------- Poll / slider stickers ------------------------- */
export type PollResult = { idx: number; my?: number | null; p0?: number; p1?: number; avg?: number; n?: number; c0?: number; c1?: number };
export async function fetchPollResults(storyId: string): Promise<Record<number, PollResult>> {
  try {
    const { data, error } = await supabase.rpc('story_poll_results', { p_story: storyId });
    if (error || !Array.isArray(data)) return {};
    return Object.fromEntries(data.filter((r: any) => r && Number.isInteger(r.idx)).map((r: any) => [r.idx, r]));
  } catch { return {}; }
}
export async function votePoll(storyId: string, idx: number, voter: string, choice: number) {
  const { error } = await supabase.from('story_poll_votes').insert({ story_id: storyId, idx, voter_id: voter, choice: Math.round(choice) });
  if (error && !/duplicate key/i.test(error.message || '')) throw new Error(errText(error, 'Oyun kaydedilemedi.'));
}

/** What changes when a highlight is saved: stories to add / remove, and the cover (falls back to the first story, like the web). */
export function highlightDiff(before: string[], picked: string[], cover: string | null) {
  return {
    add: picked.filter((x) => !before.includes(x)),
    remove: before.filter((x) => !picked.includes(x)),
    coverStoryId: cover && picked.includes(cover) ? cover : picked[0] ?? null,
  };
}
