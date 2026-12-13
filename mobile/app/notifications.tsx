import React from 'react';
import { FlatList, Pressable, RefreshControl, View } from 'react-native';
import { Text } from '../src/components/T';
import { Stack, useRouter } from 'expo-router';
import { Ionicons } from '@expo/vector-icons';
import { Avatar, EmptyState, Row } from '../src/components/ui';
import { colors } from '../src/theme';
import { useBadges } from '../src/context/BadgeContext';
import { mapLink } from '../src/lib/misc';
import { timeAgo } from '../src/lib/mappers';

export default function Notifications() {
  const router = useRouter();
  const { notifs, markRead, markAll, reload, unreadNotifs } = useBadges();
  return (
    <FlatList data={notifs} keyExtractor={(n) => n.id} refreshControl={<RefreshControl refreshing={false} onRefresh={reload} tintColor={colors.primary} />}
      ListHeaderComponent={<>
        <Stack.Screen options={{ headerRight: () => <Pressable onPress={() => router.push('/settings')} style={{ marginRight: 8 }}><Ionicons name="settings-outline" size={22} color="#fff" /></Pressable> }} />
        {unreadNotifs > 0 ? <Pressable onPress={markAll} style={{ padding: 14, alignItems: 'flex-end' }}><Text style={{ color: colors.primary, fontWeight: '700' }}>Tümünü okundu işaretle</Text></Pressable> : null}
      </>}
      renderItem={({ item: n }) => (
        <Pressable onPress={() => { markRead(n.id); const to = mapLink(n.link); if (to) router.push(to as any); }} style={{ backgroundColor: n.read_at ? 'transparent' : colors.primaryFaint, paddingHorizontal: 16, paddingVertical: 12, borderBottomWidth: 1, borderColor: colors.border }}>
          <Row style={{ alignItems: 'flex-start' }}>
            <View style={{ width: 8, height: 8, borderRadius: 4, marginTop: 7, backgroundColor: n.read_at ? 'transparent' : colors.primary }} />
            <View style={{ flex: 1 }}>
              <Text style={{ color: colors.text, fontWeight: n.read_at ? '500' : '700' }}>{n.title}</Text>
              {n.body ? <Text style={{ color: colors.textSoft }} numberOfLines={2}>{n.body}</Text> : null}
              <Text style={{ color: colors.muted, fontSize: 12, marginTop: 2 }}>{timeAgo(n.created_at)}</Text>
            </View>
          </Row>
        </Pressable>
      )}
      ListEmptyComponent={<EmptyState title="Bildirim yok" text="Yeni etkileşimler burada görünür." />} />
  );
}
