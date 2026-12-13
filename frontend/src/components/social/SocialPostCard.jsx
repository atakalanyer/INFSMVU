import { useEffect, useRef, useState } from 'react';
import { toast } from '../../utils/toast';
import { Link, useNavigate } from 'react-router-dom';
import { useAuth } from '../../context/AuthContext';
import { useSocial } from '../../context/SocialContext';
import { timeAgo } from '../../utils/format';
import { PROJECT_STATUSES } from '../../services/mockData';
import { REACTIONS, reactionOf, topReactions } from '../../utils/reactions';
import { useAutoMusic } from '../../utils/feedSound';
import { celebrate } from '../../utils/celebrate';
import Avatar from '../common/Avatar';
import Icon from '../common/Icon';
import Modal from '../common/Modal';
import ProjectImage from '../common/ProjectImage';
import RoleBadge from '../common/RoleBadge';
import FounderBadge from '../common/FounderBadge';
import ShareDialog from '../common/ShareDialog';
import PeoplePicker from '../common/PeoplePicker';
import { useMessages } from '../../context/MessagesContext';
import ActionSheet from '../common/ActionSheet';
import ConfirmDialog from '../common/ConfirmDialog';
import SocialComments from './SocialComments';
import PhotoCarousel from './PhotoCarousel';
import VideoPlayer from './VideoPlayer';
import MusicChip from './MusicChip';
import PostPoll from './PostPoll';
import { TAG_RE, normTag } from '../../utils/hashtags';

import { tn } from '../../i18n/names';
import { locale, t, tc, tTr } from '../../i18n';
const URL_RE = /(https?:\/\/[^\s<>"']+)/g;

// Şikâyet nedenleri: ekranda seçili dilde, yöneticiye TÜRKÇE kaydedilir (tTr)
const REPORT_REASONS = ['spam', 'harass', 'hate', 'nudity', 'violence', 'misinfo', 'ip', 'privacy'];

/** #etiketleri bağlantıya çevirir. */
function Hashtagged({ text }) {
  const out = [];
  let last = 0;
  const re = new RegExp(TAG_RE.source, 'gu');
  let m;
  while ((m = re.exec(text))) {
    const start = m.index + m[1].length;
    if (start > last) out.push(text.slice(last, start));
    out.push(<Link key={start} to={`/etiket/${encodeURIComponent(normTag(m[2]))}`} className="spost__tag">#{m[2]}</Link>);
    last = start + 1 + m[2].length;
  }
  if (last < text.length) out.push(text.slice(last));
  return out.map((x, i) => (typeof x === 'string' ? <span key={`t${i}`}>{x}</span> : x));
}

/** Metindeki bağlantıları tıklanabilir yapar (yalnızca http/https; React metni kaçırdığı için güvenli). */
function Linkified({ text }) {
  const parts = text.split(URL_RE);
  return parts.map((part, i) =>
    /^https?:\/\//.test(part) ? (
      <a key={i} href={part} target="_blank" rel="noopener noreferrer nofollow" className="spost__link">{part.length > 48 ? `${part.slice(0, 45)}…` : part}</a>
    ) : (
      <Hashtagged key={i} text={part} />
    )
  );
}

function SharedProject({ project }) {
  if (!project) return null;
  const recruiting = project.status === PROJECT_STATUSES.RECRUITING;
  return (
    <Link to={`/proje/${project.id}`} className="spost__project">
      <div className="spost__project-media"><ProjectImage project={project} /></div>
      <div className="spost__project-body">
        <span className="spost__project-tag">{tn(project.type)}{recruiting ? ` · ${t('post.recruiting')}` : ` · ${tn(project.status)}`}</span>
        <strong>{project.title}</strong>
        <p>{project.summary}</p>
      </div>
    </Link>
  );
}

/**
 * Beğen düğmesi + tepki seçici (LinkedIn gibi):
 *  - Dokun: beğen / geri al.  - Masaüstünde üzerinde bekle, telefonda basılı tut: 6 tepkiden birini seç.
 */
function ReactButton({ postId, count = 0, hideCount = false }) {
  const { myReaction, react } = useSocial();
  const mine = myReaction(postId);
  const r = mine ? reactionOf(mine) : null;
  const [open, setOpen] = useState(false);
  const hoverT = useRef(null);
  const pressT = useRef(null);
  const pressed = useRef(false);
  const wrapRef = useRef(null);

  useEffect(() => () => { clearTimeout(hoverT.current); clearTimeout(pressT.current); }, []);
  useEffect(() => {
    if (!open) return undefined;
    const close = (e) => { if (!wrapRef.current?.contains(e.target)) setOpen(false); };
    const esc = (e) => { if (e.key === 'Escape') setOpen(false); };
    document.addEventListener('pointerdown', close);
    document.addEventListener('keydown', esc);
    return () => { document.removeEventListener('pointerdown', close); document.removeEventListener('keydown', esc); };
  }, [open]);

  const pick = (kind) => { setOpen(false); if (mine !== kind) celebrate({ kind: 'sparkle', from: wrapRef.current }); react(postId, kind); };
  const fine = typeof window !== 'undefined' && window.matchMedia?.('(hover: hover) and (pointer: fine)').matches;

  return (
    <div
      className="react"
      ref={wrapRef}
      onMouseEnter={() => { if (fine) { clearTimeout(hoverT.current); hoverT.current = setTimeout(() => setOpen(true), 550); } }}
      onMouseLeave={() => { clearTimeout(hoverT.current); if (fine) hoverT.current = setTimeout(() => setOpen(false), 300); }}
    >
      {open && (
        <div className="react__bar" role="menu" aria-label={t('rx.pick')}>
          {REACTIONS.map((x) => (
            <button key={x.id} type="button" role="menuitem" className={`react__opt ${mine === x.id ? 'is-on' : ''}`} onClick={() => pick(x.id)} aria-label={x.label} title={x.label}>
              <span aria-hidden="true">{x.emoji}</span>
              <small>{x.label}</small>
            </button>
          ))}
        </div>
      )}
      <button
        type="button"
        className={`action-btn ${mine ? 'is-liked' : ''}`}
        style={r && r.id !== 'like' ? { color: r.color } : undefined}
        aria-pressed={Boolean(mine)}
        aria-label={mine ? t('rx.undoAria', { x: r.past }) : t('rx.likeAria')}
        onPointerDown={(e) => {
          if (e.pointerType === 'mouse') return;
          pressed.current = false;
          clearTimeout(pressT.current);
          pressT.current = setTimeout(() => { pressed.current = true; setOpen(true); navigator.vibrate?.(12); }, 420);
        }}
        onPointerUp={() => clearTimeout(pressT.current)}
        onPointerLeave={() => clearTimeout(pressT.current)}
        onContextMenu={(e) => { e.preventDefault(); setOpen(true); }}
        onClick={() => {
          if (pressed.current) { pressed.current = false; return; }
          setOpen(false);
          if (!mine) celebrate({ kind: 'sparkle', from: wrapRef.current });
          react(postId, mine || 'like');
        }}
        onKeyDown={(e) => { if (e.key === 'ArrowUp') { e.preventDefault(); setOpen(true); } }}
      >
        {r && r.id !== 'like'
          ? <span className="react__emoji" aria-hidden="true">{r.emoji}</span>
          : <Icon name="heart" size={23} filled={Boolean(mine)} />}
        <span className="action-btn__label">{!hideCount && count > 0 ? count : ''}</span>
      </button>
    </div>
  );
}

/** Kimler tepki verdi (sekmeli liste). */
function ReactorsModal({ post, open, onClose }) {
  const { fetchReactors } = useSocial();
  const { getUser } = useAuth();
  const [rows, setRows] = useState(null);
  const [err, setErr] = useState('');
  const [tab, setTab] = useState('all');
  useEffect(() => {
    if (!open) return;
    setRows(null); setErr(''); setTab('all');
    fetchReactors(post.id).then(setRows).catch((e) => setErr(e.message));
  }, [open, post.id, fetchReactors]);
  const kinds = rows ? REACTIONS.filter((r) => rows.some((x) => x.kind === r.id)) : [];
  const list = (rows || []).filter((x) => tab === 'all' || x.kind === tab);
  return (
    <Modal open={open} onClose={onClose} title={t('rx.title')} size="sm">
      {kinds.length > 1 && (
        <div className="rx-tabs" role="tablist">
          <button type="button" role="tab" aria-selected={tab === 'all'} className={tab === 'all' ? 'is-on' : ''} onClick={() => setTab('all')}>{t('common.all')} {rows.length}</button>
          {kinds.map((k) => (
            <button key={k.id} type="button" role="tab" aria-selected={tab === k.id} className={tab === k.id ? 'is-on' : ''} onClick={() => setTab(k.id)}>
              <span aria-hidden="true">{k.emoji}</span> {rows.filter((x) => x.kind === k.id).length}
            </button>
          ))}
        </div>
      )}
      {err && <p className="field__error" role="alert">{err}</p>}
      {!rows && !err && <div className="boot-loader boot-loader--inline"><span className="spinner" /></div>}
      {rows && rows.length === 0 && <p className="muted">{t('rx.none')}</p>}
      <ul className="ulist">
        {list.map((x) => {
          const u = getUser(x.userId);
          return (
            <li key={x.userId}>
              <Link to={`/profil/${u.id}`} onClick={onClose} className="ulist__item">
                <span className="ulist__av"><Avatar user={u} size={44} /><span className="ulist__rx" aria-label={reactionOf(x.kind).label}>{reactionOf(x.kind).emoji}</span></span>
                <span className="ulist__txt"><strong>{u.name}</strong><small>{u.headline || [tn(u.department), tn(u.year)].filter(Boolean).join(' · ')}</small></span>
              </Link>
            </li>
          );
        })}
      </ul>
    </Modal>
  );
}

/** Etiketlenen kişiler: "… ile birlikte" satırı (Instagram/LinkedIn). */
function TaggedLine({ ids }) {
  const { getUser } = useAuth();
  const [all, setAll] = useState(false);
  if (!ids.length) return null;
  const people = ids.map(getUser).filter(Boolean);
  const shown = all ? people : people.slice(0, 2);
  return (
    <p className="spost__with">
      <Icon name="users" size={14} />
      <span>
        {shown.map((u, i) => (
          <span key={u.id}>{i > 0 && (i === shown.length - 1 && all ? ` ${t('common.and')} ` : ', ')}<Link to={`/profil/${u.id}`}>{u.name}</Link></span>
        ))}
        {!all && people.length > 2 && <> {t('common.and')} <button type="button" className="link-btn" onClick={() => setAll(true)}>{tc('post.morePeople', people.length - 2)}</button></>}
        {' '}{t('post.withSuffix')}
      </span>
    </p>
  );
}

/** Kullanıcı gönderisi kartı (yazı, fotoğraf, video, paylaşılan proje, anket, şarkı). */
export default function SocialPostCard({ post, defaultOpenComments = false, onDeleted, showPinned = false }) {
  const { user, getUser } = useAuth();
  const { isSaved, toggleSave, deletePost, updatePost, reportPost, projectsById, isAdmin, reactionCounts, myReaction, react } = useSocial();
  const navigate = useNavigate();
  const [showComments, setShowComments] = useState(defaultOpenComments);
  const [expanded, setExpanded] = useState(false);
  const [shareOpen, setShareOpen] = useState(false);
  const [sendOpen, setSendOpen] = useState(false);
  const [sendTo, setSendTo] = useState([]);
  const { openWith, sendMessage } = useMessages();
  const [menu, setMenu] = useState(false);
  const [confirmDel, setConfirmDel] = useState(false);
  const [deleting, setDeleting] = useState(false);
  const [delError, setDelError] = useState('');
  const [note, setNote] = useState('');
  const [reporting, setReporting] = useState(false);
  const [reason, setReason] = useState('');
  const [reasonText, setReasonText] = useState('');
  const [reactors, setReactors] = useState(false);
  const [burst, setBurst] = useState(false);
  const [tagsOn, setTagsOn] = useState(false);
  const burstTimer = useRef(null);
  const noteTimer = useRef(null);
  const cardRef = useRef(null);
  useAutoMusic(cardRef, post.music, `post-${post.id}`);

  useEffect(() => () => { clearTimeout(burstTimer.current); clearTimeout(noteTimer.current); }, []);

  const author = getUser(post.ownerId);
  const saved = isSaved(post.id);
  const mine = post.ownerId === user.id;
  const project = post.projectId ? projectsById[post.projectId] : null;
  const long = post.body.length > 280;
  const url = `${window.location.origin}/gonderi/${post.id}`;
  const hasMedia = post.images.length > 0 || post.video;
  const counts = reactionCounts[post.id];
  const tops = counts ? topReactions(counts) : [];
  const likesHidden = post.hideLikes && !mine;

  const flash = (msg) => { setNote(msg); clearTimeout(noteTimer.current); noteTimer.current = setTimeout(() => setNote(''), 3200); };

  const askDelete = () => { setDelError(''); setConfirmDel(true); };
  const remove = async () => {
    if (deleting) return;
    setDeleting(true); setDelError('');
    try {
      await deletePost(post.id);
      setConfirmDel(false);
      onDeleted?.(post.id);
    } catch (e) { setDelError(e.message); }
    setDeleting(false);
  };
  const copyLink = async () => {
    try { await navigator.clipboard.writeText(url); flash(t('common.linkCopied')); } catch { flash(url); }
  };
  const toggleFlag = async (key, onMsg, offMsg) => {
    try { await updatePost(post.id, { [key]: !post[key] }); flash(post[key] ? offMsg : onMsg); } catch (e) { flash(e.message); }
  };
  const sendReport = async (e) => {
    e.preventDefault();
    const text = [reason ? tTr(`report.post.${reason}`) : '', reasonText.trim()].filter(Boolean).join(' — ');
    if (text.length < 3) return;
    try {
      await reportPost('post', post.id, text.slice(0, 480));
      flash(t('report.sentShort'));
      setReporting(false); setReason(''); setReasonText('');
    } catch (err) { flash(err.message); }
  };
  const dbl = () => {
    if (myReaction(post.id) !== 'like') react(post.id, 'like');
    setBurst(true);
    clearTimeout(burstTimer.current);
    burstTimer.current = setTimeout(() => setBurst(false), 750);
  };

  const sub = [tn(author.department), tn(author.year)].filter(Boolean).join(' · ');

  return (
    <article className="post-card spost" ref={cardRef}>
      {showPinned && post.pinned && <p className="spost__pin"><Icon name="target" size={13} /> {t('post.pinned')}</p>}
      <header className="post-card__header">
        <Link to={`/profil/${author.id}`} className="post-card__author">
          <Avatar user={author} size={44} ring />
          <div>
            <span className="post-card__name"><strong>{author.name}</strong><FounderBadge userId={author.id} /></span>
            <span>{sub}</span>
            {post.location && <span className="spost__loc"><Icon name="mapPin" size={12} /> {post.location}</span>}
          </div>
        </Link>
        <div className="post-card__meta spost__meta">
          <RoleBadge role={author.role} />
          <Link to={`/gonderi/${post.id}`}><time dateTime={post.createdAt} title={new Date(post.createdAt).toLocaleString(locale())}>{timeAgo(post.createdAt)}</time></Link>
          <button type="button" className="icon-btn spost__more" onClick={() => setMenu(true)} aria-haspopup="dialog" aria-label={t('post.options')}>
            <Icon name="more" size={20} />
          </button>
        </div>
      </header>

      {post.body && (
        <div className="spost__text">
          <p>
            <Linkified text={long && !expanded ? `${post.body.slice(0, 280).trimEnd()}… ` : post.body} />
            {long && (
              <button type="button" className="link-btn" onClick={() => setExpanded((e) => !e)}>{expanded ? ` ${t('prof.bioLess')}` : ` ${t('prof.bioMore')}`}</button>
            )}
            {post.edited && <small className="spost__edited"> · {t('post.edited')}</small>}
          </p>
        </div>
      )}
      <TaggedLine ids={post.tagged} />

      {hasMedia && (
        <div className="spost__mediawrap">
          {post.video
            ? <VideoPlayer src={post.video} poster={post.poster} />
            : <PhotoCarousel media={post.media} onDoubleTap={dbl} />}
          {post.music && <div className="spost__music spost__music--over"><MusicChip music={post.music} who={`post-${post.id}`} auto /></div>}
          {burst && <span className="post-card__burst" aria-hidden="true"><Icon name="heart" size={84} filled /></span>}
          {post.tagged.length > 0 && !post.video && (
            <>
              <button type="button" className="spost__tagbtn" onClick={() => setTagsOn((v) => !v)} aria-pressed={tagsOn} aria-label={t('post.showTagged')}>
                <Icon name="user" size={15} />
              </button>
              {tagsOn && (
                <ul className="spost__tagchips">
                  {post.tagged.map((id) => { const u = getUser(id); return <li key={id}><Link to={`/profil/${id}`}>{u.name}</Link></li>; })}
                </ul>
              )}
            </>
          )}
        </div>
      )}
      {post.poll && <PostPoll post={post} />}
      {post.music && !hasMedia && <div className="spost__music"><MusicChip music={post.music} who={`post-${post.id}`} auto /></div>}
      {post.projectId && (project ? <SharedProject project={project} /> : <div className="spost__project spost__project--gone">{t('post.projectGone')}</div>)}

      {note && <p className="spost__note" role="status">{note}</p>}

      <div className="post-card__actions post-card__actions--ig">
        <div className="post-card__actions-left">
          <ReactButton postId={post.id} count={post.likes} hideCount={likesHidden} />
          <button type="button" className="action-btn" onClick={() => setShowComments((v) => !v)} aria-expanded={showComments} aria-label={t('pc.comments')}>
            <Icon name="comment" size={23} /><span className="action-btn__label">{post.commentCount > 0 ? post.commentCount : ''}</span>
          </button>
          <button type="button" className="action-btn" onClick={() => setSendOpen(true)} aria-label={t('post.sendTitle')}>
            <Icon name="sendUp" size={22} />
          </button>
          <button type="button" className="action-btn" onClick={() => setShareOpen(true)} aria-label={t('post.share')}>
            <Icon name="share" size={22} />
          </button>
        </div>
        <button type="button" className={`action-btn ${saved ? 'is-saved' : ''}`} onClick={() => { toggleSave(post.id); toast(saved ? t('post.unsaved') : t('post.saved'), saved ? { type: 'info' } : { action: { label: t('post.see'), to: '/profil?sekme=kaydedilenler' } }); }} aria-pressed={saved} aria-label={saved ? t('post.unsave') : t('common.save')}>
          <Icon name="bookmark" size={23} filled={saved} />
        </button>
      </div>

      {(likesHidden || post.likes > 0) && (
        <div className="spost__likesline">
          {likesHidden ? (
            <span className="pstats__none">{t('post.likesHidden')}</span>
          ) : (
            <button type="button" className="pstats__likes pstats__likes--btn" onClick={() => setReactors(true)} aria-label={t('post.reactorsAria', { n: post.likes })}>
              <span className="pstats__rx" aria-hidden="true">
                {(tops.length ? tops : [reactionOf('like')]).map((r) => <span key={r.id}>{r.emoji}</span>)}
              </span>
              {t('rx.title')}
              {post.hideLikes && <small className="pstats__only">· {t('pp.onlyYou')}</small>}
            </button>
          )}
        </div>
      )}
      <SocialComments post={post} open={showComments} onOpen={() => setShowComments(true)} />

      <ActionSheet
        open={menu}
        onClose={() => setMenu(false)}
        items={[
          { key: 'del', label: t('post.delete'), icon: 'trash', danger: true, onClick: askDelete, hidden: !mine },
          { key: 'report', label: t('prof.report'), icon: 'flag', danger: true, onClick: () => setReporting(true), hidden: mine },
          { key: 'edit', label: t('common.edit'), icon: 'edit', hint: t('post.editHint'), onClick: () => navigate(`/gonderi/${post.id}/duzenle`), hidden: !mine },
          { key: 'pin', label: post.pinned ? t('post.unpin') : t('post.pin'), icon: 'target', onClick: () => toggleFlag('pinned', t('post.pinnedMsg'), t('post.unpinnedMsg')), hidden: !mine },
          { key: 'comments', label: post.commentsOff ? t('post.allowComments') : t('post.turnOffComments'), icon: 'comment', onClick: () => toggleFlag('commentsOff', t('post.commentsOffMsg'), t('post.commentsOnMsg')), hidden: !mine },
          { key: 'likes', label: post.hideLikes ? t('post.showLikes') : t('post.hideLikes'), icon: post.hideLikes ? 'eye' : 'eyeOff', onClick: () => toggleFlag('hideLikes', t('post.likesHiddenMsg'), t('post.likesShownMsg')), hidden: !mine },
          { key: 'save', label: saved ? t('post.unsave') : t('common.save'), icon: 'bookmark', onClick: () => toggleSave(post.id), hidden: mine },
          { key: 'open', label: t('post.goTo'), icon: 'arrowRight', onClick: () => navigate(`/gonderi/${post.id}`) },
          { key: 'share', label: t('post.shareDots'), icon: 'share', onClick: () => setShareOpen(true) },
          { key: 'copy', label: t('common.copyLink'), icon: 'link', onClick: copyLink },
          { key: 'profile', label: t('post.aboutAccount'), icon: 'user', onClick: () => navigate(`/profil/${author.id}`), hidden: mine },
          { key: 'admin', label: t('post.deleteAdmin'), icon: 'trash', danger: true, onClick: askDelete, hidden: mine || !isAdmin },
        ]}
      />
      <ConfirmDialog
        open={confirmDel}
        danger
        busy={deleting}
        error={delError}
        title={t('post.deleteTitle')}
        message={mine
          ? t('post.deleteText')
          : t('post.deleteTextAdmin')}
        confirmLabel={t('common.delete')}
        onConfirm={remove}
        onCancel={() => setConfirmDel(false)}
      />
      <Modal open={reporting} onClose={() => setReporting(false)} title={t('report.postTitle')} size="sm">
        <form className="report-form" onSubmit={sendReport}>
          <p className="muted">{t('report.postWhy')}</p>
          <div className="report-form__list" role="radiogroup" aria-label={t('report.reason')}>
            {REPORT_REASONS.map((r) => (
              <label key={r} className={`report-form__opt ${reason === r ? 'is-on' : ''}`}>
                <input type="radio" name={`rp-${post.id}`} value={r} checked={reason === r} onChange={() => setReason(r)} />
                <span>{t(`report.post.${r}`)}</span>
              </label>
            ))}
          </div>
          <label htmlFor={`rpt-${post.id}`} className="report-form__label">{t('report.note')} {reason ? t('common.optionalParen') : ''}</label>
          <textarea id={`rpt-${post.id}`} rows={3} maxLength={300} value={reasonText} onChange={(e) => setReasonText(e.target.value)} placeholder={t('report.postNotePh')} />
          <div className="modal__actions">
            <button type="button" className="btn btn--outline" onClick={() => setReporting(false)}>{t('common.cancel')}</button>
            <button type="submit" className="btn btn--primary" disabled={!reason && reasonText.trim().length < 3}>{t('report.submit')}</button>
          </div>
        </form>
      </Modal>
      <ReactorsModal post={post} open={reactors} onClose={() => setReactors(false)} />
      <PeoplePicker
        open={sendOpen}
        title={t('post.sendTitle')}
        value={sendTo}
        onChange={setSendTo}
        onClose={async () => {
          const ids = sendTo; setSendOpen(false); setSendTo([]);
          if (!ids.length) return;
          const msg = `${author.name}: ${post.body ? post.body.slice(0, 120) : t('post.shareText')}\n${url}`;
          try {
            for (const id of ids) { const conv = await openWith(id); await sendMessage(conv, msg); }
            toast(t('post.sentN', { n: ids.length }));
          } catch { toast(t('post.sendFail'), { type: 'error' }); }
        }}
      />
      <ShareDialog
        open={shareOpen}
        onClose={() => setShareOpen(false)}
        url={url}
        title={t('post.shareTitle', { ad: author.name })}
        text={post.body ? `${post.body.slice(0, 100)}${post.body.length > 100 ? '…' : ''}` : t('post.shareText')}
      />
    </article>
  );
}
