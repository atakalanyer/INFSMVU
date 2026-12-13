import { useCallback, useEffect, useLayoutEffect, useMemo, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import { Link } from 'react-router-dom';
import { useAuth } from '../../context/AuthContext';
import { useMessages } from '../../context/MessagesContext';
import { isHere, isTyping, useConvLive } from '../../lib/convLive';
import { celebrate } from '../../utils/celebrate';
import Avatar from '../common/Avatar';
import Icon from '../common/Icon';
import RoleBadge from '../common/RoleBadge';
import FounderBadge from '../common/FounderBadge';
import ConfirmDialog from '../common/ConfirmDialog';
import useOverlay from '../common/useOverlay';
import ChatMessage from './ChatMessage';
import ChatComposer, { okFile } from './ChatComposer';
import { GROUP_GAP_MS, QUICK_REACTIONS, dayLabel, lastSeenText, snippet } from './chatUtils';

import { tn } from '../../i18n/names';
import { t as tt, tTr } from '../../i18n';
// Ekranda seçili dilde; yöneticiye TÜRKÇE kaydedilir (tTr)
const REPORT_REASONS = ['harass', 'spam', 'content', 'fake', 'other'];

function Lightbox({ src, name, onClose }) {
  const ref = useRef(null);
  useOverlay(Boolean(src), onClose, ref);
  if (!src) return null;
  return createPortal(
    <div className="dm-lightbox" data-overlay-layer onMouseDown={(e) => { if (e.target === e.currentTarget) onClose(); }} ref={ref} tabIndex={-1} role="dialog" aria-modal="true" aria-label={tt('dm.photo')}>
      <div className="dm-lightbox__bar">
        <a className="dm-iconbtn dm-iconbtn--light" href={src} target="_blank" rel="noopener noreferrer" aria-label={tt('dm.openNewTab')} download={name || true}><Icon name="download" size={20} /></a>
        <button type="button" className="dm-iconbtn dm-iconbtn--light" onClick={onClose} aria-label={tt('common.close')} data-autofocus><Icon name="x" size={22} /></button>
      </div>
      <img src={src} alt={name || tt('dm.photo')} />
    </div>,
    document.body
  );
}

function ReportDialog({ open, name, onClose, onSubmit }) {
  const ref = useRef(null);
  const [reason, setReason] = useState('');
  const [note, setNote] = useState('');
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState('');
  useOverlay(open, busy ? () => {} : onClose, ref);
  useEffect(() => { if (open) { setReason(''); setNote(''); setErr(''); } }, [open]);
  if (!open) return null;
  const send = async () => {
    if (!reason) { setErr(tt('dm.pickReason')); return; }
    setBusy(true); setErr('');
    try { const rs = tTr(`dm.rep.${reason}`); await onSubmit(note.trim() ? `${rs}: ${note.trim()}` : rs); onClose(); } catch (e) { setErr(e.message); } finally { setBusy(false); }
  };
  return createPortal(
    <div className="ig-layer ig-layer--center" data-overlay-layer onMouseDown={(e) => { if (e.target === e.currentTarget && !busy) onClose(); }}>
      <div className="dm-report" role="dialog" aria-modal="true" aria-labelledby="dm-report-t" ref={ref} tabIndex={-1}>
        <h2 id="dm-report-t"><Icon name="flag" size={18} /> {tt('report.userTitle', { ad: name })}</h2>
        <p>{tt('dm.reportInfo')}</p>
        <div className="dm-report__opts" role="radiogroup" aria-label="Neden">
          {REPORT_REASONS.map((r) => (
            <button key={r} type="button" role="radio" aria-checked={reason === r} className={reason === r ? 'is-on' : ''} onClick={() => setReason(r)}>
              <span className="dm-report__dot" aria-hidden="true" /> {tt(`dm.rep.${r}`)}
            </button>
          ))}
        </div>
        <textarea value={note} onChange={(e) => setNote(e.target.value.slice(0, 300))} rows={3} placeholder={tt('dm.reportNotePh')} aria-label={tt('report.note')} />
        {err && <p className="field__error" role="alert">{err}</p>}
        <div className="dm-report__actions">
          <button type="button" className="btn btn--ghost" onClick={onClose} disabled={busy}>{tt('common.cancel')}</button>
          <button type="button" className="btn btn--danger" onClick={send} disabled={busy}>{busy ? tt('adm.fb.sending') : tt('prof.report')}</button>
        </div>
      </div>
    </div>,
    document.body
  );
}

/** Telefonda uzun basınca açılan alt menü: tepkiler + yanıtla / kopyala / geri al */
function ActionSheet({ m, mine, myReaction, onClose, onReact, onReply, onCopy, onUnsend }) {
  const ref = useRef(null);
  useOverlay(Boolean(m), onClose, ref);
  if (!m) return null;
  return createPortal(
    <div className="dm-sheet-layer" data-overlay-layer onMouseDown={(e) => { if (e.target === e.currentTarget) onClose(); }}>
      <div className="dm-sheet" role="dialog" aria-modal="true" aria-label={tt('dm.actions')} ref={ref} tabIndex={-1}>
        <span className="dm-sheet__grab" aria-hidden="true" />
        <p className="dm-sheet__quote">{snippet(m)}</p>
        <div className="dm-sheet__reacts">
          {QUICK_REACTIONS.map((e, i) => (
            <button key={e} type="button" className={myReaction === e ? 'is-mine' : ''} style={{ '--i': i }} onClick={() => { onReact(m.id, e); onClose(); }} aria-label={`${e} tepkisi`}>{e}</button>
          ))}
        </div>
        <button type="button" className="dm-sheet__item" onClick={() => { onReply(m); onClose(); }}><Icon name="reply" size={19} /> {tt('cm.reply')}</button>
        {!m.attachment && <button type="button" className="dm-sheet__item" onClick={() => { onCopy(m); onClose(); }}><Icon name="copy" size={19} /> Metni kopyala</button>}
        {mine && <button type="button" className="dm-sheet__item is-danger" onClick={() => { onUnsend(m); onClose(); }}><Icon name="undo" size={19} /> Herkesten geri al</button>}
      </div>
    </div>,
    document.body
  );
}

/** Masaüstü "⋯" menüsü */
function MoreMenu({ state, onClose, onCopy, onUnsend, onReply }) {
  const ref = useRef(null);
  useEffect(() => {
    if (!state) return undefined;
    const onDown = (e) => { if (ref.current && !ref.current.contains(e.target)) onClose(); };
    const onKey = (e) => { if (e.key === 'Escape') onClose(); };
    const onScroll = () => onClose();
    document.addEventListener('pointerdown', onDown);
    document.addEventListener('keydown', onKey);
    window.addEventListener('resize', onScroll);
    return () => { document.removeEventListener('pointerdown', onDown); document.removeEventListener('keydown', onKey); window.removeEventListener('resize', onScroll); };
  }, [state, onClose]);
  if (!state) return null;
  const r = state.anchor.getBoundingClientRect();
  const left = Math.min(Math.max(8, r.left - 160 + r.width), window.innerWidth - 208);
  const top = r.top > window.innerHeight - 200 ? r.top - 8 - (state.mine ? 132 : 92) : r.bottom + 6;
  return createPortal(
    <div className="dm-more" ref={ref} role="menu" style={{ left, top }}>
      <button type="button" role="menuitem" onClick={() => { onReply(state.m); onClose(); }}><Icon name="reply" size={16} /> {tt('cm.reply')}</button>
      {!state.m.attachment && <button type="button" role="menuitem" onClick={() => { onCopy(state.m); onClose(); }}><Icon name="copy" size={16} /> Metni kopyala</button>}
      {state.mine && <button type="button" role="menuitem" className="is-danger" onClick={() => { onUnsend(state.m); onClose(); }}><Icon name="undo" size={16} /> Herkesten geri al</button>}
    </div>,
    document.body
  );
}

/** Tek kişiyle sohbet ekranı */
export default function ChatThread({ personId, onBack }) {
  const { user, getUser } = useAuth();
  const {
    threads, openWith, loadMessages, sendMessage, markRead, setActiveId, blocked, blockUser, unblockUser, reportTarget,
    extras, reactions, react, unsend, dropLocal, seen, fetchSeen,
  } = useMessages();
  const person = getUser(personId);
  const [convId, setConvId] = useState(null);
  const [error, setError] = useState('');
  const [toast, setToast] = useState('');
  const [menu, setMenu] = useState(false);
  const [replyTo, setReplyTo] = useState(null);
  const [picker, setPicker] = useState(null);
  const [more, setMore] = useState(null);
  const [sheet, setSheet] = useState(null);
  const [lightbox, setLightbox] = useState(null);
  const [confirm, setConfirm] = useState(null); // { kind: 'block' | 'unsend', m? }
  const [busy, setBusy] = useState(false);
  const [reportOpen, setReportOpen] = useState(false);
  const [highlight, setHighlight] = useState(null);
  const [dragging, setDragging] = useState(false);
  const [newCount, setNewCount] = useState(0);
  const [atBottom, setAtBottom] = useState(true);
  const [loadingOlder, setLoadingOlder] = useState(false);
  const listRef = useRef(null);
  const composerRef = useRef(null);
  const menuRef = useRef(null);
  const stick = useRef(true);
  const prevLen = useRef(0);
  const firstIds = useRef(null);
  const thread = convId ? threads[convId] : null;
  const isBlocked = blocked.includes(personId);
  const messages = useMemo(() => thread?.messages || [], [thread]);

  useConvLive(convId ? [convId] : [], { track: true });
  const peerTyping = convId ? isTyping(convId) : false;
  const peerHere = convId ? isHere(convId) : false;

  const flash = useCallback((t) => { setToast(t); setTimeout(() => setToast(''), 2600); }, []);

  useEffect(() => {
    let alive = true;
    setConvId(null); setError(''); setMenu(false); setReplyTo(null); setPicker(null);
    firstIds.current = null;
    (async () => {
      try {
        const id = await openWith(personId);
        if (!alive) return;
        setConvId(id);
        setActiveId(id);
        await loadMessages(id);
        await markRead(id);
      } catch (e) {
        if (alive) setError(e.message);
      }
    })();
    fetchSeen([personId]);
    const t = setInterval(() => fetchSeen([personId]), 60000);
    return () => { alive = false; clearInterval(t); setActiveId(null); };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [personId, extras]);

  // İlk yüklemede gelen mesajlar animasyonsuz; sonradan gelenler yumuşakça belirir
  useEffect(() => {
    if (thread?.loaded && firstIds.current === null) firstIds.current = new Set(messages.map((m) => m.id));
  }, [thread?.loaded, messages]);

  // Yeni mesajda en alta kaydır (kullanıcı yukarıda okuyorsa "yeni mesaj" düğmesi göster)
  useLayoutEffect(() => {
    const el = listRef.current;
    if (!el) return;
    const grew = messages.length > prevLen.current;
    const lastMine = messages[messages.length - 1]?.senderId === user.id;
    if (stick.current || (grew && lastMine)) {
      el.scrollTop = el.scrollHeight;
      setNewCount(0);
    } else if (grew && prevLen.current) {
      setNewCount((n) => n + (messages.length - prevLen.current));
    }
    prevLen.current = messages.length;
  }, [messages, convId, user.id]);

  useLayoutEffect(() => {
    const el = listRef.current;
    if (el && stick.current) el.scrollTop = el.scrollHeight;
  }, [peerTyping]);

  useEffect(() => {
    const onVis = () => { if (document.visibilityState === 'visible' && convId) markRead(convId); };
    document.addEventListener('visibilitychange', onVis);
    return () => document.removeEventListener('visibilitychange', onVis);
  }, [convId, markRead]);

  useEffect(() => {
    if (!menu) return undefined;
    const close = (e) => { if (menuRef.current && !menuRef.current.contains(e.target)) setMenu(false); };
    const key = (e) => { if (e.key === 'Escape') setMenu(false); };
    document.addEventListener('pointerdown', close);
    document.addEventListener('keydown', key);
    return () => { document.removeEventListener('pointerdown', close); document.removeEventListener('keydown', key); };
  }, [menu]);

  const onScroll = () => {
    const el = listRef.current;
    if (!el) return;
    const near = el.scrollHeight - el.scrollTop - el.clientHeight < 90;
    stick.current = near;
    setAtBottom(near);
    if (near) setNewCount(0);
    if (picker) setPicker(null);
    if (el.scrollTop < 60 && thread?.hasMore && !loadingOlder) loadOlder();
  };

  const loadOlder = async () => {
    const el = listRef.current;
    if (!el || !convId) return;
    setLoadingOlder(true);
    const before = el.scrollHeight;
    try { await loadMessages(convId, { older: true }); } catch { /* yoksay */ }
    requestAnimationFrame(() => { if (listRef.current) listRef.current.scrollTop += listRef.current.scrollHeight - before; setLoadingOlder(false); });
  };

  const toBottom = () => {
    const el = listRef.current;
    if (el) el.scrollTo({ top: el.scrollHeight, behavior: 'smooth' });
    stick.current = true; setNewCount(0);
  };

  const send = useCallback(async (body, file) => {
    if (!convId) return;
    const reply = replyTo?.id || null;
    setReplyTo(null);
    stick.current = true;
    try {
      await sendMessage(convId, body, file, reply);
      celebrate({ kind: 'plane', from: document.querySelector('.dm-send') });
    } catch (err) { setError(err.message); setTimeout(() => setError(''), 4000); }
  }, [convId, replyTo, sendMessage]);

  const retry = useCallback((m) => {
    dropLocal(m.conversationId, m.id);
    composerRef.current?.setText(m.body && !/^(📷|📎)/.test(m.body) ? m.body : '');
  }, [dropLocal]);

  const doReact = useCallback(async (id, emoji) => {
    setPicker(null);
    try { await react(id, emoji); } catch (e) { flash(e.message); }
  }, [react, flash]);

  const doReply = useCallback((m) => { setReplyTo(m); setPicker(null); setTimeout(() => composerRef.current?.focus(), 0); }, []);
  const doCopy = useCallback(async (m) => {
    try { await navigator.clipboard.writeText(m.body); flash(tt('dm.copied')); } catch { flash(tt('dm.copyFailed')); }
  }, [flash]);
  const askUnsend = useCallback((m) => setConfirm({ kind: 'unsend', m }), []);
  const togglePicker = useCallback((id) => setPicker((p) => (p === id ? null : id)), []);
  const openMore = useCallback((m, anchor) => setMore({ m, anchor, mine: m.senderId === user.id }), [user.id]);
  const openImage = useCallback((src, name) => setLightbox({ src, name }), []);
  const longPress = useCallback((m) => setSheet(m), []);

  const jump = useCallback(async (id) => {
    const el = listRef.current?.querySelector(`[data-mid="${id}"]`);
    if (el) {
      el.scrollIntoView({ behavior: 'smooth', block: 'center' });
      setHighlight(id);
      setTimeout(() => setHighlight(null), 1600);
    } else {
      flash(tt('dm.olderHint'));
    }
  }, [flash]);

  const runConfirm = async () => {
    if (!confirm) return;
    setBusy(true);
    try {
      if (confirm.kind === 'block') { await blockUser(personId); flash(tt('dm.blocked')); }
      if (confirm.kind === 'unsend') { await unsend(confirm.m); flash(tt('dm.unsent')); }
      setConfirm(null);
    } catch (e) { flash(e.message); setConfirm(null); } finally { setBusy(false); }
  };
  const unblock = async () => {
    setMenu(false);
    try { await unblockUser(personId); flash(tt('prof.unblocked')); } catch (e) { flash(e.message); }
  };

  // Sürükle-bırak ile dosya
  const onDragOver = (e) => { if (isBlocked || !convId) return; if ([...(e.dataTransfer?.types || [])].includes('Files')) { e.preventDefault(); setDragging(true); } };
  const onDrop = (e) => {
    e.preventDefault(); setDragging(false);
    const f = [...(e.dataTransfer?.files || [])].find(okFile);
    if (f) composerRef.current?.attach(f); else if (e.dataTransfer?.files?.length) flash(tt('dm.onlyPhotoPdf'));
  };

  const byId = useMemo(() => new Map(messages.map((m) => [m.id, m])), [messages]);
  const lastMineRead = useMemo(() => [...messages].reverse().find((m) => m.senderId === user.id && !m.pending && !m.failed), [messages, user.id]);

  const status = peerTyping ? tt('dm.typing') : peerHere ? tt('dm.inChat') : seen[personId] ? lastSeenText(seen[personId]) : (tn(person.department) || person.headline || 'FSMVÜ');
  const online = peerHere || (seen[personId] && Date.now() - new Date(seen[personId]).getTime() < 180000);

  // Mesajları gün + grup bilgisiyle hazırla
  const rows = [];
  let lastDay = '';
  messages.forEach((m, i) => {
    const day = dayLabel(m.createdAt);
    if (day !== lastDay) { rows.push({ type: 'day', key: `d-${day}-${m.id}`, day }); lastDay = day; }
    const prev = messages[i - 1]; const next = messages[i + 1];
    const joinPrev = prev && prev.senderId === m.senderId && dayLabel(prev.createdAt) === day && new Date(m.createdAt) - new Date(prev.createdAt) < GROUP_GAP_MS;
    const joinNext = next && next.senderId === m.senderId && dayLabel(next.createdAt) === day && new Date(next.createdAt) - new Date(m.createdAt) < GROUP_GAP_MS;
    const pos = joinPrev && joinNext ? 'mid' : joinPrev ? 'last' : joinNext ? 'first' : 'single';
    rows.push({ type: 'msg', key: m.id, m, pos });
  });

  const replyName = (m) => (m ? (m.senderId === user.id ? 'Sen' : person.name?.split(' ')[0] || 'O') : '');

  return (
    <section
      className="dm-thread"
      aria-label={tt('dm.chatWith', { ad: person.name })}
      onDragOver={onDragOver}
      onDragLeave={(e) => { if (e.currentTarget === e.target) setDragging(false); }}
      onDrop={onDrop}
    >
      <header className="dm-thread__head">
        <button type="button" className="dm-iconbtn dm-back" onClick={onBack} aria-label={tt('dm.backToList')}><Icon name="chevronLeft" size={24} /></button>
        <Link to={`/profil/${personId}`} className="dm-thread__who">
          <span className={`dm-av ${online ? 'is-online' : ''}`}><Avatar user={person} size={42} /></span>
          <span className="dm-thread__name">
            <strong>{person.name} <FounderBadge userId={person.id} compact /></strong>
            <small className={peerTyping ? 'is-typing' : online ? 'is-online' : ''} aria-live="polite">{status}</small>
          </span>
        </Link>
        <span className="dm-thread__role"><RoleBadge role={person.role} /></span>
        <Link to={`/profil/${personId}`} className="dm-iconbtn dm-thread__profile" aria-label={tt('dm.viewProfile')} title={tt('dm.viewProfile')}><Icon name="user" size={20} /></Link>
        <div className="dm-menu" ref={menuRef}>
          <button type="button" className="dm-iconbtn" onClick={() => setMenu((m) => !m)} aria-label={tt('dm.chatOptions')} aria-expanded={menu} aria-haspopup="menu"><Icon name="more" size={21} /></button>
          {menu && (
            <div className="dm-menu__pop" role="menu">
              <Link to={`/profil/${personId}`} role="menuitem" onClick={() => setMenu(false)}><Icon name="user" size={17} /> {tt('dm.viewProfile')}</Link>
              {isBlocked
                ? <button type="button" role="menuitem" onClick={unblock}><Icon name="ban" size={17} /> {tt('prof.unblock')}</button>
                : <button type="button" role="menuitem" onClick={() => { setMenu(false); setConfirm({ kind: 'block' }); }}><Icon name="ban" size={17} /> Engelle</button>}
              <button type="button" role="menuitem" className="is-danger" onClick={() => { setMenu(false); setReportOpen(true); }}><Icon name="flag" size={17} /> {tt('prof.report')}</button>
            </div>
          )}
        </div>
      </header>

      <div className="dm-thread__list" ref={listRef} onScroll={onScroll} aria-live="polite" aria-relevant="additions">
        {loadingOlder && <p className="dm-older"><span className="spinner spinner--sm" /> {tt('dm.loadingOlder')}</p>}
        {thread?.hasMore && !loadingOlder && <button type="button" className="dm-older" onClick={loadOlder}>{tt('dm.showOlder')}</button>}
        {!thread && !error && (
          <div className="dm-skel" aria-label={tt('common.loading')}>
            {[0, 1, 2, 3, 4].map((i) => <span key={i} className={`dm-shimmer dm-skel__b ${i % 2 ? 'is-mine' : ''}`} style={{ width: `${38 + ((i * 17) % 34)}%` }} />)}
          </div>
        )}
        {thread && !thread.hasMore && (
          <div className="dm-intro">
            <span className="dm-intro__av"><Avatar user={person} size={88} /></span>
            <h3>{person.name} <FounderBadge userId={person.id} short /></h3>
            <p>{[tn(person.department), tn(person.year)].filter(Boolean).join(' · ') || 'FSMVÜ'}</p>
            <Link to={`/profil/${personId}`} className="btn btn--outline btn--sm">{tt('dm.viewProfile')}</Link>
            {messages.length === 0 && (
              <div className="dm-intro__hello">
                <p>{tt('dm.introText')}</p>
                <div className="dm-intro__chips">
                  {[`${tt('dm.q1')} 👋`, `${tt('dm.q2')} 🙂`, `${tt('dm.q3')} 🚀`].map((t) => (
                    <button key={t} type="button" onClick={() => send(t, null)} disabled={!convId || isBlocked}>{t}</button>
                  ))}
                </div>
              </div>
            )}
            <p className="dm-intro__safe"><Icon name="shield" size={14} /> {tt('dm.safe')}</p>
          </div>
        )}

        {rows.map((r) => (r.type === 'day'
          ? <div key={r.key} className="dm-day"><span>{r.day}</span></div>
          : (
            <ChatMessage
              key={r.key}
              m={r.m}
              mine={r.m.senderId === user.id}
              person={person}
              pos={r.pos}
              replyMsg={r.m.replyTo ? byId.get(r.m.replyTo) : null}
              replyName={r.m.replyTo ? (byId.get(r.m.replyTo) ? replyName(byId.get(r.m.replyTo)) : tt('cm.reply')) : ''}
              myId={user.id}
              reactionMap={reactions[r.m.id]}
              extras={extras && !isBlocked}
              pickerOpen={picker === r.m.id}
              highlight={highlight === r.m.id}
              fresh={firstIds.current && !firstIds.current.has(r.m.id)}
              onTogglePicker={togglePicker}
              onReact={doReact}
              onReply={doReply}
              onMore={openMore}
              onJump={jump}
              onOpenImage={openImage}
              onRetry={retry}
              onLongPress={longPress}
            />
          )))}

        {lastMineRead?.readAt && messages[messages.length - 1]?.id === lastMineRead.id && (
          <p className="dm-seen">{tt('dm.seen')}</p>
        )}
        {peerTyping && (
          <div className="dm-row dm-row--single dm-typing-row" aria-label={tt('dm.isTyping', { ad: person.name })}>
            <span className="dm-row__av"><Avatar user={person} size={28} /></span>
            <div className="dm-bubble dm-typing"><i /><i /><i /></div>
          </div>
        )}
      </div>

      {(!atBottom || newCount > 0) && thread && (
        <button type="button" className="dm-jump" onClick={toBottom} aria-label="En alta git">
          <Icon name="chevronDown" size={20} />
          {newCount > 0 && <b>{newCount > 9 ? '9+' : newCount}</b>}
        </button>
      )}

      {(error || toast) && <p className={`dm-toast ${error ? 'is-error' : ''}`} role="status">{error || toast}</p>}

      {dragging && (
        <div className="dm-drop" aria-hidden="true">
          <Icon name="imagePlus" size={40} />
          <strong>{tt('dm.dropTitle')}</strong>
          <small>{tt('dm.dropHint')}</small>
        </div>
      )}

      {isBlocked ? (
        <div className="dm-blocked">
          <Icon name="ban" size={18} /> {tt('dm.youBlocked')}
          <button type="button" className="btn btn--outline btn--sm" onClick={unblock}>{tt('prof.unblock')}</button>
        </div>
      ) : (
        <ChatComposer
          ref={composerRef}
          convId={convId}
          disabled={!convId}
          replyTo={replyTo}
          replyLabel={replyTo ? (replyTo.senderId === user.id ? tt('dm.replyOwn') : tt('dm.replyTo', { ad: person.name?.split(' ')[0] || '' })) : ''}
          onCancelReply={() => setReplyTo(null)}
          onSend={send}
          onError={(t) => flash(t)}
        />
      )}

      <Lightbox src={lightbox?.src} name={lightbox?.name} onClose={() => setLightbox(null)} />
      <ReportDialog open={reportOpen} name={person.name} onClose={() => setReportOpen(false)} onSubmit={async (reason) => { await reportTarget('user', personId, reason); flash(tt('dm.reportSent')); }} />
      <MoreMenu state={more} onClose={() => setMore(null)} onCopy={doCopy} onUnsend={askUnsend} onReply={doReply} />
      <ActionSheet
        m={sheet}
        mine={sheet?.senderId === user.id}
        myReaction={sheet ? reactions[sheet.id]?.[user.id] : null}
        onClose={() => setSheet(null)}
        onReact={doReact}
        onReply={doReply}
        onCopy={doCopy}
        onUnsend={askUnsend}
      />
      <ConfirmDialog
        open={Boolean(confirm)}
        title={confirm?.kind === 'block' ? tt('prof.blockTitle', { ad: person.name }) : tt('dm.unsendTitle')}
        message={confirm?.kind === 'block'
          ? tt('dm.blockText')
          : tt('dm.unsendText')}
        confirmLabel={confirm?.kind === 'block' ? tt('prof.block') : tt('dm.unsend')}
        danger
        busy={busy}
        onConfirm={runConfirm}
        onCancel={() => setConfirm(null)}
      />
    </section>
  );
}
