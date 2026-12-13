import { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState } from 'react';
import { supabase, errText } from '../lib/supabase';
import { PROFILE_COLUMNS, PROJECT_SELECT, toComment, toProject } from '../lib/mappers';
import { useAuth } from './AuthContext';

import { t as tt } from '../i18n';
import { serverText } from '../i18n/serverText';
const PostsContext = createContext(null);
const PAGE = 40;

const unique = (arr) => [...new Set(arr.filter(Boolean))];

export function PostsProvider({ children }) {
  const { user, cacheProfiles, getUser } = useAuth();
  const [posts, setPosts] = useState([]);
  const [loading, setLoading] = useState(false);
  const [hasMore, setHasMore] = useState(false);
  const [error, setError] = useState('');
  const [likedIds, setLikedIds] = useState([]);
  const [savedIds, setSavedIds] = useState([]);
  const [applications, setApplications] = useState([]);
  const [commentsBy, setCommentsBy] = useState({});
  const userId = user?.id;
  const busy = useRef(new Set());

  const attachProfiles = useCallback(
    async (projects) => {
      const ids = unique(projects.flatMap((p) => [p.ownerId, ...p.team.map((t) => t.userId)]));
      if (!ids.length) return;
      const { data } = await supabase.from('profiles').select(PROFILE_COLUMNS).in('id', ids);
      cacheProfiles((data || []).map((r) => ({ ...r })));
    },
    [cacheProfiles]
  );

  const load = useCallback(
    async ({ more = false } = {}) => {
      if (!userId) return;
      setLoading(true);
      setError('');
      const from = more ? posts.length : 0;
      const { data, error: err } = await supabase
        .from('projects')
        .select(PROJECT_SELECT)
        .order('created_at', { ascending: false })
        .range(from, from + PAGE - 1);
      if (err) {
        setError(errText(err, tt('pctx.load')));
        setLoading(false);
        return;
      }
      const list = (data || []).map(toProject);
      await attachProfiles(list);
      setPosts((prev) => {
        if (!more) return list.map((p) => ({ ...p, comments: prev.find((x) => x.id === p.id)?.comments || [] }));
        const known = new Set(prev.map((p) => p.id));
        return [...prev, ...list.filter((p) => !known.has(p.id))];
      });
      setHasMore(list.length === PAGE);
      setLoading(false);
    },
    [userId, posts.length, attachProfiles]
  );

  const loadMine = useCallback(async () => {
    if (!userId) return;
    const [l, s, a] = await Promise.all([
      supabase.from('project_likes').select('project_id'),
      supabase.from('project_saves').select('project_id'),
      supabase.from('project_applications').select('id,project_id,kind,role,status,created_at').eq('applicant_id', userId),
    ]);
    setLikedIds((l.data || []).map((r) => r.project_id));
    setSavedIds((s.data || []).map((r) => r.project_id));
    setApplications(
      (a.data || []).map((r) => ({ id: r.id, projectId: r.project_id, kind: r.kind, role: r.role, status: r.status, createdAt: r.created_at }))
    );
  }, [userId]);

  // Girişte yükle; çıkışta temizle
  useEffect(() => {
    if (!userId) {
      setPosts([]); setLikedIds([]); setSavedIds([]); setApplications([]); setCommentsBy({});
      return undefined;
    }
    load();
    loadMine();
    // Sekme açıkken yeni projeler için hafif yenileme
    const t = setInterval(() => { if (document.visibilityState === 'visible') load(); }, 60000);
    return () => clearInterval(t);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [userId]);

  const patchPost = useCallback((id, fn) => setPosts((prev) => prev.map((p) => (p.id === id ? fn(p) : p))), []);

  const toggleReaction = useCallback(
    async (table, ids, setIds, id, countDelta) => {
      if (!userId) return;
      const key = `${table}:${id}`;
      if (busy.current.has(key)) return;
      busy.current.add(key);
      const had = ids.includes(id);
      setIds((prev) => (had ? prev.filter((x) => x !== id) : [...prev, id]));
      if (countDelta) patchPost(id, (p) => ({ ...p, likes: Math.max(0, p.likes + (had ? -1 : 1)) }));
      const q = had
        ? supabase.from(table).delete().eq('project_id', id).eq('user_id', userId)
        : supabase.from(table).insert({ project_id: id, user_id: userId });
      const { error: err } = await q;
      busy.current.delete(key);
      if (err && !/duplicate/i.test(err.message)) {
        setIds((prev) => (had ? [...prev, id] : prev.filter((x) => x !== id)));
        if (countDelta) patchPost(id, (p) => ({ ...p, likes: Math.max(0, p.likes + (had ? 1 : -1)) }));
      }
    },
    [userId, patchPost]
  );

  const toggleLike = useCallback((id) => toggleReaction('project_likes', likedIds, setLikedIds, id, true), [toggleReaction, likedIds]);
  const toggleSave = useCallback((id) => toggleReaction('project_saves', savedIds, setSavedIds, id, false), [toggleReaction, savedIds]);

  /** Bir projenin yorumlarını yükler. */
  const loadComments = useCallback(
    async (projectId) => {
      const { data, error: err } = await supabase
        .from('project_comments')
        .select('*')
        .eq('project_id', projectId)
        .order('created_at', { ascending: true })
        .limit(300);
      if (err) return;
      const list = (data || []).map(toComment);
      const ids = unique(list.map((c) => c.userId));
      if (ids.length) {
        const { data: profs } = await supabase.from('profiles').select(PROFILE_COLUMNS).in('id', ids);
        cacheProfiles(profs || []);
      }
      setCommentsBy((prev) => ({ ...prev, [projectId]: list }));
    },
    [cacheProfiles]
  );

  const addComment = useCallback(
    async (projectId, text) => {
      const clean = String(text || '').trim();
      if (!clean || !userId) return false;
      const { data, error: err } = await supabase
        .from('project_comments')
        .insert({ project_id: projectId, user_id: userId, body: clean.slice(0, 1000) })
        .select('*')
        .single();
      if (err) throw new Error(errText(err, tt('pctx.comment')));
      setCommentsBy((prev) => ({ ...prev, [projectId]: [...(prev[projectId] || []), toComment(data)] }));
      patchPost(projectId, (p) => ({ ...p, commentCount: p.commentCount + 1 }));
      return true;
    },
    [userId, patchPost]
  );

  const deleteComment = useCallback(
    async (projectId, commentId) => {
      const { error: err } = await supabase.from('project_comments').delete().eq('id', commentId);
      if (err) throw new Error(errText(err, tt('pctx.commentDel')));
      setCommentsBy((prev) => ({ ...prev, [projectId]: (prev[projectId] || []).filter((c) => c.id !== commentId) }));
      patchPost(projectId, (p) => ({ ...p, commentCount: Math.max(0, p.commentCount - 1) }));
    },
    [patchPost]
  );

  /** Yeni proje kaydeder. `post` arayüz biçimindedir (image = yüklenmiş görsel adresi). */
  const addPost = useCallback(
    async (post) => {
      const row = {
        owner_id: userId,
        title: post.title,
        summary: post.summary,
        description: post.description,
        goal: post.goal || null,
        type: post.type,
        status: post.status,
        department: post.department || null,
        image_url: post.image || null,
        accent: post.accent || [],
        tags: post.tags || [],
        technologies: post.technologies || [],
        looking_for: post.lookingFor || [],
        deliverables: post.deliverables || [],
      };
      const { data, error: err } = await supabase.from('projects').insert(row).select(PROJECT_SELECT).single();
      if (err) throw new Error(errText(err, tt('pctx.save')));
      const created = toProject(data);
      setPosts((prev) => [created, ...prev]);
      return created;
    },
    [userId]
  );

  const deletePost = useCallback(async (id) => {
    const { error: err } = await supabase.from('projects').delete().eq('id', id);
    if (err) throw new Error(errText(err, tt('pctx.delete')));
    setPosts((prev) => prev.filter((p) => p.id !== id));
  }, []);

  /** Listede yoksa (derin bağlantı) tek projeyi getirir. */
  const fetchProject = useCallback(
    async (id) => {
      const found = posts.find((p) => p.id === id);
      if (found) return found;
      const { data } = await supabase.from('projects').select(PROJECT_SELECT).eq('id', id).maybeSingle();
      if (!data) return null;
      const p = toProject(data);
      await attachProfiles([p]);
      setPosts((prev) => (prev.some((x) => x.id === id) ? prev : [...prev, p]));
      return p;
    },
    [posts, attachProfiles]
  );

  /** Bir kullanıcının projeleri (profil sayfası için). */
  const fetchUserProjects = useCallback(
    async (ownerId) => {
      const { data } = await supabase
        .from('projects')
        .select(PROJECT_SELECT)
        .eq('owner_id', ownerId)
        .order('created_at', { ascending: false });
      const list = (data || []).map(toProject);
      await attachProfiles(list);
      return list;
    },
    [attachProfiles]
  );

  /** Takıma katılma başvurusu (+ CV yolu) veya iletişim mesajı kaydeder. */
  const sendApplication = useCallback(
    async ({ projectId, kind, role, message, cvPath }) => {
      if (!userId) throw new Error(serverText('Giriş gerekli.'));
      const { data, error: err } = await supabase
        .from('project_applications')
        .insert({ project_id: projectId, applicant_id: userId, kind, role: role || null, message, cv_path: cvPath || null })
        .select('id,project_id,kind,role,status,created_at')
        .single();
      if (err) {
        if (/applications_one_join|duplicate/i.test(err.message)) throw new Error(tt('pctx.already'));
        throw new Error(errText(err, tt('cl.err.apply')));
      }
      setApplications((prev) => [
        { id: data.id, projectId: data.project_id, kind: data.kind, role: data.role, status: data.status, createdAt: data.created_at },
        ...prev,
      ]);
    },
    [userId]
  );

  const hasApplied = useCallback(
    (projectId) => applications.some((a) => a.projectId === projectId && a.kind === 'join'),
    [applications]
  );
  const applicationStatus = useCallback(
    (projectId) => applications.find((a) => a.projectId === projectId && a.kind === 'join')?.status || null,
    [applications]
  );

  /** Proje sahibi: projeye gelen başvurular (başvuranların profilleriyle). */
  const fetchApplicationsFor = useCallback(
    async (projectId) => {
      const { data, error: err } = await supabase
        .from('project_applications')
        .select('*')
        .eq('project_id', projectId)
        .order('created_at', { ascending: false });
      if (err) throw new Error(errText(err));
      const ids = unique((data || []).map((a) => a.applicant_id));
      if (ids.length) {
        const { data: profs } = await supabase.from('profiles').select(PROFILE_COLUMNS).in('id', ids);
        cacheProfiles(profs || []);
      }
      return (data || []).map((a) => ({
        id: a.id, projectId: a.project_id, applicantId: a.applicant_id, kind: a.kind, role: a.role,
        message: a.message, cvPath: a.cv_path, status: a.status, createdAt: a.created_at,
      }));
    },
    [cacheProfiles]
  );

  const reviewApplication = useCallback(async (id, status) => {
    const { error: err } = await supabase.from('project_applications').update({ status }).eq('id', id);
    if (err) throw new Error(errText(err, tt('adm.common.updateFailed')));
  }, []);

  /** Proje sahibi durumunu günceller (Takım Arıyor / Devam Ediyor / Tamamlandı). */
  /** Proje ilanını düzenler (yalnızca sahibi; veritabanı kuralları ek-13). */
  const updateProject = useCallback(async (id, post) => {
    const row = {
      title: post.title,
      summary: post.summary,
      description: post.description,
      goal: post.goal || null,
      type: post.type,
      status: post.status,
      department: post.department || null,
      image_url: post.image || null,
      tags: post.tags || [],
      technologies: post.technologies || [],
      looking_for: post.lookingFor || [],
    };
    const { data, error: err } = await supabase.from('projects').update(row).eq('id', id).select(PROJECT_SELECT).maybeSingle();
    if (err) throw new Error(errText(err, tt('npj.updateFailed')));
    if (!data) throw new Error(tt('npj.onlyOwner'));
    const updated = toProject(data);
    await attachProfiles([updated]);
    setPosts((prev) => prev.map((p) => (p.id === id ? { ...p, ...updated } : p)));
    return updated;
  }, [attachProfiles]);

  const updateStatus = useCallback(async (id, status) => {
    const { error: err } = await supabase.from('projects').update({ status }).eq('id', id);
    if (err) throw new Error(errText(err, tt('pctx.status')));
    setPosts((prev) => prev.map((p) => (p.id === id ? { ...p, status } : p)));
  }, []);

  /** CV'ye 10 dakikalık güvenli indirme bağlantısı üretir (yalnızca başvuran ve proje sahibi). */
  const cvLink = useCallback(async (path) => {
    const { data, error: err } = await supabase.storage.from('cvs').createSignedUrl(path, 600);
    if (err) throw new Error(tt('pctx.cv'));
    return data.signedUrl;
  }, []);

  const value = useMemo(
    () => ({
      posts: posts.map((p) => ({ ...p, comments: commentsBy[p.id] || [] })),
      loading, error, hasMore, loadMore: () => load({ more: true }), refresh: load,
      likedIds, savedIds,
      isLiked: (id) => likedIds.includes(id),
      isSaved: (id) => savedIds.includes(id),
      toggleLike, toggleSave, loadComments, addComment, deleteComment, addPost, deletePost,
      fetchProject, fetchUserProjects, updateStatus, updateProject, attachProfiles,
      applications, sendApplication, hasApplied, applicationStatus, fetchApplicationsFor, reviewApplication, cvLink,
      getUser,
    }),
    [posts, commentsBy, loading, error, hasMore, load, likedIds, savedIds, toggleLike, toggleSave, loadComments, addComment,
      deleteComment, addPost, deletePost, fetchProject, fetchUserProjects, updateStatus, updateProject, attachProfiles, applications, sendApplication, hasApplied,
      applicationStatus, fetchApplicationsFor, reviewApplication, cvLink, getUser]
  );

  return <PostsContext.Provider value={value}>{children}</PostsContext.Provider>;
}

export function usePosts() {
  const ctx = useContext(PostsContext);
  if (!ctx) throw new Error('usePosts must be used within PostsProvider.');
  return ctx;
}
