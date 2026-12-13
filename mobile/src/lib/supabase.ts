import 'react-native-url-polyfill/auto';
import { AppState } from 'react-native';
import { createClient } from '@supabase/supabase-js';
import { SUPABASE_ANON_KEY, SUPABASE_URL, isConfigured } from './config';
import { secureStorage } from './secureStorage';

/** Same Supabase project as the web app (same DB, auth, storage, RLS). */
export const supabase = createClient(
  isConfigured ? SUPABASE_URL : 'https://not-configured.invalid',
  isConfigured ? SUPABASE_ANON_KEY : 'not-configured',
  {
    auth: { storage: secureStorage, autoRefreshToken: true, persistSession: true, detectSessionInUrl: false, storageKey: 'fsmvu_auth' },
    realtime: { params: { eventsPerSecond: 10 } },
  }
);

// Refresh tokens only while the app is in the foreground (recommended for React Native).
AppState.addEventListener('change', (s) => {
  if (s === 'active') supabase.auth.startAutoRefresh();
  else supabase.auth.stopAutoRefresh();
});

export const publicUrl = (bucket: string, path?: string | null) =>
  path ? supabase.storage.from(bucket).getPublicUrl(path).data.publicUrl : '';
