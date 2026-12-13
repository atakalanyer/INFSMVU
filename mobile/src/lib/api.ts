import { supabase } from './supabase';
import { API_URL } from './config';

export class ApiError extends Error {
  status: number;
  kod?: string;
  constructor(message: string, status: number, kod?: string) { super(message); this.status = status; this.kod = kod; }
}

/** Calls the existing Netlify functions (/api/auth/*). Same contract as the web app's services/api.js. */
export async function apiPost<T = any>(path: string, body: unknown, headers: Record<string, string> = {}): Promise<T> {
  let res: Response;
  try {
    res = await fetch(`${API_URL}/api${path}`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', 'x-dil': 'tr', ...headers },
      body: JSON.stringify(body),
    });
  } catch {
    throw new ApiError('Bağlantı hatası. İnternetinizi kontrol edin.', 0);
  }
  const data = await res.json().catch(() => ({}));
  if (!res.ok) throw new ApiError(data.mesaj || data.error || 'İşlem sırasında bir hata oluştu.', res.status, data.kod);
  return data as T;
}

export const OTP_TTL_SECONDS = 120;
export const OTP_RESEND_SECONDS = 45;

export async function requestOtp(email: string) {
  const r = await apiPost('/auth/otp/send', { email });
  return { token: (r.otp_token as string) || '', ttl: (r.gecerlilik_saniye as number) || OTP_TTL_SECONDS };
}
export const verifyOtp = (email: string, code: string, token: string) => apiPost('/auth/otp/verify', { email, code, otp_token: token });
export const loginStart = (email: string, password: string, role: string) => apiPost('/auth/giris-baslat', { email, password, role });
export const registerFinish = (p: { email: string; password: string; code: string; token: string; profile: Record<string, string> }) =>
  apiPost('/auth/kayit', { email: p.email, password: p.password, code: p.code, otp_token: p.token, profile: p.profile });
export const resetPassword = (p: { email: string; password: string; code: string; token: string }) =>
  apiPost('/auth/parola-sifirla', { email: p.email, password: p.password, code: p.code, otp_token: p.token });
export async function deleteAccount(code: string, token: string) {
  const { data } = await supabase.auth.getSession();
  const at = data.session?.access_token;
  if (!at) throw new ApiError('Oturum bulunamadı.', 401);
  return apiPost('/auth/hesap-sil', { code, otp_token: token }, { Authorization: `Bearer ${at}` });
}
export async function blockUserAdmin(userId: string, block: boolean, reason = '') {
  const { data } = await supabase.auth.getSession();
  const at = data.session?.access_token;
  if (!at) throw new ApiError('Oturum bulunamadı.', 401);
  return apiPost('/auth/kisi-engelle', { user_id: userId, engelle: block, sebep: reason }, { Authorization: `Bearer ${at}` });
}
