import React, { useCallback, useEffect, useState } from 'react';
import { Linking, Share, View } from 'react-native';
import { Alert } from '../../src/lib/alert';
import { Text } from '../../src/components/T';
import { Image } from 'expo-image';
import { useLocalSearchParams, useRouter } from 'expo-router';
import { Avatar, Button, Card, Chip, EmptyState, ErrorBanner, Field, Loading, Notice, Row, Screen, SectionTitle } from '../../src/components/ui';
import { colors } from '../../src/theme';
import { useClub } from '../../src/context/ClubContext';
import { useAuth } from '../../src/context/AuthContext';
import * as C from '../../src/lib/clubs';
import { formatDate, timeAgo } from '../../src/lib/mappers';
import { openConversation } from '../../src/lib/messages';
import { API_URL } from '../../src/lib/config';
import { t } from '../../src/i18n';

export default function ClubDetail() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const cid = String(id);
  const router = useRouter();
  const { user, getUser, cacheProfiles } = useAuth();
  const { clubById, events, announcements, membershipStatus, setMemberships, loading } = useClub();
  const club = clubById[cid];
  const [members, setMembers] = useState<C.Member[]>([]);
  const [positions, setPositions] = useState<C.Position[]>([]);
  const [msg, setMsg] = useState('');
  const [pos, setPos] = useState<C.Position | null>(null);
  const [form, setForm] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const load = useCallback(async () => {
    try { const [m, p] = await Promise.all([C.fetchMembers(cid), C.fetchPositions(cid)]); setMembers(m.list); cacheProfiles(m.profiles); setPositions(p); } catch (e: any) { setError(e.message); }
  }, [cid, cacheProfiles]);
  useEffect(() => { load(); }, [load]);
  if (loading && !club) return <Loading />;
  if (!club || !user) return <EmptyState title="Kulüp bulunamadı" />;
  const status = membershipStatus(cid);
  const approved = members.filter((m) => m.status === 'approved');
  const today = new Date().toISOString().slice(0, 10);
  const upcoming = events.filter((e) => e.clubId === cid && e.dateISO >= today);
  const pastEvents = events.filter((e) => e.clubId === cid && e.dateISO < today).slice(-3).reverse();
  const owner = getUser(club.ownerId);
  const openPositions = positions.filter((p) => p.isOpen);
  const message = async () => { try { router.push(`/chat/${await openConversation(club.ownerId)}`); } catch (e: any) { setError(e.message); } };

  const apply = async () => {
    setBusy(true); setError('');
    try { await C.applyToClub(cid, user.id, msg.trim(), pos ? { id: pos.id, title: pos.title } : null); setMemberships((p) => [...p, { clubId: cid, status: 'pending' }]); setForm(false); }
    catch (e: any) { setError(e.message); }
    setBusy(false);
  };
  const leave = () => Alert.alert(status === 'pending' ? 'Başvuru geri çekilsin mi?' : 'Kulüpten ayrılmak istiyor musun?', undefined, [{ text: 'Vazgeç', style: 'cancel' }, { text: 'Evet', style: 'destructive', onPress: async () => { try { await C.leaveClub(cid, user.id); setMemberships((p) => p.filter((m) => m.clubId !== cid)); load(); } catch (e: any) { setError(e.message); } } }]);

  return (
    <Screen onRefresh={load}>
      {club.cover ? <Image source={{ uri: club.cover }} style={{ height: 130, borderRadius: 14 }} contentFit="cover" /> : null}
      <Row>
        {club.logo ? <Image source={{ uri: club.logo }} style={{ width: 64, height: 64, borderRadius: 14 }} /> : <View style={{ width: 64, height: 64, borderRadius: 14, backgroundColor: colors.navy700, alignItems: 'center', justifyContent: 'center' }}><Text style={{ color: '#fff', fontSize: 26, fontWeight: '800' }}>{club.name[0]}</Text></View>}
        <View style={{ flex: 1 }}><Text style={{ fontSize: 20, fontWeight: '800', color: colors.heading }}>{club.name}{club.verified ? ' ✓' : ''}</Text>{club.tagline ? <Text style={{ color: colors.textSoft }}>{club.tagline}</Text> : null}<Row style={{ flexWrap: 'wrap' }}>{club.category ? <Chip label={t(club.category)} /> : null}{club.verified ? <Chip label={t('Onaylı kulüp')} tone="success" /> : null}<Chip label={t('{n} üye', { n: approved.length })} /></Row></View>
      </Row>
      <SectionTitle>Hakkımızda</SectionTitle>
      {club.description ? club.description.split(/\n{2,}/).map((p, i) => <Text key={i} style={{ color: colors.text, lineHeight: 22 }}>{p}</Text>) : <Text style={{ color: colors.muted }}>{t('Bu kulüp henüz tanıtım metni eklememiş.')}</Text>}
      <Row style={{ flexWrap: 'wrap' }}>
        {club.ownerId !== user.id ? <Button small variant="secondary" title="Mesaj gönder" onPress={message} /> : null}
        <Button small variant="secondary" title="Paylaş" onPress={() => Share.share({ message: `${club.name}${club.tagline ? ` — ${club.tagline}` : ''}\n${API_URL}/paylas/kulup/${club.id}` }).catch(() => {})} />
      </Row>
      <SectionTitle>Kulüp Temsilcisi</SectionTitle>
      {club.ownerId && owner && owner.name ? <Card onPress={() => router.push(`/profile/${owner.id}`)}><Row><Avatar uri={owner.avatar} name={owner.name} size={44} /><View style={{ flex: 1 }}><Text style={{ fontWeight: '700', color: colors.text }}>{owner.name}</Text><Text style={{ color: colors.muted, fontSize: 12 }}>{owner.department}</Text></View></Row></Card> : <Text style={{ color: colors.muted }}>{t('Temsilci bilgisi şu an görüntülenemiyor.')}</Text>}
      <Row style={{ flexWrap: 'wrap' }}>
        {club.instagram ? <Button small variant="ghost" title="Instagram" onPress={() => Linking.openURL(club.instagram.startsWith('http') ? club.instagram : `https://instagram.com/${club.instagram.replace('@', '')}`)} /> : null}
        {club.website ? <Button small variant="ghost" title="Web sitesi" onPress={() => Linking.openURL(club.website.startsWith('http') ? club.website : `https://${club.website}`)} /> : null}
        {club.contactEmail ? <Button small variant="ghost" title="E-posta" onPress={() => Linking.openURL(`mailto:${club.contactEmail}`)} /> : null}
      </Row>
      <ErrorBanner message={error} />
      {club.ownerId === user.id ? <Button title="Kulüp panelini aç" onPress={() => router.push('/club-panel')} /> : status === 'approved' ? (<><Notice message="Bu kulübün üyesisin ✓" /><Button variant="secondary" title="Kulüpten ayrıl" onPress={leave} /></>)
        : status === 'pending' ? (<><Notice message="Üyelik başvurun inceleniyor." /><Button variant="secondary" title="Başvuruyu geri çek" onPress={leave} /></>)
        : form ? (<Card style={{ gap: 10 }}>
            {positions.filter((p) => p.isOpen).length ? <Row style={{ flexWrap: 'wrap' }}>{positions.filter((p) => p.isOpen).map((p) => <Chip key={p.id} label={p.title} active={pos?.id === p.id} onPress={() => setPos(pos?.id === p.id ? null : p)} />)}</Row> : null}
            <Text style={{ color: colors.textSoft }}>{t('Kulüp temsilcisine kendini kısaca tanıt (isteğe bağlı). Başvurun onaylandığında bildirim alırsın.')}</Text>
            <Field label="Mesajın (isteğe bağlı)" value={msg} onChangeText={setMsg} multiline maxLength={600} />
            <Button title="Başvur" onPress={apply} loading={busy} /><Button variant="ghost" title="Vazgeç" onPress={() => setForm(false)} />
          </Card>) : <Button title="Üyelik için başvur" onPress={() => setForm(true)} />}
      {openPositions.length ? (<>
        <SectionTitle>Pozisyon ilanları</SectionTitle>
        {openPositions.map((p) => <Card key={p.id}><Row><View style={{ flex: 1 }}><Text style={{ fontWeight: '700', color: colors.text }}>{p.title}</Text>{p.description ? <Text style={{ color: colors.textSoft, fontSize: 13 }}>{p.description}</Text> : null}</View>{club.ownerId !== user.id && !status ? <Button small variant="secondary" title="Başvur" onPress={() => { setPos(p); setForm(true); }} /> : null}</Row></Card>)}
      </>) : null}
      <SectionTitle>Yaklaşan etkinlikler</SectionTitle>
      {upcoming.length ? upcoming.map((e) => <Card key={e.id} onPress={() => router.push(`/event/${e.id}`)}><Text style={{ fontWeight: '700', color: colors.heading }}>{e.title}</Text><Text style={{ color: colors.muted }}>{formatDate(e.dateISO)} · {e.location}</Text></Card>) : <Text style={{ color: colors.muted }}>{t('Şu an planlanmış etkinlik yok.')}</Text>}
      {pastEvents.length ? <Text style={{ color: colors.muted }}>{t('Geçmiş')}: {pastEvents.map((e) => e.title).join(' · ')}</Text> : null}
      <SectionTitle>Duyurular</SectionTitle>
      {announcements.filter((a) => a.clubId === cid).length === 0 ? <Text style={{ color: colors.muted }}>{t('Henüz duyuru yok')}.</Text> : null}
      {announcements.filter((a) => a.clubId === cid).slice(0, 5).map((a) => <Card key={a.id}><Text style={{ fontWeight: '700', color: colors.text }}>{a.title}</Text><Text style={{ color: colors.textSoft }}>{a.body}</Text><Text style={{ color: colors.muted, fontSize: 12 }}>{timeAgo(a.createdAt)}</Text></Card>)}
      <SectionTitle>Üyeler ({approved.length})</SectionTitle>
      {approved.length === 0 ? <Text style={{ color: colors.muted }}>{t('Henüz onaylı üye yok.')}</Text> : null}
      {approved.map((m) => { const u = getUser(m.userId); return <Row key={m.userId} style={{ paddingVertical: 4 }}><Avatar uri={u.avatar} name={u.name} size={34} /><Text style={{ color: colors.text }} onPress={() => router.push(`/profile/${m.userId}`)}>{u.name}{m.positionTitle ? ` · ${m.positionTitle}` : ''}</Text></Row>; })}
    </Screen>
  );
}
