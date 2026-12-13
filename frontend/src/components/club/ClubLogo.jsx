import { useState } from 'react';
import { colorFromString, getInitials } from '../../utils/format';

import { t } from '../../i18n';
/** Kulüp logosu; yoksa baş harflerle yedek gösterir. */
export default function ClubLogo({ club, size = 48, square = true }) {
  const [failed, setFailed] = useState(false);
  const name = club?.name || t('club.fallback');
  return (
    <span className={`club-logo ${square ? 'is-square' : ''}`} style={{ width: size, height: size, fontSize: Math.max(12, size * 0.36) }}>
      {club?.logo && !failed ? (
        <img src={club.logo} alt={name} loading="lazy" onError={() => setFailed(true)} />
      ) : (
        <span style={{ background: colorFromString(name) }}>{getInitials(name)}</span>
      )}
    </span>
  );
}
