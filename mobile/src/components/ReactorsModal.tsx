import React, { useEffect, useState } from 'react';
import { ActivityIndicator, FlatList, Modal, Pressable, View } from 'react-native';
import { useRouter } from 'expo-router';
import { SafeAreaView } from 'react-native-safe-area-context';
import { Text } from './T';
import { Avatar, ErrorBanner } from './ui';
import { colors } from '../theme';
import { REACTIONS } from '../lib/constants';
import { fetchReactors } from '../lib/social';
import { useAuth } from '../context/AuthContext';

/** Who reacted to a post, with the reaction each person chose (post_reactors RPC). */
export function ReactorsModal({ postId, visible, onClose }: { postId: string; visible: boolean; onClose: () => void }) {
  const { getUser, cacheProfiles } = useAuth();
  const router = useRouter();
  const [rows, setRows] = useState<{ userId: string; kind: string }[] | null>(null);
  const [err, setErr] = useState('');
  useEffect(() => {
    if (!visible) return;
    setRows(null); setErr('');
    fetchReactors(postId).then((r) => { cacheProfiles(r.profiles); setRows(r.rows); }).catch((e) => setErr(e.message));
  }, [visible, postId]); // eslint-disable-line react-hooks/exhaustive-deps
  return (
    <Modal visible={visible} animationType="slide" onRequestClose={onClose}>
      <SafeAreaView style={{ flex: 1, backgroundColor: colors.bg }}>
        <View style={{ flexDirection: 'row', padding: 14, borderBottomWidth: 1, borderColor: colors.border }}>
          <Text style={{ flex: 1, fontSize: 17, fontWeight: '800', color: colors.heading }}>Tepkiler</Text>
          <Pressable onPress={onClose} hitSlop={10}><Text style={{ color: colors.primary, fontWeight: '700' }}>Kapat</Text></Pressable>
        </View>
        <ErrorBanner message={err} />
        {rows === null && !err ? <ActivityIndicator style={{ margin: 20 }} color={colors.primary} /> : null}
        <FlatList data={rows || []} keyExtractor={(r) => r.userId} contentContainerStyle={{ padding: 12, gap: 8 }}
          ListEmptyComponent={rows ? <Text style={{ color: colors.muted, textAlign: 'center', padding: 20 }}>Henüz tepki yok.</Text> : undefined}
          renderItem={({ item }) => {
            const u = getUser(item.userId); const e = REACTIONS.find((r) => r.id === item.kind)?.emoji || '👍';
            return <Pressable onPress={() => { onClose(); router.push(`/profile/${item.userId}`); }} style={{ flexDirection: 'row', alignItems: 'center', gap: 10 }}><Avatar uri={u.avatar} name={u.name} size={40} /><Text style={{ flex: 1, color: colors.text, fontWeight: '600' }}>{u.name}</Text><Text style={{ fontSize: 22 }}>{e}</Text></Pressable>;
          }} />
      </SafeAreaView>
    </Modal>
  );
}
