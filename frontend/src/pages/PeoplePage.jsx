import { useEffect, useRef, useState } from 'react';
import PageArt from '../components/common/SchoolArt';
import { Link, useSearchParams } from 'react-router-dom';
import { useAuth } from '../context/AuthContext';
import { searchPeople } from '../services/people';
import Avatar from '../components/common/Avatar';
import Icon from '../components/common/Icon';
import FounderBadge from '../components/common/FounderBadge';
import { FollowButton, FollowSuggestions } from '../components/social/FollowKit';

import { t as tt, tc } from '../i18n';
import { tn } from '../i18n/names';
const PAGE = 30;
const RECENT_KEY = (id) => `son-aramalar:${id}`;
const FILTERS = [
  { id: 'all', get label() { return tt('common.all'); } },
  { id: 'dept', get label() { return tt('sp.myDept'); } },
  { id: 'faculty', get label() { return tt('ppl.myFaculty'); } },
  { id: 'student', get label() { return tt('ppl.students'); } },
  { id: 'academic', label: 'Akademisyenler' },
  { id: 'club_rep', get label() { return tt('ppl.reps'); } },
];

/** Kişi arama (Instagram/LinkedIn "Kişiler"): ad, bölüm, başlık, beceri; filtreler; son aramalar; öneriler. */
export default function PeoplePage() {
  const { user, cacheProfiles } = useAuth();
  const [params, setParams] = useSearchParams();
  const [q, setQ] = useState(params.get('q') || '');
  const [filter, setFilter] = useState('all');
  const [rows, setRows] = useState(null);
  const [more, setMore] = useState(false);
  const [busy, setBusy] = useState(false);
  const [recent, setRecent] = useState(() => {
    try { return JSON.parse(localStorage.getItem(RECENT_KEY(user.id)) || '[]'); } catch { return []; }
  });
  const timer = useRef(null);
  const nextFrom = useRef(0);
  const reqId = useRef(0);

  const term = q.trim();
  const active = Boolean(term) || filter !== 'all';

  const run = async (from = 0) => {
    const id = ++reqId.current;
    setBusy(true);
    // Bölüm / fakülte filtresinde arama terimi yoksa bölüm adıyla ara
    const query = term || (filter === 'dept' ? user.department : filter === 'faculty' ? user.faculty : '');
    const list = await searchPeople(query, { limit: PAGE, offset: from }).catch(() => []);
    if (id !== reqId.current) return;
    const filtered = list.filter((p) => {
      if (filter === 'dept') return p.department && p.department === user.department;
      if (filter === 'faculty') return p.faculty && p.faculty === user.faculty;
      if (['student', 'academic', 'club_rep'].includes(filter)) return p.role === filter;
      return true;
    });
    cacheProfiles(filtered.map((p) => ({ id: p.id, name: p.name, headline: p.headline, role: p.role, faculty: p.faculty, department: p.department, year: p.year, avatar_url: p.avatar, skills: p.skills })));
    setRows((prev) => (from ? [...(prev || []), ...filtered] : filtered));
    nextFrom.current = from + list.length;
    setMore(list.length === PAGE);
    setBusy(false);
  };

  useEffect(() => {
    clearTimeout(timer.current);
    if (!active) { setRows(null); return undefined; }
    timer.current = setTimeout(() => run(0), term ? 250 : 0);
    return () => clearTimeout(timer.current);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [term, filter]);

  useEffect(() => {
    const t = setTimeout(() => setParams(term ? { q: term } : {}, { replace: true }), 400);
    return () => clearTimeout(t);
  }, [term, setParams]);

  const remember = (p) => {
    const next = [{ id: p.id, name: p.name, avatar: p.avatar, headline: p.headline }, ...recent.filter((r) => r.id !== p.id)].slice(0, 8);
    setRecent(next);
    try { localStorage.setItem(RECENT_KEY(user.id), JSON.stringify(next)); } catch { /* yoksay */ }
  };
  const clearRecent = () => { setRecent([]); try { localStorage.removeItem(RECENT_KEY(user.id)); } catch { /* yoksay */ } };

  return (
    <div className="people">
      <header className="people__head">
        <h1>{tt('fx.people')}</h1>
        <p className="muted">{tt('ppl.subtitle')}</p>
        <PageArt kind="people" motto={tt('ppl.motto')} />
      </header>

      <div className="people__search card">
        <label className="pp__search">
          <Icon name="search" size={18} />
          <input type="search" value={q} onChange={(e) => setQ(e.target.value)} placeholder={tt('ppl.searchPh')} aria-label={tt('ppk.search')} autoComplete="off" autoFocus />
          {busy && <span className="spinner spinner--sm" aria-hidden="true" />}
          {q && <button type="button" className="icon-btn" onClick={() => setQ('')} aria-label={tt('dm.clearSearch')}><Icon name="x" size={16} /></button>}
        </label>
        <div className="people__filters" role="group" aria-label="Filtre">
          {FILTERS.map((f) => (
            <button key={f.id} type="button" className={`chip ${filter === f.id ? 'is-on' : ''}`} onClick={() => setFilter(f.id)} aria-pressed={filter === f.id}
              disabled={(f.id === 'dept' && !user.department) || (f.id === 'faculty' && !user.faculty)}>
              {f.label}
            </button>
          ))}
        </div>
      </div>

      {!active && (
        <>
          {recent.length > 0 && (
            <section className="card people__recent">
              <header className="sugg__head"><h2>Son aramalar</h2><button type="button" className="link-btn" onClick={clearRecent}>Temizle</button></header>
              <ul className="people__recent-list">
                {recent.map((r) => (
                  <li key={r.id}>
                    <Link to={`/profil/${r.id}`} className="people__recent-item">
                      <Avatar user={r} size={56} />
                      <span>{r.name.split(' ')[0]}</span>
                    </Link>
                  </li>
                ))}
              </ul>
            </section>
          )}
          <FollowSuggestions limit={12} variant="rail" title={tt('ppl.forYou')} />
        </>
      )}

      {active && rows !== null && (
        <section className="card people__results" aria-live="polite">
          {rows.length === 0 && !busy ? (
            <div className="empty">
              <span className="empty__icon"><Icon name="search" size={26} /></span>
              <h3>{tt('ppl.noResults')}</h3>
              <p>{tt('ppl.noResultsText')}</p>
            </div>
          ) : (
            <ul className="people__list">
              {rows.map((p) => (
                <li key={p.id} className="people__row">
                  <Link to={`/profil/${p.id}`} className="people__who" onClick={() => remember(p)}>
                    <Avatar user={p} size={56} />
                    <span className="people__txt">
                      <strong>{p.name} <FounderBadge userId={p.id} compact /></strong>
                      <small>{p.headline || (p.role ? tt(`role.${p.role}`) : '')}</small>
                      <small className="people__meta">{[tn(p.department), tn(p.year)].filter(Boolean).join(' · ')}{p.followers ? ` · ${p.followers} ${tc('prof.lblFollowers', p.followers)}` : ''}</small>
                      {p.skills?.length > 0 && <span className="people__skills">{p.skills.slice(0, 3).map((s) => <i key={s}>{tn(s)}</i>)}</span>}
                    </span>
                  </Link>
                  <div className="people__acts">
                    <FollowButton userId={p.id} />
                    <Link to={`/mesajlar/${p.id}`} className="btn btn--outline btn--sm" aria-label={tt('ppl.messageTo', { ad: p.name })}><Icon name="send" size={14} /></Link>
                  </div>
                </li>
              ))}
            </ul>
          )}
          {more && !busy && <button type="button" className="btn btn--outline btn--block" onClick={() => run(nextFrom.current)}>{tt('common.showMore')}</button>}
        </section>
      )}
    </div>
  );
}
