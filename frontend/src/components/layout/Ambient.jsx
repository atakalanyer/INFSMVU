import { useEffect, useState } from 'react';
import { useAuth } from '../../context/AuthContext';
import { specialDay, termNotice, todayTR } from '../../config/academicCalendar';
import { celebrate } from '../../utils/celebrate';
import FsmvuLogo from '../common/FsmvuLogo';

import { t } from '../../i18n';
/** Mevsim ve özel gün: <html data-donem="kis" data-ozel="sinav|ataturk|milli|bayram|yilbasi|mezuniyet"> */
function useSeason() {
  const [season, setSeason] = useState({ donem: '', ozel: '' });
  useEffect(() => {
    const t = todayTR();
    const m = Number(t.slice(5, 7));
    const donem = m === 12 || m <= 2 ? 'kis' : m <= 5 ? 'ilkbahar' : m <= 8 ? 'yaz' : 'sonbahar';
    const sp = specialDay();
    const tn = termNotice();
    let ozel = '';
    if (sp) ozel = sp.id === 'ataturk' ? 'ataturk' : ['cumhuriyet', '23nisan', '19mayis'].includes(sp.id) ? 'milli' : sp.id === 'yilbasi' ? 'yilbasi' : 'bayram';
    else if (tn?.state === 'now' && tn.id === 'mezuniyet') ozel = 'mezuniyet';
    else if (tn?.state === 'now' && tn.tone === 'exam') ozel = 'sinav';
    const root = document.documentElement;
    root.dataset.donem = donem;
    if (ozel) root.dataset.ozel = ozel; else delete root.dataset.ozel;
    setSeason({ donem, ozel });
  }, []);
  return season;
}

/**
 * Sayfanın arkasında sabit, hafif canlı katman: yumuşak renk lekeleri (yavaş hareket), okul motifli ince desen,
 * kışın birkaç kar tanesi. Yalnızca transform/opacity; "hareketi azalt" açıksa durağan.
 */
export default function Ambient() {
  useSeason();
  return (
    <div className="ambient" aria-hidden="true">
      <i className="ambient__blob ambient__blob--1" />
      <i className="ambient__blob ambient__blob--2" />
      <i className="ambient__blob ambient__blob--3" />
      <div className="ambient__pattern" />
    </div>
  );
}

/** İlk girişte (hesap başına bir kez) zarif hoş geldin. */
export function WelcomeBurst() {
  const { user } = useAuth();
  const [show, setShow] = useState(false);
  const key = user ? `karsilandi:${user.id}` : '';
  useEffect(() => {
    if (!user) return undefined;
    let seen = '1';
    try { seen = localStorage.getItem(key); } catch { /* yoksay */ }
    if (seen) return undefined;
    // Açılış ekranı kapandıktan sonra
    const t1 = setTimeout(() => {
      setShow(true);
      try { localStorage.setItem(key, '1'); } catch { /* yoksay */ }
      if (document.documentElement.dataset.ozel !== 'ataturk') setTimeout(() => celebrate(), 250);
    }, 1800);
    return () => clearTimeout(t1);
  }, [user, key]);
  useEffect(() => {
    if (!show) return undefined;
    const t = setTimeout(() => setShow(false), 3400);
    const esc = (e) => { if (e.key === 'Escape') setShow(false); };
    document.addEventListener('keydown', esc);
    return () => { clearTimeout(t); document.removeEventListener('keydown', esc); };
  }, [show]);
  if (!show) return null;
  const first = (user.name || '').replace(/^(Prof\.|Doç\.|Dr\.|Öğr\.|Üyesi)\s*/gi, '').split(' ')[0]; // i18n-yok
  return (
    <div className="welcome-burst" role="status" onClick={() => setShow(false)}>
      <div className="welcome-burst__card">
        <span className="welcome-burst__logo"><FsmvuLogo size={56} showText={false} light /></span>
        <strong>{t('welcome.burst', { ad: first })} 🎓</strong>
        <p>{t('welcome.burstText')}</p>
      </div>
    </div>
  );
}
