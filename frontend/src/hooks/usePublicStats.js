import { useEffect, useState } from 'react';
import { supabase } from '../lib/supabase';

/** Veritabanındaki gerçek sayılar (kişisel veri içermez; giriş yapmadan da okunabilir). */
export default function usePublicStats() {
  const [stats, setStats] = useState(null);
  useEffect(() => {
    if (!supabase) return undefined;
    let alive = true;
    supabase.rpc('public_stats').then(({ data }) => { if (alive && data) setStats(data); });
    return () => { alive = false; };
  }, []);
  return stats;
}

export const fmt = (n) => (n === undefined || n === null ? '–' : new Intl.NumberFormat('tr-TR').format(n));
