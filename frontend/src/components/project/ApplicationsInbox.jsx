import { useCallback, useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { usePosts } from '../../context/PostsContext';
import { useAuth } from '../../context/AuthContext';
import { timeAgo } from '../../utils/format';
import Avatar from '../common/Avatar';
import Icon from '../common/Icon';
import FounderBadge from '../common/FounderBadge';

import { tn } from '../../i18n/names';
import { t as tt } from '../../i18n';
const STATUS = { pending: 'Bekliyor', accepted: 'Kabul edildi', rejected: 'Reddedildi' };

/** Proje sahibi için: gelen başvurular, CV'ler, kabul/ret. */
export default function ApplicationsInbox({ project, onChanged }) {
  const { fetchApplicationsFor, reviewApplication, cvLink } = usePosts();
  const { getUser } = useAuth();
  const [list, setList] = useState(null);
  const [error, setError] = useState('');

  const load = useCallback(async () => {
    try { setList(await fetchApplicationsFor(project.id)); } catch (e) { setError(e.message); }
  }, [fetchApplicationsFor, project.id]);
  useEffect(() => { load(); }, [load]);

  const act = async (a, status) => {
    try { await reviewApplication(a.id, status); await load(); onChanged?.(); } catch (e) { setError(e.message); }
  };
  const openCv = async (path) => {
    try { window.open(await cvLink(path), '_blank', 'noopener'); } catch (e) { setError(e.message); }
  };

  const joins = (list || []).filter((a) => a.kind === 'join');
  return (
    <section className="detail-section">
      <h2><Icon name="users" size={20} /> {tt('inb.title')} {joins.filter((a) => a.status === 'pending').length > 0 && <span className="tabs__count">{joins.filter((a) => a.status === 'pending').length}</span>}</h2>
      {error && <p className="field__error" role="alert">{error}</p>}
      {list === null ? <p className="muted">{tt('common.loading')}</p> : joins.length === 0 ? (
        <p className="muted">{tt('inb.none')}</p>
      ) : (
        <ul className="apps">
          {joins.map((a) => {
            const p = getUser(a.applicantId);
            return (
              <li key={a.id} className="apps__item">
                <Link to={`/profil/${p.id}`}><Avatar user={p} size={44} /></Link>
                <div className="apps__body">
                  <strong><Link to={`/profil/${p.id}`}>{p.name}</Link> <FounderBadge userId={p.id} compact /></strong>
                  <small>{tn(p.department)}{p.year ? ` · ${tn(p.year)}` : ''} · {timeAgo(a.createdAt)}{a.role ? ` · ${a.role}` : ''}</small>
                  <p>“{a.message}”</p>
                  <div className="apps__row">
                    <span className={`status-pill status-pill--${a.status}`}>{STATUS[a.status]}</span>
                    {a.cvPath && <button type="button" className="btn btn--outline btn--sm" onClick={() => openCv(a.cvPath)}><Icon name="file" size={15} /> {tt('inb.openCv')}</button>}
                    <Link to={`/mesajlar/${p.id}`} className="btn btn--outline btn--sm"><Icon name="comment" size={15} /> {tt('prof.message')}</Link>
                    {a.status === 'pending' && (
                      <>
                        <button type="button" className="btn btn--primary btn--sm" onClick={() => act(a, 'accepted')}><Icon name="check" size={15} /> {tt('cpn.accept')}</button>
                        <button type="button" className="btn btn--outline btn--sm" onClick={() => act(a, 'rejected')}><Icon name="x" size={15} /> {tt('adm.reps.reject')}</button>
                      </>
                    )}
                  </div>
                </div>
              </li>
            );
          })}
        </ul>
      )}
    </section>
  );
}
