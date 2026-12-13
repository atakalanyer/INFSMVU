import React, { useState } from 'react';
import { Image, View } from 'react-native';
import { Text } from '../src/components/T';
import { Link } from 'expo-router';
import { Button, ErrorBanner, Field, Screen, Segmented } from '../src/components/ui';
import { colors } from '../src/theme';
import { useAuth } from '../src/context/AuthContext';
import { validateEmail } from '../src/lib/validators';
import { isAdminEmail } from '../src/lib/config';

export default function Login() {
  const { signInWithPassword } = useAuth();
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [role, setRole] = useState<'student' | 'club_rep'>('student');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const [fe, setFe] = useState('');

  const submit = async () => {
    const em = validateEmail(email);
    setFe(em);
    if (em) return;
    if (!password) { setError('Parola gerekli.'); return; }
    setBusy(true); setError('');
    try { await signInWithPassword(email, password, isAdminEmail(email) ? 'student' : role); }
    catch (e: any) { setError(e.message); }
    setBusy(false);
  };
  return (
    <Screen edges={['top', 'left', 'right', 'bottom']} style={{ paddingTop: 40 }}>
      <View style={{ alignItems: 'center', gap: 8, marginBottom: 12 }}>
        <Image source={require('../assets/icon.png')} style={{ width: 84, height: 84, borderRadius: 20 }} />
        <Text style={{ fontSize: 24, fontWeight: '800', color: colors.heading }}>İNFSMVÜ</Text>
        <Text style={{ color: colors.muted, textAlign: 'center' }}>Fatih Sultan Mehmet Vakıf Üniversitesi sosyal ağı</Text>
      </View>
      <Segmented value={role} onChange={(v) => setRole(v as any)} options={[{ id: 'student', label: 'Öğrenci' }, { id: 'club_rep', label: 'Kulüp Temsilcisi' }]} />
      <Field label="Okul e-postası" placeholder="ad.soyad@stu.fsm.edu.tr" autoCapitalize="none" keyboardType="email-address" autoComplete="email" value={email} onChangeText={setEmail} error={fe} />
      <Field label="Parola" secureTextEntry autoComplete="password" value={password} onChangeText={setPassword} onSubmitEditing={submit} />
      <ErrorBanner message={error} />
      <Button title="Giriş yap" onPress={submit} loading={busy} />
      <Link href="/forgot" style={{ color: colors.primary, textAlign: 'center', fontWeight: '600', padding: 8 }}>Parolamı unuttum</Link>
      <Link href="/register" style={{ color: colors.heading, textAlign: 'center', fontWeight: '700', padding: 8 }}>Hesabın yok mu? Kayıt ol</Link>
    </Screen>
  );
}
