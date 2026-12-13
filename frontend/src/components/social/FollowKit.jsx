import { useCallback, useEffect, useMemo, useState } from 'react';
import { Link } from 'react-router-dom';
import { supabase } from '../../lib/supabase';
import { PROFILE_COLUMNS } from '../../lib/mappers';
import { useAuth } from '../../context/AuthContext';
import { SUGGEST_REASON, followSuggestions, setFollow } from '../../services/people';
import Avatar from '../common/Avatar';
import Icon from '../common/Icon';
import Modal from '../common/Modal';
import ConfirmDialog from '../common/ConfirmDialog';

import { useT } from '../../i18n';
import { tn } from '../../i18n/names';
/* Takip ettiklerim: tüm bileşenler aynı listeyi paylaşır (bir yerde takip edince her yerde güncellenir) */
let followingSet = null;
let owner = null;
let loading = null;
const subs = new Set();
const emit = () => subs.forEach((f) => f());
async function loadFollowing(meId) {
  if (owner !== meId) { followingSet = null; owner = meId; loading = null; }
  if (followingSet) return followingSet;
  if (!loading) {
    loading = supabase.from('follows').select('following_id').eq('follower_id', meId).limit(5000)
      .then(({ data }) => { followingSet = new Set((data || []).map((r) => r.following_id)); emit(); return followingSet; })
      .finally(() => { loading = null; });
  }
  return loading;
}
export function resetFollowing() { followingSet = null; emit(); }

/** Takip ettiğim kişilerin kimlikleri (akıştaki "Takip ettiklerim" sekmesi için). null = henüz yükleniyor. */
export function useFollowingIds() {
  const { user } = useAuth();
  const [, force] = useState(0);
  useEffect(() => {
    const f = () => force((n) => n + 1);
    subs.add(f);
    if (user) loadFollowing(user.id);
    return () => subs.delete(f);
  }, [user]);
  return followingSet && owner === user?.id ? followingSet : null;
}

/** Ben bu kişiyi takip ediyor muyum? + takip et/bırak. */
export function useFollow(otherId) {
  const { user } = useAuth();
  const [, force] = useState(0);
  const [busy, setBusy] = useState(false);
  useEffect(() => {
    const f = () => force((n) => n + 1);
    subs.add(f);
    if (user) loadFollowing(user.id);
    return () => subs.delete(f);
  }, [user]);
  const on = Boolean(followingSet?.has(otherId));
  const toggle = useCallback(async () => {
    if (!user || busy || otherId === user.id) return;
    setBusy(true);
    const was = followingSet?.has(otherId);
    if (followingSet) { if (was) followingSet.delete(otherId); else followingSet.add(otherId); emit(); }
    try { await setFollow(user.id, otherId, !was); }
    catch { if (followingSet) { if (was) followingSet.add(otherId); else followingSet.delete(otherId); emit(); } }
    setBusy(false);
  }, [user, otherId, busy]);
  return { on, toggle, busy, ready: Boolean(followingSet) };
}

/** Takip et / Takiptesin düğmesi (bırakmadan önce onay ister, Instagram gibi). */
export function FollowButton({ userId, size = 'sm', className = '', onChange }) {
  const { user, getUser } = useAuth();
  const { t } = useT();
  const { on, toggle, busy, ready } = useFollow(userId);
  const [ask, setAsk] = useState(false);
  if (!user || userId === user.id) return null;
  const run = async () => { await toggle(); onChange?.(!on); };
  return (
    <>
      <button
        type="button"
        className={`btn btn--${size} ${on ? 'btn--outline' : 'btn--primary'} follow-btn ${className}`}
        onClick={() => (on ? setAsk(true) : run())}
        disabled={busy || !ready}
        aria-pressed={on}
      >
        {on ? <><Icon name="check" size={14} /> {t('follow.following')}</> : <><Icon name="userPlus" size={14} /> {t('follow.follow')}</>}
      </button>
      <ConfirmDialog
        open={ask}
        title={getUser(userId)?.name ? t('follow.unfollowTitle', { ad: getUser(userId).name }) : t('follow.unfollowTitleNoName')}
        message={t('follow.unfollowText')}
        confirmLabel={t('follow.unfollow')}
        danger
        onConfirm={async () => { setAsk(false); await run(); }}
        onCancel={() => setAsk(false)}
      />
    </>
  );
}

/** Takipçiler / takip edilenler listesi (aranabilir). */
export function FollowListModal({ open, onClose, userId, kind = 'followers', title }) {
  const { user, cacheProfiles, getUser } = useAuth();
  const { t } = useT();
  const [ids, setIds] = useState(null);
  const [q, setQ] = useState('');
  useEffect(() => {
    if (!open) return;
    setIds(null); setQ('');
    (async () => {
      const col = kind === 'followers' ? 'follower_id' : 'following_id';
      const other = kind === 'followers' ? 'following_id' : 'follower_id';
      const { data } = await supabase.from('follows').select(`${col},created_at`).eq(other, userId).order('created_at', { ascending: false }).limit(1000);
      const list = (data || []).map((r) => r[col]);
      for (let i = 0; i < list.length; i += 200) {
        const { data: profs } = await supabase.from('profiles').select(PROFILE_COLUMNS).in('id', list.slice(i, i + 200));
        cacheProfiles(profs || []);
      }
      setIds(list);
    })();
  }, [open, userId, kind, cacheProfiles]);
  const shown = useMemo(() => {
    const term = q.trim().toLocaleLowerCase('tr');
    return (ids || []).filter((id) => !term || (getUser(id)?.name || '').toLocaleLowerCase('tr').includes(term));
  }, [ids, q, getUser]);

  return (
    <Modal open={open} onClose={onClose} title={title || (kind === 'followers' ? t('follow.followers') : t('follow.followingList'))} size="sm">
      {ids && ids.length > 6 && (
        <label className="pp__search" style={{ marginBottom: 10 }}>
          <Icon name="search" size={17} />
          <input type="search" value={q} onChange={(e) => setQ(e.target.value)} placeholder={t('common.search')} aria-label={t('follow.searchList')} />
        </label>
      )}
      {ids === null && <div className="boot-loader boot-loader--inline"><span className="spinner" /></div>}
      {ids && ids.length === 0 && <p className="muted">{kind === 'followers' ? t('follow.noFollowers') : t('follow.noFollowing')}</p>}
      <ul className="ulist">
        {shown.map((id) => {
          const u = getUser(id);
          return (
            <li key={id} className="ulist__row">
              <Link to={`/profil/${id}`} onClick={onClose} className="ulist__item">
                <Avatar user={u} size={44} />
                <span className="ulist__txt"><strong>{u.name}{id === user.id ? ` (${t('common.you')})` : ''}</strong><small>{u.headline || [tn(u.department), tn(u.year)].filter(Boolean).join(' · ')}</small></span>
              </Link>
              <FollowButton userId={id} />
            </li>
          );
        })}
      </ul>
    </Modal>
  );
}

/** Tanıyor olabileceğin kişiler (LinkedIn "People you may know" / Instagram "Senin için öneriler"). */
export function FollowSuggestions({ limit = 6, variant = 'list', title: titleProp, exclude = [] }) {
  const { t } = useT();
  const title = titleProp || t('prof.suggestions');
  const [rows, setRows] = useState(null);
  const [hidden, setHidden] = useState([]);
  const { cacheProfiles } = useAuth();
  useEffect(() => {
    let alive = true;
    followSuggestions(Math.max(limit * 2, 12)).then((r) => {
      if (!alive) return;
      cacheProfiles(r.map((p) => ({ id: p.id, name: p.name, headline: p.headline, role: p.role, faculty: p.faculty, department: p.department, year: p.year, avatar_url: p.avatar })));
      setRows(r);
    });
    return () => { alive = false; };
  }, [limit, cacheProfiles]);
  const list = (rows || []).filter((p) => !hidden.includes(p.id) && !exclude.includes(p.id)).slice(0, limit);
  if (rows && !list.length) return null;
  if (!rows) return null;

  return (
    <section className={`card sugg sugg--${variant}`} aria-label={title}>
      <header className="sugg__head"><h3 className="card__title"><Icon name="users" size={18} /> {title}</h3><Link to="/kisiler" className="link-btn">{t('common.seeAll')}</Link></header>
      <ul className="sugg__list">
        {list.map((p) => (
          <li key={p.id} className="sugg__item">
            <button type="button" className="sugg__x" onClick={() => setHidden((h) => [...h, p.id])} aria-label={t('follow.hideSuggestion', { ad: p.name })}><Icon name="x" size={14} /></button>
            <Link to={`/profil/${p.id}`} className="sugg__who">
              <Avatar user={p} size={variant === 'rail' ? 72 : 44} />
              <span className="sugg__txt">
                <strong>{p.name}</strong>
                <small>{p.headline || [tn(p.department), tn(p.year)].filter(Boolean).join(' · ') || 'FSMVÜ'}</small>
                <em>{(SUGGEST_REASON[p.reason] || SUGGEST_REASON.new)(p.mutual)}</em>
              </span>
            </Link>
            <FollowButton userId={p.id} />
          </li>
        ))}
      </ul>
    </section>
  );
}
