import { useEffect, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { timeAgo } from '../../utils/format';
import Icon from '../common/Icon';
import { useAuth } from '../../context/AuthContext';
import usePush from '../../hooks/usePush';
import { supabase } from '../../lib/supabase';
import Avatar from '../common/Avatar';

import { t as tt } from '../../i18n';
import { notifText } from '../../i18n/serverText';
const ICONS = {
  like: 'heart', comment: 'comment', application: 'users', contact: 'mail', application_result: 'check',
  club_join: 'users', club_result: 'check', message: 'comment', team_chat: 'users',
  club_announcement: 'send', event_reminder: 'calendar', follow: 'userPlus',
  feedback: 'star', post_like: 'heart', post_comment: 'comment', comment_like: 'heart', post_mention: 'userPlus',
  post_tag: 'users', story_mention: 'userPlus',
};
// Türe göre renk ailesi (simge baloncuğu)
const TONE = {
  like: 'like', post_like: 'like', comment_like: 'like', comment: 'blue', post_comment: 'blue', message: 'blue', team_chat: 'blue',
  follow: 'green', club_join: 'green', club_result: 'green', application_result: 'green', application: 'gold', feedback: 'gold',
  event_reminder: 'gold', club_announcement: 'navy', post_mention: 'navy', post_tag: 'navy', story_mention: 'navy', contact: 'navy',
};
const bucket = (iso) => {
  const d = new Date(iso); const now = new Date();
  if (d.toDateString() === now.toDateString()) return tt('common.today');
  if (now - d < 7 * 864e5) return tt('nf.thisWeek');
  return tt('nf.older');
};

export function EmailToggle() {
  const { user } = useAuth();
  const [on, setOn] = useState(true);
  useEffect(() => {
    supabase.from('notification_prefs').select('email_on').eq('user_id', user.id).maybeSingle()
      .then(({ data }) => { if (data) setOn(data.email_on); });
  }, [user.id]);
  const toggle = async () => {
    const next = !on;
    setOn(next);
    const { error } = await supabase.from('notification_prefs').upsert({ user_id: user.id, email_on: next, updated_at: new Date().toISOString() });
    if (error) setOn(!next);
  };
  return (
    <div className="notif-push">
      <small>{tt('nf.emailHint')}</small>
      <button type="button" className="link-btn" onClick={toggle}>{on ? tt('nf.emailOn') : tt('nf.emailOff')}</button>
    </div>
  );
}

export function PushToggle() {
  const { user } = useAuth();
  const { state, busy, error, enable, disable } = usePush(user?.id);
  if (state === 'yok') return null;
  const text = {
    get 'ios-ekle'() { return tt('nf.push.ios'); },
    get engelli() { return tt('nf.push.blocked'); },
    get ayarsiz() { return tt('nf.push.unset'); },
    get kapali() { return tt('nf.push.off'); },
    get acik() { return tt('nf.push.on'); },
  }[state];
  return (
    <div className="notif-push">
      <small>{text}</small>
      {error && <small className="field__error">{error}</small>}
      {state === 'kapali' && <button type="button" className="btn btn--primary btn--sm" disabled={busy} onClick={enable}>{tt('nf.enable')}</button>}
      {state === 'acik' && <button type="button" className="link-btn" disabled={busy} onClick={disable}>{tt('common.close')}</button>}
    </div>
  );
}

export default function NotificationsDropdown({ items, unread, markRead, markAll, onClose }) {
  const navigate = useNavigate();
  const { getUser } = useAuth();
  const [tab, setTab] = useState('all');

  const open = (n) => {
    markRead(n.id);
    onClose();
    if (n.link) navigate(n.link);
  };
  const list = tab === 'unread' ? items.filter((n) => !n.read_at) : items;
  let last = '';

  return (
    <div className="notif-pop" role="dialog" aria-label={tt('top.notifications')}>
      <div className="notif-pop__head">
        <h4>{tt('top.notifications')} {unread > 0 && <span className="notif-pop__count">{unread}</span>}</h4>
        <span className="notif-pop__tools">
          {unread > 0 && (
            <button type="button" className="link-btn" onClick={markAll}><Icon name="checkCheck" size={15} /> {tt('nf.markAll')}</button>
          )}
          <button type="button" className="icon-btn" onClick={() => { onClose(); navigate('/ayarlar/bildirimler'); }} aria-label={tt('prof.notifSettings')} title={tt('prof.notifSettings')}><Icon name="settings" size={17} /></button>
        </span>
      </div>
      <div className="notif-pop__tabs" role="tablist" aria-label={tt('nf.filter')}>
        <button type="button" role="tab" aria-selected={tab === 'all'} className={tab === 'all' ? 'is-on' : ''} onClick={() => setTab('all')}>{tt('common.all')}</button>
        <button type="button" role="tab" aria-selected={tab === 'unread'} className={tab === 'unread' ? 'is-on' : ''} onClick={() => setTab('unread')}>{tt('msg.unread')} {unread > 0 && <b>{unread}</b>}</button>
      </div>
      <ul className="notif-pop__list">
        {list.length === 0 && (
          <li className="notif-pop__empty">
            <svg viewBox="0 0 96 80" width="96" height="80" aria-hidden="true">
              <ellipse cx="48" cy="72" rx="30" ry="5" fill="var(--blue-100)" />
              <path className="notif-bell" d="M30 52V36a18 18 0 0 1 36 0v16l5 7H25z" fill="var(--blue-600)" />
              <circle cx="48" cy="64" r="6" fill="#f6c95e" />
              <path d="M74 18l2 5 5 2-5 2-2 5-2-5-5-2 5-2z" fill="#f6c95e" className="notif-spark" />
            </svg>
            <strong>{tab === 'unread' ? `${tt('nf.allRead')} ✨` : tt('nf.none')}</strong>
            <small>{tab === 'unread' ? tt('nf.allReadText') : tt('nf.noneText')}</small>
          </li>
        )}
        {list.map((n, i) => {
          const b = bucket(n.created_at);
          const head = b !== last ? b : null;
          last = b;
          const actor = n.actor_id ? getUser(n.actor_id) : null;
          return (
            <li key={n.id} style={{ '--i': Math.min(i, 10) }}>
              {head && <p className="notif-pop__group">{head}</p>}
              <button type="button" className={`notif-item ${n.read_at ? '' : 'is-unread'}`} onClick={() => open(n)}>
                <span className="notif-item__media">
                  {actor && actor.name ? <Avatar user={actor} size={40} /> : <span className="notif-item__blank" />}
                  <span className={`notif-item__icon notif-tone--${TONE[n.type] || 'navy'}`}><Icon name={ICONS[n.type] || 'bell'} size={12} strokeWidth={2.4} /></span>
                </span>
                <span className="notif-item__text">
                  <strong>{notifText(n.title)}</strong>
                  {n.body && <small>{notifText(n.body)}</small>}
                  <time>{timeAgo(n.created_at)}</time>
                </span>
                {!n.read_at && <i className="notif-item__dot" aria-label={tt('nf.unreadDot')} />}
              </button>
            </li>
          );
        })}
      </ul>
      <PushToggle />
      <EmailToggle />
      <button type="button" className="notif-pop__settings" onClick={() => { onClose(); navigate('/ayarlar/bildirimler'); }}>
        <Icon name="sliders" size={15} /> {tt('nf.choose')}
      </button>
    </div>
  );
}
