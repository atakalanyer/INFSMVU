import React, { useCallback, useEffect, useMemo, useState } from 'react';
import StoriesBar from '../../src/components/StoriesBar';
import { DailyQuestion, FeedComposer, FeedHero } from '../../src/components/FeedHeader';
import { AssistantGreeting, OnboardingCard } from '../../src/components/FeedWelcome';
import Tour from '../../src/components/Tour';
import { CampusToday, FeedEnd, ForYou, NewMembers, VideoRail, WeeklyProject } from '../../src/components/FeedExtras';
import { FlatList, Pressable, RefreshControl, ScrollView, View } from 'react-native';
import { Text } from '../../src/components/T';
import { useLocalSearchParams, useRouter } from 'expo-router';
import { Ionicons } from '@expo/vector-icons';
import { Button, Chip, EmptyState, ErrorBanner, Loading, Row } from '../../src/components/ui';
import PostCard from '../../src/components/PostCard';
import ProjectCard from '../../src/components/ProjectCard';
import { colors } from '../../src/theme';
import { useAuth } from '../../src/context/AuthContext';
import { PostView, fetchFeed, fetchSaved, fetchTrendingTags } from '../../src/lib/social';
import * as P from '../../src/lib/projects';
import { myFollowingIds } from '../../src/lib/people';
import { supabase } from '../../src/lib/supabase';
import { PROJECT_SELECT, Project, toProject } from '../../src/lib/mappers';
import { useClub } from '../../src/context/ClubContext';
import { timeAgo } from '../../src/lib/mappers';
import { t } from '../../src/i18n';

// Same tabs as the web feed (FeedPage.jsx TABS): all · following · posts · projects · clubs & announcements · saved.
const TABS = [
  { id: 'all', label: 'Tümü' }, { id: 'following', label: 'Takip ettiklerim' }, { id: 'posts', label: 'Gönderiler' },
  { id: 'projects', label: 'Projeler' }, { id: 'clubs', label: 'Kulüpler ve duyurular' }, { id: 'saved', label: 'Kaydedilenler' },
];
type Item = { key: string; kind: 'post' | 'project' | 'ann' | 'extra'; at: number; ownerId: string; post?: PostView; project?: Project; ann?: any };
const ts = (s?: string) => { const n = s ? new Date(s).getTime() : 0; return Number.isFinite(n) ? n : 0; };

export default function Feed() {
  const router = useRouter();
  const { tur } = useLocalSearchParams<{ tur?: string }>();
  const [tourOn, setTourOn] = useState(false);
  useEffect(() => { if (tur === '1') setTourOn(true); }, [tur]);
  const { user, cacheProfiles, getUser } = useAuth();
  const { announcements, clubById } = useClub();
  const [posts, setPosts] = useState<PostView[]>([]);
  const [projects, setProjects] = useState<Project[]>([]);
  const [saved, setSaved] = useState<{ posts: PostView[]; projects: Project[] } | null>(null);
  const [following, setFollowing] = useState<Set<string> | null>(null);
  const [tab, setTab] = useState('all');
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [more, setMore] = useState(false);
  const [moreProjects, setMoreProjects] = useState(false);
  const [error, setError] = useState('');
  const [tags, setTags] = useState<[string, number][]>([]);

  const load = useCallback(async (isMore = false, isRefresh = false) => {
    if (!user) return;
    if (isRefresh) setRefreshing(true);
    setError('');
    try {
      const [r, pr] = await Promise.all([
        isMore && !more ? null : fetchFeed(user.id, isMore ? posts.length : 0),
        isMore && !moreProjects ? null : P.fetchProjects(isMore ? projects.length : 0).catch(() => null),
      ]);
      if (r) {
        cacheProfiles(r.profiles);
        setPosts((p) => (isMore ? [...p, ...r.posts.filter((n) => !p.some((x) => x.id === n.id))] : r.posts));
        setMore(r.more);
      }
      if (pr) {
        cacheProfiles(pr.profiles);
        setProjects((p) => (isMore ? [...p, ...pr.list.filter((n) => !p.some((x) => x.id === n.id))] : pr.list));
        setMoreProjects(pr.more);
      }
    } catch (e: any) { setError(e.message); }
    setLoading(false); setRefreshing(false);
  }, [user, posts.length, projects.length, more, moreProjects, cacheProfiles]);
  useEffect(() => { load(); fetchTrendingTags().then(setTags).catch(() => {}); /* eslint-disable-next-line */ }, [user?.id]);

  // Lazy tab data: followed accounts (following tab) and saved posts + projects (saved tab).
  useEffect(() => {
    if (!user) return;
    if (tab === 'following' && !following) myFollowingIds(user.id).then((a) => setFollowing(new Set(a))).catch(() => setFollowing(new Set()));
    if (tab === 'saved') {
      (async () => {
        try {
          const [sp, st] = await Promise.all([fetchSaved(user.id), P.myProjectState(user.id)]);
          cacheProfiles(sp.profiles);
          let sprj: Project[] = [];
          if (st.saved.length) { const { data } = await supabase.from('projects').select(PROJECT_SELECT).in('id', st.saved); sprj = (data || []).map(toProject); cacheProfiles(await P.profilesOf(sprj)); }
          setSaved({ posts: sp.posts, projects: sprj });
        } catch (e: any) { setError(e.message); setSaved({ posts: [], projects: [] }); }
      })();
    }
  }, [tab, user?.id]); // eslint-disable-line react-hooks/exhaustive-deps

  const items = useMemo<Item[]>(() => {
    const po: Item[] = posts.map((p) => ({ key: `p-${p.id}`, kind: 'post', at: ts(p.createdAt), ownerId: p.ownerId, post: p }));
    const pr: Item[] = projects.map((p) => ({ key: `j-${p.id}`, kind: 'project', at: ts(p.createdAt), ownerId: p.ownerId, project: p }));
    const an: Item[] = announcements.map((a: any) => ({ key: `a-${a.id}`, kind: 'ann', at: ts(a.createdAt), ownerId: a.clubId, ann: a }));
    let list: Item[];
    if (tab === 'following') { const f = following || new Set<string>(); list = [...po, ...pr].filter((x) => f.has(x.ownerId)); }
    else if (tab === 'posts') list = po;
    else if (tab === 'projects') list = pr;
    else if (tab === 'clubs') list = [...an, ...po.filter((x) => getUser(x.ownerId)?.role === 'club_rep')];
    else if (tab === 'saved') list = [
      ...(saved?.posts || []).map((p): Item => ({ key: `p-${p.id}`, kind: 'post', at: ts(p.createdAt), ownerId: p.ownerId, post: p })),
      ...(saved?.projects || []).map((p): Item => ({ key: `j-${p.id}`, kind: 'project', at: ts(p.createdAt), ownerId: p.ownerId, project: p })),
    ];
    else list = [...po, ...pr];
    return list.sort((a, b) => b.at - a.at);
  }, [tab, posts, projects, announcements, following, saved, getUser]);

  const EXTRA_AT: Record<number, string> = { 3: 'today', 8: 'newbies', 11: 'weekly', 14: 'videos' };
  const data = useMemo<Item[]>(() => {
    if (tab !== 'all') return items;
    const out: Item[] = [];
    items.forEach((it, i) => { out.push(it); const k = EXTRA_AT[i + 1]; if (k) out.push({ key: `x-${k}`, kind: 'extra', at: 0, ownerId: '' }); });
    return out;
  }, [items, tab]);
  const listRef = React.useRef<FlatList<Item>>(null);

  const header = (
    <View style={{ gap: 12, paddingBottom: 4 }}>
      <FeedHero />
      <FeedComposer />
      <StoriesBar />
      <AssistantGreeting />
      <OnboardingCard />
      {tab === 'all' ? <><ForYou /><DailyQuestion /></> : null}
      <Row>
        <Button title="Videolar" variant="secondary" onPress={() => router.push('/videos')} />
        <Button title="Asistan" variant="secondary" onPress={() => router.push('/assistant')} icon={<Ionicons name="sparkles" size={16} color={colors.primary} />} />
      </Row>
      {announcements.length > 0 ? (
        <View style={{ gap: 6 }}>
          <Text style={{ fontWeight: '800', color: colors.heading }}>Kulüp duyuruları</Text>
          {announcements.slice(0, 3).map((a) => (
            <Pressable key={a.id} onPress={() => router.push(`/club/${a.clubId}`)} style={{ backgroundColor: colors.primaryFaint, borderRadius: 12, padding: 10 }}>
              <Text style={{ fontWeight: '700', color: colors.text }}>{a.title}</Text>
              <Text style={{ color: colors.textSoft, fontSize: 12 }} numberOfLines={2}>{clubById[a.clubId]?.name} · {timeAgo(a.createdAt)} · {a.body}</Text>
            </Pressable>
          ))}
        </View>
      ) : null}
      {tags.length > 0 ? (
        <Row style={{ flexWrap: 'wrap' }}>
          {tags.map(([tg, n]) => <Pressable key={tg} onPress={() => router.push(`/tag/${encodeURIComponent(tg)}`)} style={{ backgroundColor: colors.surface, borderWidth: 1, borderColor: colors.border, borderRadius: 999, paddingVertical: 5, paddingHorizontal: 10 }}><Text style={{ color: colors.primary, fontWeight: '700', fontSize: 12 }}>#{tg} · {n}</Text></Pressable>)}
        </Row>
      ) : null}
      <ScrollView horizontal showsHorizontalScrollIndicator={false}>
        <Row>{TABS.map((x) => <Chip key={x.id} label={t(x.label)} active={tab === x.id} onPress={() => setTab(x.id)} />)}</Row>
      </ScrollView>
      <ErrorBanner message={error} onRetry={() => load()} />
    </View>
  );
  if (loading) return <Loading />;
  const tabLoading = (tab === 'saved' && !saved) || (tab === 'following' && !following);
  const hasMore = tab === 'all' ? more || moreProjects : tab === 'posts' || tab === 'clubs' ? more : tab === 'projects' ? moreProjects : tab === 'following' ? more || moreProjects : false;
  const empty: Record<string, [string, string]> = {
    following: ['Takip ettiğin kimse yok', 'Kişiler sayfasından takip et; paylaşımları burada görünür.'],
    projects: ['Henüz proje ilanı yok', 'İlk proje ilanını sen yayınla.'],
    clubs: ['Henüz duyuru yok', 'Kulüplerin duyuruları burada görünür.'],
    saved: ['Kaydedilen yok', 'Gönderi ve projelerdeki yer imi simgesiyle kaydet.'],
  };
  const [et, ex] = empty[tab] || ['Henüz gönderi yok', 'İlk gönderiyi sen paylaş.'];
  return (
    <>
    <Tour force={tourOn} onClosed={() => { setTourOn(false); router.setParams({ tur: undefined } as any); }} />
    <FlatList
      ref={listRef} data={data} keyExtractor={(i) => i.key} contentContainerStyle={{ padding: 16, gap: 14 }} ListHeaderComponent={header}
      renderItem={({ item }) => item.kind === 'extra' ? (item.key === 'x-today' ? <CampusToday /> : item.key === 'x-newbies' ? <NewMembers /> : item.key === 'x-weekly' ? <WeeklyProject /> : <VideoRail />) : item.kind === 'post' ? (
        <PostCard post={item.post!} onChange={(n) => { setPosts((p) => p.map((x) => (x.id === n.id ? n : x))); setSaved((s) => (s ? { ...s, posts: s.posts.map((x) => (x.id === n.id ? n : x)) } : s)); }} onRemoved={(id) => { setPosts((p) => p.filter((x) => x.id !== id)); setSaved((s) => (s ? { ...s, posts: s.posts.filter((x) => x.id !== id) } : s)); }} />
      ) : item.kind === 'project' ? <ProjectCard project={item.project!} /> : (
        <Pressable onPress={() => router.push(`/club/${item.ann.clubId}`)} style={{ backgroundColor: colors.primaryFaint, borderRadius: 14, padding: 12, gap: 2 }}>
          <Text style={{ fontWeight: '800', color: colors.heading }}>{item.ann.title}</Text>
          <Text style={{ color: colors.muted, fontSize: 12 }}>{clubById[item.ann.clubId]?.name} · {timeAgo(item.ann.createdAt)}</Text>
          <Text style={{ color: colors.textSoft }} numberOfLines={4}>{item.ann.body}</Text>
        </Pressable>
      )}
      ListFooterComponent={tab === 'all' && !hasMore && items.length > 0 ? <FeedEnd onTop={() => listRef.current?.scrollToOffset({ offset: 0, animated: true })} /> : undefined}
      ListEmptyComponent={error || tabLoading ? (tabLoading ? <Loading /> : undefined) : <EmptyState title={t(et)} text={t(ex)} />}
      refreshControl={<RefreshControl refreshing={refreshing} onRefresh={() => { setSaved(null); setFollowing(null); load(false, true); }} tintColor={colors.primary} />}
      onEndReached={() => { if (hasMore && !loading) load(true); }} onEndReachedThreshold={0.5}
    />
    </>
  );
}
