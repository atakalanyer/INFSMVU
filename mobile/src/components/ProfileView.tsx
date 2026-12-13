import React, { useCallback, useEffect, useState } from 'react';
import { Linking, Pressable, Share, View } from 'react-native';
import { Image } from 'expo-image';
import { Ionicons } from '@expo/vector-icons';
import { useRouter } from 'expo-router';
import { Alert } from '../lib/alert';
import { Text, tp } from './T';
import { t as tr } from '../i18n';
import { ActionSheet, SheetAction } from './ActionSheet';
import { HighlightsRow } from './HighlightsRow';
import { ProfileAbout } from './ProfileAbout';
import { Avatar, Button, EmptyState, ErrorBanner, Loading, Screen } from './ui';
import PostCard from './PostCard';
import ProjectCard from './ProjectCard';
import { colors, radius } from '../theme';
import { useAuth } from '../context/AuthContext';
import { API_URL } from '../lib/config';
import { Project, User } from '../lib/mappers';
import { fetchProfile, followCounts, setFollow } from '../lib/people';
import { PostView, fetchSaved, fetchUserPosts, reportContent } from '../lib/social';
import { fetchUserProjects } from '../lib/projects';
import { blockUser, loadBlocked, openConversation, unblockUser } from '../lib/messages';
import { blockUserAdmin } from '../lib/api';
import { contactInfo } from '../lib/misc';
import { ROLE_LABELS } from '../lib/constants';
import { Social, fetchJoinedProjects, fetchSocial, fetchTagged, hostOf, isLongBio, safeUrl, shortBio } from '../lib/profileExtras';

type Tab = 'posts' | 'about' | 'projects' | 'tagged' | 'saved';

export default function ProfileView({ userId }: { userId: string }) {
  const router = useRouter();
  const { user, getUser, cacheProfiles, isAdmin } = useAuth();
  const isMe = user?.id === userId;
  const [profile, setProfile] = useState<User | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [counts, setCounts] = useState({ followers: 0, following: 0, iFollow: false });
  const [tab, setTab] = useState<Tab>('posts');
  const [posts, setPosts] = useState<PostView[]>([]);
  const [tagged, setTagged] = useState<PostView[] | null>(null);
  const [saved, setSaved] = useState<PostView[] | null>(null);
  const [projects, setProjects] = useState<Project[]>([]);
  const [joined, setJoined] = useState<Project[]>([]);
  const [social, setSocial] = useState<Social | null>(null);
  const [isBlocked, setIsBlocked] = useState(false);
  const [bioMore, setBioMore] = useState(false);
  const [busy, setBusy] = useState(false);
  // NOTE: every hook must stay above the early returns below (a hook after them crashed the screen).
  const [sheet, setSheet] = useState<null | 'more' | 'report'>(null);

  const load = useCallback(async () => {
    if (!user) return;
    setError('');
    try {
      const p = isMe ? user : await fetchProfile(userId);
      setProfile(p);
      if (p) {
        cacheProfiles([p]);
        const [c, po, pr] = await Promise.all([followCounts(userId, user.id, isMe), fetchUserPosts(user.id, userId), fetchUserProjects(userId)]);
        setCounts(c); setPosts(po.posts); cacheProfiles(po.profiles); setProjects(pr.list); cacheProfiles(pr.profiles);
        // Everything below is optional: a failure only hides that part and never blocks the profile.
        fetchSocial(userId, user.id, isMe).then((r) => { setSocial(r.social); cacheProfiles(r.mutualProfiles); }).catch(() => {});
        fetchJoinedProjects(userId, pr.list.map((x) => x.id)).then(setJoined).catch(() => {});
        if (!isMe) loadBlocked().then((ids) => setIsBlocked(ids.includes(userId))).catch(() => {});
      }
    } catch (e: any) { setError(e.message); }
    setLoading(false);
  }, [user, userId, isMe, cacheProfiles]);
  useEffect(() => { load(); /* eslint-disable-next-line */ }, [userId, user?.id]);
  useEffect(() => {
    if (!user || !profile) return;
    if (tab === 'tagged' && tagged === null) fetchTagged(user.id, userId).then((r) => { cacheProfiles(r.profiles); setTagged(r.posts); }).catch(() => setTagged([]));
    if (tab === 'saved' && isMe && saved === null) fetchSaved(user.id).then((r) => { cacheProfiles(r.profiles); setSaved(r.posts); }).catch(() => setSaved([]));
  }, [tab, user, profile, userId, isMe]); // eslint-disable-line react-hooks/exhaustive-deps

  if (loading) return <Loading />;
  if (!profile) return <EmptyState title="Kullanıcı bulunamadı" text={error || 'Bu profil mevcut değil veya kaldırılmış olabilir.'} />;

  const url = `${API_URL}/profil/${profile.id}`;
  const toggleFollow = async () => {
    setBusy(true);
    try { await setFollow(user!.id, userId, !counts.iFollow); setCounts((c) => ({ ...c, iFollow: !c.iFollow, followers: Math.max(0, c.followers + (c.iFollow ? -1 : 1)) })); }
    catch (e: any) { Alert.alert('Hata', e.message); }
    setBusy(false);
  };
  const message = async () => { try { router.push(`/chat/${await openConversation(userId)}`); } catch (e: any) { Alert.alert('Hata', e.message); } };
  const more = () => setSheet('more');
  const shareProfile = () => { Share.share({ message: `${profile.name} · FSMVÜ Sosyal Ağ\n${url}` }).catch(() => {}); };
  const copyLink = () => { Share.share({ message: url }).catch(() => {}); }; // no clipboard dependency: the share sheet offers "Copy"
  const doBlock = async () => { try { await blockUser(user!.id, userId); setIsBlocked(true); Alert.alert('Kişi engellendi. Sana mesaj gönderemez, bildirimlerin ondan gelmez.'); } catch (e: any) { Alert.alert('Hata', e.message); } };
  const doUnblock = async () => { try { await unblockUser(user!.id, userId); setIsBlocked(false); Alert.alert('Engel kaldırıldı.'); } catch (e: any) { Alert.alert('Hata', e.message); } };
  const USER_REASONS: [string, string][] = [['fake', 'Sahte hesap / taklit'], ['harass', 'Taciz veya zorbalık'], ['content', 'Uygunsuz profil içeriği'], ['spam', 'Spam'], ['other', 'Diğer']];
  const moreActions: SheetAction[] = [
    { key: 'contact', label: 'İletişim bilgisi', icon: 'call-outline', onPress: async () => { try { const c = await contactInfo(userId); Alert.alert('İletişim', c?.email || c?.phone ? [c?.email, c?.phone].filter(Boolean).join('\n') : 'Bu kişi iletişim bilgisini paylaşmıyor.'); } catch (e: any) { Alert.alert('Hata', e.message); } } },
    { key: 'share', label: 'Profili paylaş…', icon: 'share-outline', onPress: shareProfile },
    { key: 'copy', label: 'Profil bağlantısını kopyala', icon: 'link-outline', onPress: copyLink },
    { key: 'block', label: isBlocked ? 'Engeli kaldır' : 'Engelle', icon: 'ban-outline', danger: !isBlocked, onPress: () => (isBlocked ? doUnblock() : Alert.alert('Kişi engellensin mi?', 'Engellediğin kişi seninle etkileşime giremez.', [{ text: 'Vazgeç', style: 'cancel' }, { text: 'Engelle', style: 'destructive', onPress: doBlock }])) },
    { key: 'report', label: 'Şikayet et', icon: 'flag-outline', danger: true, onPress: () => setSheet('report') },
    { key: 'admin', label: 'Yönetici: hesabı engelle', icon: 'shield-outline', danger: true, hidden: !isAdmin, onPress: () => Alert.alert('Hesap engellensin mi?', undefined, [{ text: 'Vazgeç', style: 'cancel' }, { text: 'Engelle', style: 'destructive', onPress: async () => { try { await blockUserAdmin(userId, true, 'Mobil yönetici'); Alert.alert('Hesap engellendi'); } catch (e: any) { Alert.alert('Hata', e.message); } } }]) },
  ];
  const reportActions: SheetAction[] = USER_REASONS.map(([k, label]) => ({ key: k, label, icon: 'flag-outline', onPress: async () => { try { await reportContent(user!.id, 'user', userId, label); Alert.alert('Teşekkürler', 'Şikâyetin iletildi. Teşekkürler; ekibimiz inceleyecek.'); } catch (e: any) { Alert.alert('Hata', e.message); } } }));

  const bio = profile.bio || '';
  const longBio = isLongBio(bio);
  const projectsN = projects.length + joined.length;
  const meta = [[profile.department, profile.year].filter(Boolean).join(' · '), profile.faculty].filter(Boolean);
  const tabs: { id: Tab; label: string; icon: any; n?: number }[] = [
    { id: 'posts', label: 'Gönderiler', icon: 'grid-outline' },
    { id: 'about', label: 'Hakkında', icon: 'person-outline' },
    { id: 'projects', label: 'Projeler', icon: 'briefcase-outline', n: projectsN },
    { id: 'tagged', label: 'Etiketlenenler', icon: 'people-outline' },
    ...(isMe ? [{ id: 'saved' as Tab, label: 'Kaydedilenler', icon: 'bookmark-outline' as any }] : []),
  ];
  const likes = projects.reduce((n, p) => n + (p.likes || 0), 0);
  const stat = (n: number, label: string, onPress: () => void) => (
    <Pressable onPress={onPress} style={{ flex: 1, alignItems: 'center' }}><Text style={{ color: colors.heading, fontWeight: '800', fontSize: 18 }}>{n}</Text><Text style={{ color: colors.muted, fontSize: 12 }}>{label}</Text></Pressable>
  );
  const postList = (list: PostView[] | null, emptyTitle: string, emptyText: string) => list === null ? <Loading /> : list.length
    ? list.map((p) => <PostCard key={p.id} post={p} onChange={(n) => { const f = (a: PostView[] | null) => a && a.map((x) => (x.id === n.id ? n : x)); setPosts((a) => f(a)!); setTagged(f); setSaved(f); }} onRemoved={(id) => { setPosts((a) => a.filter((x) => x.id !== id)); setTagged((a) => a && a.filter((x) => x.id !== id)); setSaved((a) => a && a.filter((x) => x.id !== id)); }} />)
    : <EmptyState title={emptyTitle} text={emptyText} />;
  const ring = social?.storyAuthor ? (social.storySeen && !isMe ? colors.borderStrong : colors.primary) : null;

  return (
    <Screen onRefresh={load} edges={['left', 'right']} style={{ padding: 0, gap: 0 }}>
      {profile.cover ? <Image source={{ uri: profile.cover }} style={{ height: 140 }} contentFit="cover" /> : <View style={{ height: 110, backgroundColor: colors.navy700 }} />}
      <View style={{ paddingHorizontal: 16, marginTop: -46, flexDirection: 'row', alignItems: 'flex-end', gap: 12 }}>
        <Pressable disabled={!ring} onPress={() => router.push(`/story/${profile.id}`)} accessibilityLabel={tr('{ad} hikâyesini izle', { ad: profile.name })}
          style={{ padding: 3, borderRadius: 60, borderWidth: ring ? 3 : 0, borderColor: ring || 'transparent', backgroundColor: colors.bg }}>
          <View style={{ borderWidth: ring ? 0 : 4, borderColor: colors.bg, borderRadius: 50 }}><Avatar uri={profile.avatar} name={profile.name} size={92} /></View>
          {isMe ? <Pressable onPress={() => router.push('/story/new')} hitSlop={6} accessibilityLabel={tp('Hikâye ekle')} style={{ position: 'absolute', right: 0, bottom: 4, width: 28, height: 28, borderRadius: 14, backgroundColor: colors.primary, borderWidth: 2, borderColor: colors.bg, alignItems: 'center', justifyContent: 'center' }}><Ionicons name="add" size={18} color="#fff" /></Pressable> : null}
        </Pressable>
      </View>

      <View style={{ paddingHorizontal: 16, paddingTop: 10, gap: 6 }}>
        <View style={{ flexDirection: 'row', alignItems: 'center', gap: 8, flexWrap: 'wrap' }}>
          <Text style={{ fontSize: 22, fontWeight: '800', color: colors.heading }}>{profile.name}</Text>
          {social?.founder ? <Ionicons name="star" size={16} color={colors.gold} /> : null}
        </View>
        <View style={{ flexDirection: 'row', gap: 8, flexWrap: 'wrap', alignItems: 'center' }}>
          {ROLE_LABELS[profile.role] ? <View style={{ paddingHorizontal: 10, paddingVertical: 3, borderRadius: radius.pill, backgroundColor: colors.primarySoft }}><Text style={{ color: colors.primary, fontWeight: '700', fontSize: 12 }}>{ROLE_LABELS[profile.role]}</Text></View> : null}
          {!isMe && social?.followsMe ? <View style={{ paddingHorizontal: 10, paddingVertical: 3, borderRadius: radius.pill, backgroundColor: colors.surface2, borderWidth: 1, borderColor: colors.border }}><Text style={{ color: colors.textSoft, fontSize: 12 }}>Seni takip ediyor</Text></View> : null}
        </View>
        {profile.headline ? <Text style={{ color: colors.text, fontSize: 15, fontWeight: '600' }}>{profile.headline}</Text> : null}
        {meta.length || social?.location || social?.club ? (
          <View style={{ gap: 3 }}>
            {meta[0] ? <View style={{ flexDirection: 'row', gap: 6, alignItems: 'center' }}><Ionicons name="school-outline" size={15} color={colors.muted} /><Text style={{ color: colors.textSoft }}>{meta[0]}</Text></View> : null}
            {meta[1] ? <View style={{ flexDirection: 'row', gap: 6, alignItems: 'center' }}><Ionicons name="business-outline" size={15} color={colors.muted} /><Text style={{ color: colors.textSoft }}>{meta[1]}</Text></View> : null}
            {social?.location ? <View style={{ flexDirection: 'row', gap: 6, alignItems: 'center' }}><Ionicons name="location-outline" size={15} color={colors.muted} /><Text style={{ color: colors.textSoft }}>{social.location}</Text></View> : null}
            {social?.club ? <Pressable onPress={() => router.push(`/club/${social.club!.id}`)} style={{ flexDirection: 'row', gap: 6, alignItems: 'center' }}><Ionicons name="flag-outline" size={15} color={colors.muted} /><Text style={{ color: colors.primary, fontWeight: '600' }}>{social.club.name}</Text></Pressable> : null}
          </View>
        ) : null}
        {bio ? <Text style={{ color: colors.text, lineHeight: 21 }}>{longBio && !bioMore ? `${shortBio(bio)} ` : bio}{longBio ? <Text style={{ color: colors.primary, fontWeight: '600' }} onPress={() => setBioMore(!bioMore)}>{bioMore ? ' daha az' : ' devamı'}</Text> : null}</Text> : null}
        {social?.website || profile.linkedin || profile.github ? (
          <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 14 }}>
            {social?.website ? <Pressable onPress={() => Linking.openURL(safeUrl(social.website))}><Text style={{ color: colors.primary, fontWeight: '600' }}>🔗 {hostOf(social.website)}</Text></Pressable> : null}
            {profile.linkedin ? <Pressable onPress={() => Linking.openURL(profile.linkedin.startsWith('http') ? profile.linkedin : `https://linkedin.com/in/${profile.linkedin}`)}><Text style={{ color: colors.primary, fontWeight: '600' }}>LinkedIn</Text></Pressable> : null}
            {profile.github ? <Pressable onPress={() => Linking.openURL(profile.github.startsWith('http') ? profile.github : `https://github.com/${profile.github}`)}><Text style={{ color: colors.primary, fontWeight: '600' }}>GitHub</Text></Pressable> : null}
          </View>
        ) : null}
        {!isMe && social && social.mutual.total > 0 ? (
          <Pressable onPress={() => router.push(`/follow/${userId}?kind=followers`)} style={{ flexDirection: 'row', alignItems: 'center', gap: 8 }}>
            <View style={{ flexDirection: 'row' }}>{social.mutual.ids.map((id, i) => <View key={id} style={{ marginLeft: i ? -8 : 0 }}><Avatar uri={getUser(id).avatar} name={getUser(id).name} size={22} /></View>)}</View>
            <Text style={{ color: colors.muted, fontSize: 12, flex: 1 }}>{social.mutual.total > social.mutual.ids.length ? tr('{ad} ve {n} ortak bağlantı daha takip ediyor', { ad: social.mutual.ids.map((id) => getUser(id).name.split(' ')[0]).join(', '), n: social.mutual.total - social.mutual.ids.length }) : tr('{ad} takip ediyor', { ad: social.mutual.ids.map((id) => getUser(id).name.split(' ')[0]).join(', ') })}</Text>
          </Pressable>
        ) : null}
      </View>

      <View style={{ flexDirection: 'row', paddingVertical: 14, marginTop: 6, borderTopWidth: 1, borderBottomWidth: 1, borderColor: colors.border, marginHorizontal: 16 }}>
        {stat(posts.length, tp('gönderi') as string, () => setTab('posts'))}
        {stat(counts.followers, tp('takipçi') as string, () => router.push(`/follow/${userId}?kind=followers`))}
        {stat(counts.following, tp('takip') as string, () => router.push(`/follow/${userId}?kind=following`))}
        {stat(projectsN, tp('proje') as string, () => setTab('projects'))}
      </View>

      <View style={{ paddingHorizontal: 16, paddingTop: 12, gap: 10 }}>
        {isMe ? (
          <View style={{ flexDirection: 'row', gap: 8 }}>
            <Button title="Profili düzenle" onPress={() => router.push('/edit-profile')} style={{ flex: 1 }} />
            <Button title="Gönderi ekle" variant="secondary" onPress={() => router.push('/post/new')} style={{ flex: 1 }} />
            <Button title="Ayarlar" variant="secondary" onPress={() => router.push('/settings')} />
          </View>
        ) : isBlocked ? (
          <Button title="Engeli kaldır" variant="secondary" onPress={doUnblock} />
        ) : (
          <View style={{ flexDirection: 'row', gap: 8 }}>
            <Button title={counts.iFollow ? 'Takipte' : 'Takip et'} variant={counts.iFollow ? 'secondary' : 'primary'} onPress={toggleFollow} loading={busy} style={{ flex: 1 }} />
            <Button title="Mesaj" variant="secondary" onPress={message} style={{ flex: 1 }} />
            <Button title="⋯" variant="secondary" onPress={more} />
          </View>
        )}
        {isMe ? <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 8 }}>
          {user?.role === 'club_rep' || isAdmin ? <Button small variant="ghost" title="Kulüp paneli" onPress={() => router.push('/club-panel')} /> : null}
          {isAdmin ? <Button small variant="ghost" title="Yönetim" onPress={() => router.push('/admin')} /> : null}
          <Button small variant="ghost" title="Geri bildirim" onPress={() => router.push('/feedback')} />
        </View> : null}
        {user ? <HighlightsRow ownerId={userId} me={user.id} /> : null}
      </View>

      <View style={{ flexDirection: 'row', marginTop: 10, borderBottomWidth: 1, borderColor: colors.border }}>
        {tabs.map((tb) => (
          <Pressable key={tb.id} onPress={() => setTab(tb.id)} accessibilityRole="tab" accessibilityState={{ selected: tab === tb.id }} accessibilityLabel={tb.label}
            style={{ flex: 1, alignItems: 'center', paddingVertical: 10, borderBottomWidth: 2, borderColor: tab === tb.id ? colors.primary : 'transparent' }}>
            <Ionicons name={tb.icon} size={20} color={tab === tb.id ? colors.primary : colors.muted} />
            <Text numberOfLines={1} style={{ fontSize: 10, marginTop: 2, color: tab === tb.id ? colors.primary : colors.muted, fontWeight: tab === tb.id ? '700' : '500' }}>{tb.label}{tb.n ? ` ${tb.n}` : ''}</Text>
          </Pressable>
        ))}
      </View>

      <View style={{ padding: 16, gap: 12 }}>
        <ErrorBanner message={error} onRetry={load} />
        {tab === 'posts' ? postList(posts, isMe ? 'İlk gönderini paylaş' : 'Henüz gönderi yok', isMe ? 'Fotoğraf, video, yazı, anket ya da projeni paylaştığında burada görünür.' : 'Bu kullanıcı henüz bir gönderi paylaşmadı.') : null}
        {tab === 'about' ? <ProfileAbout profile={profile} isMe={isMe} social={social} ownedCount={projects.length} joinedCount={joined.length} likes={likes} /> : null}
        {tab === 'tagged' ? postList(tagged, isMe ? 'Etiketlendiğin gönderiler' : 'Etiketlenen gönderi yok', isMe ? 'Biri seni bir gönderide etiketlediğinde burada görünür.' : 'Bu kişinin etiketlendiği bir gönderi yok.') : null}
        {tab === 'saved' && isMe ? postList(saved, 'Kaydedilenler', 'Gönderilerdeki kaydet düğmesine bastığında burada toplanır. Kaydettiklerini yalnızca sen görürsün.') : null}
        {tab === 'projects' ? (
          <View style={{ gap: 12 }}>
            <Text style={{ color: colors.heading, fontWeight: '800', fontSize: 16 }}>{isMe ? 'Açtığım projeler' : 'Açtığı projeler'} {projects.length}</Text>
            {projects.length ? projects.map((p) => <ProjectCard key={p.id} project={p} />) : <EmptyState title="Henüz proje yok" text={isMe ? 'İlk projeni paylaş ve takımını kur.' : 'Bu kullanıcı henüz bir proje paylaşmadı.'} />}
            {isMe && !projects.length ? <Button title="Yeni proje paylaş" onPress={() => router.push('/project/new')} /> : null}
            {joined.length ? <><Text style={{ color: colors.heading, fontWeight: '800', fontSize: 16, marginTop: 6 }}>Dahil olduğu projeler {joined.length}</Text>{joined.map((p) => <ProjectCard key={p.id} project={p} />)}</> : null}
          </View>
        ) : null}
      </View>
      <ActionSheet visible={sheet === 'more'} title={profile.name} actions={moreActions} onClose={() => setSheet(null)} />
      <ActionSheet visible={sheet === 'report'} title="Şikâyet nedeni" actions={reportActions} onClose={() => setSheet(null)} />
    </Screen>
  );
}
