import React, { useCallback, useEffect, useState } from 'react';
import { ActivityIndicator, KeyboardAvoidingView, Linking, Modal, Platform, Pressable, ScrollView, Switch, TextInput, View } from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { SafeAreaView } from 'react-native-safe-area-context';
import { useRouter } from 'expo-router';
import { Text, tp } from './T';
import { Alert } from '../lib/alert';
import { ErrorBanner } from './ui';
import { colors, radius } from '../theme';
import { localeCode, t as tr } from '../i18n';
const tt = (x: string): string => String(tp(x) ?? x);
import { User } from '../lib/mappers';
import { Entry, SECTIONS, SectionCfg, Social, computeBadges, deleteEntry, fetchEntries, saveEntry, validateEntry } from '../lib/profileExtras';

const ym = (d: string) => (d ? new Date(`${d}-15T12:00:00Z`).toLocaleDateString(localeCode(), { month: 'short', year: 'numeric' }) : '');

function SectionHead({ title, onAdd, addLabel }: { title: string; onAdd?: () => void; addLabel?: string }) {
  return (
    <View style={{ flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', marginBottom: 8 }}>
      <Text style={{ color: colors.heading, fontSize: 17, fontWeight: '800' }}>{title}</Text>
      {onAdd ? <Pressable onPress={onAdd} hitSlop={10} accessibilityLabel={addLabel || title}><Ionicons name="add-circle-outline" size={24} color={colors.primary} /></Pressable> : null}
    </View>
  );
}
const Block = ({ children }: { children: React.ReactNode }) => <View style={{ paddingVertical: 14, borderTopWidth: 1, borderColor: colors.border }}>{children}</View>;
const Empty = ({ text }: { text: string }) => <Text style={{ color: colors.muted, fontSize: 13 }}>{text}</Text>;

function EntryRow({ e, sec, isMe, onEdit }: { e: Entry; sec: SectionCfg; isMe: boolean; onEdit: () => void }) {
  const [more, setMore] = useState(false);
  const range = sec.dates ? [ym(e.start), e.current ? tp('Günümüz') : ym(e.end)].filter(Boolean).join(' – ') : ym(e.start);
  const long = e.description.length > 220;
  return (
    <View style={{ flexDirection: 'row', gap: 12, paddingVertical: 8 }}>
      <View style={{ width: 38, height: 38, borderRadius: 10, backgroundColor: colors.primarySoft, alignItems: 'center', justifyContent: 'center' }}><Ionicons name={sec.icon as any} size={20} color={colors.primary} /></View>
      <View style={{ flex: 1, gap: 2 }}>
        <Text style={{ color: colors.text, fontWeight: '700', fontSize: 15 }}>{e.title}</Text>
        {e.org ? <Text style={{ color: colors.textSoft }}>{sec.levels ? tp(e.org) : e.org}</Text> : null}
        {range ? <Text style={{ color: colors.muted, fontSize: 12 }}>{range}</Text> : null}
        {e.location ? <Text style={{ color: colors.muted, fontSize: 12 }}>{e.location}</Text> : null}
        {e.description ? <Text style={{ color: colors.text, lineHeight: 20, marginTop: 2 }}>{long && !more ? `${e.description.slice(0, 220)}… ` : e.description}{long ? <Text style={{ color: colors.primary, fontWeight: '600' }} onPress={() => setMore(!more)}>{more ? ' daha az' : ' devamını gör'}</Text> : null}</Text> : null}
        {e.url && /^https?:\/\//i.test(e.url) ? <Pressable onPress={() => Linking.openURL(e.url)}><Text style={{ color: colors.primary, fontWeight: '600', marginTop: 2 }}>🔗 {sec.kind === 'certificate' ? tp('Sertifikayı göster') : tp('Bağlantıyı aç')}</Text></Pressable> : null}
      </View>
      {isMe ? <Pressable onPress={onEdit} hitSlop={10} accessibilityLabel={tp('Düzenle')}><Ionicons name="create-outline" size={20} color={colors.muted} /></Pressable> : null}
    </View>
  );
}

const EMPTY = { title: '', org: '', location: '', start: '', end: '', current: false, description: '', url: '' };
function EntryForm({ userId, sec, entry, onClose, onSaved }: { userId: string; sec: SectionCfg | null; entry: Entry | null; onClose: () => void; onSaved: () => void }) {
  const [f, setF] = useState(EMPTY);
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState('');
  useEffect(() => { setErr(''); setF(entry ? { title: entry.title, org: entry.org, location: entry.location, start: entry.start, end: entry.end, current: entry.current, description: entry.description, url: entry.url } : EMPTY); }, [sec, entry]);
  if (!sec) return null;
  const set = (k: keyof typeof EMPTY, v: any) => { setF((p) => ({ ...p, [k]: v })); setErr(''); };
  const save = async () => {
    if (busy) return;
    const v = validateEntry(sec, f); if (v) { setErr(v); return; }
    setBusy(true);
    try { await saveEntry(userId, sec, f, entry?.id); onSaved(); onClose(); } catch (e: any) { setErr(e.message); }
    setBusy(false);
  };
  const remove = () => Alert.alert('Bu kayıt silinsin mi?', 'Profilinden kaldırılır.', [{ text: 'Vazgeç', style: 'cancel' }, { text: 'Sil', style: 'destructive', onPress: async () => { try { await deleteEntry(userId, entry!.id); onSaved(); onClose(); } catch (e: any) { setErr(e.message); } } }]);
  const input = { backgroundColor: colors.surface, borderWidth: 1, borderColor: colors.borderStrong, borderRadius: radius.md, paddingHorizontal: 12, paddingVertical: 10, color: colors.text, fontSize: 15 } as const;
  const label = (x: string) => <Text style={{ color: colors.textSoft, fontWeight: '600', marginTop: 10, marginBottom: 4 }}>{x}</Text>;
  return (
    <Modal visible animationType="slide" onRequestClose={onClose}>
      <SafeAreaView style={{ flex: 1, backgroundColor: colors.bg }}>
        <KeyboardAvoidingView style={{ flex: 1 }} behavior={Platform.OS === 'ios' ? 'padding' : undefined}>
          <View style={{ flexDirection: 'row', alignItems: 'center', padding: 14, borderBottomWidth: 1, borderColor: colors.border }}>
            <Text style={{ flex: 1, fontSize: 17, fontWeight: '800', color: colors.heading }}>{entry ? tr('{x} düzenle', { x: sec.title }) : sec.add}</Text>
            <Pressable onPress={onClose} hitSlop={10}><Text style={{ color: colors.primary, fontWeight: '700' }}>Kapat</Text></Pressable>
          </View>
          <ScrollView contentContainerStyle={{ padding: 16 }} keyboardShouldPersistTaps="handled">
            {label(`${tt(sec.fTitle)} *`)}<TextInput style={input} value={f.title} onChangeText={(v) => set('title', v.slice(0, 120))} placeholder={tp(sec.ph)} placeholderTextColor={colors.placeholder} />
            {label(sec.fOrg)}
            {sec.levels ? (
              <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 8 }}>{sec.levels.map((l) => <Pressable key={l} onPress={() => set('org', f.org === l ? '' : l)} style={{ paddingHorizontal: 12, paddingVertical: 7, borderRadius: radius.pill, borderWidth: 1, borderColor: f.org === l ? colors.primary : colors.border, backgroundColor: f.org === l ? colors.primarySoft : colors.surface }}><Text style={{ color: f.org === l ? colors.primary : colors.textSoft }}>{l}</Text></Pressable>)}</View>
            ) : <TextInput style={input} value={f.org} onChangeText={(v) => set('org', v.slice(0, 120))} placeholder={sec.phOrg ? tp(sec.phOrg) : ''} placeholderTextColor={colors.placeholder} />}
            {sec.loc ? <>{label('Konum')}<TextInput style={input} value={f.location} onChangeText={(v) => set('location', v.slice(0, 80))} placeholder={tp('Örn. İstanbul · Hibrit')} placeholderTextColor={colors.placeholder} /></> : null}
            {sec.dates ? (
              <>
                <View style={{ flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', marginTop: 12 }}><Text style={{ color: colors.text, flex: 1 }}>{sec.current}</Text><Switch value={f.current} onValueChange={(v) => set('current', v)} trackColor={{ true: colors.primary }} /></View>
                {label('Başlangıç (YYYY-AA)')}<TextInput style={input} value={f.start} onChangeText={(v) => set('start', v.slice(0, 7))} placeholder="2024-09" placeholderTextColor={colors.placeholder} keyboardType="numbers-and-punctuation" />
                {!f.current ? <>{label('Bitiş (YYYY-AA)')}<TextInput style={input} value={f.end} onChangeText={(v) => set('end', v.slice(0, 7))} placeholder="2025-06" placeholderTextColor={colors.placeholder} keyboardType="numbers-and-punctuation" /></> : null}
              </>
            ) : null}
            {sec.dateOne ? <>{label(`${tt(sec.dateOne)} (YYYY-AA)`)}<TextInput style={input} value={f.start} onChangeText={(v) => set('start', v.slice(0, 7))} placeholder="2025-06" placeholderTextColor={colors.placeholder} keyboardType="numbers-and-punctuation" /></> : null}
            {sec.url ? <>{label(sec.url)}<TextInput style={input} value={f.url} onChangeText={(v) => set('url', v.slice(0, 300))} placeholder="https://" placeholderTextColor={colors.placeholder} autoCapitalize="none" keyboardType="url" /></> : null}
            {sec.desc ? <>{label('Açıklama')}<TextInput style={[input, { minHeight: 90, textAlignVertical: 'top' }]} multiline value={f.description} onChangeText={(v) => set('description', v.slice(0, 1000))} placeholder={tp('Ne yaptın, neler öğrendin? Kısa ve somut yaz.')} placeholderTextColor={colors.placeholder} /></> : null}
            <View style={{ marginTop: 12 }}><ErrorBanner message={err} /></View>
            <Pressable onPress={save} disabled={busy} style={{ marginTop: 14, backgroundColor: colors.primary, borderRadius: radius.md, padding: 14, alignItems: 'center', opacity: busy ? 0.6 : 1 }}>
              {busy ? <ActivityIndicator color="#fff" /> : <Text style={{ color: '#fff', fontWeight: '800' }}>Kaydet</Text>}
            </Pressable>
            {entry ? <Pressable onPress={remove} style={{ padding: 14, alignItems: 'center' }}><Text style={{ color: colors.danger, fontWeight: '700' }}>Sil</Text></Pressable> : null}
          </ScrollView>
        </KeyboardAvoidingView>
      </SafeAreaView>
    </Modal>
  );
}

/** "Hakkında" tab: bio, LinkedIn-style sections (profile_entries), skills, interests, badges, certificates — same content/order as the web. */
export function ProfileAbout({ profile, isMe, social, ownedCount, joinedCount, likes }: { profile: User; isMe: boolean; social: Social | null; ownedCount: number; joinedCount: number; likes: number }) {
  const router = useRouter();
  const [rows, setRows] = useState<Entry[] | null>(null);
  const [form, setForm] = useState<{ sec: SectionCfg; entry: Entry | null } | null>(null);
  const load = useCallback(async () => { try { setRows(await fetchEntries(profile.id)); } catch { setRows([]); } }, [profile.id]);
  useEffect(() => { setRows(null); load(); }, [load]);
  const edit = () => router.push('/edit-profile');
  const badges = computeBadges({ founder: social?.founder ?? null, owned: ownedCount, joined: joinedCount, likes, checkins: social?.checkins.length || 0 });
  const visible = SECTIONS.filter((s) => (rows || []).some((r) => r.kind === s.kind) || (isMe && ['experience', 'education'].includes(s.kind)));
  const hidden = SECTIONS.filter((s) => !visible.includes(s));
  const tag = (txt: string, solid?: boolean) => <View key={txt} style={{ paddingHorizontal: 12, paddingVertical: 6, borderRadius: radius.pill, backgroundColor: solid ? colors.primarySoft : colors.surface2, borderWidth: solid ? 0 : 1, borderColor: colors.border }}><Text style={{ color: solid ? colors.primary : colors.textSoft, fontWeight: '600', fontSize: 13 }}>{txt}</Text></View>;
  return (
    <View>
      <View style={{ paddingBottom: 14 }}>
        <SectionHead title="Hakkında" onAdd={isMe ? edit : undefined} addLabel="Hakkında bölümünü düzenle" />
        {profile.bio ? <Text style={{ color: colors.text, lineHeight: 22 }}>{profile.bio}</Text> : <Empty text={isMe ? 'Kendini birkaç cümleyle anlat: ne okuyorsun, nelerle ilgileniyorsun, ne arıyorsun?' : 'Henüz bir biyografi eklenmedi.'} />}
      </View>
      {rows === null ? <ActivityIndicator style={{ margin: 16 }} color={colors.primary} /> : null}
      {rows !== null ? visible.map((sec) => {
        const items = rows.filter((r) => r.kind === sec.kind);
        return (
          <Block key={sec.kind}>
            <SectionHead title={sec.title} onAdd={isMe ? () => setForm({ sec, entry: null }) : undefined} addLabel={sec.add} />
            {items.length ? items.map((e) => <EntryRow key={e.id} e={e} sec={sec} isMe={isMe} onEdit={() => setForm({ sec, entry: e })} />) : <Empty text={sec.empty || 'Henüz eklenmedi.'} />}
          </Block>
        );
      }) : null}
      <Block>
        <SectionHead title="Beceriler" onAdd={isMe ? edit : undefined} addLabel="Becerileri düzenle" />
        {profile.skills.length ? <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 8 }}>{profile.skills.map((s) => tag(tt(s), true))}</View> : <Empty text={isMe ? 'Becerilerini ekleyerek proje eşleşmelerini artır.' : 'Henüz beceri eklenmedi.'} />}
        {profile.interests.length ? <><Text style={{ color: colors.textSoft, fontWeight: '700', marginTop: 14, marginBottom: 8 }}>İlgi alanları</Text><View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 8 }}>{profile.interests.map((s) => tag(tt(s)))}</View></> : null}
      </Block>
      {badges.length ? <Block><SectionHead title="Rozetler" /><View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 8 }}>{badges.map((b) => <View key={b.id} style={{ flexDirection: 'row', alignItems: 'center', gap: 5, paddingHorizontal: 10, paddingVertical: 6, borderRadius: radius.pill, backgroundColor: colors.goldBg }}><Ionicons name={b.icon as any} size={14} color={colors.gold} /><Text style={{ color: colors.gold, fontWeight: '700', fontSize: 12 }}>{tp(b.label)}</Text></View>)}</View></Block> : null}
      {isMe && social?.checkins.length ? (
        <Block>
          <SectionHead title="Katılım belgelerim" />
          {social.checkins.map((c) => (
            <View key={c.eventId} style={{ flexDirection: 'row', alignItems: 'center', paddingVertical: 6, gap: 10 }}>
              <View style={{ flex: 1 }}><Text style={{ color: colors.text, fontWeight: '700' }}>{c.title}</Text><Text style={{ color: colors.muted, fontSize: 12 }}>{c.date}</Text></View>
              <Pressable onPress={() => router.push(`/certificate/${c.eventId}`)} style={{ paddingHorizontal: 12, paddingVertical: 6, borderRadius: radius.pill, borderWidth: 1, borderColor: colors.primary }}><Text style={{ color: colors.primary, fontWeight: '700' }}>Belge</Text></Pressable>
            </View>
          ))}
        </Block>
      ) : null}
      {isMe && rows !== null && hidden.length ? (
        <Block>
          <SectionHead title="Profil bölümü ekle" />
          <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 8 }}>{hidden.map((s) => <Pressable key={s.kind} onPress={() => setForm({ sec: s, entry: null })} style={{ flexDirection: 'row', alignItems: 'center', gap: 5, paddingHorizontal: 12, paddingVertical: 7, borderRadius: radius.pill, borderWidth: 1, borderColor: colors.border }}><Ionicons name={s.icon as any} size={14} color={colors.primary} /><Text style={{ color: colors.textSoft, fontWeight: '600' }}>{s.title}</Text></Pressable>)}</View>
        </Block>
      ) : null}
      {form ? <EntryForm userId={profile.id} sec={form.sec} entry={form.entry} onClose={() => setForm(null)} onSaved={load} /> : null}
    </View>
  );
}
