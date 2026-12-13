import { useEffect, useMemo, useRef, useState } from 'react';
import { Link, useNavigate, useParams, useSearchParams } from 'react-router-dom';
import { PROJECT_STATUSES } from '../services/mockData';
import { useAuth } from '../context/AuthContext';
import { usePosts } from '../context/PostsContext';
import { projectSkillPool } from '../utils/filterProjects';
import { timeAgo } from '../utils/format';
import Avatar from '../components/common/Avatar';
import Icon from '../components/common/Icon';
import ProjectImage from '../components/common/ProjectImage';
import RoleBadge from '../components/common/RoleBadge';
import ApplyModal from '../components/project/ApplyModal';
import CommentSection from '../components/feed/CommentSection';
import ProjectCard from '../components/explore/ProjectCard';
import ContactModal from '../components/common/ContactModal';
import ShareDialog from '../components/common/ShareDialog';
import ApplicationsInbox from '../components/project/ApplicationsInbox';
import TeamChat from '../components/project/TeamChat';
import FounderBadge from '../components/common/FounderBadge';

import { t as tt, tc } from '../i18n';
import { tn } from '../i18n/names';
export default function ProjectDetailPage() {
  const { projectId } = useParams();
  const navigate = useNavigate();
  const { user, getUser } = useAuth();
  const { posts, isLiked, isSaved, toggleLike, toggleSave, hasApplied, applicationStatus, fetchProject, deletePost, updateStatus } = usePosts();
  const [searchParams] = useSearchParams();
  const chatRef = useRef(null);
  const [statusMsg, setStatusMsg] = useState('');

  const [modal, setModal] = useState({ open: false, role: '' });
  const [contactOpen, setContactOpen] = useState(false);
  const [shareOpen, setShareOpen] = useState(false);
  const [lookup, setLookup] = useState('idle');

  const project = posts.find((p) => p.id === projectId);

  // Listede yoksa (doğrudan bağlantı) veritabanından getir
  useEffect(() => {
    if (project || lookup !== 'idle') return;
    setLookup('loading');
    fetchProject(projectId).finally(() => setLookup('done'));
  }, [project, projectId, lookup, fetchProject]);

  const related = useMemo(() => {
    if (!project) return [];
    const pool = projectSkillPool(project);
    return posts
      .filter((p) => p.id !== project.id)
      .map((p) => ({ p, score: [...projectSkillPool(p)].filter((s) => pool.has(s)).length }))
      .filter((x) => x.score > 0)
      .sort((a, b) => b.score - a.score)
      .slice(0, 3)
      .map((x) => x.p);
  }, [posts, project]);

  useEffect(() => {
    if (project && searchParams.get('sohbet') && chatRef.current) chatRef.current.scrollIntoView({ behavior: 'smooth', block: 'start' });
  }, [project, searchParams]);

  if (!project && lookup !== 'done') {
    return <div className="boot-loader boot-loader--inline"><span className="spinner spinner--lg" /></div>;
  }

  if (!project) {
    return (
      <div className="empty card detail-empty">
        <span className="empty__icon">
          <Icon name="search" size={28} />
        </span>
        <h3>{tt('pd.notFound')}</h3>
        <p>{tt('pd.notFoundText')}</p>
        <Link to="/kesfet" className="btn btn--primary btn--sm">
          {tt('rp.student.cta')}
        </Link>
      </div>
    );
  }

  const owner = getUser(project.ownerId);
  const advisor = project.advisorId && project.advisorId !== project.ownerId ? getUser(project.advisorId) : null;
  const isOwner = user.id === project.ownerId;
  const isMember = project.team.some((m) => m.userId === user.id);
  const recruiting = project.status === PROJECT_STATUSES.RECRUITING;
  const applied = hasApplied(project.id);
  const liked = isLiked(project.id);
  const saved = isSaved(project.id);

  const openModal = (mode, role = '') => (mode === 'contact' ? setContactOpen(true) : setModal({ open: true, role }));
  const closeModal = () => setModal((m) => ({ ...m, open: false }));

  return (
    <div className="detail">
      <button type="button" className="link-btn detail__back" onClick={() => navigate(-1)}>
        ← Geri
      </button>

      <div className="detail__layout">
        <article className="detail__main">
          <div className="detail__hero">
            <ProjectImage project={project} />
            <span className="post-card__type">{project.type}</span>
            <span className={`post-card__status ${recruiting ? 'is-recruiting' : ''}`}>{project.status}</span>
          </div>

          <header className="detail__head">
            <h1>{project.title}</h1>
            <div className="detail__actions">
              <button
                type="button"
                className={`action-btn ${liked ? 'is-liked' : ''}`}
                onClick={() => toggleLike(project.id)}
                aria-pressed={liked}
                aria-label={liked ? tt('pc.unlike') : tt('rx.like')}
              >
                <Icon name="heart" size={24} filled={liked} />
              </button>
              <button
                type="button"
                className={`action-btn ${saved ? 'is-saved' : ''}`}
                onClick={() => toggleSave(project.id)}
                aria-pressed={saved}
                aria-label={saved ? tt('post.unsave') : tt('common.save')}
              >
                <Icon name="bookmark" size={24} filled={saved} />
              </button>
              <button type="button" className="action-btn" onClick={() => setShareOpen(true)} aria-label={tt('post.share')}>
                <Icon name="share" size={23} />
              </button>
            </div>
          </header>

          <ul className="tag-list detail__tags">
            {project.tags.map((tag) => (
              <li key={tag}>
                <Link to={`/kesfet?skill=${encodeURIComponent(tag)}`} className="tag">
                  #{tn(tag)}
                </Link>
              </li>
            ))}
          </ul>

          <section className="detail-section">
            <h2>
              <Icon name="target" size={20} /> {tt('pd.goal')}
            </h2>
            <p className="detail-goal">{project.goal}</p>
          </section>

          <section className="detail-section">
            <h2>{tt('pd.about')}</h2>
            <p>{project.description}</p>
          </section>

          <section className="detail-section">
            <h2>{tt('pd.tech')}</h2>
            <ul className="tag-list tag-list--flush">
              {project.technologies.map((tech) => (
                <li key={tech}>
                  <span className="tech-pill">{tech}</span>
                </li>
              ))}
            </ul>
          </section>

          {project.deliverables?.length > 0 && (
          <section className="detail-section">
              <h2>{tt('pd.deliverables')}</h2>
              <ul className="deliverables">
                {project.deliverables.map((d) => (
                  <li key={d}>
                    <Icon name="check" size={18} /> {d}
                  </li>
                ))}
              </ul>
            </section>
          )}

          <section className="detail-section">
            <h2>
              <Icon name="users" size={20} /> {tt('pd.team')}
            </h2>
            <ul className="team-grid">
              {project.team.map((member) => {
                const person = getUser(member.userId);
                if (!person) return null;
                return (
                  <li key={member.userId}>
                    <Link to={`/profil/${person.id}`} className="team-member">
                      <Avatar user={person} size={48} />
                      <div>
                        <strong>{person.name}</strong> <FounderBadge userId={person.id} compact />
                        <small>{member.role || tt('pd.teamMember')}</small>
                        <small>{tn(person.department)}</small>
                      </div>
                    </Link>
                  </li>
                );
              })}
            </ul>
          </section>

          <section className="detail-section">
            <h2>
              <Icon name="briefcase" size={20} /> {tt('pd.roles')}
            </h2>
            {project.lookingFor.length === 0 ? (
              <p className="muted">{tt('pd.noRoles')}</p>
            ) : (
              <ul className="role-cards">
                {project.lookingFor.map((r) => (
                  <li key={r.role} className="role-card">
                    <div>
                      <strong>{r.role}</strong>
                      <span>{tc('pd.people', r.count)}</span>
                      <ul className="tag-list tag-list--flush">
                        {r.skills.map((s) => (
                          <li key={s}>
                            <span className="tag">{tn(s)}</span>
                          </li>
                        ))}
                      </ul>
                    </div>
                    {!isOwner && !isMember && !applied && recruiting && (
                      <button type="button" className="btn btn--outline btn--sm" onClick={() => openModal('join', r.role)}>
                        {tt('pd.applyRole')}
                      </button>
                    )}
                  </li>
                ))}
              </ul>
            )}
          </section>

          {isOwner && <ApplicationsInbox project={project} />}

          {(isOwner || isMember) && (
            <section className="detail-section" ref={chatRef} id="ekip-sohbeti">
              <h2>
                <Icon name="comment" size={20} /> {tt('pd.teamChat')}
              </h2>
              <p className="muted" style={{ marginTop: -4 }}>{tt('pd.teamChatInfo')}</p>
              <TeamChat project={project} />
            </section>
          )}

          <section className="detail-section detail-section--flush">
            <h2>{tt('pc.comments')} ({project.commentCount})</h2>
            <div className="detail__comments">
              <CommentSection post={project} open onOpen={() => {}} />
            </div>
          </section>
        </article>

        <aside className="detail__side">
          <div className="card side-card">
            <h3>{isOwner ? tt('pd.yours') : isMember ? tt('pd.memberOf') : tt('pd.join')}</h3>
            <p className="muted">
              {isOwner
                ? tt('pd.ownerInfo')
                : isMember
                ? tt('pd.memberInfo')
                : recruiting
                ? tc('pd.openPositions', project.lookingFor.reduce((s, r) => s + r.count, 0))
                : tt('pd.notRecruiting')}
            </p>

            {isOwner && (
              <label className="select-field" style={{ margin: '12px 0' }}>
                <span>{tt('pd.status')}</span>
                <select
                  value={project.status}
                  onChange={async (e) => {
                    setStatusMsg('');
                    try { await updateStatus(project.id, e.target.value); setStatusMsg(tt('pd.statusUpdated')); }
                    catch (err) { setStatusMsg(err.message); }
                  }}
                >
                  {Object.values(PROJECT_STATUSES).map((st) => <option key={st} value={st}>{tn(st)}</option>)}
                </select>
                {statusMsg && <small className="muted">{statusMsg}</small>}
                {project.status === PROJECT_STATUSES.DONE && <small className="muted">{tt('pd.doneInfo')}</small>}
              </label>
            )}
            {isOwner && (
              <div className="side-card__buttons">
                <Link to={`/proje/${project.id}/duzenle`} className="btn btn--primary btn--block">
                  <Icon name="edit" size={18} /> {tt('pd.edit')}
                </Link>
                <button type="button" className="btn btn--outline btn--block" onClick={async () => { if (window.confirm(tt('pd.deleteConfirm'))) { await deletePost(project.id); navigate('/'); } }}>
                  <Icon name="trash" size={18} /> Projeyi sil
                </button>
              </div>
            )}
            {!isOwner && !isMember && (
              <div className="side-card__buttons">
                {recruiting && (
                  <button
                    type="button"
                    className="btn btn--primary btn--block"
                    disabled={applied}
                    onClick={() => openModal('join')}
                  >
                    <Icon name={applied ? 'check' : 'users'} size={18} />
                    {applied ? (applicationStatus(project.id) === 'accepted' ? tt('pd.accepted') : tt('pd.applied')) : tt('pd.joinBtn')}
                  </button>
                )}
                <button type="button" className="btn btn--outline btn--block" onClick={() => openModal('contact')}>
                  <Icon name="mail" size={18} /> {tt('pd.contact')}
                </button>
              </div>
            )}
          </div>

          {owner && (
            <div className="card side-card">
              <h3>{tt('pd.owner')}</h3>
              <Link to={`/profil/${owner.id}`} className="owner-row">
                <Avatar user={owner} size={52} ring />
                <div>
                  <strong>{owner.name}</strong> <FounderBadge userId={owner.id} />
                  <small>
                    {tn(owner.department)} · {tn(owner.year)}
                  </small>
                  <RoleBadge role={owner.role} />
                </div>
              </Link>
              {advisor && (
                <Link to={`/profil/${advisor.id}`} className="owner-row owner-row--sub">
                  <Avatar user={advisor} size={36} />
                  <div>
                    <small>{tt('pd.advisor')}</small>
                    <strong>{advisor.name}</strong>
                  </div>
                </Link>
              )}
            </div>
          )}

          <div className="card side-card">
            <h3>{tt('pd.info')}</h3>
            <dl className="facts">
              <div>
                <dt>{tt('pd.type')}</dt>
                <dd>{tn(project.type)}</dd>
              </div>
              <div>
                <dt>{tt('pd.dept')}</dt>
                <dd>{tn(project.department)}</dd>
              </div>
              <div>
                <dt>{tt('adm.fb.status')}</dt>
                <dd>{tn(project.status)}</dd>
              </div>
              <div>
                <dt>{tt('pd.shared')}</dt>
                <dd>{timeAgo(project.createdAt)}</dd>
              </div>
            </dl>
          </div>
        </aside>
      </div>

      {related.length > 0 && (
        <section className="detail-related">
          <h2>{tt('pd.related')}</h2>
          <div className="project-grid project-grid--three">
            {related.map((p) => (
              <ProjectCard key={p.id} project={p} />
            ))}
          </div>
        </section>
      )}

      <ApplyModal open={modal.open} onClose={closeModal} project={project} owner={owner} initialRole={modal.role} />
      <ContactModal
        open={contactOpen}
        onClose={() => setContactOpen(false)}
        person={owner}
        subject={tt('pd.contactSubject', { x: project.title })}
        defaultText={`${tt('pd.contactText', { ad: owner?.name?.split(' ')[0] || '', x: project.title })} `}
      />
      <ShareDialog
        open={shareOpen}
        onClose={() => setShareOpen(false)}
        url={`${window.location.origin}/paylas/proje/${project.id}`}
        title={project.title}
        text={tt('pc.shareText', { x: `${project.summary.slice(0, 100)}…` })}
      />
    </div>
  );
}
