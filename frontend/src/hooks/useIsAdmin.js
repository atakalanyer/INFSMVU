import { useEffect, useState } from 'react';
import { supabase } from '../lib/supabase';

/** Kullanıcı yönetici mi? (ek-2 SQL'i çalıştırılmadıysa güvenle false döner.) */
export default function useIsAdmin(userId) {
  const [admin, setAdmin] = useState(false);
  const [ready, setReady] = useState(false);
  useEffect(() => {
    let alive = true;
    setReady(false);
    if (!userId) { setAdmin(false); setReady(true); return undefined; }
    (async () => {
      try {
        const { data, error } = await supabase.rpc('is_admin');
        if (alive) setAdmin(!error && data === true);
      } catch {
        if (alive) setAdmin(false);
      } finally {
        if (alive) setReady(true);
      }
    })();
    return () => { alive = false; };
  }, [userId]);
  return { isAdmin: admin, ready };
}
