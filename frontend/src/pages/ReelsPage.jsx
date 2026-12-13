import { useCallback, useEffect, useRef, useState } from 'react';
import { Link, useNavigate, useSearchParams } from 'react-router-dom';
import { useAuth } from '../context/AuthContext';
import { useSocial } from '../context/SocialContext';
import { blockFeedMusic } from '../utils/feedSound';
import { timeAgo } from '../utils/format';
import Avatar from '../components/common/Avatar';
import Icon from '../components/common/Icon';
import ShareDialog from '../components/common/ShareDialog';

import { t as tt } from '../i18n';
const SOUND_KEY = 'videolar:ses';
const readSound = () => { try { return localStorage.getItem(SOUND_KEY) !== 'kapali'; } catch { return true; } };

/** Tek kısa video: ekranda %70 görünürse oynar, çıkınca durur. */
function Reel({ post, muted, onMute, onShare }) {
  const { getUser } = useAuth();
  const { myReaction, react } = useSocial();
  const navigate = useNavigate();
  const wrap = useRef(null);
  const vref = useRef(null);
  const lastTap = useRef(0);
  const tapT = useRef(null);
  const [paused, setPaused] = useState(false);
  const [prog, setProg] = useState(0);
  const [burst, setBurst] = useState(false);
  const [contain, setContain] = useState(false);
  const author = getUser(post.ownerId);
  const liked = Boolean(myReaction(post.id));

  useEffect(() => {
    const el = wrap.current; const v = vref.current;
    if (!el || !v) return undefined;
    const io = new IntersectionObserver(([e]) => {
      if (e.intersectionRatio >= 0.7) {
        v.muted = muted;
        v.play().catch(() => { v.muted = true; onMute(true, true); v.play().catch(() => setPaused(true)); });
        setPaused(false);
      } else { v.pause(); }
    }, { threshold: [0, 0.7, 1] });
    io.observe(el);
    return () => { io.disconnect(); clearTimeout(tapT.current); };
  }, []); // eslint-disable-line react-hooks/exhaustive-deps
  useEffect(() => { if (vref.current) vref.current.muted = muted; }, [muted]);

  const tap = () => {
    const now = Date.now();
    if (now - lastTap.current < 280) {
      lastTap.current = 0; clearTimeout(tapT.current);
      if (!liked) react(post.id, 'like');
      setBurst(true); setTimeout(() => setBurst(false), 700);
      return;
    }
    lastTap.current = now;
    clearTimeout(tapT.current);
    tapT.current = setTimeout(() => {
      const v = vref.current;
      if (!v) return;
      if (v.paused) { v.play().catch(() => {}); setPaused(false); } else { v.pause(); setPaused(true); }
    }, 290);
  };

  return (
    <section className="reel" ref={wrap} aria-label={`${author.name} videosu`}>
      <div className="reel__frame">
        <video
          ref={vref}
          className={`reel__video ${contain ? 'is-contain' : ''}`}
          src={post.video}
          poster={post.poster || undefined}
          loop
          playsInline
          muted={muted}
          preload="metadata"
          onLoadedMetadata={(e) => { const { videoWidth: w, videoHeight: h } = e.currentTarget; if (w && h) setContain(w / h > 0.8); }}
          onTimeUpdate={(e) => { const v = e.currentTarget; if (v.duration) setProg(v.currentTime / v.duration); }}
        />
        <span className="reel__shade" aria-hidden="true" />
        <button type="button" className="reel__tap" onClick={tap} aria-label={paused ? tt('music.play') : tt('rl.pauseHint')} />
        {paused && <span className="reel__paused" aria-hidden="true"><Icon name="play" size={30} filled /></span>}
        {burst && <span className="post-card__burst" aria-hidden="true"><Icon name="heart" size={96} filled /></span>}

        <div className="reel__info">
          <Link to={`/profil/${author.id}`} className="reel__who"><Avatar user={author} size={34} /> {author.name} <small style={{ fontWeight: 500, opacity: .8 }}>· {timeAgo(post.createdAt)}</small></Link>
          {post.body && <p className="reel__caption">{post.body}</p>}
        </div>
        <div className="reel__side">
          <button type="button" className={`reel__btn ${liked ? 'is-on' : ''}`} onClick={() => react(post.id, myReaction(post.id) || 'like')} aria-pressed={liked} aria-label={liked ? tt('pc.unlike') : tt('rx.like')}>
            <span><Icon name="heart" size={24} filled={liked} /></span>{post.hideLikes ? '' : post.likes}
          </button>
          <button type="button" className="reel__btn" onClick={() => navigate(`/gonderi/${post.id}`)} aria-label={tt('pc.comments')}>
            <span><Icon name="comment" size={24} /></span>{post.commentCount}
          </button>
          <button type="button" className="reel__btn" onClick={() => onShare(post)} aria-label={tt('post.share')}>
            <span><Icon name="share" size={22} /></span>{tt('post.share')}
          </button>
          <button type="button" className="reel__btn" onClick={() => onMute(!muted)} aria-pressed={!muted} aria-label={muted ? tt('vp.unmute') : tt('vp.mute')}>
            <span><Icon name={muted ? 'volumeOff' : 'volume'} size={22} /></span>{muted ? 'Sessiz' : 'Sesli'}
          </button>
        </div>
        <div className="reel__progress" aria-hidden="true"><i style={{ width: `${prog * 100}%` }} /></div>
      </div>
    </section>
  );
}

/** Kısa videolar (Instagram Reels benzeri): mevcut video gönderileri tam ekran, dikey kaydırmalı. */
export default function ReelsPage() {
  const { fetchVideos, fetchPost, byId } = useSocial();
  const [params] = useSearchParams();
  const navigate = useNavigate();
  const [ids, setIds] = useState(null);
  const [more, setMore] = useState(false);
  const [busy, setBusy] = useState(false);
  const [muted, setMuted] = useState(!readSound());
  const [share, setShare] = useState(null);
  const from = useRef(0);
  const startId = params.get('v');

  useEffect(() => { blockFeedMusic(true); return () => blockFeedMusic(false); }, []);

  const load = useCallback(async (reset = false) => {
    setBusy(true);
    try {
      const r = await fetchVideos({ from: reset ? 0 : from.current, limit: 10 });
      from.current = (reset ? 0 : from.current) + r.ids.length;
      setIds((prev) => [...new Set([...(reset ? [] : prev || []), ...r.ids])]);
      setMore(r.more);
    } catch { setIds((p) => p || []); }
    setBusy(false);
  }, [fetchVideos]);

  useEffect(() => {
    (async () => {
      if (startId) { try { await fetchPost(startId); } catch { /* yoksay */ } }
      await load(true);
    })();
  }, []); // eslint-disable-line react-hooks/exhaustive-deps

  const list = ids ? [...new Set([...(startId && byId[startId]?.video ? [startId] : []), ...ids])].filter((id) => byId[id]?.video) : null;
  const setMute = (m, silent = false) => {
    setMuted(m);
    if (!silent) { try { localStorage.setItem(SOUND_KEY, m ? 'kapali' : 'acik'); } catch { /* yoksay */ } }
  };
  const onScroll = (e) => {
    const el = e.currentTarget;
    if (more && !busy && el.scrollTop + el.clientHeight * 2 > el.scrollHeight) load();
  };

  return (
    <div className="reels" onScroll={onScroll}>
      <div className="reel__top" style={{ position: 'fixed', top: 'calc(var(--topbar-h) + 12px)', left: 'auto', right: 16, width: 'auto', gap: 8 }}>
        <button type="button" onClick={() => (window.history.length > 1 ? navigate(-1) : navigate('/'))} aria-label="Geri"><Icon name="x" size={20} /></button>
      </div>
      {list === null && <div className="reels__empty"><span className="spinner spinner--lg" /></div>}
      {list && list.length === 0 && (
        <div className="reels__empty">
          <div>
            <Icon name="video" size={40} />
            <h2 style={{ marginTop: 10 }}>{tt('rl.none')}</h2>
            <p style={{ opacity: .8 }}>{tt('rl.noneText')}</p>
            <Link to="/gonderi-ekle?tur=video" className="btn btn--primary">{tt('rl.share')}</Link>
          </div>
        </div>
      )}
      {list && list.map((id) => <Reel key={id} post={byId[id]} muted={muted} onMute={setMute} onShare={setShare} />)}
      {share && (
        <ShareDialog
          open
          onClose={() => setShare(null)}
          url={`${window.location.origin}/gonderi/${share.id}`}
          title={tt('rl.shareTitle')}
          text={share.body ? share.body.slice(0, 100) : tt('rl.shareText')}
        />
      )}
    </div>
  );
}
