import { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState } from 'react';
import { supabase, errText } from '../lib/supabase';
import { useAuth } from './AuthContext';
import { setLiveUser } from '../lib/convLive';

import { t as tt } from '../i18n';
const MessagesContext = createContext(null);
const PAGE = 40;

const toMsg = (r) => ({
  id: r.id, conversationId: r.conversation_id, senderId: r.sender_id, body: r.body, createdAt: r.created_at, readAt: r.read_at,
  attachment: r.attachment_path ? { path: r.attachment_path, name: r.attachment_name, type: r.attachment_type } : null,
  replyTo: r.reply_to ?? null, deletedAt: r.deleted_at ?? null, pending: false,
});
const ONLINE_MS = 3 * 60 * 1000;

export function MessagesProvider({ children }) {
  const { user, cacheProfiles } = useAuth();
  const userId = user?.id;
  const [inbox, setInbox] = useState([]);
  const [unread, setUnread] = useState(0);
  const [threads, setThreads] = useState({}); // convId -> { messages, hasMore, loaded }
  const [blocked, setBlocked] = useState([]);
  const [activeId, setActiveId] = useState(null);
  // ek-14 özellikleri (tepki, yanıt, geri alma, son görülme). SQL çalıştırılmadıysa false → arayüz gizler.
  const [extras, setExtras] = useState(false);
  const [reactions, setReactions] = useState({}); // mesajId -> { kullanıcıId: emoji }
  const [seen, setSeen] = useState({}); // kullanıcıId -> son görülme (ISO)
  const [showStatus, setShowStatusState] = useState(true);
  const activeRef = useRef(null);
  activeRef.current = activeId;

  const refreshInbox = useCallback(async () => {
    if (!userId) return;
    const [{ data }, { data: total }] = await Promise.all([supabase.rpc('inbox'), supabase.rpc('unread_total')]);
    const list = (data || []).map((r) => ({
      id: r.conversation_id, otherId: r.other_id, otherName: r.other_name, otherAvatar: r.other_avatar || '', otherRole: r.other_role,
      lastAt: r.last_message_at, preview: r.last_message_preview || '', lastSenderId: r.last_sender_id, unread: Number(r.unread) || 0,
    }));
    setInbox(list);
    setUnread(Number(total) || 0);
  }, [userId, cacheProfiles]);

  const markRead = useCallback(async (convId) => {
    await supabase.rpc('mark_read', { conv: convId });
    setInbox((prev) => prev.map((c) => (c.id === convId ? { ...c, unread: 0 } : c)));
    const { data } = await supabase.rpc('unread_total');
    setUnread(Number(data) || 0);
  }, []);

  const loadMessages = useCallback(async (convId, { older = false } = {}) => {
    let q = supabase.from('messages').select('*').eq('conversation_id', convId).order('id', { ascending: false }).limit(PAGE);
    const cur = threads[convId];
    if (older && cur?.messages?.length) q = q.lt('id', cur.messages.find((m) => !m.pending)?.id ?? 9e15);
    const { data, error } = await q;
    if (error) throw new Error(errText(error, tt('dm.err.load')));
    const list = (data || []).map(toMsg).reverse();
    if (extras && list.length) {
      const { data: rx } = await supabase.from('message_reactions').select('message_id,user_id,emoji').in('message_id', list.map((m) => m.id));
      if (rx) {
        setReactions((prev) => {
          const next = { ...prev };
          list.forEach((m) => { delete next[m.id]; });
          rx.forEach((r) => { next[r.message_id] = { ...(next[r.message_id] || {}), [r.user_id]: r.emoji }; });
          return next;
        });
      }
    }
    setThreads((prev) => {
      const old = prev[convId]?.messages || [];
      const merged = older ? [...list, ...old] : list.length ? [...list, ...old.filter((m) => m.pending || m.id > list[list.length - 1].id)] : old;
      return { ...prev, [convId]: { messages: merged, hasMore: (data || []).length === PAGE, loaded: true } };
    });
  }, [threads, extras]);

  /** Karşı kişiyle sohbeti açar (yoksa oluşturur) ve sohbet id'sini döner. */
  const openWith = useCallback(async (otherId) => {
    const { data, error } = await supabase.rpc('start_conversation', { other: otherId });
    if (error) throw new Error(errText(error, tt('dm.err.open')));
    return data;
  }, []);

  const sendMessage = useCallback(async (convId, body, file, replyTo = null) => {
    let text = String(body || '').trim();
    if (!userId || (!text && !file)) return;
    let attachment = null;
    if (file) {
      if (file.size > 5 * 1024 * 1024) throw new Error(tt('dm.err.size'));
      if (!/^(image\/(jpeg|png|webp)|application\/pdf)$/.test(file.type)) throw new Error(tt('dm.err.type'));
      const safe = file.name.replace(/[^\w.\-]+/g, '_').slice(-60);
      const path = `${convId}/${Date.now()}-${safe}`;
      const up = await supabase.storage.from('msgfiles').upload(path, file, { contentType: file.type });
      if (up.error) throw new Error(errText(up.error, tt('dm.err.upload')));
      attachment = { path, name: file.name, type: file.type };
      if (!text) text = file.type.startsWith('image/') ? `📷 ${tt('dm.photo')}` : `📎 ${file.name}`.slice(0, 200);
    }
    const tempId = `t${Date.now()}${Math.random()}`;
    const reply = extras && replyTo && !String(replyTo).startsWith('t') ? replyTo : null;
    const temp = {
      id: tempId, conversationId: convId, senderId: userId, body: text.slice(0, 2000), attachment, replyTo: reply, deletedAt: null,
      createdAt: new Date().toISOString(), readAt: null, pending: true,
      localFile: file && file.type?.startsWith('image/') ? URL.createObjectURL(file) : null,
    };
    setThreads((prev) => ({ ...prev, [convId]: { ...(prev[convId] || { hasMore: false, loaded: true }), messages: [...(prev[convId]?.messages || []), temp] } }));
    const { data, error } = await supabase.from('messages').insert({ conversation_id: convId, sender_id: userId, body: temp.body, attachment_path: attachment?.path || null, attachment_name: attachment?.name || null, attachment_type: attachment?.type || null, ...(reply ? { reply_to: reply } : {}) }).select('*').single();
    setThreads((prev) => {
      const cur = prev[convId]?.messages || [];
      const real = data ? toMsg(data) : null;
      const already = real && cur.some((m) => m.id === real.id);
      const next = error
        ? cur.map((m) => (m.id === tempId ? { ...m, pending: false, failed: true } : m))
        : already ? cur.filter((m) => m.id !== tempId) : cur.map((m) => (m.id === tempId ? { ...real, localFile: m.localFile } : m));
      return { ...prev, [convId]: { ...prev[convId], messages: next } };
    });
    if (error) throw new Error(errText(error, tt('dm.err.send')));
    refreshInbox();
  }, [userId, refreshInbox, extras]);

  /** Başarısız geçici mesajı listeden kaldırır (yeniden denemeden önce). */
  const dropLocal = useCallback((convId, id) => {
    setThreads((prev) => ({ ...prev, [convId]: { ...prev[convId], messages: (prev[convId]?.messages || []).filter((m) => m.id !== id) } }));
  }, []);

  /** Tepki ver / değiştir / kaldır (aynı emojiye tekrar basınca kaldırır). */
  const react = useCallback(async (msgId, emoji) => {
    if (!extras || !userId || String(msgId).startsWith('t')) return;
    const mine = reactions[msgId]?.[userId];
    const remove = mine === emoji;
    setReactions((prev) => {
      const cur = { ...(prev[msgId] || {}) };
      if (remove) delete cur[userId]; else cur[userId] = emoji;
      return { ...prev, [msgId]: cur };
    });
    const { error } = remove
      ? await supabase.from('message_reactions').delete().eq('message_id', msgId).eq('user_id', userId)
      : await supabase.from('message_reactions').upsert({ message_id: msgId, user_id: userId, emoji }, { onConflict: 'message_id,user_id' });
    if (error) {
      setReactions((prev) => {
        const cur = { ...(prev[msgId] || {}) };
        if (mine) cur[userId] = mine; else delete cur[userId];
        return { ...prev, [msgId]: cur };
      });
      throw new Error(errText(error, 'Tepki verilemedi.'));
    }
  }, [extras, userId, reactions]);

  /** Kendi mesajını herkes için geri al. */
  const unsend = useCallback(async (msg) => {
    if (!extras) return;
    const apply = (p) => setThreads((prev) => {
      const cur = prev[msg.conversationId];
      if (!cur) return prev;
      return { ...prev, [msg.conversationId]: { ...cur, messages: cur.messages.map((m) => (m.id === msg.id ? { ...m, ...p } : m)) } };
    });
    apply({ body: tt('dm.wasUnsent'), deletedAt: new Date().toISOString(), attachment: null });
    const { error } = await supabase.rpc('unsend_message', { mid: msg.id });
    if (error) {
      apply({ body: msg.body, deletedAt: null, attachment: msg.attachment });
      throw new Error(errText(error, tt('dm.err.unsend')));
    }
    if (msg.attachment?.path) supabase.storage.from('msgfiles').remove([msg.attachment.path]).then(() => {}, () => {});
    setReactions((prev) => { const n = { ...prev }; delete n[msg.id]; return n; });
    refreshInbox();
  }, [extras, refreshInbox]);

  /** Sohbet ettiğin kişilerin son görülme bilgisi (gizlilik veritabanında denetlenir). */
  const fetchSeen = useCallback(async (ids) => {
    if (!extras || !ids?.length) return;
    const { data } = await supabase.rpc('seen_status', { ids: ids.slice(0, 50) });
    if (!data) return;
    setSeen((prev) => {
      const next = { ...prev };
      ids.forEach((id) => { delete next[id]; });
      data.forEach((r) => { next[r.user_id] = r.last_seen_at; });
      return next;
    });
  }, [extras]);
  const isOnline = useCallback((id) => Boolean(seen[id] && Date.now() - new Date(seen[id]).getTime() < ONLINE_MS), [seen]);

  const setShowStatus = useCallback(async (v) => {
    setShowStatusState(v);
    const { error } = await supabase.rpc('set_show_status', { v });
    if (error) { setShowStatusState(!v); throw new Error(errText(error, 'Ayar kaydedilemedi.')); }
    if (!v) setSeen({});
  }, []);

  const loadBlocked = useCallback(async () => {
    if (!userId) return;
    const { data } = await supabase.from('user_blocks').select('blocked_id');
    setBlocked((data || []).map((r) => r.blocked_id));
  }, [userId]);

  const blockUser = useCallback(async (id) => {
    const { error } = await supabase.from('user_blocks').insert({ blocker_id: userId, blocked_id: id });
    if (error && !/duplicate/i.test(error.message)) throw new Error(errText(error));
    setBlocked((p) => [...new Set([...p, id])]);
  }, [userId]);
  const unblockUser = useCallback(async (id) => {
    const { error } = await supabase.from('user_blocks').delete().eq('blocker_id', userId).eq('blocked_id', id);
    if (error) throw new Error(errText(error));
    setBlocked((p) => p.filter((x) => x !== id));
  }, [userId]);

  const reportTarget = useCallback(async (type, targetId, reason) => {
    const { error } = await supabase.from('reports').insert({ reporter_id: userId, target_type: type, target_id: String(targetId), reason });
    if (error) throw new Error(errText(error, tt('dm.err.report')));
  }, [userId]);

  // Başlangıç + canlı abonelik
  useEffect(() => {
    setLiveUser(userId || null);
    if (!userId) { setInbox([]); setUnread(0); setThreads({}); setBlocked([]); setExtras(false); setReactions({}); setSeen({}); return undefined; }
    refreshInbox();
    loadBlocked();
    // ek-14 var mı? (yoksa tepki/yanıt/durum özellikleri gizli kalır)
    supabase.from('message_reactions').select('message_id').limit(1)
      .then(({ error }) => setExtras(!error), () => setExtras(false));

    const channel = supabase
      .channel(`msgs-${userId}`)
      .on('postgres_changes', { event: 'INSERT', schema: 'public', table: 'messages' }, (payload) => {
        const m = toMsg(payload.new);
        setThreads((prev) => {
          const cur = prev[m.conversationId];
          if (!cur) return prev;
          if (cur.messages.some((x) => x.id === m.id)) return prev;
          // kendi gönderdiğimiz bekleyen mesajın gerçeği olabilir
          const withoutTemp = m.senderId === userId ? cur.messages.filter((x) => !(x.pending && x.body === m.body)) : cur.messages;
          return { ...prev, [m.conversationId]: { ...cur, messages: [...withoutTemp, m] } };
        });
        if (m.senderId !== userId && activeRef.current === m.conversationId && document.visibilityState === 'visible') {
          supabase.rpc('mark_read', { conv: m.conversationId }).then(() => refreshInbox());
        } else {
          refreshInbox();
        }
      })
      .on('postgres_changes', { event: 'UPDATE', schema: 'public', table: 'messages' }, (payload) => {
        const m = toMsg(payload.new);
        setThreads((prev) => {
          const cur = prev[m.conversationId];
          if (!cur) return prev;
          return { ...prev, [m.conversationId]: { ...cur, messages: cur.messages.map((x) => (x.id === m.id ? { ...x, readAt: m.readAt, body: m.body, deletedAt: m.deletedAt, attachment: m.attachment } : x)) } };
        });
      })
      .subscribe();

    // Gerçek zamanlı bağlantı kesilirse diye hafif yedek yoklama
    const poll = setInterval(() => { if (document.visibilityState === 'visible') refreshInbox(); }, 30000);
    const onVis = () => { if (document.visibilityState === 'visible') refreshInbox(); };
    document.addEventListener('visibilitychange', onVis);
    return () => {
      clearInterval(poll);
      document.removeEventListener('visibilitychange', onVis);
      supabase.removeChannel(channel);
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [userId]);

  // ek-14 varsa: tepkileri canlı dinle + "son görülme" kalp atışı (görünürken 2 dk'da bir)
  useEffect(() => {
    if (!userId || !extras) return undefined;
    supabase.from('user_activity').select('show_status').eq('user_id', userId).maybeSingle()
      .then(({ data }) => { if (data) setShowStatusState(data.show_status !== false); }, () => {});
    const beat = () => { if (document.visibilityState === 'visible') supabase.rpc('touch_seen').then(() => {}, () => {}); };
    beat();
    const t = setInterval(beat, 120000);
    document.addEventListener('visibilitychange', beat);
    const rx = supabase
      .channel(`mtepki-${userId}`)
      .on('postgres_changes', { event: '*', schema: 'public', table: 'message_reactions' }, (payload) => {
        const row = payload.new && payload.new.message_id ? payload.new : payload.old;
        if (!row?.message_id || !row.user_id) return;
        setReactions((prev) => {
          const cur = { ...(prev[row.message_id] || {}) };
          if (payload.eventType === 'DELETE') delete cur[row.user_id]; else cur[row.user_id] = payload.new.emoji;
          return { ...prev, [row.message_id]: cur };
        });
      })
      .subscribe();
    return () => {
      clearInterval(t);
      document.removeEventListener('visibilitychange', beat);
      supabase.removeChannel(rx);
    };
  }, [userId, extras]);

  const value = useMemo(
    () => ({
      inbox, unread, threads, blocked, activeId, setActiveId, refreshInbox, markRead, loadMessages, openWith, sendMessage,
      blockUser, unblockUser, reportTarget, extras, reactions, react, unsend, dropLocal, seen, fetchSeen, isOnline,
      showStatus, setShowStatus,
    }),
    [inbox, unread, threads, blocked, activeId, refreshInbox, markRead, loadMessages, openWith, sendMessage, blockUser, unblockUser,
      reportTarget, extras, reactions, react, unsend, dropLocal, seen, fetchSeen, isOnline, showStatus, setShowStatus]
  );
  return <MessagesContext.Provider value={value}>{children}</MessagesContext.Provider>;
}

export function useMessages() {
  const ctx = useContext(MessagesContext);
  if (!ctx) throw new Error('useMessages must be used within MessagesProvider.');
  return ctx;
}
