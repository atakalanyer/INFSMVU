import React, { useState } from 'react';
import { Pressable, View } from 'react-native';
import { Alert } from '../lib/alert';
import { Text } from './T';
import { useRouter } from 'expo-router';
import { Avatar, Button, Row } from './ui';
import { colors } from '../theme';
import { ROLE_LABELS } from '../lib/constants';
import { setFollow } from '../lib/people';
import { useAuth } from '../context/AuthContext';

export default function PersonRow({ id, name, avatar, subtitle, role, iFollow, showFollow = true }: { id: string; name: string; avatar: string; subtitle?: string; role?: string; iFollow?: boolean; showFollow?: boolean }) {
  const router = useRouter();
  const { user } = useAuth();
  const [following, setFollowing] = useState(!!iFollow);
  const [busy, setBusy] = useState(false);
  const toggle = async () => {
    if (!user) return;
    setBusy(true);
    try { await setFollow(user.id, id, !following); setFollowing(!following); } catch (e: any) { Alert.alert('Hata', e.message); }
    setBusy(false);
  };
  return (
    <Pressable onPress={() => router.push(`/profile/${id}`)}>
      <Row style={{ paddingVertical: 8 }}>
        <Avatar uri={avatar} name={name} size={46} />
        <View style={{ flex: 1 }}>
          <Text style={{ fontWeight: '700', color: colors.text }}>{name}</Text>
          <Text style={{ color: colors.muted, fontSize: 12 }} numberOfLines={1}>{[role === 'club_rep' ? ROLE_LABELS.club_rep : '', subtitle].filter(Boolean).join(' · ')}</Text>
        </View>
        {showFollow && user && user.id !== id ? <Button small variant={following ? 'secondary' : 'primary'} title={following ? 'Takipte' : 'Takip et'} onPress={toggle} loading={busy} /> : null}
      </Row>
    </Pressable>
  );
}
