import React, { useEffect, useState } from 'react';
import {  } from 'react-native';
import { Text } from '../src/components/T';
import { useRouter } from 'expo-router';
import { Button, ErrorBanner, Field, Notice, Screen, SelectField, Segmented } from '../src/components/ui';
import { colors } from '../src/theme';
import { FACULTIES, YEAR_OPTIONS } from '../src/lib/constants';
import { OTP_RESEND_SECONDS, registerFinish, requestOtp } from '../src/lib/api';
import { passwordScore, validateEmail, validateFullName, validatePassword } from '../src/lib/validators';
import { useAuth } from '../src/context/AuthContext';

export default function Register() {
  const router = useRouter();
  const { signInWithTokens } = useAuth();
  const [step, setStep] = useState<'form' | 'code'>('form');
  const [f, setF] = useState({ name: '', email: '', password: '', faculty: '', department: '', year: '', role: 'student', club: '' });
  const [errs, setErrs] = useState<Record<string, string>>({});
  const [code, setCode] = useState('');
  const [token, setToken] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const [info, setInfo] = useState('');
  const [wait, setWait] = useState(0);
  const set = (k: string, v: string) => setF((p) => ({ ...p, [k]: v }));
  useEffect(() => { if (wait <= 0) return; const t = setTimeout(() => setWait(wait - 1), 1000); return () => clearTimeout(t); }, [wait]);

  const fac = FACULTIES.find((x) => x.name === f.faculty);
  const years = fac ? YEAR_OPTIONS[fac.level] || [] : [];

  const send = async () => {
    const e: Record<string, string> = {
      name: validateFullName(f.name), email: validateEmail(f.email), password: validatePassword(f.password),
      faculty: f.faculty ? '' : 'Fakülte seç.', department: f.department ? '' : 'Bölüm seç.',
      club: f.role === 'club_rep' && f.club.trim().length < 3 ? 'Kulüp adı en az 3 karakter.' : '',
    };
    setErrs(e);
    if (Object.values(e).some(Boolean)) return;
    setBusy(true); setError('');
    try { const r = await requestOtp(f.email.trim().toLowerCase()); setToken(r.token); setStep('code'); setWait(OTP_RESEND_SECONDS); setInfo('Doğrulama kodu e-posta adresine gönderildi.'); }
    catch (er: any) { setError(er.message); }
    setBusy(false);
  };
  const finish = async () => {
    if (code.length !== 6) { setError('6 haneli kodu gir.'); return; }
    setBusy(true); setError('');
    try {
      const r: any = await registerFinish({ email: f.email.trim().toLowerCase(), password: f.password, code, token, profile: { name: f.name.trim(), role: f.role, club: f.club.trim(), faculty: f.faculty, department: f.department, year: f.year } });
      if (r.access_token) await signInWithTokens(r);
      else router.replace('/login');
    } catch (er: any) { setError(er.message); }
    setBusy(false);
  };
  if (step === 'code') {
    return (
      <Screen>
        <Text style={{ fontSize: 18, fontWeight: '800', color: colors.heading }}>E-postanı doğrula</Text>
        <Notice message={info} />
        <Field label="Doğrulama kodu" keyboardType="number-pad" maxLength={6} value={code} onChangeText={(t) => setCode(t.replace(/\D/g, ''))} />
        <ErrorBanner message={error} />
        <Button title="Kaydı tamamla" onPress={finish} loading={busy} />
        <Button variant="ghost" title={wait > 0 ? `Tekrar gönder (${wait})` : 'Kodu tekrar gönder'} disabled={wait > 0} onPress={send} />
        <Button variant="ghost" title="Geri" onPress={() => setStep('form')} />
      </Screen>
    );
  }
  const score = passwordScore(f.password);
  return (
    <Screen>
      <Segmented value={f.role} onChange={(v) => set('role', v)} options={[{ id: 'student', label: 'Öğrenci' }, { id: 'club_rep', label: 'Kulüp Temsilcisi' }]} />
      {f.role === 'club_rep' ? <Notice message="Kulüp temsilciliği yönetici onayı gerektirir. Hesabın önce öğrenci olarak açılır." /> : null}
      <Field label="Ad soyad" value={f.name} onChangeText={(v) => set('name', v)} error={errs.name} autoComplete="name" />
      <Field label="Okul e-postası" autoCapitalize="none" keyboardType="email-address" placeholder="ad.soyad@stu.fsm.edu.tr" value={f.email} onChangeText={(v) => set('email', v)} error={errs.email} />
      <Field label="Parola" secureTextEntry value={f.password} onChangeText={(v) => set('password', v)} error={errs.password} hint={f.password ? `Güç: ${['Çok zayıf', 'Zayıf', 'Orta', 'İyi', 'Güçlü', 'Çok güçlü'][score]}` : 'En az 8 karakter, harf ve rakam içermeli.'} />
      <SelectField label="Fakülte / Yüksekokul" value={f.faculty} options={FACULTIES.map((x) => x.name)} onChange={(v) => { set('faculty', v); set('department', ''); set('year', ''); }} error={errs.faculty} />
      <SelectField label="Bölüm" value={f.department} options={fac?.departments || []} onChange={(v) => set('department', v)} error={errs.department} placeholder={fac ? 'Seç' : 'Önce fakülte seç'} />
      <SelectField label="Sınıf" value={f.year} options={years} onChange={(v) => set('year', v)} />
      {f.role === 'club_rep' ? <Field label="Kulüp adı" value={f.club} onChangeText={(v) => set('club', v)} error={errs.club} /> : null}
      <ErrorBanner message={error} />
      <Button title="Doğrulama kodu gönder" onPress={send} loading={busy} />
    </Screen>
  );
}
