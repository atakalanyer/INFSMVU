import React, { useEffect, useState } from 'react';
import { FlatList } from 'react-native';

import { Stack, useLocalSearchParams } from 'expo-router';
import { EmptyState, Loading } from '../../src/components/ui';
import PersonRow from '../../src/components/PersonRow';
import { User } from '../../src/lib/mappers';
import { followList, myFollowingIds } from '../../src/lib/people';
import { useAuth } from '../../src/context/AuthContext';

export default function FollowList() {
  const { id, kind } = useLocalSearchParams<{ id: string; kind?: string }>();
  const k = kind === 'following' ? 'following' : 'followers';
  const { user } = useAuth();
  const [list, setList] = useState<User[]>([]);
  const [mine, setMine] = useState<string[]>([]);
  const [loading, setLoading] = useState(true);
  useEffect(() => { Promise.all([followList(String(id), k), user ? myFollowingIds(user.id) : []]).then(([l, m]) => { setList(l); setMine(m); }).finally(() => setLoading(false)); }, [id, k, user]);
  if (loading) return <Loading />;
  return (
    <FlatList data={list} keyExtractor={(u) => u.id} contentContainerStyle={{ padding: 16 }} ListHeaderComponent={<Stack.Screen options={{ title: k === 'followers' ? 'Takipçiler' : 'Takip edilenler' }} />}
      renderItem={({ item }) => <PersonRow id={item.id} name={item.name} avatar={item.avatar} role={item.role} subtitle={item.department} iFollow={mine.includes(item.id)} />}
      ListEmptyComponent={<EmptyState title="Kimse yok" />} />
  );
}
