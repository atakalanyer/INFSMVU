import { useEffect, useState } from 'react';
import { createPortal } from 'react-dom';
import BrandLoader from '../common/BrandLoader';
import { useT } from '../../i18n';
import { lockScroll } from '../../utils/scrollLock';

/** utils/busy.js olaylarını dinler; üst üste işlemlerde tek perde gösterir. Uygulamada bir kez yer alır. */
export default function BusyHost() {
  const { t } = useT();
  const [jobs, setJobs] = useState([]); // [{id,label}]
  const [extra, setExtra] = useState('');
  useEffect(() => {
    const show = (e) => setJobs((j) => [...j, e.detail]);
    const hide = (e) => { setJobs((j) => j.filter((x) => x.id !== e.detail.id)); setExtra(''); };
    const txt = (e) => setExtra(e.detail.label || '');
    window.addEventListener('mesgul:goster', show);
    window.addEventListener('mesgul:gizle', hide);
    window.addEventListener('mesgul:yazi', txt);
    return () => {
      window.removeEventListener('mesgul:goster', show);
      window.removeEventListener('mesgul:gizle', hide);
      window.removeEventListener('mesgul:yazi', txt);
    };
  }, []);
  // Perde açıkken sayfa kaydırılmasın ve odak dışarı kaçmasın
  useEffect(() => {
    if (!jobs.length) return undefined;
    const unlockScroll = lockScroll();
    const active = document.activeElement;
    active?.blur?.();
    return () => { unlockScroll(); };
  }, [jobs.length > 0]); // eslint-disable-line react-hooks/exhaustive-deps

  if (!jobs.length) return null;
  const label = extra || jobs[jobs.length - 1].label || t('busy.default');
  return createPortal(
    <div className="busy" role="alertdialog" aria-modal="true" aria-busy="true" aria-live="assertive" aria-label={label}>
      <div className="busy__card">
        <BrandLoader size={96} />
        <p>{label}</p>
      </div>
    </div>,
    document.body
  );
}
