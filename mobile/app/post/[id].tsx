import React, { useCallback, useEffect, useState } from 'react';
import { useLocalSearchParams, useRouter } from 'expo-router';
import {  } from 'react-native';
import { Alert } from '../../src/lib/alert';
import { EmptyState, ErrorBanner, Loading, Screen, SectionTitle } from '../../src/components/ui';
import PostCard from '../../src/components/PostCard';
import Comments, { CItem } from '../../src/components/Comments';
import { useAuth } from '../../src/context/AuthContext';
import { Comment, PostView, addComment, deleteComment, fetchComments, fetchPost, setCommentLiked } from '../../src/lib/social';

export default function PostDetail() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const router = useRouter();
  const { user, cacheProfiles, isAdmin } = useAuth();
  const [post, setPost] = useState<PostView | null>(null);
  const [comments, setComments] = useState<Comment[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const load = useCallback(async () => {
    if (!user) return;
    setError('');
    try {
      const r = await fetchPost(user.id, String(id));
      if (r) { setPost(r.post); cacheProfiles(r.profiles); const c = await fetchComments(user.id, String(id)); setComments(c.comments); cacheProfiles(c.profiles); }
    } catch (e: any) { setError(e.message); }
    setLoading(false);
  }, [user, id, cacheProfiles]);
  useEffect(() => { load(); }, [load]);
  if (loading) return <Loading />;
  if (!post) return <EmptyState title="Gönderi bulunamadı" text={error} />;
  const items: CItem[] = comments.map((c) => ({ id: c.id, userId: c.userId, text: c.body, createdAt: c.createdAt, parentId: c.parentId, likes: c.likes, liked: c.liked }));
  return (
    <Screen onRefresh={load}>
      <PostCard post={post} detail onChange={setPost} onRemoved={() => router.back()} />
      <ErrorBanner message={error} onRetry={load} />
      <SectionTitle>Yorumlar ({post.commentCount})</SectionTitle>
      <Comments items={items} disabled={post.commentsOff}
        canDelete={(c) => c.userId === user!.id || post.ownerId === user!.id || isAdmin}
        onAdd={async (text, parentId) => { const c = await addComment(user!.id, post.id, text, parentId); setComments((p) => [...p, c]); setPost({ ...post, commentCount: post.commentCount + 1 }); }}
        onDelete={async (c) => { await deleteComment(c.id); setComments((p) => p.filter((x) => x.id !== c.id && x.parentId !== c.id)); setPost({ ...post, commentCount: Math.max(0, post.commentCount - 1) }); }}
        onLike={async (c) => {
          const was = !!c.liked;
          setComments((p) => p.map((x) => (x.id === c.id ? { ...x, liked: !was, likes: Math.max(0, x.likes + (was ? -1 : 1)) } : x)));
          try { await setCommentLiked(user!.id, c.id, !was); } catch (e: any) { Alert.alert('Hata', e.message); load(); }
        }} />
    </Screen>
  );
}
