import { useEffect, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import { NavLink, useLocation } from 'react-router-dom';
import Icon from '../common/Icon';
import Avatar from '../common/Avatar';
import RoleBadge from '../common/RoleBadge';
import SignOutDialog from '../common/SignOutDialog';
import useOverlay from '../common/useOverlay';
import { useAuth } from '../../context/AuthContext';
import { useMessages } from '../../context/MessagesContext';
import useIsAdmin from '../../hooks/useIsAdmin';
import { getNavGroups, navItemActive } from './navItems';
import ShareMenu from './ShareMenu';
import { useClub } from '../../context/ClubContext';
import { useT } from '../../i18n';

/** Telefon: alt çubuk (5 öğe) + "Menü" çekmecesi (tüm bölümler). */
export default function BottomNav() {
  const { user } = useAuth();
  const { unread } = useMessages();
  const { t } = useT();
  const [open, setOpen] = useState(false);
  const [shareOpen, setShareOpen] = useState(false);
  const { pathname } = useLocation();
  useEffect(() => { setOpen(false); setShareOpen(false); }, [pathname]);

  const items = [
    { to: '/', label: 'nav.feed', icon: 'home', end: true },
    { to: '/kesfet', label: 'nav.explore', icon: 'compass' },
    { share: true, label: 'nav.shareShort', icon: 'plus', primary: true, tour: 'paylas-mobil' },
    { to: '/mesajlar', label: 'nav.messages', icon: 'comment', badge: unread },
  ];

  return (
    <>
      <nav className="bottom-nav bn" aria-label={t('nav.bottom')}>
        {items.map((item) => (item.share ? (
          <button
            key="paylas"
            type="button"
            data-tour={item.tour}
            className={`bn__item bn__item--primary ${shareOpen ? 'is-active' : ''}`}
            onClick={() => setShareOpen(true)}
            aria-haspopup="dialog"
            aria-expanded={shareOpen}
          >
            <span className="bn__ico"><Icon name={item.icon} size={24} strokeWidth={2.3} /></span>
            <span className="bn__label">{t(item.label)}</span>
          </button>
        ) : (
          <NavLink
            key={item.to}
            to={item.to}
            end={item.end}
            data-tour={item.tour}
            className={({ isActive }) => `bn__item ${item.primary ? 'bn__item--primary' : ''} ${isActive ? 'is-active' : ''}`}
          >
            <span className="bn__ico"><Icon name={item.icon} size={item.primary ? 24 : 22} strokeWidth={item.primary ? 2.3 : undefined} /></span>
            <span className="bn__label">{t(item.label)}</span>
            {item.badge > 0 && <b key={item.badge} className="bn__badge" aria-label={t('nav.unread', { n: item.badge })}>{item.badge > 9 ? '9+' : item.badge}</b>}
          </NavLink>
        )))}
        <button type="button" className={`bn__item ${open ? 'is-active' : ''}`} onClick={() => setOpen(true)} aria-haspopup="dialog" aria-expanded={open} data-tour="menu-mobil">
          <span className="bn__ico"><Icon name="menu" size={22} /></span>
          <span className="bn__label">{t('nav.menu')}</span>
        </button>
      </nav>
      {open && <MobileMenu onClose={() => setOpen(false)} />}
      <ShareMenu open={shareOpen} onClose={() => setShareOpen(false)} />
    </>
  );
}

function MobileMenu({ onClose }) {
  const { user } = useAuth();
  const { t } = useT();
  const { unread } = useMessages();
  const { isAdmin } = useIsAdmin(user?.id);
  const { myClub } = useClub();
  const { search } = useLocation();
  const [leave, setLeave] = useState(false);
  const ref = useRef(null);
  useOverlay(true, onClose, ref);

  return createPortal(
    <div className="mm-layer" data-overlay-layer onMouseDown={(e) => { if (e.target === e.currentTarget) onClose(); }}>
      <div className="mm" role="dialog" aria-modal="true" aria-label={t('nav.menu')} ref={ref} tabIndex={-1}>
        <span className="mm__grab" aria-hidden="true" />
        <header className="mm__head">
          <NavLink to="/profil" className="mm__me">
            <Avatar user={user} size={46} />
            <span><strong>{user?.name}</strong><RoleBadge role={user?.role} /></span>
          </NavLink>
          <button type="button" className="icon-btn icon-btn--lg" onClick={onClose} aria-label={t('common.close')} data-autofocus><Icon name="x" size={20} /></button>
        </header>
        <div className="mm__scroll">
          {getNavGroups(user, isAdmin, { clubId: myClub?.id }).map((g) => (
            <section key={g.id} className={`mm__group ${g.rep ? 'mm__group--rep' : ''}`} data-nav-group={g.id}>
              {g.label && <h3>{t(g.label)}</h3>}
              <div className="mm__grid">
                {g.items.map((it) => (
                  <NavLink key={it.to} to={it.to} end={it.end} className={({ isActive }) => `mm__tile ${navItemActive(it, isActive, search) ? 'is-active' : ''}`}>
                    <span className="mm__tile-ico"><Icon name={it.icon} size={22} /></span>
                    <span>{t(it.label)}</span>
                    {it.badge === 'messages' && unread > 0 && <b className="bn__badge">{unread > 9 ? '9+' : unread}</b>}
                  </NavLink>
                ))}
              </div>
            </section>
          ))}
          <button type="button" className="btn btn--outline btn--block mm__out" onClick={() => setLeave(true)}>
            <Icon name="logout" size={18} /> {t('nav.signOut')}
          </button>
        </div>
      </div>
      <SignOutDialog open={leave} onClose={() => setLeave(false)} />
    </div>,
    document.body
  );
}
