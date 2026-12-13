import React, { useCallback, useEffect, useRef, useState } from 'react';
import { FlatList, Pressable, Share, View, useWindowDimensions } from 'react-native';
import AsyncStorage from '@react-native-async-storage/async-storage';
import { Ionicons } from '@expo/vector-icons';
import { Image } from 'expo-image';
import { useVideoPlayer, VideoView } from 'expo-video';
import { useFocusEffect, useLocalSearchParams, useRouter } from 'expo-router';
import { Text } from '../src/components/T';
import { Avatar, Button, EmptyState, ErrorBanner, Loading } from '../src/components/ui';
import { useAuth } from '../src/context/AuthContext';
import { PostView, fetchPost, fetchVideos, reactToPost } from '../src/lib/social';
import { timeAgo } from '../src/lib/mappers';
import { API_URL } from '../src/lib/config';
import { t } from '../src/i18n';

const SOUND_KEY = 'videolar:ses'; // same key name as the web ('kapali' = muted)

function Reel({ post, active, h, muted, setMuted, onChange }: { post: PostView; active: boolean; h: number; muted: boolean; setMuted: (m: boolean) => void; onChange: (p: PostView) => void }) {
  const { user, getUser } = useAuth();
  const router = useRouter();
  const author = getUser(post.ownerId);
  const [paused, setPaused] = useState(false);
  const [burst, setBurst] = useState(false);
  const [prog, setProg] = useState(0);
  const last = useRef(0);
  const timer = useRef<any>(null);
  const player = useVideoPlayer(active ? post.video : null, (p) => { p.loop = true; p.timeUpdateEventInterval = 0.25; });
  useEffect(() => { player.muted = muted; }, [player, muted]);
  useEffect(() => {
    if (active && !paused) { try { player.play(); } catch { /* released */ } } else { try { player.pause(); } catch { /* released */ } }
  }, [active, paused, player]);
  useEffect(() => { if (!active) { setPaused(false); setProg(0); } }, [active]);
  useEffect(() => {
    const sub = player.addListener('timeUpdate', (e: any) => { if (player.duration > 0) setProg(e.currentTime / player.duration); });
    return () => { sub.remove(); clearTimeout(timer.current); };
  }, [player]);

  const liked = !!post.myReaction;
  const react = async (force?: 'like') => {
    if (!user) return;
    if (force && liked) return;
    const prev = post;
    const next = force ? 'like' : (post.myReaction || 'like');
    const turningOff = !force && !!post.myReaction;
    onChange({ ...post, myReaction: turningOff ? null : next, likes: Math.max(0, post.likes + (turningOff ? -1 : post.myReaction ? 0 : 1)) });
    try { await reactToPost(user.id, post.id, post.myReaction, turningOff ? post.myReaction! : next); } catch { onChange(prev); }
  };
  const tap = () => {
    const now = Date.now();
    if (now - last.current < 280) {
      last.current = 0; clearTimeout(timer.current);
      react('like'); setBurst(true); setTimeout(() => setBurst(false), 700);
      return;
    }
    last.current = now; clearTimeout(timer.current);
    timer.current = setTimeout(() => setPaused((p) => !p), 290);
  };
  const share = () => Share.share({ message: `${author.name}: ${post.body ? post.body.slice(0, 100) : t('Gönderi')}\n${API_URL}/gonderi/${post.id}` }).catch(() => {});

  const btn = (icon: any, label: string, onPress: () => void, on = false, a11y = label) => (
    <Pressable onPress={onPress} accessibilityRole="button" accessibilityLabel={a11y} style={{ alignItems: 'center', gap: 2 }}>
      <View style={{ width: 46, height: 46, borderRadius: 23, backgroundColor: 'rgba(0,0,0,.45)', alignItems: 'center', justifyContent: 'center' }}><Ionicons name={icon} size={24} color={on ? '#ff4d6d' : '#fff'} /></View>
      <Text style={{ color: '#fff', fontSize: 12, fontWeight: '700' }}>{label}</Text>
    </Pressable>
  );
  return (
    <View style={{ height: h, backgroundColor: '#000' }}>
      {active ? <VideoView player={player} style={{ flex: 1 }} contentFit="contain" nativeControls={false} /> : post.poster ? <Image source={{ uri: post.poster }} style={{ flex: 1 }} contentFit="contain" /> : null}
      <Pressable onPress={tap} style={{ position: 'absolute', top: 0, left: 0, right: 0, bottom: 0 }} accessibilityRole="button" accessibilityLabel={paused ? t('Oynat') : t('Duraklat')} />
      {paused ? <View pointerEvents="none" style={{ position: 'absolute', top: '45%', alignSelf: 'center' }}><Ionicons name="play" size={64} color="rgba(255,255,255,.85)" /></View> : null}
      {burst ? <View pointerEvents="none" style={{ position: 'absolute', top: '40%', alignSelf: 'center' }}><Ionicons name="heart" size={110} color="#ff4d6d" /></View> : null}
      <View style={{ position: 'absolute', left: 14, right: 84, bottom: 26, gap: 8 }} pointerEvents="box-none">
        <Pressable onPress={() => router.push(`/profile/${post.ownerId}`)} style={{ flexDirection: 'row', alignItems: 'center', gap: 8 }}>
          <Avatar uri={author.avatar} name={author.name} size={34} />
          <Text style={{ color: '#fff', fontWeight: '800' }}>{author.name} <Text style={{ color: 'rgba(255,255,255,.75)', fontWeight: '500' }}>· {timeAgo(post.createdAt)}</Text></Text>
        </Pressable>
        {post.body ? <Text numberOfLines={3} style={{ color: '#fff' }}>{post.body}</Text> : null}
      </View>
      <View style={{ position: 'absolute', right: 12, bottom: 30, gap: 14 }}>
        {btn(liked ? 'heart' : 'heart-outline', post.hideLikes ? '' : String(post.likes), () => react(), liked, liked ? t('Beğenmekten vazgeç') : t('Beğen'))}
        {post.commentsOff ? null : btn('chatbubble-outline', String(post.commentCount), () => router.push(`/post/${post.id}`), false, t('Yorumlar'))}
        {btn('share-social-outline', t('Paylaş'), share)}
        {btn(muted ? 'volume-mute' : 'volume-high', muted ? t('Sessiz') : t('Sesli'), () => setMuted(!muted), false, muted ? t('Sesi aç') : t('Sesi kapat'))}
      </View>
      <View pointerEvents="none" style={{ position: 'absolute', left: 0, bottom: 0, height: 3, width: `${Math.min(100, prog * 100)}%`, backgroundColor: '#fff' }} />
    </View>
  );
}

/** Reels viewer (web ReelsPage): full-screen vertical paging, only the visible reel plays, tap pauses, double-tap likes, persisted sound. */
export default function Videos() {
  const { user, cacheProfiles } = useAuth();
  const { v } = useLocalSearchParams<{ v?: string }>();
  const router = useRouter();
  const [focused, setFocused] = useState(true);
  useFocusEffect(useCallback(() => { setFocused(true); return () => setFocused(false); }, []));
  const { height } = useWindowDimensions();
  const [posts, setPosts] = useState<PostView[] | null>(null);
  const [more, setMore] = useState(false);
  const [error, setError] = useState('');
  const [idx, setIdx] = useState(0);
  const [muted, setMutedState] = useState(false);
  const [h, setH] = useState(height);
  const busy = useRef(false);
  useEffect(() => { AsyncStorage.getItem(SOUND_KEY).then((s) => setMutedState(s === 'kapali')).catch(() => {}); }, []);
  const setMuted = (m: boolean) => { setMutedState(m); AsyncStorage.setItem(SOUND_KEY, m ? 'kapali' : 'acik').catch(() => {}); };

  const load = useCallback(async (isMore = false) => {
    if (!user || busy.current) return;
    busy.current = true;
    try {
      const r = await fetchVideos(user.id, isMore ? (posts?.length || 0) : 0);
      cacheProfiles(r.profiles); setMore(r.more);
      let list = r.posts;
      if (!isMore && v && !list.some((p) => p.id === v)) {
        const one = await fetchPost(user.id, String(v)).catch(() => null);
        if (one?.post?.video) { cacheProfiles(one.profiles); list = [one.post, ...list]; }
      } else if (!isMore && v) list = [...list.filter((p) => p.id === v), ...list.filter((p) => p.id !== v)];
      setPosts((p) => (isMore ? [...(p || []), ...list.filter((x) => !(p || []).some((y) => y.id === x.id))] : list));
      setError('');
    } catch (e: any) { setError(e.message); setPosts((p) => p || []); }
    busy.current = false;
  }, [user, posts?.length, v, cacheProfiles]);
  useEffect(() => { load(); /* eslint-disable-next-line */ }, [user?.id]);

  const viewable = useRef(({ viewableItems }: any) => { const i = viewableItems?.[0]?.index; if (typeof i === 'number') setIdx(i); }).current;
  if (!posts) return <Loading />;
  return (
    <View style={{ flex: 1, backgroundColor: '#000' }} onLayout={(e) => setH(Math.round(e.nativeEvent.layout.height))}>
      {error ? <ErrorBanner message={error} onRetry={() => load()} /> : null}
      <FlatList
        data={posts} keyExtractor={(p) => p.id} pagingEnabled showsVerticalScrollIndicator={false}
        getItemLayout={(_d, i) => ({ length: h, offset: h * i, index: i })}
        onViewableItemsChanged={viewable} viewabilityConfig={{ itemVisiblePercentThreshold: 70 }}
        windowSize={3} maxToRenderPerBatch={2} initialNumToRender={2} removeClippedSubviews
        renderItem={({ item, index }) => <Reel post={item} h={h} active={focused && index === idx} muted={muted} setMuted={setMuted} onChange={(n) => setPosts((a) => (a || []).map((x) => (x.id === n.id ? n : x)))} />}
        onEndReached={() => more && load(true)} onEndReachedThreshold={1.5}
        ListEmptyComponent={<View style={{ height: h, alignItems: 'center', justifyContent: 'center', padding: 24, gap: 12 }}>
          <EmptyState title="Henüz kısa video yok" />
          <Button title="Video paylaş" onPress={() => router.push('/post/new?tur=video')} />
        </View>}
      />
    </View>
  );
}
