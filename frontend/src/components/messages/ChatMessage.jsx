import { memo, useEffect, useRef, useState } from 'react';
import { supabase } from '../../lib/supabase';
import Avatar from '../common/Avatar';
import Icon from '../common/Icon';
import { QUICK_REACTIONS, emojiOnlyCount, hhmm, isAttachmentLabel, snippet, splitLinks } from './chatUtils';

import { t as tt } from '../../i18n';
const signedCache = new Map(); // yol -> { url, until }

/** Özel depodaki dosya için kısa ömürlü imzalı bağlantı (önbellekli). */
function useSignedUrl(path) {
  const [url, setUrl] = useState(() => {
    const c = path && signedCache.get(path);
    return c && c.until > Date.now() ? c.url : '';
  });
  useEffect(() => {
    if (!path || url) return undefined;
    let alive = true;
    supabase.storage.from('msgfiles').createSignedUrl(path, 3600).then(({ data }) => {
      if (!alive || !data?.signedUrl) return;
      signedCache.set(path, { url: data.signedUrl, until: Date.now() + 50 * 60 * 1000 });
      setUrl(data.signedUrl);
    }, () => {});
    return () => { alive = false; };
  }, [path, url]);
  return url;
}

function Attachment({ a, local, onOpenImage }) {
  const remote = useSignedUrl(local ? null : a.path);
  const url = local || remote;
  const isImg = a.type?.startsWith('image/');
  if (isImg) {
    return (
      <button type="button" className={`dm-photo ${url ? '' : 'is-loading'}`} onClick={() => url && onOpenImage(url, a.name)} aria-label={tt('dm.enlarge')}>
        {url ? <img src={url} alt={a.name || tt('dm.photo')} loading="lazy" decoding="async" /> : <span className="dm-shimmer dm-photo__skel" />}
      </button>
    );
  }
  return (
    <a className="dm-file" href={url || undefined} target="_blank" rel="noopener noreferrer" aria-disabled={!url}>
      <span className="dm-file__ico"><Icon name="file" size={20} /></span>
      <span className="dm-file__txt"><strong>{a.name || tt('dm.file')}</strong><small>{url ? tt('dm.pdfOpen') : tt('dm.preparing')}</small></span>
      <Icon name="download" size={17} />
    </a>
  );
}

function Status({ m }) {
  if (m.failed) return <Icon name="alertCircle" size={14} className="dm-tick is-failed" aria-label={tt('dm.failed')} />;
  if (m.pending) return <Icon name="clock" size={13} className="dm-tick is-pending" aria-label={tt('adm.fb.sending')} />;
  if (m.readAt) return <Icon name="checkCheck" size={15} className="dm-tick is-read" aria-label="Okundu" />;
  return <Icon name="check" size={15} className="dm-tick" aria-label={tt('dm.sent')} />;
}

/**
 * Tek mesaj: balon, yanıt alıntısı, ek, tepkiler, üzerine gelince araç çubuğu.
 * pos: 'single' | 'first' | 'mid' | 'last' (aynı kişiden art arda gelen mesaj grubu içindeki yeri)
 */
function ChatMessage({
  m, mine, person, pos, replyMsg, replyName, myId, reactionMap, extras, pickerOpen, highlight, fresh,
  onTogglePicker, onReact, onReply, onMore, onJump, onOpenImage, onRetry, onLongPress,
}) {
  const press = useRef(null);
  const deleted = Boolean(m.deletedAt);
  const big = !deleted && !m.attachment && emojiOnlyCount(m.body);
  const showText = !deleted && !isAttachmentLabel(m) && !big;
  const entries = Object.entries(reactionMap || {});
  const counts = entries.reduce((acc, [, e]) => { acc[e] = (acc[e] || 0) + 1; return acc; }, {});
  const myReaction = reactionMap?.[myId];
  const canAct = extras && !deleted && !m.pending && !m.failed;
  const showAvatar = !mine && (pos === 'last' || pos === 'single');

  // Dokunmatik: uzun bas → işlem menüsü
  const onTouchStart = () => {
    if (!canAct) return;
    press.current = setTimeout(() => { press.current = null; onLongPress?.(m); try { navigator.vibrate?.(12); } catch { /* yoksay */ } }, 450);
  };
  const cancelPress = () => { if (press.current) { clearTimeout(press.current); press.current = null; } };

  return (
    <div
      className={`dm-row ${mine ? 'is-mine' : ''} dm-row--${pos} ${highlight ? 'is-highlight' : ''} ${fresh ? 'is-fresh' : ''}`}
      data-mid={m.id}
    >
      {!mine && <span className="dm-row__av">{showAvatar ? <Avatar user={person} size={28} /> : null}</span>}
      <div className="dm-row__stack">
        {m.replyTo && (
          <button type="button" className="dm-quote" onClick={() => onJump(m.replyTo)}>
            <span className="dm-quote__who"><Icon name="replyCorner" size={12} /> {replyName}</span>
            <span className="dm-quote__txt">{replyMsg ? snippet(replyMsg) : tt('dm.prevMessage')}</span>
          </button>
        )}
        <div className="dm-row__line">
          <div
            className={`dm-bubble ${big ? 'is-emoji' : ''} ${deleted ? 'is-deleted' : ''} ${m.attachment && !showText ? 'is-media' : ''} ${m.failed ? 'is-failed' : ''}`}
            onDoubleClick={() => canAct && onReact(m.id, '❤️')}
            onTouchStart={onTouchStart}
            onTouchEnd={cancelPress}
            onTouchMove={cancelPress}
            onContextMenu={(e) => { if (window.matchMedia?.('(pointer: coarse)').matches) e.preventDefault(); }}
          >
            {deleted && <p className="dm-bubble__del"><Icon name="ban" size={14} /> {mine ? tt('dm.youUnsent') : tt('dm.wasUnsent')}</p>}
            {big ? <p className={`dm-big dm-big--${big}`} aria-label={m.body}>{m.body}</p> : null}
            {!deleted && m.attachment && <Attachment a={m.attachment} local={m.localFile} onOpenImage={onOpenImage} />}
            {showText && (
              <p className="dm-text">
                {splitLinks(m.body).map((part, i) => (part.t === 'url'
                  ? <a key={i} href={part.v} target="_blank" rel="noopener noreferrer nofollow">{part.v.replace(/^https?:\/\//, '').slice(0, 60)}</a>
                  : <span key={i}>{part.v}</span>))}
              </p>
            )}
            <span className="dm-meta">
              <time dateTime={m.createdAt}>{hhmm(m.createdAt)}</time>
              {mine && !deleted && <Status m={m} />}
            </span>
          </div>

          {(canAct || (mine && m.failed)) && (
            <div className="dm-tools" role="group" aria-label={tt('dm.actions')}>
              {canAct && (
                <button type="button" className={`dm-tool ${pickerOpen ? 'is-on' : ''}`} onClick={() => onTogglePicker(m.id)} aria-label="Tepki ver" aria-expanded={pickerOpen}>
                  <Icon name="smilePlus" size={17} />
                </button>
              )}
              {canAct && <button type="button" className="dm-tool" onClick={() => onReply(m)} aria-label={tt('cm.reply')}><Icon name="reply" size={17} /></button>}
              {canAct && <button type="button" className="dm-tool" onClick={(e) => onMore(m, e.currentTarget)} aria-label={tt('dm.more')}><Icon name="more" size={17} /></button>}
            </div>
          )}

          {pickerOpen && canAct && (
            <div className="dm-react-bar" role="menu" aria-label={tt('rx.pick')}>
              {QUICK_REACTIONS.map((e, i) => (
                <button key={e} type="button" role="menuitem" className={myReaction === e ? 'is-mine' : ''} style={{ '--i': i }}
                  onClick={() => onReact(m.id, e)} aria-label={`${e} tepkisi`}>{e}</button>
              ))}
            </div>
          )}
        </div>

        {entries.length > 0 && (
          <button type="button" className={`dm-reactions ${myReaction ? 'has-mine' : ''}`} onClick={() => canAct && onTogglePicker(m.id)}
            aria-label={`Tepkiler: ${Object.entries(counts).map(([e, n]) => `${e} ${n}`).join(', ')}`}>
            {Object.keys(counts).slice(0, 3).map((e) => <span key={e}>{e}</span>)}
            {entries.length > 1 && <b>{entries.length}</b>}
          </button>
        )}
        {m.failed && (
          <button type="button" className="dm-retry" onClick={() => onRetry(m)}>
            <Icon name="refresh" size={13} /> {tt('dm.retry')}
          </button>
        )}
      </div>
    </div>
  );
}

export default memo(ChatMessage);
