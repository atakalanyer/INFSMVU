import React, { useCallback, useEffect, useState } from 'react';
import { FlatList } from 'react-native';

import { Stack, useLocalSearchParams } from 'expo-router';
import { EmptyState, ErrorBanner, Loading } from '../../src/components/ui';
import PostCard from '../../src/components/PostCard';
import { useAuth } from '../../src/context/AuthContext';
import { PostView, fetchByTag } from '../../src/lib/social';

export default function Tag() {
  const { tag } = useLocalSearchParams<{ tag: string }>();
  const t = decodeURIComponent(String(tag));
  const { user, cacheProfiles } = useAuth();
  const [posts, setPosts] = useState<PostView[]>([]);
  const [more, setMore] = useState(false);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const load = useCallback(async (isMore = false) => {
    if (!user) return;
    try {
      const r = await fetchByTag(user.id, t, isMore ? posts.length : 0);
      cacheProfiles(r.profiles);
      setPosts((p) => (isMore ? [...p, ...r.posts] : r.posts)); setMore(r.more);
    } catch (e: any) { setError(e.message); }
    setLoading(false);
  }, [user, t, posts.length, cacheProfiles]);
  useEffect(() => { load(); /* eslint-disable-next-line */ }, [t]);
  if (loading) return <Loading />;
  return (
    <FlatList data={posts} keyExtractor={(p) => p.id} contentContainerStyle={{ padding: 16, gap: 14 }} ListHeaderComponent={<><Stack.Screen options={{ title: `#${t}` }} /><ErrorBanner message={error} onRetry={() => load()} /></>}
      renderItem={({ item }) => <PostCard post={item} onChange={(n) => setPosts((a) => a.map((x) => (x.id === n.id ? n : x)))} onRemoved={(id) => setPosts((a) => a.filter((x) => x.id !== id))} />}
      onEndReached={() => more && load(true)} ListEmptyComponent={<EmptyState title="Bu etiketle gönderi yok" />} />
  );
}
