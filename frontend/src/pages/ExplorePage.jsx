import { useMemo, useState } from 'react';
import PageArt from '../components/common/SchoolArt';
import { usePosts } from '../context/PostsContext';
import { useProjectFilters } from '../hooks/useProjectFilters';
import { countActiveFilters, filterProjects, projectSkillPool } from '../utils/filterProjects';
import Icon from '../components/common/Icon';
import FilterPanel from '../components/explore/FilterPanel';
import ActiveFilters from '../components/explore/ActiveFilters';
import ProjectCard from '../components/explore/ProjectCard';

import { t as tt, tj } from '../i18n';
export default function ExplorePage() {
  const { posts } = usePosts();
  const { filters, actions } = useProjectFilters();
  const [panelOpen, setPanelOpen] = useState(false);

  const results = useMemo(() => filterProjects(posts, filters), [posts, filters]);
  const activeCount = countActiveFilters(filters);

  return (
    <div className="explore">
      <header className="explore__head">
        <div>
          <h1>{tt('exp.title')}</h1>
          <p>{tt('exp.subtitle')}</p>
          <PageArt kind="projects" motto={tt('exp.motto')} />
        </div>
      </header>

      <div className="explore__searchbar">
        <label className="search-input">
          <Icon name="search" size={19} />
          <input
            type="search"
            placeholder={tt('exp.searchPh')}
            value={filters.query}
            onChange={(e) => actions.setQuery(e.target.value)}
            aria-label={tt('exp.search')}
          />
        </label>
        <button
          type="button"
          className="btn btn--outline explore__filter-toggle"
          aria-expanded={panelOpen}
          onClick={() => setPanelOpen((o) => !o)}
        >
          <Icon name="filter" size={18} /> Filtreler
          {activeCount > 0 && <span className="tabs__count tabs__count--dark">{activeCount}</span>}
        </button>
      </div>

      <ActiveFilters filters={filters} actions={actions} />

      <div className="explore__layout">
        <aside className={`explore__filters card ${panelOpen ? 'is-open' : ''}`} aria-label={tt('exp.filters')}>
          <FilterPanel filters={filters} actions={actions} />
        </aside>

        <section className="explore__results" aria-live="polite">
          <p className="explore__count">
            {tj('exp.found', { n: <strong>{results.length}</strong> })}
            {filters.skills.length > 0 && ` · ${tt('exp.sorted')}`}
          </p>

          {results.length === 0 ? (
            <div className="empty card">
              <span className="empty__icon">
                <Icon name="search" size={28} />
              </span>
              <h3>{tt('exp.none')}</h3>
              <p>
                {tt('exp.noneText')}
              </p>
              <button type="button" className="btn btn--primary btn--sm" onClick={actions.clearAll}>
                {tt('exp.clear')}
              </button>
            </div>
          ) : (
            <div className="project-grid">
              {results.map(({ project, matched }) => (
                <ProjectCard key={project.id} project={project} matchedSkills={matched} />
              ))}
            </div>
          )}
        </section>
      </div>
    </div>
  );
}
