/** Maps Supabase / network errors to Turkish user-facing text (mirrors the web app's errText). */
export function errText(error: unknown, fallback = 'İşlem başarısız oldu. Lütfen tekrar deneyin.'): string {
  const msg = (error as { message?: string })?.message || '';
  if (!msg) return fallback;
  if (/row-level security/i.test(msg)) return 'Bu işlem için yetkiniz yok.';
  if (/duplicate key/i.test(msg)) return 'Bu kayıt zaten mevcut.';
  if (/Failed to fetch|NetworkError|Network request failed|network/i.test(msg)) return 'Bağlantı hatası. İnternetinizi kontrol edin.';
  if (/JWT|expired|\bexp\b|InvalidJWT|Compact JWS/i.test(msg)) return 'Oturumunuzun süresi doldu. Lütfen yeniden giriş yapın.';
  if (/Bucket not found/i.test(msg)) return 'Dosya deposu bulunamadı. Yönetici ile iletişime geçin.';
  if (/exceeded the maximum|too large|payload/i.test(msg)) return 'Dosya çok büyük. Daha küçük bir dosya seçin.';
  if (/mime type|not supported|invalid_mime/i.test(msg)) return 'Bu dosya türü desteklenmiyor.';
  // Database triggers raise Turkish messages: show them as-is.
  if (/[ğüşöçıİĞÜŞÖÇ]/.test(msg) && msg.length < 160) return msg;
  return fallback;
}
