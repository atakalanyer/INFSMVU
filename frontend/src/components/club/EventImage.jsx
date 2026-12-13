import { useState } from 'react';
import { colorFromString } from '../../utils/format';
import Icon from '../common/Icon';

/** Etkinlik görseli; yoksa kategoriye göre üretilmiş degrade gösterir. */
export default function EventImage({ event, className = 'event-card__img' }) {
  const [failed, setFailed] = useState(false);
  if (event.image && !failed) {
    return <img src={event.image} alt={event.title} className={className} loading="lazy" onError={() => setFailed(true)} />;
  }
  const a = colorFromString(event.category || event.title);
  const b = colorFromString(event.club || 'fsm');
  return (
    <div className={`${className} event-img-fallback`} style={{ background: `linear-gradient(135deg, ${a}, ${b})` }} role="img" aria-label={event.title}>
      <Icon name="calendar" size={42} />
    </div>
  );
}
