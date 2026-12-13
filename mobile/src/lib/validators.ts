import { isAdminEmail } from './config';

const LOCAL = "[A-Za-z0-9._%+\\-]+";
export const STUDENT_EMAIL = new RegExp(`^${LOCAL}@stu\\.fsm\\.edu\\.tr$`, 'i');

export function validateEmail(email: string): string {
  const v = (email || '').trim();
  if (!v) return 'E-posta gerekli.';
  if (!v.includes('@')) return 'Geçerli bir e-posta girin.';
  if (STUDENT_EMAIL.test(v) || isAdminEmail(v)) return '';
  return 'Okul e-postası (@stu.fsm.edu.tr) kullanmalısın.';
}
export function validatePassword(p: string): string {
  if (!p) return 'Parola gerekli.';
  if (p.length < 8) return 'Parola en az 8 karakter olmalı.';
  if (!/[A-Za-zÇĞİÖŞÜçğıöşü]/.test(p) || !/\d/.test(p)) return 'Parola harf ve rakam içermeli.';
  if (p.length > 72) return 'Parola en fazla 72 karakter olabilir.';
  return '';
}
export function validateFullName(n: string): string {
  const v = (n || '').trim();
  return v.length < 3 || !v.includes(' ') ? 'Ad ve soyadını gir.' : '';
}
export const passwordScore = (p: string) =>
  [p.length >= 8, /[a-zçğıöşü]/i.test(p), /\d/.test(p), /[A-Z]/.test(p) && /[a-z]/.test(p), /[^\w\s]/.test(p)].filter(Boolean).length;
