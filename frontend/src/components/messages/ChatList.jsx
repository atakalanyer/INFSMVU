import { useEffect, useMemo, useRef, useState } from 'react';
import { t as tt, useT } from '../../i18n';
import { supabase } from '../../lib/supabase';
import { useAuth } from '../../context/AuthContext';
import { useMessages } from '../../context/MessagesContext';
import { isTyping, useConvLive } from '../../lib/convLive';
import Avatar from '../common/Avatar';
import Icon from '../common/Icon';
import FounderBadge from '../common/FounderBadge';
import { shortWhen } from './chatUtils';

import { tn } from '../../i18n/names';
const norm = (t) => String(t || '').toLocaleLowerCase('tr-TR').trim();

/** Kişi araması (yeni sohbet başlatmak için) */
function usePeopleSearch(term, excludeId) {
  const [results, setResults] = useState([]);
  const [busy, setBusy] = useState(false);
  useEffect(() => {
    const t = term.trim();
    if (t.length < 2) { setResults([]); setBusy(false); return undefined; }
    setBusy(true);
    const timer = setTimeout(async () => {
      const safe = t.replace(/[%,()*\\]/g, ' ').slice(0, 60);
      const { data } = await supabase
        .from('profiles')
        .select('id,name,avatar_url,role,department')
        .or(`name.ilike.%${safe}%,department.ilike.%${safe}%`)
        .neq('id', excludeId)
        .limit(8);
      setResults(data || []);
      setBusy(false);
    }, 250);
    return () => clearTimeout(timer);
  }, [term, excludeId]);
  return { results, busy };
}

/**
 * Sol panel: başlık, arama (sohbetleri süzer + yeni kişi bulur), Tümü/Okunmamış sekmeleri, sohbet satırları.
 */
export default function ChatList({ activeId, onPick, onNew, searchRef }) {
  useT();
  const { user } = useAuth();
  const { inbox, isOnline, fetchSeen, extras, showStatus, setShowStatus } = useMessages();
  const [q, setQ] = useState('');
  const [tab, setTab] = useState('all');
  const [menu, setMenu] = useState(false);
  const [note, setNote] = useState('');
  const menuRef = useRef(null);
  const { results, busy } = usePeopleSearch(q, user.id);

  // İlk 15 sohbette "yazıyor…" göstergesi
  const liveIds = useMemo(() => inbox.slice(0, 15).map((c) => c.id), [inbox]);
  useConvLive(liveIds);

  // Çevrimiçi noktaları (dakikada bir tazelenir)
  const otherKey = inbox.slice(0, 50).map((c) => c.otherId).join(',');
  useEffect(() => {
    if (!extras || !otherKey) return undefined;
    const ids = otherKey.split(',');
    fetchSeen(ids);
    const t = setInterval(() => { if (document.visibilityState === 'visible') fetchSeen(ids); }, 60000);
    return () => clearInterval(t);
  }, [otherKey, extras, fetchSeen]);

  useEffect(() => {
    if (!menu) return undefined;
    const close = (e) => { if (menuRef.current && !menuRef.current.contains(e.target)) setMenu(false); };
    document.addEventListener('pointerdown', close);
    return () => document.removeEventListener('pointerdown', close);
  }, [menu]);

  const unreadCount = inbox.filter((c) => c.unread > 0).length;
  const term = norm(q);
  const list = inbox.filter((c) => (tab === 'all' || c.unread > 0) && (!term || norm(c.otherName).includes(term)));
  const people = results.filter((p) => !list.some((c) => c.otherId === p.id));

  const toggleStatus = async () => {
    setMenu(false);
    try {
      await setShowStatus(!showStatus);
      setNote(!showStatus ? tt('dm.statusShown') : tt('dm.statusHidden'));
    } catch (e) { setNote(e.message); }
    setTimeout(() => setNote(''), 3500);
  };

  return (
    <aside className="dm-list" aria-label="Sohbetler">
      <header className="dm-list__head">
        <h1>{tt('nav.messages')}</h1>
        <div className="dm-list__acts">
          {extras && (
            <div className="dm-menu" ref={menuRef}>
              <button type="button" className="dm-iconbtn" onClick={() => setMenu((m) => !m)} aria-label={tt('dm.settings')} aria-expanded={menu} aria-haspopup="menu"><Icon name="settings" size={19} /></button>
              {menu && (
                <div className="dm-menu__pop" role="menu">
                  <button type="button" role="menuitemcheckbox" aria-checked={showStatus} onClick={toggleStatus}>
                    <Icon name={showStatus ? 'eye' : 'eyeOff'} size={17} />
                    <span>{tt('dm.showStatus')}<small>{showStatus ? tt('common.on') : tt('common.off')}</small></span>
                  </button>
                </div>
              )}
            </div>
          )}
          <button type="button" className="dm-iconbtn dm-iconbtn--accent" onClick={onNew} aria-label={tt('msg.new')} title={tt('msg.new')}><Icon name="edit" size={19} /></button>
        </div>
      </header>

      <div className="dm-search">
        <Icon name="search" size={17} />
        <input ref={searchRef} value={q} onChange={(e) => setQ(e.target.value)} placeholder={tt('msg.search')} aria-label={tt('msg.search')} />
        {q && <button type="button" className="dm-search__x" onClick={() => setQ('')} aria-label={tt('dm.clearSearch')}><Icon name="x" size={15} /></button>}
      </div>

      <div className="dm-tabs" role="tablist" aria-label="Sohbet filtresi">
        <button type="button" role="tab" aria-selected={tab === 'all'} className={tab === 'all' ? 'is-on' : ''} onClick={() => setTab('all')}>{tt('common.all')}</button>
        <button type="button" role="tab" aria-selected={tab === 'unread'} className={tab === 'unread' ? 'is-on' : ''} onClick={() => setTab('unread')}>
          {tt('msg.unread')} {unreadCount > 0 && <b>{unreadCount}</b>}
        </button>
      </div>
      {note && <p className="dm-list__note" role="status">{note}</p>}

      <ul className="dm-list__items">
        {list.map((c, i) => {
          const typing = isTyping(c.id);
          const online = isOnline(c.otherId);
          const mine = c.lastSenderId && c.lastSenderId !== c.otherId;
          return (
            <li key={c.id} style={{ '--i': Math.min(i, 12) }}>
              <button type="button" className={`dm-conv ${activeId === c.otherId ? 'is-active' : ''} ${c.unread ? 'is-unread' : ''}`} onClick={() => onPick(c.otherId)}
                aria-current={activeId === c.otherId ? 'true' : undefined}>
                <span className={`dm-av ${online ? 'is-online' : ''}`}><Avatar user={{ name: c.otherName, avatar: c.otherAvatar }} size={50} /></span>
                <span className="dm-conv__text">
                  <span className="dm-conv__top">
                    <strong>{c.otherName} <FounderBadge userId={c.otherId} compact /></strong>
                    <time dateTime={c.lastAt}>{shortWhen(c.lastAt)}</time>
                  </span>
                  <span className="dm-conv__bottom">
                    {typing
                      ? <small className="is-typing">{tt('dm.typingShort')}<span className="dm-dots"><i /><i /><i /></span></small>
                      : <small>{mine ? 'Sen: ' : ''}{c.preview}</small>}
                    {c.unread > 0 && <b className="dm-badge" aria-label={tt('nav.unread', { n: c.unread })}>{c.unread > 99 ? '99+' : c.unread}</b>}
                  </span>
                </span>
              </button>
            </li>
          );
        })}

        {term.length >= 2 && (
          <li className="dm-list__section" aria-hidden={!people.length && !busy}>
            <span>{tt('fx.people')}</span>
          </li>
        )}
        {term.length >= 2 && busy && <li className="dm-list__muted"><span className="spinner spinner--sm" /> {tt('music.searching')}</li>}
        {term.length >= 2 && !busy && people.map((p) => (
          <li key={`p-${p.id}`}>
            <button type="button" className="dm-conv dm-conv--person" onClick={() => { setQ(''); onPick(p.id); }}>
              <span className="dm-av"><Avatar user={{ name: p.name, avatar: p.avatar_url }} size={44} /></span>
              <span className="dm-conv__text">
                <span className="dm-conv__top"><strong>{p.name}</strong></span>
                <span className="dm-conv__bottom"><small>{tn(p.department) || 'FSMVÜ'}</small></span>
              </span>
              <Icon name="send" size={17} className="dm-conv__go" />
            </button>
          </li>
        ))}
        {term.length >= 2 && !busy && !people.length && !list.length && (
          <li className="dm-list__muted">{tt('dm.noneFor', { q: q.trim() })}</li>
        )}

        {!term && list.length === 0 && (
          <li className="dm-list__empty">
            <svg viewBox="0 0 120 90" width="120" height="90" aria-hidden="true">
              <rect x="10" y="14" width="64" height="40" rx="14" fill="var(--blue-100)" />
              <path d="M24 54l-6 12 16-12z" fill="var(--blue-100)" />
              <rect x="46" y="34" width="64" height="38" rx="14" fill="var(--blue-600)" />
              <path d="M96 72l6 12-16-12z" fill="var(--blue-600)" />
              <circle cx="66" cy="53" r="3.4" fill="#fff" /><circle cx="78" cy="53" r="3.4" fill="#fff" /><circle cx="90" cy="53" r="3.4" fill="#fff" />
              <path d="M26 30h30M26 39h20" stroke="var(--blue-600)" strokeWidth="4" strokeLinecap="round" opacity=".5" />
            </svg>
            <strong>{tab === 'unread' ? tt('msg.noUnread') : tt('msg.noChats')}</strong>
            <small>{tab === 'unread' ? tt('msg.allRead') : tt('msg.noChatsText')}</small>
            {tab === 'all' && <button type="button" className="btn btn--primary btn--sm" onClick={onNew}><Icon name="edit" size={15} /> {tt('msg.new')}</button>}
          </li>
        )}
      </ul>
    </aside>
  );
}
