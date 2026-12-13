import { useCallback, useEffect, useRef, useState } from 'react';
import SchoolEmblem, { EMBLEM_PATHS, EMBLEM_VIEWBOX } from './SchoolEmblem';
import { useT } from '../../i18n';

const KEY = 'karsilama:bekliyor';
const pending = () => { try { return sessionStorage.getItem(KEY) === '1'; } catch { return false; } };
let running = false;

/** Karşılama ekranı açık ya da bekliyor mu? (tanıtım turu ve hoş geldin kartı bunu bekler) */
export const splashDone = () => !running && !pending();

const NAME_LINES = ['FATİH', 'SULTAN', 'MEHMET'];
const reduceMotion = () => window.matchMedia?.('(prefers-reduced-motion: reduce)').matches || document.documentElement.dataset.hareket === 'az';

/** Okul levhası düzeninde ad bloğu. `shine` = yalnız ışık süpürmesi katmanı (aynı metin, üstüne biner). */
function NameBlock({ shine = false }) {
  let n = 0;
  return (
    <div className={`fsplash__name ${shine ? 'fsplash__name--shine' : ''}`} aria-hidden="true">
      {NAME_LINES.map((w) => (
        <span key={w} className="fsplash__line">
          {shine ? w : [...w].map((ch, i) => <span key={i} className="fsplash__ch" style={{ '--n': n++ }}>{ch}</span>)}
        </span>
      ))}
      <span className="fsplash__uni">VAKIF ÜNİVERSİTESİ</span>
      <span className="fsplash__year"><i /><b>1471</b><i /></span>
    </div>
  );
}

/**
 * Markalı karşılama ekranı (SON DOKUNUŞ turu, okul levhasından esinlenen yeni tasarım).
 * HER BAŞARILI GİRİŞTEN sonra bir kez (AuthContext.signInWithTokens → sessionStorage 'karsilama:bekliyor'); yenilemede çıkmaz.
 * Sahne: derin lacivert zemin + yavaş aurora (bordo/altın) + ince sekiz köşeli yıldız deseni.
 * Amblem çizilerek gelir → harfler yumuşakça açılır → "1471" çizgileri uzar → bir kez altın ışık süpürmesi → altta ince ilerleme çizgisi.
 * Süre ≈2,6 sn + 0,45 sn solma. Tıklama / Esc / Enter / "Atla" ile geçilir. Hareketi azalt açıksa sade belirme (≈1,2 sn).
 * Bitince 'karsilama:bitti' olayı → asistan selamı (AssistantGreeting).
 */
export default function SplashScreen() {
  const { t } = useT();
  const [state, setState] = useState(() => (pending() ? 'on' : 'off')); // on → out → off
  const [still] = useState(() => (typeof window !== 'undefined' ? reduceMotion() : false));
  const sweepRef = useRef(null);

  const close = useCallback(() => setState((s) => (s === 'on' ? 'out' : s)), []);

  useEffect(() => {
    if (state !== 'on') return undefined;
    running = true;
    try { sessionStorage.removeItem(KEY); } catch { /* yoksay */ }
    const t1 = setTimeout(close, still ? 1200 : 2450);
    // Satır içi SVG'nin SMIL zaman çizelgesi sayfa açılışında başlar; süpürmeyi bileşen açıldıktan sonra elle başlat
    const t0 = still ? null : setTimeout(() => { try { sweepRef.current?.beginElement?.(); } catch { /* yoksay */ } }, 1250);
    const onKey = (e) => { if (e.key === 'Escape' || e.key === 'Enter' || e.key === ' ') close(); };
    document.addEventListener('keydown', onKey);
    return () => { clearTimeout(t1); clearTimeout(t0); document.removeEventListener('keydown', onKey); };
  }, [state, close, still]);

  useEffect(() => {
    if (state !== 'out') return undefined;
    const t2 = setTimeout(() => {
      running = false;
      setState('off');
      window.dispatchEvent(new Event('acilis:bitti'));
      window.dispatchEvent(new Event('karsilama:bitti'));
    }, 450);
    return () => clearTimeout(t2);
  }, [state]);

  if (state === 'off') return null;

  return (
    <div className={`fsplash ${still ? 'fsplash--still' : ''} ${state === 'out' ? 'is-out' : ''}`} role="presentation" onClick={close} data-splash>
      <div className="fsplash__aurora" aria-hidden="true"><span /><span /><span /></div>
      <svg className="fsplash__pattern" aria-hidden="true" width="100%" height="100%">
        <defs>
          <pattern id="fsplash-star" width="72" height="72" patternUnits="userSpaceOnUse">
            {/* Özgün sekiz köşeli yıldız + bağlantı çizgileri (geleneksel geometrik motiflerden esinlenme) */}
            <path d="M36 14 58 36 36 58 14 36Z M20.4 20.4H51.6V51.6H20.4Z" fill="none" stroke="currentColor" strokeWidth="1" />
            <path d="M0 36H14M58 36H72M36 0V14M36 58V72" stroke="currentColor" strokeWidth="1" />
          </pattern>
          <radialGradient id="fsplash-fade" cx="50%" cy="50%" r="60%">
            <stop offset="0" stopColor="#fff" stopOpacity="1" />
            <stop offset="1" stopColor="#fff" stopOpacity="0" />
          </radialGradient>
          <mask id="fsplash-mask"><rect width="100%" height="100%" fill="url(#fsplash-fade)" /></mask>
        </defs>
        <rect width="100%" height="100%" fill="url(#fsplash-star)" mask="url(#fsplash-mask)" />
      </svg>

      <div className="fsplash__stage">
        <div className="fsplash__lockup" lang="tr" translate="no">
          <div className="fsplash__emblem">
            <SchoolEmblem size="100%" tone="gold" draw />
            {/* Bir kez geçen ışık süpürmesi (SVG degrade) */}
            <svg className="fsplash__emblem-shine" viewBox={EMBLEM_VIEWBOX} aria-hidden="true" focusable="false">
              <defs>
                <linearGradient id="fsplash-sweep" gradientUnits="userSpaceOnUse" x1="-400" y1="0" x2="0" y2="400">
                  <stop offset="0" stopColor="#fff" stopOpacity="0" />
                  <stop offset=".5" stopColor="#fffbea" stopOpacity=".95" />
                  <stop offset="1" stopColor="#fff" stopOpacity="0" />
                  {!still && <animateTransform ref={sweepRef} attributeName="gradientTransform" type="translate" from="-200 -200" to="1300 1300" begin="indefinite" dur="1.1s" fill="freeze" />}
                </linearGradient>
              </defs>
              {!still && EMBLEM_PATHS.map((d, i) => <path key={i} d={d} fill="url(#fsplash-sweep)" />)}
            </svg>
          </div>
          <div className="fsplash__text">
            <NameBlock />
            {!still && <NameBlock shine />}
            <span className="sr-only">Fatih Sultan Mehmet Vakıf Üniversitesi</span>
          </div>
        </div>
        <p className="fsplash__brand" lang="tr" translate="no">SOSYAL AĞ</p>
        <div className="fsplash__progress" aria-hidden="true"><span /></div>
      </div>

      <button type="button" className="fsplash__skip" onClick={(e) => { e.stopPropagation(); close(); }}>{t('common.skip')}</button>
      <span className="sr-only" role="status">{t('splash.welcome')}</span>
    </div>
  );
}
