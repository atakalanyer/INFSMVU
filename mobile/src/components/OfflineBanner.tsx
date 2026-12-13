import React, { useEffect, useState } from 'react';
import { View } from 'react-native';
import { Text } from './T';
import NetInfo from '@react-native-community/netinfo';
import { SafeAreaView } from 'react-native-safe-area-context';
import { colors } from '../theme';

/** Shows a banner while the device has no internet connection. */
export function OfflineBanner() {
  const [offline, setOffline] = useState(false);
  useEffect(() => NetInfo.addEventListener((s) => setOffline(s.isConnected === false || s.isInternetReachable === false)), []);
  if (!offline) return null;
  return (
    <SafeAreaView edges={['top']} style={{ backgroundColor: colors.danger }}>
      <View style={{ padding: 6 }}><Text style={{ color: '#fff', textAlign: 'center', fontWeight: '600' }}>İnternet bağlantısı yok</Text></View>
    </SafeAreaView>
  );
}
