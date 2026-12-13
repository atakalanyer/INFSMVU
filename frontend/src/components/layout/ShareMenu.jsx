import { useLayoutEffect, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import { useNavigate } from 'react-router-dom';
import Icon from '../common/Icon';
import useOverlay from '../common/useOverlay';
import { useAuth } from '../../context/AuthContext';
import { useStories } from '../../context/StoriesContext';
import { isClubRep } from '../../utils/roles';
import { useT } from '../../i18n';

/** "+ Paylaş" seçenekleri: gönderi, proje, hikâye. Kulüp temsilcisine ek olarak "Kulüpte paylaş". */
export function shareOptions(user) {
  return [
    { key: 'post', to: '/gonderi-ekle', icon: 'image', label: 'share.post', hint: 'share.postHint' },
    { key: 'project', to: '/yeni-proje', icon: 'briefcase', label: 'share.project', hint: 'share.projectHint' },
    { key: 'story', action: 'story', icon: 'camera', label: 'share.story', hint: 'share.storyHint' },
    ...(isClubRep(user) ? [{ key: 'club', to: '/kulup-paneli?sekme=duyurular', icon: 'megaphone', label: 'share.club', hint: 'share.clubHint' }] : []),
  ];
}

/**
 * Küçük seçim menüsü. Masaüstü/tablette düğmenin yanında açılır (anchorRef), telefonda alttan çıkan sayfa.
 * Esc ve dışarı tıklama kapatır; odak içeride tutulur (useOverlay).
 */
export default function ShareMenu({ open, onClose, anchorRef }) {
  const { user } = useAuth();
  const { t } = useT();
  const navigate = useNavigate();
  const { startCreate } = useStories();
  const ref = useRef(null);
  const [pos, setPos] = useState(null);
  useOverlay(open, onClose, ref);

  useLayoutEffect(() => {
    if (!open) return;
    const phone = window.matchMedia('(max-width: 760px)').matches;
    const a = anchorRef?.current;
    if (phone || !a) { setPos(null); return; }
    const r = a.getBoundingClientRect();
    const rtl = document.documentElement.dir === 'rtl';
    const width = 280;
    // Menü geniş açıksa düğmenin altında; dar (ikon) menüde düğmenin yanında açılır.
    const below = r.width > 120;
    let left = below ? r.left : (rtl ? r.left - width - 10 : r.right + 10);
    left = Math.max(12, Math.min(left, window.innerWidth - width - 12));
    const top = below ? r.bottom + 8 : r.top;
    setPos({ top: Math.min(top, window.innerHeight - 260), left, width });
  }, [open, anchorRef]);

  if (!open) return null;
  const go = (item) => { onClose(); if (item.action === 'story') startCreate(); else navigate(item.to); };
  const items = shareOptions(user);

  return createPortal(
    <div className={`shm-layer ${pos ? 'shm-layer--pop' : ''}`} data-overlay-layer onMouseDown={(e) => { if (e.target === e.currentTarget) onClose(); }}>
      <div
        className={`shm ${pos ? 'shm--pop' : 'shm--sheet'}`}
        role="dialog"
        aria-modal="true"
        aria-label={t('share.title')}
        ref={ref}
        tabIndex={-1}
        style={pos ? { top: pos.top, left: pos.left, width: pos.width } : undefined}
        data-share-menu
      >
        {!pos && <span className="shm__grip" aria-hidden="true" />}
        <p className="shm__title">{t('share.title')}</p>
        <ul className="shm__list" role="menu">
          {items.map((i, n) => (
            <li key={i.key}>
              <button type="button" role="menuitem" className={`shm__item shm__item--${i.key}`} onClick={() => go(i)} data-autofocus={n === 0 ? '' : undefined} data-share={i.key}>
                <span className="shm__ico"><Icon name={i.icon} size={20} /></span>
                <span className="shm__txt"><strong>{t(i.label)}</strong><small>{t(i.hint)}</small></span>
              </button>
            </li>
          ))}
        </ul>
        {!pos && <button type="button" className="shm__cancel" onClick={onClose}>{t('common.cancel')}</button>}
      </div>
    </div>,
    document.body
  );
}
