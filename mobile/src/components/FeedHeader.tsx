import React, { useEffect, useState } from 'react';
import { Linking, Pressable, StyleSheet, View } from 'react-native';
import { LinearGradient } from 'expo-linear-gradient';
import { Ionicons } from '@expo/vector-icons';
import AsyncStorage from '@react-native-async-storage/async-storage';
import { useRouter } from 'expo-router';
import { supabase } from '../lib/supabase';
import { Text } from './T';
import { Avatar } from './ui';
import { colors } from '../theme';
import { useAuth } from '../context/AuthContext';
import { localeCode, t } from '../i18n';
import { CALENDAR_SOURCE, firstName, fmtRange, greetingKey, specialDay, termNotice, todayTR } from '../lib/academicCalendar';

/** Welcome banner on top of the feed: date, greeting, today's academic-calendar notice (real data) and four shortcuts. */
export function FeedHero() {
  const router = useRouter();
  const { user } = useAuth();
  const now = new Date();
  const first = firstName(user?.name);
  const date = now.toLocaleDateString(localeCode(), { weekday: 'long', day: 'numeric', month: 'long', timeZone: 'Europe/Istanbul' });
  const special = specialDay(now);
  const notice = special ? null : termNotice(now);
  const item = special || notice;
  const key = item ? `bant:${item.id}:${todayTR(now)}` : '';
  const [hidden, setHidden] = useState(true);
  useEffect(() => {
    if (!key) return;
    AsyncStorage.getItem(key).then((v) => setHidden(v === '1')).catch(() => setHidden(false));
  }, [key]);
  const hide = () => { setHidden(true); AsyncStorage.setItem(key, '1').catch(() => {}); };
  const tone = special ? special.tone : notice?.tone;
  const shortcuts: { label: string; icon: keyof typeof Ionicons.glyphMap; to: string }[] = [
    { label: 'Vitrin', icon: 'sparkles-outline', to: '/vitrin' },
    { label: 'Kampüs', icon: 'business-outline', to: '/campus' },
    { label: 'Etkinlikler', icon: 'calendar-outline', to: '/(tabs)/events' },
    { label: 'Kulüpler', icon: 'people-outline', to: '/(tabs)/events?mode=clubs' },
  ];
  return (
    <LinearGradient colors={['#0c1730', '#1b2d5c', '#5a1b33']} start={{ x: 0, y: 0 }} end={{ x: 1, y: 1 }} style={s.hero}>
      <Ionicons name="school-outline" size={92} color="#ffffff22" style={s.art} />
      <View style={s.dateRow}>
        <Ionicons name="calendar-outline" size={14} color="#dfe7f7" />
        <Text style={s.date}>{date}</Text>
      </View>
      <Text style={s.title}>{t(greetingKey(now), { ad: first || t('Öğrenci') })}</Text>
      <Text style={s.sub}>{t('Kampüste bugün neler oluyor? Arkadaşlarının paylaşımları, kulüp duyuruları ve etkinlikler burada.')}</Text>
      {item && !hidden ? (
        <View style={[s.notice, tone === 'exam' && { borderColor: '#e0b45a88' }, tone === 'memorial' && { borderColor: '#9aa7c455' }]}>
          <Ionicons name={special ? 'flag-outline' : notice?.icon === 'target' ? 'locate-outline' : 'calendar-outline'} size={20} color="#f3e6c4" />
          <View style={{ flex: 1 }}>
            <Text style={s.noticeTitle}>{item.title}</Text>
            {notice ? <Text style={s.noticeSub}>{fmtRange(notice.start, notice.end)} · {notice.text}</Text> : null}
            {notice ? (
              <Pressable onPress={() => Linking.openURL(CALENDAR_SOURCE).catch(() => {})} accessibilityRole="link" hitSlop={6}>
                <Text style={s.noticeLink}>{t('Akademik takvim')}</Text>
              </Pressable>
            ) : null}
          </View>
          <Pressable onPress={hide} hitSlop={10} accessibilityLabel={t('Bugünlük gizle')}><Ionicons name="close" size={18} color="#dfe7f7" /></Pressable>
        </View>
      ) : null}
      <View style={s.quick}>
        {shortcuts.map((q) => (
          <Pressable key={q.to} onPress={() => router.push(q.to as any)} style={({ pressed }) => [s.q, pressed && { opacity: 0.7 }]} accessibilityRole="button">
            <Ionicons name={q.icon} size={18} color="#fff" />
            <Text style={s.qText} numberOfLines={1}>{t(q.label)}</Text>
          </Pressable>
        ))}
      </View>
    </LinearGradient>
  );
}

/** Composer: avatar + "what do you want to share?" input and five quick actions, each opening its existing creation flow. */
export function FeedComposer() {
  const c = cs();
  const router = useRouter();
  const { user } = useAuth();
  const first = firstName(user?.name) || t('Öğrenci');
  const chips: { label: string; icon: keyof typeof Ionicons.glyphMap; color: string; go: () => void; primary?: boolean }[] = [
    { label: 'Fotoğraf', icon: 'image-outline', color: '#e0456b', go: () => router.push('/post/new?tur=foto') },
    { label: 'Video', icon: 'videocam-outline', color: '#2ec4b6', go: () => router.push('/post/new?tur=video') },
    { label: 'Proje', icon: 'briefcase-outline', color: '#8c9eff', go: () => router.push('/post/new?tur=proje') },
    { label: 'Anket', icon: 'locate-outline', color: '#f0b44a', go: () => router.push('/post/new?tur=anket') },
    { label: 'Takım ara', icon: 'people-outline', color: '#fff', primary: true, go: () => router.push('/project/new') },
  ];
  return (
    <View style={c.box}>
      <View style={c.row}>
        <Avatar uri={user?.avatar} name={user?.name} size={44} />
        <Pressable onPress={() => router.push('/post/new')} style={c.input} accessibilityRole="button">
          <Text style={{ color: colors.placeholder }} numberOfLines={1}>{t('{ad}, ne paylaşmak istersin?', { ad: first })}</Text>
        </Pressable>
      </View>
      <View style={c.chips}>
        {chips.map((ch) => (
          <Pressable key={ch.label} onPress={ch.go} accessibilityRole="button" style={({ pressed }) => [c.chip, ch.primary && { backgroundColor: colors.primary, borderColor: colors.primary }, pressed && { opacity: 0.75 }]}>
            <Ionicons name={ch.icon} size={17} color={ch.color} />
            <Text style={[c.chipText, ch.primary && { color: '#fff' }]}>{t(ch.label)}</Text>
          </Pressable>
        ))}
      </View>
    </View>
  );
}

const s = StyleSheet.create({
  hero: { borderRadius: 22, padding: 16, gap: 8, overflow: 'hidden' },
  art: { position: 'absolute', right: 10, bottom: 70 },
  dateRow: { flexDirection: 'row', alignItems: 'center', gap: 6 },
  date: { color: '#dfe7f7', fontWeight: '700', fontSize: 13 },
  title: { color: '#fff', fontSize: 26, fontWeight: '800', marginTop: 2 },
  sub: { color: '#d3dcf0', fontSize: 14, lineHeight: 20 },
  notice: { flexDirection: 'row', gap: 10, alignItems: 'flex-start', backgroundColor: '#ffffff1c', borderColor: '#ffffff33', borderWidth: 1, borderRadius: 14, padding: 12, marginTop: 4 },
  noticeTitle: { color: '#fff', fontWeight: '800', fontSize: 15 },
  noticeSub: { color: '#e4eaf8', fontSize: 12.5, marginTop: 2 },
  noticeLink: { color: '#fff', fontWeight: '800', textDecorationLine: 'underline', marginTop: 6, fontSize: 13 },
  quick: { flexDirection: 'row', flexWrap: 'wrap', gap: 8, marginTop: 6 },
  q: { flexGrow: 1, flexBasis: '45%', flexDirection: 'row', alignItems: 'center', gap: 8, backgroundColor: '#ffffff1f', borderColor: '#ffffff30', borderWidth: 1, borderRadius: 14, paddingVertical: 12, paddingHorizontal: 12 },
  qText: { color: '#fff', fontWeight: '800', fontSize: 14, flexShrink: 1 },
});
const cs = () => StyleSheet.create({
  box: { backgroundColor: colors.surface, borderColor: colors.border, borderWidth: 1, borderRadius: 18, padding: 12, gap: 10 },
  row: { flexDirection: 'row', alignItems: 'center', gap: 10 },
  input: { flex: 1, borderWidth: 1, borderColor: colors.border, borderRadius: 999, paddingVertical: 12, paddingHorizontal: 16, backgroundColor: colors.surface2 },
  chips: { flexDirection: 'row', flexWrap: 'wrap', gap: 8 },
  chip: { flexDirection: 'row', alignItems: 'center', gap: 6, borderWidth: 1, borderColor: colors.border, borderRadius: 999, paddingVertical: 8, paddingHorizontal: 13, backgroundColor: colors.surface },
  chipText: { fontWeight: '800', color: colors.heading, fontSize: 13.5 },
});

/** Daily question card (web FeedExtras DailyQuestion): one-tap vote, then live percentages. Hidden if the RPC/table is missing. */
export function DailyQuestion() {
  const { user } = useAuth();
  const [q, setQ] = useState<null | false | { id: string; q: string; options: string[]; counts?: number[]; mine?: number | null }>(null);
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState('');
  const fetchQ = async () => {
    const { data, error } = await supabase.rpc('daily_question');
    const row = Array.isArray(data) ? data[0] : null;
    return error || !row ? false : { ...row, options: Array.isArray(row.options) ? row.options.map(String) : [] };
  };
  useEffect(() => { let alive = true; fetchQ().then((r) => alive && setQ(r)).catch(() => alive && setQ(false)); return () => { alive = false; }; }, [user?.id]);
  if (!q || !user) return null;
  const voted = q.mine !== null && q.mine !== undefined;
  const total = voted ? (q.counts || []).reduce((a, b) => a + b, 0) : 0;
  const vote = async (i: number) => {
    if (busy || voted) return;
    setBusy(true); setErr('');
    const { error } = await supabase.from('daily_answers').insert({ question_id: q.id, user_id: user.id, option_idx: i });
    if (error && error.code !== '23505') { setErr(t('Oy verilemedi. Tekrar dene.')); setBusy(false); return; }
    const r = await fetchQ().catch(() => false);
    if (r) setQ(r);
    setBusy(false);
  };
  const c = cs();
  return (
    <View style={[c.box, { gap: 8 }]}>
      <View style={{ flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center' }}>
        <Text style={{ color: colors.primary, fontWeight: '800', fontSize: 12 }}>{t('Günün sorusu')}</Text>
        <Text style={{ color: colors.muted, fontSize: 11 }}>{voted ? t('{n} kişi yanıtladı', { n: total }) : t('Tek dokunuşla yanıtla')}</Text>
      </View>
      <Text style={{ fontSize: 16, fontWeight: '800', color: colors.heading }}>{q.q}</Text>
      {q.options.map((o, i) => {
        const n = voted ? q.counts?.[i] || 0 : 0;
        const pct = total ? Math.round((n / total) * 100) : 0;
        return (
          <Pressable key={o} onPress={() => vote(i)} disabled={busy || voted} accessibilityRole="button" accessibilityState={{ selected: q.mine === i }}
            style={{ borderWidth: 1, borderColor: q.mine === i ? colors.primary : colors.border, borderRadius: 12, overflow: 'hidden', padding: 11, backgroundColor: colors.surface2 }}>
            {voted ? <View style={{ position: 'absolute', top: 0, bottom: 0, start: 0, width: `${pct}%`, backgroundColor: colors.primarySoft }} /> : null}
            <View style={{ flexDirection: 'row', justifyContent: 'space-between' }}>
              <Text style={{ color: colors.text, fontWeight: q.mine === i ? '800' : '500', flex: 1 }}>{o}{q.mine === i ? ' ✓' : ''}</Text>
              {voted ? <Text style={{ color: colors.textSoft, fontWeight: '700' }}>%{pct}</Text> : null}
            </View>
          </Pressable>
        );
      })}
      {err ? <Text style={{ color: colors.danger, fontSize: 12 }}>{err}</Text> : null}
    </View>
  );
}
