import { useMemo } from 'react';
import { Link } from 'react-router-dom';
import { useClub } from '../../context/ClubContext';
import ClubLogo from '../club/ClubLogo';
import Icon from '../common/Icon';

import { t } from '../../i18n';
const DAY = 24 * 3600 * 1000;

/**
 * Akışın üstündeki yatay "kulüp şeridi" (Instagram hikâye satırı gibi).
 * Son 3 günde duyuru ya da yaklaşan 7 gün içinde etkinliği olan kulübün çevresinde renkli halka görünür.
 */
export default function ClubRail() {
  const { clubs, announcements, allEvents } = useClub();

  const items = useMemo(() => {
    const now = Date.now();
    const fresh = new Set();
    announcements.forEach((a) => { if (now - new Date(a.createdAt).getTime() < 3 * DAY) fresh.add(a.clubId); });
    allEvents.forEach((e) => {
      const t = new Date(e.dateISO || 0).getTime();
      if (t && t >= now - DAY && t < now + 7 * DAY) fresh.add(e.clubId);
    });
    return [...clubs]
      .map((c) => ({ club: c, live: fresh.has(c.id) }))
      .sort((a, b) => Number(b.live) - Number(a.live) || Number(b.club.verified) - Number(a.club.verified))
      .slice(0, 14);
  }, [clubs, announcements, allEvents]);

  if (items.length === 0) return null;
  return (
    <section className="rail card" aria-label={t('nav.clubs')}>
      <ul className="rail__list">
        {items.map(({ club, live }) => (
          <li key={club.id}>
            <Link to={`/kulup/${club.id}`} className="rail__item" title={club.name}>
              <span className={`rail__ring ${live ? 'is-live' : ''}`}>
                <ClubLogo club={club} size={58} square={false} />
              </span>
              <span className="rail__name">{club.name}</span>
            </Link>
          </li>
        ))}
        <li>
          <Link to="/kulupler" className="rail__item">
            <span className="rail__ring rail__ring--more"><Icon name="arrowRight" size={22} /></span>
            <span className="rail__name">{t('common.all')}</span>
          </Link>
        </li>
      </ul>
    </section>
  );
}
