import { useFounderTitle } from '../../lib/founders';
import Icon from './Icon';

import { useT } from '../../i18n';
import { tn } from '../../i18n/names';
/**
 * Kurucu üyelerin adının yanında görünen rozet. Kurucu değilse hiçbir şey çizmez.
 *  - varsayılan: "★ Kurucu Üye"   - short: "★ Kurucu"   - compact: yalnızca yıldız (dar yerler)
 */
export default function FounderBadge({ userId, compact = false, short = false }) {
  const title = useFounderTitle(userId);
  const { t } = useT();
  const name = tn(title);
  const label = short ? t('founder.short') : name;
  if (!title) return null;
  return (
    <span className={`founder-badge ${compact ? 'founder-badge--compact' : ''}`} title={t('founder.tip', { x: name })}>
      <Icon name="star" size={compact ? 11 : 12} filled />
      {!compact && <span>{label}</span>}
    </span>
  );
}
