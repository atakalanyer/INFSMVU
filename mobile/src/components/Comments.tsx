import React, { useState } from 'react';
import { Pressable, View } from 'react-native';
import { Alert } from '../lib/alert';
import { Text } from './T';
import { Avatar, Button, Field, Row } from './ui';
import { colors } from '../theme';
import { useAuth } from '../context/AuthContext';
import { timeAgo } from '../lib/mappers';

export type CItem = { id: string; userId: string; text: string; createdAt: string; parentId?: string | null; likes?: number; liked?: boolean };

/** Shared comment list + composer used for posts (threaded, likes) and projects (flat). */
export default function Comments({ items, canDelete, onAdd, onDelete, onLike, disabled, ownerId }: {
  items: CItem[]; canDelete?: (c: CItem) => boolean; onAdd: (text: string, parentId: string | null) => Promise<void>;
  onDelete: (c: CItem) => Promise<void>; onLike?: (c: CItem) => void; disabled?: boolean; ownerId?: string;
}) {
  const { getUser } = useAuth();
  const [text, setText] = useState('');
  const [reply, setReply] = useState<CItem | null>(null);
  const [busy, setBusy] = useState(false);
  const send = async () => {
    if (!text.trim()) return;
    setBusy(true);
    try { await onAdd(text, reply?.id ?? null); setText(''); setReply(null); } catch (e: any) { Alert.alert('Hata', e.message); }
    setBusy(false);
  };
  const roots = items.filter((c) => !c.parentId);
  const render = (c: CItem, depth: number) => {
    const u = getUser(c.userId);
    return (
      <View key={c.id} style={{ marginLeft: depth * 28, gap: 4 }}>
        <Row style={{ alignItems: 'flex-start' }}>
          <Avatar uri={u.avatar} name={u.name} size={30} />
          <View style={{ flex: 1, backgroundColor: colors.surface2, borderRadius: 12, padding: 10 }}>
            <Text style={{ fontWeight: '700', color: colors.text, fontSize: 13 }}>{u.name} <Text style={{ color: colors.muted, fontWeight: '400' }}>· {timeAgo(c.createdAt)}</Text></Text>
            <Text style={{ color: colors.text, marginTop: 2 }}>{c.text}</Text>
            <Row style={{ gap: 16, marginTop: 6 }}>
              {onLike ? <Pressable onPress={() => onLike(c)}><Text style={{ color: c.liked ? colors.like : colors.muted, fontSize: 12, fontWeight: '600' }}>{c.liked ? '♥' : '♡'} {c.likes || 0}</Text></Pressable> : null}
              {depth === 0 && onLike ? <Pressable onPress={() => setReply(c)}><Text style={{ color: colors.muted, fontSize: 12, fontWeight: '600' }}>Yanıtla</Text></Pressable> : null}
              {canDelete?.(c) ? <Pressable onPress={() => Alert.alert('Yorum silinsin mi?', undefined, [{ text: 'Vazgeç', style: 'cancel' }, { text: 'Sil', style: 'destructive', onPress: () => onDelete(c).catch((e) => Alert.alert('Hata', e.message)) }])}><Text style={{ color: colors.danger, fontSize: 12, fontWeight: '600' }}>Sil</Text></Pressable> : null}
            </Row>
          </View>
        </Row>
        {items.filter((r) => r.parentId === c.id).map((r) => render(r, 1))}
      </View>
    );
  };
  return (
    <View style={{ gap: 10 }}>
      {roots.length === 0 ? <Text style={{ color: colors.muted, textAlign: 'center', padding: 12 }}>Henüz yorum yok.</Text> : roots.map((c) => render(c, 0))}
      {disabled ? <Text style={{ color: colors.muted, textAlign: 'center' }}>Bu gönderide yorumlar kapalı.</Text> : (
        <View style={{ gap: 8 }}>
          {reply ? <Pressable onPress={() => setReply(null)}><Text style={{ color: colors.primary }}>{getUser(reply.userId).name} kişisine yanıt · iptal için dokun</Text></Pressable> : null}
          <Field placeholder="Yorum yaz…" value={text} onChangeText={setText} multiline maxLength={1000} />
          <Button title="Gönder" onPress={send} loading={busy} disabled={!text.trim()} />
        </View>
      )}
    </View>
  );
}
