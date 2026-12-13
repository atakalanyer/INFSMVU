import React, { useCallback, useEffect, useState } from 'react';
import { ActivityIndicator, Pressable, TextInput, View } from 'react-native';
import { useRouter } from 'expo-router';
import { Ionicons } from '@expo/vector-icons';
import { Text } from './T';
import { Avatar } from './ui';
import { colors } from '../theme';
import { supabase } from '../lib/supabase';
import { errText } from '../lib/errors';
import { useAuth } from '../context/AuthContext';
import { localeCode, t } from '../i18n';

type TMsg = { id: number | string; project_id: string; user_id: string; body: string; created_at: string };
const PAGE = 100;

/** Project team group chat (web TeamChat): only team members/owner can read & write (enforced by RLS), realtime insert/delete, delete own messages. */
export default function TeamChat({ projectId }: { projectId: string }) {
  const router = useRouter();
  const { user, getUser } = useAuth();
  const [msgs, setMsgs] = useState<TMsg[]>([]);
  const [text, setText] = useState('');
  const [error, setError] = useState('');
  const [loading, setLoading] = useState(true);
  const [sending, setSending] = useState(false);

  const load = useCallback(async () => {
    const { data, error: err } = await supabase.from('project_chat_messages').select('*').eq('project_id', projectId).order('id', { ascending: false }).limit(PAGE);
    if (err) setError(errText(err, 'Sohbet yüklenemedi. Veritabanı güncellemesi (ek-2) yapılmış mı?'));
    else { setError(''); setMsgs(((data || []) as TMsg[]).reverse()); }
    setLoading(false);
  }, [projectId]);
  useEffect(() => {
    load();
    const ch = supabase.channel(`tchat-${projectId}-${Math.random().toString(36).slice(2, 6)}`)
      .on('postgres_changes', { event: 'INSERT', schema: 'public', table: 'project_chat_messages', filter: `project_id=eq.${projectId}` }, (p: any) => setMsgs((prev) => (prev.some((m) => m.id === p.new.id) ? prev : [...prev, p.new])))
      .on('postgres_changes', { event: 'DELETE', schema: 'public', table: 'project_chat_messages' }, (p: any) => setMsgs((prev) => prev.filter((m) => m.id !== p.old.id)))
      .subscribe();
    return () => { supabase.removeChannel(ch); };
  }, [projectId, load]);

  const send = async () => {
    const body = text.trim();
    if (!body || sending || !user) return;
    setSending(true); setError('');
    const { data, error: err } = await supabase.from('project_chat_messages').insert({ project_id: projectId, user_id: user.id, body }).select().single();
    setSending(false);
    if (err) { setError(errText(err, 'Mesaj gönderilemedi.')); return; }
    setText('');
    setMsgs((prev) => (prev.some((m) => m.id === (data as TMsg).id) ? prev : [...prev, data as TMsg]));
  };
  const remove = async (id: number | string) => {
    const before = msgs;
    setMsgs((p) => p.filter((m) => m.id !== id));
    const { error: err } = await supabase.from('project_chat_messages').delete().eq('id', id);
    if (err) { setMsgs(before); setError(errText(err, 'Silinemedi.')); }
  };
  const hm = (iso: string) => new Date(iso).toLocaleString(localeCode(), { day: '2-digit', month: 'short', hour: '2-digit', minute: '2-digit' });

  return (
    <View style={{ gap: 8, backgroundColor: colors.surface, borderColor: colors.border, borderWidth: 1, borderRadius: 14, padding: 10 }}>
      {loading ? <ActivityIndicator color={colors.primary} /> : null}
      {!loading && msgs.length === 0 && !error ? <Text style={{ color: colors.muted, textAlign: 'center', padding: 8 }}>{t('Henüz mesaj yok. Takım arkadaşlarına ilk mesajı sen yaz.')}</Text> : null}
      {msgs.map((m) => {
        const mine = m.user_id === user?.id;
        const p = getUser(m.user_id);
        return (
          <View key={String(m.id)} style={{ flexDirection: mine ? 'row-reverse' : 'row', gap: 8, alignItems: 'flex-end' }}>
            {!mine ? <Pressable onPress={() => router.push(`/profile/${m.user_id}`)}><Avatar uri={p?.avatar} name={p?.name} size={30} /></Pressable> : null}
            <Pressable onLongPress={mine ? () => remove(m.id) : undefined} style={{ maxWidth: '78%', backgroundColor: mine ? colors.primary : colors.surface2, borderRadius: 14, padding: 9 }}>
              {!mine ? <Text style={{ color: colors.primary, fontWeight: '800', fontSize: 12 }}>{p?.name || t('Kullanıcı')}</Text> : null}
              <Text style={{ color: mine ? '#fff' : colors.text }}>{m.body}</Text>
              <View style={{ flexDirection: 'row', justifyContent: 'flex-end', alignItems: 'center', gap: 8 }}>
                <Text style={{ color: mine ? '#ffffffb0' : colors.muted, fontSize: 10 }}>{hm(m.created_at)}</Text>
                {mine ? <Pressable onPress={() => remove(m.id)} hitSlop={8} accessibilityLabel={t('Mesajı sil')}><Ionicons name="trash-outline" size={13} color="#ffffffd0" /></Pressable> : null}
              </View>
            </Pressable>
          </View>
        );
      })}
      {error ? <Text style={{ color: colors.danger, fontSize: 12 }}>{t(error)}</Text> : null}
      <View style={{ flexDirection: 'row', gap: 8, alignItems: 'center' }}>
        <TextInput value={text} onChangeText={setText} maxLength={2000} placeholder={t('Ekibe bir mesaj yaz…')} placeholderTextColor={colors.placeholder} accessibilityLabel={t('Ekip mesajı')} style={{ flex: 1, borderWidth: 1, borderColor: colors.border, borderRadius: 999, paddingHorizontal: 14, paddingVertical: 9, color: colors.text, backgroundColor: colors.surface2 }} onSubmitEditing={send} returnKeyType="send" />
        <Pressable onPress={send} disabled={!text.trim() || sending} accessibilityLabel={t('Gönder')} hitSlop={8}><Ionicons name="send" size={24} color={text.trim() ? colors.primary : colors.borderStrong} /></Pressable>
      </View>
    </View>
  );
}
