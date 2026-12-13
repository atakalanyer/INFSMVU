import React, { useEffect, useMemo, useState } from 'react';
import { Pressable, ScrollView, View } from 'react-native';
import { Image } from 'expo-image';
import { useRouter } from 'expo-router';
import { Ionicons } from '@expo/vector-icons';
import { Text } from './T';
import { Avatar, Button, Card, Row } from './ui';
import { colors } from '../theme';
import { useAuth } from '../context/AuthContext';
import { useClub } from '../context/ClubContext';
import { supabase } from '../lib/supabase';
import { PROFILE_COLUMNS, PROJECT_SELECT, Project, toProject } from '../lib/mappers';
import { fetchVideos, PostView } from '../lib/social';
import { setFollow } from '../lib/people';
import { t } from '../i18n';

/** Countdown to an event start (Istanbul time), same wording as the web CampusToday card. */
export function countdown(ev: { dateISO: string; timeStart?: string }, now: number) {
  const at = new Date(`${ev.dateISO}T${(ev.timeStart || '09:00').slice(0, 5)}:00+03:00`).getTime();
  const ms = at - now;
  if (ms <= 0) return { live: true, text: t('Şimdi') };
  const d = Math.floor(ms / 86400000), h = Math.floor((ms % 86400000) / 3600000), m = Math.floor((ms % 3600000) / 60000);
  return { live: false, text: d > 0 ? t('{d} gün {h} sa', { d, h }) : h > 0 ? t('{h} sa {m} dk', { h, m }) : t('{m} dk', { m }) };
}
const todayTR = () => new Date(Date.now() + 3 * 3600000).toISOString().slice(0, 10);

/** "Bugün kampüste" / next-event countdown (web CampusToday). */
export function CampusToday() {
  const router = useRouter();
  const { events, clubById } = useClub();
  const [now, setNow] = useState(Date.now());
  useEffect(() => { const i = setInterval(() => setNow(Date.now()), 30000); return () => clearInterval(i); }, []);
  const day = todayTR();
  const upcoming = useMemo(() => events.filter((e) => /^\d{4}-\d{2}-\d{2}$/.test(e.dateISO || '') && e.dateISO >= day)
    .sort((a, b) => (a.dateISO + (a.timeStart || '')).localeCompare(b.dateISO + (b.timeStart || ''))), [events, day]);
  if (!upcoming.length) return null;
  const today = upcoming.filter((e) => e.dateISO === day);
  const next = upcoming.find((e) => e.dateISO > day || !countdown(e, now).live) || upcoming[0];
  const cd = countdown(next, now);
  return (
    <Card style={{ gap: 8 }}>
      <Row style={{ justifyContent: 'space-between' }}>
        <Text style={{ fontWeight: '800', color: colors.heading }}><Ionicons name="location" size={15} color={colors.primary} /> {today.length ? t('Bugün kampüste') : t('Yaklaşan etkinlik')}</Text>
        <Text onPress={() => router.push('/(tabs)/events')} accessibilityRole="link" style={{ color: colors.primary, fontWeight: '700' }}>{t('Tüm etkinlikler')}</Text>
      </Row>
      <Pressable onPress={() => router.push(`/event/${next.id}`)} accessibilityRole="button">
        <Row>
          <View style={{ width: 46, height: 46, borderRadius: 12, backgroundColor: colors.primarySoft, alignItems: 'center', justifyContent: 'center' }}>
            <Text style={{ fontWeight: '800', color: colors.primary, fontSize: 17 }}>{Number(next.dateISO.slice(8, 10))}</Text>
          </View>
          <View style={{ flex: 1 }}>
            <Text style={{ fontWeight: '700', color: colors.text }} numberOfLines={1}>{next.title}</Text>
            <Text style={{ color: colors.muted, fontSize: 12 }} numberOfLines={1}>{[clubById[next.clubId]?.name, next.campus, next.timeStart?.slice(0, 5)].filter(Boolean).join(' · ')}</Text>
          </View>
          <View style={{ alignItems: 'flex-end' }}>
            {cd.live ? <Text style={{ color: colors.danger, fontWeight: '800' }}>● {t('Şimdi')}</Text> : <><Text style={{ color: colors.muted, fontSize: 10 }}>{t('kalan')}</Text><Text style={{ color: colors.primary, fontWeight: '800' }}>{cd.text}</Text></>}
          </View>
        </Row>
      </Pressable>
      {today.filter((e) => e.id !== next.id).slice(0, 3).map((e) => (
        <Pressable key={e.id} onPress={() => router.push(`/event/${e.id}`)}><Text style={{ color: colors.textSoft }}><Text style={{ color: colors.muted }}>{e.timeStart?.slice(0, 5) || t('Gün boyu')}  </Text>{e.title}</Text></Pressable>
      ))}
    </Card>
  );
}

const REASONS = [
  { types: ['post_tag', 'story_mention', 'post_mention'], icon: 'people', k: 'tag' },
  { types: ['post_comment', 'comment'], icon: 'chatbubble', k: 'comment' },
  { types: ['follow'], icon: 'person-add', k: 'follow' },
  { types: ['post_like', 'comment_like'], icon: 'heart', k: 'like' },
] as const;
const FY: Record<string, [string, string]> = {
  tag: ['Seni bir paylaşımda etiketlediler', '{n} paylaşımda etiketlendin'],
  comment: ['Gönderine / yorumuna yanıt geldi', '{n} yeni yorum ve yanıt'],
  follow: ['Yeni bir takipçin var', '{n} yeni takipçin var'],
  like: ['Paylaşımın beğenildi', '{n} yeni tepki'],
};
/** "Senin için": why to come back — grouped unread notifications (web ForYou). */
export function ForYou() {
  const router = useRouter();
  const { user } = useAuth();
  const [rows, setRows] = useState<{ type: string; link: string | null }[] | null>(null);
  useEffect(() => {
    let alive = true;
    supabase.from('notifications').select('id,type,link,created_at').is('read_at', null).order('created_at', { ascending: false }).limit(60)
      .then(({ data }) => { if (alive) setRows((data as any) || []); });
    return () => { alive = false; };
  }, [user?.id]);
  const chips = useMemo(() => REASONS.map((r) => { const l = (rows || []).filter((x) => (r.types as readonly string[]).includes(x.type)); return l.length ? { ...r, n: l.length } : null; }).filter(Boolean) as any[], [rows]);
  if (!chips.length) return null;
  return (
    <Card style={{ gap: 6 }}>
      <Text style={{ fontWeight: '800', color: colors.heading }}><Ionicons name="sparkles" size={15} color={colors.primary} /> {t('Senin için')}</Text>
      {chips.map((c) => (
        <Pressable key={c.k} onPress={() => router.push('/notifications')} accessibilityRole="button"><Row><Ionicons name={c.icon} size={16} color={colors.primary} /><Text style={{ color: colors.text, flex: 1 }}>{c.n === 1 ? t(FY[c.k][0]) : t(FY[c.k][1], { n: c.n })}</Text><Ionicons name="chevron-forward" size={14} color={colors.muted} /></Row></Pressable>
      ))}
    </Card>
  );
}

/** "Aramıza yeni katılanlar": 10 newest profiles with follow buttons (web NewMembers). */
export function NewMembers() {
  const router = useRouter();
  const { user, cacheProfiles, getUser } = useAuth();
  const [ids, setIds] = useState<string[] | null>(null);
  const [followed, setFollowed] = useState<Record<string, boolean>>({});
  useEffect(() => {
    if (!user) return;
    let alive = true;
    supabase.from('profiles').select(PROFILE_COLUMNS).neq('id', user.id).order('created_at', { ascending: false }).limit(10)
      .then(({ data }) => { if (!alive) return; cacheProfiles((data as any) || []); setIds(((data as any[]) || []).map((r) => r.id)); });
    return () => { alive = false; };
  }, [user?.id, cacheProfiles]);
  if (!user || !ids?.length) return null;
  const follow = async (id: string) => { const on = !followed[id]; setFollowed((f) => ({ ...f, [id]: on })); try { await setFollow(user.id, id, on); } catch { setFollowed((f) => ({ ...f, [id]: !on })); } };
  return (
    <Card style={{ gap: 8 }}>
      <Row style={{ justifyContent: 'space-between' }}>
        <Text style={{ fontWeight: '800', color: colors.heading }}>{t('Aramıza yeni katılanlar')}</Text>
        <Text onPress={() => router.push('/(tabs)/explore')} accessibilityRole="link" style={{ color: colors.primary, fontWeight: '700' }}>{t('Kişiler')}</Text>
      </Row>
      <ScrollView horizontal showsHorizontalScrollIndicator={false}>
        <Row style={{ gap: 12 }}>
          {ids.map((id) => { const u = getUser(id); return (
            <View key={id} style={{ width: 96, alignItems: 'center', gap: 4 }}>
              <Pressable onPress={() => router.push(`/profile/${id}`)} style={{ alignItems: 'center', gap: 4 }}><Avatar uri={u.avatar} name={u.name} size={60} /><Text numberOfLines={1} style={{ fontWeight: '700', color: colors.text, fontSize: 12 }}>{u.name}</Text><Text numberOfLines={1} style={{ color: colors.muted, fontSize: 11 }}>{u.department || 'FSMVÜ'}</Text></Pressable>
              <Button small variant={followed[id] ? 'secondary' : 'primary'} title={followed[id] ? 'Takipte' : 'Takip et'} onPress={() => follow(id)} />
            </View>); })}
        </Row>
      </ScrollView>
    </Card>
  );
}

/** Short-video strip (web VideoRail) → opens the Reels viewer at the chosen video. */
export function VideoRail() {
  const router = useRouter();
  const { user, getUser, cacheProfiles } = useAuth();
  const [list, setList] = useState<PostView[] | null>(null);
  useEffect(() => {
    if (!user) return;
    let alive = true;
    fetchVideos(user.id).then((r: any) => { if (!alive) return; cacheProfiles(r.profiles || []); setList((r.posts || []).slice(0, 12)); }).catch(() => alive && setList([]));
    return () => { alive = false; };
  }, [user?.id, cacheProfiles]);
  if (!list?.length) return null;
  return (
    <Card style={{ gap: 8 }}>
      <Row style={{ justifyContent: 'space-between' }}>
        <Text style={{ fontWeight: '800', color: colors.heading }}><Ionicons name="play" size={14} color={colors.primary} /> {t('Kısa videolar')}</Text>
        <Text onPress={() => router.push('/videos')} accessibilityRole="link" style={{ color: colors.primary, fontWeight: '700' }}>{t('Hepsini izle')}</Text>
      </Row>
      <ScrollView horizontal showsHorizontalScrollIndicator={false}>
        <Row style={{ gap: 8 }}>
          {list.map((p) => { const u = getUser(p.ownerId); return (
            <Pressable key={p.id} onPress={() => router.push(`/videos?v=${p.id}`)} accessibilityRole="button" accessibilityLabel={t('{ad} videosu', { ad: u.name })} style={{ width: 96, height: 150, borderRadius: 12, overflow: 'hidden', backgroundColor: colors.navy700 }}>
              {p.poster ? <Image source={{ uri: p.poster }} style={{ width: '100%', height: '100%' }} contentFit="cover" /> : null}
              <View style={{ position: 'absolute', left: 6, bottom: 6, right: 6 }}><Text numberOfLines={1} style={{ color: '#fff', fontSize: 11, fontWeight: '700' }}>{u.name.split(' ')[0]}</Text></View>
              <View style={{ position: 'absolute', top: 6, right: 6 }}><Ionicons name="play-circle" size={22} color="#fff" /></View>
            </Pressable>); })}
        </Row>
      </ScrollView>
    </Card>
  );
}

/** "Haftanın projesi" (RPC weekly_project_id). */
export function WeeklyProject() {
  const router = useRouter();
  const [p, setP] = useState<Project | null | false>(null);
  useEffect(() => {
    let alive = true;
    (async () => {
      const { data: id, error } = await supabase.rpc('weekly_project_id');
      if (error || !id) { if (alive) setP(false); return; }
      const { data } = await supabase.from('projects').select(PROJECT_SELECT).eq('id', id).maybeSingle();
      if (alive) setP(data ? toProject(data) : false);
    })();
    return () => { alive = false; };
  }, []);
  if (!p) return null;
  return (
    <Card onPress={() => router.push(`/project/${p.id}`)} style={{ gap: 4 }}>
      <Text style={{ color: colors.primary, fontWeight: '800', fontSize: 12 }}>🏅 {t('Haftanın projesi')}</Text>
      <Text style={{ fontWeight: '800', color: colors.heading, fontSize: 16 }}>{p.title}</Text>
      <Text style={{ color: colors.textSoft }} numberOfLines={3}>{p.summary}</Text>
      <Text style={{ color: colors.muted, fontSize: 12 }}>♥ {p.likes} · {t('{n} kişilik takım', { n: p.team.length || 1 })}</Text>
    </Card>
  );
}

/** End-of-feed card with quick links (web FeedEnd). */
export function FeedEnd({ onTop }: { onTop: () => void }) {
  const router = useRouter();
  return (
    <Card style={{ alignItems: 'center', gap: 8 }}>
      <Ionicons name="checkmark-circle" size={30} color={colors.primary} />
      <Text style={{ fontWeight: '800', fontSize: 17, color: colors.heading }}>{t('Hepsini gördün!')} 🎉</Text>
      <Text style={{ color: colors.textSoft, textAlign: 'center' }}>{t('Son paylaşımlara yetiştin. Kampüste bugün neler var, bir göz at:')}</Text>
      <Row style={{ flexWrap: 'wrap', justifyContent: 'center' }}>
        <Button small variant="secondary" title="Etkinlikler" onPress={() => router.push('/(tabs)/events')} />
        <Button small variant="secondary" title="Kulüpler" onPress={() => router.push('/(tabs)/events?mode=clubs')} />
        <Button small variant="secondary" title="Videolar" onPress={() => router.push('/videos')} />
      </Row>
      <Text onPress={onTop} accessibilityRole="button" style={{ color: colors.primary, fontWeight: '700' }}>{t('Başa dön')}</Text>
    </Card>
  );
}
