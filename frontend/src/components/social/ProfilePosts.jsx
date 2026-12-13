import { useCallback, useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { useSocial } from '../../context/SocialContext';
import Icon from '../common/Icon';
import SocialPostCard from './SocialPostCard';

import { t, tc } from '../../i18n';
/** Izgaradaki tek kare (Instagram profili gibi). Yazı gönderileri de görünür (renkli yazı karesi). */
function GridTile({ post }) {
  const cover = post.images[0] || post.poster || '';
  const label = post.body?.slice(0, 60) || (post.video ? t('pp.videoPost') : t('pp.photoPost'));
  return (
    <Link to={`/gonderi/${post.id}`} className={`ptile ${cover ? '' : 'ptile--text'}`} aria-label={t('pp.open', { x: label })}>
      {cover ? (
        <img src={cover} alt={post.media?.[0]?.alt || ''} loading="lazy" />
      ) : post.video ? (
        <span className="ptile__blank"><Icon name="video" size={30} /></span>
      ) : (
        <span className="ptile__text">
          {post.poll ? <><Icon name="target" size={16} /> {post.poll.q}</> : post.projectId && !post.body ? <><Icon name="briefcase" size={16} /> {t('pp.projectShare')}</> : post.body.slice(0, 140)}
        </span>
      )}
      {post.pinned && <span className="ptile__pin" aria-label={t('pp.pinned')}><Icon name="target" size={15} /></span>}
      {!post.pinned && post.video && <span className="ptile__kind" aria-label={t('pp.video')}><Icon name="video" size={16} /></span>}
      {!post.pinned && post.images.length > 1 && <span className="ptile__kind" aria-label={tc('pp.photos', post.images.length)}><Icon name="layers" size={16} /></span>}
      <span className="ptile__hover">
        {!post.hideLikes && <span><Icon name="heart" size={17} filled /> {post.likes}</span>}
        <span><Icon name="comment" size={17} filled /> {post.commentCount}</span>
      </span>
    </Link>
  );
}

const EMPTY = {
  own: (me) => ({ icon: 'camera', title: me ? t('pp.emptyOwnMe') : t('pp.emptyOwn'), text: me ? t('pp.emptyOwnMeText') : t('pp.emptyOwnText') }),
  tagged: (me) => ({ icon: 'users', title: me ? t('pp.emptyTagMe') : t('pp.emptyTag'), text: me ? t('pp.emptyTagMeText') : t('pp.emptyTagText') }),
  saved: () => ({ icon: 'bookmark', title: t('prof.tab.saved'), text: t('pp.emptySavedText') }),
};

/**
 * Profil gönderileri. source: own | tagged | saved. Görünüm: ızgara (Instagram) ya da liste (LinkedIn).
 */
export default function ProfilePosts({ profileId, isMe, source = 'own', onCount }) {
  const { fetchUserPosts, fetchTagged, fetchSaved, byId } = useSocial();
  const [ids, setIds] = useState([]);
  const [more, setMore] = useState(false);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [view, setView] = useState(() => {
    try { return localStorage.getItem('profil:gorunum') || 'grid'; } catch { return 'grid'; }
  });

  const load = useCallback(
    async (from = 0) => {
      setLoading(true); setError('');
      try {
        let res;
        if (source === 'saved') res = { ids: await fetchSaved(), more: false };
        else if (source === 'tagged') res = await fetchTagged(profileId, { from });
        else res = await fetchUserPosts(profileId, { from });
        setIds((prev) => (from === 0 ? res.ids : [...new Set([...prev, ...res.ids])]));
        setMore(res.more);
      } catch (e) { setError(e.message); }
      setLoading(false);
    },
    [fetchUserPosts, fetchTagged, fetchSaved, profileId, source]
  );

  useEffect(() => { setIds([]); load(0); }, [profileId, source, load]);

  const visible = ids.filter((id) => byId[id]);
  // Sabitlenenler her zaman en üstte (kendi gönderilerinde)
  const ordered = source === 'own'
    ? [...visible.filter((id) => byId[id].pinned), ...visible.filter((id) => !byId[id].pinned)]
    : visible;
  useEffect(() => { if (!loading && source === 'own') onCount?.(visible.length, more); }, [visible.length, more, loading, source]); // eslint-disable-line react-hooks/exhaustive-deps

  const pickView = (v) => { setView(v); try { localStorage.setItem('profil:gorunum', v); } catch { /* yoksay */ } };
  const empty = EMPTY[source](isMe);

  return (
    <section aria-label={t('prof.tab.posts')} className="ppost">
      {ordered.length > 0 && (
        <div className="ppost__bar">
          <span className="muted">{source === 'saved' ? t('pp.onlyYou') : `${tc('pp.count', ordered.length)}${more ? '+' : ''}`}</span>
          <div className="seg" role="group" aria-label={t('pp.view')}>
            <button type="button" className={view === 'grid' ? 'is-on' : ''} onClick={() => pickView('grid')} aria-pressed={view === 'grid'} aria-label={t('pp.gridView')} title={t('pp.grid')}><Icon name="grid" size={17} /></button>
            <button type="button" className={view === 'list' ? 'is-on' : ''} onClick={() => pickView('list')} aria-pressed={view === 'list'} aria-label={t('pp.listView')} title={t('pp.list')}><Icon name="menu" size={17} /></button>
          </div>
        </div>
      )}
      {error && <p className="field__error" role="alert">{error}</p>}
      {!loading && ordered.length === 0 && !error && (
        <div className="empty card">
          <span className="empty__icon"><Icon name={empty.icon} size={28} /></span>
          <h3>{empty.title}</h3>
          <p>{empty.text}</p>
          {isMe && source === 'own' && <Link to="/gonderi-ekle" className="btn btn--primary btn--sm"><Icon name="plus" size={15} /> {t('prof.addPost')}</Link>}
        </div>
      )}
      {view === 'grid' && ordered.length > 0 && (
        <div className="pgrid">{ordered.map((id) => <GridTile key={id} post={byId[id]} />)}</div>
      )}
      {view === 'list' && ordered.map((id) => (
        <SocialPostCard key={id} post={byId[id]} showPinned={source === 'own'} onDeleted={(pid) => setIds((p) => p.filter((x) => x !== pid))} />
      ))}
      {loading && <div className="boot-loader boot-loader--inline"><span className="spinner" /></div>}
      {more && !loading && (
        <button type="button" className="btn btn--outline btn--block" onClick={() => load(ids.length)}>{t('common.showMore')}</button>
      )}
    </section>
  );
}
