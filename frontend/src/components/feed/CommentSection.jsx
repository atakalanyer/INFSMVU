import { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { useAuth } from '../../context/AuthContext';
import { usePosts } from '../../context/PostsContext';
import { timeAgo } from '../../utils/format';
import Avatar from '../common/Avatar';
import Icon from '../common/Icon';
import FounderBadge from '../common/FounderBadge';

import { t } from '../../i18n';
export default function CommentSection({ post, open, onOpen }) {
  const { user, getUser } = useAuth();
  const { addComment, deleteComment, loadComments } = usePosts();
  const [text, setText] = useState('');
  const [sending, setSending] = useState(false);
  const [error, setError] = useState('');

  useEffect(() => {
    if (open) loadComments(post.id);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [open, post.id]);

  const submit = async (e) => {
    e.preventDefault();
    if (!text.trim() || sending) return;
    setSending(true);
    setError('');
    try {
      await addComment(post.id, text);
      setText('');
      onOpen();
    } catch (err) {
      setError(err.message);
    } finally {
      setSending(false);
    }
  };

  const remove = async (id) => {
    try { await deleteComment(post.id, id); } catch (err) { setError(err.message); }
  };

  return (
    <div className="comments">
      {open && (
        <ul className="comments__list">
          {post.comments.length === 0 && <li className="comments__empty">{t('cm.emptyFirst')}</li>}
          {post.comments.map((c) => {
            const author = getUser(c.userId);
            const canDelete = c.userId === user.id || post.ownerId === user.id;
            return (
              <li key={c.id} className="comment">
                <Link to={`/profil/${author.id}`}><Avatar user={author} size={30} /></Link>
                <div className="comment__bubble">
                  <p>
                    <Link to={`/profil/${author.id}`}><strong>{author.name}</strong></Link><FounderBadge userId={author.id} short /> {c.text}
                  </p>
                  <time dateTime={c.createdAt}>{timeAgo(c.createdAt)}</time>
                  {canDelete && (
                    <button type="button" className="comment__del" onClick={() => remove(c.id)} aria-label="Yorumu sil">
                      <Icon name="trash" size={13} /> {t('common.delete')}
                    </button>
                  )}
                </div>
              </li>
            );
          })}
        </ul>
      )}

      {error && <p className="field__error" role="alert" style={{ padding: '0 16px' }}>{error}</p>}
      <form className="comments__form" onSubmit={submit}>
        <Avatar user={user} size={30} />
        <input
          type="text"
          placeholder={t('cm.projectPh')}
          value={text}
          onChange={(e) => setText(e.target.value)}
          aria-label={t('cm.write')}
          maxLength={500}
        />
        <button type="submit" className="comments__send" disabled={!text.trim() || sending} aria-label={t('cm.send')}>
          <Icon name="send" size={18} />
        </button>
      </form>
    </div>
  );
}
