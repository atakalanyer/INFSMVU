import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import { Link, useNavigate } from 'react-router-dom';
import { useAuth } from '../../context/AuthContext';
import { useStories } from '../../context/StoriesContext';
import { useMessages } from '../../context/MessagesContext';
import { inappropriateMsg, isInappropriate } from '../../utils/contentFilter';
import Avatar from '../common/Avatar';
import FounderBadge from '../common/FounderBadge';
import Icon from '../common/Icon';
import { pauseClip, playClip, stopClip, useClipPlaying } from '../../utils/audioBus';
import { timeAgo } from '../../utils/format';

/** Kısa süre: "22sn", "5dk", "3sa", "2g" (Instagram gibi; dile göre). */
function shortAgo(iso) {
  const sec = Math.max(0, Math.floor((Date.now() - new Date(iso).getTime()) / 1000));
  if (!Number.isFinite(sec)) return '';
  if (sec < 60) return tt('sv.ago.s', { n: Math.max(1, sec) });
  if (sec < 3600) return tt('sv.ago.m', { n: Math.floor(sec / 60) });
  if (sec < 86400) return tt('sv.ago.h', { n: Math.floor(sec / 3600) });
  return tt('sv.ago.d', { n: Math.floor(sec / 86400) });
}
import StoryOverlayLayer from './StoryOverlayLayer';
import { filterCss } from './storyFx';
import HighlightModal from './HighlightModal';
import { blockFeedMusic } from '../../utils/feedSound';

import { t as tt, tc } from '../../i18n';
import { lockScroll } from '../../utils/scrollLock';
import '../../styles/story-stickers.css';
import '../../styles/story-viewer.css';
const IMAGE_MS = 10000;
const BOOM_MS = 7000; // Boomerang: döngülü video, süre sayaçla
const INTERACTIVE = ['poll', 'slider'];

/** Görüntüleyenler listesinde kişinin anket/kaydırıcı yanıtı. */
function voteLabel(o, choice) {
  if (!o) return '';
  if (o.k === 'poll') return choice === 0 ? o.a : o.b;
  if (o.k === 'slider') return `${o.e} ${tt('st.pct', { n: choice })}`;
  return '';
}

function Viewers({ story, onClose }) {
  const { fetchViewers, fetchVotes } = useStories();
  const { getUser } = useAuth();
  const [rows, setRows] = useState(null);
  const [votes, setVotes] = useState({});
  const [err, setErr] = useState('');
  const hasVotes = story.overlays.some((o) => INTERACTIVE.includes(o.k));
  useEffect(() => {
    let live = true;
    fetchViewers(story.id).then((r) => live && setRows(r)).catch((e) => live && setErr(e.message));
    if (hasVotes) {
      fetchVotes(story.id).then((list) => {
        if (!live) return;
        const by = {};
        list.forEach((v) => { (by[v.voter_id] = by[v.voter_id] || []).push(v); });
        setVotes(by);
      });
    }
    return () => { live = false; };
  }, [story.id, fetchViewers, fetchVotes, hasVotes]);
  return (
    <div className="sv__sheet" onClick={(e) => e.stopPropagation()} onPointerDown={(e) => e.stopPropagation()}>
      <div className="sv__sheethead">
        <strong>{tt('sv.viewers')}{rows ? ` (${rows.length})` : ''}</strong>
        <button type="button" onClick={onClose} aria-label={tt('common.close')}><Icon name="x" size={18} /></button>
      </div>
      {err && <p className="field__error">{err}</p>}
      {!rows && !err && <p className="muted">{tt('common.loading')}</p>}
      {rows && rows.length === 0 && <p className="muted">{tt('sv.noViews')}</p>}
      <ul>
        {(rows || []).map((r) => {
          const u = getUser(r.viewer_id);
          return (
            <li key={r.viewer_id}>
              <Link to={`/profil/${r.viewer_id}`} onClick={onClose}>
                <Avatar user={u} size={36} /><span>{u?.name}</span>
                {(votes[r.viewer_id] || []).map((v) => <em key={v.idx} className="sv__vote">{voteLabel(story.overlays.find((o) => o.idx === v.idx), v.choice)}</em>)}
                <small>{timeAgo(r.viewed_at)}</small>
              </Link>
            </li>
          );
        })}
      </ul>
    </div>
  );
}

/** Tam ekran hikâye izleyici (Instagram gibi): ilerleme çubukları, dokunarak ileri/geri, basılı tutunca durdurma. */
export default function StoryViewer({ viewer, onClose }) {
  const { user, getUser } = useAuth();
  const { groups: liveGroups, markSeen, deleteStory, bumpHighlights, fetchPollResults, votePoll } = useStories();
  // Öne çıkan izlenirken kendi listesini kullanır
  const custom = viewer.custom || null;
  const groups = useMemo(() => (custom ? [{ authorId: custom.key, items: custom.items }] : liveGroups), [custom, liveGroups]);
  const navigate = useNavigate();
  const { openWith, sendMessage } = useMessages();
  const [reply, setReply] = useState('');
  const [sent, setSent] = useState('');
  const [sending, setSending] = useState(false);
  const { order } = viewer;
  const [gi, setGi] = useState(Math.max(0, order.indexOf(viewer.start)));
  const [si, setSi] = useState(0);
  const [p, setP] = useState(0);
  const [hold, setHold] = useState(false);
  const [manual, setManual] = useState(false);
  const [sheet, setSheet] = useState(false);
  const [muted, setMuted] = useState(false);
  const [confirmDel, setConfirmDel] = useState(false);
  const [err, setErr] = useState('');
  const [hlOpen, setHlOpen] = useState(false);
  const [results, setResults] = useState({});
  const [ask, setAsk] = useState(null); // yanıtlanan soru çıkartması
  const [answer, setAnswer] = useState('');
  const [touching, setTouching] = useState(false);
  const [menu, setMenu] = useState(false);
  const [replyFocus, setReplyFocus] = useState(false);
  const [likes, setLikes] = useState(() => new Set()); // bu oturumda kalp verilen hikâyeler (görsel)
  const [pop, setPop] = useState(false);
  const rootRef = useRef(null);
  const vref = useRef(null);
  const down = useRef(null);
  const holdTimer = useRef(null);
  const startedAt = useRef(0);
  const doneP = useRef(0);

  const group = groups.find((g) => g.authorId === order[gi]);
  const items = group?.items || [];
  const story = items[Math.min(si, items.length - 1)];
  const mine = story?.authorId === user?.id;
  const paused = hold || sheet || manual || hlOpen || Boolean(ask) || touching || menu || confirmDel;
  const timed = story && (story.type === 'image' || story.boom);
  const crop = story?.overlays.find((o) => o.k === 'crop');
  const musicPlaying = useClipPlaying('story');

  const close = useCallback(() => { stopClip('story'); onClose(); }, [onClose]);

  const nextGroup = useCallback(() => {
    for (let k = gi + 1; k < order.length; k += 1) {
      if (groups.some((g) => g.authorId === order[k])) { setGi(k); setSi(0); return; }
    }
    close();
  }, [gi, order, groups, close]);
  const prevGroup = useCallback(() => {
    for (let k = gi - 1; k >= 0; k -= 1) {
      if (groups.some((g) => g.authorId === order[k])) { setGi(k); setSi(0); return; }
    }
    setSi(0);
  }, [gi, order, groups]);
  const next = useCallback(() => { if (si < items.length - 1) setSi(si + 1); else nextGroup(); }, [si, items.length, nextGroup]);
  const prev = useCallback(() => { if (si > 0) setSi(si - 1); else prevGroup(); }, [si, prevGroup]);

  // Grup silinip boşaldıysa sonrakine geç
  useEffect(() => { if (!group) nextGroup(); }, [group, nextGroup]);

  // Yeni hikâyeye geçince: sıfırla, izlendi işaretle, müziği başlat
  useEffect(() => {
    if (!story) return undefined;
    setP(0); doneP.current = 0; startedAt.current = 0; setManual(false); setConfirmDel(false); setSheet(false); setErr('');
    setResults({}); setAsk(null); setAnswer(''); setTouching(false); setMenu(false);
    if (!custom) markSeen(story);
    if (story.overlays.some((o) => INTERACTIVE.includes(o.k))) {
      const sid = story.id;
      fetchPollResults(sid).then((r) => { if (storyIdRef.current === sid) setResults(r); });
    }
    if (story.music) playClip(story.music.preview, 'story', { loop: true, muted, start: story.music.start });
    else stopClip('story');
    return undefined;
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [story?.id]);
  useEffect(() => () => stopClip('story'), []);
  // Hikâye açıkken akıştaki şarkılar susar
  useEffect(() => { blockFeedMusic(true); return () => blockFeedMusic(false); }, []);
  useEffect(() => { if (story?.music) { if (muted) pauseClip('story'); else playClip(story.music.preview, 'story', { loop: true, start: story.music.start }); } }, [muted]); // eslint-disable-line react-hooks/exhaustive-deps

  // Duraklatınca müzik/video da dursun
  useEffect(() => {
    const v = vref.current;
    if (paused) { v?.pause(); if (story?.music) pauseClip('story'); }
    else { v?.play?.().catch(() => {}); if (story?.music && !muted) playClip(story.music.preview, 'story', { loop: true, start: story.music.start }); }
  }, [paused]); // eslint-disable-line react-hooks/exhaustive-deps

  // Fotoğraf ve Boomerang süresi sayaçla (normal video kendi süresini kullanır)
  useEffect(() => {
    if (!story || !timed || paused) return undefined;
    let raf;
    startedAt.current = performance.now();
    const base = doneP.current;
    const total = story.boom ? BOOM_MS : IMAGE_MS;
    const tick = (t) => {
      const v = Math.min(1, base + (t - startedAt.current) / total);
      doneP.current = v; setP(v);
      if (v >= 1) next(); else raf = requestAnimationFrame(tick);
    };
    raf = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(raf);
  }, [story?.id, paused, next]); // eslint-disable-line react-hooks/exhaustive-deps

  // Klavye açılınca (iOS) yanıt kutusu klavyenin üstünde kalsın
  useEffect(() => {
    const vv = window.visualViewport;
    const el = rootRef.current;
    if (!vv || !el) return undefined;
    const upd = () => el.style.setProperty('--kb', `${Math.round(Math.max(0, window.innerHeight - vv.height - vv.offsetTop))}px`);
    upd();
    vv.addEventListener('resize', upd); vv.addEventListener('scroll', upd);
    return () => { vv.removeEventListener('resize', upd); vv.removeEventListener('scroll', upd); };
  }, [Boolean(story)]); // eslint-disable-line react-hooks/exhaustive-deps
  const menuRef = useRef(false);
  menuRef.current = menu;

  // Klavye
  useEffect(() => {
    const onKey = (e) => {
      // Yanıt kutusuna yazarken boşluk ve ok tuşları hikâyeyi değil, yazıyı etkilesin
      const tag = (e.target?.tagName || '').toLowerCase();
      const typing = tag === 'input' || tag === 'textarea' || e.target?.isContentEditable;
      if (typing) { if (e.key === 'Escape') e.target.blur?.(); return; }
      if (e.key === 'Escape') { if (menuRef.current) setMenu(false); else close(); }
      else if (e.key === 'ArrowRight') next();
      else if (e.key === 'ArrowLeft') prev();
      else if (e.key === ' ') { e.preventDefault(); setManual((m) => !m); }
    };
    document.addEventListener('keydown', onKey);
    const unlockScroll = lockScroll();
    return () => { document.removeEventListener('keydown', onKey); unlockScroll(); };
  }, [close, next, prev]);

  const onDown = (e) => {
    const d = { x: e.clientX, t: Date.now(), held: false };
    down.current = d;
    clearTimeout(holdTimer.current);
    // Parmak/fare nerede kalkarsa kalksın (çıkartma pointerup'ı yutsa da) basılı tutma bitsin; takılı kalmasın
    const end = () => {
      window.removeEventListener('pointerup', end, true);
      window.removeEventListener('pointercancel', end, true);
      clearTimeout(holdTimer.current);
      setTimeout(() => { if (down.current === d) { down.current = null; setHold(false); } }, 0);
    };
    window.addEventListener('pointerup', end, true);
    window.addEventListener('pointercancel', end, true);
    holdTimer.current = setTimeout(() => { if (down.current) { down.current.held = true; setHold(true); } }, 220);
  };
  const onUp = (e) => {
    clearTimeout(holdTimer.current);
    const d = down.current;
    down.current = null;
    if (!d) return;
    if (d.held) { setHold(false); return; }
    const rect = e.currentTarget.getBoundingClientRect();
    const rel = (e.clientX - rect.left) / rect.width;
    if (rel < 0.3) prev(); else next();
  };
  // Basılı tutma iptal olursa (pointercancel/touchcancel, parmak dışarı, sekme değişimi) durum sıfırlanır
  const onCancel = () => { clearTimeout(holdTimer.current); setHold(false); down.current = null; };
  useEffect(() => {
    if (!hold) return undefined;
    const reset = () => { clearTimeout(holdTimer.current); setHold(false); down.current = null; };
    window.addEventListener('blur', reset);
    window.addEventListener('touchcancel', reset);
    document.addEventListener('visibilitychange', reset);
    return () => { window.removeEventListener('blur', reset); window.removeEventListener('touchcancel', reset); document.removeEventListener('visibilitychange', reset); };
  }, [hold]);

  const author = useMemo(() => (story ? getUser(story.authorId) : null), [story, getUser]);
  const storyIdRef = useRef(null);
  storyIdRef.current = story?.id;
  if (!story) return null;

  const live = new Date(story.expiresAt).getTime() > Date.now();
  const onVote = async (o, choice) => {
    const sid = story.id;
    setErr('');
    // Hemen göster (iyimser), sonra sunucudan gerçek yüzdeleri al
    setResults((r) => ({ ...r, [o.idx]: { ...(r[o.idx] || {}), my: choice, ...(o.k === 'slider' && r[o.idx]?.avg == null ? { avg: choice } : {}), ...(o.k === 'poll' && !r[o.idx] ? { p0: choice === 0 ? 100 : 0, p1: choice === 1 ? 100 : 0 } : {}) } }));
    try {
      await votePoll(sid, o.idx, choice);
      const r = await fetchPollResults(sid);
      if (storyIdRef.current === sid && Object.keys(r).length) setResults(r);
    } catch (e) {
      if (storyIdRef.current === sid) { setResults((r) => { const n = { ...r }; delete n[o.idx]; return n; }); setErr(e.message || tt('sv.voteFailed')); }
    }
  };
  const ctx = {
    results,
    mine,
    onVote: !mine && live ? onVote : null,
    onAsk: !mine ? (o) => { setAsk(o); setAnswer(''); setErr(''); } : null,
  };
  const sendAnswer = async () => {
    const a = answer.trim();
    if (!a || sending || !ask) return;
    if (isInappropriate(a)) { setErr(inappropriateMsg()); return; }
    setSending(true); setErr('');
    try {
      const conv = await openWith(story.authorId);
      await sendMessage(conv, `❓ ${ask.q}\n💬 ${a}`);
      setAsk(null); setAnswer(''); setSent(tt('sv.askSent'));
      setTimeout(() => setSent(''), 2500);
    } catch (e) { setErr(e.message || tt('dm.failed')); }
    setSending(false);
  };

  const sendReply = async (text) => {
    const t = text.trim();
    if (!t || sending) return;
    if (isInappropriate(t)) { setErr(inappropriateMsg()); return; }
    setSending(true); setErr('');
    try {
      const conv = await openWith(story.authorId);
      await sendMessage(conv, `📖 ${tt('sv.replyPrefix')}: ${t}`);
      setReply(''); setSent(tt('sv.sent'));
      setTimeout(() => setSent(''), 2500);
    } catch (e) { setErr(e.message || tt('dm.failed')); }
    setSending(false);
  };
  const remove = async () => {
    if (!confirmDel) { setConfirmDel(true); return; }
    try { await deleteStory(story); setConfirmDel(false); } catch (e) { setErr(e.message); }
  };

  const firstName = author?.name?.split(' ')[0] || '';
  const label = custom ? custom.title : mine ? tt('sv.mine') : author?.name;
  const hasSound = Boolean(story.music) || (story.type === 'video' && !story.boom);
  const liked = likes.has(story.id);
  const like = () => {
    if (liked || sending) return;
    setLikes((l) => new Set(l).add(story.id));
    setPop(true); setTimeout(() => setPop(false), 450);
    sendReply('❤️'); // mevcut hızlı tepki (mesaj olarak gider)
  };
  const toggleMute = () => setMuted((m) => { const n = !m; if (vref.current) vref.current.muted = n; return n; });

  // Masaüstü yan kartları: önceki/sonraki kişi (yalnız zaten yüklü veri: avatar + ad + süre; yeni istek yok)
  const sideAt = (dir) => {
    if (custom) return null;
    for (let k = gi + dir; k >= 0 && k < order.length; k += dir) {
      const g = groups.find((x) => x.authorId === order[k]);
      if (g) return { k, g, u: getUser(g.authorId) };
    }
    return null;
  };
  const prevSide = sideAt(-1);
  const nextSide = sideAt(1);
  const goGroup = (k) => { setGi(k); setSi(0); };
  // Düz fonksiyon (bileşen DEĞİL): render içinde tanımlı bileşen her ilerleme karesinde yeni tip olur → avatar
  // yeniden takılır, görsel tekrar yüklenir ve beyaz daire yanıp söner. Sabit key ile aynı DOM korunur.
  const side = (sd, dir) => sd && (
    <button key={`peer-${dir}`} type="button" className={`sv__peer sv__peer--${dir}`} onClick={() => goGroup(sd.k)} aria-label={tt(dir === 'prev' ? 'sv.prevUser' : 'sv.nextUser', { ad: sd.u?.name || '' })}>
      {sd.u?.avatar && <span className="sv__peerbg" style={{ backgroundImage: `url("${sd.u.avatar}")` }} aria-hidden="true" />}
      <span className="sv__peerin">
        <span className={`sv__peerring ${sd.g.unseen ? 'is-live' : ''}`}><Avatar user={sd.u} size={64} eager /></span>
        <strong>{sd.g.mine ? tt('sv.mine') : sd.u?.name}</strong>
        <small>{shortAgo(sd.g.items[sd.g.items.length - 1]?.createdAt)}</small>
      </span>
    </button>
  );

  return createPortal(
    <div ref={rootRef} className={`sv sv--ig${hold && !replyFocus ? ' is-holding' : ''}`} role="dialog" aria-modal="true" aria-label={tt('sv.aria', { ad: label || '' })}>
      {side(prevSide, 'prev')}
      {side(nextSide, 'next')}
      {prevSide && <button type="button" className="sv__nav sv__nav--prev" onClick={() => goGroup(prevSide.k)} aria-label={tt('sv.prevUser', { ad: prevSide.u?.name || '' })}><Icon name="chevronLeft" size={22} /></button>}
      {nextSide && <button type="button" className="sv__nav sv__nav--next" onClick={() => goGroup(nextSide.k)} aria-label={tt('sv.nextUser', { ad: nextSide.u?.name || '' })}><Icon name="chevronRight" size={22} /></button>}
      <button type="button" className="sv__xpage" onClick={close} aria-label={tt('common.close')}><Icon name="x" size={26} /></button>

      <div className="sv__frame">
        <div className="sv__stage" onPointerDown={onDown} onPointerUp={onUp} onPointerCancel={onCancel} onPointerLeave={onCancel} onContextMenu={(e) => e.preventDefault()} onDragStart={(e) => e.preventDefault()}>
          <div className="sv__sbg" style={{ backgroundImage: `url("${story.type === 'video' ? story.poster || '' : story.src}")` }} aria-hidden="true" />
          <div className="sv__canvas">
            <div className="sv__mbg" style={{ backgroundImage: `url("${story.type === 'video' ? story.poster || '' : story.src}")` }} aria-hidden="true" />
            {story.type === 'video' ? (
              <video
                key={story.id}
                ref={vref}
                src={story.src}
                poster={story.poster || undefined}
                playsInline
                autoPlay
                loop={story.boom}
                style={{ filter: filterCss(story.filter), ...(crop ? { objectFit: crop.fit, transform: `translate(${crop.cx}%, ${crop.cy}%) rotate(${crop.r || 0}deg) scale(${crop.z})` } : {}) }}
                muted={muted || Boolean(story.music) || story.boom}
                onTimeUpdate={story.boom ? undefined : (e) => { const v = e.currentTarget; if (v.duration && Number.isFinite(v.duration)) { const x = v.currentTime / v.duration; doneP.current = x; setP(x); } }}
                onEnded={story.boom ? undefined : next}
                onError={next}
              />
            ) : (
              <img key={story.id} src={story.src} alt={tt('sv.photo')} draggable={false} style={{ filter: filterCss(story.filter) }} />
            )}
            <div className="sv__ol" onPointerDownCapture={(e) => { if (e.target.closest?.('.so--stk')) setTouching(true); }} onPointerUpCapture={() => setTouching(false)} onPointerCancelCapture={() => setTouching(false)}>
              <StoryOverlayLayer items={story.overlays} onNavigate={close} ctx={ctx} author={author?.name || ''} />
            </div>
          </div>
          {story.caption && <p className="sv__caption">{story.caption}</p>}
        </div>

        <div className="sv__shade sv__shade--top" aria-hidden="true" />
        <div className="sv__shade sv__shade--bot" aria-hidden="true" />

        {/* Üst: ilerleme çubukları + başlık satırı */}
        <div className="sv__top" onPointerDown={(e) => e.stopPropagation()}>
          <div className="sv__bars" aria-hidden="true">
            {items.map((s, i) => (
              <span key={s.id} className="sv__bar"><i style={{ width: `${(i < si ? 1 : i === si ? p : 0) * 100}%` }} /></span>
            ))}
          </div>
          <div className="sv__head">
            <Link to={`/profil/${story.authorId}`} onClick={close} className="sv__who">
              <Avatar user={author} size={34} />
              <span className="sv__meta">
                <span className="sv__line">
                  <span className="sv__name">{label}</span>
                  {!mine && !custom && <FounderBadge userId={story.authorId} compact />}
                  <small className="sv__ago">{shortAgo(story.createdAt)}</small>
                </span>
                {story.music && (
                  <span className={`sv__song ${musicPlaying ? 'is-playing' : ''}`}>
                    <span className="mchip__eq" aria-hidden="true"><i /><i /><i /><i /></span>
                    <span>{story.music.title}{story.music.artist ? ` · ${story.music.artist}` : ''}</span>
                  </span>
                )}
              </span>
            </Link>
            <span className="sv__tools">
              {hasSound && (
                <button type="button" className="sv__mute" onClick={toggleMute} aria-label={muted ? tt('vp.unmute') : tt('vp.mute')} aria-pressed={muted}>
                  <Icon name={muted ? 'volumeOff' : 'volume'} size={20} />
                </button>
              )}
              <button type="button" className="sv__pause" onClick={() => setManual((m) => !m)} aria-label={manual ? tt('sv.resume') : tt('music.pause')} aria-pressed={manual}><Icon name={manual ? 'play' : 'pause'} size={20} filled /></button>
              <button type="button" className="sv__more" onClick={() => setMenu((m) => !m)} aria-label={tt('sv.more')} aria-expanded={menu} aria-haspopup="menu"><Icon name="more" size={22} /></button>
              <button type="button" className="sv__x" onClick={close} aria-label={tt('common.close')}><Icon name="x" size={24} /></button>
            </span>
          </div>
        </div>

        {/* Üç nokta menüsü: mevcut seçenekler */}
        {menu && (
          <div className="sv__menuwrap" onPointerDown={(e) => { e.stopPropagation(); if (e.target === e.currentTarget) setMenu(false); }}>
            <div className="sv__menu" role="menu" aria-label={tt('sv.more')}>
              {mine ? (
                <>
                  {!custom && <button type="button" role="menuitem" onClick={() => { setMenu(false); setSheet(true); }}><Icon name="eye" size={18} /> {tt('sv.viewers')}</button>}
                  <button type="button" role="menuitem" onClick={() => { setMenu(false); setHlOpen(true); }}><Icon name="star" size={18} /> {tt('sv.highlight')}</button>
                  {!custom && <button type="button" role="menuitem" className="is-danger" onClick={() => { setMenu(false); setConfirmDel(true); }}><Icon name="trash" size={18} /> {tt('sv.delAria')}</button>}
                </>
              ) : (
                <>
                  <button type="button" role="menuitem" onClick={() => { close(); navigate(`/mesajlar/${story.authorId}`); }}><Icon name="messages" size={18} /> {tt('sv.openChat')}</button>
                  <button type="button" role="menuitem" onClick={() => { close(); navigate(`/profil/${story.authorId}`); }}><Icon name="user" size={18} /> {tt('sv.openProfile')}</button>
                </>
              )}
              <button type="button" role="menuitem" onClick={() => setMenu(false)}>{tt('common.cancel')}</button>
            </div>
          </div>
        )}

        {/* Alt: yanıt kutusu + kalp + gönder (kendi hikâyende: görüntüleyenler + menü) */}
        <div className="sv__foot" onPointerDown={(e) => e.stopPropagation()}>
          {err && <p className="sv__err" role="alert">{err}</p>}
          {sent && <p className="sv__sent" role="status">{sent}</p>}
          {mine ? (
            confirmDel ? (
              <div className="sv__confirm" role="alertdialog" aria-label={tt('sv.delAria')}>
                <span>{tt('sv.confirmDel')}</span>
                <button type="button" className="is-danger" onClick={remove}>{tt('common.delete')}</button>
                <button type="button" onClick={() => setConfirmDel(false)}>{tt('common.cancel')}</button>
              </div>
            ) : (
              <div className="sv__mine">
                {!custom ? (
                  <button type="button" className="sv__views" onClick={() => setSheet(true)} aria-label={tc('sv.views', story.views)}>
                    <Icon name="eye" size={20} /><span>{tt('sv.viewers')}</span><b>{story.views}</b>
                  </button>
                ) : <span />}
                <button type="button" className="sv__icon" onClick={() => setMenu(true)} aria-label={tt('sv.more')}><Icon name="more" size={22} /></button>
              </div>
            )
          ) : (
            <>
              {replyFocus && (
                <div className="sv__react" role="group" aria-label={tt('sv.quick')}>
                  {['❤️', '🔥', '😂', '😮', '👏'].map((e) => (
                    <button key={e} type="button" onPointerDown={(ev) => ev.preventDefault()} onClick={() => sendReply(e)} disabled={sending} aria-label={tt('sv.sendEmoji', { x: e })}>{e}</button>
                  ))}
                </div>
              )}
              <form className="sv__reply" onSubmit={(e) => { e.preventDefault(); sendReply(reply); }} onFocusCapture={() => { setHold(true); setReplyFocus(true); }} onBlurCapture={() => { setHold(false); setReplyFocus(false); }}>
                <input type="text" value={reply} onChange={(e) => setReply(e.target.value)} maxLength={300} placeholder={tt('sv.replyPh', { ad: firstName })} aria-label={tt('sv.replyAria')} />
                {!reply.trim() && (
                  <button type="button" className={`sv__icon sv__heart ${liked ? 'is-on' : ''} ${pop ? 'is-pop' : ''}`} onClick={like} aria-label={liked ? tt('sv.liked') : tt('sv.like')} aria-pressed={liked}>
                    <Icon name="heart" size={24} filled={liked} />
                  </button>
                )}
                <button type="submit" className={`sv__icon sv__send ${reply.trim() ? 'is-on' : ''}`} disabled={!reply.trim() || sending} aria-label={tt('common.send')}>
                  {sending ? <span className="spinner" /> : <Icon name="sendUp" size={22} />}
                </button>
              </form>
            </>
          )}
        </div>
        {sheet && <Viewers story={story} onClose={() => setSheet(false)} />}
        {ask && (
          <form className="sv__sheet sv__ask" onSubmit={(e) => { e.preventDefault(); sendAnswer(); }} onClick={(e) => e.stopPropagation()} onPointerDown={(e) => e.stopPropagation()}>
            <div className="sv__sheethead">
              <strong>{ask.q}</strong>
              <button type="button" onClick={() => setAsk(null)} aria-label={tt('common.close')}><Icon name="x" size={18} /></button>
            </div>
            <textarea value={answer} onChange={(e) => setAnswer(e.target.value)} maxLength={300} rows={3} autoFocus placeholder={tt('sv.askPh')} aria-label={tt('sv.askAria')} />
            {err && <p className="field__error">{err}</p>}
            <p className="muted sv__askhint">{tt('sv.askHint', { ad: firstName })}</p>
            <button type="submit" className="btn btn--primary" disabled={!answer.trim() || sending}>{sending ? <span className="spinner" /> : <Icon name="send" size={16} />} {tt('common.send')}</button>
          </form>
        )}
        {mine && <HighlightModal open={hlOpen} onClose={() => setHlOpen(false)} mode="pick" storyId={story.id} ownerId={user.id} onSaved={bumpHighlights} />}
      </div>
    </div>,
    document.body
  );
}
