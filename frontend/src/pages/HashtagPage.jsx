import { useEffect, useState } from 'react';
import PageArt from '../components/common/SchoolArt';
import { Link, useParams } from 'react-router-dom';
import { useSocial } from '../context/SocialContext';
import SocialPostCard from '../components/social/SocialPostCard';
import Icon from '../components/common/Icon';

import { t as tt, tc } from '../i18n';
/** #etiket sayfası: etiketi içeren gönderiler. */
export default function HashtagPage() {
  const { tag } = useParams();
  const { fetchByTag, byId } = useSocial();
  const [ids, setIds] = useState([]);
  const [more, setMore] = useState(false);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const t = decodeURIComponent(tag || '');

  useEffect(() => {
    let live = true;
    setLoading(true); setError(''); setIds([]);
    fetchByTag(t).then((r) => { if (live) { setIds(r.ids); setMore(r.more); } })
      .catch((e) => live && setError(e.message)).finally(() => live && setLoading(false));
    return () => { live = false; };
  }, [t, fetchByTag]);

  const loadMore = async () => {
    setLoading(true);
    try { const r = await fetchByTag(t, { from: ids.length }); setIds((p) => [...new Set([...p, ...r.ids])]); setMore(r.more); } catch (e) { setError(e.message); }
    setLoading(false);
  };

  return (
    <div className="tagpage">
      <header className="card tagpage__head">
        <span className="tagpage__icon"><Icon name="trendingUp" size={22} /></span>
        <div><h1>#{t}</h1><p className="muted">{loading && !ids.length ? tt('common.loading') : `${tc('pp.count', ids.length)}${more ? '+' : ''}`}</p></div>
        <Link to="/gonderi-ekle" className="btn btn--primary btn--sm">{tt('hs.shareWith')}</Link>
        <PageArt kind="tag" className="page-art--corner" />
      </header>
      {error && <p className="field__error" role="alert">{error}</p>}
      {!loading && !error && ids.length === 0 && <div className="card empty"><p>{tt('hs.none')}</p></div>}
      <div className="tagpage__list">
        {ids.map((id) => (byId[id] ? <SocialPostCard key={id} post={byId[id]} /> : null))}
      </div>
      {more && <button type="button" className="btn btn--outline" onClick={loadMore} disabled={loading}>{loading ? tt('common.loading') : tt('common.showMore')}</button>}
    </div>
  );
}
