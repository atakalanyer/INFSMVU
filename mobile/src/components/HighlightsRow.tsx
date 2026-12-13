import React, { useCallback, useState } from 'react';
import { Pressable, ScrollView, View } from 'react-native';
import { Image } from 'expo-image';
import { Ionicons } from '@expo/vector-icons';
import { useFocusEffect, useRouter } from 'expo-router';
import { Text } from './T';
import { t } from '../i18n';
import { colors } from '../theme';
import { Highlight, fetchHighlights } from '../lib/stories';

/** Profile "Öne çıkanlar" row (story_highlights): tap to watch; owner can add new and edit. Hidden when empty for visitors. */
export function HighlightsRow({ ownerId, me }: { ownerId: string; me: string }) {
  const router = useRouter();
  const [list, setList] = useState<Highlight[]>([]);
  const mine = ownerId === me;
  useFocusEffect(useCallback(() => { let on = true; fetchHighlights(ownerId, me).then((l) => { if (on) setList(l); }).catch(() => {}); return () => { on = false; }; }, [ownerId, me]));
  if (!list.length && !mine) return null;
  return (
    <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={{ gap: 14, paddingVertical: 4 }}>
      {mine ? (
        <Pressable onPress={() => router.push('/highlight/edit')} style={{ alignItems: 'center', width: 68 }} accessibilityLabel="Yeni öne çıkan">
          <View style={{ width: 62, height: 62, borderRadius: 31, borderWidth: 1.5, borderColor: colors.borderStrong, borderStyle: 'dashed', alignItems: 'center', justifyContent: 'center' }}><Ionicons name="add" size={26} color={colors.primary} /></View>
          <Text style={{ color: colors.textSoft, fontSize: 11, marginTop: 4 }}>Yeni</Text>
        </Pressable>
      ) : null}
      {list.map((h) => {
        const src = h.cover ? (h.cover.type === 'video' ? h.cover.poster : h.cover.src) : '';
        return (
          <Pressable key={h.id} style={{ alignItems: 'center', width: 68 }}
            onPress={() => (h.stories.length ? router.push(`/story/${h.stories[0].id}?hl=${h.id}&owner=${h.ownerId}`) : router.push(`/highlight/edit?id=${h.id}`))}
            onLongPress={mine ? () => router.push(`/highlight/edit?id=${h.id}`) : undefined} accessibilityLabel={h.title}>
            <View style={{ width: 62, height: 62, borderRadius: 31, borderWidth: 2, borderColor: colors.primary, padding: 2, overflow: 'hidden' }}>
              {src ? <Image source={{ uri: src }} style={{ flex: 1, borderRadius: 29 }} contentFit="cover" /> : <View style={{ flex: 1, borderRadius: 29, backgroundColor: colors.surface2, alignItems: 'center', justifyContent: 'center' }}><Ionicons name={h.cover?.type === 'video' ? 'videocam' : 'image'} size={20} color={colors.muted} /></View>}
            </View>
            <Text numberOfLines={1} style={{ color: colors.textSoft, fontSize: 11, marginTop: 4 }}>{h.title}</Text>
            {mine ? <Pressable onPress={() => router.push(`/highlight/edit?id=${h.id}`)} hitSlop={8} accessibilityRole="button" accessibilityLabel={`${t('Düzenle')}: ${h.title}`} style={{ position: 'absolute', top: 0, right: 0, width: 22, height: 22, borderRadius: 11, backgroundColor: colors.surface, borderWidth: 1, borderColor: colors.border, alignItems: 'center', justifyContent: 'center' }}><Ionicons name="pencil" size={11} color={colors.textSoft} /></Pressable> : null}
          </Pressable>
        );
      })}
    </ScrollView>
  );
}
