import React, { useEffect, useRef, useState } from 'react';
import { Pressable, View } from 'react-native';
import AsyncStorage from '@react-native-async-storage/async-storage';
import { Ionicons } from '@expo/vector-icons';
import { useRouter } from 'expo-router';
import { Text } from './T';
import { colors, radius } from '../theme';
import { useAuth } from '../context/AuthContext';
import { supabase } from '../lib/supabase';
import { myFollowingIds } from '../lib/people';
import { t } from '../i18n';

const KEY = (id: string) => `karsilama:${id}`;

/** "Profilini tamamla" card (web Onboarding): only for members who joined in the last 30 days with an incomplete profile; snooze 3 days or dismiss. */
export function OnboardingCard() {
  const { user } = useAuth();
  const router = useRouter();
  const [posts, setPosts] = useState<number | null>(null);
  const [follows, setFollows] = useState<number | null>(null);
  const [state, setState] = useState<string | null | undefined>(undefined);
  const [open, setOpen] = useState(false);
  useEffect(() => {
    if (!user) return;
    let on = true;
    AsyncStorage.getItem(KEY(user.id)).then((v) => on && setState(v)).catch(() => on && setState(null));
    supabase.from('posts').select('id', { count: 'exact', head: true }).eq('author_id', user.id).then(({ count }) => on && setPosts(count || 0), () => on && setPosts(0));
    myFollowingIds(user.id).then((l) => on && setFollows(l.length)).catch(() => on && setFollows(0));
    return () => { on = false; };
  }, [user?.id]); // eslint-disable-line react-hooks/exhaustive-deps
  if (!user || state === undefined || posts === null || follows === null) return null;
  const young = !!user.createdAt && Date.now() - new Date(user.createdAt).getTime() < 30 * 864e5;
  const snoozed = !!state?.startsWith('sonra:') && Date.now() - Number(state.slice(6)) < 3 * 864e5;
  if (state === 'tamam' || !young || snoozed) return null;
  const steps = [
    { ok: !!user.avatar, icon: 'camera', label: 'Profil fotoğrafı ekle', to: '/edit-profile' },
    { ok: !!(user.headline && user.bio), icon: 'create', label: 'Kısa bir başlık ve biyografi yaz', to: '/edit-profile' },
    { ok: (user.skills || []).length >= 3, icon: 'sparkles', label: 'En az 3 beceri seç', to: '/edit-profile' },
    { ok: follows >= 3, icon: 'person-add', label: '3 kişiyi takip et', to: '/(tabs)/explore' },
    { ok: posts > 0, icon: 'image', label: 'İlk paylaşımını yap', to: '/post/new' },
  ];
  const done = steps.filter((s) => s.ok).length;
  if (done === steps.length) return null;
  const next = steps.find((s) => !s.ok)!;
  return (
    <View accessibilityLabel={t('Profilini tamamla')} style={{ backgroundColor: colors.surface, borderRadius: radius.lg, borderWidth: 1, borderColor: colors.border, padding: 12, gap: 8 }}>
      <View style={{ flexDirection: 'row', alignItems: 'center', gap: 10 }}>
        <View style={{ width: 42, height: 42, borderRadius: 21, borderWidth: 3, borderColor: colors.primary, alignItems: 'center', justifyContent: 'center' }}><Text style={{ fontSize: 12, fontWeight: '800', color: colors.heading }}>{done}/{steps.length}</Text></View>
        <Pressable style={{ flex: 1 }} onPress={() => router.push(next.to as any)} accessibilityRole="button">
          <Text style={{ fontWeight: '800', color: colors.heading }}>{t('Profilini tamamla')}</Text>
          <Text style={{ color: colors.primary, fontWeight: '600' }}>{t(next.label)} ›</Text>
        </Pressable>
        <Pressable onPress={() => setOpen((o) => !o)} hitSlop={8} accessibilityRole="button" accessibilityState={{ expanded: open }} accessibilityLabel={t('Tüm adımlar')}><Ionicons name={open ? 'chevron-up' : 'chevron-down'} size={20} color={colors.textSoft} /></Pressable>
        <Pressable onPress={() => { const v = `sonra:${Date.now()}`; AsyncStorage.setItem(KEY(user.id), v).catch(() => {}); setState(v); }} hitSlop={8} accessibilityRole="button" accessibilityLabel={t('Sonra hatırlat')}><Ionicons name="close" size={20} color={colors.textSoft} /></Pressable>
      </View>
      {open ? steps.map((s) => (
        <Pressable key={s.label} onPress={() => router.push(s.to as any)} accessibilityRole="button" style={{ flexDirection: 'row', alignItems: 'center', gap: 10, paddingVertical: 4 }}>
          <Ionicons name={s.ok ? 'checkmark-circle' : (s.icon as any)} size={18} color={s.ok ? colors.success : colors.textSoft} />
          <Text style={{ color: s.ok ? colors.muted : colors.text, textDecorationLine: s.ok ? 'line-through' : 'none' }}>{t(s.label)}</Text>
        </Pressable>
      )) : null}
    </View>
  );
}

const LAST = 'selam:son';
let shownThisLaunch = false;
export const GREETING_PREF = 'asistan-selam'; // device-local ('kapali' = off); the server's fsm_tercih_kaydet does not accept this key
const periodOf = (h: number) => (h >= 5 && h < 11 ? 'sabah' : h >= 11 && h < 17 ? 'ogle' : h >= 17 && h < 22 ? 'aksam' : 'gece');
const TITLES: Record<string, string> = { sabah: 'Günaydın {ad}! ☀️', ogle: 'İyi günler {ad}! 👋', aksam: 'İyi akşamlar {ad}! 🌆', gece: 'İyi geceler {ad}! 🌙' };
export const GREETING_TEXTS: Record<string, string[]> = {
  sabah: ['Yeni bir gün, yeni fikirler. Kampüste bugün neler oluyor, birlikte bakalım mı?', 'Kahveni aldıysan derse hazırsın. Notlarını defterine almayı unutma!', 'Bugün de harika işler çıkaracağına eminim. Bir sorun olursa buradayım.', 'Sabah enerjisiyle akışa bir göz atmaya ne dersin?'],
  ogle: ['Günün yarısı geride kaldı. Kısa bir mola iyi gelebilir.', 'Arkadaşların neler paylaşmış, birlikte bakalım mı?', 'Bir ödev mi var? Belgelerinde rahatça yazabilirsin, ben de yardım ederim.', 'Kulüplerde yeni etkinlikler olabilir, kaçırma!'],
  aksam: ['Günün nasıl geçti? Notlarını toparlamak için güzel bir zaman.', 'Akşam çalışmasına hazır mısın? Planlamanda yardımcı olabilirim.', 'Mesajlarına bir göz atmak isteyebilirsin. Yoğun bir gündü!', 'Bugün öğrendiklerini kısa bir özetle defterine yazmaya ne dersin?'],
  gece: ['Geç oldu; dinlenmeyi de unutma. Yarın için buradayım.', 'Gece kuşu musun? Kısa ve verimli çalış, sonra iyi bir uyku.', 'Sessiz saatler not toparlamak için ideal. Kolay gelsin!', 'Yarının planını şimdiden yapmak ister misin? Sorarsan yardım ederim.'],
};

/** Short time-of-day hello from the assistant, once per app launch (local templates: no AI call, nothing is sent anywhere). Tap opens the assistant. */
export function AssistantGreeting() {
  const { user } = useAuth();
  const router = useRouter();
  const [msg, setMsg] = useState<{ title: string; text: string } | null>(null);
  const timer = useRef<any>(null);
  useEffect(() => {
    if (!user || shownThisLaunch) return;
    shownThisLaunch = true;
    let on = true;
    (async () => {
      if ((await AsyncStorage.getItem(GREETING_PREF).catch(() => null)) === 'kapali') return;
      const p = periodOf(new Date().getHours());
      const last = (await AsyncStorage.getItem(LAST).catch(() => '')) || '';
      const options = GREETING_TEXTS[p].map((_, i) => `${p}.${i + 1}`).filter((k) => k !== last);
      const key = options[Math.floor(Math.random() * options.length)];
      AsyncStorage.setItem(LAST, key).catch(() => {});
      const ad = (user.name || '').trim().split(/\s+/)[0] || '';
      if (on) { setMsg({ title: t(TITLES[p], { ad }), text: t(GREETING_TEXTS[p][Number(key.split('.')[1]) - 1]) }); timer.current = setTimeout(() => on && setMsg(null), 7000); }
    })();
    return () => { on = false; clearTimeout(timer.current); };
  }, [user?.id]); // eslint-disable-line react-hooks/exhaustive-deps
  if (!msg) return null;
  return (
    <Pressable onPress={() => { setMsg(null); router.push('/assistant'); }} accessibilityRole="button" accessibilityLiveRegion="polite"
      style={{ flexDirection: 'row', alignItems: 'center', gap: 10, backgroundColor: colors.surface, borderRadius: radius.lg, borderWidth: 1, borderColor: colors.primary, padding: 12 }}>
      <View style={{ width: 36, height: 36, borderRadius: 18, backgroundColor: colors.primarySoft, alignItems: 'center', justifyContent: 'center' }}><Ionicons name="sparkles" size={18} color={colors.primary} /></View>
      <View style={{ flex: 1 }}><Text style={{ fontWeight: '800', color: colors.heading }}>{msg.title}</Text><Text style={{ color: colors.textSoft }}>{msg.text}</Text></View>
      <Pressable onPress={() => setMsg(null)} hitSlop={10} accessibilityRole="button" accessibilityLabel={t('Kapat')}><Ionicons name="close" size={18} color={colors.textSoft} /></Pressable>
    </Pressable>
  );
}
