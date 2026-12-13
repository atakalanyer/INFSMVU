import { useEffect, useMemo, useState } from 'react';
import { Link } from 'react-router-dom';
import { PROJECT_STATUSES } from '../services/mockData';
import { useAuth } from '../context/AuthContext';
import { usePosts } from '../context/PostsContext';
import { useSocial } from '../context/SocialContext';
import { useClub } from '../context/ClubContext';
import Avatar from '../components/common/Avatar';
import Icon from '../components/common/Icon';
import PostCard from '../components/feed/PostCard';
import SocialPostCard from '../components/social/SocialPostCard';
import RightPanel from '../components/feed/RightPanel';
import StoriesRail from '../components/feed/StoriesRail';
import AnnouncementCard from '../components/club/AnnouncementCard';
import { useFollowingIds } from '../components/social/FollowKit';
import Onboarding from '../components/feed/Onboarding';
import FeedHero from '../components/feed/FeedHero';
import QuizCard from '../components/feed/QuizCard';
import { useT } from '../i18n';
import { CampusToday, DailyQuestion, FeedEnd, PostSkeleton, VideoRail } from '../components/feed/FeedExtras';

// Sekmeler (sadeleştirildi: "Takım arayanlar" Keşfet'te, "Duyurular" Kulüpler sekmesinde)
const TABS = ['all', 'following', 'posts', 'projects', 'clubs', 'saved'];

// "Tümü" sekmesinde akışın arasına serpiştirilen kartlar (gönderi sırası → kart). Ritim: kalabalık değil.
// Genel Kültür kartı ≈10 gönderide bir (10, 20, 30…) — Ayarlar'dan kapatılabilir.
const EXTRAS = [
  { at: 3, key: 'today', C: CampusToday },
  { at: 6, key: 'dq', C: DailyQuestion },
  { at: 14, key: 'videos', C: VideoRail },
];
const extraAt = (n) => {
  const e = EXTRAS.find((x) => x.at === n);
  if (e) return e;
  if (n % 10 === 0) return { key: `gk${n}`, C: () => <QuizCard slot={n / 10} /> };
  return null;
};

const EMPTY_TABS = ['posts', 'projects', 'recruiting', 'saved', 'following', 'clubs', 'announcements']; // metinler: feedEmpty.<sekme>.title/text

/** Akıştaki tek öğe (+ ardından gelen okula özel kart). */
function FeedItem({ x, extra }) {
  const card = x.type === 'post' ? <SocialPostCard post={x.item} />
    : x.type === 'ann' ? <AnnouncementCard item={x.item} />
      : <PostCard post={x.item} />;
  if (!extra) return card;
  const { C } = extra;
  return <>{card}<C /></>;
}

export default function FeedPage() {
  const { user, getUser } = useAuth();
  const { posts, savedIds, loading, error, hasMore, loadMore, refresh } = usePosts();
  const social = useSocial();
  const { announcements } = useClub();
  const following = useFollowingIds();
  const [tab, setTab] = useState('all');
  const [annAll, setAnnAll] = useState(false);

  // Kaydedilenler sekmesine girilince kaydedilen gönderiler yüklenir
  const { fetchSaved } = social;
  useEffect(() => { if (tab === 'saved') fetchSaved().catch(() => {}); }, [tab, fetchSaved]);

  const visible = useMemo(() => {
    const projects = posts.map((p) => ({ type: 'project', item: p, t: new Date(p.createdAt).getTime() }));
    const userPosts = social.feedIds
      .map((id) => social.byId[id])
      .filter(Boolean)
      .map((p) => ({ type: 'post', item: p, t: new Date(p.createdAt).getTime() }));
    const savedPosts = social.savedIds
      .map((id) => social.byId[id])
      .filter(Boolean)
      .map((p) => ({ type: 'post', item: p, t: new Date(p.createdAt).getTime() }));
    const anns = announcements.map((a) => ({ type: 'ann', item: a, t: new Date(a.createdAt).getTime() }));
    let list;
    if (tab === 'following') {
      const f = following || new Set();
      list = [...projects.filter((x) => f.has(x.item.ownerId)), ...userPosts.filter((x) => f.has(x.item.ownerId))];
    } else if (tab === 'clubs') list = [...anns, ...userPosts.filter((x) => getUser(x.item.ownerId)?.role === 'club_rep')];
    else if (tab === 'announcements') list = anns;
    else if (tab === 'projects') list = projects;
    else if (tab === 'posts') list = userPosts;
    else if (tab === 'recruiting') list = projects.filter((x) => x.item.status === PROJECT_STATUSES.RECRUITING);
    else if (tab === 'saved') list = [...projects.filter((x) => savedIds?.includes(x.item.id)), ...savedPosts];
    else list = [...projects, ...userPosts];
    return list.sort((a, b) => b.t - a.t);
  }, [posts, tab, savedIds, social.feedIds, social.byId, social.savedIds, announcements, following, getUser]);

  const savedTotal = (savedIds?.length || 0) + social.savedIds.length;
  const anyLoading = loading || social.loading;
  const anyMore = !['announcements', 'saved'].includes(tab)
    && ((hasMore && tab !== 'posts' && tab !== 'clubs') || (social.hasMore && tab !== 'projects' && tab !== 'recruiting'));
  const loadMoreAll = () => {
    if (hasMore && tab !== 'posts') loadMore();
    if (social.hasMore && tab !== 'projects' && tab !== 'recruiting') social.loadFeed({ more: true });
  };

  const { t } = useT();
  const firstName = (user?.name || t('role.student'))
    .replace(/^(Prof\.|Doç\.|Dr\.|Öğr\.|Üyesi)\s*/gi, '') // i18n-yok
    .split(' ')[0];

  return (
    <div className="feed-layout">
      <section className="feed-col" aria-label={t('fp.aria')}>
        <FeedHero />
        <StoriesRail />
        <Onboarding />

        {announcements.length > 0 && (
          <section className="ann-board" aria-label={t('fp.announcements')}>
            <div className="ann-board__head">
              <h3 className="card__title"><Icon name="send" size={18} /> {t('fp.announcements')}</h3>
              <Link to="/kulupler" className="link-btn">{t('fp.exploreClubs')} →</Link>
            </div>
            {announcements.slice(0, annAll ? 10 : 2).map((a) => (
              <AnnouncementCard key={a.id} item={a} />
            ))}
            {announcements.length > 2 && (
              <button type="button" className="btn btn--outline btn--sm btn--block" onClick={() => setAnnAll((v) => !v)}>
                {annAll ? t('common.showLess') : t('fp.moreAnnouncements', { n: Math.min(announcements.length, 10) - 2 })}
              </button>
            )}
          </section>
        )}

        {/* Paylaşma çubuğu */}
        <div className="composer card composer--social">
          <div className="composer__row">
            <Avatar user={user} size={46} />
            <Link to="/gonderi-ekle" className="composer__input">
              {t('feed.composer', { ad: firstName })}
            </Link>
          </div>
          <div className="composer__quick">
            <Link to="/gonderi-ekle?tur=foto" className="composer__chip"><Icon name="image" size={18} /> {t('feed.photo')}</Link>
            <Link to="/gonderi-ekle?tur=video" className="composer__chip"><Icon name="video" size={18} /> {t('feed.video')}</Link>
            <Link to="/gonderi-ekle?tur=proje" className="composer__chip"><Icon name="briefcase" size={18} /> {t('feed.project')}</Link>
            <Link to="/gonderi-ekle?tur=anket" className="composer__chip"><Icon name="target" size={18} /> {t('feed.poll')}</Link>
            <Link to="/yeni-proje" className="composer__chip composer__chip--primary"><Icon name="users" size={18} /> {t('feed.team')}</Link>
          </div>
        </div>

        {/* Sekmeler */}
        <div className="tabs feed-tabs" role="tablist" aria-label={t('fp.filter')}>
          {TABS.map((id) => (
            <button
              key={id}
              role="tab"
              aria-selected={tab === id}
              className={`tabs__item ${tab === id ? 'is-active' : ''}`}
              onClick={() => setTab(id)}
            >
              {t(`feed.tab.${id}`)}
              {id === 'saved' && savedTotal > 0 && <span className="tabs__count">{savedTotal}</span>}
            </button>
          ))}
        </div>

        {/* Liste */}
        {anyLoading && visible.length === 0 ? (
          <><PostSkeleton /><PostSkeleton media={false} /><PostSkeleton /></>
        ) : visible.length === 0 ? (
          <div className="empty card">
            <span className="empty__icon">
              <Icon name={tab === 'saved' ? 'bookmark' : tab === 'announcements' || tab === 'clubs' ? 'building' : 'users'} size={28} />
            </span>
            <h3>{EMPTY_TABS.includes(tab) ? t(`feedEmpty.${tab}.title`) : t('feedEmpty.title')}</h3>
            <p>{EMPTY_TABS.includes(tab) ? t(`feedEmpty.${tab}.text`) : t('feedEmpty.text')}</p>
            {tab === 'all' || tab === 'posts' ? (
              <Link to="/gonderi-ekle" className="btn btn--primary btn--sm">{t('pp.emptyOwnMe')}</Link>
            ) : tab === 'projects' ? (
              <Link to="/yeni-proje" className="btn btn--primary btn--sm">{t('fp.firstProject')}</Link>
            ) : tab === 'following' ? (
              <Link to="/kisiler" className="btn btn--primary btn--sm">{t('fp.findPeople')}</Link>
            ) : tab === 'clubs' || tab === 'announcements' ? (
              <Link to="/kulupler" className="btn btn--primary btn--sm">{t('fp.exploreClubs')}</Link>
            ) : (
              <button type="button" className="btn btn--outline btn--sm" onClick={() => setTab('all')}>{t('common.seeAll')}</button>
            )}
          </div>
        ) : (
          <>
            {visible.map((x, i) => (
              <FeedItem key={`${x.type}-${x.item.id}`} x={x} extra={tab === 'all' ? extraAt(i + 1) : null} />
            ))}
            {/* Akış kısaysa kalan okula özel kartlar sonda gösterilir */}
            {tab === 'all' && EXTRAS.filter((e) => e.at > visible.length && e.key !== 'videos').map(({ key, C }) => <C key={key} />)}
            {tab === 'all' && visible.length < 10 && <QuizCard slot={1} />}
          </>
        )}

        {social.error && tab !== 'projects' && (
          <div className="alert alert--error" role="alert">
            <Icon name="alert" size={18} /> <span>{social.error}</span>
            <button type="button" className="link-btn" onClick={() => social.loadFeed()}>Tekrar dene</button>
          </div>
        )}
        {error && (
          <div className="alert alert--error" role="alert">
            <Icon name="alert" size={18} /> <span>{error}</span>
            <button type="button" className="link-btn" onClick={() => refresh()}>Tekrar dene</button>
          </div>
        )}
        {anyMore && tab !== 'saved' && (
          <button type="button" className="btn btn--outline btn--block" onClick={loadMoreAll} disabled={anyLoading}>
            {anyLoading ? t('common.loading') : t('common.showMore')}
          </button>
        )}
        {!anyMore && !anyLoading && visible.length > 2 && !['saved', 'announcements'].includes(tab) && (
          <FeedEnd onTop={() => window.scrollTo({ top: 0, behavior: 'smooth' })} />
        )}
      </section>

      <RightPanel />
    </div>
  );
}
