import { useState } from 'react';
import { Link } from 'react-router-dom';
import { useAuth } from '../../context/AuthContext';
import { CALENDAR_SOURCE, fmtRange, specialDay, termNotice, todayTR } from '../../config/academicCalendar';
import Icon from '../common/Icon';
import { OGRENCI_ALANI_ACIK } from '../../config/features';
import { locale, useT } from '../../i18n';

const readLS = (k) => { try { return localStorage.getItem(k); } catch { return null; } };
const writeLS = (k, v) => { try { localStorage.setItem(k, v); } catch { /* yoksay */ } };

/** Kampüs silüeti + kep + kitap: kendi çizimimiz (telifsiz). */
function HeroArt() {
  return (
    <svg className="fh__art" viewBox="0 0 360 150" aria-hidden="true" preserveAspectRatio="xMaxYMax meet">
      <g fill="currentColor" opacity=".16">
        <path d="M0 150v-34h22v-16h18v16h26V70l26-20 26 20v80z" />
        <path d="M120 150V58h12V44h22v14h12v92z" />
        <path d="M176 150v-48h42v48zM228 150V84l34-30 34 30v66z" />
        <path d="M306 150v-70h10l12-14 12 14h10v70z" />
      </g>
      <g fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round" opacity=".55">
        <path d="M266 26l34-14 34 14-34 14z" />
        <path d="M282 33v14c12 7 24 7 36 0V33" />
        <path d="M334 26v18" />
        <path d="M196 92c10-6 22-6 32 0v28c-10-6-22-6-32 0zM228 92c10-6 22-6 32 0v28c-10-6-22-6-32 0z" />
      </g>
    </svg>
  );
}

/**
 * Akışın üstündeki karşılama: günün selamı + tarih + yaklaşan akademik takvim bilgisi (sınav/tatil/özel gün)
 * ve en çok kullanılan dört yere tek dokunuşla geçiş. Fotoğraf yok, hafif ve hızlı.
 */
export default function FeedHero() {
  const { user } = useAuth();
  const { t } = useT();
  const hour = Number(new Date().toLocaleString('en-GB', { hour: 'numeric', hour12: false, timeZone: 'Europe/Istanbul' }));
  const greet = hour < 5 ? 'feed.greetNight' : hour < 12 ? 'feed.greetMorning' : hour < 18 ? 'feed.greetDay' : 'feed.greetEvening';
  const first = (user?.name || '').replace(/^(Prof\.|Doç\.|Dr\.|Öğr\.|Üyesi)\s*/gi, '').split(' ')[0];
  const date = new Date().toLocaleDateString(locale(), { weekday: 'long', day: 'numeric', month: 'long', timeZone: 'Europe/Istanbul' });
  const special = specialDay();
  const notice = termNotice();
  const item = special || notice;
  const key = item ? `bant:${item.id}:${todayTR()}` : '';
  const [hidden, setHidden] = useState(() => (key ? readLS(key) === '1' : true));

  return (
    <section className="fh" aria-label={t('feed.heroAria')}>
      <HeroArt />
      <div className="fh__top">
        <span className="fh__date"><Icon name="calendar" size={14} /> {date}</span>
        <h1 className="fh__title">{t(greet, { ad: first })}</h1>
        <p className="fh__sub">{t('feed.heroSub')}</p>
      </div>
      {item && !hidden && (
        <div className={`fh__notice fh__notice--${special ? special.tone : notice.tone || 'info'}`}>
          <Icon name={special ? 'flag' : notice.icon || 'calendarClock'} size={16} />
          <span className="fh__notice-txt">
            <strong>{special ? special.title : notice.title}</strong>
            {!special && <small>{fmtRange(notice.start, notice.end)} · {notice.text}</small>}
          </span>
          {!special && <a href={CALENDAR_SOURCE} target="_blank" rel="noopener noreferrer" className="fh__notice-link">{t('feed.calendar')}</a>}
          <button type="button" className="fh__notice-x" onClick={() => { writeLS(key, '1'); setHidden(true); }} aria-label={t('feed.hideToday')}><Icon name="x" size={14} /></button>
        </div>
      )}
      <nav className="fh__quick" aria-label={t('feed.quick')}>
        {OGRENCI_ALANI_ACIK
          ? <Link to="/alan"><Icon name="notebook" size={18} /><span>{t('nav.studentArea')}</span></Link>
          : <Link to="/vitrin"><Icon name="sparkles" size={18} /><span>{t('nav.showcase')}</span></Link>}
        <Link to="/kampus"><Icon name="landmark" size={18} /><span>{t('nav.campus')}</span></Link>
        <Link to="/etkinlikler"><Icon name="calendar" size={18} /><span>{t('nav.events')}</span></Link>
        <Link to="/kulupler"><Icon name="users" size={18} /><span>{t('nav.clubs')}</span></Link>
      </nav>
    </section>
  );
}
