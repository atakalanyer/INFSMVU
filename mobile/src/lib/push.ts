import { Platform } from 'react-native';
import * as Notifications from 'expo-notifications';
import Constants from 'expo-constants';
import * as SecureStore from 'expo-secure-store';
import { supabase } from './supabase';

const TOKEN_KEY = 'infsmvu.expoPushToken';
let remoteActive = false;
/** True once this device has a registered Expo push token (then OS pushes replace the local realtime notifications). */
export const isRemotePushActive = () => remoteActive;

export type PushResult = { ok: true; token: string } | { ok: false; reason: 'denied' | 'no-project-id' | 'unsupported' | 'server' };

/**
 * Registers this device for remote push: Expo push token -> register_push_token RPC (ek-35.sql).
 * The server (Netlify push-gonder) sends through the Expo Push Service when a notifications row is inserted.
 * Needs an EAS project id (extra.eas.projectId) and, on Android, a development/production build (not Expo Go).
 */
export async function registerForPush(): Promise<PushResult> {
  try {
    if (Platform.OS === 'android') {
      await Notifications.setNotificationChannelAsync('default', { name: 'Bildirimler', importance: Notifications.AndroidImportance.HIGH, vibrationPattern: [0, 200, 100, 200] });
    }
    let perm = await Notifications.getPermissionsAsync();
    if (!perm.granted) perm = await Notifications.requestPermissionsAsync();
    if (!perm.granted) return { ok: false, reason: 'denied' };
    const projectId = (Constants.expoConfig?.extra as any)?.eas?.projectId || (Constants as any).easConfig?.projectId;
    if (!projectId) return { ok: false, reason: 'no-project-id' };
    const { data: token } = await Notifications.getExpoPushTokenAsync({ projectId });
    const { error } = await supabase.rpc('register_push_token', { p_token: token, p_platform: Platform.OS === 'ios' ? 'ios' : 'android' });
    if (error) return { ok: false, reason: 'server' };
    await SecureStore.setItemAsync(TOKEN_KEY, token);
    remoteActive = true;
    return { ok: true, token };
  } catch {
    return { ok: false, reason: 'unsupported' };
  }
}

/** Removes this device's token (call before sign-out so the previous account stops receiving pushes here). */
export async function unregisterPush() {
  remoteActive = false;
  try {
    const token = await SecureStore.getItemAsync(TOKEN_KEY);
    if (token) { await supabase.from('device_push_tokens').delete().eq('token', token); await SecureStore.deleteItemAsync(TOKEN_KEY); }
  } catch { /* best effort */ }
}
