import React, { useEffect, useState } from 'react';
import { FlatList } from 'react-native';

import { EmptyState, ErrorBanner, Loading } from '../src/components/ui';
import PostCard from '../src/components/PostCard';
import { useAuth } from '../src/context/AuthContext';
import { PostView, fetchSaved } from '../src/lib/social';

export default function Saved() {
  const { user, cacheProfiles } = useAuth();
  const [posts, setPosts] = useState<PostView[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  useEffect(() => { if (user) fetchSaved(user.id).then((r) => { setPosts(r.posts); cacheProfiles(r.profiles); }).catch((e) => setError(e.message)).finally(() => setLoading(false)); }, [user, cacheProfiles]);
  if (loading) return <Loading />;
  return (
    <FlatList data={posts} keyExtractor={(p) => p.id} contentContainerStyle={{ padding: 16, gap: 14 }}
      ListHeaderComponent={<ErrorBanner message={error} />}
      renderItem={({ item }) => <PostCard post={item} onChange={(n) => setPosts((a) => a.map((x) => (x.id === n.id ? n : x)))} onRemoved={(id) => setPosts((a) => a.filter((x) => x.id !== id))} />}
      ListEmptyComponent={<EmptyState title="Kaydedilen gönderi yok" text="Gönderilerdeki yer imi simgesiyle kaydet." />} />
  );
}
