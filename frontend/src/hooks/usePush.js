import { useCallback, useEffect, useState } from 'react';
import { supabase } from '../lib/supabase';

import { t } from '../i18n';
const b64ToUint8 = (b64) => {
  const pad = '='.repeat((4 - (b64.length % 4)) % 4);
  const raw = atob((b64 + pad).replace(/-/g, '+').replace(/_/g, '/'));
  return Uint8Array.from([...raw].map((c) => c.charCodeAt(0)));
};

const isIos = () => /iphone|ipad|ipod/i.test(navigator.userAgent);
const isStandalone = () => window.matchMedia?.('(display-mode: standalone)').matches || window.navigator.standalone === true;

/**
 * Tarayıcı / telefon bildirimi (web push).
 * durum: 'yok' (desteklenmiyor) | 'ios-ekle' (iPhone'da önce ana ekrana eklenmeli) | 'engelli' | 'kapali' | 'acik' | 'ayarsiz'
 */
export default function usePush(userId) {
  const [state, setState] = useState('kapali');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');

  const supported = typeof window !== 'undefined' && 'serviceWorker' in navigator && 'PushManager' in window && 'Notification' in window;

  const refresh = useCallback(async () => {
    if (!supported) { setState(isIos() && !isStandalone() ? 'ios-ekle' : 'yok'); return; }
    if (Notification.permission === 'denied') { setState('engelli'); return; }
    try {
      const reg = await navigator.serviceWorker.getRegistration();
      const sub = await reg?.pushManager.getSubscription();
      setState(sub && Notification.permission === 'granted' ? 'acik' : 'kapali');
    } catch { setState('kapali'); }
  }, [supported]);

  useEffect(() => { refresh(); }, [refresh, userId]);

  const enable = useCallback(async () => {
    setError(''); setBusy(true);
    try {
      const perm = await Notification.requestPermission();
      if (perm !== 'granted') { setState(perm === 'denied' ? 'engelli' : 'kapali'); return; }
      const r = await fetch('/api/push/anahtar');
      const j = await r.json().catch(() => ({}));
      if (!r.ok || !j.key) { setState('ayarsiz'); return; }
      const reg = (await navigator.serviceWorker.getRegistration()) || (await navigator.serviceWorker.register('/sw.js'));
      await navigator.serviceWorker.ready;
      let sub = await reg.pushManager.getSubscription();
      if (!sub) sub = await reg.pushManager.subscribe({ userVisibleOnly: true, applicationServerKey: b64ToUint8(j.key) });
      const o = sub.toJSON();
      const { error: err } = await supabase.from('push_subscriptions').upsert(
        { user_id: userId, endpoint: o.endpoint, p256dh: o.keys.p256dh, auth: o.keys.auth, user_agent: navigator.userAgent.slice(0, 200) },
        { onConflict: 'endpoint' }
      );
      if (err) throw err;
      setState('acik');
    } catch (e) {
      setError(t('push.failed'));
      console.error(e);
    } finally { setBusy(false); }
  }, [userId]);

  const disable = useCallback(async () => {
    setBusy(true);
    try {
      const reg = await navigator.serviceWorker.getRegistration();
      const sub = await reg?.pushManager.getSubscription();
      if (sub) {
        await supabase.from('push_subscriptions').delete().eq('endpoint', sub.endpoint);
        await sub.unsubscribe();
      }
      setState('kapali');
    } finally { setBusy(false); }
  }, []);

  return { state, busy, error, enable, disable };
}
