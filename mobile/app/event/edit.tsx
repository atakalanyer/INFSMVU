import React, { useState } from 'react';
import { Pressable } from 'react-native';
import { Alert } from '../../src/lib/alert';
import { Text } from '../../src/components/T';
import { Image } from 'expo-image';
import { useLocalSearchParams, useRouter } from 'expo-router';
import { Button, ErrorBanner, Field, Screen, SelectField } from '../../src/components/ui';
import { colors } from '../../src/theme';
import { useClub } from '../../src/context/ClubContext';
import { useAuth } from '../../src/context/AuthContext';
import * as C from '../../src/lib/clubs';
import { EVENT_CAMPUSES, EVENT_CATEGORIES } from '../../src/lib/constants';
import { pickImages, uploadImage } from '../../src/lib/upload';
import DateTimeField from '../../src/components/DateTimeField';
import { t } from '../../src/i18n';

/** Create (club reps with a club) or edit (?id=) an event. The database (RLS + triggers) is the authority on who may do this. */
export default function EventEdit() {
  const { id } = useLocalSearchParams<{ id?: string }>();
  const router = useRouter();
  const { user } = useAuth();
  const { events, myClub, setEvents } = useClub();
  const ex = id ? events.find((e) => e.id === id) : undefined;
  const [f, setF] = useState<C.EventForm>({
    title: ex?.title || '', category: ex?.category || EVENT_CATEGORIES[0], campus: ex?.campus || EVENT_CAMPUSES[0], location: ex?.location || '', dateISO: ex?.dateISO || '',
    timeStart: ex?.timeStart?.slice(0, 5) || '', timeEnd: ex?.timeEnd?.slice(0, 5) || '', spots: ex?.spots ? String(ex.spots) : '', description: ex?.description || '', image: ex?.image || '',
  });
  const [errs, setErrs] = useState<Record<string, string>>({});
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);
  const set = (k: keyof C.EventForm, v: string) => setF((p) => ({ ...p, [k]: v }));
  if (!user) return null;
  if (!id && !myClub) return <Screen><Text style={{ color: colors.text }}>Etkinlik oluşturmak için önce kulüp panelinden kulübünü oluşturmalısın.</Text></Screen>;

  const submit = async () => {
    // Same rules and messages as the web EventFormModal.
    const e: Record<string, string> = {};
    if (f.title.trim().length < 5) e.title = t('Etkinlik adı en az 5 karakter olmalı.');
    if (!f.location.trim()) e.location = t('Yer bilgisi gerekli.');
    if (!f.dateISO) e.dateISO = t('Tarih seçin.');
    if (!f.timeStart || !f.timeEnd) e.timeStart = t('Başlangıç ve bitiş saati gerekli.');
    else if (f.timeEnd <= f.timeStart) e.timeStart = t('Bitiş saati başlangıçtan sonra olmalı.');
    if (!(Number(f.spots || 0) >= 0)) e.spots = t('Kontenjan 0 (sınırsız) veya daha büyük olmalı.');
    if (f.description.trim().length < 20) e.description = t('Açıklama en az 20 karakter olmalı.');
    setErrs(e);
    if (Object.values(e).some(Boolean)) return;
    setBusy(true); setError('');
    try {
      const clean = { ...f, title: f.title.trim(), location: f.location.trim(), description: f.description.trim() };
      const ev = id ? await C.updateEvent(id, clean) : await C.createEvent(myClub!.id, user.id, clean);
      setEvents((p) => (id ? p.map((x) => (x.id === ev.id ? ev : x)) : [...p, ev]).sort((a, b) => a.dateISO.localeCompare(b.dateISO)));
      router.replace(`/event/${ev.id}`);
    } catch (er: any) { setError(er.message); }
    setBusy(false);
  };
  const remove = () => Alert.alert('Etkinlik silinsin mi?', undefined, [{ text: 'Vazgeç', style: 'cancel' }, { text: 'Sil', style: 'destructive', onPress: async () => { try { await C.deleteEvent(id!); setEvents((p) => p.filter((x) => x.id !== id)); router.replace('/events'); } catch (er: any) { setError(er.message); } } }]);
  return (
    <Screen>
      <Field label="Etkinlik adı" value={f.title} onChangeText={(v) => set('title', v)} error={errs.title} maxLength={100} />
      <SelectField label="Kategori" value={f.category} options={EVENT_CATEGORIES} onChange={(v) => set('category', v)} />
      <SelectField label="Yerleşke" value={f.campus} options={EVENT_CAMPUSES} onChange={(v) => set('campus', v)} />
      <Field label="Salon / Yer" placeholder={t('Örn. A Blok Amfi 1')} value={f.location} onChangeText={(v) => set('location', v)} error={errs.location} />
            <DateTimeField label={t('Tarih')} mode="date" value={f.dateISO} onChange={(v) => set('dateISO', v)} error={errs.dateISO} />
      <DateTimeField label={t('Başlangıç')} mode="time" value={f.timeStart} onChange={(v) => set('timeStart', v)} error={errs.timeStart} />
      <DateTimeField label={t('Bitiş')} mode="time" value={f.timeEnd} onChange={(v) => set('timeEnd', v)} />
      <Field label="Kontenjan (0 = sınırsız)" value={String(f.spots)} onChangeText={(v) => set('spots', v.replace(/\D/g, ''))} keyboardType="number-pad" error={errs.spots} />
      <Field label="Açıklama" value={f.description} onChangeText={(v) => set('description', v)} multiline maxLength={5000} error={errs.description} />
      <Text style={{ color: colors.muted, fontSize: 12 }}>{f.description.length}/5000 — {t('Programı, konuşmacıları ve katılım koşullarını yazabilirsin.')}</Text>
      {f.image ? <Pressable onPress={() => set('image', '')}><Image source={{ uri: f.image }} style={{ height: 130, borderRadius: 12 }} /><Text style={{ textAlign: 'center', color: colors.muted }}>Kaldırmak için dokun</Text></Pressable> : <Button variant="secondary" title="Görsel seç" onPress={async () => { try { const [p] = await pickImages(false); if (p) set('image', await uploadImage(p, 'media', user.id)); } catch (er: any) { setError(er.message); } }} />}
      <ErrorBanner message={error} />
      <Button title={id ? 'Kaydet' : 'Etkinliği oluştur'} onPress={submit} loading={busy} />
      {id ? <Button variant="danger" title="Etkinliği sil" onPress={remove} /> : null}
    </Screen>
  );
}
