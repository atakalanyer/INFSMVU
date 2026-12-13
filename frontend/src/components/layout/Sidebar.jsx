import { useEffect, useRef, useState } from 'react';
import { NavLink, useLocation } from 'react-router-dom';
import { useAuth } from '../../context/AuthContext';
import Icon from '../common/Icon';
import Avatar from '../common/Avatar';
import RoleBadge from '../common/RoleBadge';
import { isAdminEmail } from '../../utils/validators';
import { getNavGroups, navItemActive } from './navItems';
import ShareMenu from './ShareMenu';
import { useClub } from '../../context/ClubContext';
import { useMessages } from '../../context/MessagesContext';
import useIsAdmin from '../../hooks/useIsAdmin';
import SignOutDialog from '../common/SignOutDialog';
import { setPref, usePref } from '../../lib/prefs';
import { useT } from '../../i18n';

const narrowScreen = () => typeof window !== 'undefined' && window.matchMedia('(max-width: 1100px)').matches;

/**
 * Sol menü (masaüstü + tablet). Açılır-kapanır: durum `ui:menu-dar` anahtarında saklanır.
 * Dar ekranda (≤1100 px) varsayılan ikon çubuğudur; açılınca içeriğin ÜSTÜNE kayar (sayfa zıplamaz), bir yere gidince kapanır.
 */
export default function Sidebar() {
  const { user } = useAuth();
  const { t } = useT();
  const [leaveOpen, setLeaveOpen] = useState(false);
  const { pathname, search } = useLocation();
  const { myClub } = useClub();
  const [shareOpen, setShareOpen] = useState(false);
  const shareRef = useRef(null);
  const { unread } = useMessages();
  const { isAdmin } = useIsAdmin(user?.id);
  const pref = usePref('menuDar');
  const [peek, setPeek] = useState(false); // dar ekranda geçici açık
  const [narrow, setNarrow] = useState(narrowScreen);

  useEffect(() => {
    const mq = window.matchMedia('(max-width: 1100px)');
    const on = () => { setNarrow(mq.matches); setPeek(false); };
    mq.addEventListener?.('change', on);
    return () => mq.removeEventListener?.('change', on);
  }, []);
  useEffect(() => { setPeek(false); }, [pathname]);
  useEffect(() => {
    if (!peek) return undefined;
    const onKey = (e) => { if (e.key === 'Escape') setPeek(false); };
    document.addEventListener('keydown', onKey);
    return () => document.removeEventListener('keydown', onKey);
  }, [peek]);

  const collapsed = narrow ? !peek : pref === '1';
  useEffect(() => {
    document.documentElement.dataset.menu = narrow ? 'dar' : (pref === '1' ? 'dar' : 'genis');
  }, [narrow, pref]);

  const toggle = () => {
    if (narrow) setPeek((p) => !p);
    else setPref('menuDar', pref === '1' ? '0' : '1', { sync: false });
  };

  return (
    <>
      {narrow && peek && <div className="sb-scrim" onClick={() => setPeek(false)} aria-hidden="true" />}
      <aside className={`sb ${collapsed ? 'sb--dar' : ''} ${narrow && peek ? 'sb--peek' : ''}`} aria-label={t('nav.aria')}>
        <div className="sb__top">
          <button
            type="button"
            className="sb__toggle"
            onClick={toggle}
            aria-label={collapsed ? t('nav.expand') : t('nav.collapse')}
            aria-expanded={!collapsed}
            title={collapsed ? t('nav.expand') : t('nav.collapse')}
          >
            <Icon name={collapsed ? 'panelOpen' : 'panelClose'} size={20} />
          </button>
          <span className="sb__top-label">{t('nav.menu')}</span>
        </div>

        <button type="button" ref={shareRef} className="sb__cta" onClick={() => setShareOpen(true)} aria-haspopup="dialog" aria-expanded={shareOpen} data-tour="paylas">
          <Icon name="plus" size={20} strokeWidth={2.2} />
          <span className="sb__label">{t('nav.share')}</span>
          <span className="sb__tip" aria-hidden="true">{t('nav.share')}</span>
        </button>

        <nav className="sb__nav" aria-label={t('nav.aria')}>
          {getNavGroups(user, isAdmin, { clubId: myClub?.id }).map((g) => (
            <div key={g.id} className={`sb__group ${g.rep ? 'sb__group--rep' : ''}`} data-nav-group={g.id}>
              {g.label && <span className="sb__group-label">{t(g.label)}</span>}
              {g.items.map((item) => (
                <NavLink
                  key={item.to}
                  to={item.to}
                  end={item.end}
                  data-tour={item.tour}
                  className={({ isActive }) => `sb__item ${item.rep ? 'sb__item--rep' : ''} ${navItemActive(item, isActive, search) ? 'is-active' : ''}`}
                >
                  <span className="sb__ico"><Icon name={item.icon} size={21} /></span>
                  <span className="sb__label">{t(item.label)}</span>
                  {item.badge === 'messages' && unread > 0 && (
                    <b key={unread} className="sb__badge" aria-label={t('nav.unread', { n: unread })}>{unread > 99 ? '99+' : unread}</b>
                  )}
                  <span className="sb__tip" aria-hidden="true">{t(item.label)}</span>
                </NavLink>
              ))}
            </div>
          ))}
        </nav>

        <div className="sb__user">
          <Avatar user={user} size={38} />
          <div className="sb__user-info sb__label">
            <strong title={user?.name}>{user?.name}</strong>
            <RoleBadge role={isAdminEmail(user?.email) ? 'admin' : user?.role} />
          </div>
          <button type="button" className="sb__out" onClick={() => setLeaveOpen(true)} aria-label={t('nav.signOut')} title={t('nav.signOut')}>
            <Icon name="logout" size={18} />
          </button>
        </div>
        <SignOutDialog open={leaveOpen} onClose={() => setLeaveOpen(false)} />
      </aside>
      <ShareMenu open={shareOpen} onClose={() => setShareOpen(false)} anchorRef={shareRef} />
    </>
  );
}
