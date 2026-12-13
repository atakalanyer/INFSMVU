import { useMemo, useState } from 'react';
import PageArt from '../components/common/SchoolArt';
import { Link } from 'react-router-dom';
import { useClub } from '../context/ClubContext';
import { isClubRep } from '../utils/roles';
import { useAuth } from '../context/AuthContext';
import Icon from '../components/common/Icon';
import ClubLogo from '../components/club/ClubLogo';
import { isPast } from '../components/club/EventDetailModal';

import { locale, t as tt, tc } from '../i18n';
import { tn } from '../i18n/names';
export default function ClubsPage() {
  const { user } = useAuth();
  const { clubs, allEvents, membershipStatus, loading, myClub } = useClub();
  const [q, setQ] = useState('');
  const ALL = 'Tümü'; // i18n-yok (iç değer)
  const [cat, setCat] = useState(ALL);

  const cats = useMemo(() => [ALL, ...new Set(clubs.map((c) => c.category).filter(Boolean))], [clubs]);
  const list = useMemo(() => {
    const term = q.trim().toLocaleLowerCase('tr-TR');
    return clubs
      .filter((c) => cat === ALL || c.category === cat)
      .filter((c) => !term || `${c.name} ${c.tagline} ${c.description}`.toLocaleLowerCase('tr-TR').includes(term));
  }, [clubs, q, cat]);

  const eventCount = (id) => allEvents.filter((e) => e.clubId === id && !isPast(e)).length;

  return (
    <div className="clubs-page">
      <section className="card clubs-hero">
        <span className="events-hero__tag"><Icon name="building" size={16} /> {tt('cl.tag')}</span>
        <h1>{tt('cl.title')}</h1>
        <p>{tt('cl.subtitle')}</p>
        <PageArt kind="clubs" tone="dark" motto={tt('cl.motto')} />
        {isClubRep(user) && myClub && <Link to="/kulup-paneli" className="btn btn--primary btn--sm"><Icon name="briefcase" size={16} /> {tt('cl.toPanel')}</Link>}
      </section>

      <div className="events-filters-bar card">
        <div className="events-search">
          <Icon name="search" size={18} />
          <input type="search" placeholder={tt('cl.searchPh')} value={q} onChange={(e) => setQ(e.target.value)} aria-label={tt('cl.search')} />
        </div>
        <div className="events-filters">
          <div className="filter-select-group">
            <label htmlFor="club-cat">{tt('adm.fb.category')}:</label>
            <select id="club-cat" value={cat} onChange={(e) => setCat(e.target.value)}>{cats.map((c) => <option key={c} value={c}>{c === ALL ? tt('common.all') : tn(c)}</option>)}</select>
          </div>
        </div>
      </div>

      {list.length === 0 ? (
        <div className="empty card">
          <span className="empty__icon"><Icon name="building" size={30} /></span>
          <h3>{loading ? tt('cl.loading') : clubs.length === 0 ? tt('cl.none') : tt('cl.noMatch')}</h3>
          <p>{tt('cl.noneText')}</p>
        </div>
      ) : (
        <div className="clubs-grid">
          {list.map((c) => {
            const st = membershipStatus(c.id);
            const n = eventCount(c.id);
            return (
              <Link key={c.id} to={`/kulup/${c.id}`} className="club-card card">
                <div className="club-card__cover" style={c.cover ? { backgroundImage: `url(${c.cover})` } : undefined} />
                <div className="club-card__body">
                  <ClubLogo club={c} size={56} />
                  <h3>{c.name}{c.verified && <Icon name="check" size={14} className="ann-card__tick" />}</h3>
                  {c.category && <span className="club-card__cat">{c.category}</span>}
                  <p>{c.tagline || (c.description ? `${c.description.slice(0, 110)}${c.description.length > 110 ? '…' : ''}` : tt('cl.soon'))}</p>
                  <div className="club-card__foot">
                    <span><Icon name="calendar" size={14} /> {tc('cl.upcomingN', n)}</span>
                    {st === 'approved' && <b className="status-pill status-pill--accepted">{tt('cl.member')}</b>}
                    {st === 'pending' && <b className="status-pill status-pill--pending">{tt('cl.pending')}</b>}
                  </div>
                </div>
              </Link>
            );
          })}
        </div>
      )}
    </div>
  );
}
