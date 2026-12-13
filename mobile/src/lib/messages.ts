import { supabase } from './supabase';
import { errText } from './errors';
import { putFile } from './upload';

export type InboxItem = { id: string; otherId: string; otherName: string; otherAvatar: string; otherRole: string; lastAt: string; preview: string; lastSenderId: string; unread: number };
export type Msg = {
  id: number | string; conversationId: string; senderId: string; body: string; createdAt: string; readAt: string | null;
  attachment: { path: string; name: string; type: string } | null; replyTo: number | null; deletedAt: string | null; pending?: boolean; failed?: boolean;
};
export const toMsg = (r: any): Msg => ({
  id: r.id, conversationId: r.conversation_id, senderId: r.sender_id, body: r.body, createdAt: r.created_at, readAt: r.read_at,
  attachment: r.attachment_path ? { path: r.attachment_path, name: r.attachment_name, type: r.attachment_type } : null,
  replyTo: r.reply_to ?? null, deletedAt: r.deleted_at ?? null,
});
export async function fetchInbox(): Promise<{ list: InboxItem[]; unread: number }> {
  const [{ data, error }, { data: total }] = await Promise.all([supabase.rpc('inbox'), supabase.rpc('unread_total')]);
  if (error) throw new Error(errText(error, 'Mesajlar yüklenemedi.'));
  return {
    list: (data || []).map((r: any): InboxItem => ({ id: r.conversation_id, otherId: r.other_id, otherName: r.other_name, otherAvatar: r.other_avatar || '', otherRole: r.other_role, lastAt: r.last_message_at, preview: r.last_message_preview || '', lastSenderId: r.last_sender_id, unread: Number(r.unread) || 0 })),
    unread: Number(total) || 0,
  };
}
export async function unreadTotal(): Promise<number> {
  const { data } = await supabase.rpc('unread_total');
  return Number(data) || 0;
}
export const markRead = (conv: string) => supabase.rpc('mark_read', { conv });
export async function openConversation(otherId: string): Promise<string> {
  const { data, error } = await supabase.rpc('start_conversation', { other: otherId });
  if (error) throw new Error(errText(error, 'Sohbet açılamadı.'));
  return data as string;
}
export const MSG_PAGE = 40;
export async function fetchMessages(conv: string, beforeId?: number | string) {
  let q = supabase.from('messages').select('*').eq('conversation_id', conv).order('id', { ascending: false }).limit(MSG_PAGE);
  if (beforeId != null) q = q.lt('id', beforeId);
  const { data, error } = await q;
  if (error) throw new Error(errText(error, 'Mesajlar yüklenemedi.'));
  return { list: (data || []).map(toMsg).reverse(), more: (data || []).length === MSG_PAGE };
}
export async function sendMessage(conv: string, senderId: string, body: string, file?: { uri: string; name: string; type: string; size?: number } | null, replyTo?: number | null) {
  let text = body.trim();
  let attachment: { path: string; name: string; type: string } | null = null;
  if (file) {
    if ((file.size ?? 0) > 5 * 1024 * 1024) throw new Error('Dosya en fazla 5 MB olabilir.');
    if (!/^(image\/(jpeg|png|webp)|application\/pdf)$/.test(file.type)) throw new Error('Yalnızca JPG, PNG, WEBP veya PDF gönderilebilir.');
    const safe = file.name.replace(/[^\w.\-]+/g, '_').slice(-60);
    const path = `${conv}/${Date.now()}-${safe}`;
    await putFile('msgfiles', path, file.uri, file.type, '3600');
    attachment = { path, name: file.name, type: file.type };
    if (!text) text = file.type.startsWith('image/') ? '📷 Fotoğraf' : `📎 ${file.name}`.slice(0, 200);
  }
  if (!text) throw new Error('Mesaj boş.');
  const { data, error } = await supabase.from('messages').insert({
    conversation_id: conv, sender_id: senderId, body: text.slice(0, 2000), attachment_path: attachment?.path || null,
    attachment_name: attachment?.name || null, attachment_type: attachment?.type || null, ...(replyTo ? { reply_to: replyTo } : {}),
  }).select('*').single();
  if (error) throw new Error(errText(error, 'Mesaj gönderilemedi.'));
  return toMsg(data);
}
export async function unsend(id: number | string) {
  const { error } = await supabase.rpc('unsend_message', { mid: id });
  if (error) throw new Error(errText(error, 'Mesaj geri alınamadı.'));
}
export async function attachmentUrl(path: string) {
  const { data } = await supabase.storage.from('msgfiles').createSignedUrl(path, 3600);
  return data?.signedUrl || '';
}
export async function loadBlocked(): Promise<string[]> {
  const { data } = await supabase.from('user_blocks').select('blocked_id');
  return (data || []).map((r: any) => r.blocked_id);
}
export async function blockUser(me: string, id: string) {
  const { error } = await supabase.from('user_blocks').insert({ blocker_id: me, blocked_id: id });
  if (error && !/duplicate/i.test(error.message)) throw new Error(errText(error));
}
export async function unblockUser(me: string, id: string) {
  const { error } = await supabase.from('user_blocks').delete().eq('blocker_id', me).eq('blocked_id', id);
  if (error) throw new Error(errText(error));
}
/** Realtime: new messages in one conversation. Returns an unsubscribe function. */
export function subscribeConversation(conv: string, onInsert: (m: Msg) => void, onUpdate?: (m: Msg) => void) {
  const ch = supabase.channel(`conv-${conv}-${Math.random().toString(36).slice(2, 7)}`)
    .on('postgres_changes', { event: 'INSERT', schema: 'public', table: 'messages', filter: `conversation_id=eq.${conv}` }, (p) => onInsert(toMsg(p.new)))
    .on('postgres_changes', { event: 'UPDATE', schema: 'public', table: 'messages', filter: `conversation_id=eq.${conv}` }, (p) => onUpdate?.(toMsg(p.new)))
    .subscribe();
  return () => { supabase.removeChannel(ch); };
}

// ---- Reactions (web message_reactions, ek-14). Missing table/RLS → empty results; the UI simply shows none. ----
export const QUICK_REACTIONS = ['❤️', '😂', '😮', '😢', '👍', '🔥', '🙏', '👏'];
export type ReactionMap = Record<string, Record<string, string>>; // messageId -> { userId: emoji }
export async function fetchReactions(ids: (number | string)[]): Promise<ReactionMap> {
  const list = ids.filter((i) => !String(i).startsWith('t'));
  if (!list.length) return {};
  const { data } = await supabase.from('message_reactions').select('message_id,user_id,emoji').in('message_id', list);
  const out: ReactionMap = {};
  (data || []).forEach((r: any) => { (out[String(r.message_id)] ||= {})[r.user_id] = r.emoji; });
  return out;
}
/** Set / change / remove (same emoji again removes) my reaction. */
export async function setReaction(msgId: number | string, userId: string, emoji: string | null) {
  const r = emoji
    ? await supabase.from('message_reactions').upsert({ message_id: msgId, user_id: userId, emoji }, { onConflict: 'message_id,user_id' })
    : await supabase.from('message_reactions').delete().eq('message_id', msgId).eq('user_id', userId);
  if (r.error) throw new Error(errText(r.error, 'Tepki verilemedi.'));
}
export function subscribeReactions(onChange: (messageId: string, userId: string, emoji: string | null) => void) {
  const ch = supabase.channel(`rx-${Math.random().toString(36).slice(2, 7)}`)
    .on('postgres_changes', { event: '*', schema: 'public', table: 'message_reactions' }, (p: any) => {
      const row = p.eventType === 'DELETE' ? p.old : p.new;
      if (row?.message_id != null) onChange(String(row.message_id), row.user_id, p.eventType === 'DELETE' ? null : row.emoji);
    }).subscribe();
  return () => { supabase.removeChannel(ch); };
}
export async function reportUser(me: string, otherId: string, reason: string) {
  const { error } = await supabase.from('reports').insert({ reporter_id: me, target_type: 'user', target_id: otherId, reason });
  if (error) throw new Error(errText(error, 'Şikâyet gönderilemedi.'));
}
