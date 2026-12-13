import { useCallback, useEffect, useRef, useState } from 'react';

/** Loads async data with loading / error / refresh state. */
export function useAsync<T>(fn: () => Promise<T>, deps: React.DependencyList = []) {
  const [data, setData] = useState<T | null>(null);
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [error, setError] = useState('');
  const alive = useRef(true);
  const run = useCallback(async (isRefresh = false) => {
    if (isRefresh) setRefreshing(true); else setLoading(true);
    setError('');
    try { const d = await fn(); if (alive.current) setData(d); }
    catch (e: any) { if (alive.current) setError(e?.message || 'Bir hata oluştu.'); }
    finally { if (alive.current) { setLoading(false); setRefreshing(false); } }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, deps);
  useEffect(() => { alive.current = true; run(); return () => { alive.current = false; }; }, [run]);
  return { data, setData, loading, refreshing, error, reload: () => run(false), refresh: () => run(true) };
}
