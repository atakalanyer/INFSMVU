import React, { useState } from 'react';
import { Dimensions, FlatList, Pressable, Share, View } from 'react-native';
import { Alert } from '../lib/alert';
import { Text } from './T';
import { Image } from 'expo-image';
import { useRouter } from 'expo-router';
import { useVideoPlayer, VideoView } from 'expo-video';
import { Ionicons } from '@expo/vector-icons';
import { Avatar, Card, Row } from './ui';
import { colors, radius } from '../theme';
import { useAuth } from '../context/AuthContext';
import { PostView, deletePost, reactToPost, reportContent, setSaved, updatePostFields, votePoll } from '../lib/social';
import { openConversation, sendMessage } from '../lib/messages';
import { API_URL } from '../lib/config';
import { ActionSheet, SheetAction } from './ActionSheet';
import { MusicChip, PeoplePicker } from './pickers';
import { ReactorsModal } from './ReactorsModal';
import { timeAgo } from '../lib/mappers';
import { REACTIONS } from '../lib/constants';

// Web report reasons (stored in Turkish for the moderators, like the web app)
const REPORT_REASONS: [string, string][] = [['spam', 'Spam veya yanıltıcı'], ['harass', 'Taciz veya zorbalık'], ['hate', 'Nefret söylemi veya ayrımcılık'], ['nudity', 'Çıplaklık veya cinsel içerik'], ['violence', 'Şiddet veya tehlikeli içerik'], ['misinfo', 'Yanlış bilgi'], ['ip', 'Telif / fikri mülkiyet ihlali'], ['privacy', 'Kişisel bilgilerimin izinsiz paylaşılması']];
const W = Dimensions.get('window').width - 32;

/** Renders #hashtags as tappable links. */
export function RichText({ text }: { text: string }) {
  const router = useRouter();
  const parts = text.split(/((?:^|(?<=[\s(]))#[\p{L}\p{N}_]{2,40})/gu);
  return (
    <Text style={{ color: colors.text, fontSize: 15, lineHeight: 22 }}>
      {parts.map((p, i) => p.startsWith('#')
        ? <Text key={i} style={{ color: colors.primary, fontWeight: '600' }} onPress={() => router.push(`/tag/${encodeURIComponent(p.slice(1).toLowerCase())}`)}>{p}</Text>
        : <Text key={i}>{p}</Text>)}
    </Text>
  );
}

function VideoBlock({ uri, poster }: { uri: string; poster: string }) {
  const player = useVideoPlayer(uri, (p) => { p.loop = false; });
  return <VideoView player={player} style={{ width: W, height: W * 0.75, borderRadius: radius.md, backgroundColor: '#000' }} nativeControls contentFit="contain" />;
}

export default function PostCard({ post, onChange, onRemoved, detail }: { post: PostView; onChange: (p: PostView) => void; onRemoved?: (id: string) => void; detail?: boolean }) {
  const router = useRouter();
  const { user, getUser, isAdmin } = useAuth();
  const [picker, setPicker] = useState(false);
  const [page, setPage] = useState(0);
  const [menuOpen, setMenuOpen] = useState(false);
  const [reporting, setReporting] = useState(false);
  const [people, setPeople] = useState<null | 'send'>(null);
  const [reactors, setReactors] = useState(false);
  const owner = getUser(post.ownerId);
  const mine = user?.id === post.ownerId;
  if (!user) return null;

  const react = async (kind: string) => {
    setPicker(false);
    const prev = post;
    const next = post.myReaction === kind ? null : kind;
    const reactions = { ...post.reactions };
    if (post.myReaction) reactions[post.myReaction] = Math.max(0, (reactions[post.myReaction] || 1) - 1);
    if (next) reactions[next] = (reactions[next] || 0) + 1;
    onChange({ ...post, myReaction: next, reactions, likes: Math.max(0, post.likes + (next ? 1 : 0) - (post.myReaction ? 1 : 0)) });
    try { await reactToPost(user.id, post.id, post.myReaction, kind); } catch (e: any) { onChange(prev); Alert.alert('Hata', e.message); }
  };
  const save = async () => {
    const prev = post;
    onChange({ ...post, saved: !post.saved });
    try { await setSaved(user.id, post.id, !post.saved); } catch (e: any) { onChange(prev); Alert.alert('Hata', e.message); }
  };
  const vote = async (i: number) => {
    if (post.myVote != null || !post.pollCounts) return;
    const prev = post;
    onChange({ ...post, myVote: i, pollCounts: post.pollCounts.map((n, k) => (k === i ? n + 1 : n)) });
    try { await votePoll(user.id, post.id, i); } catch (e: any) { onChange(prev); Alert.alert('Hata', e.message); }
  };
  const url = `${API_URL}/gonderi/${post.id}`;
  const toggle = async (patch: { pinned?: boolean; commentsOff?: boolean; hideLikes?: boolean }, next: Partial<PostView>) => {
    try { await updatePostFields(post.id, patch); onChange({ ...post, ...next }); } catch (e: any) { Alert.alert('Hata', e.message); }
  };
  const askDelete = () => Alert.alert('Gönderi silinsin mi?', 'Bu işlem geri alınamaz.', [{ text: 'Vazgeç', style: 'cancel' }, { text: 'Sil', style: 'destructive', onPress: async () => { try { await deletePost(post.id); onRemoved?.(post.id); } catch (e: any) { Alert.alert('Hata', e.message); } } }]);
  const sendTo = async (ids: string[]) => {
    setPeople(null);
    try {
      const conv = await openConversation(ids[0]);
      await sendMessage(conv, user.id, `${owner.name}: ${post.body ? post.body.slice(0, 120) : 'Gönderi'}\n${url}`);
      Alert.alert('Gönderildi', 'Gönderi mesaj olarak iletildi.');
    } catch (e: any) { Alert.alert('Hata', e.message); }
  };
  const actions: SheetAction[] = [
    { key: 'del', label: 'Sil', icon: 'trash-outline', danger: true, hidden: !mine, onPress: askDelete },
    { key: 'edit', label: 'Düzenle', icon: 'create-outline', hidden: !mine, onPress: () => router.push(`/post/new?edit=${post.id}`) },
    { key: 'pin', label: post.pinned ? 'Sabitlemeyi kaldır' : 'Profilde sabitle', icon: 'pin-outline', hidden: !mine, onPress: () => toggle({ pinned: !post.pinned }, { pinned: !post.pinned }) },
    { key: 'comments', label: post.commentsOff ? 'Yorumları aç' : 'Yorumları kapat', icon: 'chatbubble-outline', hidden: !mine, onPress: () => toggle({ commentsOff: !post.commentsOff }, { commentsOff: !post.commentsOff }) },
    { key: 'likes', label: post.hideLikes ? 'Beğeni sayısını göster' : 'Beğeni sayısını gizle', icon: post.hideLikes ? 'eye-outline' : 'eye-off-outline', hidden: !mine, onPress: () => toggle({ hideLikes: !post.hideLikes }, { hideLikes: !post.hideLikes }) },
    { key: 'save', label: post.saved ? 'Kaydedilenlerden kaldır' : 'Kaydet', icon: 'bookmark-outline', hidden: mine, onPress: save },
    { key: 'open', label: 'Gönderiye git', icon: 'arrow-forward-outline', hidden: !!detail, onPress: () => router.push(`/post/${post.id}`) },
    { key: 'send', label: 'Kişiye gönder', icon: 'paper-plane-outline', onPress: () => setPeople('send') },
    { key: 'share', label: 'Paylaş…', icon: 'share-outline', onPress: () => { Share.share({ message: `${owner.name}: ${post.body ? post.body.slice(0, 100) : 'Gönderi'}\n${url}` }).catch(() => {}); } },
    { key: 'profile', label: 'Hesap hakkında', icon: 'person-outline', hidden: mine, onPress: () => router.push(`/profile/${post.ownerId}`) },
    { key: 'report', label: 'Şikayet et', icon: 'flag-outline', danger: true, hidden: mine, onPress: () => setReporting(true) },
    { key: 'admin', label: 'Yönetici olarak sil', icon: 'trash-outline', danger: true, hidden: mine || !isAdmin, onPress: askDelete },
  ];
  const menu = () => setMenuOpen(true);
  const doReport = async (r: string) => { setReporting(false); try { await reportContent(user.id, 'post', post.id, r); Alert.alert('Teşekkürler', 'Şikâyetin iletildi. Teşekkürler; ekibimiz inceleyecek.'); } catch (e: any) { Alert.alert('Hata', e.message); } };
  const emoji = post.myReaction ? REACTIONS.find((r) => r.id === post.myReaction)?.emoji : null;
  const totalPoll = (post.pollCounts || []).reduce((a, b) => a + b, 0);

  return (
    <Card style={{ padding: 0, overflow: 'hidden' }}>
      <Row style={{ padding: 12 }}>
        <Pressable onPress={() => router.push(`/profile/${post.ownerId}`)}><Avatar uri={owner.avatar} name={owner.name} size={40} /></Pressable>
        <Pressable style={{ flex: 1 }} onPress={() => router.push(`/profile/${post.ownerId}`)}>
          <Text style={{ fontWeight: '700', color: colors.text }}>{owner.name}</Text>
          <Text style={{ color: colors.muted, fontSize: 12 }}>{[owner.headline || owner.department, timeAgo(post.createdAt) + (post.edited ? ' · düzenlendi' : ''), post.location].filter(Boolean).join(' · ')}</Text>
        </Pressable>
        {post.pinned ? <Ionicons name="pin" size={16} color={colors.muted} /> : null}
        <Pressable onPress={menu} hitSlop={10} accessibilityLabel="Gönderi menüsü"><Ionicons name="ellipsis-horizontal" size={20} color={colors.muted} /></Pressable>
      </Row>
      {post.body ? <Pressable disabled={detail} onPress={() => router.push(`/post/${post.id}`)} style={{ paddingHorizontal: 12, paddingBottom: 10 }}><RichText text={post.body} /></Pressable> : null}
      {post.images.length > 0 && (
        <View>
          <FlatList
            data={post.images} keyExtractor={(u, i) => u + i} horizontal pagingEnabled showsHorizontalScrollIndicator={false}
            onMomentumScrollEnd={(e) => setPage(Math.round(e.nativeEvent.contentOffset.x / (W + 32)))}
            renderItem={({ item }) => <Image source={{ uri: item }} style={{ width: W + 32, height: (W + 32) * 1.0 }} contentFit="cover" transition={150} />}
          />
          {post.images.length > 1 ? <Text style={{ position: 'absolute', right: 10, top: 10, backgroundColor: '#000a', color: '#fff', paddingHorizontal: 8, paddingVertical: 2, borderRadius: 10, fontSize: 12 }}>{page + 1}/{post.images.length}</Text> : null}
        </View>
      )}
      {post.video ? <View style={{ paddingHorizontal: 16 - 4 }}><VideoBlock uri={post.video} poster={post.poster} /></View> : null}
      {post.music ? <View style={{ paddingHorizontal: 12, paddingTop: 8 }}><MusicChip music={post.music} id={`post-${post.id}`} /></View> : null}
      {post.tagged.length ? (
        <Row style={{ paddingHorizontal: 12, paddingTop: 8, flexWrap: 'wrap' }}>
          <Ionicons name="pricetag-outline" size={14} color={colors.muted} />
          {post.tagged.map((id) => <Pressable key={id} onPress={() => router.push(`/profile/${id}`)}><Text style={{ color: colors.primary, fontWeight: '600', fontSize: 13 }}>{getUser(id).name}</Text></Pressable>)}
        </Row>
      ) : null}
      {post.poll && post.pollCounts ? (
        <View style={{ padding: 12, gap: 8 }}>
          <Text style={{ fontWeight: '700', color: colors.text }}>{post.poll.q}</Text>
          {post.poll.options.map((o, i) => {
            const n = post.pollCounts![i] || 0; const pct = totalPoll ? Math.round((n / totalPoll) * 100) : 0; const voted = post.myVote != null;
            return (
              <Pressable key={i} disabled={voted} onPress={() => vote(i)} style={{ borderWidth: 1, borderColor: post.myVote === i ? colors.primary : colors.border, borderRadius: radius.md, overflow: 'hidden', padding: 10 }}>
                {voted ? <View style={{ position: 'absolute', left: 0, top: 0, bottom: 0, width: `${pct}%`, backgroundColor: colors.primarySoft }} /> : null}
                <Row style={{ justifyContent: 'space-between' }}><Text style={{ color: colors.text }}>{o}</Text>{voted ? <Text style={{ color: colors.muted }}>%{pct}</Text> : null}</Row>
              </Pressable>
            );
          })}
          <Text style={{ color: colors.muted, fontSize: 12 }}>{totalPoll} oy</Text>
        </View>
      ) : null}
      {post.projectId ? <Pressable onPress={() => router.push(`/project/${post.projectId}`)} style={{ margin: 12, marginTop: 0, padding: 10, backgroundColor: colors.surface2, borderRadius: radius.md }}><Text style={{ color: colors.primary, fontWeight: '700' }}>Paylaşılan projeyi aç →</Text></Pressable> : null}
      {picker ? (
        <Row style={{ paddingHorizontal: 12, paddingBottom: 6, justifyContent: 'space-around' }}>
          {REACTIONS.map((r) => <Pressable key={r.id} onPress={() => react(r.id)} hitSlop={6}><Text style={{ fontSize: 28 }}>{r.emoji}</Text></Pressable>)}
        </Row>
      ) : null}
      <Row style={{ padding: 12, paddingTop: 6, gap: 18 }}>
        <Pressable onPress={() => react(post.myReaction || 'like')} onLongPress={() => setPicker((v) => !v)} accessibilityLabel="Beğen (uzun bas: tepkiler)" style={{ flexDirection: 'row', gap: 5, alignItems: 'center' }}>
          {emoji ? <Text style={{ fontSize: 20 }}>{emoji}</Text> : <Ionicons name="heart-outline" size={23} color={colors.textSoft} />}
          {!post.hideLikes || mine ? <Text style={{ color: colors.textSoft, fontWeight: '600' }} onPress={post.likes > 0 ? () => setReactors(true) : undefined}>{post.likes}</Text> : null}
        </Pressable>
        <Pressable onPress={() => router.push(`/post/${post.id}`)} accessibilityLabel="Yorumlar" style={{ flexDirection: 'row', gap: 5, alignItems: 'center' }}>
          <Ionicons name="chatbubble-outline" size={21} color={colors.textSoft} />
          <Text style={{ color: colors.textSoft, fontWeight: '600' }}>{post.commentsOff ? '—' : post.commentCount}</Text>
        </Pressable>
        <View style={{ flex: 1 }} />
        <Pressable onPress={save} accessibilityLabel="Kaydet"><Ionicons name={post.saved ? 'bookmark' : 'bookmark-outline'} size={22} color={post.saved ? colors.primary : colors.textSoft} /></Pressable>
      </Row>
      <ActionSheet visible={menuOpen} title="Gönderi" actions={actions} onClose={() => setMenuOpen(false)} />
      <ActionSheet visible={reporting} title="Şikâyet nedeni" onClose={() => setReporting(false)} actions={REPORT_REASONS.map(([k, label]) => ({ key: k, label, icon: 'flag-outline', onPress: () => doReport(label) }))} />
      <PeoplePicker visible={people === 'send'} title="Kişiye gönder" single exclude={[user.id]} onClose={() => setPeople(null)} onDone={(ids) => sendTo(ids)} />
      <ReactorsModal postId={post.id} visible={reactors} onClose={() => setReactors(false)} />
    </Card>
  );
}
