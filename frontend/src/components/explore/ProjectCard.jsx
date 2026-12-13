import { Link } from 'react-router-dom';
import { PROJECT_STATUSES } from '../../services/mockData';
import { useAuth } from '../../context/AuthContext';
import { usePosts } from '../../context/PostsContext';
import Avatar from '../common/Avatar';
import Icon from '../common/Icon';
import ProjectImage from '../common/ProjectImage';
import FounderBadge from '../common/FounderBadge';

import { tn } from '../../i18n/names';
import { tc } from '../../i18n';
/** Kompakt proje kartı (Keşfet, Profil ve Benzer Projeler listelerinde kullanılır). */
export default function ProjectCard({ project, matchedSkills = [] }) {
  const { getUser } = useAuth();
  const { isLiked } = usePosts();
  const owner = getUser(project.ownerId);
  const recruiting = project.status === PROJECT_STATUSES.RECRUITING;
  const openRoles = project.lookingFor.reduce((sum, r) => sum + r.count, 0);

  return (
    <Link to={`/proje/${project.id}`} className="project-card">
      <div className="project-card__media">
        <ProjectImage project={project} />
        <span className="post-card__type">{tn(project.type)}</span>
        <span className={`post-card__status ${recruiting ? 'is-recruiting' : ''}`}>
          {recruiting ? tc('pc.seeking', openRoles) : tn(project.status)}
        </span>
      </div>

      <div className="project-card__body">
        {matchedSkills.length > 0 && (
          <span className="project-card__match">
            <Icon name="sparkles" size={14} /> {tc('pcard.matched', matchedSkills.length)}
          </span>
        )}
        <h3>{project.title}</h3>
        <p>{project.summary}</p>

        <ul className="tag-list">
          {project.tags.map((tag) => (
            <li key={tag}>
              <span className={`tag ${matchedSkills.includes(tag) ? 'tag--match' : ''}`}>#{tn(tag)}</span>
            </li>
          ))}
        </ul>

        <footer className="project-card__footer">
          {owner && (
            <span className="project-card__owner">
              <Avatar user={owner} size={26} />
              <span>
                <strong>{owner.name}</strong> <FounderBadge userId={owner.id} short />
                <small>{tn(project.department)}</small>
              </span>
            </span>
          )}
          <span className="project-card__likes">
            <Icon name="heart" size={16} filled={isLiked(project.id)} />
            {project.likes + (isLiked(project.id) ? 1 : 0)}
          </span>
        </footer>
      </div>
    </Link>
  );
}
