import { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState } from 'react';
import { supabase, errText } from '../lib/supabase';
import { PROFILE_COLUMNS, PROJECT_SELECT, toProject } from '../lib/mappers';
import { cleanMusic, fromRow } from '../utils/music';
import { extractTags } from '../utils/hashtags';
import { postMediaUrl, removePostFiles, uploadPostImages, uploadPostVideo } from '../utils/postMedia';
import { REACTION_IDS } from '../utils/reactions';
import useIsAdmin from '../hooks/useIsAdmin';
import { useAuth } from './AuthContext';
import { usePosts } from './PostsContext';

import { t as tt } from '../i18n';
/**
 * Kullanıcı gönderileri (yazı / fotoğraf / video / proje paylaşımı), tepkiler, kaydetme, yorumlar,
 * düzenleme, sabitleme ve kişi etiketleme. Tamamen veritabanındaki gerçek verilerden oluşur.
 * (Proje ilanları ayrı: PostsContext.)
 */
const SocialContext = createContext(null);
const PAGE = 20;
const SELECT = '*';

const unique = (arr) => [...new Set(arr.filter(Boolean))];

/** media_meta öğesi: { w, h, alt? } (boş alt metin gönderilmez) */
const metaOf = (m, alt) => {
  const o = {};
  if (m?.w > 0) o.w = Math.round(m.w);
  if (m?.h > 0) o.h = Math.round(m.h);
  const a = String(alt || '').trim().slice(0, 200);
  if (a) o.alt = a;
  return o;
};

export const toSocialPost = (r) => {
  const paths = r.image_paths || [];
  const meta = Array.isArray(r.media_meta) ? r.media_meta : [];
  return {
    kind: 'post',
    id: r.id,
    ownerId: r.author_id,
    body: r.body || '',
    images: paths.map(postMediaUrl),
    // Fotoğraf başına: adres, depo yolu, gerçek boyut, erişilebilirlik metni
    media: paths.map((p, i) => ({
      path: p,
      src: postMediaUrl(p),
      w: Number(meta[i]?.w) || 0,
      h: Number(meta[i]?.h) || 0,
      alt: typeof meta[i]?.alt === 'string' ? meta[i].alt : '',
    })),
    video: postMediaUrl(r.video_path),
    poster: postMediaUrl(r.poster_path),
    videoPath: r.video_path || null,
    mediaPaths: [...paths, r.video_path, r.poster_path].filter(Boolean),
    projectId: r.project_id || null,
    music: fromRow(r.music),
    poll: r.poll && Array.isArray(r.poll.options) ? { q: String(r.poll.q || ''), options: r.poll.options.map(String) } : null,
    location: r.location || '',
    tagged: Array.isArray(r.tagged) ? r.tagged : [],
    pinned: Boolean(r.pinned_at),
    commentsOff: Boolean(r.comments_off),
    hideLikes: Boolean(r.hide_likes),
    edited: Boolean(r.edited_at),
    likes: r.like_count || 0,
    commentCount: r.comment_count || 0,
    createdAt: r.created_at,
  };
};

const toComment = (r) => ({
  id: r.id, postId: r.post_id, userId: r.user_id, parentId: r.parent_id || null,
  body: r.body, likes: r.like_count || 0, createdAt: r.created_at,
});

export function SocialProvider({ children }) {
  const { user, cacheProfiles } = useAuth();
  const { attachProfiles } = usePosts();
  const userId = user?.id;
  const { isAdmin } = useIsAdmin(userId);

  const [byId, setById] = useState({});
  const [feedIds, setFeedIds] = useState([]);
  const [projectsById, setProjectsById] = useState({});
  const [myReactions, setMyReactions] = useState({}); // { [postId]: 'like' | 'celebrate' | ... }
  const [reactionCounts, setReactionCounts] = useState({}); // { [postId]: { like: 3, love: 1 } }
  const [savedIds, setSavedIds] = useState([]);
  const [commentsBy, setCommentsBy] = useState({});
  const [commentLikedIds, setCommentLikedIds] = useState([]);
  const [polls, setPolls] = useState({}); // { [postId]: { counts: number[], mine: number|null } }
  const [loading, setLoading] = useState(false);
  const [hasMore, setHasMore] = useState(false);
  const [error, setError] = useState('');
  const busy = useRef(new Set());
  const feedLen = useRef(0);
  feedLen.current = feedIds.length;

  const patchPost = (id, fn) => setById((prev) => (prev[id] ? { ...prev, [id]: fn(prev[id]) } : prev));

  /** Satırları arayüz modeline çevirir; yazar/etiket/proje profillerini, tepki ve kayıt durumlarını yükler. */
  const hydrate = useCallback(
    async (rows) => {
      const list = (rows || []).map(toSocialPost);
      if (!list.length) return list;
      const ids = list.map((p) => p.id);
      const peopleIds = unique([...list.map((p) => p.ownerId), ...list.flatMap((p) => p.tagged)]);
      const projectIds = unique(list.map((p) => p.projectId));
      const likesQ = async () => {
        const r = await supabase.from('post_likes').select('post_id,kind').eq('user_id', userId).in('post_id', ids);
        // ek-10 çalıştırılmadıysa "kind" sütunu yoktur: eski biçimle devam
        return r.error ? supabase.from('post_likes').select('post_id').eq('user_id', userId).in('post_id', ids) : r;
      };
      const [profiles, likes, saves, projects, rcounts] = await Promise.all([
        peopleIds.length ? supabase.from('profiles').select(PROFILE_COLUMNS).in('id', peopleIds) : { data: [] },
        likesQ(),
        supabase.from('post_saves').select('post_id').eq('user_id', userId).in('post_id', ids),
        projectIds.length ? supabase.from('projects').select(PROJECT_SELECT).in('id', projectIds) : { data: [] },
        supabase.rpc('post_reaction_counts', { ids }).then((r) => r, () => ({ data: null })),
      ]);
      cacheProfiles(profiles.data || []);
      const projectList = (projects.data || []).map(toProject);
      if (projectList.length) await attachProfiles(projectList);
      setProjectsById((prev) => ({ ...prev, ...Object.fromEntries(projectList.map((p) => [p.id, p])) }));
      setById((prev) => ({ ...prev, ...Object.fromEntries(list.map((p) => [p.id, p])) }));
      const mine = likes.data || [];
      setMyReactions((prev) => {
        const next = { ...prev };
        ids.forEach((id) => { delete next[id]; });
        mine.forEach((r) => { next[r.post_id] = REACTION_IDS.includes(r.kind) ? r.kind : 'like'; });
        return next;
      });
      if (Array.isArray(rcounts?.data)) {
        setReactionCounts((prev) => {
          const next = { ...prev };
          ids.forEach((id) => { next[id] = {}; });
          rcounts.data.forEach((r) => { next[r.post_id] = { ...(next[r.post_id] || {}), [r.kind]: Number(r.n) }; });
          return next;
        });
      }
      setSavedIds((prev) => unique([...prev, ...(saves.data || []).map((r) => r.post_id)]));
      const pollPosts = list.filter((p) => p.poll);
      if (pollPosts.length) {
        const pids = pollPosts.map((p) => p.id);
        const [counts, minev] = await Promise.all([
          supabase.rpc('poll_counts', { ids: pids }),
          supabase.from('post_poll_votes').select('post_id,option_idx').eq('user_id', userId).in('post_id', pids),
        ]);
        setPolls((prev) => {
          const next = { ...prev };
          pollPosts.forEach((p) => {
            const c = p.poll.options.map(() => 0);
            (counts.data || []).filter((r) => r.post_id === p.id).forEach((r) => { if (r.option_idx < c.length) c[r.option_idx] = Number(r.n); });
            const m = (minev.data || []).find((r) => r.post_id === p.id);
            next[p.id] = { counts: c, mine: m ? m.option_idx : null };
          });
          return next;
        });
      }
      return list;
    },
    [userId, cacheProfiles, attachProfiles]
  );

  const loadFeed = useCallback(
    async ({ more = false } = {}) => {
      if (!userId) return;
      setLoading(true);
      setError('');
      const from = more ? feedLen.current : 0;
      const { data, error: err } = await supabase
        .from('posts').select(SELECT).order('created_at', { ascending: false }).range(from, from + PAGE - 1);
      if (err) { setError(errText(err, tt('soc.postsLoad'))); setLoading(false); return; }
      const list = await hydrate(data);
      setFeedIds((prev) => (more ? unique([...prev, ...list.map((p) => p.id)]) : list.map((p) => p.id)));
      setHasMore(list.length === PAGE);
      setLoading(false);
    },
    [userId, hydrate]
  );

  // Oturum açılınca: akış + kaydedilen kimlikleri
  useEffect(() => {
    if (!userId) { setById({}); setFeedIds([]); setMyReactions({}); setReactionCounts({}); setSavedIds([]); setCommentsBy({}); return; }
    loadFeed();
    supabase.from('post_saves').select('post_id').eq('user_id', userId).order('created_at', { ascending: false }).limit(200)
      .then(({ data }) => setSavedIds((prev) => unique([...prev, ...(data || []).map((r) => r.post_id)])));
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [userId]);

  const fetchUserPosts = useCallback(
    async (authorId, { from = 0 } = {}) => {
      const base = () => supabase.from('posts').select(SELECT).eq('author_id', authorId);
      // Sabitlenen gönderiler en üstte (Instagram gibi); ek-10 yoksa normal sıralama
      let res = await base().order('pinned_at', { ascending: false, nullsFirst: false })
        .order('created_at', { ascending: false }).range(from, from + PAGE - 1);
      if (res.error) res = await base().order('created_at', { ascending: false }).range(from, from + PAGE - 1);
      if (res.error) throw new Error(errText(res.error, tt('soc.postsLoad')));
      const list = await hydrate(res.data);
      return { ids: list.map((p) => p.id), more: list.length === PAGE };
    },
    [hydrate]
  );

  /** Videolu gönderiler (kısa videolar şeridi ve sayfası). */
  const fetchVideos = useCallback(
    async ({ from = 0, limit = PAGE } = {}) => {
      const { data, error: err } = await supabase.from('posts').select(SELECT).not('video_path', 'is', null)
        .order('created_at', { ascending: false }).range(from, from + limit - 1);
      if (err) throw new Error(errText(err, tt('soc.videosLoad')));
      const list = await hydrate(data);
      return { ids: list.map((p) => p.id), more: list.length === limit };
    },
    [hydrate]
  );

  /** Kişinin etiketlendiği gönderiler (profildeki "Etiketlenenler" sekmesi). */
  const fetchTagged = useCallback(
    async (personId, { from = 0 } = {}) => {
      const { data, error: err } = await supabase.from('posts').select(SELECT).contains('tagged', [personId])
        .order('created_at', { ascending: false }).range(from, from + PAGE - 1);
      if (err) return { ids: [], more: false };
      const list = await hydrate(data);
      return { ids: list.map((p) => p.id), more: list.length === PAGE };
    },
    [hydrate]
  );

  const fetchPost = useCallback(
    async (id) => {
      const { data, error: err } = await supabase.from('posts').select(SELECT).eq('id', id).maybeSingle();
      if (err) throw new Error(errText(err, tt('soc.postLoad')));
      if (!data) return null;
      const [p] = await hydrate([data]);
      return p;
    },
    [hydrate]
  );

  const fetchSaved = useCallback(async () => {
    const { data: rows } = await supabase.from('post_saves').select('post_id').eq('user_id', userId).order('created_at', { ascending: false }).limit(60);
    const ids = (rows || []).map((r) => r.post_id);
    if (!ids.length) return [];
    const { data } = await supabase.from('posts').select(SELECT).in('id', ids);
    const list = await hydrate(data);
    return ids.filter((id) => list.some((p) => p.id === id));
  }, [userId, hydrate]);

  /**
   * Yeni gönderi: medya yüklenir, sonra satır eklenir; satır eklenemezse yüklenen dosyalar silinir.
   * images: [File] ya da [{ file, alt }]
   */
  const createPost = useCallback(
    async ({ body = '', images = [], video = null, projectId = null, music = null, poll = null,
      location = '', tagged = [], commentsOff = false, hideLikes = false }) => {
      let uploaded = [];
      try {
        const items = images.map((x) => (x instanceof Blob ? { file: x, alt: '' } : x));
        let imagePaths = [];
        let mediaMeta = [];
        let videoPath = null;
        let posterPath = null;
        if (items.length) {
          const up = await uploadPostImages(items.map((x) => x.file), userId);
          uploaded = up.map((u) => u.path);
          imagePaths = uploaded;
          mediaMeta = up.map((u, i) => metaOf(u, items[i].alt));
        }
        if (video) {
          const up = await uploadPostVideo(video.file, video.poster, userId);
          videoPath = up.video; posterPath = up.poster; uploaded = [up.video, up.poster];
        }
        const row = { author_id: userId, body: body.trim() || null, image_paths: imagePaths, video_path: videoPath, poster_path: posterPath, project_id: projectId };
        if (cleanMusic(music)) row.music = cleanMusic(music);
        if (poll) row.poll = poll;
        // ek-10 alanları yalnızca doluysa gönderilir (SQL çalıştırılmadıysa sade gönderi yine paylaşılır)
        if (mediaMeta.some((m) => Object.keys(m).length)) row.media_meta = mediaMeta;
        if (location.trim()) row.location = location.trim();
        if (tagged.length) row.tagged = unique(tagged).slice(0, 20);
        if (commentsOff) row.comments_off = true;
        if (hideLikes) row.hide_likes = true;
        const { data, error: err } = await supabase.from('posts').insert(row).select(SELECT).single();
        if (err) throw new Error(errText(err, tt('soc.postShare')));
        const [p] = await hydrate([data]);
        setFeedIds((prev) => unique([p.id, ...prev]));
        return p;
      } catch (e) {
        await removePostFiles(uploaded);
        throw e;
      }
    },
    [userId, hydrate]
  );

  /**
   * Gönderiyi düzenle (Instagram/LinkedIn gibi). Yalnızca verilen alanlar değişir.
   *  media: [{ path, w, h, alt } | { file, alt }]  → sıralı fotoğraf listesi (eski + yeni)
   *  video: undefined = dokunma, null = kaldır, { file, poster } = değiştir
   *  music / poll / projectId: undefined = dokunma, null = kaldır
   * Kayıt başarılı olunca artık kullanılmayan dosyalar depodan silinir.
   */
  const updatePost = useCallback(
    async (id, patch) => {
      const { data: old, error: e0 } = await supabase.from('posts').select('*').eq('id', id).maybeSingle();
      if (e0 || !old) throw new Error(tt('np.notFound'));
      const oldPaths = [...(old.image_paths || []), old.video_path, old.poster_path].filter(Boolean);
      const row = {};
      let uploaded = [];
      try {
        if ('body' in patch) row.body = String(patch.body || '').trim() || null;
        if (patch.media) {
          const fresh = patch.media.filter((m) => m.file);
          const up = fresh.length ? await uploadPostImages(fresh.map((m) => m.file), userId) : [];
          uploaded = up.map((u) => u.path);
          let k = 0;
          const list = patch.media.map((m) => (m.file ? { ...up[k++], alt: m.alt } : m));
          row.image_paths = list.map((m) => m.path);
          row.media_meta = list.map((m) => metaOf(m, m.alt));
          if (list.length) { row.video_path = null; row.poster_path = null; }
        }
        if (patch.video === null) { row.video_path = null; row.poster_path = null; }
        else if (patch.video?.file) {
          const up = await uploadPostVideo(patch.video.file, patch.video.poster, userId);
          uploaded.push(up.video, up.poster);
          row.video_path = up.video; row.poster_path = up.poster;
          row.image_paths = []; row.media_meta = [];
        }
        if ('music' in patch) row.music = cleanMusic(patch.music);
        if ('poll' in patch) row.poll = patch.poll || null;
        if ('projectId' in patch) row.project_id = patch.projectId || null;
        if ('location' in patch) row.location = String(patch.location || '').trim() || null;
        if ('tagged' in patch) row.tagged = unique(patch.tagged || []).slice(0, 20);
        if ('commentsOff' in patch) row.comments_off = Boolean(patch.commentsOff);
        if ('hideLikes' in patch) row.hide_likes = Boolean(patch.hideLikes);
        if ('pinned' in patch) row.pinned_at = patch.pinned ? new Date().toISOString() : null;

        const { data, error: err } = await supabase.from('posts').update(row).eq('id', id).select(SELECT).maybeSingle();
        if (err) {
          if (/column|schema cache/i.test(err.message || '')) throw new Error(tt('soc.needsSql'));
          throw new Error(errText(err, tt('np.saveFailed')));
        }
        if (!data) throw new Error(tt('soc.noEdit'));
        const keep = new Set([...(data.image_paths || []), data.video_path, data.poster_path].filter(Boolean));
        const unused = oldPaths.filter((p) => !keep.has(p));
        if (unused.length) removePostFiles(unused);
        const [p] = await hydrate([data]);
        return p;
      } catch (e) {
        await removePostFiles(uploaded.filter(Boolean));
        throw e;
      }
    },
    [userId, hydrate]
  );

  const deletePost = useCallback(
    async (id) => {
      // Dosya yollarını veritabanından tazele (düzenlemeyle değişmiş olabilir)
      const { data: row } = await supabase.from('posts').select('image_paths,video_path,poster_path').eq('id', id).maybeSingle();
      const paths = row
        ? [...(row.image_paths || []), row.video_path, row.poster_path].filter(Boolean)
        : byId[id]?.mediaPaths || [];
      const { data: gone, error: err } = await supabase.from('posts').delete().eq('id', id).select('id');
      if (err) throw new Error(errText(err, tt('soc.deleteFailed')));
      if (row && !(gone || []).length) throw new Error(tt('soc.noDelete'));
      // Satır silindi: depodaki fotoğraf/video/kapak dosyalarını da temizle
      if (paths.length) await removePostFiles(paths);
      setById((prev) => { const n = { ...prev }; delete n[id]; return n; });
      setFeedIds((prev) => prev.filter((x) => x !== id));
      setSavedIds((prev) => prev.filter((x) => x !== id));
      setMyReactions((prev) => { const n = { ...prev }; delete n[id]; return n; });
    },
    [byId]
  );

  /** Tepki ver (LinkedIn gibi). Aynı tepkiye tekrar basmak geri alır; farklı tepki seçmek değiştirir. */
  const react = useCallback(
    async (id, kind = 'like') => {
      const key = `like:${id}`;
      if (busy.current.has(key)) return;
      busy.current.add(key);
      const cur = myReactions[id] || null;
      const next = cur === kind ? null : kind;
      const applyLocal = (from, to) => {
        setMyReactions((p) => { const n = { ...p }; if (to) n[id] = to; else delete n[id]; return n; });
        setReactionCounts((p) => {
          const c = { ...(p[id] || {}) };
          if (from) c[from] = Math.max(0, (c[from] || 1) - 1);
          if (to) c[to] = (c[to] || 0) + 1;
          return { ...p, [id]: c };
        });
        const d = (to ? 1 : 0) - (from ? 1 : 0);
        if (d) patchPost(id, (p) => ({ ...p, likes: Math.max(0, p.likes + d) }));
      };
      applyLocal(cur, next);
      let res;
      if (!next) res = await supabase.from('post_likes').delete().eq('post_id', id).eq('user_id', userId);
      else if (!cur) res = await supabase.from('post_likes').insert({ post_id: id, user_id: userId, ...(next !== 'like' ? { kind: next } : {}) });
      else res = await supabase.from('post_likes').update({ kind: next }).eq('post_id', id).eq('user_id', userId);
      if (res.error && res.error.code !== '23505') applyLocal(next, cur);
      busy.current.delete(key);
    },
    [myReactions, userId]
  );
  const toggleLike = useCallback((id) => react(id, myReactions[id] || 'like'), [react, myReactions]);

  /** Gönderiye kimlerin hangi tepkiyi verdiği. */
  const fetchReactors = useCallback(async (postId) => {
    const { data, error: err } = await supabase.rpc('post_reactors', { pid: postId, lim: 200 });
    if (err) throw new Error(tt('soc.listFailed'));
    const ids = unique((data || []).map((r) => r.user_id));
    if (ids.length) {
      const { data: profs } = await supabase.from('profiles').select(PROFILE_COLUMNS).in('id', ids);
      cacheProfiles(profs || []);
    }
    return (data || []).map((r) => ({ userId: r.user_id, kind: REACTION_IDS.includes(r.kind) ? r.kind : 'like', at: r.created_at }));
  }, [cacheProfiles]);

  const toggleSave = useCallback(
    async (id) => {
      const key = `save:${id}`;
      if (busy.current.has(key)) return;
      busy.current.add(key);
      const was = savedIds.includes(id);
      setSavedIds((p) => (was ? p.filter((x) => x !== id) : [...p, id]));
      const { error: err } = was
        ? await supabase.from('post_saves').delete().eq('post_id', id).eq('user_id', userId)
        : await supabase.from('post_saves').insert({ post_id: id, user_id: userId });
      if (err && err.code !== '23505') setSavedIds((p) => (was ? [...p, id] : p.filter((x) => x !== id)));
      busy.current.delete(key);
    },
    [savedIds, userId]
  );

  /* ------------------------------ Yorumlar ------------------------------ */
  const loadComments = useCallback(
    async (postId) => {
      const { data, error: err } = await supabase
        .from('post_comments').select('id,post_id,user_id,parent_id,body,like_count,created_at')
        .eq('post_id', postId).order('created_at', { ascending: true }).limit(300);
      if (err) throw new Error(errText(err, tt('soc.commentsLoad')));
      const list = (data || []).map(toComment);
      setCommentsBy((prev) => ({ ...prev, [postId]: list }));
      if (list.length) {
        const ids = list.map((c) => c.id);
        const { data: likes } = await supabase.from('post_comment_likes').select('comment_id').eq('user_id', userId).in('comment_id', ids);
        setCommentLikedIds((prev) => unique([...prev, ...(likes || []).map((r) => r.comment_id)]));
        const people = unique(list.map((c) => c.userId));
        const { data: profs } = await supabase.from('profiles').select(PROFILE_COLUMNS).in('id', people);
        cacheProfiles(profs || []);
      }
    },
    [userId, cacheProfiles]
  );

  const addComment = useCallback(
    async (postId, body, parentId = null) => {
      const text = body.trim();
      if (!text) return;
      const { data, error: err } = await supabase
        .from('post_comments').insert({ post_id: postId, user_id: userId, body: text, parent_id: parentId })
        .select('id,post_id,user_id,parent_id,body,like_count,created_at').single();
      if (err) throw new Error(errText(err, tt('pctx.comment')));
      setCommentsBy((prev) => ({ ...prev, [postId]: [...(prev[postId] || []), toComment(data)] }));
      patchPost(postId, (p) => ({ ...p, commentCount: p.commentCount + 1 }));
    },
    [userId]
  );

  const deleteComment = useCallback(
    async (postId, commentId) => {
      const { error: err } = await supabase.from('post_comments').delete().eq('id', commentId);
      if (err) throw new Error(errText(err, tt('pctx.commentDel')));
      let removed = 1;
      setCommentsBy((prev) => {
        const list = prev[postId] || [];
        const kept = list.filter((c) => c.id !== commentId && c.parentId !== commentId);
        removed = list.length - kept.length;
        return { ...prev, [postId]: kept };
      });
      patchPost(postId, (p) => ({ ...p, commentCount: Math.max(0, p.commentCount - removed) }));
    },
    []
  );

  const toggleCommentLike = useCallback(
    async (postId, commentId) => {
      const key = `cl:${commentId}`;
      if (busy.current.has(key)) return;
      busy.current.add(key);
      const was = commentLikedIds.includes(commentId);
      const bump = (d) => setCommentsBy((prev) => ({
        ...prev,
        [postId]: (prev[postId] || []).map((c) => (c.id === commentId ? { ...c, likes: Math.max(0, c.likes + d) } : c)),
      }));
      setCommentLikedIds((p) => (was ? p.filter((x) => x !== commentId) : [...p, commentId]));
      bump(was ? -1 : 1);
      const { error: err } = was
        ? await supabase.from('post_comment_likes').delete().eq('comment_id', commentId).eq('user_id', userId)
        : await supabase.from('post_comment_likes').insert({ comment_id: commentId, user_id: userId });
      if (err && err.code !== '23505') {
        setCommentLikedIds((p) => (was ? [...p, commentId] : p.filter((x) => x !== commentId)));
        bump(was ? 1 : -1);
      }
      busy.current.delete(key);
    },
    [commentLikedIds, userId]
  );

  const reportPost = useCallback(
    async (type, targetId, reason) => {
      const { error: err } = await supabase.from('reports').insert({ reporter_id: userId, target_type: type, target_id: String(targetId), reason });
      if (err) throw new Error(errText(err, tt('dm.err.report')));
    },
    [userId]
  );

  /** Ankette oy ver (bir kez; değiştirilemez). */
  const votePoll = useCallback(async (postId, idx) => {
    const cur = polls[postId];
    if (!cur || cur.mine != null) return;
    setPolls((prev) => ({ ...prev, [postId]: { counts: cur.counts.map((n, i) => (i === idx ? n + 1 : n)), mine: idx } }));
    const { error: err } = await supabase.from('post_poll_votes').insert({ post_id: postId, user_id: userId, option_idx: idx });
    if (err) {
      setPolls((prev) => ({ ...prev, [postId]: cur }));
      throw new Error(errText(err, 'Oy verilemedi.'));
    }
  }, [polls, userId]);

  /** Kendi gönderinin yazısını düzenle (geriye uyumluluk). */
  const editPost = useCallback((id, body) => updatePost(id, { body }), [updatePost]);

  /** #etiket içeren gönderiler (en yeniden eskiye). */
  const fetchByTag = useCallback(async (tag, { from = 0 } = {}) => {
    const t = String(tag).replace(/[%_\\]/g, '');
    const { data, error: err } = await supabase.from('posts').select('*').ilike('body', `%#${t}%`).order('created_at', { ascending: false }).range(from, from + PAGE - 1);
    if (err) throw new Error(errText(err, tt('soc.postsLoad')));
    const list = await hydrate(data);
    const re = new RegExp(`(^|[\\s(])#${t.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')}(?![\\p{L}\\p{N}_])`, 'iu');
    const ids = list.filter((p) => re.test(p.body)).map((p) => p.id);
    return { ids, more: list.length === PAGE };
  }, [hydrate]);

  /** Son gönderilerden en çok geçen etiketler. */
  const fetchTrendingTags = useCallback(async () => {
    const since = new Date(Date.now() - 14 * 86400e3).toISOString();
    const { data } = await supabase.from('posts').select('body').gt('created_at', since).like('body', '%#%').order('created_at', { ascending: false }).limit(300);
    const counts = {};
    (data || []).forEach((r) => extractTags(r.body).forEach((t) => { counts[t] = (counts[t] || 0) + 1; }));
    return Object.entries(counts).sort((a, b) => b[1] - a[1]).slice(0, 8);
  }, []);

  const value = useMemo(
    () => ({
      isAdmin, byId, feedIds, projectsById, savedIds, commentsBy, commentLikedIds, loading, hasMore, error,
      isLiked: (id) => Boolean(myReactions[id]),
      myReaction: (id) => myReactions[id] || null,
      reactionCounts,
      isSaved: (id) => savedIds.includes(id),
      isCommentLiked: (id) => commentLikedIds.includes(id),
      loadFeed, fetchUserPosts, fetchTagged, fetchVideos, fetchPost, fetchSaved, createPost, updatePost, deletePost,
      toggleLike, react, fetchReactors, toggleSave,
      loadComments, addComment, deleteComment, toggleCommentLike, reportPost,
      polls, votePoll, editPost, fetchByTag, fetchTrendingTags,
    }),
    [isAdmin, byId, feedIds, projectsById, myReactions, reactionCounts, savedIds, commentsBy, commentLikedIds, loading, hasMore, error,
      loadFeed, fetchUserPosts, fetchTagged, fetchVideos, fetchPost, fetchSaved, createPost, updatePost, deletePost,
      toggleLike, react, fetchReactors, toggleSave,
      loadComments, addComment, deleteComment, toggleCommentLike, reportPost,
      polls, votePoll, editPost, fetchByTag, fetchTrendingTags]
  );

  return <SocialContext.Provider value={value}>{children}</SocialContext.Provider>;
}

export function useSocial() {
  const ctx = useContext(SocialContext);
  if (!ctx) throw new Error('useSocial must be used within SocialProvider.');
  return ctx;
}
