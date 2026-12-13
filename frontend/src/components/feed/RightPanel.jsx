import { useEffect, useMemo, useState } from 'react';
import { Link } from 'react-router-dom';
import { ROLES } from '../../services/mockData';
import { useAuth } from '../../context/AuthContext';
import { usePosts } from '../../context/PostsContext';
import { useClub } from '../../context/ClubContext';
import { useSocial } from '../../context/SocialContext';
import Avatar from '../common/Avatar';
import Icon from '../common/Icon';
import { FollowSuggestions } from '../social/FollowKit';

import { tn } from '../../i18n/names';
import { t, tc } from '../../i18n';
const ROLE_CARDS = {
  [ROLES.STUDENT]: {
    get title() { return t('rp.student.title'); },
    get text() { return t('rp.student.text'); },
    get cta() { return t('rp.student.cta'); },
    to: '/kesfet',
    icon: 'sparkles',
  },
  [ROLES.CLUB_REP]: {
    get title() { return t('rp.rep.title'); },
    get text() { return t('rp.rep.text'); },
    get cta() { return t('rp.rep.cta'); },
    to: '/kulup-paneli',
    icon: 'users',
  },
};

export default function RightPanel() {
  const { user } = useAuth();
  const { posts } = usePosts();
  const { allEvents } = useClub();
  const { fetchTrendingTags } = useSocial();
  const [hot, setHot] = useState([]);
  useEffect(() => { let a = true; fetchTrendingTags().then((r) => a && setHot(r)).catch(() => {}); return () => { a = false; }; }, [fetchTrendingTags]);

  const trending = useMemo(() => {
    const counts = {};
    posts.forEach((p) => p.tags.forEach((t) => (counts[t] = (counts[t] || 0) + 1)));
    return Object.entries(counts)
      .sort((a, b) => b[1] - a[1])
      .slice(0, 5);
  }, [posts]);

  const card = ROLE_CARDS[user.role] || ROLE_CARDS[ROLES.STUDENT];

  return (
    <aside className="right-panel" aria-label={t('rp.aria')}>
      {/* 1. Kampüs Yaşamı & Rol Kartı */}
      <section className="card card--accent">
        <span className="card__icon">
          <Icon name={card.icon} size={20} />
        </span>
        <h3>{card.title}</h3>
        <p>{card.text}</p>
        <Link to={card.to} className="btn btn--light btn--sm">
          {card.cta}
        </Link>
      </section>

      {/* 2. Gerçek FSMVÜ Kampüs Etkinlikleri & Duyuruları */}
      <section className="card events-card">
        <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', marginBottom: '12px' }}>
          <h3 className="card__title" style={{ fontSize: '15px' }}>
            <Icon name="calendar" size={18} /> {t('rp.events')}
          </h3>
          <Link to="/etkinlikler" className="events-card__all">
            {t('common.seeAll')} →
          </Link>
        </div>
        <div className="events-list">
          {allEvents.slice(0, 5).map((ev) => (
            <article key={ev.id} className="event-item">
              <div className="event-item__top">
                <span className="event-item__badge">{ev.badge}</span>
                <span className="event-item__date">{ev.date} · {ev.time}</span>
              </div>
              <h4 className="event-item__title">{ev.title}</h4>
              <p className="event-item__meta">
                <span>📍 {ev.campus} ({ev.location})</span>
                <small>{t('rp.organiser', { x: ev.club })}</small>
              </p>
            </article>
          ))}
        </div>
      </section>

      <section className="card pmini">
        <div className="pmini__top">
          <Avatar user={user} size={56} />
          <div>
            <strong>{user?.name}</strong>
            <small>{[tn(user?.department), tn(user?.year)].filter(Boolean).join(' · ') || 'FSMVÜ'}</small>
          </div>
        </div>
        <div className="pmini__links">
          <Link to={`/profil/${user?.id}`}><Icon name="user" size={16} /> {t('nav.profile')}</Link>
          <Link to="/gonderi-ekle"><Icon name="plus" size={16} /> {t('nav.share')}</Link>
          <Link to="/mesajlar"><Icon name="mail" size={16} /> {t('nav.messages')}</Link>
          <Link to="/kulupler"><Icon name="users" size={16} /> {t('nav.clubs')}</Link>
        </div>
      </section>

      {hot.length > 0 && (
        <section className="card">
          <h3 className="card__title"><Icon name="trendingUp" size={18} /> {t('rp.trendingTags')}</h3>
          <ul className="trend-list">
            {hot.slice(0, 6).map(([tag, n]) => (
              <li key={tag}><Link to={`/etiket/${encodeURIComponent(tag)}`}><span>#{tag}</span><small>{tc('pp.count', n)}</small></Link></li>
            ))}
          </ul>
        </section>
      )}

      {/* 3. Gündemdeki Yetenekler */}
      <section className="card">
        <h3 className="card__title">
          <Icon name="trendingUp" size={18} /> {t('rp.trendingSkills')}
        </h3>
        <ul className="trend-list">
          {trending.map(([tag, count]) => (
            <li key={tag}>
              <Link to={`/kesfet?skill=${encodeURIComponent(tag)}`}>
                <span>#{tag}</span>
                <small>{count} proje</small>
              </Link>
            </li>
          ))}
        </ul>
      </section>

      {/* 4. Takip önerileri (ortak bağlantı, aynı bölüm/fakülte) */}
      <FollowSuggestions limit={4} />

      <footer className="right-panel__footer">
        © 2026 {tn('Fatih Sultan Mehmet Vakıf Üniversitesi')} · {t('rp.footer')}
      </footer>
    </aside>
  );
}
