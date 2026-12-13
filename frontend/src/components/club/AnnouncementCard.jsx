import { useState } from 'react';
import { Link } from 'react-router-dom';
import { useAuth } from '../../context/AuthContext';
import { useClub } from '../../context/ClubContext';
import { timeAgo } from '../../utils/format';
import Avatar from '../common/Avatar';
import Icon from '../common/Icon';
import ClubLogo from './ClubLogo';
import FounderBadge from '../common/FounderBadge';

import { t as tt } from '../../i18n';
/** Kulüp duyurusu: öğrenci paylaşımlarından belirgin biçimde ayrışır (kulüp rozeti, yayınlayan kişi, vurgu şeridi). */
export default function AnnouncementCard({ item, compact = false, onDelete }) {
  const { getUser } = useAuth();
  const { clubById } = useClub();
  const [open, setOpen] = useState(false);
  const club = clubById[item.clubId];
  const author = getUser(item.authorId);
  const long = item.body.length > 220;

  return (
    <article className={`ann-card ${compact ? 'ann-card--compact' : ''}`}>
      <span className="ann-card__ribbon"><Icon name="send" size={12} /> {tt('ann.ribbon')}</span>
      <header className="ann-card__head">
        {/* Kulüp ve yazar bağlantıları iç içe değil yan yana (geçerli HTML) */}
        <div className="ann-card__club">
          <Link to={club ? `/kulup/${club.id}` : '/kulupler'} aria-label={club?.name || tt('club.fallback')} tabIndex={-1}><ClubLogo club={club} size={46} /></Link>
          <span>
            <strong>
              <Link to={club ? `/kulup/${club.id}` : '/kulupler'} className="ann-card__clubname">{club?.name || tt('club.fallback')}</Link>
              {club?.verified && <Icon name="check" size={13} className="ann-card__tick" />}
            </strong>
            <small>
              <Link to={`/profil/${author.id}`}>{author.name}</Link>{' '}<FounderBadge userId={author.id} />{' '}
              · {tt('role.club_rep')} · {timeAgo(item.createdAt)}
            </small>
          </span>
        </div>
        {onDelete && (
          <button type="button" className="icon-btn" onClick={() => onDelete(item.id)} aria-label="Duyuruyu sil">
            <Icon name="trash" size={17} />
          </button>
        )}
      </header>
      <h4 className="ann-card__title">{item.title}</h4>
      <p className="ann-card__body">
        {long && !open ? `${item.body.slice(0, 220).trimEnd()}… ` : `${item.body} `}
        {long && (
          <button type="button" className="link-btn" onClick={() => setOpen((v) => !v)}>
            {open ? tt('prof.bioLess') : tt('ann.readMore')}
          </button>
        )}
      </p>
      <footer className="ann-card__foot">
        <Avatar user={author} size={22} />
        <span>
          {tt('ann.by')}: <strong>{author.name}</strong>
          <em> · {tt('ann.repOf', { x: club?.name || tt('club.fallback') })}</em>
        </span>
      </footer>
    </article>
  );
}
