import { useEffect, useRef, useState } from 'react';
import { useLocation } from 'react-router-dom';

import { t } from '../../i18n';
/** Sayfa değişince üst çubuğun altında kısa, ince bir ilerleme çizgisi (bordo → altın). */
export default function RouteProgress() {
  const { pathname } = useLocation();
  const first = useRef(true);
  const [run, setRun] = useState(0);
  useEffect(() => {
    if (first.current) { first.current = false; return; }
    setRun((n) => n + 1);
  }, [pathname]);
  if (!run) return null;
  return <div key={run} className="route-progress" aria-hidden="true" />;
}

/** Tembel yüklenen sayfa gelene kadar sade iskelet. */
export function PageSkeleton() {
  return (
    <div className="page-skel" role="status" aria-label={t('common.pageLoading')}>
      <span className="page-skel__hero" />
      <div className="page-skel__grid">
        <span /><span /><span />
      </div>
    </div>
  );
}
