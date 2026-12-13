import React, { useEffect } from 'react';
import { View } from 'react-native';
import { Text } from '../src/components/T';
import { Stack, useRouter, useSegments } from 'expo-router';
import { StatusBar } from 'expo-status-bar';
import { SafeAreaProvider } from 'react-native-safe-area-context';
import * as Notifications from 'expo-notifications';
import { AuthProvider, useAuth } from '../src/context/AuthContext';
import { ClubProvider } from '../src/context/ClubContext';
import { BadgeProvider } from '../src/context/BadgeContext';
import { Loading } from '../src/components/ui';
import { OfflineBanner } from '../src/components/OfflineBanner';
import { colors } from '../src/theme';
import { mapLink } from '../src/lib/misc';
import { PrefsProvider, usePrefs } from '../src/context/PrefsContext';
import { t } from '../src/i18n';

const PUBLIC = ['login', 'register', 'forgot'];

function Gate() {
  const { scheme, lang, accent } = usePrefs();
  const { user, ready, configured } = useAuth();
  const segments = useSegments();
  const router = useRouter();
  const first = String(segments[0] ?? '');
  useEffect(() => {
    if (!ready) return;
    const isPublic = PUBLIC.includes(first);
    if (!user && !isPublic) router.replace('/login');
    else if (user && isPublic) router.replace('/');
  }, [user, ready, first, router]);

  // Tapping an OS notification opens the matching screen.
  useEffect(() => {
    const sub = Notifications.addNotificationResponseReceivedListener((r) => {
      const to = mapLink((r.notification.request.content.data as any)?.link);
      if (to) router.push(to as any);
    });
    return () => sub.remove();
  }, [router]);

  if (!configured) {
    return (
      <View style={{ flex: 1, padding: 28, justifyContent: 'center', backgroundColor: colors.bg }}>
        <Text style={{ fontSize: 20, fontWeight: '800', color: colors.heading, marginBottom: 8 }}>Yapılandırma eksik</Text>
        <Text style={{ color: colors.textSoft, lineHeight: 22 }}>
          EXPO_PUBLIC_SUPABASE_URL, EXPO_PUBLIC_SUPABASE_ANON_KEY ve EXPO_PUBLIC_API_URL değerleri tanımlı değil. mobile/.env.example dosyasını .env olarak kopyalayıp doldurun ve uygulamayı yeniden başlatın.
        </Text>
      </View>
    );
  }
  if (!ready) return <Loading label="Yükleniyor…" />;
  return (
    <View style={{ flex: 1 }}>
      <OfflineBanner />
      <Stack key={`${scheme}-${lang}-${accent}`} screenOptions={{ headerStyle: { backgroundColor: colors.navy800 }, headerTintColor: '#fff', headerTitleStyle: { fontWeight: '700' }, contentStyle: { backgroundColor: colors.bg } }}>
        <Stack.Screen name="(tabs)" options={{ headerShown: false }} />
        <Stack.Screen name="login" options={{ headerShown: false }} />
        <Stack.Screen name="register" options={{ title: t('Kayıt ol') }} />
        <Stack.Screen name="forgot" options={{ title: t('Parolamı unuttum') }} />
        <Stack.Screen name="post/[id]" options={{ title: t('Gönderi') }} />
        <Stack.Screen name="post/new" options={{ title: t('Yeni gönderi') }} />
        <Stack.Screen name="project/[id]" options={{ title: t('Proje') }} />
        <Stack.Screen name="project/new" options={{ title: t('Proje ilanı') }} />
        <Stack.Screen name="profile/[id]" options={{ title: t('Profil') }} />
        <Stack.Screen name="edit-profile" options={{ title: t('Profili düzenle') }} />
        <Stack.Screen name="club/[id]" options={{ title: t('Kulüp') }} />
        <Stack.Screen name="club-panel" options={{ title: t('Kulüp paneli') }} />
        <Stack.Screen name="event/[id]" options={{ title: t('Etkinlik') }} />
        <Stack.Screen name="event/edit" options={{ title: t('Etkinlik') }} />
        <Stack.Screen name="chat/[id]" options={{ title: t('Sohbet') }} />
        <Stack.Screen name="notifications" options={{ title: t('Bildirimler') }} />
        <Stack.Screen name="settings" options={{ title: t('Ayarlar') }} />
        <Stack.Screen name="saved" options={{ title: t('Kaydedilenler') }} />
        <Stack.Screen name="vitrin" options={{ title: t('Vitrin') }} />
        <Stack.Screen name="campus" options={{ title: t('Kampüs') }} />
        <Stack.Screen name="videos" options={{ title: t('Videolar') }} />
        <Stack.Screen name="tag/[tag]" options={{ title: t('Etiket') }} />
        <Stack.Screen name="follow/[id]" options={{ title: t('Takip') }} />
        <Stack.Screen name="checkin/[id]" options={{ title: t('Yoklama') }} />
        <Stack.Screen name="applications/[id]" options={{ title: t('Başvurular') }} />
        <Stack.Screen name="feedback" options={{ title: t('Geri bildirim') }} />
        <Stack.Screen name="highlight/edit" options={{ title: t('Öne çıkan') }} />
        <Stack.Screen name="story/new" options={{ title: t('Yeni hikâye') }} />
        <Stack.Screen name="story/[id]" options={{ headerShown: false, animation: 'fade' }} />
        <Stack.Screen name="assistant" options={{ title: t('FSMVÜ Asistanı') }} />
        <Stack.Screen name="certificate/[id]" options={{ title: t('Katılım belgesi') }} />
        <Stack.Screen name="admin" options={{ title: t('Yönetim') }} />
      </Stack>
    </View>
  );
}

function Themed() {
  const { scheme } = usePrefs();
  return <StatusBar style={scheme === 'dark' ? 'light' : 'light'} />;
}

export default function Root() {
  return (
    <SafeAreaProvider>
      <PrefsProvider>
      <Themed />
      <AuthProvider>
        <ClubProvider>
          <BadgeProvider>
            <Gate />
          </BadgeProvider>
        </ClubProvider>
      </AuthProvider>
      </PrefsProvider>
    </SafeAreaProvider>
  );
}
