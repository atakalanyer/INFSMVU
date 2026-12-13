import React, { useCallback, useEffect, useRef, useState } from 'react';
import { FlatList, KeyboardAvoidingView, Linking, Modal, Platform, Pressable, View } from 'react-native';
import { Alert } from '../../src/lib/alert';
import { Text } from '../../src/components/T';
import { Image } from 'expo-image';
import { Stack, useLocalSearchParams, useRouter } from 'expo-router';
import { ActionSheet, SheetAction } from '../../src/components/ActionSheet';
import { SafeAreaView } from 'react-native-safe-area-context';
import { Ionicons } from '@expo/vector-icons';
import * as DocumentPicker from 'expo-document-picker';
import { Field, Loading, ErrorBanner, Row } from '../../src/components/ui';
import { colors } from '../../src/theme';
import { Msg, QUICK_REACTIONS, ReactionMap, attachmentUrl, blockUser, fetchInbox, fetchMessages, fetchReactions, loadBlocked, markRead, reportUser, sendMessage, setReaction, subscribeConversation, subscribeReactions, unblockUser, unsend } from '../../src/lib/messages';
import { t } from '../../src/i18n';
import { useAuth } from '../../src/context/AuthContext';
import { useBadges } from '../../src/context/BadgeContext';
import { pickImages, resizeJpeg } from '../../src/lib/upload';
import { timeAgo } from '../../src/lib/mappers';
import * as Clipboard from 'expo-clipboard';
import { isHere, isTyping, sendTyping, useConvLive } from '../../src/lib/convLive';
import { dayLabel, emojiOnlyCount, fetchSeen, isOnline, lastSeenText } from '../../src/lib/presence';
import { EMOJI_GROUPS } from '../../src/lib/emojiData';

function Attachment({ m }: { m: Msg }) {
  const [url, setUrl] = useState('');
  useEffect(() => { if (m.attachment) attachmentUrl(m.attachment.path).then(setUrl); }, [m.attachment]);
  if (!m.attachment || !url) return null;
  if (m.attachment.type.startsWith('image/')) return <Image source={{ uri: url }} style={{ width: 200, height: 200, borderRadius: 10, marginBottom: 4 }} contentFit="cover" />;
  return <Pressable onPress={() => Linking.openURL(url)}><Text style={{ color: colors.primary, textDecorationLine: 'underline' }}>📎 {m.attachment.name}</Text></Pressable>;
}

export default function Chat() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const conv = String(id);
  const { user, getUser } = useAuth();
  const { reloadMessages } = useBadges();
  const [msgs, setMsgs] = useState<Msg[]>([]);
  const [more, setMore] = useState(false);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [text, setText] = useState('');
  const [sending, setSending] = useState(false);
  const [title, setTitle] = useState('Sohbet');
  const list = useRef<FlatList>(null);
  const router = useRouter();
  const [otherId, setOtherId] = useState('');
  const [blocked, setBlocked] = useState(false);
  const [reactions, setReactions] = useState<ReactionMap>({});
  const [replyTo, setReplyTo] = useState<Msg | null>(null);
  const [sheet, setSheet] = useState<Msg | null>(null);
  const [menu, setMenu] = useState(false);
  const [reportOpen, setReportOpen] = useState(false);
  const [emojiOpen, setEmojiOpen] = useState(false);
  const [emojiGroup, setEmojiGroup] = useState('sik');
  const [seenAt, setSeenAt] = useState('');
  const [notice, setNotice] = useState('');
  const typingAt = useRef(0);
  const stopTimer = useRef<any>(null);
  useConvLive([conv], { track: true });
  const peerTyping = isTyping(conv);
  const peerHere = isHere(conv);
  useEffect(() => {
    if (!otherId) return undefined;
    const load = () => fetchSeen([otherId]).then((m) => setSeenAt(m[otherId] || '')).catch(() => {});
    load();
    const iv = setInterval(load, 60000);
    return () => clearInterval(iv);
  }, [otherId]);
  useEffect(() => () => { clearTimeout(stopTimer.current); sendTyping(conv, false); }, [conv]);
  const onType = (v: string) => {
    setText(v);
    const now = Date.now();
    if (v.trim() && now - typingAt.current > 2500) { typingAt.current = now; sendTyping(conv, true); }
    clearTimeout(stopTimer.current);
    stopTimer.current = setTimeout(() => { typingAt.current = 0; sendTyping(conv, false); }, 3000);
  };
  const status = peerTyping ? t('yazıyor…') : peerHere ? t('Şu an sohbette') : seenAt ? lastSeenText(seenAt) : '';
  const online = peerHere || isOnline(seenAt);

  const read = useCallback(() => { markRead(conv).then(() => reloadMessages()); }, [conv, reloadMessages]);
  useEffect(() => {
    let off = () => {};
    (async () => {
      try {
        const [r, inbox] = await Promise.all([fetchMessages(conv), fetchInbox()]);
        setMsgs(r.list); setMore(r.more);
        const me = inbox.list.find((c) => c.id === conv);
        if (me) { setTitle(me.otherName); setOtherId(me.otherId); if (user) loadBlocked().then((b) => setBlocked(b.includes(me.otherId))).catch(() => {}); }
        fetchReactions(r.list.map((m) => m.id)).then(setReactions).catch(() => {});
        read();
      } catch (e: any) { setError(e.message); }
      setLoading(false);
      const offRx = subscribeReactions((mid, uid, emoji) => setReactions((p) => { const cur = { ...(p[mid] || {}) }; if (emoji) cur[uid] = emoji; else delete cur[uid]; return { ...p, [mid]: cur }; }));
      const offMsg = subscribeConversation(conv, (m) => { setMsgs((p) => (p.some((x) => x.id === m.id) ? p : [...p, m])); if (m.senderId !== user?.id) read(); }, (m) => setMsgs((p) => p.map((x) => (x.id === m.id ? m : x))));
      off = () => { offRx(); offMsg(); };
    })();
    return () => off();
    // eslint-disable-next-line
  }, [conv]);

  const send = async (file?: { uri: string; name: string; type: string; size?: number }) => {
    if (!user || (!text.trim() && !file)) return;
    setSending(true); setError('');
    try {
      const m = await sendMessage(conv, user.id, text, file, replyTo ? Number(replyTo.id) : null);
      setMsgs((p) => (p.some((x) => x.id === m.id) ? p : [...p, m]));
      setText(''); setReplyTo(null);
      clearTimeout(stopTimer.current); typingAt.current = 0; sendTyping(conv, false);
    } catch (e: any) { setError(e.message); }
    setSending(false);
  };
  const attach = () => Alert.alert('Ekle', undefined, [
    { text: 'Fotoğraf', onPress: async () => {
      try {
        const [p] = await pickImages(false);
        if (!p) return;
        // HEIC/large photos: re-encode as JPEG (<5 MB bucket limit), like the web app does before upload.
        const out = await resizeJpeg(p, 1600, 0.82);
        await send({ uri: out.uri, name: `foto-${Date.now()}.jpg`, type: 'image/jpeg', size: undefined });
      } catch (e: any) { setError(e.message); }
    } },
    { text: 'PDF', onPress: async () => {
      try {
        const r = await DocumentPicker.getDocumentAsync({ type: 'application/pdf', copyToCacheDirectory: true });
        if (!r.canceled && (r.assets[0].size ?? 0) > 5 * 1024 * 1024) { setError(t('Dosya en fazla 5 MB olabilir.')); return; }
        if (!r.canceled) await send({ uri: r.assets[0].uri, name: r.assets[0].name, type: 'application/pdf', size: r.assets[0].size });
      } catch (e: any) { setError(e.message); }
    } },
    { text: 'Vazgeç', style: 'cancel' },
  ]);
  const react = async (m: Msg, emoji: string) => {
    if (!user) return;
    const mid = String(m.id);
    const mine = reactions[mid]?.[user.id];
    const next = mine === emoji ? null : emoji;
    setReactions((p) => { const cur = { ...(p[mid] || {}) }; if (next) cur[user.id] = next; else delete cur[user.id]; return { ...p, [mid]: cur }; });
    try { await setReaction(m.id, user.id, next); } catch (e: any) {
      setReactions((p) => { const cur = { ...(p[mid] || {}) }; if (mine) cur[user.id] = mine; else delete cur[user.id]; return { ...p, [mid]: cur }; });
      setError(e.message);
    }
  };
  const doUnsend = async (m: Msg) => { try { await unsend(m.id); setMsgs((p) => p.map((x) => (x.id === m.id ? { ...x, body: t('Bu mesaj geri alındı'), deletedAt: new Date().toISOString(), attachment: null } : x))); } catch (e: any) { setError(e.message); } };
  const sheetActions = (m: Msg | null): SheetAction[] => !m || m.deletedAt ? [] : [
    { key: 'reply', label: t('Yanıtla'), icon: 'arrow-undo-outline', onPress: () => setReplyTo(m) },
    { key: 'copy', label: t('Kopyala'), icon: 'copy-outline', hidden: !m.body || (!!m.attachment && /^(📷|📎)/.test(m.body)), onPress: async () => { try { await Clipboard.setStringAsync(m.body); setNotice(t('Metin kopyalandı')); setTimeout(() => setNotice(''), 1500); } catch { /* ignore */ } } },
    { key: 'unsend', label: t('Herkesten geri al'), icon: 'trash-outline', danger: true, hidden: m.senderId !== user?.id, onPress: () => Alert.alert('Mesaj geri alınsın mı?', undefined, [{ text: 'Vazgeç', style: 'cancel' }, { text: 'Herkesten geri al', style: 'destructive', onPress: () => doUnsend(m) }]) },
  ];
  const toggleBlock = async () => {
    if (!user || !otherId) return;
    try { if (blocked) { await unblockUser(user.id, otherId); setBlocked(false); } else { await blockUser(user.id, otherId); setBlocked(true); } } catch (e: any) { setError(e.message); }
  };
  const REASONS = ['Taciz veya zorbalık', 'Spam / dolandırıcılık', 'Uygunsuz içerik', 'Sahte hesap', 'Diğer'];
  const menuActions: SheetAction[] = [
    { key: 'profile', label: t('Profili gör'), icon: 'person-outline', hidden: !otherId, onPress: () => router.push(`/profile/${otherId}`) },
    { key: 'block', label: t(blocked ? 'Engeli kaldır' : 'Engelle'), icon: 'ban-outline', hidden: !otherId, onPress: () => (blocked ? toggleBlock() : Alert.alert(t('{ad} engellensin mi?', { ad: title }), t('Engellediğin kişi sana mesaj gönderemez.'), [{ text: 'Vazgeç', style: 'cancel' }, { text: 'Engelle', style: 'destructive', onPress: toggleBlock }])) },
    { key: 'report', label: t('Şikâyet et'), icon: 'flag-outline', danger: true, hidden: !otherId, onPress: () => setReportOpen(true) },
  ];
  const reportActions: SheetAction[] = REASONS.map((r) => ({ key: r, label: t(r), onPress: async () => { if (!user) return; try { await reportUser(user.id, otherId, r); Alert.alert('Şikâyetin yöneticilere iletildi.'); } catch (e: any) { setError(e.message); } } }));
  const older = async () => { if (!more || !msgs.length) return; try { const r = await fetchMessages(conv, msgs[0].id); setMsgs((p) => [...r.list, ...p]); setMore(r.more); } catch (e: any) { setError(e.message); } };

  if (loading) return <Loading />;
  return (
    <SafeAreaView style={{ flex: 1, backgroundColor: colors.bg }} edges={['left', 'right', 'bottom']}>
      <Stack.Screen options={{ title, headerTitle: () => (<View style={{ flexDirection: 'row', alignItems: 'center', gap: 8 }}><View><Text numberOfLines={1} style={{ fontWeight: '700', fontSize: 16, color: colors.heading }}>{title}</Text>{status ? <Text numberOfLines={1} style={{ fontSize: 11, color: peerTyping || online ? colors.success : colors.muted }}>{status}</Text> : null}</View>{online ? <View accessibilityLabel={t('Çevrimiçi')} style={{ width: 9, height: 9, borderRadius: 5, backgroundColor: colors.success }} /> : null}</View>), headerRight: () => <Pressable onPress={() => setMenu(true)} hitSlop={10} accessibilityLabel={t('Sohbet seçenekleri')}><Ionicons name="ellipsis-vertical" size={22} color={colors.heading} /></Pressable> }} />
      <ActionSheet visible={menu} title={title} actions={menuActions} onClose={() => setMenu(false)} />
      <ActionSheet visible={reportOpen} title={t('Şikâyet nedeni')} actions={reportActions} onClose={() => setReportOpen(false)} />
      <Modal visible={!!sheet} transparent animationType="fade" onRequestClose={() => setSheet(null)}>
        <Pressable style={{ flex: 1, backgroundColor: '#0008', justifyContent: 'flex-end' }} onPress={() => setSheet(null)}>
          <Pressable onPress={() => {}} style={{ backgroundColor: colors.surface, borderTopLeftRadius: 20, borderTopRightRadius: 20, padding: 12, gap: 4 }}>
            <Row style={{ justifyContent: 'space-around', paddingVertical: 8 }}>
              {QUICK_REACTIONS.map((e) => <Pressable key={e} onPress={() => { const m = sheet!; setSheet(null); react(m, e); }} style={{ padding: 6, borderRadius: 999, backgroundColor: sheet && user && reactions[String(sheet.id)]?.[user.id] === e ? colors.primarySoft : undefined }}><Text style={{ fontSize: 26 }}>{e}</Text></Pressable>)}
            </Row>
            {sheetActions(sheet).map((a) => (
              <Pressable key={a.key} onPress={() => { setSheet(null); setTimeout(a.onPress, 50); }} style={{ flexDirection: 'row', alignItems: 'center', gap: 12, padding: 14 }}>
                <Ionicons name={a.icon} size={20} color={a.danger ? colors.danger : colors.textSoft} /><Text style={{ color: a.danger ? colors.danger : colors.text, fontSize: 16 }}>{a.label}</Text>
              </Pressable>
            ))}
          </Pressable>
        </Pressable>
      </Modal>
      <KeyboardAvoidingView style={{ flex: 1 }} behavior={Platform.OS === 'ios' ? 'padding' : undefined} keyboardVerticalOffset={90}>
        <FlatList ref={list} data={msgs} keyExtractor={(m) => String(m.id)} contentContainerStyle={{ padding: 12, gap: 6 }}
          onContentSizeChange={() => list.current?.scrollToEnd({ animated: false })}
          ListHeaderComponent={more ? <Pressable onPress={older} style={{ alignItems: 'center', padding: 8 }}><Text style={{ color: colors.primary }}>Eski mesajları yükle</Text></Pressable> : undefined}
          renderItem={({ item: m, index }) => {
            const mine = m.senderId === user?.id;
            const prevMsg = index > 0 ? msgs[index - 1] : null;
            const newDay = !prevMsg || new Date(prevMsg.createdAt).toDateString() !== new Date(m.createdAt).toDateString();
            const big = !m.deletedAt && !m.attachment ? emojiOnlyCount(m.body) : 0;
            const quoted = m.replyTo ? msgs.find((x) => String(x.id) === String(m.replyTo)) : null;
            const rx = Object.values(reactions[String(m.id)] || {});
            const counts = rx.reduce<Record<string, number>>((a, e) => ({ ...a, [e]: (a[e] || 0) + 1 }), {});
            return (<>
              {newDay ? <Text style={{ alignSelf: 'center', color: colors.muted, fontSize: 12, backgroundColor: colors.surface2, borderRadius: 10, paddingHorizontal: 10, paddingVertical: 3, marginVertical: 6 }}>{dayLabel(m.createdAt)}</Text> : null}
              <Pressable onLongPress={() => { if (!m.deletedAt) setSheet(m); }} delayLongPress={250} style={{ alignSelf: mine ? 'flex-end' : 'flex-start', maxWidth: '80%', backgroundColor: mine ? colors.primary : colors.surface, borderRadius: 16, padding: 10, marginBottom: rx.length ? 10 : 0, borderWidth: mine ? 0 : 1, borderColor: colors.border }}>
                {m.replyTo ? (
                  <View style={{ borderStartWidth: 3, borderStartColor: mine ? '#ffffff90' : colors.primary, paddingStart: 8, marginBottom: 4, opacity: 0.85 }}>
                    <Text numberOfLines={2} style={{ color: mine ? '#fff' : colors.textSoft, fontSize: 12 }}>{quoted ? (quoted.deletedAt ? t('Bu mesaj geri alındı') : quoted.body) : t('Yanıtlanan mesaj')}</Text>
                  </View>
                ) : null}
                <Attachment m={m} />
                <Text style={{ color: mine ? '#fff' : colors.text, fontStyle: m.deletedAt ? 'italic' : 'normal', fontSize: big ? (big === 1 ? 44 : big === 2 ? 36 : 30) : undefined }}>{m.body}</Text>
                <Text style={{ color: mine ? '#ffffffb0' : colors.muted, fontSize: 10, alignSelf: 'flex-end', marginTop: 2 }}>{timeAgo(m.createdAt)}{mine && m.readAt ? ' ✓✓' : ''}</Text>
                {rx.length ? (
                  <Pressable onPress={() => user && reactions[String(m.id)]?.[user.id] && react(m, reactions[String(m.id)][user.id])} style={{ position: 'absolute', bottom: -12, [mine ? 'right' : 'left']: 8, flexDirection: 'row', gap: 4, backgroundColor: colors.surface, borderColor: colors.border, borderWidth: 1, borderRadius: 999, paddingHorizontal: 7, paddingVertical: 2 }}>
                    <Text style={{ fontSize: 12 }}>{Object.entries(counts).map(([e, n]) => (n > 1 ? `${e}${n}` : e)).join(' ')}</Text>
                  </Pressable>
                ) : null}
              </Pressable>
            </>);
          }}
          ListFooterComponent={peerTyping ? <View accessibilityLabel={t('{ad} yazıyor', { ad: title })} style={{ alignSelf: 'flex-start', backgroundColor: colors.surface, borderWidth: 1, borderColor: colors.border, borderRadius: 16, paddingHorizontal: 14, paddingVertical: 8, marginTop: 4 }}><Text style={{ color: colors.muted, letterSpacing: 2 }}>•••</Text></View> : undefined} />
        {notice ? <Text accessibilityRole="alert" style={{ textAlign: 'center', color: colors.muted, fontSize: 12, padding: 4 }}>{notice}</Text> : null}
        {error ? <View style={{ paddingHorizontal: 12 }}><ErrorBanner message={error} /></View> : null}
        {replyTo ? (
          <Row style={{ paddingHorizontal: 12, paddingVertical: 6, backgroundColor: colors.surface2, borderTopWidth: 1, borderColor: colors.border }}>
            <Ionicons name="arrow-undo" size={16} color={colors.primary} />
            <Text numberOfLines={1} style={{ flex: 1, color: colors.textSoft }}>{replyTo.body}</Text>
            <Pressable onPress={() => setReplyTo(null)} hitSlop={8} accessibilityLabel={t('Yanıtı iptal et')}><Ionicons name="close" size={18} color={colors.muted} /></Pressable>
          </Row>
        ) : null}
        {blocked ? <Text style={{ textAlign: 'center', color: colors.muted, padding: 8 }}>{t('Bu kişiyi engelledin.')}</Text> : null}
        <Row style={{ padding: 10, backgroundColor: colors.surface, borderTopWidth: 1, borderColor: colors.border }}>
          <Pressable onPress={() => setEmojiOpen((o) => !o)} hitSlop={8} accessibilityRole="button" accessibilityState={{ expanded: emojiOpen }} accessibilityLabel={t('Emoji seç')}><Ionicons name={emojiOpen ? 'happy' : 'happy-outline'} size={26} color={emojiOpen ? colors.primary : colors.muted} /></Pressable>
          <Pressable onPress={attach} hitSlop={8} accessibilityLabel="Dosya ekle"><Ionicons name="attach" size={26} color={colors.muted} /></Pressable>
          <View style={{ flex: 1 }}><Field placeholder="Mesaj yaz…" value={text} onChangeText={onType} multiline maxLength={2000} style={{ minHeight: 40, maxHeight: 100, paddingVertical: 8 }} /></View>
          <Pressable onPress={() => send()} disabled={sending || !text.trim()} hitSlop={8} accessibilityLabel="Gönder"><Ionicons name="send" size={26} color={text.trim() ? colors.primary : colors.borderStrong} /></Pressable>
        </Row>
        {text.length > 1800 ? <Text style={{ textAlign: 'right', color: colors.muted, fontSize: 11, paddingHorizontal: 12, backgroundColor: colors.surface }}>{2000 - text.length}</Text> : null}
        {emojiOpen ? (
          <View accessibilityLabel={t('Emoji seç')} style={{ backgroundColor: colors.surface, borderTopWidth: 1, borderColor: colors.border, padding: 8, gap: 6, maxHeight: 250 }}>
            <Row style={{ justifyContent: 'space-around' }}>{EMOJI_GROUPS.map((g) => <Pressable key={g.id} onPress={() => setEmojiGroup(g.id)} accessibilityRole="tab" accessibilityState={{ selected: emojiGroup === g.id }} accessibilityLabel={t(g.label)} style={{ padding: 6, borderRadius: 10, backgroundColor: emojiGroup === g.id ? colors.primarySoft : 'transparent' }}><Text style={{ fontSize: 20 }}>{g.icon}</Text></Pressable>)}</Row>
            <Text style={{ color: colors.muted, fontSize: 12 }}>{t((EMOJI_GROUPS.find((g) => g.id === emojiGroup) || EMOJI_GROUPS[0]).label)}</Text>
            <FlatList data={(EMOJI_GROUPS.find((g) => g.id === emojiGroup) || EMOJI_GROUPS[0]).list} numColumns={8} keyExtractor={(e, i) => `${e}${i}`} keyboardShouldPersistTaps="always"
              renderItem={({ item: e }) => <Pressable onPress={() => onType((text + e).slice(0, 2000))} accessibilityRole="button" accessibilityLabel={e} style={{ flex: 1, alignItems: 'center', padding: 6 }}><Text style={{ fontSize: 24 }}>{e}</Text></Pressable>} />
          </View>
        ) : null}
      </KeyboardAvoidingView>
    </SafeAreaView>
  );
}
