import React, { useCallback, useEffect, useState } from 'react';
import { FlatList, Pressable, View } from 'react-native';
import { useFocusEffect, useRouter } from 'expo-router';
import { Ionicons } from '@expo/vector-icons';
import { Text } from './T';
import { Avatar } from './ui';
import { colors } from '../theme';
import { useAuth } from '../context/AuthContext';
import { StoryGroup, fetchStoryGroups } from '../lib/stories';

/** Horizontal story rings above the feed. */
export default function StoriesBar() {
  const { user, getUser, cacheProfiles } = useAuth();
  const router = useRouter();
  const [groups, setGroups] = useState<StoryGroup[]>([]);
  const load = useCallback(async () => {
    if (!user) return;
    const r = await fetchStoryGroups(user.id);
    cacheProfiles(r.profiles);
    setGroups(r.groups);
  }, [user, cacheProfiles]);
  useFocusEffect(useCallback(() => { load(); }, [load]));
  useEffect(() => { const t = setInterval(load, 3 * 60 * 1000); return () => clearInterval(t); }, [load]);
  if (!user) return null;
  const mine = groups.find((g) => g.authorId === user.id);
  const others = groups.filter((g) => g.authorId !== user.id);
  return (
    <FlatList
      horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={{ gap: 14, paddingVertical: 4 }}
      data={[{ authorId: '__add' } as any, ...others]} keyExtractor={(g) => g.authorId}
      renderItem={({ item }) => {
        if (item.authorId === '__add') {
          return (
            <Pressable onPress={() => router.push(mine ? `/story/${user.id}` : '/story/new')} onLongPress={() => router.push('/story/new')} style={{ alignItems: 'center', width: 68, gap: 4 }} accessibilityRole="button" accessibilityLabel={mine ? 'Hikâyem' : 'Hikâye ekle'}>
              <View>
                <View style={{ borderWidth: 2, borderColor: mine ? colors.primary : colors.border, borderRadius: 34, padding: 2 }}><Avatar uri={user.avatar} name={user.name} size={54} /></View>
                <Pressable onPress={() => router.push('/story/new')} hitSlop={6} style={{ position: 'absolute', right: -2, bottom: -2, backgroundColor: colors.primary, borderRadius: 10, width: 20, height: 20, alignItems: 'center', justifyContent: 'center', borderWidth: 2, borderColor: colors.bg }}><Ionicons name="add" size={14} color="#fff" /></Pressable>
              </View>
              <Text style={{ fontSize: 11, color: colors.textSoft }} numberOfLines={1}>{mine ? 'Hikâyem' : 'Hikâye ekle'}</Text>
            </Pressable>
          );
        }
        const u = getUser(item.authorId);
        return (
          <Pressable onPress={() => router.push(`/story/${item.authorId}`)} style={{ alignItems: 'center', width: 68, gap: 4 }} accessibilityRole="button" accessibilityLabel={u.name}>
            <View style={{ borderWidth: 2, borderColor: item.allSeen ? colors.borderStrong : colors.primary, borderRadius: 34, padding: 2 }}><Avatar uri={u.avatar} name={u.name} size={54} /></View>
            <Text style={{ fontSize: 11, color: colors.textSoft }} numberOfLines={1}>{u.name.split(' ')[0]}</Text>
          </Pressable>
        );
      }}
    />
  );
}
