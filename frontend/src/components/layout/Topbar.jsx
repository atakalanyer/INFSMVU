import { useEffect, useRef, useState } from 'react';
import { Link } from 'react-router-dom';
import { useAuth } from '../../context/AuthContext';
import Icon from '../common/Icon';
import Avatar from '../common/Avatar';
import RoleBadge from '../common/RoleBadge';
import FsmvuLogo from '../common/FsmvuLogo';
import NotificationsDropdown from './NotificationsDropdown';
import useNotifications from '../../hooks/useNotifications';
import { useMessages } from '../../context/MessagesContext';
import useIsAdmin from '../../hooks/useIsAdmin';
import FounderBadge from '../common/FounderBadge';
import SignOutDialog from '../common/SignOutDialog';
import { openPalette } from './CommandPalette';
import { isAdminEmail } from '../../utils/validators';
import { useT } from '../../i18n';

/**
 * Üst çubuk: logo · arama (Ctrl+K) · mesaj · bildirim · avatar menüsü.
 * Tema düğmesi buradan KALDIRILDI → Ayarlar > Görünüm.
 */
export default function Topbar() {
  const { user } = useAuth();
  const { t } = useT();
  const [leaveOpen, setLeaveOpen] = useState(false);
  const { unread: unreadMessages } = useMessages();
  const notif = useNotifications(user?.id);
  const { isAdmin } = useIsAdmin(user?.id);
  const [menuOpen, setMenuOpen] = useState(false);
  const [notificationsOpen, setNotificationsOpen] = useState(false);
  const menuRef = useRef(null);
  const notifRef = useRef(null);

  useEffect(() => {
    const close = (e) => {
      if (menuRef.current && !menuRef.current.contains(e.target)) setMenuOpen(false);
      if (notifRef.current && !notifRef.current.contains(e.target)) setNotificationsOpen(false);
    };
    const onKey = (e) => {
      if (e.key === 'Escape') { setMenuOpen(false); setNotificationsOpen(false); }
    };
    document.addEventListener('mousedown', close);
    document.addEventListener('keydown', onKey);
    return () => {
      document.removeEventListener('mousedown', close);
      document.removeEventListener('keydown', onKey);
    };
  }, []);

  const closeMenu = () => setMenuOpen(false);

  return (
    <header className="topbar tb">
      <Link to="/" className="topbar__brand tb__brand" aria-label={t('top.home')}>
        <FsmvuLogo size={46} showText />
      </Link>

      <button type="button" className="tb__search" onClick={() => openPalette('')} aria-label={t('top.searchAria')} aria-haspopup="dialog" data-tour="arama">
        <Icon name="search" size={18} />
        <span className="tb__search-text">{t('top.search')}</span>
      </button>

      <div className="topbar__actions tb__actions">
        <button type="button" className="icon-btn icon-btn--lg tb__search-mobile" aria-label={t('top.searchAria')} onClick={() => openPalette('')} data-tour="arama-mobil">
          <Icon name="search" size={21} />
        </button>

        <Link to="/mesajlar" className="icon-btn icon-btn--lg tb__msg" aria-label={unreadMessages ? t('top.messagesUnread', { n: unreadMessages }) : t('nav.messages')}>
          <Icon name="comment" size={21} />
          {unreadMessages > 0 && <span key={unreadMessages} className="icon-btn__count">{unreadMessages > 9 ? '9+' : unreadMessages}</span>}
        </Link>

        <div className="notifications-container" ref={notifRef} data-tour="bildirim">
          <button
            type="button"
            className="icon-btn icon-btn--lg"
            aria-label={notif.unread ? t('top.notificationsUnread', { n: notif.unread }) : t('top.notifications')}
            aria-expanded={notificationsOpen}
            onClick={() => setNotificationsOpen((prev) => !prev)}
          >
            <Icon name="bell" size={21} />
            {notif.unread > 0 && <span key={notif.unread} className="icon-btn__count">{notif.unread > 9 ? '9+' : notif.unread}</span>}
          </button>
          {notificationsOpen && <NotificationsDropdown {...notif} onClose={() => setNotificationsOpen(false)} />}
        </div>

        <div className="user-menu" ref={menuRef}>
          <button
            type="button"
            className="user-menu__trigger"
            aria-haspopup="menu"
            aria-expanded={menuOpen}
            aria-label={t('top.account')}
            onClick={() => setMenuOpen((o) => !o)}
          >
            <Avatar user={user} size={36} />
          </button>
          {menuOpen && (
            <div className="user-menu__panel" role="menu">
              <div className="user-menu__head">
                <strong>{user.name}</strong> <FounderBadge userId={user.id} />
                <span>{user.email}</span>
                <RoleBadge role={isAdminEmail(user.email) ? 'admin' : user.role} />
              </div>
              {!isAdminEmail(user.email) && <>
                <Link to="/profil" role="menuitem" onClick={closeMenu}><Icon name="user" size={18} /> {t('nav.profile')}</Link>
                <Link to="/ayarlar" role="menuitem" onClick={closeMenu}><Icon name="settings" size={18} /> {t('nav.settings')}</Link>
                <Link to="/geri-bildirim" role="menuitem" onClick={closeMenu}><Icon name="feedback" size={18} /> {t('nav.feedback')}</Link>
              </>}
              {isAdmin && <Link to="/yonetim" role="menuitem" onClick={closeMenu}><Icon name="shield" size={18} /> {t('nav.admin')}</Link>}
              <button type="button" role="menuitem" onClick={() => { closeMenu(); setLeaveOpen(true); }}>
                <Icon name="logout" size={18} /> {t('nav.signOut')}
              </button>
            </div>
          )}
        </div>
      </div>
      <SignOutDialog open={leaveOpen} onClose={() => setLeaveOpen(false)} />
    </header>
  );
}
