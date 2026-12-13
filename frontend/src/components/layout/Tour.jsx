import { useCallback, useEffect, useLayoutEffect, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import { useLocation, useNavigate } from 'react-router-dom';
import { useAuth } from '../../context/AuthContext';
import { supabase } from '../../lib/supabase';
import { splashDone } from '../common/SplashScreen';
import { LogoMark } from '../common/FsmvuLogo';
import Icon from '../common/Icon';
import { useT } from '../../i18n';
import { OGRENCI_ALANI_ACIK } from '../../config/features';

const DONE = (id) => `tur:bitti:${id}`;
const isPhone = () => window.matchMedia('(max-width: 768px)').matches;
const isMac = () => /Mac|iPhone|iPad/.test(navigator.platform || '');

/**
 * Rehberli tur adımları. `target`: masaüstü/tablet seçicileri, `phone`: telefon seçicileri.
 * Hedef görünmüyorsa adım atlanır; aynı hedefi gösteren ardışık telefon adımları tek adımda birleşir.
 */
const STEPS = [
  { id: 'akis', icon: 'home', target: ['.rail--stories', '.feed-col'], phone: ['.rail--stories', '.feed-col'] },
  { id: 'paylas', icon: 'plus', target: ['[data-tour="paylas"]'], phone: ['[data-tour="paylas-mobil"]'] },
  { id: 'arama', icon: 'search', target: ['[data-tour="arama"]'], phone: ['[data-tour="arama-mobil"]'] },
  { id: 'mesajlar', icon: 'comment', target: ['.sb a[href="/mesajlar"]'], phone: ['.bn a[href="/mesajlar"]'] },
  { id: 'bildirim', icon: 'bell', target: ['[data-tour="bildirim"]'], phone: ['[data-tour="bildirim"]'] },
  ...(OGRENCI_ALANI_ACIK ? [{ id: 'alan', icon: 'notebook', target: ['[data-tour="alan"]'], phone: ['[data-tour="menu-mobil"]'], phoneId: 'menu' }] : []),
  // Yalnız kulüp temsilcisinde görünür (hedef yoksa adım atlanır)
  { id: 'kulubum', icon: 'briefcase', target: ['[data-tour="kulubum"]'], phone: ['[data-tour="menu-mobil"]'], phoneId: 'menu' },
  { id: 'kulupler', icon: 'users', target: ['[data-tour="kulupler"]'], phone: ['[data-tour="menu-mobil"]'], phoneId: 'menu' },
  { id: 'asistan', icon: 'bot', target: ['[data-tour="asistan"]'], phone: ['[data-tour="asistan"]'] },
  { id: 'ayarlar', icon: 'settings', target: ['[data-tour="ayarlar"]'], phone: ['[data-tour="menu-mobil"]'], phoneId: 'menu' },
];

/** Ekranı karartan katmanda, hedefin etrafında yuvarlak köşeli bir delik (even-odd yol). */
function holePath(h, vw, vh) {
  const r = Math.min(16, h.width / 2, h.height / 2);
  const x = h.left; const y = h.top; const w = h.width; const ht = h.height;
  return `M0 0H${vw}V${vh}H0Z M${x + r} ${y}H${x + w - r}A${r} ${r} 0 0 1 ${x + w} ${y + r}V${y + ht - r}A${r} ${r} 0 0 1 ${x + w - r} ${y + ht}H${x + r}A${r} ${r} 0 0 1 ${x} ${y + ht - r}V${y + r}A${r} ${r} 0 0 1 ${x + r} ${y}Z`;
}

const visible = (el) => {
  if (!el) return false;
  const r = el.getBoundingClientRect();
  const s = getComputedStyle(el);
  return r.width > 0 && r.height > 0 && s.visibility !== 'hidden' && s.display !== 'none';
};
const findTarget = (sels) => (sels || []).map((s) => document.querySelector(s)).find(visible) || null;

function buildSteps() {
  const phone = isPhone();
  const out = [];
  STEPS.forEach((s) => {
    const sels = phone ? s.phone : s.target;
    if (!findTarget(sels)) return;
    const id = phone && s.phoneId ? s.phoneId : s.id;
    if (out.some((x) => x.id === id)) return;
    out.push({ id, icon: id === 'menu' ? 'menu' : s.icon, sels });
  });
  return out;
}

/** Bu kullanıcı turu görmeli mi? (yeni üye ve henüz bitirmemiş; bilgi veritabanında → başka cihazda tekrar çıkmaz) */
function shouldWelcome(user) {
  if (!user) return false;
  try { if (localStorage.getItem(DONE(user.id))) return false; } catch { /* yoksay */ }
  if (user.fsm?.hazir) return !user.fsm.hosgeldinBitti;
  // ek-21 çalışmadıysa: son 21 günde katılan ve bu cihazda görmemiş üyeler
  return Boolean(user.createdAt && Date.now() - new Date(user.createdAt).getTime() < 21 * 864e5);
}

/**
 * Hoş geldin kartı + spot ışıklı rehberli tur. Açılış animasyonu kapandıktan sonra, yeni üyeye akışta bir kez.
 * Ayarlar > Hakkında'dan, hızlı aramadan ve kısayol penceresinden yeniden başlatılır (`tur:baslat` olayı).
 */
export default function Tour() {
  const { user, patchSelf } = useAuth();
  const { t } = useT();
  const { pathname } = useLocation();
  const navigate = useNavigate();
  const [mode, setMode] = useState('off'); // off | welcome | steps
  const [i, setI] = useState(0);
  const [rect, setRect] = useState(null);
  const steps = useRef([]);
  const cardRef = useRef(null);

  const markDone = useCallback(() => {
    if (!user) return;
    try { localStorage.setItem(DONE(user.id), '1'); } catch { /* yoksay */ }
    if (user.fsm?.hazir && !user.fsm.hosgeldinBitti) {
      supabase.rpc('fsm_hosgeldin', { p_bitti: true }).then(({ data }) => patchSelf({ fsm: { hosgeldinBitti: data || new Date().toISOString() } }), () => {});
    }
  }, [user, patchSelf]);

  const close = useCallback(() => { setMode('off'); setRect(null); markDone(); }, [markDone]);

  const startSteps = useCallback(() => {
    steps.current = buildSteps();
    if (!steps.current.length) { close(); return; }
    setI(0);
    setMode('steps');
  }, [close]);

  // Elle başlatma (Ayarlar, hızlı arama, kısayollar)
  useEffect(() => {
    const on = () => {
      if (window.location.pathname !== '/') navigate('/');
      setTimeout(() => setMode('welcome'), 450);
    };
    window.addEventListener('tur:baslat', on);
    return () => window.removeEventListener('tur:baslat', on);
  }, [navigate]);

  // Yeni üye: açılış ekranı bittikten sonra akışta kendiliğinden
  useEffect(() => {
    if (!user || pathname !== '/' || mode !== 'off' || !shouldWelcome(user)) return undefined;
    let timer;
    const go = () => { timer = setTimeout(() => { if (!document.querySelector('[data-overlay-layer], .pce, .sv, .busy')) setMode('welcome'); }, 600); };
    if (splashDone()) go(); else window.addEventListener('acilis:bitti', go, { once: true });
    return () => { clearTimeout(timer); window.removeEventListener('acilis:bitti', go); };
  }, [user, pathname]); // eslint-disable-line react-hooks/exhaustive-deps

  const step = mode === 'steps' ? steps.current[i] : null;

  useLayoutEffect(() => {
    if (!step) return undefined;
    const el = findTarget(step.sels);
    if (el) {
      const r0 = el.getBoundingClientRect();
      if (r0.top < 70 || r0.bottom > window.innerHeight - 20) el.scrollIntoView({ block: 'center', behavior: 'smooth' });
    }
    let raf = 0;
    const measure = () => {
      cancelAnimationFrame(raf);
      raf = requestAnimationFrame(() => {
        if (!el) { setRect(null); return; }
        const r = el.getBoundingClientRect();
        // Çok uzun hedeflerde (akış sütunu) yalnızca üst kısım vurgulanır
        setRect({ top: r.top, left: r.left, width: r.width, height: Math.min(r.height, window.innerHeight * 0.42) });
      });
    };
    measure();
    const tm = setTimeout(measure, 420);
    window.addEventListener('resize', measure);
    window.addEventListener('scroll', measure, true);
    return () => { cancelAnimationFrame(raf); clearTimeout(tm); window.removeEventListener('resize', measure); window.removeEventListener('scroll', measure, true); };
  }, [step]);

  const next = useCallback(() => { if (i + 1 >= steps.current.length) close(); else setI(i + 1); }, [i, close]);
  const prev = useCallback(() => setI((x) => Math.max(0, x - 1)), []);

  useEffect(() => {
    if (mode === 'off') return undefined;
    const onKey = (e) => {
      if (e.key === 'Escape') { e.preventDefault(); close(); }
      else if (mode === 'steps' && (e.key === 'ArrowRight' || e.key === 'ArrowLeft')) {
        e.preventDefault();
        const fwd = (e.key === 'ArrowRight') !== (document.documentElement.dir === 'rtl');
        if (fwd) next(); else prev();
      }
    };
    document.addEventListener('keydown', onKey, true);
    const f = setTimeout(() => cardRef.current?.querySelector('[data-autofocus]')?.focus({ preventScroll: true }), 40);
    return () => { document.removeEventListener('keydown', onKey, true); clearTimeout(f); };
  }, [mode, i, close, next, prev]);

  if (mode === 'off') return null;

  if (mode === 'welcome') {
    const first = (user?.name || '').replace(/^(Prof\.|Doç\.|Dr\.|Öğr\.|Üyesi)\s*/gi, '').split(' ')[0];
    return createPortal(
      <div className="tw-layer" data-overlay-layer>
        <div className="tw" role="dialog" aria-modal="true" aria-labelledby="tw-t" ref={cardRef}>
          <div className="tw__art" aria-hidden="true">
            <svg viewBox="0 0 420 150" preserveAspectRatio="xMidYMax slice">
              <defs><linearGradient id="twg" x1="0" x2="0" y1="0" y2="1"><stop offset="0" stopColor="#fff" stopOpacity=".28" /><stop offset="1" stopColor="#fff" stopOpacity=".05" /></linearGradient></defs>
              <path fill="url(#twg)" d="M0 150v-40h30v-22h26v22h34V62l30-22 30 22v48h26V44h14V30h26v14h14v66h34V82h56v28h30V52l42-36 42 36v98z" />
              <g fill="none" stroke="#fff" strokeOpacity=".55" strokeWidth="2" strokeLinecap="round"><path d="M330 30l22-10 22 10-22 10z" /><path d="M340 35v10c8 5 16 5 24 0V35" /><path d="M374 30v12" /></g>
            </svg>
            <span className="tw__logo"><LogoMark size={64} /></span>
          </div>
          <div className="tw__body">
            <h2 id="tw-t">{t('tour.welcomeTitle')}</h2>
            <p className="tw__hi">{t('tour.welcomeHi', { ad: first })}</p>
            <p>{t('tour.welcomeText')}</p>
            <ul className="tw__list">
              <li><Icon name="home" size={16} /> {t('tour.point1')}</li>
              <li><Icon name="notebook" size={16} /> {t('tour.point2')}</li>
              <li><Icon name="users" size={16} /> {t('tour.point3')}</li>
            </ul>
            <div className="tw__actions">
              <button type="button" className="btn btn--ghost" onClick={close}>{t('tour.later')}</button>
              <button type="button" className="btn btn--primary" data-autofocus onClick={startSteps}>{t('tour.start')} <Icon name="arrowRight" size={16} /></button>
            </div>
          </div>
        </div>
      </div>,
      document.body
    );
  }

  const n = steps.current.length;
  const last = i === n - 1;
  const pad = 8;
  const hole = rect ? { top: rect.top - pad, left: rect.left - pad, width: rect.width + pad * 2, height: rect.height + pad * 2 } : null;
  const vw = window.innerWidth; const vh = window.innerHeight;
  const cw = Math.min(360, vw - 24);
  const ch = 250;
  let cardStyle;
  if (!hole) cardStyle = { left: (vw - cw) / 2, top: Math.max(16, vh / 2 - ch / 2), width: cw };
  else if (vw < 640) cardStyle = hole.top > vh / 2 ? { left: 12, right: 12, top: 16 } : { left: 12, right: 12, bottom: 84 };
  else if (hole.height > vh * 0.3 || hole.width < 90) {
    const right = hole.left + hole.width + 16;
    const top = Math.min(Math.max(16, hole.top), vh - ch - 16);
    cardStyle = right + cw < vw ? { left: right, top, width: cw } : { left: Math.max(16, hole.left - cw - 16), top, width: cw };
  } else {
    const below = hole.top + hole.height + 14;
    const left = Math.min(Math.max(12, hole.left + hole.width / 2 - cw / 2), vw - cw - 12);
    cardStyle = below + ch < vh ? { left, top: below, width: cw } : { left, top: Math.max(12, hole.top - 14 - ch), width: cw };
  }
  const key = (k) => t(`tour.${step.id}.${k}`, { kisayol: isMac() ? '⌘K' : 'Ctrl+K' });

  return createPortal(
    <div className="tour" role="dialog" aria-modal="true" aria-labelledby="tour-t" aria-describedby="tour-d" data-overlay-layer>
      <div className="tour__shade" onClick={close} />
      {hole ? (
        <>
          <div className="tour__mask" style={{ clipPath: `path(evenodd, "${holePath(hole, vw, vh)}")` }} aria-hidden="true" />
          <div className="tour__ring" style={hole} aria-hidden="true" />
        </>
      ) : <div className="tour__dim" aria-hidden="true" />}
      <div className="tour__card" style={cardStyle} ref={cardRef} key={i}>
        <div className="tour__top">
          <span className="tour__ico"><Icon name={step.icon} size={20} /></span>
          <span className="tour__step">{t('tour.stepOf', { i: i + 1, n })}</span>
          <button type="button" className="tour__x" onClick={close} aria-label={t('tour.close')}><Icon name="x" size={18} /></button>
        </div>
        <h2 id="tour-t">{key('title')}</h2>
        <p id="tour-d">{key('text')}</p>
        <div className="tour__dots" aria-hidden="true">{steps.current.map((s, k) => <i key={s.id} className={k === i ? 'is-on' : k < i ? 'is-done' : ''} />)}</div>
        <div className="tour__actions">
          {i === 0
            ? <button type="button" className="btn btn--ghost btn--sm" onClick={close}>{t('common.skip')}</button>
            : <button type="button" className="btn btn--ghost btn--sm" onClick={prev}><Icon name="chevronLeft" size={16} /> {t('common.back')}</button>}
          <button type="button" className="btn btn--primary btn--sm" data-autofocus onClick={next}>
            {last ? t('common.finish') : t('common.next')} {!last && <Icon name="chevronRight" size={16} />}
          </button>
        </div>
      </div>
    </div>,
    document.body
  );
}
