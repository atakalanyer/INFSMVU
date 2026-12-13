import { useState } from 'react';
import { colorFromString, getInitials } from '../../utils/format';

/**
 * Profil resmi; görsel yüklenemezse isim baş harfleriyle yedek avatar gösterir.
 */
export default function Avatar({ user, size = 40, ring = false, className = '', eager = false }) {
  const [failed, setFailed] = useState(false);
  const name = user?.name || '?';
  const showImage = user?.avatar && !failed;

  return (
    <span
      className={`avatar ${ring ? 'avatar--ring' : ''} ${className}`}
      style={{ width: size, height: size, fontSize: Math.max(11, size * 0.38) }}
    >
      {/* Baş harfler HER ZAMAN altta durur: görsel yüklenirken beyaz/boş daire (yanıp sönme) görünmez */}
      <span className="avatar__fallback" style={{ background: colorFromString(name) }} aria-label={showImage ? undefined : name} aria-hidden={showImage ? 'true' : undefined}>
        {getInitials(name)}
      </span>
      {showImage && <img className="avatar__img" src={user.avatar} alt={name} loading={eager ? 'eager' : 'lazy'} decoding="async" onError={() => setFailed(true)} />}
    </span>
  );
}
