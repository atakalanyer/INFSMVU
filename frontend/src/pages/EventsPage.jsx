import { useEffect, useMemo, useState } from 'react';
import CountUp from '../components/common/CountUp';
import PageArt from '../components/common/SchoolArt';
import { Link, useSearchParams } from 'react-router-dom';
import { useClub } from '../context/ClubContext';
import { CAMPUSES as CAMPUS_LIST, EVENT_CATEGORIES } from '../config/events';
import Icon from '../components/common/Icon';
import EventDetailModal, { isPast } from '../components/club/EventDetailModal';
import EventImage from '../components/club/EventImage';

import { locale, t as tt, tc } from '../i18n';
import { tn } from '../i18n/names';
const ALL = 'Tümü'; // i18n-yok (iç değer; ekranda "Tümü/All")
const CAMPUSES = [ALL, ...CAMPUS_LIST];
const CATEGORIES = [ALL, ...EVENT_CATEGORIES];

export default function EventsPage() {
  const [selectedCampus, setSelectedCampus] = useState(ALL);
  const [selectedCategory, setSelectedCategory] = useState(ALL);
  const [search, setSearch] = useState('');
  const [showPast, setShowPast] = useState(false);
  const [openId, setOpenId] = useState(null);
  const [view, setView] = useState('list');
  const [month, setMonth] = useState(() => { const d = new Date(); return new Date(d.getFullYear(), d.getMonth(), 1); });
  const [onlyMine, setOnlyMine] = useState(false);
  const [params, setParams] = useSearchParams();
  const { allEvents, isRegistered, loading } = useClub();

  // ?etkinlik=ID bağlantısıyla doğrudan detay aç
  useEffect(() => {
    const id = params.get('etkinlik');
    if (id) setOpenId(id);
  }, [params]);

  const close = () => {
    setOpenId(null);
    if (params.get('etkinlik')) { params.delete('etkinlik'); setParams(params, { replace: true }); }
  };

  // Gerçek istatistikler
  const stats = useMemo(() => {
    const upcoming = allEvents.filter((e) => !isPast(e));
    return {
      upcoming: upcoming.length,
      participants: allEvents.reduce((sum, e) => sum + e.registered, 0),
      campuses: new Set(allEvents.map((e) => e.campus).filter(Boolean)).size,
      clubs: new Set(allEvents.map((e) => e.clubId)).size,
    };
  }, [allEvents]);

  const filtered = useMemo(() => {
    const q = search.trim().toLocaleLowerCase('tr-TR');
    return allEvents
      .filter((e) => (view === 'calendar' || showPast ? true : !isPast(e)))
      .filter((e) => !onlyMine || isRegistered(e.id))
      .filter((e) => selectedCampus === ALL || e.campus === selectedCampus)
      .filter((e) => selectedCategory === ALL || e.category === selectedCategory)
      .filter((e) => !q || `${e.title} ${e.description} ${e.club}`.toLocaleLowerCase('tr-TR').includes(q))
      .sort((a, b) => (isPast(a) === isPast(b) ? a.dateISO.localeCompare(b.dateISO) : isPast(a) ? 1 : -1));
  }, [allEvents, selectedCampus, selectedCategory, search, showPast, view, onlyMine, isRegistered]);

  const opened = allEvents.find((e) => e.id === openId);

  return (
    <div className="events-page">
      <section className="events-hero card">
        <PageArt kind="events" tone="dark" />
        <div className="events-hero__content">
          <span className="events-hero__tag"><Icon name="sparkles" size={16} /> {tt('ev.tag')}</span>
          <h1>{tt('ev.title')}</h1>
          <p>{tt('ev.subtitle')}</p>
          <p className="page-motto page-motto--dark"><span aria-hidden="true">✦</span> {tt('ev.motto')}</p>
          <div className="events-hero__stats">
            <div><strong>{stats.upcoming == null ? '–' : <CountUp value={stats.upcoming} />}</strong><span>{tt('ev.st.upcoming')}</span></div>
            <div><strong>{stats.participants == null ? '–' : <CountUp value={stats.participants} />}</strong><span>{tt('ev.st.regs')}</span></div>
            <div><strong>{stats.clubs == null ? '–' : <CountUp value={stats.clubs} />}</strong><span>{tt('ev.st.clubs')}</span></div>
            <div><strong>{stats.campuses == null ? '–' : <CountUp value={stats.campuses} />}</strong><span>{tt('ev.st.campuses')}</span></div>
          </div>
        </div>
      </section>

      <div className="events-filters-bar card">
        <div className="events-search">
          <Icon name="search" size={18} />
          <input type="search" placeholder={tt('ev.searchPh')} value={search} onChange={(e) => setSearch(e.target.value)} aria-label={tt('ev.search')} />
        </div>
        <div className="events-filters">
          <div className="filter-select-group">
            <label htmlFor="f-campus">{tt('cpn.campus')}:</label>
            <select id="f-campus" value={selectedCampus} onChange={(e) => setSelectedCampus(e.target.value)}>
              {CAMPUSES.map((c) => <option key={c} value={c}>{c === ALL ? tt('common.all') : tn(c)}</option>)}
            </select>
          </div>
          <div className="filter-select-group">
            <label htmlFor="f-cat">{tt('adm.fb.category')}:</label>
            <select id="f-cat" value={selectedCategory} onChange={(e) => setSelectedCategory(e.target.value)}>
              {CATEGORIES.map((c) => <option key={c} value={c}>{c === ALL ? tt('common.all') : tn(c)}</option>)}
            </select>
          </div>
          <label className="check-inline"><input type="checkbox" checked={onlyMine} onChange={(e) => setOnlyMine(e.target.checked)} /> {tt('ev.onlyMine')}</label>
          <div className="view-toggle">
            <button type="button" className={`btn btn--sm ${view === 'list' ? 'btn--primary' : 'btn--outline'}`} onClick={() => setView('list')}>{tt('pp.list')}</button>
            <button type="button" className={`btn btn--sm ${view === 'calendar' ? 'btn--primary' : 'btn--outline'}`} onClick={() => setView('calendar')}>{tt('ev.calendar')}</button>
          </div>
          <label className="check-inline"><input type="checkbox" checked={showPast} onChange={(e) => setShowPast(e.target.checked)} /> {tt('ev.showPast')}</label>
        </div>
      </div>

      {view === 'calendar' && <MonthCalendar month={month} setMonth={setMonth} events={filtered} onOpen={setOpenId} />}
      <div className="events-grid" style={view === 'calendar' ? { display: 'none' } : undefined}>
        {filtered.length === 0 ? (
          <div className="empty card" style={{ gridColumn: '1 / -1' }}>
            <span className="empty__icon"><Icon name="calendar" size={32} /></span>
            <h3>{loading ? tt('ev.loading') : allEvents.length === 0 ? tt('ev.none') : tt('ev.noMatch')}</h3>
            <p>{allEvents.length === 0 ? tt('ev.noneText') : tt('ev.noMatchText')}</p>
            {allEvents.length === 0 && <Link to="/kulupler" className="btn btn--outline btn--sm">{tt('fp.exploreClubs')}</Link>}
          </div>
        ) : (
          filtered.map((ev) => {
            const reg = isRegistered(ev.id);
            const past = isPast(ev);
            const full = ev.spots > 0 && ev.registered >= ev.spots;
            const percent = ev.spots > 0 ? Math.min(100, Math.round((ev.registered / ev.spots) * 100)) : 0;
            return (
              <article key={ev.id} className={`event-card card ${past ? 'is-past' : ''}`}>
                <button type="button" className="event-card__open" onClick={() => setOpenId(ev.id)} aria-label={tt('ev.openDetails', { x: ev.title })}>
                  <div className="event-card__img-wrap">
                    <EventImage event={ev} />
                    {past && <span className="event-card__badge">Sona erdi</span>}
                    {!past && full && <span className="event-card__badge">Dolu</span>}
                    {ev.category && <span className="event-card__category">{tn(ev.category)}</span>}
                  </div>
                  <div className="event-card__body">
                    <div className="event-card__date-pill"><Icon name="calendar" size={15} /><span>{ev.date}{ev.time ? ` · ${ev.time}` : ''}</span></div>
                    <h3 className="event-card__title">{ev.title}</h3>
                    <p className="event-card__desc">{ev.description}</p>
                    <span className="event-card__more">{tt('ev.seeDetails')} <Icon name="arrowRight" size={14} /></span>
                    <div className="event-card__meta-info">
                      <p><Icon name="mapPin" size={14} /> {ev.campus}{ev.location ? ` (${ev.location})` : ''}</p>
                      <p><Icon name="users" size={14} /> {ev.club}</p>
                    </div>
                    {ev.spots > 0 && (
                      <div className="event-card__progress">
                        <div className="event-card__progress-labels"><small>Doluluk</small><small>{ev.registered} / {ev.spots} (%{percent})</small></div>
                        <div className="progress-bar"><div className="progress-bar__fill" style={{ width: `${percent}%` }} /></div>
                      </div>
                    )}
                  </div>
                </button>
                <div className="event-card__actions">
                  <button type="button" className="btn btn--outline btn--block btn--sm" onClick={() => setOpenId(ev.id)}>
                    <Icon name={reg ? 'check' : 'eye'} size={16} /> {reg ? tt('ev.registeredDetail') : tt('ev.detailRegister')}
                  </button>
                </div>
              </article>
            );
          })
        )}
      </div>

      {opened && <EventDetailModal event={opened} onClose={close} />}
    </div>
  );
}

// Ay ve gün adları seçili dilin biçimiyle (Pazartesi başlangıçlı)
const dowNames = () => Array.from({ length: 7 }, (_, i) => new Date(Date.UTC(2024, 0, 1 + i)).toLocaleDateString(locale(), { weekday: 'short', timeZone: 'UTC' }));

function MonthCalendar({ month, setMonth, events, onOpen }) {
  const y = month.getFullYear();
  const m = month.getMonth();
  const offset = (new Date(y, m, 1).getDay() + 6) % 7;
  const days = new Date(y, m + 1, 0).getDate();
  const todayISO = new Date().toISOString().slice(0, 10);
  const cells = [];
  for (let i = 0; i < offset; i += 1) cells.push(null);
  for (let d = 1; d <= days; d += 1) cells.push(d);
  const iso = (d) => `${y}-${String(m + 1).padStart(2, '0')}-${String(d).padStart(2, '0')}`;
  return (
    <section className="card" style={{ padding: 16, marginBottom: 16 }}>
      <div className="cal__bar">
        <button type="button" className="btn btn--outline btn--sm" onClick={() => setMonth(new Date(y, m - 1, 1))} aria-label={tt('ev.prevMonth')}>‹</button>
        <strong>{new Date(y, m, 15).toLocaleDateString(locale(), { month: 'long', year: 'numeric' })} · {tt('ev.schoolCal')}</strong>
        <button type="button" className="btn btn--outline btn--sm" onClick={() => setMonth(new Date(y, m + 1, 1))} aria-label={tt('ev.nextMonth')}>›</button>
      </div>
      <div className="cal">
        {dowNames().map((d) => <div key={d} className="cal__dow">{d}</div>)}
        {cells.map((d, i) => (
          <div key={i} className={`cal__day ${d === null ? 'is-empty' : ''} ${d && iso(d) === todayISO ? 'is-today' : ''}`}>
            {d && <b>{d}</b>}
            {d && events.filter((e) => e.dateISO === iso(d)).map((e) => (
              <button key={e.id} type="button" className="cal__ev" onClick={() => onOpen(e.id)} title={e.title}>{e.timeStart ? `${e.timeStart} ` : ''}{e.title}</button>
            ))}
          </div>
        ))}
      </div>
    </section>
  );
}
