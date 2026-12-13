import React, { useCallback, useEffect, useRef, useState } from 'react';
import { Animated, Easing, FlatList, KeyboardAvoidingView, Modal, Platform, Pressable, TextInput, View, useWindowDimensions } from 'react-native';
import { Image } from 'expo-image';
import { useEventListener } from 'expo';
import { useVideoPlayer, VideoView } from 'expo-video';
import { useFocusEffect, useLocalSearchParams, useRouter } from 'expo-router';
import { SafeAreaView } from 'react-native-safe-area-context';
import { Ionicons } from '@expo/vector-icons';
import { Text } from '../../src/components/T';
import { Alert } from '../../src/lib/alert';
import { Avatar, Loading } from '../../src/components/ui';
import { colors } from '../../src/theme';
import { useAuth } from '../../src/context/AuthContext';
import { Highlight, PollResult, Story, StoryGroup, deleteStory, fetchHighlights, fetchPollResults, fetchStoryGroups, fetchStoryViewers, markStorySeen, updateHighlight, votePoll } from '../../src/lib/stories';
import { StoryOverlayLayer } from '../../src/components/StoryOverlayLayer';
import { ActionSheet, SheetAction } from '../../src/components/ActionSheet';
import { MusicChip } from '../../src/components/pickers';
import { playPreview, stopPreview } from '../../src/lib/musicPlayer';
import { openConversation, sendMessage } from '../../src/lib/messages';

import { timeAgo } from '../../src/lib/mappers';

const IMAGE_MS = 5000;

function VideoStory({ src, onEnd, paused }: { src: string; onEnd: () => void; paused: boolean }) {
  const player = useVideoPlayer(src, (p) => { p.loop = false; p.play(); });
  useEventListener(player, 'playToEnd', onEnd);
  useEffect(() => { if (paused) player.pause(); else player.play(); }, [paused, player]);
  return <VideoView player={player} style={{ flex: 1 }} contentFit="cover" nativeControls={false} />;
}

/** Full-screen story viewer: tap right/left for next/previous, hold to pause. Opens at the author in the URL, then continues to the next group. */
export default function StoryViewer() {
  const { id, hl, owner } = useLocalSearchParams<{ id: string; hl?: string; owner?: string }>();
  const { user, getUser, cacheProfiles } = useAuth();
  const router = useRouter();
  const { width, height } = useWindowDimensions();
  const FW = Math.min(width, (height * 9) / 16), FH = (FW * 16) / 9;
  const [results, setResults] = useState<Record<number, PollResult>>({});
  const [reply, setReply] = useState('');
  const [sending, setSending] = useState(false);
  const [ask, setAsk] = useState<{ q: string; a: string } | null>(null);
  const [hlSheet, setHlSheet] = useState(false);
  const [myHl, setMyHl] = useState<Highlight[]>([]);
  const [groups, setGroups] = useState<StoryGroup[] | null>(null);
  const [gi, setGi] = useState(0);
  const [si, setSi] = useState(0);
  const [paused, setPaused] = useState(false);
  const [viewers, setViewers] = useState<{ ids: string[]; open: boolean }>({ ids: [], open: false });
  const progress = useRef(new Animated.Value(0)).current;

  useEffect(() => {
    if (!user) return;
    if (hl) {
      fetchHighlights(String(owner || id), user.id).then((list) => {
        const h = list.find((x) => x.id === hl);
        setGroups(h && h.stories.length ? [{ authorId: h.ownerId, stories: h.stories, allSeen: true }] : []);
        setSi(0);
      }).catch(() => setGroups([]));
      return;
    }
    fetchStoryGroups(user.id).then((r) => {
      cacheProfiles(r.profiles);
      // Play the opened author first, then the others in ring order.
      const start = r.groups.findIndex((g) => g.authorId === id);
      if (start < 0) { setGroups([]); return; }
      const g = r.groups.slice(start);
      // resume at the first unseen story of that author
      setGroups(g);
      const first = g[0].stories.findIndex((s) => !r.seen.has(s.id) && s.authorId !== user.id);
      setSi(first > 0 ? first : 0);
    }).catch(() => setGroups([]));
  }, [user, id, hl, owner, cacheProfiles]);

  const group = groups?.[gi];
  const story: Story | undefined = group?.stories[si];

  const next = useCallback(() => {
    if (!groups || !group) return;
    if (si < group.stories.length - 1) setSi(si + 1);
    else if (gi < groups.length - 1) { setGi(gi + 1); setSi(0); }
    else router.back();
  }, [groups, group, si, gi, router]);
  const prev = useCallback(() => {
    if (si > 0) setSi(si - 1);
    else if (gi > 0 && groups) { setGi(gi - 1); setSi(groups[gi - 1].stories.length - 1); }
  }, [si, gi, groups]);

  useEffect(() => { if (story && user && !hl) markStorySeen(story, user.id); }, [story?.id, user?.id]); // eslint-disable-line react-hooks/exhaustive-deps

  // Audio + playback follow SCREEN FOCUS, not just mount: opening a tagged person's profile pushes a new screen on top of this one
  // (the viewer stays mounted underneath), so an unmount-only cleanup left the music playing behind the profile.
  const musicUrl = story?.music?.preview;
  useFocusEffect(useCallback(() => {
    setPaused(false);
    if (story && musicUrl) playPreview(`story-${story.id}`, musicUrl); else stopPreview();
    return () => { stopPreview(); setPaused(true); };
  }, [story?.id, musicUrl])); // eslint-disable-line react-hooks/exhaustive-deps
  useEffect(() => () => stopPreview(), []);
  useEffect(() => {
    setResults({});
    if (story?.overlays.some((o) => o.k === 'poll' || o.k === 'slider')) fetchPollResults(story.id).then(setResults);
  }, [story?.id]); // eslint-disable-line react-hooks/exhaustive-deps

  // Progress bar + auto-advance for photos (videos advance on playToEnd).
  useEffect(() => {
    progress.setValue(0);
    if (!story || story.type !== 'image' || paused) return;
    const a = Animated.timing(progress, { toValue: 1, duration: IMAGE_MS, easing: Easing.linear, useNativeDriver: false });
    a.start(({ finished }) => { if (finished) next(); });
    return () => a.stop();
  }, [story?.id, paused, next, progress]); // eslint-disable-line react-hooks/exhaustive-deps

  if (groups === null) return <Loading />;
  if (!story || !group) return <View style={{ flex: 1, backgroundColor: '#000', alignItems: 'center', justifyContent: 'center' }}><Text style={{ color: '#fff' }}>Hikâye bulunamadı veya süresi doldu.</Text><Pressable onPress={() => router.back()} style={{ marginTop: 16 }}><Text style={{ color: '#fff', fontWeight: '700' }}>Kapat</Text></Pressable></View>;
  const author = getUser(group.authorId);
  const mine = group.authorId === user?.id;
  const inHl = Boolean(hl);

  const removeFromHl = () => Alert.alert('Öne çıkandan çıkarılsın mı?', 'Hikâye arşivde kalır.', [{ text: 'Vazgeç', style: 'cancel' }, { text: 'Çıkar', style: 'destructive', onPress: async () => { try { await updateHighlight(String(hl), { remove: [story.id] }); router.back(); } catch (e: any) { Alert.alert('Hata', e.message); } } }]);
  const remove = () => Alert.alert('Hikâye silinsin mi?', 'Bu işlem geri alınamaz.', [
    { text: 'Vazgeç', style: 'cancel' },
    { text: 'Sil', style: 'destructive', onPress: async () => { try { await deleteStory(story); router.back(); } catch (e: any) { Alert.alert('Hata', e.message); } } },
  ]);
  const showViewers = async () => {
    setPaused(true);
    try { const r = await fetchStoryViewers(story.id); cacheProfiles(r.profiles); setViewers({ ids: r.rows.map((x: any) => x.viewer_id), open: true }); } catch (e: any) { Alert.alert('Hata', e.message); setPaused(false); }
  };

  const vote = async (idx: number, choice: number) => {
    try { await votePoll(story.id, idx, user!.id, choice); setResults(await fetchPollResults(story.id)); } catch (e: any) { Alert.alert('Hata', e.message); }
  };
  const sendTo = async (text: string) => {
    if (!user || sending || !text.trim()) return;
    setSending(true);
    try {
      const conv = await openConversation(group.authorId);
      await sendMessage(conv, user.id, text.trim());
      Alert.alert('Gönderildi', 'Mesajın iletildi.');
      return true;
    } catch (e: any) { Alert.alert('Hata', e.message); } finally { setSending(false); }
  };
  const openHlSheet = async () => {
    setPaused(true);
    try { setMyHl(await fetchHighlights(user!.id, user!.id)); } catch { setMyHl([]); }
    setHlSheet(true);
  };
  const hlActions: SheetAction[] = [
    { key: 'new', label: 'Yeni öne çıkan oluştur', icon: 'add-circle-outline', onPress: () => router.push(`/highlight/edit?story=${story.id}`) },
    ...myHl.map((h) => ({ key: h.id, label: h.stories.some((x) => x.id === story.id) ? `${h.title} ✓` : h.title, icon: 'bookmark-outline' as any, hidden: false, onPress: async () => { if (h.stories.some((x) => x.id === story.id)) { Alert.alert('Zaten ekli', `"${h.title}" öne çıkanında bu hikâye var.`); return; } try { await updateHighlight(h.id, { add: [story.id] }); Alert.alert('Eklendi', `"${h.title}" öne çıkanına eklendi.`); } catch (e: any) { Alert.alert('Hata', e.message); } } })),
  ];

  return (
    <View style={{ flex: 1, backgroundColor: '#000' }}>
      <Pressable style={{ position: 'absolute', top: 90, bottom: 110, left: 0, width: width * 0.35 }} onPress={prev} onPressIn={() => setPaused(true)} onPressOut={() => setPaused(false)} accessibilityLabel="Önceki" />
      <Pressable style={{ position: 'absolute', top: 90, bottom: 110, right: 0, width: width * 0.65 }} onPress={next} onPressIn={() => setPaused(true)} onPressOut={() => setPaused(false)} accessibilityLabel="Sonraki" />
      <View pointerEvents="box-none" style={{ flex: 1, alignItems: 'center', justifyContent: 'center' }}>
        <View pointerEvents="box-none" style={{ width: FW, height: FH, overflow: 'hidden' }}>
          <View pointerEvents="none" style={{ position: 'absolute', left: 0, top: 0, width: FW, height: FH }}>
          {story.type === 'image'
            ? <Image source={{ uri: story.src }} style={{ width: FW, height: FH }} contentFit="cover" />
            : <VideoStory key={story.id} src={story.src} onEnd={next} paused={paused} />}
          </View>
          <StoryOverlayLayer overlays={story.overlays} W={FW} H={FH} filter={story.filter} interactive={{ mine, results, onVote: vote, onMention: (uid) => router.push(`/profile/${uid}`), onQuestion: (q) => { setPaused(true); setAsk({ q, a: '' }); } }} />
        </View>
      </View>
      <SafeAreaView edges={['top']} style={{ position: 'absolute', top: 0, left: 0, right: 0 }} pointerEvents="box-none">
        <View style={{ flexDirection: 'row', gap: 4, paddingHorizontal: 8, paddingTop: 6 }}>
          {group.stories.map((s, i) => (
            <View key={s.id} style={{ flex: 1, height: 3, borderRadius: 2, backgroundColor: '#ffffff55', overflow: 'hidden' }}>
              {i < si ? <View style={{ flex: 1, backgroundColor: '#fff' }} /> : i === si ? (story.type === 'image' ? <Animated.View style={{ height: 3, backgroundColor: '#fff', width: progress.interpolate({ inputRange: [0, 1], outputRange: ['0%', '100%'] }) }} /> : <View style={{ flex: 1, backgroundColor: '#fff' }} />) : null}
            </View>
          ))}
        </View>
        <View style={{ flexDirection: 'row', alignItems: 'center', gap: 10, padding: 12 }}>
          <Pressable onPress={() => router.replace(`/profile/${author.id}`)} style={{ flexDirection: 'row', alignItems: 'center', gap: 8, flex: 1 }}>
            <Avatar uri={author.avatar} name={author.name} size={34} />
            <Text style={{ color: '#fff', fontWeight: '700' }}>{author.name}</Text>
            <Text style={{ color: '#ffffffb0', fontSize: 12 }}>{timeAgo(story.createdAt)}</Text>
          </Pressable>
          {mine && !inHl ? <Pressable onPress={openHlSheet} hitSlop={10} accessibilityLabel="Öne çıkana ekle"><Ionicons name="bookmark-outline" size={22} color="#fff" /></Pressable> : null}
          {mine && inHl ? <Pressable onPress={removeFromHl} hitSlop={10} accessibilityLabel="Öne çıkandan çıkar"><Ionicons name="remove-circle-outline" size={24} color="#fff" /></Pressable> : null}
          {mine && !inHl ? <Pressable onPress={remove} hitSlop={10} accessibilityLabel="Sil"><Ionicons name="trash-outline" size={22} color="#fff" /></Pressable> : null}
          <Pressable onPress={() => router.back()} hitSlop={10} accessibilityLabel="Kapat"><Ionicons name="close" size={26} color="#fff" /></Pressable>
        </View>
      </SafeAreaView>
      <SafeAreaView edges={['bottom']} style={{ position: 'absolute', bottom: 0, left: 0, right: 0 }} pointerEvents="box-none">
        {story.music ? <View style={{ paddingHorizontal: 12, paddingBottom: 6 }}><MusicChip music={story.music} id={`story-${story.id}`} /></View> : null}
        {story.caption ? <Text style={{ color: '#fff', padding: 16, fontSize: 16, backgroundColor: '#0006' }}>{story.caption}</Text> : null}
        {!mine ? (
          <View style={{ flexDirection: 'row', gap: 8, padding: 10, backgroundColor: '#0008' }}>
            <TextInput value={reply} onChangeText={setReply} onFocus={() => setPaused(true)} onBlur={() => setPaused(false)} maxLength={300} placeholder={`${author.name.split(' ')[0]} adlı kişiye yanıt yaz…`} placeholderTextColor="#ffffff99" style={{ flex: 1, color: '#fff', borderWidth: 1, borderColor: '#ffffff55', borderRadius: 20, paddingHorizontal: 14, paddingVertical: 8 }} />
            <Pressable disabled={!reply.trim() || sending} onPress={async () => { if (await sendTo(`📖 Hikâyene yanıt: ${reply.trim()}`)) setReply(''); }} hitSlop={8} style={{ justifyContent: 'center' }}><Ionicons name="send" size={22} color={reply.trim() ? '#fff' : '#ffffff66'} /></Pressable>
          </View>
        ) : null}
        {mine ? <Pressable onPress={showViewers} style={{ flexDirection: 'row', gap: 6, alignItems: 'center', padding: 14, backgroundColor: '#0008' }}><Ionicons name="eye-outline" size={20} color="#fff" /><Text style={{ color: '#fff', fontWeight: '700' }}>{story.views} görüntüleme</Text></Pressable> : null}
      </SafeAreaView>
      <ActionSheet visible={hlSheet} title="Öne çıkana ekle" actions={hlActions} onClose={() => { setHlSheet(false); setPaused(false); }} />
      <Modal visible={!!ask} transparent animationType="fade" onRequestClose={() => { setAsk(null); setPaused(false); }}>
        <KeyboardAvoidingView behavior={Platform.OS === 'ios' ? 'padding' : undefined} style={{ flex: 1, backgroundColor: '#000a', justifyContent: 'center', padding: 24 }}>
          <View style={{ backgroundColor: colors.surface, borderRadius: 16, padding: 16, gap: 10 }}>
            <Text style={{ color: colors.heading, fontWeight: '800' }}>{ask?.q}</Text>
            <TextInput value={ask?.a || ''} onChangeText={(a) => setAsk(ask && { ...ask, a })} maxLength={300} multiline autoFocus style={{ color: colors.text, borderWidth: 1, borderColor: colors.borderStrong, borderRadius: 10, padding: 10, minHeight: 70 }} />
            <View style={{ flexDirection: 'row', justifyContent: 'flex-end', gap: 16 }}>
              <Pressable onPress={() => { setAsk(null); setPaused(false); }}><Text style={{ color: colors.muted, fontWeight: '700' }}>Vazgeç</Text></Pressable>
              <Pressable disabled={!ask?.a.trim() || sending} onPress={async () => { if (ask && await sendTo(`❓ ${ask.q}\n💬 ${ask.a.trim()}`)) { setAsk(null); setPaused(false); } }}><Text style={{ color: colors.primary, fontWeight: '800' }}>Gönder</Text></Pressable>
            </View>
          </View>
        </KeyboardAvoidingView>
      </Modal>
      <Modal visible={viewers.open} transparent animationType="slide" onRequestClose={() => { setViewers({ ids: [], open: false }); setPaused(false); }}>
        <View style={{ flex: 1, justifyContent: 'flex-end', backgroundColor: '#0008' }}>
          <View style={{ backgroundColor: colors.surface, maxHeight: '60%', borderTopLeftRadius: 20, borderTopRightRadius: 20, padding: 16 }}>
            <Pressable onPress={() => { setViewers({ ids: [], open: false }); setPaused(false); }} style={{ alignSelf: 'flex-end' }}><Text style={{ color: colors.primary, fontWeight: '700' }}>Kapat</Text></Pressable>
            <FlatList data={viewers.ids} keyExtractor={(v) => v} ListEmptyComponent={<Text style={{ color: colors.muted, padding: 16 }}>Henüz kimse görüntülemedi.</Text>} renderItem={({ item }) => {
              const u = getUser(item); return <View style={{ flexDirection: 'row', alignItems: 'center', gap: 10, paddingVertical: 8 }}><Avatar uri={u.avatar} name={u.name} size={36} /><Text style={{ color: colors.text, fontWeight: '600' }}>{u.name}</Text></View>;
            }} />
          </View>
        </View>
      </Modal>
    </View>
  );
}
