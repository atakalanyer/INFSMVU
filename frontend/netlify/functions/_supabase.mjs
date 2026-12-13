import { createClient } from '@supabase/supabase-js';
import { yanit, jetonDogrula, gizliAnahtar, epostaIzinliMi, kayitIzinliMi } from './_otp-ortak.mjs';

export { yanit, jetonDogrula, gizliAnahtar, epostaIzinliMi, kayitIzinliMi };

const URL_ = () => process.env.SUPABASE_URL || process.env.VITE_SUPABASE_URL || '';
const ANON = () => process.env.SUPABASE_ANON_KEY || process.env.VITE_SUPABASE_ANON_KEY || '';
const SERVICE = () => process.env.SUPABASE_SERVICE_ROLE_KEY || '';

const secenekler = { auth: { autoRefreshToken: false, persistSession: false, detectSessionInUrl: false } };

export function ayarEksikMi() {
  return !URL_() || !ANON() || !SERVICE() || !gizliAnahtar();
}

export const adminIstemci = () => createClient(URL_(), SERVICE(), secenekler);
export const anonIstemci = () => createClient(URL_(), ANON(), secenekler);

export function govdeOku(event) {
  try {
    return JSON.parse(event.body || '{}');
  } catch {
    return null;
  }
}

export const temizEposta = (v) => String(v || '').trim().toLowerCase();

export const PAROLA_KURALI = (p) => typeof p === 'string' && p.length >= 8 && p.length <= 72 && /[A-Za-z]/.test(p) && /\d/.test(p);
export const PAROLA_MESAJI = 'Parola en az 8 karakter olmalı ve harf ile rakam içermelidir.';

/** Parola ile oturum açar; başarılıysa jeton çiftini döndürür. */
export async function parolaIleGiris(email, password) {
  const { data, error } = await anonIstemci().auth.signInWithPassword({ email, password });
  if (error || !data?.session) return null;
  return { access_token: data.session.access_token, refresh_token: data.session.refresh_token, user_id: data.user.id };
}

/**
 * Giriş ekranında seçilen rol, hesabın GERÇEK rolüyle (veritabanı) karşılaştırılır.
 * - "Kulüp Temsilcisi" seçimi yalnızca role = 'club_rep' hesaplara açıktır.
 * - "Öğrenci" seçimi öğrenci (ve eski akademisyen) hesaplarına açıktır; temsilci hesabı
 *   "Kulüp Temsilcisi" seçeneğiyle girmelidir (tutarlı, katı eşleşme).
 * İstemciden gelen değere güvenilmez: bilinmeyen/eksik değer 'student' sayılır.
 */
export async function rolKontrol(admin, userId, secilenHam) {
  const secilen = secilenHam === 'club_rep' ? 'club_rep' : 'student';
  const { data: p, error } = await admin.from('profiles').select('role, is_admin').eq('id', userId).maybeSingle();
  if (error || !p) return { ok: false, durum: 403, mesaj: 'Hesap bilgisi okunamadı. Lütfen tekrar deneyin.' };
  if (p.is_admin) return { ok: true, rol: 'admin' }; // ortak yönetici hesabı: seçilen rolden bağımsız
  const gercek = p.role;
  if (secilen === 'club_rep' && gercek !== 'club_rep') {
    let bekliyor = false;
    try {
      const { data: b } = await admin.from('fsm_temsilci_basvurulari').select('id')
        .eq('user_id', userId).eq('durum', 'bekliyor').maybeSingle();
      bekliyor = Boolean(b);
    } catch { /* ek-26 çalışmamış olabilir */ }
    return {
      ok: false, durum: 403, kod: 'rol-uyusmuyor',
      mesaj: bekliyor
        ? "Kulüp temsilciliği başvurun yönetici onayı bekliyor. Şimdilik 'Öğrenci' seçeneğiyle giriş yap."
        : "Bu hesap öğrenci hesabı. 'Öğrenci' seçeneğiyle giriş yap.",
    };
  }
  if (secilen === 'student' && gercek === 'club_rep') {
    return { ok: false, durum: 403, kod: 'rol-uyusmuyor', mesaj: "Bu hesap kulüp temsilcisi hesabı. 'Kulüp Temsilcisi' seçeneğiyle giriş yap." };
  }
  return { ok: true, rol: gercek };
}

/** Rol uyuşmazlığında açılan oturumu hemen geri alır (yenileme jetonu iptal). */
export async function oturumuIptalEt(admin, accessToken) {
  try { await admin.auth.admin.signOut(accessToken, 'local'); } catch { /* yoksay */ }
}
