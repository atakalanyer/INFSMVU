import React, { useState } from 'react';
import { Pressable, View } from 'react-native';
import { Text } from '../src/components/T';
import { useRouter } from 'expo-router';
import { Avatar, Button, Chip, ErrorBanner, Field, Row, Screen, SelectField } from '../src/components/ui';
import { colors } from '../src/theme';
import { useAuth } from '../src/context/AuthContext';
import { FACULTIES, SKILL_CATEGORIES, YEAR_OPTIONS } from '../src/lib/constants';
import { pickImages, takePhoto, uploadImage } from '../src/lib/upload';
import { Alert } from 'react-native';
import { Image } from 'expo-image';

export default function EditProfile() {
  const { user, updateProfile } = useAuth();
  const router = useRouter();
  const [f, setF] = useState({
    name: user?.name || '', headline: user?.headline || '', bio: user?.bio || '', faculty: user?.faculty || '', department: user?.department || '',
    year: user?.year || '', phone: user?.phone || '', github: user?.github || '', linkedin: user?.linkedin || '', avatar: user?.avatar || '', cover: user?.cover || '',
  });
  const [skills, setSkills] = useState<string[]>(user?.skills || []);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const [cat, setCat] = useState(SKILL_CATEGORIES[0].id);
  if (!user) return null;
  const set = (k: string, v: string) => setF((p) => ({ ...p, [k]: v }));
  const fac = FACULTIES.find((x) => x.name === f.faculty);

  const photo = (kind: 'avatar' | 'cover') => Alert.alert(kind === 'avatar' ? 'Profil fotoğrafı' : 'Kapak fotoğrafı', undefined, [
    { text: 'Galeri', onPress: async () => { try { const [p] = await pickImages(false); if (p) set(kind, await uploadImage(p, kind === 'avatar' ? 'avatars' : 'covers', user.id)); } catch (e: any) { setError(e.message); } } },
    { text: 'Kamera', onPress: async () => { try { const p = await takePhoto(); if (p) set(kind, await uploadImage(p, kind === 'avatar' ? 'avatars' : 'covers', user.id)); } catch (e: any) { setError(e.message); } } },
    { text: 'Kaldır', style: 'destructive', onPress: () => set(kind, '') },
    { text: 'Vazgeç', style: 'cancel' },
  ]);
  const save = async () => {
    if (f.name.trim().length < 2) { setError('Ad soyad gerekli.'); return; }
    setBusy(true); setError('');
    try { await updateProfile({ ...f, name: f.name.trim(), skills }); router.back(); } catch (e: any) { setError(e.message); }
    setBusy(false);
  };
  const toggle = (s: string) => setSkills((a) => (a.includes(s) ? a.filter((x) => x !== s) : a.length >= 20 ? a : [...a, s]));
  return (
    <Screen>
      <Pressable onPress={() => photo('cover')}>{f.cover ? <Image source={{ uri: f.cover }} style={{ height: 110, borderRadius: 12 }} contentFit="cover" /> : <View style={{ height: 80, borderRadius: 12, backgroundColor: colors.navy700, alignItems: 'center', justifyContent: 'center' }}><Text style={{ color: '#fff' }}>Kapak fotoğrafı ekle</Text></View>}</Pressable>
      <Pressable onPress={() => photo('avatar')} style={{ alignSelf: 'flex-start' }}><Avatar uri={f.avatar} name={f.name} size={84} /><Text style={{ color: colors.primary, fontWeight: '700', marginTop: 4 }}>Fotoğrafı değiştir</Text></Pressable>
      <Field label="Ad soyad" value={f.name} onChangeText={(v) => set('name', v)} maxLength={80} />
      <Field label="Başlık" value={f.headline} onChangeText={(v) => set('headline', v)} maxLength={100} placeholder="Örn. Bilgisayar Mühendisliği öğrencisi" />
      <Field label="Hakkında" value={f.bio} onChangeText={(v) => set('bio', v)} multiline maxLength={600} />
      <SelectField label="Fakülte" value={f.faculty} options={FACULTIES.map((x) => x.name)} onChange={(v) => { set('faculty', v); set('department', ''); set('year', ''); }} />
      <SelectField label="Bölüm" value={f.department} options={fac?.departments || []} onChange={(v) => set('department', v)} />
      <SelectField label="Sınıf" value={f.year} options={fac ? YEAR_OPTIONS[fac.level] || [] : []} onChange={(v) => set('year', v)} />
      <Field label="Telefon (yalnızca izin verdiklerine görünür)" keyboardType="phone-pad" value={f.phone} onChangeText={(v) => set('phone', v)} />
      <Field label="GitHub" autoCapitalize="none" value={f.github} onChangeText={(v) => set('github', v)} />
      <Field label="LinkedIn" autoCapitalize="none" value={f.linkedin} onChangeText={(v) => set('linkedin', v)} />
      <Text style={{ fontWeight: '700', color: colors.textSoft }}>Yetenekler ({skills.length}/20)</Text>
      <Row style={{ flexWrap: 'wrap' }}>{skills.map((s) => <Chip key={s} label={`${s} ✕`} active onPress={() => toggle(s)} />)}</Row>
      <Row style={{ flexWrap: 'wrap' }}>{SKILL_CATEGORIES.map((c) => <Chip key={c.id} label={c.label} active={cat === c.id} onPress={() => setCat(c.id)} />)}</Row>
      <Row style={{ flexWrap: 'wrap' }}>{SKILL_CATEGORIES.find((c) => c.id === cat)!.skills.filter((s) => !skills.includes(s)).map((s) => <Chip key={s} label={s} onPress={() => toggle(s)} />)}</Row>
      <ErrorBanner message={error} />
      <Button title="Kaydet" onPress={save} loading={busy} />
    </Screen>
  );
}
