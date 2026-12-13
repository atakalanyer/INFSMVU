import { t } from '../i18n';

/**
 * Kurumsal e-posta kuralları (KAYIT): yalnızca @stu.fsm.edu.tr (öğrenci ve kulüp temsilcisi).
 * Daha önce @fsm.edu.tr ile açılmış hesaplar GİRİŞ yapabilir (giriş tarafı ayrı denetlenir).
 */
const LOCAL_PART = '[a-z0-9]+(?:[._-][a-z0-9]+)*';

/** Ortak yönetici hesabı: okul e-postası şartından muaf (yalnızca GİRİŞ; kayıt sunucuda yine reddedilir). */
export const ADMIN_EMAILS = ['infsmvu@gmail.com'];
export const isAdminEmail = (e = '') => ADMIN_EMAILS.includes(String(e).trim().toLowerCase());

export const STUDENT_EMAIL_REGEX = new RegExp(`^${LOCAL_PART}@stu\\.fsm\\.edu\\.tr$`, 'i');
export const ACADEMIC_EMAIL_REGEX = new RegExp(`^${LOCAL_PART}@fsm\\.edu\\.tr$`, 'i');

// eslint-disable-next-line no-unused-vars
export const requiredDomainForRole = (role) => '@stu.fsm.edu.tr';

/** E-posta uzantısından rol grubunu tahmin eder: 'student' | 'academic' | null */
export function detectRoleGroupFromEmail(email = '') {
  const value = email.trim();
  if (STUDENT_EMAIL_REGEX.test(value)) return 'student';
  if (ACADEMIC_EMAIL_REGEX.test(value)) return 'academic';
  return null;
}

/** @returns {{ valid: boolean, message: string }} */
export function validateInstitutionalEmail(email, role) {
  const value = (email || '').trim();

  if (!value) return { valid: false, message: t('val.emailRequired') };
  if (!value.includes('@')) return { valid: false, message: t('val.emailInvalid') };

  if (STUDENT_EMAIL_REGEX.test(value) || isAdminEmail(value)) return { valid: true, message: '' };
  return { valid: false, message: t('val.emailSchool', { domain: requiredDomainForRole(role) }) };
}

export function validatePassword(password) {
  if (!password) return { valid: false, message: t('val.passwordRequired') };
  if (password.length < 8) return { valid: false, message: t('val.passwordShort') };
  if (!/[A-Za-zÇĞİÖŞÜçğıöşü]/.test(password) || !/\d/.test(password)) {
    return { valid: false, message: t('val.passwordMix') };
  }
  return { valid: true, message: '' };
}

export function validateFullName(name) {
  const value = (name || '').trim();
  if (value.length < 3 || !value.includes(' ')) {
    return { valid: false, message: t('val.fullName') };
  }
  return { valid: true, message: '' };
}
