import { useCallback, useEffect, useState } from 'react';
import { Link, useParams } from 'react-router-dom';
import { useAuth } from '../context/AuthContext';
import { useClub } from '../context/ClubContext';
import Icon from '../components/common/Icon';
import Modal from '../components/common/Modal';
import Avatar from '../components/common/Avatar';
import ShareDialog from '../components/common/ShareDialog';
import ClubLogo from '../components/club/ClubLogo';
import AnnouncementCard from '../components/club/AnnouncementCard';
import EventImage from '../components/club/EventImage';
import { isPast } from '../components/club/EventDetailModal';

import { tn } from '../i18n/names';
import { t as tt, tc } from '../i18n';
const href = (u) => (/^https?:\/\//i.test(u) ? u : `https://${u}`);

export default function ClubDetailPage() {
  const { clubId } = useParams();
  const { user, getUser } = useAuth();
  const { clubs, clubById, allEvents, announcements, membershipStatus, applyToClub, leaveClub, fetchMembers, fetchPositions, loading } = useClub();
  const club = clubById[clubId];
  const [members, setMembers] = useState([]);
  const [joinOpen, setJoinOpen] = useState(false);
  const [msg, setMsg] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const [share, setShare] = useState(false);
  const [positions, setPositions] = useState([]);
  const [posId, setPosId] = useState('');

  const loadMembers = useCallback(async () => {
    if (club) setMembers((await fetchMembers(club.id)).filter((m) => m.status === 'approved'));
  }, [club, fetchMembers]);
  useEffect(() => { loadMembers(); }, [loadMembers]);
  useEffect(() => { if (club) fetchPositions(club.id).then((l) => setPositions(l.filter((x) => x.isOpen))); }, [club, fetchPositions]);

  if (!club) {
    return (
      <div className="empty card">
        <h3>{loading || clubs.length === 0 ? tt('common.loading') : tt('cl.notFound')}</h3>
        <Link to="/kulupler" className="btn btn--outline btn--sm">{tt('cl.all')}</Link>
      </div>
    );
  }

  const owner = getUser(club.ownerId);
  const mine = club.ownerId === user.id;
  const status = membershipStatus(club.id);
  const events = allEvents.filter((e) => e.clubId === club.id);
  const upcoming = events.filter((e) => !isPast(e));
  const past = events.filter((e) => isPast(e)).slice(-3).reverse();
  const anns = announcements.filter((a) => a.clubId === club.id);

  const join = async (e) => {
    e.preventDefault();
    setBusy(true); setError('');
    try { await applyToClub(club.id, msg.trim(), positions.find((x) => x.id === posId)); setJoinOpen(false); setMsg(''); setPosId(''); } catch (ex) { setError(ex.message); } finally { setBusy(false); }
  };
  const leave = async () => {
    if (!window.confirm(status === 'approved' ? tt('cl.leaveConfirm') : tt('cl.withdrawConfirm'))) return;
    try { await leaveClub(club.id); loadMembers(); } catch (ex) { setError(ex.message); }
  };

  return (
    <div className="club-detail">
      <div className="club-detail__cols">
      <div className="club-detail__left">
      <section className="card club-detail__hero">
        <div className="club-detail__cover" style={club.cover ? { backgroundImage: `url(${club.cover})` } : undefined} />
        <div className="club-detail__head">
          <ClubLogo club={club} size={92} />
          <div className="club-detail__title">
            <h1>{club.name}{club.verified && <Icon name="check" size={18} className="ann-card__tick" />}</h1>
            {club.tagline && <p>{club.tagline}</p>}
            <div className="club-detail__chips">
              {club.category && <span className="chip">{club.category}</span>}
              {club.verified ? <span className="chip chip--ok">{tt('cl.verified')}</span> : null}
              <span className="chip">{tc('cl.membersN', members.length)}</span>
            </div>
          </div>
          <div className="club-detail__cta">
            {mine ? (
              <Link to="/kulup-paneli" className="btn btn--primary"><Icon name="edit" size={16} /> {tt('cl.manage')}</Link>
            ) : status === 'approved' ? (
              <button type="button" className="btn btn--outline" onClick={leave}><Icon name="check" size={16} /> {tt('cl.member')}</button>
            ) : status === 'pending' ? (
              <button type="button" className="btn btn--outline" onClick={leave}><Icon name="clock" size={16} /> {tt('cl.pending')}</button>
            ) : (
              <button type="button" className="btn btn--primary" onClick={() => setJoinOpen(true)}><Icon name="plus" size={16} /> {tt('cl.join')}</button>
            )}
            {!mine && <Link to={`/mesajlar/${club.ownerId}`} className="btn btn--outline"><Icon name="comment" size={16} /> {tt('prof.sendMessage')}</Link>}
            <button type="button" className="btn btn--outline" onClick={() => setShare(true)}><Icon name="share" size={16} /> {tt('post.share')}</button>
          </div>
        </div>
        {error && <div className="alert alert--error" role="alert" style={{ margin: 16 }}><Icon name="alert" size={18} /><span>{error}</span></div>}
      </section>

      <aside className="club-detail__side">
          <section className="card club-block">
            <h3>{tt('role.club_rep')}</h3>
            {owner ? (
              <Link to={`/profil/${owner.id}`} className="club-rep">
                <Avatar user={owner} size={44} />
                <span><strong>{owner.name}</strong><small>{tn(owner.department)}</small></span>
              </Link>
            ) : <p className="muted">{tt('cl.repHidden')}</p>}
            <ul className="club-links">
              {club.contactEmail && <li><a href={`mailto:${club.contactEmail}`}><Icon name="mail" size={16} /> {club.contactEmail}</a></li>}
              {club.instagram && <li><a href={href(club.instagram)} target="_blank" rel="noopener noreferrer"><Icon name="instagram" size={16} /> Instagram</a></li>}
              {club.website && <li><a href={href(club.website)} target="_blank" rel="noopener noreferrer"><Icon name="globe" size={16} /> Web sitesi</a></li>}
            </ul>
          </section>

          <section className="card club-block">
            <h3>{tt('cpn.f.members')} ({members.length})</h3>
            {members.length === 0 ? <p className="muted">{tt('cl.noMembers')}</p> : (
              <ul className="club-members">
                {members.slice(0, 12).map((m) => {
                  const p = getUser(m.userId);
                  return <li key={m.userId}><Link to={`/profil/${m.userId}`} title={p.name}><Avatar user={p} size={38} /></Link></li>;
                })}
              </ul>
            )}
          </section>
      </aside>
      </div>
        <div className="club-detail__main">
          <section className="card club-block">
            <h2>{tt('cl.about')}</h2>
            {club.description ? club.description.split(/\n{2,}/).map((p, i) => <p key={i} className="club-block__text">{p}</p>) : <p className="muted">{tt('cl.noAbout')}</p>}
          </section>

          {positions.length > 0 && (
            <section className="card club-block">
              <h2>{tt('cpn.tab.positions')}</h2>
              <ul className="pos-list">
                {positions.map((p) => (
                  <li key={p.id}>
                    <span><strong>{p.title}</strong>{p.description && <small>{p.description}</small>}</span>
                    {!mine && !status && <button type="button" className="btn btn--outline btn--sm" onClick={() => { setPosId(p.id); setJoinOpen(true); }}>{tt('cl.apply')}</button>}
                  </li>
                ))}
              </ul>
            </section>
          )}

          <section className="card club-block">
            <h2>{tt('cl.upcoming')}</h2>
            {upcoming.length === 0 ? <p className="muted">{tt('cl.noUpcoming')}</p> : (
              <ul className="club-events">
                {upcoming.map((ev) => (
                  <li key={ev.id}>
                    <Link to={`/etkinlikler?etkinlik=${ev.id}`}>
                      <div className="club-events__img"><EventImage event={ev} className="" /></div>
                      <span><strong>{ev.title}</strong><small>{ev.date}{ev.time ? ` · ${ev.time}` : ''} · {ev.campus}</small></span>
                      <Icon name="chevronRight" size={18} />
                    </Link>
                  </li>
                ))}
              </ul>
            )}
            {past.length > 0 && <p className="muted" style={{ marginTop: 10 }}>{tt('cl.past')}: {past.map((e) => e.title).join(' · ')}</p>}
          </section>

          <section className="club-block club-block--plain">
            <h2>{tt('nav.club.announce')}</h2>
            {anns.length === 0 ? <div className="card" style={{ padding: 16 }}><p className="muted">{tt('cpn.an.none')}.</p></div> : (
              <div className="ann-stack">{anns.slice(0, 5).map((a) => <AnnouncementCard key={a.id} item={a} compact />)}</div>
            )}
          </section>
        </div>
      </div>

      <Modal open={joinOpen} onClose={() => setJoinOpen(false)} title={tt('cl.joinTitle', { x: club.name })} size="sm">
        <form onSubmit={join}>
          <p className="muted">{tt('cl.joinText')}</p>
          {positions.length > 0 && (
            <select className="field__control" value={posId} onChange={(e) => setPosId(e.target.value)} aria-label="Pozisyon" style={{ marginBottom: 10 }}>
              <option value="">{tt('cl.general')}</option>
              {positions.map((p) => <option key={p.id} value={p.id}>{p.title}</option>)}
            </select>
          )}
          <textarea className="field__control" rows={4} maxLength={600} value={msg} onChange={(e) => setMsg(e.target.value)} placeholder={tt('cl.joinPh')} aria-label={tt('cl.joinMsg')} />
          <div className="modal__actions">
            <button type="button" className="btn btn--outline" onClick={() => setJoinOpen(false)}>{tt('common.cancel')}</button>
            <button type="submit" className="btn btn--primary" disabled={busy}>{busy ? tt('adm.fb.sending') : tt('cl.sendApplication')}</button>
          </div>
        </form>
      </Modal>
      <ShareDialog open={share} onClose={() => setShare(false)} url={`${window.location.origin}/paylas/kulup/${club.id}`} title={club.name} text={club.tagline || tt('cl.title')} />
    </div>
  );
}
