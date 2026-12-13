import React, { useMemo, useState } from 'react';
import { FlatList, Pressable, RefreshControl, ScrollView, View } from 'react-native';
import { Alert } from '../../src/lib/alert';
import { Text } from '../../src/components/T';
import { Image } from 'expo-image';
import { useLocalSearchParams, useRouter } from 'expo-router';
import { Button, Card, Chip, EmptyState, ErrorBanner, Field, Loading, Row, Segmented } from '../../src/components/ui';
import { colors } from '../../src/theme';
import { useClub } from '../../src/context/ClubContext';
import { useAuth } from '../../src/context/AuthContext';
import { formatDate } from '../../src/lib/mappers';
import { EVENT_CAMPUSES, EVENT_CATEGORIES } from '../../src/lib/constants';
import { Ionicons } from '@expo/vector-icons';
import { localeCode, t } from '../../src/i18n';

const pad2 = (n: number) => String(n).padStart(2, '0');
/** Month grid (web MonthCalendar, Monday first): days with events show dots; tap a day to list its events below. */
function MonthGrid({ month, setMonth, events, day, setDay, today }: { month: Date; setMonth: (d: Date) => void; events: { dateISO: string }[]; day: string; setDay: (d: string) => void; today: string }) {
  const y = month.getFullYear(); const m = month.getMonth();
  const offset = (new Date(y, m, 1).getDay() + 6) % 7;
  const days = new Date(y, m + 1, 0).getDate();
  const cells: (number | null)[] = [...Array(offset).fill(null), ...Array.from({ length: days }, (_, i) => i + 1)];
  while (cells.length % 7) cells.push(null);
  const iso = (d: number) => `${y}-${pad2(m + 1)}-${pad2(d)}`;
  const dow = Array.from({ length: 7 }, (_, i) => new Date(Date.UTC(2024, 0, 1 + i)).toLocaleDateString(localeCode(), { weekday: 'short', timeZone: 'UTC' }));
  return (
    <Card style={{ gap: 8 }}>
      <Row style={{ justifyContent: 'space-between' }}>
        <Pressable onPress={() => setMonth(new Date(y, m - 1, 1))} accessibilityRole="button" accessibilityLabel={t('Önceki ay')} hitSlop={10}><Ionicons name="chevron-back" size={22} color={colors.text} /></Pressable>
        <Text style={{ fontWeight: '800', color: colors.heading }}>{new Date(y, m, 15).toLocaleDateString(localeCode(), { month: 'long', year: 'numeric' })}</Text>
        <Pressable onPress={() => setMonth(new Date(y, m + 1, 1))} accessibilityRole="button" accessibilityLabel={t('Sonraki ay')} hitSlop={10}><Ionicons name="chevron-forward" size={22} color={colors.text} /></Pressable>
      </Row>
      <View style={{ flexDirection: 'row' }}>{dow.map((d) => <Text key={d} style={{ flex: 1, textAlign: 'center', color: colors.muted, fontSize: 11 }}>{d}</Text>)}</View>
      {Array.from({ length: cells.length / 7 }, (_, r) => (
        <View key={r} style={{ flexDirection: 'row' }}>
          {cells.slice(r * 7, r * 7 + 7).map((d, i) => {
            const n = d ? events.filter((e) => e.dateISO === iso(d)).length : 0;
            const sel = !!d && iso(d) === day; const isToday = !!d && iso(d) === today;
            return (
              <Pressable key={i} disabled={!d} onPress={() => d && setDay(sel ? '' : iso(d))} accessibilityRole="button" accessibilityLabel={d ? `${d}${n ? `, ${n}` : ''}` : undefined}
                style={{ flex: 1, height: 42, alignItems: 'center', justifyContent: 'center', borderRadius: 10, backgroundColor: sel ? colors.primary : 'transparent', borderWidth: isToday && !sel ? 1 : 0, borderColor: colors.primary }}>
                {d ? <Text style={{ color: sel ? '#fff' : colors.text, fontWeight: n ? '800' : '400' }}>{d}</Text> : null}
                {n ? <View style={{ width: 5, height: 5, borderRadius: 3, backgroundColor: sel ? '#fff' : colors.primary, marginTop: 2 }} /> : null}
              </Pressable>
            );
          })}
        </View>
      ))}
    </Card>
  );
}

export default function Events() {
  const router = useRouter();
  const { user } = useAuth();
  const { events, clubs, clubById, loading, error, refresh, isRegistered, toggleRegistration, myClub } = useClub();
  const params = useLocalSearchParams<{ mode?: string }>();
  const [mode, setMode] = useState(params.mode === 'clubs' ? 'clubs' : 'events');
  React.useEffect(() => { if (params.mode === 'clubs' || params.mode === 'events') setMode(params.mode); }, [params.mode]);
  const [q, setQ] = useState('');
  const [cat, setCat] = useState('');
  const [campus, setCampus] = useState('');
  const [past, setPast] = useState(false);
  const [onlyMine, setOnlyMine] = useState(false);
  const [view, setView] = useState<'list' | 'calendar'>('list');
  const [month, setMonth] = useState(() => { const d = new Date(); return new Date(d.getFullYear(), d.getMonth(), 1); });
  const [day, setDay] = useState('');
  const [clubCat, setClubCat] = useState('');
  const today = new Date().toISOString().slice(0, 10);

  const list = useMemo(() => {
    const s = q.trim().toLocaleLowerCase('tr');
    return events
      .filter((e) => (view === 'calendar' ? true : past ? e.dateISO < today : e.dateISO >= today) && (!onlyMine || isRegistered(e.id)) && (!cat || e.category === cat) && (!campus || e.campus === campus) &&
        (!s || [e.title, e.description, e.location, clubById[e.clubId]?.name].join(' ').toLocaleLowerCase('tr').includes(s)))
      .sort((a, b) => (past ? b.dateISO.localeCompare(a.dateISO) : a.dateISO.localeCompare(b.dateISO)));
  }, [events, q, cat, campus, past, today, clubById, onlyMine, isRegistered, view]);
  const clubCats = useMemo(() => [...new Set(clubs.map((c) => c.category).filter(Boolean))], [clubs]);
  const upcomingCount = (id: string) => events.filter((e) => e.clubId === id && e.dateISO >= today).length;
  const clubList = useMemo(() => {
    const s = q.trim().toLocaleLowerCase('tr');
    return clubs.filter((c) => (!clubCat || c.category === clubCat) && (!s || [c.name, c.tagline, c.description, c.category].join(' ').toLocaleLowerCase('tr').includes(s)));
  }, [clubs, q, clubCat]);

  const reg = async (id: string) => { try { await toggleRegistration(id); } catch (e: any) { Alert.alert('Hata', e.message); } };

  const head = (
    <View style={{ gap: 10, paddingBottom: 8 }}>
      <Segmented value={mode} onChange={setMode} options={[{ id: 'events', label: 'Etkinlikler' }, { id: 'clubs', label: 'Kulüpler' }]} />
      <Field placeholder={mode === 'events' ? 'Etkinlik ara…' : 'Kulüp ara…'} value={q} onChangeText={setQ} />
      {user?.role === 'club_rep' || user?.isAdmin ? <Button title={myClub ? 'Kulüp paneli' : 'Kulübünü oluştur'} variant="secondary" onPress={() => router.push('/club-panel')} /> : null}
      {mode === 'events' ? (<>
        <Segmented value={view} onChange={(v) => setView(v as any)} options={[{ id: 'list', label: 'Liste' }, { id: 'calendar', label: 'Takvim' }]} />
        {view === 'list' ? <Segmented value={past ? 'past' : 'up'} onChange={(v) => setPast(v === 'past')} options={[{ id: 'up', label: 'Yaklaşan' }, { id: 'past', label: 'Geçmiş' }]} /> : null}
        <Row><Chip label={t('Kayıtlı olduklarım')} active={onlyMine} onPress={() => setOnlyMine(!onlyMine)} /></Row>
        <ScrollView horizontal showsHorizontalScrollIndicator={false}><Row><Chip label="Tüm kategoriler" active={!cat} onPress={() => setCat('')} />{EVENT_CATEGORIES.map((c) => <Chip key={c} label={c} active={cat === c} onPress={() => setCat(cat === c ? '' : c)} />)}</Row></ScrollView>
        <ScrollView horizontal showsHorizontalScrollIndicator={false}><Row><Chip label="Tüm kampüsler" active={!campus} onPress={() => setCampus('')} />{EVENT_CAMPUSES.map((c) => <Chip key={c} label={c} active={campus === c} onPress={() => setCampus(campus === c ? '' : c)} />)}</Row></ScrollView>
      </>) : clubCats.length ? <ScrollView horizontal showsHorizontalScrollIndicator={false}><Row><Chip label={t('Tümü')} active={!clubCat} onPress={() => setClubCat('')} />{clubCats.map((c) => <Chip key={c} label={t(c)} active={clubCat === c} onPress={() => setClubCat(clubCat === c ? '' : c)} />)}</Row></ScrollView> : null}
      {mode === 'events' && view === 'calendar' ? <MonthGrid month={month} setMonth={setMonth} events={list} day={day} setDay={setDay} today={today} /> : null}
      <ErrorBanner message={error} onRetry={refresh} />
    </View>
  );
  const rc = <RefreshControl refreshing={loading} onRefresh={refresh} tintColor={colors.primary} />;
  if (loading && !events.length && !clubs.length) return <Loading />;
  if (mode === 'clubs') {
    return (
      <FlatList data={clubList} keyExtractor={(c) => c.id} contentContainerStyle={{ padding: 16, gap: 12 }} ListHeaderComponent={head} refreshControl={rc}
        renderItem={({ item: c }) => (
          <Card onPress={() => router.push(`/club/${c.id}`)}>
            <Row>
              {c.logo ? <Image source={{ uri: c.logo }} style={{ width: 52, height: 52, borderRadius: 12 }} /> : <View style={{ width: 52, height: 52, borderRadius: 12, backgroundColor: colors.navy700, alignItems: 'center', justifyContent: 'center' }}><Text style={{ color: '#fff', fontWeight: '800', fontSize: 20 }}>{c.name[0]}</Text></View>}
              <View style={{ flex: 1 }}><Text style={{ fontWeight: '800', color: colors.heading, fontSize: 16 }}>{c.name}{c.verified ? ' ✓' : ''}</Text><Text style={{ color: colors.muted }} numberOfLines={2}>{c.tagline || c.category}</Text>{upcomingCount(c.id) ? <Text style={{ color: colors.primary, fontSize: 12, fontWeight: '700' }}>{t('{n} yaklaşan etkinlik', { n: upcomingCount(c.id) })}</Text> : null}</View>
            </Row>
          </Card>
        )}
        ListEmptyComponent={<EmptyState title="Kulüp bulunamadı" />} />
    );
  }
  return (
    <FlatList data={view === 'calendar' ? (day ? list.filter((e) => e.dateISO === day) : []) : list} keyExtractor={(e) => e.id} contentContainerStyle={{ padding: 16, gap: 12 }} ListHeaderComponent={head} refreshControl={rc}
      renderItem={({ item: e }) => {
        const full = e.spots > 0 && e.registered >= e.spots && !isRegistered(e.id);
        return (
          <Card style={{ padding: 0, overflow: 'hidden' }} onPress={() => router.push(`/event/${e.id}`)}>
            {e.image ? <Image source={{ uri: e.image }} style={{ height: 130 }} contentFit="cover" /> : null}
            <View style={{ padding: 14, gap: 6 }}>
              <Text style={{ color: colors.primary, fontWeight: '700', fontSize: 12 }}>{formatDate(e.dateISO)}{e.timeStart ? ` · ${e.timeStart}` : ''}</Text>
              <Text style={{ fontWeight: '800', fontSize: 16, color: colors.heading }}>{e.title}</Text>
              <Text style={{ color: colors.muted }}>{clubById[e.clubId]?.name} · {[e.campus, e.location].filter(Boolean).join(' · ')}</Text>
              <Row style={{ justifyContent: 'space-between' }}>
                <Text style={{ color: colors.textSoft }}>{e.registered}{e.spots ? `/${e.spots}` : ''} katılımcı</Text>
                {!past ? <Button small title={isRegistered(e.id) ? 'Kaydın var ✓' : full ? 'Dolu' : 'Katıl'} variant={isRegistered(e.id) ? 'secondary' : 'primary'} disabled={full} onPress={() => reg(e.id)} /> : null}
              </Row>
            </View>
          </Card>
        );
      }}
      ListEmptyComponent={<EmptyState title={view === 'calendar' ? (day ? 'Bu günde etkinlik yok' : 'Etkinlikleri görmek için bir gün seç') : onlyMine ? 'Kayıtlı olduğun etkinlik yok' : past ? 'Geçmiş etkinlik yok' : 'Yaklaşan etkinlik yok'} />} />
  );
}
