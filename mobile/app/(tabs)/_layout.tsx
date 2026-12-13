import React from 'react';
import { t } from '../../src/i18n';
import { useLang } from '../../src/components/T';
import { Pressable, View } from 'react-native';
import { Text } from '../../src/components/T';
import { Tabs, useRouter } from 'expo-router';
import { Ionicons } from '@expo/vector-icons';
import { colors } from '../../src/theme';
import { useBadges } from '../../src/context/BadgeContext';
import { useAuth } from '../../src/context/AuthContext';
import { usePrefs } from '../../src/context/PrefsContext';

function Bell() {
  const router = useRouter();
  const { unreadNotifs } = useBadges();
  return (
    <Pressable onPress={() => router.push('/notifications')} style={{ marginRight: 14 }} accessibilityLabel="Bildirimler">
      <Ionicons name="notifications-outline" size={24} color="#fff" />
      {unreadNotifs > 0 ? <View style={{ position: 'absolute', top: -4, right: -6, backgroundColor: colors.primary, borderRadius: 9, minWidth: 18, paddingHorizontal: 4, alignItems: 'center' }}><Text style={{ color: '#fff', fontSize: 11, fontWeight: '700' }}>{unreadNotifs > 9 ? '9+' : unreadNotifs}</Text></View> : null}
    </Pressable>
  );
}

export default function TabsLayout() {
  useLang();
  const { unreadMessages } = useBadges();
  const { user } = useAuth();
  const { accent, setAccent } = usePrefs();
  // Accent chosen on the web (synced via fsm_tercih_kaydet) applies here after sign-in.
  const serverAccent = (user?.prefs as any)?.tercihler?.vurgu as string | undefined;
  React.useEffect(() => { if (serverAccent && serverAccent !== accent) setAccent(serverAccent); // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [serverAccent]);
  const icon = (n: any, nf: any) => ({ color, focused, size }: any) => <Ionicons name={focused ? n : nf} size={size} color={color} />;
  return (
    <Tabs screenOptions={{
      headerStyle: { backgroundColor: colors.navy800 }, headerTintColor: '#fff', headerTitleStyle: { fontWeight: '800' }, headerRight: () => <Bell />,
      tabBarStyle: { backgroundColor: colors.surface, borderTopColor: colors.border }, sceneStyle: { backgroundColor: colors.bg }, tabBarActiveTintColor: colors.primary, tabBarInactiveTintColor: colors.muted, tabBarLabelStyle: { fontWeight: '600', fontSize: 11 },
    }}>
      <Tabs.Screen name="index" options={{ title: t('Akış'), tabBarIcon: icon('home', 'home-outline') }} />
      <Tabs.Screen name="explore" options={{ title: t('Keşfet'), tabBarIcon: icon('compass', 'compass-outline') }} />
      <Tabs.Screen name="events" options={{ title: t('Etkinlikler'), tabBarIcon: icon('calendar', 'calendar-outline') }} />
      <Tabs.Screen name="messages" options={{ title: t('Mesajlar'), tabBarIcon: icon('chatbubbles', 'chatbubbles-outline'), tabBarBadge: unreadMessages > 0 ? unreadMessages : undefined }} />
      <Tabs.Screen name="profile" options={{ title: t('Profil'), tabBarIcon: icon('person', 'person-outline') }} />
    </Tabs>
  );
}
