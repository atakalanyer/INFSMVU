import { useEffect, useMemo, useState } from 'react';
import { Link } from 'react-router-dom';
import { supabase } from '../../lib/supabase';
import { PROFILE_COLUMNS, PROJECT_SELECT, toProject } from '../../lib/mappers';
import { useAuth } from '../../context/AuthContext';
import { useClub } from '../../context/ClubContext';
import { useSocial } from '../../context/SocialContext';
import { CALENDAR_SOURCE, fmtDay, fmtRange, specialDay, termNotice, todayTR } from '../../config/academicCalendar';
import Avatar from '../common/Avatar';
import Icon from '../common/Icon';
import ProjectImage from '../common/ProjectImage';
import { FollowButton } from '../social/FollowKit';

import { tn } from '../../i18n/names';
import { t, tc } from '../../i18n';
const readLS = (k) => { try { return localStorage.getItem(k); } catch { return null; } };
const writeLS = (k, v) => { try { localStorage.setItem(k, v); } catch { /* yoksay */ } };

/* ------------------------------------------------------------------ */
/* Dönem / özel gün bandı (akademik takvim)                            */
/* ------------------------------------------------------------------ */
export function TermBanner() {
  const special = specialDay();
  const notice = termNotice();
  const item = special || notice;
  const key = item ? `bant:${item.id}:${todayTR()}` : '';
  const [hidden, setHidden] = useState(() => (key ? readLS(key) === '1' : true));
  if (!item || hidden) return null;
  const tone = special ? special.tone : notice.tone || 'info';
  const close = () => { writeLS(key, '1'); setHidden(true); };

  return (
    <aside className={`term-banner term-banner--${tone}`} role="status">
      <span className="term-banner__ic" aria-hidden="true">
        {special ? (special.tone === 'memorial' ? '🕊️' : special.tone === 'national' ? '🇹🇷' : '🎉') : <Icon name={notice.icon || 'calendar'} size={20} />}
      </span>
      <div className="term-banner__txt">
        {special ? (
          <strong>{special.title}</strong>
        ) : (
          <>
            <strong>{notice.title}</strong>
            <span>
              {fmtRange(notice.start, notice.end)} · <b>{notice.text}</b>
              {notice.tone === 'exam' && notice.state === 'now' && ` · ${t('fx.goodLuck')} 📚`}
            </span>
          </>
        )}
      </div>
      {!special && <a className="term-banner__link" href={CALENDAR_SOURCE} target="_blank" rel="noopener noreferrer">Takvim</a>}
      <button type="button" className="term-banner__x" onClick={close} aria-label={t('feed.hideToday')}><Icon name="x" size={16} /></button>
    </aside>
  );
}

/* ------------------------------------------------------------------ */
/* Seri (art arda aktif günler) — hafif ödüllendirme                   */
/* ------------------------------------------------------------------ */
export const STREAK_BADGES = [
  { n: 3, get label() { return t('streak.3'); }, emoji: '🔥' },
  { n: 7, get label() { return t('streak.7'); }, emoji: '⭐' },
  { n: 14, get label() { return t('streak.14'); }, emoji: '💎' },
  { n: 30, get label() { return t('streak.30'); }, emoji: '🏆' },
  { n: 60, get label() { return t('streak.60'); }, emoji: '🌟' },
  { n: 100, get label() { return t('streak.100'); }, emoji: '👑' },
];
const dayKey = (d) => todayTR(d);
const shift = (d, n) => { const x = new Date(d); x.setDate(x.getDate() + n); return x; };

/** Son 60 günün etkinlik günleri (gönderi, yorum, hikâye) → seri bilgisi. */
export async function loadStreak(userId) {
  const since = new Date(Date.now() - 60 * 86400e3).toISOString();
  const [p, c, s2] = await Promise.all([
    supabase.from('posts').select('created_at').eq('author_id', userId).gt('created_at', since).limit(400),
    supabase.from('post_comments').select('created_at').eq('user_id', userId).gt('created_at', since).limit(400),
    supabase.from('stories').select('created_at').eq('author_id', userId).gt('created_at', since).limit(400),
  ]);
  const days = new Set([...(p.data || []), ...(c.data || []), ...(s2.data || [])].map((r) => dayKey(new Date(r.created_at))));
  const now = new Date();
  const today = days.has(dayKey(now));
  // Bugün henüz bir şey yapmadıysan seri dünden sayılır (gün bitene kadar kaybolmaz)
  let n = 0;
  let d = today ? now : shift(now, -1);
  while (days.has(dayKey(d))) { n += 1; d = shift(d, -1); }
  // En iyi seri (60 gün içinde)
  let best = 0; let run = 0;
  for (let i = 60; i >= 0; i -= 1) { if (days.has(dayKey(shift(now, -i)))) { run += 1; best = Math.max(best, run); } else run = 0; }
  return { n, today, best: Math.max(best, n), days };
}

/* ------------------------------------------------------------------ */
/* "Senin için": geri dönüş sebepleri + seri                           */
/* ------------------------------------------------------------------ */
const REASONS = [
  { types: ['post_tag', 'story_mention', 'post_mention'], icon: 'users', k: 'tag' },
  { types: ['post_comment', 'comment'], icon: 'comment', k: 'comment' },
  { types: ['follow'], icon: 'userPlus', k: 'follow' },
  { types: ['post_like', 'comment_like'], icon: 'heart', k: 'like' },
];
export function ForYou() {
  const { user } = useAuth();
  const [rows, setRows] = useState(null);
  useEffect(() => {
    let alive = true;
    supabase.from('notifications').select('id,type,link,created_at').is('read_at', null).order('created_at', { ascending: false }).limit(60)
      .then(({ data }) => { if (alive) setRows(data || []); });
    return () => { alive = false; };
  }, [user.id]);

  const chips = useMemo(() => REASONS.map((r) => {
    const list = (rows || []).filter((x) => r.types.includes(x.type));
    return list.length ? { ...r, n: list.length, link: list[0].link || '/' } : null;
  }).filter(Boolean), [rows]);

  if (rows === null || !chips.length) return null;

  return (
    <section className="foryou card" aria-label={t('fx.forYou')}>
      <div className="foryou__head">
        <strong><Icon name="sparkles" size={16} /> {t('fx.forYou')}</strong>
      </div>
      {chips.length > 0 && (
        <ul className="foryou__list">
          {chips.map((c) => (
            <li key={c.icon}>
              <Link to={c.link} className="foryou__chip"><span className="foryou__ic"><Icon name={c.icon} size={15} /></span>{c.n === 1 ? t(`fx.fy.${c.k}.one`) : t(`fx.fy.${c.k}.many`, { n: c.n })}<Icon name="chevronRight" size={14} /></Link>
            </li>
          ))}
        </ul>
      )}
    </section>
  );
}

/* ------------------------------------------------------------------ */
/* Bugün kampüste / yaklaşan etkinlik geri sayımı                      */
/* ------------------------------------------------------------------ */
function countdown(ev, now) {
  const at = new Date(`${ev.dateISO}T${(ev.timeStart || '09:00').slice(0, 5)}:00+03:00`).getTime();
  const ms = at - now;
  if (ms <= 0) return { live: true, text: t('fx.now') };
  const d = Math.floor(ms / 86400000); const h = Math.floor((ms % 86400000) / 3600000); const m = Math.floor((ms % 3600000) / 60000);
  return { live: false, d, h, m, text: d > 0 ? t('fx.cdDays', { d, h }) : h > 0 ? t('fx.cdHours', { h, m }) : t('fx.cdMins', { m }) };
}
export function CampusToday() {
  const { allEvents } = useClub();
  const [now, setNow] = useState(Date.now());
  useEffect(() => { const t = setInterval(() => setNow(Date.now()), 30000); return () => clearInterval(t); }, []);
  const day = todayTR();
  const upcoming = useMemo(() => allEvents
    .filter((e) => /^\d{4}-\d{2}-\d{2}$/.test(e.dateISO || '') && e.dateISO >= day)
    .sort((a, b) => (a.dateISO + (a.timeStart || '')).localeCompare(b.dateISO + (b.timeStart || ''))), [allEvents, day]);
  const today = upcoming.filter((e) => e.dateISO === day);
  const next = upcoming.find((e) => e.dateISO > day || countdown(e, now).live === false) || upcoming[0];
  if (!upcoming.length) return null;
  const cd = next ? countdown(next, now) : null;

  return (
    <section className="campus-today card" aria-label={t('fx.today')}>
      <header className="campus-today__head">
        <h3 className="card__title"><Icon name="mapPin" size={18} /> {today.length ? t('fx.today') : t('fx.upcoming')}</h3>
        <Link to="/etkinlikler" className="link-btn">{t('fx.allEvents')}</Link>
      </header>
      {next && (
        <Link to={`/etkinlikler?etkinlik=${next.id}`} className="countdown">
          <span className="countdown__date"><b>{Number(next.dateISO.slice(8, 10))}</b><small>{fmtDay(next.dateISO).split(' ')[1].slice(0, 3)}</small></span>
          <span className="countdown__body">
            <strong>{next.title}</strong>
            <small>{[next.club, next.campus, next.timeStart].filter(Boolean).join(' · ')}</small>
          </span>
          <span className={`countdown__left ${cd?.live ? 'is-live' : ''}`} aria-label={cd?.live ? t('fx.rightNow') : t('fx.left', { x: cd?.text })}>
            {cd?.live ? <><i className="live-dot" aria-hidden="true" /> {t('fx.now')}</> : <><small>{t('fx.remaining')}</small>{cd?.text}</>}
          </span>
        </Link>
      )}
      {today.filter((e) => e.id !== next?.id).slice(0, 3).length > 0 && (
        <ul className="campus-today__list">
          {today.filter((e) => e.id !== next?.id).slice(0, 3).map((e) => (
            <li key={e.id}><Link to={`/etkinlikler?etkinlik=${e.id}`}><span>{e.timeStart || t('fx.allDay')}</span><strong>{e.title}</strong></Link></li>
          ))}
        </ul>
      )}
    </section>
  );
}

/* ------------------------------------------------------------------ */
/* Günün sorusu (ek-11)                                                */
/* ------------------------------------------------------------------ */
export function DailyQuestion() {
  const { user } = useAuth();
  const [q, setQ] = useState(null);
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState('');
  useEffect(() => {
    let alive = true;
    supabase.rpc('daily_question').then(({ data, error }) => {
      if (!alive) return;
      const row = Array.isArray(data) ? data[0] : null;
      setQ(error || !row ? false : { ...row, options: Array.isArray(row.options) ? row.options.map(String) : [] });
    }, () => alive && setQ(false));
    return () => { alive = false; };
  }, [user.id]);
  if (!q) return null;
  const voted = q.mine !== null && q.mine !== undefined;
  const total = voted ? (q.counts || []).reduce((a, b) => a + b, 0) : 0;
  const vote = async (i) => {
    if (busy || voted) return;
    setBusy(true); setErr('');
    const { error } = await supabase.from('daily_answers').insert({ question_id: q.id, user_id: user.id, option_idx: i });
    if (error && error.code !== '23505') { setErr('Oy verilemedi. Tekrar dene.'); setBusy(false); return; }
    const { data } = await supabase.rpc('daily_question');
    const row = Array.isArray(data) ? data[0] : null;
    if (row) setQ({ ...row, options: row.options.map(String) });
    setBusy(false);
  };
  return (
    <section className="dq card" aria-label={t('fx.dq')}>
      <header className="dq__head">
        <span className="dq__tag"><Icon name="target" size={14} /> {t('fx.dq')}</span>
        <small>{voted ? tc('fx.dqAnswered', total) : t('fx.dqOneTap')}</small>
      </header>
      <h3>{q.q}</h3>
      <ul className="dq__opts">
        {q.options.map((o, i) => {
          const n = voted ? q.counts?.[i] || 0 : 0;
          const pct = total ? Math.round((n / total) * 100) : 0;
          return (
            <li key={o}>
              <button type="button" className={`dq__opt ${voted ? 'is-result' : ''} ${q.mine === i ? 'is-mine' : ''}`} onClick={() => vote(i)} disabled={busy || voted} aria-pressed={q.mine === i}>
                {voted && <span className="dq__bar" style={{ width: `${pct}%` }} aria-hidden="true" />}
                <span className="dq__label">{o}{q.mine === i && <Icon name="check" size={14} />}</span>
                {voted && <span className="dq__pct">%{pct}</span>}
              </button>
            </li>
          );
        })}
      </ul>
      {err && <p className="field__error" role="alert">{err}</p>}
      {voted && <p className="dq__foot">{t('fx.dqFoot')} 👋</p>}
    </section>
  );
}

/* ------------------------------------------------------------------ */
/* Aramıza yeni katılanlar                                             */
/* ------------------------------------------------------------------ */
export function NewMembers() {
  const { user, cacheProfiles, getUser } = useAuth();
  const [ids, setIds] = useState(null);
  useEffect(() => {
    let alive = true;
    supabase.from('profiles').select(PROFILE_COLUMNS).neq('id', user.id).order('created_at', { ascending: false }).limit(10)
      .then(({ data }) => { if (!alive) return; cacheProfiles(data || []); setIds((data || []).map((r) => r.id)); });
    return () => { alive = false; };
  }, [user.id, cacheProfiles]);
  if (!ids?.length) return null;
  return (
    <section className="newbies card" aria-label={t('fx.newbies')}>
      <header className="campus-today__head">
        <h3 className="card__title"><Icon name="userPlus" size={18} /> {t('fx.newbies')}</h3>
        <Link to="/kisiler" className="link-btn">{t('fx.people')}</Link>
      </header>
      <ul className="newbies__list">
        {ids.map((id) => {
          const u = getUser(id);
          return (
            <li key={id} className="newbies__item">
              <Link to={`/profil/${id}`} className="newbies__who">
                <Avatar user={u} size={64} />
                <strong>{u.name}</strong>
                <small>{tn(u.department) || 'FSMVÜ'}</small>
              </Link>
              <FollowButton userId={id} />
            </li>
          );
        })}
      </ul>
    </section>
  );
}

/* ------------------------------------------------------------------ */
/* Kısa videolar şeridi                                                */
/* ------------------------------------------------------------------ */
export function VideoRail() {
  const { fetchVideos, byId } = useSocial();
  const { getUser } = useAuth();
  const [ids, setIds] = useState(null);
  useEffect(() => {
    let alive = true;
    fetchVideos({ limit: 12 }).then((r) => alive && setIds(r.ids)).catch(() => alive && setIds([]));
    return () => { alive = false; };
  }, [fetchVideos]);
  const list = (ids || []).map((id) => byId[id]).filter(Boolean);
  if (!list.length) return null;
  return (
    <section className="vrail card" aria-label={t('fx.shortVideos')}>
      <header className="campus-today__head">
        <h3 className="card__title"><Icon name="play" size={18} /> {t('fx.shortVideos')}</h3>
        <Link to="/videolar" className="link-btn">Hepsini izle</Link>
      </header>
      <ul className="vrail__list">
        {list.map((p) => {
          const u = getUser(p.ownerId);
          return (
            <li key={p.id}>
              <Link to={`/videolar?v=${p.id}`} className="vrail__item" aria-label={`${u.name} videosu`}>
                {p.poster ? <img src={p.poster} alt="" loading="lazy" /> : <span className="vrail__blank"><Icon name="video" size={26} /></span>}
                <span className="vrail__play" aria-hidden="true"><Icon name="play" size={18} filled /></span>
                <span className="vrail__who"><Avatar user={u} size={22} /> {u.name.split(' ')[0]}</span>
              </Link>
            </li>
          );
        })}
      </ul>
    </section>
  );
}

/* ------------------------------------------------------------------ */
/* Haftanın projesi                                                    */
/* ------------------------------------------------------------------ */
export function WeeklyProject() {
  const [p, setP] = useState(null);
  useEffect(() => {
    let alive = true;
    (async () => {
      const { data: id, error } = await supabase.rpc('weekly_project_id');
      if (error || !id) { if (alive) setP(false); return; }
      const { data } = await supabase.from('projects').select(PROJECT_SELECT).eq('id', id).maybeSingle();
      if (alive) setP(data ? toProject(data) : false);
    })();
    return () => { alive = false; };
  }, []);
  if (!p) return null;
  return (
    <Link to={`/proje/${p.id}`} className="weekly card" aria-label={t('fx.weeklyAria', { x: p.title })}>
      <div className="weekly__media"><ProjectImage project={p} /><span className="weekly__tag">🏅 {t('fx.weekly')}</span></div>
      <div className="weekly__body">
        <small>{tn(p.type)}{p.department ? ` · ${tn(p.department)}` : ''}</small>
        <strong>{p.title}</strong>
        <p>{p.summary}</p>
        <span className="weekly__meta"><Icon name="heart" size={14} filled /> {p.likes} · <Icon name="users" size={14} /> {tc('fx.teamOf', p.team.length || 1)}</span>
      </div>
    </Link>
  );
}

/* ------------------------------------------------------------------ */
/* Akış sonu                                                           */
/* ------------------------------------------------------------------ */
export function FeedEnd({ onTop }) {
  return (
    <section className="feed-end" aria-label={t('fx.endAria')}>
      <span className="feed-end__ic" aria-hidden="true"><Icon name="check" size={26} /></span>
      <h3>{t('fx.endTitle')} 🎉</h3>
      <p>{t('fx.endText')}</p>
      <div className="feed-end__links">
        <Link to="/etkinlikler" className="quicklink-chip"><Icon name="calendar" size={15} /> {t('nav.events')}</Link>
        <Link to="/kulupler" className="quicklink-chip"><Icon name="building" size={15} /> {t('nav.clubs')}</Link>
        <Link to="/kesfet" className="quicklink-chip"><Icon name="compass" size={15} /> {t('prof.tab.projects')}</Link>
        <Link to="/videolar" className="quicklink-chip"><Icon name="play" size={15} /> Videolar</Link>
      </div>
      <button type="button" className="link-btn" onClick={onTop}><Icon name="chevronUp" size={15} /> {t('fx.backTop')}</button>
    </section>
  );
}

/* ------------------------------------------------------------------ */
/* Yükleme iskeleti                                                    */
/* ------------------------------------------------------------------ */
export function PostSkeleton({ media = true }) {
  return (
    <div className="post-card skel" aria-hidden="true">
      <div className="skel__head"><span className="skel__c" /><span className="skel__lines"><i style={{ width: '42%' }} /><i style={{ width: '28%' }} /></span></div>
      <div className="skel__text"><i style={{ width: '92%' }} /><i style={{ width: '70%' }} /></div>
      {media && <div className="skel__media" />}
      <div className="skel__actions"><i /><i /><i /></div>
    </div>
  );
}
