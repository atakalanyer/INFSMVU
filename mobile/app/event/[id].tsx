import React, { useEffect, useState } from 'react';
import { Linking, Share, View } from 'react-native';
import { Alert } from '../../src/lib/alert';
import { Text } from '../../src/components/T';
import { Image } from 'expo-image';
import { useLocalSearchParams, useRouter } from 'expo-router';
import { Avatar, Button, Card, EmptyState, ErrorBanner, Row, Screen, SectionTitle } from '../../src/components/ui';
import { colors } from '../../src/theme';
import { useClub } from '../../src/context/ClubContext';
import { useAuth } from '../../src/context/AuthContext';
import { participantsOf } from '../../src/lib/clubs';
import { formatDate } from '../../src/lib/mappers';
import { API_URL } from '../../src/lib/config';
import { t } from '../../src/i18n';

export default function EventDetail() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const eid = String(id);
  const router = useRouter();
  const { user, getUser, cacheProfiles } = useAuth();
  const { events, clubById, isRegistered, toggleRegistration } = useClub();
  const e = events.find((x) => x.id === eid);
  const [people, setPeople] = useState<string[]>([]);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const mine = !!e && e.ownerId === user?.id;
  useEffect(() => { if (mine) participantsOf(eid).then((p) => { cacheProfiles(p); setPeople(p.map((x: any) => x.id)); }).catch(() => {}); }, [mine, eid, cacheProfiles]);
  if (!e) return <EmptyState title="Etkinlik bulunamadı" />;
  const club = clubById[e.clubId];
  const reg = isRegistered(eid);
  const full = e.spots > 0 && e.registered >= e.spots && !reg;
  const past = e.dateISO < new Date().toISOString().slice(0, 10);
  const toggle = async () => { setBusy(true); setError(''); try { await toggleRegistration(eid); } catch (er: any) { setError(er.message); } setBusy(false); };
  // Add to calendar: Google Calendar's template link (works on every phone; the web downloads an .ics file instead).
  const addToCalendar = () => {
    const [y, m, d] = e.dateISO.split('-');
    const hhmm = (s: string | undefined, fb: string) => (s || fb).slice(0, 5).replace(':', '') + '00';
    const start = `${y}${m}${d}T${hhmm(e.timeStart, '09:00')}`; const end = `${y}${m}${d}T${hhmm(e.timeEnd, e.timeStart || '10:00')}`;
    const q = new URLSearchParams({ action: 'TEMPLATE', text: e.title, dates: `${start}/${end}`, details: (e.description || '').slice(0, 500), location: [e.campus, e.location].filter(Boolean).join(' - '), ctz: 'Europe/Istanbul' });
    Linking.openURL(`https://calendar.google.com/calendar/render?${q.toString()}`).catch(() => setError(t('Takvim açılamadı.')));
  };
  const pct = e.spots > 0 ? Math.min(100, Math.round((e.registered / e.spots) * 100)) : 0;
  return (
    <Screen>
      {e.image ? <Image source={{ uri: e.image }} style={{ height: 180, borderRadius: 14 }} contentFit="cover" /> : null}
      <Text style={{ color: colors.primary, fontWeight: '700' }}>{formatDate(e.dateISO)}{e.timeStart ? ` · ${e.timeStart}${e.timeEnd ? ` - ${e.timeEnd}` : ''}` : ''}</Text>
      <Text style={{ fontSize: 22, fontWeight: '800', color: colors.heading }}>{e.title}</Text>
      {club ? <Text style={{ color: colors.primary, fontWeight: '600' }} onPress={() => router.push(`/club/${club.id}`)}>{club.name}</Text> : null}
      {past ? <Text style={{ color: colors.danger, fontWeight: '700' }}>{t('Sona erdi')}</Text> : null}
      <Text style={{ color: colors.textSoft }}>{[e.category ? t(e.category) : '', e.campus ? t(e.campus) : t('Yerleşke belirtilmedi'), e.location].filter(Boolean).join(' · ')}</Text>
      {(e.description || t('Bu etkinlik için açıklama eklenmemiş.')).split(/\n{2,}/).map((p, i) => <Text key={i} style={{ color: colors.text, lineHeight: 22 }}>{p}</Text>)}
      {e.spots > 0 ? (<View style={{ gap: 4 }}><View style={{ flexDirection: 'row', justifyContent: 'space-between' }}><Text style={{ color: colors.muted, fontSize: 12 }}>{t('Doluluk')}</Text><Text style={{ color: colors.muted, fontSize: 12 }}>{e.registered} / {e.spots} (%{pct})</Text></View><View style={{ height: 8, borderRadius: 4, backgroundColor: colors.surface2 }}><View style={{ height: 8, borderRadius: 4, width: `${pct}%`, backgroundColor: pct >= 100 ? colors.danger : colors.primary }} /></View></View>) : <Text style={{ color: colors.textSoft }}>{e.registered} {t('katılımcı')} · {t('Kontenjan sınırı yok')}</Text>}
      <ErrorBanner message={error} />
      {!past && !mine ? <Button title={reg ? 'Kaydın var (vazgeç)' : full ? 'Kontenjan doldu' : 'Etkinliğe Kayıt Ol'} variant={reg ? 'secondary' : 'primary'} disabled={full} onPress={toggle} loading={busy} /> : null}
      {reg && !mine ? <Button variant="ghost" title="Katılım belgesi" onPress={() => router.push(`/certificate/${eid}`)} /> : null}
      {reg && !mine ? <Button variant="secondary" title="Yoklama kodunu gir" onPress={() => router.push(`/checkin/${eid}`)} /> : null}
      {past ? <Text style={{ color: colors.muted, textAlign: 'center' }}>{t('Etkinlik sona erdi')}</Text> : null}
      <Row>
        <View style={{ flex: 1 }}><Button variant="secondary" title="Takvime ekle" onPress={addToCalendar} /></View>
        <View style={{ flex: 1 }}><Button variant="secondary" title="Paylaş" onPress={() => Share.share({ message: `${e.title}\n${formatDate(e.dateISO)} · ${e.campus} — ${club?.name || ''}\n${API_URL}/paylas/etkinlik/${e.id}` }).catch(() => {})} /></View>
      </Row>
      {mine ? (<>
        <SectionTitle>Etkinlik yönetimi</SectionTitle>
        <Button variant="secondary" title="Düzenle" onPress={() => router.push(`/event/edit?id=${eid}`)} />
        <Button variant="secondary" title="Yoklama kodu / QR bağlantısı" onPress={() => router.push(`/checkin/${eid}?manage=1`)} />
        <SectionTitle>Katılımcılar ({people.length})</SectionTitle>
        {people.map((p) => { const u = getUser(p); return <Row key={p}><Avatar uri={u.avatar} name={u.name} size={32} /><Text style={{ color: colors.text }}>{u.name} <Text style={{ color: colors.muted }}>{u.department}</Text></Text></Row>; })}
      </>) : null}
    </Screen>
  );
}
