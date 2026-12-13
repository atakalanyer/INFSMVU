import { supabase } from './supabase';
import { errText } from './errors';
// ---------------------------------------------------------------------------------------------------------------------------------
// Feedback (web FeedbackPage parity): up to 3 images, server route first (DB record + e-mail to the admin), RPC fallback, "mine" list.
import { File } from 'expo-file-system';
import { fetch as expoFetch } from 'expo/fetch';
import { API_URL } from './config';
import { Picked, putFile, resizeJpeg } from './upload';

export const FEEDBACK_MAX_IMAGES = 3;
export const FEEDBACK_MAX_TEXT = 2000;
export type FeedbackInput = { category: string; rating: number; message: string; shareName: boolean; wantReply: boolean; research: boolean; images: Picked[] };
export async function submitFeedback(userId: string, p: FeedbackInput): Promise<void> {
  const jpegs = [];
  for (const img of p.images) jpegs.push(await resizeJpeg(img, 1280, 0.8));
  const { data: s } = await supabase.auth.getSession();
  const token = s?.session?.access_token || '';
  let res: Response | null = null;
  try {
    const gorseller = [];
    for (const j of jpegs) gorseller.push({ tip: 'image/jpeg', veri: await new File(j.uri).base64() });
    res = (await expoFetch(`${API_URL}/api/eposta-bildirim`, {
      method: 'POST', headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${token}` },
      body: JSON.stringify({ tur: 'geri-bildirim', kategori: p.category, puan: p.rating, mesaj: p.message || null, adimi_paylas: p.shareName, yanit_istiyor: p.shareName && p.wantReply, arastirma_izni: p.research, gorseller }),
    })) as unknown as Response;
  } catch { res = null; }
  const ctype = res?.headers.get('content-type') || '';
  if (res && ctype.includes('json') && res.status !== 404 && res.status !== 503) {
    const j: any = await res.json().catch(() => ({}));
    if (!res.ok) throw new Error(j.mesaj || 'Gönderilemedi. Lütfen tekrar dene.');
    return;
  }
  // Server route unavailable → direct database path (same fallback as the web).
  if (!p.shareName && jpegs.length) throw new Error('Anonim gönderide görseller şu an eklenemiyor. Görselleri çıkarıp gönder ya da “Adımı paylaş”ı aç.');
  const paths: string[] = [];
  try {
    for (const j of jpegs) {
      const path = `${userId}/${Date.now()}-${Math.random().toString(36).slice(2, 8)}.jpg`;
      await putFile('feedback', path, j.uri, 'image/jpeg');
      paths.push(path);
    }
  } catch { throw new Error('Görsel yüklenemedi. Lütfen tekrar dene.'); }
  const { error } = await supabase.rpc('fsm_gb_gonder', { p_kategori: p.category, p_puan: p.rating, p_mesaj: p.message || null, p_adimi_paylas: p.shareName, p_yanit_istiyor: p.shareName && p.wantReply, p_arastirma: p.research, p_gorseller: paths });
  if (error) { if (paths.length) await supabase.storage.from('feedback').remove(paths); throw new Error(errText(error, 'Gönderilemedi. Lütfen tekrar dene.')); }
}
export type MyFeedback = { id: string; created_at: string; kategori: string; puan: number; mesaj: string | null; durum: string; yanit: string | null; yanit_at: string | null };
export async function myFeedback(userId: string): Promise<MyFeedback[]> {
  const { data, error } = await supabase.from('fsm_geri_bildirim').select('id,created_at,kategori,puan,mesaj,durum,yanit,yanit_at').eq('user_id', userId).order('created_at', { ascending: false }).limit(20);
  if (error) return [];
  return (data || []) as MyFeedback[];
}
