import React, { useCallback, useEffect, useState } from 'react';
import { FlatList, Pressable, RefreshControl, View } from 'react-native';
import { Text } from '../../src/components/T';
import { useFocusEffect, useRouter } from 'expo-router';
import { Avatar, EmptyState, ErrorBanner, Field, Loading, Row } from '../../src/components/ui';
import { colors } from '../../src/theme';
import { InboxItem, fetchInbox } from '../../src/lib/messages';
import { timeAgo } from '../../src/lib/mappers';
import { useBadges } from '../../src/context/BadgeContext';
import { useAuth } from '../../src/context/AuthContext';
import { Person, searchPeople } from '../../src/lib/people';
import { openConversation } from '../../src/lib/messages';
import { isTyping, useConvLive } from '../../src/lib/convLive';
import { fetchSeen, isOnline } from '../../src/lib/presence';
import { t } from '../../src/i18n';

export default function Messages() {
  const router = useRouter();
  const { user } = useAuth();
  const { reloadMessages } = useBadges();
  const [list, setList] = useState<InboxItem[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [q, setQ] = useState('');
  const [found, setFound] = useState<Person[]>([]);
  const [seen, setSeen] = useState<Record<string, string>>({});
  useConvLive(list.map((c) => c.id));
  const otherIds = list.map((c) => c.otherId).join(',');
  useEffect(() => { if (otherIds) fetchSeen(otherIds.split(',')).then(setSeen).catch(() => {}); }, [otherIds]);

  const load = useCallback(async () => {
    setError('');
    try { const r = await fetchInbox(); setList(r.list); reloadMessages(); } catch (e: any) { setError(e.message); }
    setLoading(false);
  }, [reloadMessages]);
  useFocusEffect(useCallback(() => { load(); }, [load]));
  useEffect(() => {
    if (!q.trim()) { setFound([]); return; }
    const t = setTimeout(() => searchPeople(q, 10).then(setFound).catch(() => setFound([])), 300);
    return () => clearTimeout(t);
  }, [q]);

  const start = async (id: string) => { try { router.push(`/chat/${await openConversation(id)}`); setQ(''); } catch (e: any) { setError(e.message); } };
  if (loading) return <Loading />;
  const head = (
    <View style={{ gap: 8, paddingBottom: 8 }}>
      <Field placeholder="Yeni sohbet için kişi ara…" value={q} onChangeText={setQ} />
      {found.filter((p) => p.id !== user?.id).map((p) => (
        <Pressable key={p.id} onPress={() => start(p.id)}><Row style={{ paddingVertical: 6 }}><Avatar uri={p.avatar} name={p.name} size={36} /><Text style={{ fontWeight: '600', color: colors.text }}>{p.name}</Text></Row></Pressable>
      ))}
      <ErrorBanner message={error} onRetry={load} />
    </View>
  );
  return (
    <FlatList data={list} keyExtractor={(c) => c.id} contentContainerStyle={{ padding: 16 }} ListHeaderComponent={head} keyboardShouldPersistTaps="handled"
      refreshControl={<RefreshControl refreshing={false} onRefresh={load} tintColor={colors.primary} />}
      renderItem={({ item: c }) => (
        <Pressable onPress={() => router.push(`/chat/${c.id}`)}>
          <Row style={{ paddingVertical: 10 }}>
            <View><Avatar uri={c.otherAvatar} name={c.otherName} size={50} />{isOnline(seen[c.otherId]) ? <View accessibilityLabel={t('Çevrimiçi')} style={{ position: 'absolute', right: 0, bottom: 0, width: 14, height: 14, borderRadius: 7, backgroundColor: colors.success, borderWidth: 2, borderColor: colors.bg }} /> : null}</View>
            <View style={{ flex: 1 }}>
              <Row style={{ justifyContent: 'space-between' }}><Text style={{ fontWeight: c.unread ? '800' : '600', color: colors.text }}>{c.otherName}</Text><Text style={{ color: colors.muted, fontSize: 12 }}>{timeAgo(c.lastAt)}</Text></Row>
              {isTyping(c.id) ? <Text style={{ color: colors.primary, fontWeight: '700' }}>{t('yazıyor')}…</Text> : <Text numberOfLines={1} style={{ color: c.unread ? colors.text : colors.muted, fontWeight: c.unread ? '700' : '400' }}>{c.lastSenderId === user?.id ? 'Sen: ' : ''}{c.preview}</Text>}
            </View>
            {c.unread > 0 ? <View style={{ backgroundColor: colors.primary, borderRadius: 10, minWidth: 20, alignItems: 'center', paddingHorizontal: 5 }}><Text style={{ color: '#fff', fontWeight: '700', fontSize: 12 }}>{c.unread}</Text></View> : null}
          </Row>
        </Pressable>
      )}
      ListEmptyComponent={<EmptyState title="Henüz mesaj yok" text="Bir kişinin profilinden ya da yukarıdaki aramadan sohbet başlat." />} />
  );
}
