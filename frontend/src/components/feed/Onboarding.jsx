import { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { supabase } from '../../lib/supabase';
import { useAuth } from '../../context/AuthContext';
import { useFollowingIds } from '../social/FollowKit';
import Icon from '../common/Icon';
import { useT } from '../../i18n';

const KEY = (id) => `karsilama:${id}`;
const read = (k) => { try { return localStorage.getItem(k); } catch { return null; } };
const write = (k, v) => { try { localStorage.setItem(k, v); } catch { /* yoksay */ } };

/**
 * "Profilini tamamla" — sakin, tek satırlık kart (ilerleme halkası + sıradaki adım). Açınca tüm adımlar görünür.
 * Yalnızca son 30 günde katılan ve profili eksik üyelerde; 3 gün ertelenebilir ya da kapatılabilir. Baskı yok.
 */
export default function Onboarding() {
  const { user } = useAuth();
  const { t } = useT();
  const following = useFollowingIds();
  const [posts, setPosts] = useState(null);
  const [open, setOpen] = useState(false);
  const [state, setState] = useState(() => read(KEY(user.id)));

  useEffect(() => {
    let alive = true;
    supabase.from('posts').select('id', { count: 'exact', head: true }).eq('author_id', user.id)
      .then(({ count }) => alive && setPosts(count || 0), () => alive && setPosts(0));
    return () => { alive = false; };
  }, [user.id]);

  const young = user.createdAt && Date.now() - new Date(user.createdAt).getTime() < 30 * 864e5;
  const snoozed = state?.startsWith('sonra:') && Date.now() - Number(state.slice(6)) < 3 * 864e5;
  if (state === 'tamam' || !young || snoozed || posts === null) return null;

  const steps = [
    { ok: Boolean(user.avatar), icon: 'camera', key: 'photo', to: '/profil?duzenle=1' },
    { ok: Boolean(user.headline && user.bio), icon: 'edit', key: 'bio', to: '/profil?duzenle=1' },
    { ok: (user.skills || []).length >= 3, icon: 'sparkles', key: 'skills', to: '/profil?duzenle=1' },
    { ok: (following?.size || 0) >= 3, icon: 'userPlus', key: 'follow', to: '/kisiler' },
    { ok: posts > 0, icon: 'image', key: 'post', to: '/gonderi-ekle' },
  ];
  const done = steps.filter((s) => s.ok).length;
  if (done === steps.length) return null;
  const nextStep = steps.find((s) => !s.ok);
  const pct = done / steps.length;
  const C = 2 * Math.PI * 20;

  return (
    <section className="onb2 card" aria-label={t('onb.title')}>
      <div className="onb2__row">
        <span className="onb2__ring" aria-hidden="true">
          <svg viewBox="0 0 48 48"><circle cx="24" cy="24" r="20" /><circle className="onb2__arc" cx="24" cy="24" r="20" style={{ strokeDasharray: `${C * pct} ${C}` }} /></svg>
          <b>{done}/{steps.length}</b>
        </span>
        <div className="onb2__txt">
          <strong>{t('onb.title')}</strong>
          <Link to={nextStep.to} className="onb2__next">{t(`onb.${nextStep.key}`)} <Icon name="arrowRight" size={14} /></Link>
        </div>
        <button type="button" className="icon-btn" onClick={() => setOpen((o) => !o)} aria-expanded={open} aria-label={t('onb.all')}>
          <Icon name={open ? 'chevronUp' : 'chevronDown'} size={18} />
        </button>
        <button type="button" className="icon-btn" onClick={() => { const v = `sonra:${Date.now()}`; write(KEY(user.id), v); setState(v); }} aria-label={t('onb.later')} title={t('onb.later')}>
          <Icon name="x" size={18} />
        </button>
      </div>
      {open && (
        <ol className="onb2__steps">
          {steps.map((s) => (
            <li key={s.key} className={s.ok ? 'is-done' : ''}>
              <Link to={s.to}>
                <span className="onb2__ic"><Icon name={s.ok ? 'check' : s.icon} size={15} /></span>
                <span>{t(`onb.${s.key}`)}</span>
              </Link>
            </li>
          ))}
        </ol>
      )}
    </section>
  );
}
