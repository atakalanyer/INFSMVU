import React, { useCallback, useEffect, useState } from 'react';
import { Pressable, ScrollView, View } from 'react-native';
import { Alert } from '../src/lib/alert';
import { Text } from '../src/components/T';
import { Image } from 'expo-image';
import { useLocalSearchParams, useRouter } from 'expo-router';
import { Avatar, Button, Card, Chip, EmptyState, ErrorBanner, Field, Notice, Row, Screen, SectionTitle, Segmented, SelectField } from '../src/components/ui';
import { colors } from '../src/theme';
import { useClub } from '../src/context/ClubContext';
import { useAuth } from '../src/context/AuthContext';
import * as C from '../src/lib/clubs';
import { formatDate, timeAgo } from '../src/lib/mappers';
import { pickImages, uploadImage } from '../src/lib/upload';
import { t } from '../src/i18n';

// Same values as the web ClubPanelPage (database values; shown translated).
const CLUB_CATEGORIES = ['Yazılım & Teknoloji', 'Bilim & Mühendislik', 'Sanat & Tasarım', 'Spor', 'Sosyal Sorumluluk', 'Girişimcilik', 'Kültür & Edebiyat', 'Müzik & Sahne', 'Diğer'];
const SLUG: Record<string, string> = { tanitim: 'profile', etkinlikler: 'events', duyurular: 'announcements', pozisyonlar: 'positions', uyeler: 'members' };
const confirm = (title: string, ok: string, run: () => void) => Alert.alert(t(title), undefined, [{ text: t('Vazgeç'), style: 'cancel' }, { text: t(ok), style: 'destructive', onPress: run }]);

/** Club representative panel (web ClubPanelPage): stats header, 5 tabs — profile, events (+attendees), announcements, positions, members. RLS/triggers enforce access server-side. */
export default function ClubPanel() {
  const router = useRouter();
  const { sekme } = useLocalSearchParams<{ sekme?: string }>();
  const { user, getUser, cacheProfiles } = useAuth();
  const { myClub, events, announcements, setClubs, setAnnouncements, setEvents, refresh } = useClub();
  const [tab, setTab] = useState(SLUG[String(sekme || '')] || 'profile');
  const [name, setName] = useState('');
  const [prof, setProf] = useState({ name: '', tagline: '', description: '', category: '', instagram: '', website: '', contactEmail: '', logo: '', cover: '' });
  const [ann, setAnn] = useState({ title: '', body: '' });
  const [members, setMembers] = useState<C.Member[]>([]);
  const [mFilter, setMFilter] = useState('pending');
  const [positions, setPositions] = useState<C.Position[]>([]);
  const [pos, setPos] = useState({ title: '', description: '' });
  const [attendees, setAttendees] = useState<{ ev: string; list: any[] } | null>(null);
  const [error, setError] = useState('');
  const [info, setInfo] = useState('');
  const [busy, setBusy] = useState(false);

  useEffect(() => { if (myClub) setProf({ name: myClub.name, tagline: myClub.tagline, description: myClub.description, category: myClub.category, instagram: myClub.instagram, website: myClub.website, contactEmail: myClub.contactEmail, logo: myClub.logo, cover: myClub.cover }); }, [myClub]);
  const loadPeople = useCallback(async () => {
    if (!myClub) return;
    try { const [m, p] = await Promise.all([C.fetchMembers(myClub.id), C.fetchPositions(myClub.id)]); setMembers(m.list); cacheProfiles(m.profiles); setPositions(p); } catch (e: any) { setError(e.message); }
  }, [myClub, cacheProfiles]);
  useEffect(() => { loadPeople(); }, [loadPeople]);
  if (!user) return null;
  const run = async (fn: () => Promise<void>, ok?: string) => { setBusy(true); setError(''); setInfo(''); try { await fn(); if (ok) setInfo(ok); } catch (e: any) { setError(e.message); } setBusy(false); };

  if (user.role !== 'club_rep' && !user.isAdmin) return <EmptyState title="Bu alan yalnızca kulüp temsilcileri içindir" text="Temsilcilik için kayıt sırasında başvuru yapabilirsin; yönetici onayı gerekir." />;
  if (!myClub) {
    return (
      <Screen>
        <Text style={{ fontSize: 18, fontWeight: '800', color: colors.heading }}>{t('Kulübünü oluştur')}</Text>
        <Text style={{ color: colors.textSoft }}>{t('Henüz bir kulübün yok. Kulübünün adını girerek başla.')}</Text>
        <Field label="Kulüp adı" value={name} onChangeText={(v) => { setName(v); setError(''); }} />
        <ErrorBanner message={error} />
        <Button title="Kulübü oluştur" loading={busy} onPress={() => run(async () => { if (name.trim().length < 3) throw new Error(t('Kulüp adı en az 3 karakter olmalı.')); const c = await C.createMyClub(user.id, name.trim(), user.email); setClubs((p) => [...p, c]); })} />
      </Screen>
    );
  }
  const mine = events.filter((e) => e.ownerId === user.id || e.clubId === myClub.id);
  const myAnns = announcements.filter((a) => a.clubId === myClub.id);
  const pending = members.filter((m) => m.status === 'pending');
  const totalRegs = mine.reduce((n, e) => n + e.registered, 0);
  const introduced = (myClub.description || '').length >= 40;
  const img = (kind: 'logo' | 'cover') => run(async () => {
    const [p] = await pickImages(false);
    if (!p) return;
    const url = await uploadImage(p, kind === 'logo' ? 'avatars' : 'covers', user.id);
    setProf((x) => ({ ...x, [kind]: url }));
  });
  const tabs = [{ id: 'profile', label: 'Tanıtım' }, { id: 'events', label: 'Etkinlikler' }, { id: 'announcements', label: 'Duyurular' }, { id: 'positions', label: 'Pozisyonlar' }, { id: 'members', label: `Üyeler${pending.length ? ` (${pending.length})` : ''}` }];
  const stat = (n: number, l: string) => <View style={{ flex: 1, alignItems: 'center' }}><Text style={{ fontSize: 20, fontWeight: '800', color: colors.heading }}>{n}</Text><Text style={{ color: colors.muted, fontSize: 11, textAlign: 'center' }}>{t(l)}</Text></View>;

  return (
    <Screen onRefresh={() => { refresh(); loadPeople(); }}>
      <Card style={{ gap: 10 }}>
        <Row>
          {myClub.logo ? <Image source={{ uri: myClub.logo }} style={{ width: 56, height: 56, borderRadius: 14 }} /> : <View style={{ width: 56, height: 56, borderRadius: 14, backgroundColor: colors.primarySoft }} />}
          <View style={{ flex: 1 }}>
            <Text style={{ color: colors.muted, fontSize: 12 }}>{t('Kulüp Yönetim Paneli')}</Text>
            <Text style={{ fontSize: 20, fontWeight: '800', color: colors.heading }}>{myClub.name}</Text>
            <Text onPress={() => router.push(`/club/${myClub.id}`)} accessibilityRole="link" style={{ color: colors.primary, fontWeight: '700' }}>{t('Herkese açık sayfamı gör')}</Text>
          </View>
        </Row>
        <Row>{stat(mine.length, 'Etkinlik')}{stat(totalRegs, 'Etkinlik kaydı')}{stat(pending.length, 'Bekleyen başvuru')}{stat(myAnns.length, 'Duyuru')}</Row>
      </Card>
      {!introduced ? <Notice message={t('Kulübün henüz tanıtılmamış. “Kulüp Tanıtımı” sekmesinde kulübünü anlat; öğrenciler seni “Kulüpler” sayfasında görüp üye olabilsin.')} /> : null}
      <ScrollView horizontal showsHorizontalScrollIndicator={false}><Row>{tabs.map((x) => <Chip key={x.id} label={t(x.label)} active={tab === x.id} onPress={() => { setTab(x.id); setError(''); setInfo(''); }} />)}</Row></ScrollView>
      <ErrorBanner message={error} /><Notice message={info} />

      {tab === 'events' ? (<>
        <Text style={{ color: colors.textSoft }}>{t('Oluşturduğun etkinlikler tüm öğrencilerin “Etkinlikler” sayfasında yayınlanır.')}</Text>
        <Button title="Yeni Etkinlik Oluştur" onPress={() => router.push('/event/edit')} />
        {mine.length === 0 ? <EmptyState title="Henüz etkinlik oluşturmadın" text="İlk etkinliğini oluştur; öğrenciler kayıt olunca katılımcı listesi burada görünür." /> : mine.map((e) => {
          const pct = e.spots > 0 ? Math.min(100, Math.round((e.registered / e.spots) * 100)) : 0;
          return (
            <Card key={e.id} style={{ gap: 6 }}>
              <Text onPress={() => router.push(`/event/${e.id}`)} accessibilityRole="link" style={{ fontWeight: '800', color: colors.heading }}>{e.title}</Text>
              <Text style={{ color: colors.muted, fontSize: 12 }}>{formatDate(e.dateISO)}{e.timeStart ? ` · ${e.timeStart.slice(0, 5)}` : ''} · {e.campus} ({e.location})</Text>
              {e.spots > 0 ? <View style={{ height: 6, borderRadius: 3, backgroundColor: colors.surface2 }}><View style={{ height: 6, borderRadius: 3, width: `${pct}%`, backgroundColor: colors.primary }} /></View> : null}
              <Text style={{ color: colors.textSoft, fontSize: 12 }}>{e.registered}{e.spots > 0 ? ` / ${e.spots}` : ''} {t('kayıt')}</Text>
              <Row style={{ flexWrap: 'wrap' }}>
                <Button small variant="secondary" title="Katılımcılar" onPress={() => run(async () => { const l = await C.participantsOf(e.id); cacheProfiles(l as any); setAttendees(attendees?.ev === e.id ? null : { ev: e.id, list: l as any[] }); })} />
                <Button small variant="secondary" title="Düzenle" onPress={() => router.push(`/event/edit?id=${e.id}`)} />
                <Button small variant="ghost" title="Etkinliği sil" onPress={() => confirm('Bu etkinlik ve tüm kayıtları silinsin mi?', 'Sil', () => run(async () => { await C.deleteEvent(e.id); setEvents((p) => p.filter((x) => x.id !== e.id)); }))} />
              </Row>
              {attendees?.ev === e.id ? (attendees.list.length === 0 ? <Text style={{ color: colors.muted }}>{t('Henüz kayıtlı katılımcı yok. Öğrenciler etkinliğe kayıt oldukça burada listelenir.')}</Text> : attendees.list.map((p: any, i: number) => {
                const u = getUser(p.id);
                return <Pressable key={p.id} onPress={() => router.push(`/profile/${p.id}`)}><Row style={{ paddingVertical: 3 }}><Text style={{ color: colors.muted, width: 22 }}>{i + 1}</Text><Avatar uri={u.avatar} name={u.name} size={30} /><Text style={{ color: colors.text, flex: 1 }}>{u.name} <Text style={{ color: colors.muted }}>{[u.department, u.year].filter(Boolean).join(' · ')}</Text></Text></Row></Pressable>;
              })) : null}
            </Card>
          );
        })}
      </>) : null}

      {tab === 'announcements' ? (<>
        <SectionTitle>Kulüp duyurusu yayınla</SectionTitle>
        <Text style={{ color: colors.textSoft }}>{t('Duyurun tüm öğrencilerin akışında, kulüp adın ve “Kulüp Duyurusu” etiketiyle öne çıkarılarak görünür.')}</Text>
        <Field label="Başlık" value={ann.title} onChangeText={(v) => setAnn({ ...ann, title: v })} maxLength={140} />
        <Field label="Duyuru metni" value={ann.body} onChangeText={(v) => setAnn({ ...ann, body: v })} multiline maxLength={3000} />
        <Text style={{ color: colors.muted, fontSize: 12 }}>{ann.body.length}/3000</Text>
        <Button title="Yayınla" loading={busy} onPress={() => run(async () => {
          if (ann.title.trim().length < 3) throw new Error(t('Başlık en az 3 karakter olmalı.'));
          if (ann.body.trim().length < 10) throw new Error(t('Duyuru metni en az 10 karakter olmalı.'));
          const a = await C.publishAnnouncement(myClub.id, user.id, ann.title.trim(), ann.body.trim()); setAnnouncements((p) => [a, ...p]); setAnn({ title: '', body: '' });
        })} />
        <SectionTitle>Yayınladığın duyurular</SectionTitle>
        {myAnns.length === 0 ? <EmptyState title="Henüz duyuru yok" text="İlk duyurunu yukarıdaki formdan yayınla." /> : myAnns.map((a) => (
          <Card key={a.id} style={{ gap: 4 }}>
            <Text style={{ fontWeight: '700', color: colors.text }}>{a.title}</Text><Text style={{ color: colors.textSoft }}>{a.body}</Text>
            <Row style={{ justifyContent: 'space-between' }}><Text style={{ color: colors.muted, fontSize: 12 }}>{timeAgo(a.createdAt)}</Text><Pressable onPress={() => confirm('Duyuru silinsin mi?', 'Sil', () => run(async () => { await C.deleteAnnouncement(a.id); setAnnouncements((p) => p.filter((x) => x.id !== a.id)); }))} accessibilityRole="button"><Text style={{ color: colors.danger, fontWeight: '700' }}>{t('Sil')}</Text></Pressable></Row>
          </Card>
        ))}
      </>) : null}

      {tab === 'positions' ? (<>
        <SectionTitle>Pozisyon ilanları</SectionTitle>
        <Text style={{ color: colors.textSoft }}>{t('Örn. “Sosyal medya sorumlusu”, “Grafik tasarımcı”. Öğrenciler kulüp sayfandan bu pozisyonlara başvurur; başvuru sana bildirim, telefon bildirimi ve e-posta olarak ulaşır.')}</Text>
        <Field placeholder="Pozisyon adı (ör. Sosyal medya sorumlusu)" value={pos.title} onChangeText={(v) => setPos({ ...pos, title: v })} maxLength={80} />
        <Field placeholder="Kısa açıklama: ne yapacak, kimleri arıyorsunuz?" value={pos.description} onChangeText={(v) => setPos({ ...pos, description: v })} multiline maxLength={600} />
        <Button title="İlanı yayınla" loading={busy} onPress={() => run(async () => { if (pos.title.trim().length < 3) throw new Error(t('Pozisyon adı en az 3 karakter olmalı.')); await C.addPosition(myClub.id, pos.title.trim(), pos.description.trim()); setPos({ title: '', description: '' }); await loadPeople(); })} />
        {positions.length === 0 ? <EmptyState title="Henüz pozisyon ilanı yok" /> : positions.map((p) => (
          <Card key={p.id} style={{ gap: 4 }}>
            <Text style={{ fontWeight: '800', color: colors.heading }}>{p.title}</Text>
            {p.description ? <Text style={{ color: colors.textSoft }}>{p.description}</Text> : null}
            <Row><Chip label={p.isOpen ? t('Açık') : t('Kapalı')} tone={p.isOpen ? 'success' : undefined} />
              <Button small variant="secondary" title={p.isOpen ? 'Kapat' : 'Yeniden aç'} onPress={() => run(async () => { await C.setPositionOpen(p.id, !p.isOpen); await loadPeople(); })} />
              <Button small variant="ghost" title="Sil" onPress={() => confirm('İlan silinsin mi?', 'Sil', () => run(async () => { await C.deletePosition(p.id); await loadPeople(); }))} /></Row>
          </Card>
        ))}
      </>) : null}

      {tab === 'members' ? (<>
        <SectionTitle>Üyelik başvuruları ve üyeler</SectionTitle>
        <ScrollView horizontal showsHorizontalScrollIndicator={false}><Row>{[['pending', 'Bekleyenler'], ['approved', 'Üyeler'], ['rejected', 'Reddedilenler'], ['all', 'Tümü']].map(([id, l]) => <Chip key={id} label={t(l)} active={mFilter === id} onPress={() => setMFilter(id)} />)}</Row></ScrollView>
        {(() => {
          const shown = members.filter((m) => mFilter === 'all' || m.status === mFilter);
          if (!shown.length) return <EmptyState title="Bu filtrede kayıt yok" text="Öğrenciler kulüp sayfandan üyelik başvurusu yaptıkça burada görünür." />;
          return shown.map((m) => {
            const u = getUser(m.userId);
            const review = (s: 'approved' | 'rejected' | 'removed') => run(async () => { await C.reviewMembership(myClub.id, m.userId, s); await loadPeople(); });
            return (
              <Card key={m.userId} style={{ gap: 6 }}>
                <Row><Avatar uri={u.avatar} name={u.name} size={40} />
                  <View style={{ flex: 1 }}>
                    <Text onPress={() => router.push(`/profile/${m.userId}`)} style={{ fontWeight: '700', color: colors.text }}>{u.name}</Text>
                    {m.positionTitle ? <Text style={{ color: colors.primary, fontSize: 12, fontWeight: '700' }}>{m.positionTitle}</Text> : null}
                    <Text style={{ color: colors.muted, fontSize: 12 }}>{[u.department, u.year].filter(Boolean).join(' · ')} · {timeAgo(m.createdAt)}</Text>
                  </View>
                  <Chip label={m.status === 'approved' ? t('Üye') : m.status === 'pending' ? t('Bekliyor') : t('Reddedildi')} tone={m.status === 'approved' ? 'success' : undefined} />
                </Row>
                {m.message ? <Text style={{ color: colors.textSoft }}>“{m.message}”</Text> : null}
                <Row style={{ flexWrap: 'wrap' }}>
                  <Button small variant="secondary" title="Mesaj" onPress={() => run(async () => { const { openConversation } = await import('../src/lib/messages'); router.push(`/chat/${await openConversation(m.userId)}`); })} />
                  {m.status === 'pending' ? <><Button small title="Kabul" onPress={() => review('approved')} /><Button small variant="secondary" title="Reddet" onPress={() => review('rejected')} /></> : null}
                  {m.status === 'approved' ? <Button small variant="ghost" title="Çıkar" onPress={() => confirm('Üyelikten çıkarılsın mı?', 'Çıkar', () => review('removed'))} /> : null}
                </Row>
              </Card>
            );
          });
        })()}
      </>) : null}

      {tab === 'profile' ? (<>
        <SectionTitle>Kulüp tanıtım sayfası</SectionTitle>
        <Text style={{ color: colors.textSoft }}>{t('Bu bilgiler “Kulüpler” sayfasında tüm öğrencilere gösterilir. Kulübünün ne olduğunu, ne yaptığını ve nasıl katılınacağını anlat.')}</Text>
        {prof.cover ? <Image source={{ uri: prof.cover }} style={{ height: 100, borderRadius: 12 }} /> : null}
        <Row>{prof.logo ? <Image source={{ uri: prof.logo }} style={{ width: 44, height: 44, borderRadius: 10 }} /> : null}<Button small variant="secondary" title="Logo seç" onPress={() => img('logo')} /><Button small variant="secondary" title="Kapak seç" onPress={() => img('cover')} /></Row>
        <Field label="Kulüp adı" value={prof.name} onChangeText={(v) => setProf({ ...prof, name: v })} maxLength={80} />
        <SelectField label="Kategori" value={prof.category} options={CLUB_CATEGORIES} onChange={(v) => setProf({ ...prof, category: v })} placeholder={t('Kategori seçin')} />
        <Field label="Kısa slogan" placeholder={t('Örn. Kodla, üret, paylaş.')} value={prof.tagline} onChangeText={(v) => setProf({ ...prof, tagline: v })} maxLength={140} />
        <Field label="Kulüp nedir? Neler yapar?" placeholder={t('Amacınız, yaptığınız etkinlikler, kimlerin katılabileceği, toplantı günleri…')} value={prof.description} onChangeText={(v) => setProf({ ...prof, description: v })} multiline maxLength={3000} />
        <Text style={{ color: colors.muted, fontSize: 12 }}>{prof.description.length}/3000</Text>
        <Field label="Instagram" placeholder="https://instagram.com/…" value={prof.instagram} onChangeText={(v) => setProf({ ...prof, instagram: v })} autoCapitalize="none" keyboardType="url" />
        <Field label="Web sitesi" placeholder="https://…" value={prof.website} onChangeText={(v) => setProf({ ...prof, website: v })} autoCapitalize="none" keyboardType="url" />
        <Field label="İletişim e-postası" value={prof.contactEmail} onChangeText={(v) => setProf({ ...prof, contactEmail: v })} autoCapitalize="none" keyboardType="email-address" />
        <Button title="Tanıtımı kaydet" loading={busy} onPress={() => run(async () => {
          if (prof.name.trim().length < 3) throw new Error(t('Kulüp adı en az 3 karakter olmalı.'));
          const c = await C.saveClub(myClub.id, { ...prof, name: prof.name.trim(), tagline: prof.tagline.trim(), description: prof.description.trim(), instagram: prof.instagram.trim(), website: prof.website.trim(), contactEmail: prof.contactEmail.trim() });
          setClubs((p) => p.map((x) => (x.id === c.id ? c : x)));
        }, t('Kulüp tanıtımı kaydedildi.'))} />
      </>) : null}
    </Screen>
  );
}
