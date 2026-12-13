import { useEffect, useMemo, useRef, useState } from 'react';
import { Link } from 'react-router-dom';
import { useAuth } from '../../context/AuthContext';
import { useSocial } from '../../context/SocialContext';
import { timeAgo } from '../../utils/format';
import { inappropriateMsg, isInappropriate } from '../../utils/contentFilter';
import Avatar from '../common/Avatar';
import Icon from '../common/Icon';
import FounderBadge from '../common/FounderBadge';

import { t, tc } from '../../i18n';
function CommentItem({ c, post, onReply, reply = false }) {
  const { user, getUser } = useAuth();
  const { isCommentLiked, toggleCommentLike, deleteComment, isAdmin } = useSocial();
  const [err, setErr] = useState('');
  const author = getUser(c.userId);
  const liked = isCommentLiked(c.id);
  const canDelete = c.userId === user.id || post.ownerId === user.id || isAdmin;

  const remove = async () => {
    if (!window.confirm('Bu yorum silinsin mi?')) return;
    try { await deleteComment(post.id, c.id); } catch (e) { setErr(e.message); }
  };

  return (
    <li className={`comment ${reply ? 'comment--reply' : ''}`}>
      <Link to={`/profil/${author.id}`}><Avatar user={author} size={reply ? 26 : 30} /></Link>
      <div className="comment__col">
        <div className="comment__bubble">
          <p>
            <Link to={`/profil/${author.id}`}><strong>{author.name}</strong></Link>
            <FounderBadge userId={author.id} short /> {c.body}
          </p>
          <div className="comment__meta">
            <time dateTime={c.createdAt}>{timeAgo(c.createdAt)}</time>
            {c.likes > 0 && <span>{tc('pc.likes', c.likes)}</span>}
            {!reply && <button type="button" className="comment__act" onClick={() => onReply(c)}>{t('cm.reply')}</button>}
            {canDelete && (
              <button type="button" className="comment__act comment__del" onClick={remove} aria-label="Yorumu sil">
                <Icon name="trash" size={13} /> {t('common.delete')}
              </button>
            )}
          </div>
          {err && <p className="field__error" role="alert">{err}</p>}
        </div>
      </div>
      <button
        type="button"
        className={`comment__like ${liked ? 'is-liked' : ''}`}
        onClick={() => toggleCommentLike(post.id, c.id)}
        aria-pressed={liked}
        aria-label={liked ? t('cm.unlike') : t('cm.like')}
      >
        <Icon name="heart" size={15} filled={liked} />
      </button>
    </li>
  );
}

/** Gönderi yorumları: beğenilebilir yorumlar, tek kademe yanıt, silme (kendi yorumu / gönderi sahibi / yönetici). */
export default function SocialComments({ post, open, onOpen }) {
  const { user } = useAuth();
  const { commentsBy, loadComments, addComment } = useSocial();
  const [text, setText] = useState('');
  const [replyTo, setReplyTo] = useState(null);
  const [sending, setSending] = useState(false);
  const [error, setError] = useState('');
  const inputRef = useRef(null);
  const all = commentsBy[post.id];

  useEffect(() => {
    if (open && !all) loadComments(post.id).catch((e) => setError(e.message));
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [open, post.id]);

  const { tops, repliesOf } = useMemo(() => {
    const list = all || [];
    const map = {};
    list.filter((c) => c.parentId).forEach((c) => { (map[c.parentId] = map[c.parentId] || []).push(c); });
    return { tops: list.filter((c) => !c.parentId), repliesOf: map };
  }, [all]);

  const startReply = (c) => {
    setReplyTo(c);
    onOpen?.();
    setTimeout(() => inputRef.current?.focus(), 30);
  };

  const submit = async (e) => {
    e.preventDefault();
    const body = text.trim();
    if (!body || sending) return;
    if (isInappropriate(body)) { setError(inappropriateMsg()); return; }
    setSending(true); setError('');
    try {
      await addComment(post.id, body, replyTo?.id || null);
      setText(''); setReplyTo(null); onOpen?.();
    } catch (err) {
      setError(err.message);
    } finally {
      setSending(false);
    }
  };

  return (
    <div className="comments">
      {open && (
        <ul className="comments__list">
          {!all && !error && <li className="comments__empty">{t('cm.loading')}</li>}
          {all && tops.length === 0 && <li className="comments__empty">{t('cm.emptyFirst')}</li>}
          {tops.map((c) => (
            <li key={c.id} className="comment-thread">
              <ul className="comment-thread__list">
                <CommentItem c={c} post={post} onReply={startReply} />
                {(repliesOf[c.id] || []).map((r) => <CommentItem key={r.id} c={r} post={post} onReply={startReply} reply />)}
              </ul>
            </li>
          ))}
        </ul>
      )}

      {error && <p className="field__error" role="alert" style={{ padding: '0 16px' }}>{error}</p>}
      {replyTo && (
        <p className="comments__replying">
          <Icon name="comment" size={13} /> {t('cm.replyingTo')}: <strong>{replyTo.body.slice(0, 40)}{replyTo.body.length > 40 ? '…' : ''}</strong>
          <button type="button" className="link-btn" onClick={() => setReplyTo(null)}>{t('common.cancel')}</button>
        </p>
      )}
      {post.commentsOff && post.ownerId !== user.id ? (
        <p className="comments__off"><Icon name="lock" size={14} /> {t('cm.off')}</p>
      ) : (
      <form className="comments__form" onSubmit={submit}>
        <Avatar user={user} size={30} />
        <input
          ref={inputRef}
          type="text"
          placeholder={replyTo ? t('cm.replyPh') : t('cm.addPh')}
          value={text}
          onChange={(e) => { setText(e.target.value); setError(''); }}
          aria-label={t('cm.write')}
          maxLength={500}
        />
        <button type="submit" className="comments__send" disabled={!text.trim() || sending} aria-label={t('cm.send')}>
          <Icon name="send" size={18} />
        </button>
      </form>
      )}
    </div>
  );
}
