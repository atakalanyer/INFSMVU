import { createClient } from '@supabase/supabase-js';
import { serverText } from '../i18n/serverText';

const url = import.meta.env.VITE_SUPABASE_URL;
const anon = import.meta.env.VITE_SUPABASE_ANON_KEY;

export const isConfigured = Boolean(url && anon);

export const supabase = isConfigured
  ? createClient(url, anon, {
      auth: { persistSession: true, autoRefreshToken: true, detectSessionInUrl: false, storageKey: 'fsmvu_auth' },
      realtime: { params: { eventsPerSecond: 10 } },
    })
  : null;

/**
 * Supabase hatalarını kullanıcıya gösterilecek metne çevirir (seçili dilde).
 * Veritabanı tetikleyicilerinin Türkçe mesajları i18n/serverText.js ile EN/AR'ye çevrilir.
 */
export function errText(error, fallback) {
  const fb = fallback || serverText('İşlem başarısız oldu. Lütfen tekrar deneyin.');
  const msg = error?.message || '';
  if (!msg) return fb;
  if (/row-level security/i.test(msg)) return serverText('Bu işlem için yetkiniz yok.');
  if (/duplicate key/i.test(msg)) return serverText('Bu kayıt zaten mevcut.');
  if (/Failed to fetch|NetworkError|network/i.test(msg)) return serverText('Bağlantı hatası. İnternetinizi kontrol edin.');
  if (/JWT|expired|\bexp\b|InvalidJWT|Compact JWS/i.test(msg)) return serverText('Oturumunuzun süresi doldu. Lütfen yeniden giriş yapın.');
  if (/Bucket not found/i.test(msg)) return serverText('Dosya deposu bulunamadı. Yönetici ile iletişime geçin.');
  if (/exceeded the maximum|too large|payload/i.test(msg)) return serverText('Dosya çok büyük. Daha küçük bir dosya seçin.');
  if (/mime type|not supported|invalid_mime/i.test(msg)) return serverText('Bu dosya türü desteklenmiyor.');
  // Veritabanı tetikleyicilerinin kendi Türkçe mesajları (seçili dile çevrilerek) gösterilir
  if (/[ğüşöçıİĞÜŞÖÇ]/.test(msg) && msg.length < 160) return serverText(msg);
  // Bilinmeyen hata: kullanıcıya genel mesaj, geliştiriciye ayrıntı (F12 → Konsol)
  try { console.warn('[hata ayrıntısı]', error); } catch { /* yoksay */ }
  return fb;
}

/** Herkese açık dosya adresi üretir. */
export function publicUrl(bucket, path) {
  if (!supabase || !path) return '';
  return supabase.storage.from(bucket).getPublicUrl(path).data.publicUrl;
}
