import { useEffect, useState } from 'react';
import PageArt from '../components/common/SchoolArt';
import { Link } from 'react-router-dom';
import { supabase } from '../lib/supabase';
import { PROJECT_SELECT, toProject } from '../lib/mappers';
import { usePosts } from '../context/PostsContext';
import { useAuth } from '../context/AuthContext';
import ProjectCard from '../components/explore/ProjectCard';
import ProjectImage from '../components/common/ProjectImage';
import Avatar from '../components/common/Avatar';
import Icon from '../components/common/Icon';
import { PROJECT_STATUSES } from '../services/mockData';
import FounderBadge from '../components/common/FounderBadge';

import { t as tt, tc } from '../i18n';
/** Vitrin: haftanın projesi ve tamamlanan projeler. Tamamen veritabanındaki gerçek verilerden oluşur. */
export default function ShowcasePage() {
  const { attachProfiles } = usePosts();
  const { getUser } = useAuth();
  const [weekly, setWeekly] = useState(null);
  const [done, setDone] = useState([]);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    let alive = true;
    (async () => {
      const list = [];
      try {
        const { data: id } = await supabase.rpc('weekly_project_id');
        if (id) {
          const { data } = await supabase.from('projects').select(PROJECT_SELECT).eq('id', id).maybeSingle();
          if (data) list.push(toProject(data));
        }
      } catch { /* ek-2 çalıştırılmadıysa haftanın projesi gösterilmez */ }
      const { data: finished } = await supabase
        .from('projects').select(PROJECT_SELECT).eq('status', PROJECT_STATUSES.DONE)
        .order('created_at', { ascending: false }).limit(30);
      const doneList = (finished || []).map(toProject);
      await attachProfiles([...list, ...doneList]);
      if (!alive) return;
      setWeekly(list[0] || null);
      setDone(doneList);
      setLoading(false);
    })();
    return () => { alive = false; };
  }, [attachProfiles]);

  if (loading) return <div className="boot-loader boot-loader--inline"><span className="spinner spinner--lg" /></div>;

  const owner = weekly ? getUser(weekly.ownerId) : null;

  return (
    <div className="showcase">
      <header className="page-head">
        <h1>Vitrin</h1>
        <p className="muted">{tt('sc.subtitle')}</p>
        <PageArt kind="showcase" motto={tt('sc.motto')} />
      </header>

      {weekly && (
        <Link to={`/proje/${weekly.id}`} className="showcase__hero card">
          <div className="showcase__hero-media"><ProjectImage project={weekly} /></div>
          <div className="showcase__hero-body">
            <span className="showcase__badge"><Icon name="sparkles" size={14} /> {tt('fx.weekly')}</span>
            <h2>{weekly.title}</h2>
            <p>{weekly.summary}</p>
            {owner && (
              <span className="showcase__owner"><Avatar user={owner} size={28} /> {owner.name} <FounderBadge userId={owner.id} short /></span>
            )}
            <span className="showcase__meta"><Icon name="heart" size={14} /> {tc('pc.likes', weekly.likes)} · {tc('sc.comments', weekly.commentCount)}</span>
          </div>
        </Link>
      )}

      <section>
        <h2 className="showcase__title">{tt('sc.completed')}</h2>
        {done.length === 0 ? (
          <div className="empty card">
            <span className="empty__icon"><Icon name="check" size={28} /></span>
            <h3>{tt('sc.none')}</h3>
            <p>{tt('sc.noneText')}</p>
            <Link to="/yeni-proje" className="btn btn--primary btn--sm">{tt('npj.newTitle')}</Link>
          </div>
        ) : (
          <div className="project-grid project-grid--three">
            {done.map((p) => <ProjectCard key={p.id} project={p} />)}
          </div>
        )}
      </section>
    </div>
  );
}
