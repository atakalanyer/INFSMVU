import { useEffect, useRef, useState } from 'react';
import { Link } from 'react-router-dom';
import { useAuth } from '../../context/AuthContext';
import { todayTR } from '../../config/academicCalendar';
import { celebrate } from '../../utils/celebrate';
import { STREAK_BADGES, loadStreak } from './FeedExtras';
import Icon from '../common/Icon';

const WEEK = ['Pzt', 'Sal', 'Çar', 'Per', 'Cum', 'Cmt', 'Paz'];
const CHEERS = [
  'Harika gidiyorsun! Yarın da bekleriz 👏',
  'Bugünkü katkın tamam. Kampüs seninle daha canlı ✨',
  'İstikrar her şeydir; aynen devam! 💪',
  'Bir gün daha eklendi. Serin büyüyor 🔥',
  'Paylaştığın her şey birine ilham olabilir 🌱',
];
const KEY = (id) => `seri:kutlama:${id}`;

/** İstanbul saatine göre şu anki saat ve gece yarısına kalan saat. */
function clock() {
  const h = Number(new Intl.DateTimeFormat('en-GB', { timeZone: 'Europe/Istanbul', hour: '2-digit', hour12: false }).format(new Date()));
  return { hour: h, left: Math.max(1, 24 - h) };
}
/** Bu haftanın (Pzt–Paz) günleri. */
function weekDays() {
  const t = todayTR();
  const [y, m, d] = t.split('-').map(Number);
  const base = new Date(Date.UTC(y, m - 1, d));
  const dow = (base.getUTCDay() + 6) % 7; // Pzt=0
  return WEEK.map((label, i) => {
    const x = new Date(base); x.setUTCDate(base.getUTCDate() - dow + i);
    const key = x.toISOString().slice(0, 10);
    return { label, key, isToday: key === t, future: key > t };
  });
}

/** Alev (SVG): yanarken titrer, söndüğünde gri. */
function Flame({ state }) {
  return (
    <svg className={`flame flame--${state}`} viewBox="0 0 64 80" aria-hidden="true">
      <defs>
        <linearGradient id="flOut" x1="0" y1="1" x2="0" y2="0">
          <stop offset="0" stopColor="#9b1c31" /><stop offset=".55" stopColor="#e1435f" /><stop offset="1" stopColor="#f6c95e" />
        </linearGradient>
        <linearGradient id="flIn" x1="0" y1="1" x2="0" y2="0">
          <stop offset="0" stopColor="#f6c95e" /><stop offset="1" stopColor="#fff4d6" />
        </linearGradient>
      </defs>
      <g className="flame__outer"><path d="M32 4c4 14 20 22 20 42a20 20 0 0 1-40 0c0-10 5-16 9-22 1 7 5 10 8 10-3-12 1-22 3-30z" fill="url(#flOut)" /></g>
      <g className="flame__inner"><path d="M32 34c3 8 11 12 11 21a11 11 0 0 1-22 0c0-6 4-9 6-13 1 4 3 6 5 6-1-6 0-10 0-14z" fill="url(#flIn)" /></g>
    </svg>
  );
}

/** Günlük seri kartı (akışta): alev, haftalık işaretler, sıradaki rozete ilerleme, nazik hatırlatma. */
export default function StreakCard() {
  const { user } = useAuth();
  const [st, setSt] = useState(null);
  const flameRef = useRef(null);
  useEffect(() => {
    let alive = true;
    loadStreak(user.id).then((r) => alive && setSt(r)).catch(() => alive && setSt({ n: 0, today: false, best: 0, days: new Set() }));
    return () => { alive = false; };
  }, [user.id]);

  // Bugün seri uzadıysa (günde bir kez) küçük kutlama
  useEffect(() => {
    if (!st?.today || st.n < 1) return;
    const t = todayTR();
    let seen = null;
    try { seen = localStorage.getItem(KEY(user.id)); } catch { /* yoksay */ }
    if (seen === t) return;
    try { localStorage.setItem(KEY(user.id), t); } catch { /* yoksay */ }
    const id = setTimeout(() => celebrate({ from: flameRef.current }), 600);
    return () => clearTimeout(id);
  }, [st, user.id]);

  if (!st) return null;
  const { n, today, best, days } = st;
  const { hour, left } = clock();
  const current = [...STREAK_BADGES].reverse().find((b) => n >= b.n) || null;
  const next = STREAK_BADGES.find((b) => n < b.n) || null;
  const prevN = current ? current.n : 0;
  const pct = next ? Math.round(((n - prevN) / (next.n - prevN)) * 100) : 100;
  const newBadge = today && current && n === current.n;
  const atRisk = n > 0 && !today && hour >= 18;
  const state = today ? 'lit' : n > 0 ? (atRisk ? 'risk' : 'waiting') : 'off';
  const week = weekDays();

  let title; let text;
  if (newBadge) { title = `Yeni rozet: ${current.emoji} ${current.label}!`; text = `${n} gün üst üste katkı. Tebrikler, bunu hak ettin 🎉`; }
  else if (today) { title = `${n} günlük seri`; text = CHEERS[(new Date().getDate() + n) % CHEERS.length]; }
  else if (atRisk) { title = 'Serin tehlikede!'; text = `Gece yarısına ${left} saat var. Küçük bir yorum bile ${n} günlük serini korur.`; }
  else if (n > 0) { title = `${n} günlük seri`; text = 'Bugün bir gönderi, yorum ya da hikâyeyle serini sürdür.'; }
  else { title = 'Serini başlat'; text = 'Bugün bir gönderi, yorum ya da hikâye paylaş; ilk alevini yak 🌱'; }

  return (
    <section className={`streak-card streak-card--${state} card`} aria-label="Günlük seri">
      <div className="streak-card__top">
        <span className="streak-card__flame" ref={flameRef}>
          <Flame state={state} />
          <b className="streak-card__n" aria-hidden="true">{n}</b>
        </span>
        <div className="streak-card__txt">
          <strong>{title}</strong>
          <p>{text}</p>
          {current && (
            <span className="streak-card__badge" title="Kazandığın rozet"><span aria-hidden="true">{current.emoji}</span> {current.label}</span>
          )}
        </div>
        {!today && (
          <Link to="/gonderi-ekle" className="btn btn--primary btn--sm streak-card__cta">
            <Icon name="plus" size={15} /> Paylaş
          </Link>
        )}
      </div>

      <ol className="streak-week" aria-label="Bu hafta">
        {week.map((d) => {
          const done = days.has(d.key);
          return (
            <li key={d.key} className={`${done ? 'is-done' : ''} ${d.isToday ? 'is-today' : ''} ${d.future ? 'is-future' : ''}`}>
              <span className="streak-week__dot" aria-hidden="true">{done ? <Icon name="check" size={12} /> : ''}</span>
              <small>{d.label}</small>
              <span className="sr-only">{d.label}: {done ? 'katkı var' : d.future ? 'henüz gelmedi' : 'katkı yok'}</span>
            </li>
          );
        })}
      </ol>

      {next ? (
        <div className="streak-next">
          <div className="streak-next__row">
            <span><span aria-hidden="true">{next.emoji}</span> {next.label} rozetine</span>
            <b>{next.n - n} gün</b>
          </div>
          <div className="streak-next__bar" role="progressbar" aria-valuemin={0} aria-valuemax={100} aria-valuenow={pct} aria-label={`${next.label} rozetine ilerleme`}>
            <i style={{ width: `${Math.max(4, pct)}%` }} />
          </div>
        </div>
      ) : (
        <p className="streak-next__max">Tüm rozetleri topladın. Sen bir efsanesin! 👑</p>
      )}
      {best > 1 && <p className="streak-card__best">En iyi serin: <b>{best} gün</b> · Gönderi, yorum ve hikâyeler seriye sayılır.</p>}
    </section>
  );
}
