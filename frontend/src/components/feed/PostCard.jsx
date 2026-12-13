import { useRef, useState } from 'react';
import { Link } from 'react-router-dom';
import { PROJECT_STATUSES } from '../../services/mockData';
import { usePosts } from '../../context/PostsContext';
import { useAuth } from '../../context/AuthContext';
import { timeAgo } from '../../utils/format';
import Avatar from '../common/Avatar';
import Icon from '../common/Icon';
import ProjectImage from '../common/ProjectImage';
import RoleBadge from '../common/RoleBadge';
import CommentSection from './CommentSection';
import ShareDialog from '../common/ShareDialog';
import FounderBadge from '../common/FounderBadge';

import { tn } from '../../i18n/names';
import { t, tc } from '../../i18n';
export default function PostCard({ post }) {
  const { getUser } = useAuth();
  const { isLiked, isSaved, toggleLike, toggleSave } = usePosts();
  const [showComments, setShowComments] = useState(false);
  const [expanded, setExpanded] = useState(false);
  const [burst, setBurst] = useState(false);
  const [shareOpen, setShareOpen] = useState(false);
  const burstTimer = useRef(null);

  const author = getUser(post.ownerId);
  if (!author) return null;

  const liked = isLiked(post.id);
  const saved = isSaved(post.id);
  const likeCount = post.likes;
  const openRoles = post.lookingFor.reduce((sum, r) => sum + r.count, 0);
  const isRecruiting = post.status === PROJECT_STATUSES.RECRUITING;
  const longText = post.summary.length > 140;

  // Görsele çift tıklayınca beğeni (Instagram davranışı)
  const handleDoubleClick = () => {
    if (!liked) toggleLike(post.id);
    setBurst(true);
    clearTimeout(burstTimer.current);
    burstTimer.current = setTimeout(() => setBurst(false), 750);
  };

  return (
    <article className="post-card">
      <header className="post-card__header">
        <Link to={`/profil/${author.id}`} className="post-card__author">
          <Avatar user={author} size={44} ring />
          <div>
            <span className="post-card__name"><strong>{author.name}</strong><FounderBadge userId={author.id} /></span>
            <span>
              {tn(author.department)} · {tn(author.year)}
            </span>
          </div>
        </Link>
        <div className="post-card__meta">
          <RoleBadge role={author.role} />
          <time dateTime={post.createdAt}>{timeAgo(post.createdAt)}</time>
        </div>
      </header>

      <div className="post-card__media" onDoubleClick={handleDoubleClick}>
        <ProjectImage project={post} />
        <span className="post-card__type">{tn(post.type)}</span>
        <span className={`post-card__status ${isRecruiting ? 'is-recruiting' : ''}`}>
          {isRecruiting ? tc('pc.seeking', openRoles) : tn(post.status)}
        </span>
        {burst && (
          <span className="post-card__burst" aria-hidden="true">
            <Icon name="heart" size={84} filled />
          </span>
        )}
      </div>

      <div className="post-card__body post-card__body--top">
        <h3 className="post-card__title">
          <Link to={`/proje/${post.id}`}>{post.title}</Link>
        </h3>
        <p className="post-card__summary">
          {longText && !expanded ? `${post.summary.slice(0, 140).trimEnd()}… ` : `${post.summary} `}
          {longText && (
            <button type="button" className="link-btn" onClick={() => setExpanded((e) => !e)}>
              {expanded ? t('prof.bioLess') : t('prof.bioMore')}
            </button>
          )}
        </p>

        <ul className="tag-list" aria-label={t('pc.techTags')}>
          {post.tags.map((tag) => (
            <li key={tag}>
              <Link to={`/kesfet?skill=${encodeURIComponent(tag)}`} className="tag">
                #{tn(tag)}
              </Link>
            </li>
          ))}
        </ul>

        {isRecruiting && (
          <div className="post-card__roles">
            <Icon name="users" size={17} />
            <span>Aranan roller: {post.lookingFor.map((r) => r.role).join(' · ')}</span>
          </div>
        )}

      </div>

      <div className="pstats">
        <span className="pstats__likes"><span className="pstats__heart"><Icon name="heart" size={11} filled /></span>{tc('pc.likes', likeCount)}</span>
        {post.commentCount > 0 ? (
          <button type="button" className="pstats__comments" onClick={() => setShowComments((v) => !v)}>{post.commentCount} yorum</button>
        ) : <span className="pstats__none">{t('post.noComments')}</span>}
      </div>

      <div className="post-card__actions post-card__actions--labeled">
        <div className="post-card__actions-left">
          <button type="button" className={`action-btn ${liked ? 'is-liked' : ''}`} onClick={() => toggleLike(post.id)} aria-pressed={liked} aria-label={liked ? t('pc.unlike') : t('rx.like')}>
            <Icon name="heart" size={23} filled={liked} /><span className="action-btn__label">{t('rx.like')}</span>
          </button>
          <button type="button" className="action-btn" onClick={() => setShowComments((v) => !v)} aria-expanded={showComments} aria-label={t('pc.comments')}>
            <Icon name="comment" size={23} /><span className="action-btn__label">{t('pc.comment')}</span>
          </button>
          <button type="button" className="action-btn" onClick={() => setShareOpen(true)} aria-label={t('post.share')}>
            <Icon name="share" size={22} /><span className="action-btn__label">{t('post.share')}</span>
          </button>
        </div>
        <button type="button" className={`action-btn ${saved ? 'is-saved' : ''}`} onClick={() => toggleSave(post.id)} aria-pressed={saved} aria-label={saved ? t('post.unsave') : t('common.save')}>
          <Icon name="bookmark" size={23} filled={saved} /><span className="action-btn__label">{saved ? t('post.saved') : t('common.save')}</span>
        </button>
      </div>

      <CommentSection post={post} open={showComments} onOpen={() => setShowComments(true)} />
      <ShareDialog
        open={shareOpen}
        onClose={() => setShareOpen(false)}
        url={`${window.location.origin}/paylas/proje/${post.id}`}
        title={post.title}
        text={t('pc.shareText', { x: `${post.summary.slice(0, 100)}…` })}
      />
    </article>
  );
}
