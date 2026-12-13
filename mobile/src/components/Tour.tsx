import React, { useCallback, useEffect, useState } from 'react';
import { Modal, Pressable, ScrollView, View } from 'react-native';
import AsyncStorage from '@react-native-async-storage/async-storage';
import { Ionicons } from '@expo/vector-icons';
import { useRouter } from 'expo-router';
import { Text } from './T';
import { Button } from './ui';
import { colors, radius } from '../theme';
import { useAuth } from '../context/AuthContext';
import { supabase } from '../lib/supabase';
import { t } from '../i18n';

const DONE = (id: string) => `tur:bitti:${id}`;
type Step = { id: string; icon: any; route: string; title: string; text: string };

/** Steps mirror the web tour (Tour.jsx STEPS); the Student Area step is omitted (that module is switched off on the web too) and "Kulübüm" shows only for club representatives. */
export function tourSteps(isClubRep: boolean): Step[] {
  const s: Step[] = [
    { id: 'akis', icon: 'home', route: '/(tabs)', title: 'Akış ve hikâyeler', text: 'Kampüste neler olduğunu buradan izlersin. En üstteki halkalar 24 saatlik hikâyelerdir; kendi hikâyeni “+” ile eklersin.' },
    { id: 'paylas', icon: 'add-circle', route: '/post/new', title: 'Paylaş', text: 'Fotoğraf, video, anket ya da proje paylaşmak için bu düğmeye dokun.' },
    { id: 'arama', icon: 'search', route: '/(tabs)/explore', title: 'Hızlı arama', text: 'Kişi, proje, kulüp ya da #etiket ara.' },
    { id: 'mesajlar', icon: 'chatbubble', route: '/(tabs)/messages', title: 'Mesajlar', text: 'Arkadaşlarınla anlık yazış; fotoğraf, dosya ve tepki gönder.' },
    { id: 'bildirim', icon: 'notifications', route: '/notifications', title: 'Bildirimler', text: 'Beğeni, yorum, takip ve etkinlik hatırlatmaları burada toplanır.' },
  ];
  if (isClubRep) s.push({ id: 'kulubum', icon: 'briefcase', route: '/club-panel', title: 'Kulübüm', text: 'Kulüp temsilcisi olarak kulüp sayfanı düzenler, kulüp adına duyuru ve etkinlik paylaşır, üyelik başvurularını buradan yönetirsin.' });
  s.push(
    { id: 'kulupler', icon: 'people', route: '/(tabs)/events?mode=clubs', title: 'Kulüpler', text: 'Kulüpleri keşfet, üye ol; etkinlik ve duyurular akışına gelsin.' },
    { id: 'asistan', icon: 'sparkles', route: '/assistant', title: 'Asistan', text: 'Takıldığında yapay zekâ asistanına sor: siteyi kullanma, ders çalışma ve kampüs hayatı hakkında yardım eder.' },
    { id: 'ayarlar', icon: 'settings', route: '/settings', title: 'Ayarlar', text: 'Tema, dil, bildirimler ve gizlilik burada. Bu turu da buradan yeniden başlatabilirsin.' },
  );
  return s;
}

/** New member (not finished on the server, or joined in the last 21 days when the server flag is unavailable) and not finished on this device. */
export function shouldWelcome(user: { id: string; createdAt?: string; prefs?: { ready?: boolean; welcomeDone?: string | null } } | null, localDone: boolean) {
  if (!user || localDone) return false;
  if (user.prefs?.ready) return !user.prefs.welcomeDone;
  return Boolean(user.createdAt && Date.now() - new Date(user.createdAt).getTime() < 21 * 864e5);
}

/** Welcome card + step-by-step tour (web Tour). Auto-opens once for new members; restart from Settings with `force`. */
export default function Tour({ force, onClosed }: { force?: boolean; onClosed?: () => void }) {
  const { user, refreshUser } = useAuth();
  const router = useRouter();
  const [mode, setMode] = useState<'off' | 'welcome' | 'steps'>('off');
  const [i, setI] = useState(0);
  const steps = tourSteps(user?.role === 'club_rep');

  useEffect(() => {
    if (!user) return;
    if (force) { setMode('welcome'); return; }
    let on = true;
    AsyncStorage.getItem(DONE(user.id)).then((v) => { if (on && shouldWelcome(user, !!v)) setMode('welcome'); }).catch(() => {});
    return () => { on = false; };
  }, [user?.id, user?.prefs?.welcomeDone, force]); // eslint-disable-line react-hooks/exhaustive-deps

  const close = useCallback(() => {
    setMode('off'); onClosed?.();
    if (!user) return;
    AsyncStorage.setItem(DONE(user.id), '1').catch(() => {});
    if (user.prefs?.ready && !user.prefs.welcomeDone) supabase.rpc('fsm_hosgeldin', { p_bitti: true }).then(() => refreshUser(), () => {});
  }, [user, refreshUser, onClosed]);

  if (!user || mode === 'off') return null;
  const first = (user.name || '').split(' ')[0];
  const step = steps[i];
  const row = (icon: any, text: string) => <View style={{ flexDirection: 'row', gap: 10, alignItems: 'center' }}><Ionicons name={icon} size={18} color={colors.primary} /><Text style={{ color: colors.text, flex: 1 }}>{t(text)}</Text></View>;
  return (
    <Modal transparent animationType="fade" visible onRequestClose={close}>
      <View style={{ flex: 1, backgroundColor: 'rgba(8,14,28,.72)', justifyContent: 'center', padding: 20 }} accessibilityViewIsModal>
        <View style={{ backgroundColor: colors.surface, borderRadius: radius.lg, padding: 20, gap: 12, maxHeight: '88%' }}>
          {mode === 'welcome' ? (
            <ScrollView contentContainerStyle={{ gap: 12 }}>
              <Text style={{ fontSize: 22, fontWeight: '800', color: colors.heading }}>{t('FSMVÜ Sosyal Ağ’a hoş geldiniz')}</Text>
              <Text style={{ color: colors.primary, fontWeight: '700' }}>{t('Merhaba {ad}, aramıza katıldığın için çok mutluyuz!', { ad: first })}</Text>
              <Text style={{ color: colors.textSoft, lineHeight: 21 }}>{t('Kampüsün tamamı tek yerde: arkadaşların, kulüpler, etkinlikler, ders notların ve belgelerin. Bir dakikalık kısa bir turla en çok işine yarayacak yerleri gösterelim.')}</Text>
              {row('home', 'Akış, hikâyeler ve mesajlarla kampüsten haberdar ol')}
              {row('briefcase', 'Proje ilanları: ekip kur, takım arkadaşı bul, birlikte üret')}
              {row('people', 'Kulüpler ve etkinlikler: kampüste olan biteni kaçırma')}
              <Button title="Turu başlat" onPress={() => { setI(0); setMode('steps'); }} />
              <Button variant="ghost" title="Daha sonra" onPress={close} />
            </ScrollView>
          ) : (
            <>
              <View style={{ flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' }}>
                <Text style={{ color: colors.muted, fontWeight: '700' }}>{t('{i} / {n}', { i: i + 1, n: steps.length })}</Text>
                <Pressable onPress={close} hitSlop={10} accessibilityRole="button" accessibilityLabel={t('Turu kapat')}><Ionicons name="close" size={22} color={colors.textSoft} /></Pressable>
              </View>
              <View style={{ alignItems: 'center', gap: 10, paddingVertical: 8 }}>
                <View style={{ width: 64, height: 64, borderRadius: 32, backgroundColor: colors.primarySoft, alignItems: 'center', justifyContent: 'center' }}><Ionicons name={step.icon} size={30} color={colors.primary} /></View>
                <Text style={{ fontSize: 19, fontWeight: '800', color: colors.heading, textAlign: 'center' }}>{t(step.title)}</Text>
                <Text style={{ color: colors.textSoft, lineHeight: 21, textAlign: 'center' }}>{t(step.text)}</Text>
              </View>
              <Button variant="secondary" title="Bu sayfaya git" onPress={() => { const r = step.route; close(); router.push(r as any); }} />
              <View style={{ flexDirection: 'row', gap: 10 }}>
                {i > 0 ? <View style={{ flex: 1 }}><Button variant="ghost" title="Geri" onPress={() => setI(i - 1)} /></View> : null}
                <View style={{ flex: 1 }}>{i < steps.length - 1 ? <Button title="İleri" onPress={() => setI(i + 1)} /> : <Button title="Bitir" onPress={close} />}</View>
              </View>
            </>
          )}
        </View>
      </View>
    </Modal>
  );
}
