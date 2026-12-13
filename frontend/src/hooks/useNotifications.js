import { useCallback, useEffect, useState } from 'react';
import { supabase } from '../lib/supabase';

/** Kullanıcının bildirimlerini yükler ve canlı dinler. */
export default function useNotifications(userId) {
  const [items, setItems] = useState([]);

  const load = useCallback(async () => {
    if (!userId) return;
    const { data } = await supabase.from('notifications').select('*').eq('user_id', userId).order('created_at', { ascending: false }).limit(30);
    const seen = new Set();
    setItems((data || []).filter((n) => (seen.has(n.id) ? false : seen.add(n.id))));
  }, [userId]);

  useEffect(() => {
    if (!userId) { setItems([]); return undefined; }
    load();
    // Aynı bildirim iki kez görünmesin: kimliğe göre tekilleştir; sunucu aynı olayı birleştirince (UPDATE) en üste taşı.
    const upsert = (row) => setItems((prev) => [row, ...prev.filter((n) => n.id !== row.id)].sort((a, b) => String(b.created_at).localeCompare(String(a.created_at))).slice(0, 30));
    const ch = supabase
      .channel(`notif-${userId}-${Math.random().toString(36).slice(2, 8)}`)
      .on('postgres_changes', { event: 'INSERT', schema: 'public', table: 'notifications', filter: `user_id=eq.${userId}` }, (p) => upsert(p.new))
      .on('postgres_changes', { event: 'UPDATE', schema: 'public', table: 'notifications', filter: `user_id=eq.${userId}` }, (p) => upsert(p.new))
      .subscribe();
    const t = setInterval(() => { if (document.visibilityState === 'visible') load(); }, 60000);
    return () => { clearInterval(t); supabase.removeChannel(ch); };
  }, [userId, load]);

  const markRead = useCallback(async (id) => {
    setItems((prev) => prev.map((n) => (n.id === id ? { ...n, read_at: n.read_at || new Date().toISOString() } : n)));
    await supabase.from('notifications').update({ read_at: new Date().toISOString() }).eq('id', id);
  }, []);

  const markAll = useCallback(async () => {
    const now = new Date().toISOString();
    setItems((prev) => prev.map((n) => ({ ...n, read_at: n.read_at || now })));
    await supabase.from('notifications').update({ read_at: now }).eq('user_id', userId).is('read_at', null);
  }, [userId]);

  return { items, unread: items.filter((n) => !n.read_at).length, markRead, markAll, reload: load };
}
