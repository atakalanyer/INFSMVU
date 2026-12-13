import { useEffect, useState } from 'react';
import { Link, useNavigate, useParams } from 'react-router-dom';
import { useSocial } from '../context/SocialContext';
import SocialPostCard from '../components/social/SocialPostCard';
import Icon from '../components/common/Icon';

import { t as tt } from '../i18n';
/** Tek gönderi sayfası (bildirim ve paylaşım bağlantıları buraya gelir). */
export default function PostPage() {
  const { postId } = useParams();
  const { byId, fetchPost } = useSocial();
  const navigate = useNavigate();
  const [state, setState] = useState('loading'); // loading | ok | missing | error
  const post = byId[postId];

  useEffect(() => {
    let alive = true;
    setState('loading');
    fetchPost(postId)
      .then((p) => { if (alive) setState(p ? 'ok' : 'missing'); })
      .catch(() => { if (alive) setState('error'); });
    return () => { alive = false; };
  }, [postId, fetchPost]);

  if (state === 'loading' && !post) return <div className="boot-loader boot-loader--inline"><span className="spinner spinner--lg" /></div>;

  if (!post) {
    return (
      <div className="empty card">
        <span className="empty__icon"><Icon name="alert" size={28} /></span>
        <h3>{state === 'error' ? tt('soc.postLoad') : tt('np.notFound')}</h3>
        <p>{state === 'error' ? tt('pst.checkConn') : tt('pst.maybeDeleted')}</p>
        <Link to="/" className="btn btn--primary btn--sm">{tt('prof.backToFeed')}</Link>
      </div>
    );
  }

  return (
    <div className="postpage">
      <button type="button" className="link-btn postpage__back" onClick={() => (window.history.length > 1 ? navigate(-1) : navigate('/'))}>
        <Icon name="chevronLeft" size={16} /> Geri
      </button>
      <SocialPostCard post={post} defaultOpenComments onDeleted={() => navigate('/', { replace: true })} />
    </div>
  );
}
