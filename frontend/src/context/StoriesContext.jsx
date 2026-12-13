import { Component, createContext, lazy, Suspense, useCallback, useContext, useEffect, useMemo, useRef, useState } from 'react';
import { supabase, errText } from '../lib/supabase';
import { PROFILE_COLUMNS } from '../lib/mappers';
import { useAuth } from './AuthContext';
import { cleanMusic, fromRow } from '../utils/music';
import { postMediaUrl, removePostFiles, uploadStoryMedia } from '../utils/postMedia';
import StoryViewer from '../components/story/StoryViewer';
import { cleanOverlays, FILTER_IDS, NEW_KINDS, packOverlays } from '../components/story/storyFx';
import Icon from '../components/common/Icon';

import { t as tt } from '../i18n';

// Hikâye editörü ayrı parça olarak yüklenir (ana paket büyümesin).
const StoryCreator = lazy(() => import('../components/story/StoryCreator'));

/** Editör parçası yüklenemezse (ör. bağlantı koptu) uygulama çökmesin; anlaşılır mesaj gösterilsin. */
class CreatorBoundary extends Component {
  constructor(props) { super(props); this.state = { failed: false }; }
  static getDerivedStateFromError() { return { failed: true }; }
  componentDidCatch(e) { try { console.warn('[hikâye editörü]', e); } catch { /* yoksay */ } }
  render() {
    if (!this.state.failed) return this.props.children;
    return (
      <div className="sed" role="alertdialog" aria-modal="true" aria-label={tt('st.loadFailed')}>
        <div className="sed__pick" style={{ margin: 'auto' }}>
          <p>{tt('st.loadFailed')}</p>
          <button type="button" className="btn btn--light" onClick={this.props.onClose}><Icon name="x" size={16} /> {tt('common.close')}</button>
        </div>
      </div>
    );
  }
}
function CreatorLoading() {
  return <div className="sed" aria-busy="true" aria-label={tt('common.loading')}><span className="spinner" style={{ margin: 'auto' }} /></div>;
}

/**
 * Hikâyeler: 24 saat görünür, sonra kendiliğinden kaybolur (veritabanı da görünmez yapar).
 * Bu bağlam hikâyeleri yükler, kişilere göre gruplar, izlendi bilgisini tutar ve
 * tam ekran izleyici ile oluşturucu pencerelerini yönetir.
 */
const StoriesContext = createContext(null);
const REFRESH_MS = 3 * 60 * 1000;

const startOf = (m) => { const v = Number(m?.start); return Number.isFinite(v) && v > 0 ? Math.min(25, Math.round(v)) : 0; };
const toStory = (r) => ({
  id: r.id,
  authorId: r.author_id,
  type: r.media_type,
  src: postMediaUrl(r.media_path),
  poster: postMediaUrl(r.poster_path),
  paths: [r.media_path, r.poster_path].filter(Boolean),
  caption: r.caption || '',
  music: fromRow(r.music) ? { ...fromRow(r.music), start: startOf(r.music) } : null,
  overlays: cleanOverlays(r.overlays),
  boom: /\/hikaye-boom-/.test(r.media_path || ''),
  filter: FILTER_IDS.includes(r.filter) ? r.filter : 'none',
  views: r.view_count || 0,
  createdAt: r.created_at,
  expiresAt: r.expires_at,
});

export function StoriesProvider({ children }) {
  const { user, cacheProfiles } = useAuth();
  const userId = user?.id;
  const [stories, setStories] = useState([]);
  const [seen, setSeen] = useState(() => new Set());
  const [viewer, setViewer] = useState(null); // { order: [authorId...], start: authorId }
  const [creating, setCreating] = useState(false);
  const [highlightTick, setHighlightTick] = useState(0); // öne çıkanlar değişince profiller yenilensin
  const seenRef = useRef(seen);
  seenRef.current = seen;

  const load = useCallback(async () => {
    if (!userId || !supabase) return;
    const nowIso = new Date().toISOString();
    const { data, error } = await supabase
      .from('stories').select('*').gt('expires_at', nowIso).order('created_at', { ascending: true }).limit(400);
    if (error) return; // ek-7 SQL'i çalıştırılmamışsa sessizce hikâyesiz çalışır
    const rows = data || [];
    const authors = [...new Set(rows.map((r) => r.author_id))];
    const [profs, views] = await Promise.all([
      authors.length ? supabase.from('profiles').select(PROFILE_COLUMNS).in('id', authors) : { data: [] },
      rows.length ? supabase.from('story_views').select('story_id').eq('viewer_id', userId).in('story_id', rows.map((r) => r.id)) : { data: [] },
    ]);
    cacheProfiles(profs.data || []);
    setStories(rows.map(toStory));
    setSeen((prev) => new Set([...prev, ...(views.data || []).map((v) => v.story_id)]));
  }, [userId, cacheProfiles]);

  // Arşiv temizliği: süresi dolan hikâyeler 30 gün arşivde kalır (öne çıkanlara eklenebilsin diye);
  // 30 günü geçen ve hiçbir öne çıkanda olmayanların dosyaları ve kayıtları silinir (depolama dolmasın).
  const cleanOwn = useCallback(async () => {
    if (!userId || !supabase) return;
    try {
      const cutoff = new Date(Date.now() - 30 * 86400e3).toISOString();
      const { data } = await supabase.from('stories').select('id,media_path,poster_path').eq('author_id', userId).lte('expires_at', cutoff).limit(50);
      if (!data?.length) return;
      const ids = data.map((r) => r.id);
      const hl = await supabase.from('story_highlight_items').select('story_id').in('story_id', ids);
      const keep = new Set(hl.error ? [] : (hl.data || []).map((r) => r.story_id));
      const drop = data.filter((r) => !keep.has(r.id));
      if (!drop.length) return;
      await supabase.from('stories').delete().in('id', drop.map((r) => r.id));
      await removePostFiles(drop.flatMap((r) => [r.media_path, r.poster_path]));
    } catch { /* yoksay */ }
  }, [userId]);

  /* ------------------------- Arşiv ve öne çıkanlar ------------------------- */
  /** Kendi hikâyelerim (süresi dolanlar dahil, en yeniden eskiye). */
  const fetchArchive = useCallback(async () => {
    const { data, error } = await supabase.from('stories').select('*').eq('author_id', userId).order('created_at', { ascending: false }).limit(200);
    if (error) throw new Error(errText(error, tt('stc.archive')));
    return (data || []).map(toStory);
  }, [userId]);

  /** Bir kişinin öne çıkanları: [{ id, title, coverStoryId, stories: [...] }] */
  const fetchHighlights = useCallback(async (ownerId) => {
    const { data: hs, error } = await supabase.from('story_highlights').select('*').eq('owner_id', ownerId).order('position').order('created_at');
    if (error || !hs?.length) return [];
    const { data: items } = await supabase.from('story_highlight_items').select('highlight_id,story_id,added_at').in('highlight_id', hs.map((h) => h.id)).order('added_at');
    const sids = [...new Set((items || []).map((i) => i.story_id))];
    const { data: rows } = sids.length ? await supabase.from('stories').select('*').in('id', sids) : { data: [] };
    const byId = Object.fromEntries((rows || []).map((r) => [r.id, toStory(r)]));
    return hs.map((h) => {
      const list = (items || []).filter((i) => i.highlight_id === h.id).map((i) => byId[i.story_id]).filter(Boolean)
        .sort((a, b) => new Date(a.createdAt) - new Date(b.createdAt));
      const cover = byId[h.cover_story_id] || list[list.length - 1] || null;
      return { id: h.id, ownerId: h.owner_id, title: h.title, coverStoryId: h.cover_story_id, cover, stories: list };
    }).filter((h) => h.stories.length || h.ownerId === userId);
  }, [userId]);

  const createHighlight = useCallback(async (title, storyIds = [], coverStoryId = null) => {
    const { data, error } = await supabase.from('story_highlights')
      .insert({ owner_id: userId, title: String(title).trim().slice(0, 30), cover_story_id: coverStoryId || storyIds[storyIds.length - 1] || null })
      .select('*').single();
    if (error) throw new Error(/relation|schema cache/i.test(error.message) ? tt('stc.needsSql') : errText(error, tt('stc.create')));
    if (storyIds.length) {
      const { error: e2 } = await supabase.from('story_highlight_items').insert(storyIds.map((sid) => ({ highlight_id: data.id, story_id: sid })));
      if (e2) throw new Error(errText(e2, 'Hikâyeler eklenemedi.'));
    }
    return data.id;
  }, [userId]);

  const updateHighlight = useCallback(async (id, { title, coverStoryId, add = [], remove = [] }) => {
    const patch = {};
    if (title !== undefined) patch.title = String(title).trim().slice(0, 30);
    if (coverStoryId !== undefined) patch.cover_story_id = coverStoryId;
    if (Object.keys(patch).length) {
      const { error } = await supabase.from('story_highlights').update(patch).eq('id', id);
      if (error) throw new Error(errText(error, tt('stc.update')));
    }
    if (add.length) {
      const { error } = await supabase.from('story_highlight_items').upsert(add.map((sid) => ({ highlight_id: id, story_id: sid })), { onConflict: 'highlight_id,story_id', ignoreDuplicates: true });
      if (error) throw new Error(errText(error, 'Hikâye eklenemedi.'));
    }
    if (remove.length) {
      const { error } = await supabase.from('story_highlight_items').delete().eq('highlight_id', id).in('story_id', remove);
      if (error) throw new Error(errText(error, tt('stc.remove')));
    }
  }, []);

  const deleteHighlight = useCallback(async (id) => {
    const { error } = await supabase.from('story_highlights').delete().eq('id', id);
    if (error) throw new Error(errText(error, tt('stc.delete')));
  }, []);

  /** Öne çıkanı tam ekran izle. */
  const openHighlight = useCallback((h) => {
    if (!h?.stories?.length) return;
    setViewer({ order: [`hl:${h.id}`], start: `hl:${h.id}`, custom: { key: `hl:${h.id}`, title: h.title, items: h.stories } });
  }, []);

  useEffect(() => {
    if (!userId) { setStories([]); return undefined; }
    load(); cleanOwn();
    const t = setInterval(load, REFRESH_MS);
    const onVis = () => { if (document.visibilityState === 'visible') load(); };
    document.addEventListener('visibilitychange', onVis);
    return () => { clearInterval(t); document.removeEventListener('visibilitychange', onVis); };
  }, [userId, load, cleanOwn]);

  /** Kişilere göre gruplar: önce ben, sonra izlemediklerim, sonra izlediklerim. */
  const groups = useMemo(() => {
    const map = new Map();
    stories.forEach((s) => { if (!map.has(s.authorId)) map.set(s.authorId, []); map.get(s.authorId).push(s); });
    const list = [...map.entries()].map(([authorId, items]) => {
      const unseen = authorId !== userId && items.some((s) => !seen.has(s.id));
      const latest = items[items.length - 1].createdAt;
      return { authorId, items, unseen, latest, mine: authorId === userId };
    });
    return list.sort((a, b) => Number(b.mine) - Number(a.mine) || Number(b.unseen) - Number(a.unseen) || new Date(b.latest) - new Date(a.latest));
  }, [stories, seen, userId]);

  const markSeen = useCallback(async (story) => {
    if (!story || story.authorId === userId || seenRef.current.has(story.id)) return;
    setSeen((prev) => new Set(prev).add(story.id));
    try { await supabase.from('story_views').insert({ story_id: story.id, viewer_id: userId }); } catch { /* yoksay */ }
  }, [userId]);

  const openStories = useCallback((authorId) => {
    const order = groups.map((g) => g.authorId);
    if (!order.includes(authorId)) return;
    // Kendi hikâyen hariç, sırayla izle
    setViewer({ order, start: authorId });
  }, [groups]);

  // ek-34 (konum çıkartması) veritabanında kurulu mu? Kuruluysa story_guard_version() 34 ya da üstünü döner.
  const guardVer = useRef(0);
  const locationReady = useCallback(async () => {
    if (guardVer.current >= 34) return true;
    try {
      const { data, error } = await supabase.rpc('story_guard_version');
      if (!error && Number(data) >= 34) { guardVer.current = Number(data); return true; }
    } catch { /* yoksay */ }
    return false;
  }, []);

  const createStory = useCallback(async ({ file, kind, poster = null, caption = '', music = null, overlays = [], filter = 'none', boom = false }) => {
    let up = null;
    try {
      const packed = packOverlays(overlays);
      if (packed.some((o) => o.k === 'location') && !(await locationReady())) throw new Error(tt('st.needsSql34'));
      up = await uploadStoryMedia(file, kind, poster, userId, { tag: boom && kind === 'video' ? 'boom' : '' });
      let m = cleanMusic(music);
      if (m && startOf(music)) m = { ...m, start: startOf(music) };
      const { data, error } = await supabase.from('stories').insert({
        author_id: userId, media_path: up.media, media_type: kind, poster_path: up.poster,
        caption: caption.trim() || null, overlays: packed, filter: FILTER_IDS.includes(filter) ? filter : 'none', ...(m ? { music: m } : {}),
      }).select('*').single();
      if (error) {
        // ek-33 çalıştırılmamışsa yeni çıkartmalar eski kurala takılır: anlaşılır mesaj göster
        const raw = String(error.message || '');
        const needsSql = /Geçersiz hikâye öğesi|stories_overlays_ok/i.test(raw) && (packed.length > 12 || packed.some((o) => NEW_KINDS.includes(o.k)));
        throw new Error(needsSql ? tt('st.needsSql') : errText(error, tt('st.shareFailed')));
      }
      setStories((prev) => [...prev, toStory(data)]);
      return data.id;
    } catch (e) {
      if (up) await removePostFiles([up.media, up.poster]);
      throw e;
    }
  }, [userId, locationReady]);

  const deleteStory = useCallback(async (story) => {
    const { error } = await supabase.from('stories').delete().eq('id', story.id);
    if (error) throw new Error(errText(error, 'Hikâye silinemedi.'));
    setStories((prev) => prev.filter((s) => s.id !== story.id));
    removePostFiles(story.paths);
  }, []);

  const fetchViewers = useCallback(async (storyId) => {
    const { data, error } = await supabase.from('story_views').select('viewer_id,viewed_at').eq('story_id', storyId).order('viewed_at', { ascending: false }).limit(200);
    if (error) throw new Error(errText(error, tt('stc.list')));
    const ids = (data || []).map((r) => r.viewer_id);
    if (ids.length) {
      const { data: profs } = await supabase.from('profiles').select(PROFILE_COLUMNS).in('id', ids);
      cacheProfiles(profs || []);
    }
    return data || [];
  }, [cacheProfiles]);

  /** Anket / kaydırıcı sonuçları: { [idx]: { my, p0, p1, avg, n?, c0?, c1? } }. ek-33 yoksa boş döner. */
  const fetchPollResults = useCallback(async (storyId) => {
    try {
      const { data, error } = await supabase.rpc('story_poll_results', { p_story: storyId });
      if (error || !Array.isArray(data)) return {};
      return Object.fromEntries(data.filter((r) => r && Number.isInteger(r.idx)).map((r) => [r.idx, r]));
    } catch { return {}; }
  }, []);
  /** Ankete / kaydırıcıya yanıt ver (her kişi bir kez). */
  const votePoll = useCallback(async (storyId, idx, choice) => {
    const { error } = await supabase.from('story_poll_votes').insert({ story_id: storyId, idx, voter_id: userId, choice: Math.round(choice) });
    if (error && !/duplicate key/i.test(error.message || '')) {
      throw new Error(/relation|schema cache|does not exist/i.test(error.message || '') ? tt('sv.voteNeedsSql') : errText(error, tt('sv.voteFailed')));
    }
  }, [userId]);
  /** Hikâye sahibi: kim ne oy verdi (görüntüleyenler listesinde gösterilir). */
  const fetchVotes = useCallback(async (storyId) => {
    try {
      const { data, error } = await supabase.from('story_poll_votes').select('idx,voter_id,choice').eq('story_id', storyId).limit(1000);
      return error ? [] : data || [];
    } catch { return []; }
  }, []);

  const value = useMemo(() => ({
    groups, seen, openStories, createStory, deleteStory, fetchViewers, markSeen, startCreate: () => setCreating(true),
    fetchArchive, fetchHighlights, createHighlight, updateHighlight, deleteHighlight, openHighlight,
    highlightTick, bumpHighlights: () => setHighlightTick((t) => t + 1),
    fetchPollResults, votePoll, fetchVotes, locationReady,
  }), [groups, seen, openStories, createStory, deleteStory, fetchViewers, markSeen,
    fetchArchive, fetchHighlights, createHighlight, updateHighlight, deleteHighlight, openHighlight, highlightTick,
    fetchPollResults, votePoll, fetchVotes, locationReady]);

  return (
    <StoriesContext.Provider value={value}>
      {children}
      {viewer && <StoryViewer viewer={viewer} onClose={() => setViewer(null)} />}
      {creating && (
        <CreatorBoundary onClose={() => setCreating(false)}>
          <Suspense fallback={<CreatorLoading />}>
            <StoryCreator onClose={() => setCreating(false)} />
          </Suspense>
        </CreatorBoundary>
      )}
    </StoriesContext.Provider>
  );
}

export const useStories = () => useContext(StoriesContext);
