import { apiRequest } from './api';

import { serverText } from '../i18n/serverText';
export const OTP_LENGTH = 6;
export const OTP_TTL_SECONDS = 120;
export const OTP_RESEND_SECONDS = 45;

const post = (path, body, headers) =>
  apiRequest(path, { method: 'POST', body: JSON.stringify(body), headers });

/** Netlify fonksiyonu kodu üretip e-posta adresine gerçekten gönderir. Hata olursa Error fırlatır. */
export async function requestOtp(email) {
  const res = await post('/auth/otp/send', { email });
  return { expiresAt: Date.now() + (res.gecerlilik_saniye || OTP_TTL_SECONDS) * 1000, token: res.otp_token || '' };
}

export async function verifyOtp({ email, input, token }) {
  try {
    await post('/auth/otp/verify', { email, code: input, otp_token: token });
    return { ok: true };
  } catch (err) {
    return { ok: false, error: err.message || serverText('Doğrulama kodu hatalı. Lütfen tekrar deneyin.') };
  }
}

/** Giriş: e-posta + parola doğruysa oturum jetonlarını döndürür. Hatalıysa Error fırlatır. */
export const loginStart = (email, password, role) => post('/auth/giris-baslat', { email, password, role });

/** Giriş 2. adım: kod doğruysa oturum jetonlarını döndürür. */
export const loginFinish = ({ email, password, code, token, role }) =>
  post('/auth/giris-bitir', { email, password, code, otp_token: token, role });

/** Kayıt: kod doğruysa hesap + profil oluşturulur ve oturum jetonları döner. */
export const registerFinish = ({ email, password, code, token, profile }) =>
  post('/auth/kayit', { email, password, code, otp_token: token, profile });

export const resetPasswordWithCode = ({ email, password, code, token }) =>
  post('/auth/parola-sifirla', { email, password, code, otp_token: token });

export const deleteAccountWithCode = ({ code, token, accessToken }) =>
  post('/auth/hesap-sil', { code, otp_token: token }, { Authorization: `Bearer ${accessToken}` });

/** Yönetici: kişiyi engelle / engeli kaldır. */
export const blockUser = ({ userId, block, reason, accessToken }) =>
  post('/auth/kisi-engelle', { user_id: userId, engelle: block, sebep: reason || '' }, { Authorization: `Bearer ${accessToken}` });
