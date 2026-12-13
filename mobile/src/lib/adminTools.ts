import { supabase } from './supabase';
import { errText } from './errors';
import { apiPost } from './api';
import { API_URL } from './config';
import { fetch as expoFetch } from 'expo/fetch';

/** Admin tools (web AdminPage parity). Every call is enforced by RLS / is_admin() on the server; the UI gate is only a convenience. */
export const TARGET_TABLE: Record<string, string> = { project: 'projects', comment: 'project_comments', event: 'events', announcement: 'announcements', post: 'posts', post_comment: 'post_comments' };
export const targetPath = (type: string, id: string) => (type === 'project' ? `/project/${id}` : type === 'user' ? `/profile/${id}` : type === 'post' ? `/post/${id}` : type === 'event' ? `/event/${id}` : null);

export async function nameMap(ids: (string | null | undefined)[]): Promise<Record<string, { id: string; name: string; email?: string }>> {
  const list = [...new Set(ids.filter(Boolean) as string[])];
  if (!list.length) return {};
  const r = await supabase.rpc('fsm_admin_kisiler', { p_ids: list, p_limit: list.length });
  const data = r.error ? (await supabase.from('profiles').select('id,name').in('id', list)).data : r.data;
  return Object.fromEntries((data || []).map((p: any) => [p.id, p]));
}
export async function resolveReport(id: string) {
  const { error } = await supabase.from('reports').update({ resolved_at: new Date().toISOString() }).eq('id', id);
  if (error) throw new Error(errText(error, 'Güncellenemedi.'));
}
export async function removeReported(type: string, id: string) {
  const table = TARGET_TABLE[type];
  if (!table) throw new Error('Silinemedi.');
  const { error } = await supabase.from(table).delete().eq('id', id);
  if (error) throw new Error(errText(error, 'Silinemedi.'));
}
export async function adminClubs() {
  const { data } = await supabase.from('clubs').select('id,name,category,verified,created_at,owner_id').order('verified').order('created_at', { ascending: false });
  return (data || []) as { id: string; name: string; category: string | null; verified: boolean; created_at: string }[];
}
export async function setClubVerified(id: string, verified: boolean) {
  const { error } = await supabase.from('clubs').update({ verified }).eq('id', id);
  if (error) throw new Error(errText(error, 'Güncellenemedi.'));
}
export type AdminFeedback = { id: string; created_at: string; kategori: string; puan: number; mesaj: string | null; durum: string; yanit: string | null; ad: string | null; bolum: string | null; adimi_paylas: boolean; yanit_istiyor: boolean; arastirma_izni: boolean; gorseller: string[] | null; eposta_durum?: string };
export async function adminFeedback(): Promise<AdminFeedback[]> {
  const { data, error } = await supabase.from('fsm_geri_bildirim').select('*').order('created_at', { ascending: false }).limit(500);
  if (error) throw new Error(errText(error, 'Geri bildirimler alınamadı.'));
  return (data || []) as AdminFeedback[];
}
export async function setFeedbackStatus(id: string, durum: string) {
  const { error } = await supabase.from('fsm_geri_bildirim').update({ durum }).eq('id', id);
  if (error) throw new Error(errText(error));
}
export async function replyFeedback(id: string, text: string): Promise<boolean> {
  const { data, error } = await supabase.rpc('fsm_gb_yanitla', { p_id: id, p_yanit: text });
  if (error) throw new Error(errText(error, 'Yanıt kaydedilemedi.'));
  return !!data?.bildirildi;
}
export async function deleteFeedback(r: AdminFeedback) {
  if (r.gorseller?.length) await supabase.storage.from('feedback').remove(r.gorseller);
  const { error } = await supabase.from('fsm_geri_bildirim').delete().eq('id', r.id);
  if (error) throw new Error(errText(error));
}
export async function feedbackImageUrls(paths: string[]): Promise<string[]> {
  const { data } = await supabase.storage.from('feedback').createSignedUrls(paths, 3600);
  return (data || []).map((d) => d.signedUrl).filter(Boolean) as string[];
}
/** Re-sends pending/failed feedback e-mails through the existing server route (admin session). Returns the server's status word. */
export async function retryFeedbackMail(id?: string): Promise<{ eposta?: string; neden?: string }> {
  const { data: s } = await supabase.auth.getSession();
  const res = await expoFetch(`${API_URL}/api/eposta-bildirim`, { method: 'POST', headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${s?.session?.access_token || ''}` }, body: JSON.stringify(id ? { tur: 'gb-yeniden', id } : { tur: 'gb-yeniden' }) });
  const j: any = await res.json().catch(() => ({}));
  if (!res.ok) throw new Error(j.mesaj || 'Yeniden denenemedi.');
  return j;
}
export async function adminProjects() {
  const { data } = await supabase.from('projects').select('id,title,status,featured,like_count,created_at').order('created_at', { ascending: false }).limit(60);
  return (data || []) as { id: string; title: string; status: string; featured: boolean; like_count: number; created_at: string }[];
}
export async function setFeatured(id: string, on: boolean) {
  if (on) await supabase.from('projects').update({ featured: false }).eq('featured', true); // only one featured project at a time (web rule)
  const { error } = await supabase.from('projects').update({ featured: on }).eq('id', id);
  if (error) throw new Error(errText(error, 'Güncellenemedi.'));
}
export async function adminDeleteProject(id: string) {
  const { error } = await supabase.from('projects').delete().eq('id', id);
  if (error) throw new Error(errText(error, 'Silinemedi.'));
}
export type AdminPerson = { id: string; name: string; email?: string; role?: string; department?: string; year?: string; created_at?: string };
export async function adminPeople(): Promise<{ people: AdminPerson[]; blocked: Record<string, boolean> }> {
  const r = await supabase.rpc('fsm_admin_kisiler', { p_ids: null, p_limit: 300 });
  const people = r.error ? ((await supabase.from('profiles').select('id,name,role,department,year,created_at').order('created_at', { ascending: false }).limit(300)).data || []) : (r.data || []);
  const { data: b } = await supabase.from('fsm_engelli').select('user_id');
  return { people, blocked: Object.fromEntries((b || []).map((x: any) => [x.user_id, true])) };
}
export async function adminBlock(userId: string, block: boolean, reason: string) {
  const { data } = await supabase.auth.getSession();
  await apiPost('/auth/kisi-engelle', { user_id: userId, engelle: block, sebep: reason || '' }, { Authorization: `Bearer ${data.session?.access_token}` });
}
export async function loginLogs() {
  const { data, error } = await supabase.from('giris_kayitlari').select('*').order('created_at', { ascending: false }).limit(200);
  if (error) throw new Error(errText(error, 'Kayıtlar alınamadı.'));
  return (data || []) as { id: string; created_at: string; email: string; user_agent: string | null }[];
}

// ---- Feedback CSV export, legacy feedback, e-mail status/test (web AdminPage: exportCsv, MailStatus, legacy list) ----
export type LegacyFeedback = { id: string; created_at: string; rating: number; category: string; message: string | null; user_id: string | null; image_paths: string[] | null };
export async function adminLegacyFeedback(): Promise<LegacyFeedback[]> {
  const { data, error } = await supabase.from('site_feedback').select('*').order('created_at', { ascending: false }).limit(100);
  return error ? [] : ((data || []) as LegacyFeedback[]);
}
const csvCell = (v: unknown) => `"${String(v ?? '').replace(/"/g, '""').replace(/\r?\n/g, ' ')}"`;
/** Same columns and ';' separator + BOM as the web export. onlyResearch → only rows with research consent, anonymous columns only. */
export function feedbackCsv(rows: AdminFeedback[], labels: { cat: (k: string) => string; st: (k: string) => string; anon: string; yes: string; no: string; fmt: (iso: string) => string }, onlyResearch: boolean): string {
  const list = rows.filter((r) => !onlyResearch || r.arastirma_izni);
  const head = onlyResearch ? ['tarih', 'kategori', 'puan', 'mesaj'] : ['tarih', 'kategori', 'puan', 'mesaj', 'ad', 'bölüm', 'durum', 'araştırma izni', 'yanıt'];
  const body = list.map((r) => (onlyResearch
    ? [r.created_at.slice(0, 10), labels.cat(r.kategori), r.puan, r.mesaj || '']
    : [labels.fmt(r.created_at), labels.cat(r.kategori), r.puan, r.mesaj || '', r.adimi_paylas ? r.ad : labels.anon, r.adimi_paylas ? r.bolum || '' : '', labels.st(r.durum), r.arastirma_izni ? labels.yes : labels.no, r.yanit || '']));
  return '﻿' + [head, ...body].map((r) => r.map(csvCell).join(';')).join('\r\n');
}
export const csvFileName = (onlyResearch: boolean, d = new Date()) => `${onlyResearch ? 'geri-bildirim-arastirma-anonim' : 'geri-bildirim'}-${d.toISOString().slice(0, 10)}.csv`;

export type MailStatusInfo = {
  yontemler?: Record<string, boolean>; alici?: string; alici_varsayilan?: boolean; posta?: boolean; gonderilemeyen?: number; bekleyen?: number;
  son_basari?: { created_at: string; yontem?: string; yaklasik?: boolean } | null; son_hata?: { created_at: string; neden: string } | null;
};
async function mailFn(payload: object): Promise<{ ok: boolean; status: number; json: any }> {
  const { data: s } = await supabase.auth.getSession();
  const res = await expoFetch(`${API_URL}/api/eposta-bildirim`, { method: 'POST', headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${s?.session?.access_token || ''}` }, body: JSON.stringify(payload) });
  const json: any = (res.headers.get('content-type') || '').includes('json') ? await res.json().catch(() => ({})) : null;
  return { ok: res.ok, status: res.status, json };
}
/** Which mail methods are configured (names only, never secrets), recipient, last success, failed count. null = server unreachable. */
export async function mailStatus(): Promise<MailStatusInfo | null> {
  try { const r = await mailFn({ tur: 'gb-durum' }); return r.json && r.ok ? r.json : null; } catch { return null; }
}
export type MailTestResult = { ok: boolean; alici?: string; yontem?: string; sure_ms?: number; neden?: string; denemeler?: { yontem: string; neden: string }[] };
/** Sends a REAL test e-mail to the configured recipient (admin only; the server checks the session). */
export async function mailTest(): Promise<MailTestResult> {
  try {
    const r = await mailFn({ tur: 'gb-test' });
    if (!r.json) return { ok: false, neden: 'noServer' };
    if (!r.ok) return { ok: false, neden: r.json.mesaj || 'failed' };
    return r.json;
  } catch { return { ok: false, neden: 'noServer' }; }
}
