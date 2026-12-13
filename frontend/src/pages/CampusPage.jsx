import Icon from '../components/common/Icon';
import PageArt from '../components/common/SchoolArt';
import { CampusFilmPlayer } from '../components/common/CampusFilm';
import { CampusImage } from '../components/common/CampusSlideshow';
import { CAMPUS_SLIDES } from '../config/campusMedia';
import { FACULTIES } from '../services/mockData';
import CountUp from '../components/common/CountUp';

import { t as tt } from '../i18n';
import { tn } from '../i18n/names';
/** Kaynak: fsm.edu.tr (Kampüsler, İletişim-Ulaşım, Kurucu Vakıflar, SSS sayfaları) */
const HERITAGE = [
  { year: '1570–1579', k: 'h1' },
  { year: '1597', k: 'h2' },
  { year: '1794–1795', k: 'h3' },
  { year: '1875', k: 'h4' },
  { year: '1914', k: 'h5' },
  { year: '2010', k: 'h6' },
  { year: '2022', k: 'h7' },
  { year: '2024–2025', k: 'h8', now: true },
];
// i18n-yok: vakıf kurucularının özel adları
const FOUNDATIONS = ['Fatih Sultan Mehmet Han', 'Sinan Ağa bin Abdurrahman', 'Nurbanu Valide Sultan', 'Hatice Sultan', 'Abdullahoğlu Hacı Abdülaziz Ağa'];

export default function CampusPage() {
  return (
    <div className="clubs-page">
      <section className="card clubs-hero">
        <span className="events-hero__tag"><Icon name="landmark" size={16} /> {tt('nav.campus')}</span>
        <h1>{tt('camp.title')}</h1>
        <p>{tt('camp.subtitle')}</p>
        <PageArt kind="campus" tone="dark" motto={tt('camp.motto')} />
      </section>

      <section className="stat-tiles" aria-label={tt('camp.numbers')}>
        <div className="stat-tile"><span className="stat-tile__ico"><Icon name="graduation" size={20} /></span><strong><CountUp value={7} /></strong><small>{tt('camp.st.faculties')}</small></div>
        <div className="stat-tile stat-tile--gold"><span className="stat-tile__ico"><Icon name="users" size={20} /></span><strong><CountUp value={45} suffix="+" /></strong><small>{tt('camp.st.clubs')}</small></div>
        <div className="stat-tile stat-tile--navy"><span className="stat-tile__ico"><Icon name="landmark" size={20} /></span><strong><CountUp value={5} /></strong><small>{tt('camp.st.foundations')}</small></div>
        <div className="stat-tile stat-tile--green"><span className="stat-tile__ico"><Icon name="flask" size={20} /></span><strong><CountUp value={2} /></strong><small>{tt('camp.st.institutes')}</small></div>
        <div className="stat-tile"><span className="stat-tile__ico"><Icon name="calendar" size={20} /></span><strong>2010</strong><small>{tt('camp.st.founded')}</small></div>
      </section>

      <section className="card" style={{ padding: 16 }}>
        <CampusFilmPlayer />
      </section>

      <section>
        <h2 style={{ fontSize: 18, margin: '0 0 12px' }}>{tt('camp.campuses')}</h2>
        <div className="campus-grid">
          {CAMPUS_SLIDES.map((c) => (
            <article key={c.id} className="campus-card">
              <CampusImage slide={c} alt={c.title} />
              <div className="campus-card__body">
                <h3>{c.title}</h3>
                <p>{c.about}</p>
                {c.youtube && <div style={{ marginTop: 10 }}><CampusFilmPlayer videoId={c.youtube} title={tt('camp.video', { x: c.title })} /></div>}
              </div>
            </article>
          ))}
        </div>
        <p className="campus-note">{tt('camp.source')}</p>
      </section>

      <section className="card heritage" style={{ marginTop: 24 }} aria-labelledby="heritage-t">
        <div className="heritage__head">
          <div>
            <h2 id="heritage-t">{tt('camp.heritage')}</h2>
            <p>{tt('camp.heritageText')}</p>
          </div>
        </div>
        <ol className="heritage__line">
          {HERITAGE.map((h) => (
            <li key={h.year} className={`heritage__item ${h.now ? 'is-now' : ''}`}>
              <span className="heritage__year">{h.year}</span>
              <strong>{tt(`camp.${h.k}.t`)}</strong>
              <p>{tt(`camp.${h.k}.p`)}</p>
            </li>
          ))}
        </ol>
        <p style={{ marginTop: 18, fontSize: 14, color: 'var(--text-soft)' }}><strong style={{ color: 'var(--ink)' }}>{tt('camp.foundations')}</strong> — {tt('camp.foundationsText')}</p>
        <div className="foundations">{FOUNDATIONS.map((f) => <span key={f}><Icon name="landmark" size={13} /> {tt('camp.foundationOf', { x: f })}</span>)}</div>
      </section>

      <section style={{ marginTop: 24 }}>
        <h2 style={{ fontSize: 18, margin: '0 0 12px' }}>{tt('camp.faculties')}</h2>
        <div className="campus-grid">
          {FACULTIES.filter((f) => f.level !== 'lisansustu').map((f) => (
            <article key={f.id} className="campus-card">
              <div className="campus-card__body">
                <h3>{tn(f.name)}</h3>
                <p>{f.departments.map((d) => tn(d)).join(' · ')}</p>
              </div>
            </article>
          ))}
        </div>
      </section>
    </div>
  );
}
