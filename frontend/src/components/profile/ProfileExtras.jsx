import { useCallback, useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { supabase } from '../../lib/supabase';
import { useAuth } from '../../context/AuthContext';
import { useFounderTitle } from '../../lib/founders';
import Icon from '../common/Icon';

import { t, tc } from '../../i18n';
import { tn } from '../../i18n/names';
/** Rozetler profil verisinden türetilir (ayrı tablo yok → sahte rozet olmaz). */
export function computeBadges({ founder, owned, joined, likes, checkins }) {
  const b = [];
  if (founder) b.push({ id: 'founder', icon: 'star', label: tn(founder) });
  if (owned >= 1) b.push({ id: 'owner', icon: 'award', label: t('badge.owner') });
  if (owned >= 3) b.push({ id: 'builder', icon: 'award', label: t('badge.builder') });
  if (joined >= 1) b.push({ id: 'team', icon: 'userPlus', label: t('badge.team') });
  if (likes >= 10) b.push({ id: 'popular', icon: 'star', label: t('badge.popular') });
  if (checkins >= 1) b.push({ id: 'attendee', icon: 'qr', label: t('badge.attendee') });
  if (checkins >= 5) b.push({ id: 'regular', icon: 'qr', label: t('badge.regular') });
  return b;
}

export default function ProfileExtras({ profileId, isMe, ownedCount, joinedCount, likes }) {
  const [counts, setCounts] = useState({ followers: 0, following: 0 });
  const [iFollow, setIFollow] = useState(false);
  const [checkins, setCheckins] = useState([]);
  const [busy, setBusy] = useState(false);
  const { user } = useAuth();
  const meId = user?.id;
  const founder = useFounderTitle(profileId);

  const load = useCallback(async () => {
    const [a, b, c, d] = await Promise.all([
      supabase.from('follows').select('follower_id', { count: 'exact', head: true }).eq('following_id', profileId),
      supabase.from('follows').select('following_id', { count: 'exact', head: true }).eq('follower_id', profileId),
      supabase.from('follows').select('follower_id').eq('following_id', profileId),
      supabase.from('event_checkins').select('event_id,created_at,events(id,title,event_date)').eq('user_id', profileId),
    ]);
    setCounts({ followers: a.count || 0, following: b.count || 0 });
    setIFollow(!isMe && (c.data || []).some((r) => r.follower_id === meId));
    setCheckins(d.data || []);
  }, [profileId, isMe, meId]);
  useEffect(() => { load(); }, [load]);

  const toggle = async () => {
    setBusy(true);
    const me = meId;
    if (iFollow) await supabase.from('follows').delete().eq('follower_id', me).eq('following_id', profileId);
    else await supabase.from('follows').insert({ follower_id: me, following_id: profileId });
    await load();
    setBusy(false);
  };

  const badges = computeBadges({ founder, owned: ownedCount, joined: joinedCount, likes, checkins: checkins.length });

  return (
    <>
      <section className="card profile-card">
        <h2>{t('badge.followTitle')}</h2>
        <div className="follow-stats">
          <span><b>{counts.followers}</b> {tc('prof.lblFollowers', counts.followers)}</span>
          <span><b>{counts.following}</b> {t('prof.statFollowing')}</span>
        </div>
        {!isMe && (
          <button type="button" className={`btn ${iFollow ? 'btn--outline' : 'btn--primary'} btn--sm`} style={{ marginTop: 10 }} onClick={toggle} disabled={busy}>
            <Icon name="userPlus" size={15} /> {iFollow ? t('follow.unfollow') : t('follow.follow')}
          </button>
        )}
      </section>
      {badges.length > 0 && (
        <section className="card profile-card">
          <h2>{t('prof.badges')}</h2>
          <div className="badge-row">
            {badges.map((b) => <span key={b.id} className="user-badge"><Icon name={b.icon} size={14} /> {b.label}</span>)}
          </div>
        </section>
      )}
      {isMe && checkins.length > 0 && (
        <section className="card profile-card">
          <h2>{t('prof.certificates')}</h2>
          <ul className="pos-list">
            {checkins.map((c) => c.events && (
              <li key={c.event_id}>
                <span><strong>{c.events.title}</strong><small>{c.events.event_date}</small></span>
                <Link className="btn btn--outline btn--sm" to={`/belge/${c.event_id}`}>{t('prof.certificate')}</Link>
              </li>
            ))}
          </ul>
        </section>
      )}
    </>
  );
}
