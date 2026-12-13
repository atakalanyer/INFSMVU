import React, { useState } from 'react';
import { useRouter } from 'expo-router';
import {  } from 'react-native';
import { Alert } from '../src/lib/alert';
import { Button, ErrorBanner, Field, Notice, Screen } from '../src/components/ui';
import { requestOtp, resetPassword } from '../src/lib/api';
import { validateEmail, validatePassword } from '../src/lib/validators';

export default function Forgot() {
  const router = useRouter();
  const [step, setStep] = useState<'email' | 'reset'>('email');
  const [email, setEmail] = useState('');
  const [code, setCode] = useState('');
  const [pw, setPw] = useState('');
  const [token, setToken] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const send = async () => {
    const e = validateEmail(email);
    if (e) { setError(e); return; }
    setBusy(true); setError('');
    try { const r = await requestOtp(email.trim().toLowerCase()); setToken(r.token); setStep('reset'); } catch (er: any) { setError(er.message); }
    setBusy(false);
  };
  const reset = async () => {
    const e = validatePassword(pw);
    if (e) { setError(e); return; }
    if (code.length !== 6) { setError('6 haneli kodu gir.'); return; }
    setBusy(true); setError('');
    try { await resetPassword({ email: email.trim().toLowerCase(), password: pw, code, token }); Alert.alert('Parolan güncellendi', 'Yeni parolanla giriş yapabilirsin.'); router.replace('/login'); }
    catch (er: any) { setError(er.message); }
    setBusy(false);
  };
  return (
    <Screen>
      <Field label="Okul e-postası" autoCapitalize="none" keyboardType="email-address" value={email} onChangeText={setEmail} editable={step === 'email'} />
      {step === 'reset' ? (<>
        <Notice message="Kod e-posta adresine gönderildi." />
        <Field label="Doğrulama kodu" keyboardType="number-pad" maxLength={6} value={code} onChangeText={(t) => setCode(t.replace(/\D/g, ''))} />
        <Field label="Yeni parola" secureTextEntry value={pw} onChangeText={setPw} hint="En az 8 karakter, harf ve rakam." />
      </>) : null}
      <ErrorBanner message={error} />
      <Button title={step === 'email' ? 'Kod gönder' : 'Parolayı güncelle'} onPress={step === 'email' ? send : reset} loading={busy} />
    </Screen>
  );
}
