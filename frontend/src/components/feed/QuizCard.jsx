import { useMemo, useState } from 'react';
import { Link } from 'react-router-dom';
import Icon from '../common/Icon';
import { GK_CATEGORIES, GK_QUESTIONS } from '../../data/genelKultur';
import { setPref, usePref } from '../../lib/prefs';
import { useT } from '../../i18n';

const SEEN = 'gk:gorulen';
const readSeen = () => { try { return JSON.parse(localStorage.getItem(SEEN) || '[]'); } catch { return []; } };
const addSeen = (id) => { try { localStorage.setItem(SEEN, JSON.stringify([...readSeen().filter((x) => x !== id), id].slice(-140))); } catch { /* yoksay */ } };

/** Basit, tekrarlanabilir karıştırma (soru kimliğine göre sabit): doğru cevap hep aynı şıkta durmasın. */
function shuffled(q) {
  let h = 0;
  for (const ch of q.id) h = (h * 31 + ch.charCodeAt(0)) >>> 0;
  const idx = [0, 1, 2, 3];
  for (let i = 3; i > 0; i--) { h = (h * 1103515245 + 12345) >>> 0; const j = h % (i + 1); [idx[i], idx[j]] = [idx[j], idx[i]]; }
  return idx.map((i) => ({ text: q.o[i], correct: i === q.a }));
}

/** Bu oturumda akışın n. kartı için görülmemiş bir soru seç (aynı oturumda aynı soru iki kez çıkmaz). */
const sessionPicks = new Map();
function pickQuestion(slot) {
  if (sessionPicks.has(slot)) return sessionPicks.get(slot);
  const seen = new Set(readSeen());
  const used = new Set([...sessionPicks.values()].map((q) => q.id));
  const pool = GK_QUESTIONS.filter((q) => !seen.has(q.id) && !used.has(q.id));
  const list = pool.length ? pool : GK_QUESTIONS.filter((q) => !used.has(q.id));
  const q = list[Math.floor(Math.random() * list.length)] || GK_QUESTIONS[0];
  sessionPicks.set(slot, q);
  return q;
}

/**
 * Akışta ara ara (≈10 gönderide bir) çıkan Genel Kültür kartı. Puan/seri yok, baskı yok.
 * Cevap verince doğru/yanlış canlandırması + kısa açıklama; kart kapatılabilir; Ayarlar'dan tamamen kapanır.
 */
export default function QuizCard({ slot = 0 }) {
  const { t, lang } = useT();
  // Soru bankası (data/genelKultur.js) Türkçe ve Türkiye odaklı: yalnız Türkçe arayüzde gösterilir
  const enabled = usePref('genelKultur') !== 'kapali' && lang === 'tr';
  const q = useMemo(() => pickQuestion(slot), [slot]);
  const opts = useMemo(() => shuffled(q), [q]);
  const [picked, setPicked] = useState(null);
  const [closed, setClosed] = useState(false);
  if (!enabled || closed) return null; // (hook sırası korunur: tüm hook'lar yukarıda)
  const cat = GK_CATEGORIES[q.k];
  const answered = picked !== null;
  const right = answered && opts[picked].correct;

  const answer = (i) => {
    if (answered) return;
    setPicked(i);
    addSeen(q.id);
  };

  return (
    <section className={`gk card ${answered ? (right ? 'gk--right' : 'gk--wrong') : ''}`} aria-label={t('gk.title')}>
      <header className="gk__head">
        <span className="gk__badge"><Icon name="brain" size={15} /> {t('gk.title')}</span>
        <span className={`tag tag--${cat.tone}`}><Icon name={cat.icon} size={12} /> {t(`gk.cat.${q.k}`)}</span>
        <button type="button" className="gk__x" onClick={() => setClosed(true)} aria-label={t('gk.hide')} title={t('gk.hide')}><Icon name="x" size={16} /></button>
      </header>
      <h3 className="gk__q">{q.q}</h3>
      <ul className="gk__opts" role="list">
        {opts.map((o, i) => {
          const state = !answered ? '' : o.correct ? 'is-correct' : i === picked ? 'is-wrong' : 'is-dim';
          return (
            <li key={o.text}>
              <button type="button" className={`gk__opt ${state}`} onClick={() => answer(i)} disabled={answered} aria-pressed={picked === i}>
                <span className="gk__letter" aria-hidden="true">{'ABCD'[i]}</span>
                <span className="gk__text">{o.text}</span>
                {answered && o.correct && <Icon name="circleCheck" size={18} className="gk__mark" />}
                {answered && i === picked && !o.correct && <Icon name="circleX" size={18} className="gk__mark" />}
              </button>
            </li>
          );
        })}
      </ul>
      {answered && (
        <div className="gk__result" role="status">
          <strong>{right ? t('gk.right') : t('gk.wrong')}</strong>
          <p>{q.e}</p>
        </div>
      )}
      <footer className="gk__foot">
        <span>{t('gk.note')}</span>
        <button type="button" className="link-btn" onClick={() => setPref('genelKultur', 'kapali')}>{t('gk.turnOff')}</button>
        <Link to="/ayarlar/gorunum" className="link-btn">{t('nav.settings')}</Link>
      </footer>
    </section>
  );
}
