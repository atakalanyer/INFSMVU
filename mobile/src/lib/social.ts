import { supabase } from './supabase';
import { errText } from './errors';
import { PROFILE_COLUMNS, Post, toPost, unique } from './mappers';
import { Picked, removePostFiles, uploadPostImage, uploadPostVideo } from './upload';
import { Music, cleanMusic } from './music';

export const PAGE = 20;
export type PostView = Post & {
  myReaction: string | null; saved: boolean; reactions: Record<string, number>;
  pollCounts?: number[]; myVote?: number | null;
};
export type Comment = { id: string; postId: string; userId: string; parentId: string | null; body: string; likes: number; createdAt: string; liked?: boolean };

/** Turns raw rows into views with my reaction, saved flag, reaction counts and poll results; also returns author profiles. */
export async function hydratePosts(rows: any[], userId: string): Promise<{ posts: PostView[]; profiles: any[] }> {
  const list = (rows || []).map(toPost);
  if (!list.length) return { posts: [], profiles: [] };
  const ids = list.map((p) => p.id);
  const people = unique([...list.map((p) => p.ownerId), ...list.flatMap((p) => p.tagged)]);
  const likesQ = async () => {
    const r = await supabase.from('post_likes').select('post_id,kind').eq('user_id', userId).in('post_id', ids);
    return r.error ? supabase.from('post_likes').select('post_id').eq('user_id', userId).in('post_id', ids) : r;
  };
  const [profs, likes, saves, rcounts] = await Promise.all([
    supabase.from('profiles').select(PROFILE_COLUMNS).in('id', people),
    likesQ(),
    supabase.from('post_saves').select('post_id').eq('user_id', userId).in('post_id', ids),
    supabase.rpc('post_reaction_counts', { ids }).then((r) => r, () => ({ data: null })),
  ]);
  const mine: Record<string, string> = {};
  ((likes.data as any[]) || []).forEach((r) => { mine[r.post_id] = r.kind || 'like'; });
  const saved = new Set(((saves.data as any[]) || []).map((r) => r.post_id));
  const counts: Record<string, Record<string, number>> = {};
  if (Array.isArray((rcounts as any)?.data)) (rcounts as any).data.forEach((r: any) => { (counts[r.post_id] ||= {})[r.kind] = Number(r.n); });
  const pollIds = list.filter((p) => p.poll).map((p) => p.id);
  const pollInfo: Record<string, { counts: number[]; mine: number | null }> = {};
  if (pollIds.length) {
    const [c, m] = await Promise.all([
      supabase.rpc('poll_counts', { ids: pollIds }),
      supabase.from('post_poll_votes').select('post_id,option_idx').eq('user_id', userId).in('post_id', pollIds),
    ]);
    list.filter((p) => p.poll).forEach((p) => {
      const arr = p.poll!.options.map(() => 0);
      ((c.data as any[]) || []).filter((r) => r.post_id === p.id).forEach((r) => { if (r.option_idx < arr.length) arr[r.option_idx] = Number(r.n); });
      const mv = ((m.data as any[]) || []).find((r) => r.post_id === p.id);
      pollInfo[p.id] = { counts: arr, mine: mv ? mv.option_idx : null };
    });
  }
  const posts = list.map<PostView>((p) => ({
    ...p, myReaction: mine[p.id] || null, saved: saved.has(p.id), reactions: counts[p.id] || {},
    pollCounts: pollInfo[p.id]?.counts, myVote: pollInfo[p.id]?.mine ?? null,
  }));
  return { posts, profiles: profs.data || [] };
}

export async function fetchFeed(userId: string, from = 0) {
  const { data, error } = await supabase.from('posts').select('*').order('created_at', { ascending: false }).range(from, from + PAGE - 1);
  if (error) throw new Error(errText(error, 'Gönderiler yüklenemedi.'));
  return { ...(await hydratePosts(data || [], userId)), more: (data || []).length === PAGE };
}
export async function fetchUserPosts(userId: string, authorId: string, from = 0) {
  const base = () => supabase.from('posts').select('*').eq('author_id', authorId);
  let res = await base().order('pinned_at', { ascending: false, nullsFirst: false }).order('created_at', { ascending: false }).range(from, from + PAGE - 1);
  if (res.error) res = await base().order('created_at', { ascending: false }).range(from, from + PAGE - 1);
  if (res.error) throw new Error(errText(res.error, 'Gönderiler yüklenemedi.'));
  return { ...(await hydratePosts(res.data || [], userId)), more: (res.data || []).length === PAGE };
}
export async function fetchVideos(userId: string, from = 0) {
  const { data, error } = await supabase.from('posts').select('*').not('video_path', 'is', null).order('created_at', { ascending: false }).range(from, from + PAGE - 1);
  if (error) throw new Error(errText(error, 'Videolar yüklenemedi.'));
  return { ...(await hydratePosts(data || [], userId)), more: (data || []).length === PAGE };
}
export async function fetchPost(userId: string, id: string) {
  const { data, error } = await supabase.from('posts').select('*').eq('id', id).maybeSingle();
  if (error) throw new Error(errText(error, 'Gönderi yüklenemedi.'));
  if (!data) return null;
  const h = await hydratePosts([data], userId);
  return { post: h.posts[0], profiles: h.profiles };
}
export async function fetchSaved(userId: string) {
  const { data: rows } = await supabase.from('post_saves').select('post_id').eq('user_id', userId).order('created_at', { ascending: false }).limit(60);
  const ids = (rows || []).map((r: any) => r.post_id);
  if (!ids.length) return { posts: [] as PostView[], profiles: [] as any[] };
  const { data } = await supabase.from('posts').select('*').in('id', ids);
  const h = await hydratePosts(data || [], userId);
  return { posts: ids.map((i) => h.posts.find((p) => p.id === i)).filter(Boolean) as PostView[], profiles: h.profiles };
}
export async function fetchByTag(userId: string, tag: string, from = 0) {
  const t = String(tag).replace(/[%_\\]/g, '');
  const { data, error } = await supabase.from('posts').select('*').ilike('body', `%#${t}%`).order('created_at', { ascending: false }).range(from, from + PAGE - 1);
  if (error) throw new Error(errText(error, 'Gönderiler yüklenemedi.'));
  return { ...(await hydratePosts(data || [], userId)), more: (data || []).length === PAGE };
}
export const extractTags = (body: string): string[] =>
  unique((body.match(/(^|[\s(])#([\p{L}\p{N}_]{2,40})/gu) || []).map((m) => m.trim().replace(/^\(?#/, '').toLowerCase()));
export async function fetchTrendingTags(): Promise<[string, number][]> {
  const since = new Date(Date.now() - 14 * 86400e3).toISOString();
  const { data } = await supabase.from('posts').select('body').gt('created_at', since).like('body', '%#%').order('created_at', { ascending: false }).limit(300);
  const counts: Record<string, number> = {};
  (data || []).forEach((r: any) => extractTags(r.body).forEach((t) => { counts[t] = (counts[t] || 0) + 1; }));
  return Object.entries(counts).sort((a, b) => b[1] - a[1]).slice(0, 8);
}

/** Set (or clear when same kind) a reaction. Returns the new kind. Mirrors the web's post_likes semantics. */
export async function reactToPost(userId: string, postId: string, current: string | null, kind: string): Promise<string | null> {
  const next = current === kind ? null : kind;
  let res;
  if (!next) res = await supabase.from('post_likes').delete().eq('post_id', postId).eq('user_id', userId);
  else if (!current) res = await supabase.from('post_likes').insert({ post_id: postId, user_id: userId, ...(next !== 'like' ? { kind: next } : {}) });
  else res = await supabase.from('post_likes').update({ kind: next }).eq('post_id', postId).eq('user_id', userId);
  if (res.error && res.error.code !== '23505') throw new Error(errText(res.error));
  return next;
}
export async function setSaved(userId: string, postId: string, on: boolean) {
  const r = on ? await supabase.from('post_saves').insert({ post_id: postId, user_id: userId }) : await supabase.from('post_saves').delete().eq('post_id', postId).eq('user_id', userId);
  if (r.error && r.error.code !== '23505') throw new Error(errText(r.error));
}
export async function votePoll(userId: string, postId: string, idx: number) {
  const { error } = await supabase.from('post_poll_votes').insert({ post_id: postId, user_id: userId, option_idx: idx });
  if (error) throw new Error(errText(error, 'Oy verilemedi.'));
}

export type MediaItem = Picked & { alt?: string };
export type NewPost = {
  body: string; images: MediaItem[]; video?: Picked | null; projectId?: string | null; poll?: { q: string; options: string[] } | null;
  location?: string; commentsOff?: boolean; hideLikes?: boolean; music?: Music | null; tagged?: string[];
};
const metaOf = (m: { w?: number; h?: number }, alt?: string) => {
  const o: Record<string, any> = {};
  if ((m.w || 0) > 0) o.w = Math.round(m.w!);
  if ((m.h || 0) > 0) o.h = Math.round(m.h!);
  const a = String(alt || '').trim().slice(0, 200);
  if (a) o.alt = a;
  return o;
};
export async function createPost(userId: string, p: NewPost) {
  const uploaded: string[] = [];
  try {
    const row: Record<string, any> = { author_id: userId, body: p.body.trim() || null, image_paths: [], video_path: null, poster_path: null, project_id: p.projectId || null };
    if (p.images.length) {
      const meta: any[] = [];
      for (const img of p.images) { const u = await uploadPostImage(img, userId); uploaded.push(u.path); meta.push(metaOf({ w: u.w, h: u.h }, img.alt)); }
      row.image_paths = [...uploaded]; row.media_meta = meta;
    } else if (p.video) {
      const path = await uploadPostVideo(p.video, userId); uploaded.push(path); row.video_path = path;
    }
    if (p.poll) row.poll = p.poll;
    if (p.location?.trim()) row.location = p.location.trim();
    if (p.commentsOff) row.comments_off = true;
    if (p.hideLikes) row.hide_likes = true;
    const music = cleanMusic(p.music);
    if (music) row.music = music;
    if (p.tagged?.length) row.tagged = unique(p.tagged).slice(0, 20);
    const { data, error } = await supabase.from('posts').insert(row).select('*').single();
    if (error) throw new Error(errText(error, 'Gönderi paylaşılamadı.'));
    return data;
  } catch (e) { await removePostFiles(uploaded); throw e; }
}

export type EditPatch = {
  body?: string; location?: string; commentsOff?: boolean; hideLikes?: boolean; pinned?: boolean; tagged?: string[];
  /** ordered photo list: existing ({path,w,h,alt}) and new ({uri,...}) items; undefined = untouched */
  media?: ({ path: string; w: number; h: number; alt?: string } | (Picked & { alt?: string; path?: undefined }))[];
  /** undefined = untouched, null = remove, Picked = replace */
  video?: Picked | null;
  music?: Music | null; poll?: { q: string; options: string[] } | null; projectId?: string | null;
};
/** Edits a post like the web's updatePost: only given fields change; files no longer used are removed after a successful save. */
export async function updatePost(userId: string, id: string, patch: EditPatch) {
  const { data: old, error: e0 } = await supabase.from('posts').select('image_paths,video_path,poster_path').eq('id', id).maybeSingle();
  if (e0 || !old) throw new Error('Gönderi bulunamadı.');
  const oldPaths = [...(old.image_paths || []), old.video_path, old.poster_path].filter(Boolean) as string[];
  const row: Record<string, any> = {};
  const uploaded: string[] = [];
  try {
    if ('body' in patch) row.body = String(patch.body || '').trim() || null;
    if (patch.media) {
      const list: { path: string; w: number; h: number; alt?: string }[] = [];
      for (const m of patch.media) {
        if (m.path) list.push(m as any);
        else { const u = await uploadPostImage(m as Picked, userId); uploaded.push(u.path); list.push({ path: u.path, w: u.w, h: u.h, alt: m.alt }); }
      }
      row.image_paths = list.map((m) => m.path);
      row.media_meta = list.map((m) => metaOf(m, m.alt));
      if (list.length) { row.video_path = null; row.poster_path = null; }
    }
    if (patch.video === null) { row.video_path = null; row.poster_path = null; }
    else if (patch.video) {
      const path = await uploadPostVideo(patch.video, userId); uploaded.push(path);
      row.video_path = path; row.poster_path = null; row.image_paths = []; row.media_meta = [];
    }
    if ('music' in patch) row.music = cleanMusic(patch.music);
    if ('poll' in patch) row.poll = patch.poll || null;
    if ('projectId' in patch) row.project_id = patch.projectId || null;
    if ('location' in patch) row.location = String(patch.location || '').trim() || null;
    if ('tagged' in patch) row.tagged = unique(patch.tagged || []).slice(0, 20);
    if ('commentsOff' in patch) row.comments_off = Boolean(patch.commentsOff);
    if ('hideLikes' in patch) row.hide_likes = Boolean(patch.hideLikes);
    if ('pinned' in patch) row.pinned_at = patch.pinned ? new Date().toISOString() : null;
    const { data, error } = await supabase.from('posts').update(row).eq('id', id).select('*').maybeSingle();
    if (error) throw new Error(errText(error, 'Gönderi kaydedilemedi.'));
    if (!data) throw new Error('Bu gönderiyi düzenleme yetkin yok.');
    const keep = new Set([...(data.image_paths || []), data.video_path, data.poster_path].filter(Boolean));
    const unused = oldPaths.filter((p) => !keep.has(p));
    if (unused.length) await removePostFiles(unused);
    return data;
  } catch (e) { await removePostFiles(uploaded); throw e; }
}

/** Who reacted (post_reactors RPC, same as the web ReactorsModal). */
export async function fetchReactors(postId: string) {
  const { data, error } = await supabase.rpc('post_reactors', { pid: postId, lim: 200 });
  if (error) throw new Error('Liste yüklenemedi.');
  const ids = unique((data || []).map((r: any) => r.user_id as string));
  const { data: profs } = ids.length ? await supabase.from('profiles').select(PROFILE_COLUMNS).in('id', ids) : { data: [] as any[] };
  return { rows: (data || []).map((r: any) => ({ userId: r.user_id as string, kind: (r.kind as string) || 'like' })), profiles: profs || [] };
}
export async function updatePostFields(id: string, patch: { body?: string; location?: string; commentsOff?: boolean; hideLikes?: boolean; pinned?: boolean }) {
  const row: Record<string, any> = {};
  if ('body' in patch) row.body = String(patch.body || '').trim() || null;
  if ('location' in patch) row.location = String(patch.location || '').trim() || null;
  if ('commentsOff' in patch) row.comments_off = Boolean(patch.commentsOff);
  if ('hideLikes' in patch) row.hide_likes = Boolean(patch.hideLikes);
  if ('pinned' in patch) row.pinned_at = patch.pinned ? new Date().toISOString() : null;
  const { data, error } = await supabase.from('posts').update(row).eq('id', id).select('id').maybeSingle();
  if (error) throw new Error(errText(error, 'Gönderi kaydedilemedi.'));
  if (!data) throw new Error('Bu gönderiyi düzenleme yetkin yok.');
}
export async function deletePost(id: string) {
  const { data: row } = await supabase.from('posts').select('image_paths,video_path,poster_path').eq('id', id).maybeSingle();
  const paths = row ? [...(row.image_paths || []), row.video_path, row.poster_path].filter(Boolean) : [];
  const { data: gone, error } = await supabase.from('posts').delete().eq('id', id).select('id');
  if (error) throw new Error(errText(error, 'Gönderi silinemedi.'));
  if (row && !(gone || []).length) throw new Error('Bu gönderiyi silme yetkin yok.');
  await removePostFiles(paths);
}
export async function reportContent(userId: string, type: string, targetId: string, reason: string) {
  const { error } = await supabase.from('reports').insert({ reporter_id: userId, target_type: type, target_id: String(targetId), reason });
  if (error) throw new Error(errText(error, 'Bildirim gönderilemedi.'));
}

const CSEL = 'id,post_id,user_id,parent_id,body,like_count,created_at';
const toComment = (r: any): Comment => ({ id: r.id, postId: r.post_id, userId: r.user_id, parentId: r.parent_id || null, body: r.body, likes: r.like_count || 0, createdAt: r.created_at });
export async function fetchComments(userId: string, postId: string) {
  const { data, error } = await supabase.from('post_comments').select(CSEL).eq('post_id', postId).order('created_at', { ascending: true }).limit(300);
  if (error) throw new Error(errText(error, 'Yorumlar yüklenemedi.'));
  const list = (data || []).map(toComment);
  let profiles: any[] = [];
  if (list.length) {
    const [likes, profs] = await Promise.all([
      supabase.from('post_comment_likes').select('comment_id').eq('user_id', userId).in('comment_id', list.map((c) => c.id)),
      supabase.from('profiles').select(PROFILE_COLUMNS).in('id', unique(list.map((c) => c.userId))),
    ]);
    const liked = new Set((likes.data || []).map((r: any) => r.comment_id));
    list.forEach((c) => { c.liked = liked.has(c.id); });
    profiles = profs.data || [];
  }
  return { comments: list, profiles };
}
export async function addComment(userId: string, postId: string, body: string, parentId: string | null = null) {
  const { data, error } = await supabase.from('post_comments').insert({ post_id: postId, user_id: userId, body: body.trim(), parent_id: parentId }).select(CSEL).single();
  if (error) throw new Error(errText(error, 'Yorum gönderilemedi.'));
  return toComment(data);
}
export async function deleteComment(id: string) {
  const { error } = await supabase.from('post_comments').delete().eq('id', id);
  if (error) throw new Error(errText(error, 'Yorum silinemedi.'));
}
export async function setCommentLiked(userId: string, id: string, on: boolean) {
  const r = on ? await supabase.from('post_comment_likes').insert({ comment_id: id, user_id: userId }) : await supabase.from('post_comment_likes').delete().eq('comment_id', id).eq('user_id', userId);
  if (r.error && r.error.code !== '23505') throw new Error(errText(r.error));
}
