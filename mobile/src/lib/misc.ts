import { supabase } from './supabase';
import { errText } from './errors';

export type Notif = { id: string; type: string; title: string; body: string | null; link: string | null; read_at: string | null; created_at: string; actor_id?: string | null };
export async function fetchNotifications(userId: string): Promise<Notif[]> {
  const { data, error } = await supabase.from('notifications').select('*').eq('user_id', userId).order('created_at', { ascending: false }).limit(50);
  if (error) throw new Error(errText(error, 'Bildirimler yüklenemedi.'));
  const seen = new Set<string>();
  return (data || []).filter((n: any) => (seen.has(n.id) ? false : (seen.add(n.id), true)));
}
export async function markNotifRead(id: string) { await supabase.from('notifications').update({ read_at: new Date().toISOString() }).eq('id', id); }
export async function markAllNotifRead(userId: string) { await supabase.from('notifications').update({ read_at: new Date().toISOString() }).eq('user_id', userId).is('read_at', null); }
export function subscribeNotifications(userId: string, onRow: (n: Notif) => void) {
  const ch = supabase.channel(`notif-${userId}-${Math.random().toString(36).slice(2, 8)}`)
    .on('postgres_changes', { event: 'INSERT', schema: 'public', table: 'notifications', filter: `user_id=eq.${userId}` }, (p) => onRow(p.new as Notif))
    .on('postgres_changes', { event: 'UPDATE', schema: 'public', table: 'notifications', filter: `user_id=eq.${userId}` }, (p) => onRow(p.new as Notif))
    .subscribe();
  return () => { supabase.removeChannel(ch); };
}
/** Web notification links (e.g. /proje/ID, /gonderi/ID, /mesajlar/ID) -> mobile routes. */
export function mapLink(link?: string | null): string | null {
  if (!link) return null;
  const clean = link.split('?')[0];
  const seg = clean.split('/').filter(Boolean);
  const [a, b] = seg;
  switch (a) {
    case 'proje': return b ? `/project/${b}` : '/explore';
    case 'gonderi': return b ? `/post/${b}` : '/';
    case 'mesajlar': return b ? `/chat/${b}` : '/messages';
    case 'profil': return b ? `/profile/${b}` : '/profile';
    case 'kulup': return b ? `/club/${b}` : '/events';
    case 'kulup-paneli': return '/club-panel';
    case 'etkinlikler': return '/events';
    case 'kulupler': return '/events';
    case 'yoklama': return b ? `/checkin/${b}` : '/events';
    case 'etiket': return b ? `/tag/${b}` : '/';
    case 'yonetim': return '/admin';
    default: return '/';
  }
}
export const FEEDBACK_CATEGORIES = [
  { id: 'oneri', label: 'Öneri' }, { id: 'hata', label: 'Hata bildirimi' }, { id: 'tesekkur', label: 'Teşekkür' }, { id: 'diger', label: 'Diğer' },
];
export async function sendFeedback(p: { category: string; rating: number | null; message: string; shareName: boolean; wantReply: boolean; research: boolean }) {
  const { error } = await supabase.rpc('fsm_gb_gonder', {
    p_kategori: p.category, p_puan: p.rating, p_mesaj: p.message || null, p_adimi_paylas: p.shareName,
    p_yanit_istiyor: p.shareName && p.wantReply, p_arastirma: p.research, p_gorseller: [],
  });
  if (error) throw new Error(errText(error, 'Geri bildirim gönderilemedi.'));
}
export async function savePrivacy(p: { aramadaGizle?: boolean; iletisimAcik?: boolean }) {
  const { error } = await supabase.rpc('fsm_gizlilik_kaydet', { p_aramada_gizle: p.aramadaGizle ?? null, p_iletisim_acik: p.iletisimAcik ?? null });
  if (error) throw new Error(errText(error, 'Ayar kaydedilemedi.'));
}
export async function savePrefs(p: Record<string, any>) {
  const { error } = await supabase.rpc('fsm_tercih_kaydet', { p });
  if (error) throw new Error(errText(error, 'Tercih kaydedilemedi.'));
}
export async function setShowStatus(v: boolean) {
  const { error } = await supabase.rpc('set_show_status', { v });
  if (error) throw new Error(errText(error, 'Ayar kaydedilemedi.'));
}
export async function publicStats() { const { data } = await supabase.rpc('public_stats'); return data as Record<string, number> | null; }
export async function dailyQuestion() { const { data } = await supabase.rpc('daily_question'); return data as any; }
export async function contactInfo(id: string) {
  const { data, error } = await supabase.rpc('fsm_iletisim', { hedef: id });
  if (error) throw new Error(errText(error, 'İletişim bilgisi alınamadı.'));
  return data as { email?: string; phone?: string } | null;
}
// Admin (backend authorizes via is_admin() inside the SECURITY DEFINER functions; UI only hides the entry point)
export async function adminStats() { const { data, error } = await supabase.rpc('admin_stats'); if (error) throw new Error(errText(error)); return data as Record<string, any>; }
export async function repApplications() {
  const { data, error } = await supabase.rpc('fsm_temsilci_basvuru_listesi');
  if (error) throw new Error(errText(error, 'Başvurular yüklenemedi.'));
  return (data || []) as { id: string; user_id: string; ad: string; bolum: string; kulup_adi: string; durum: string; karar_notu: string | null; created_at: string }[];
}
export async function decideRep(id: string, ok: boolean, note: string | null) {
  const { error } = await supabase.rpc('fsm_temsilci_karar', { p_id: id, p_onay: ok, p_not: note });
  if (error) throw new Error(errText(error, 'Karar kaydedilemedi.'));
}
export async function listReports() {
  const { data, error } = await supabase.from('reports').select('*').order('created_at', { ascending: false }).limit(100);
  if (error) throw new Error(errText(error, 'Raporlar yüklenemedi.'));
  return data || [];
}

