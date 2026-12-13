import { useCallback, useEffect, useRef, useState } from 'react';
import Icon from '../common/Icon';
import { blockFeedMusic } from '../../utils/feedSound';

import { t } from '../../i18n';
import { postBoxRatio } from '../../utils/mediaFit';
/* Tüm oynatıcılar için ortak: ses tercihi ve "aynı anda tek video" kuralı */
let globalMuted = true;
let globalVolume = 1;
let current = null; // şu an oynayan oynatıcının durdurma fonksiyonu
const SPEEDS = [0.5, 1, 1.25, 1.5, 2];

const fmt = (s) => {
  if (!Number.isFinite(s) || s < 0) return '0:00';
  const m = Math.floor(s / 60);
  const r = Math.floor(s % 60);
  return `${m}:${String(r).padStart(2, '0')}`;
};

/**
 * Instagram / LinkedIn tarzı video oynatıcı.
 *  - Ekranda görününce sessiz otomatik oynar, çıkınca durur; aynı anda yalnızca tek video oynar.
 *  - Dokun/tıkla: oynat-duraklat. Ses aç/kapa + ses ayarı, ilerleme çubuğu (sürükle), hız, tam ekran.
 *  - Klavye: Boşluk/K oynat, M ses, F tam ekran, ←/→ 5 sn.
 * `autoPlay={false}` ise (önizleme vb.) otomatik oynatma yapılmaz.
 */
export default function VideoPlayer({ src, poster, autoPlay = true, className = '' }) {
  const wrapRef = useRef(null);
  const vref = useRef(null);
  const hideTimer = useRef(null);
  const [playing, setPlaying] = useState(false);
  const [muted, setMuted] = useState(globalMuted);
  const [volume, setVolume] = useState(globalVolume);
  const [time, setTime] = useState(0);
  const [dur, setDur] = useState(0);
  const [buffering, setBuffering] = useState(false);
  const [ended, setEnded] = useState(false);
  const [full, setFull] = useState(false);
  const [ratio, setRatio] = useState(16 / 9);
  const [showUi, setShowUi] = useState(true);
  const [speed, setSpeed] = useState(1);
  const [speedOpen, setSpeedOpen] = useState(false);
  const [failed, setFailed] = useState(false);

  const audible = useRef(false); // sesli oynuyor mu? (şarkıları susturmak için)
  const setAudible = useCallback((on) => { if (audible.current !== on) { audible.current = on; blockFeedMusic(on); } }, []);
  useEffect(() => () => setAudible(false), [setAudible]);
  const expectPause = useRef(false); // programatik duraklatmalar (kullanıcı tercihi sayılmaz)
  const stop = useCallback(() => {
    const v = vref.current;
    if (v && !v.paused) { expectPause.current = true; v.pause(); }
  }, []);

  const play = useCallback(async () => {
    const v = vref.current;
    if (!v) return;
    if (current && current !== stop) current();
    current = stop;
    v.muted = globalMuted;
    v.volume = globalVolume;
    try { await v.play(); } catch { /* tarayıcı engelledi; kullanıcı dokununca oynar */ }
  }, [stop]);

  const toggle = useCallback(() => {
    const v = vref.current;
    if (!v) return;
    if (v.paused || v.ended) { if (v.ended) v.currentTime = 0; play(); } else v.pause();
  }, [play]);

  const poke = useCallback(() => {
    setShowUi(true);
    clearTimeout(hideTimer.current);
    hideTimer.current = setTimeout(() => setShowUi(false), 2600);
  }, []);
  useEffect(() => () => { clearTimeout(hideTimer.current); if (current === stop) current = null; }, [stop]);

  // Görünürlüğe göre otomatik oynat / durdur
  useEffect(() => {
    if (!autoPlay) return undefined;
    const el = wrapRef.current;
    const v = vref.current;
    if (!el || !v || typeof IntersectionObserver === 'undefined') return undefined;
    let userPaused = false;
    const onPause = () => {
      if (expectPause.current) { expectPause.current = false; return; }
      if (!v.ended) userPaused = true; // kullanıcı kendisi durdurdu: tekrar kendiliğinden başlatma
    };
    v.addEventListener('pause', onPause);
    const io = new IntersectionObserver(([entry]) => {
      if (entry.intersectionRatio >= 0.6) {
        if (!userPaused && v.paused && !v.ended) play();
      } else if (!v.paused) {
        expectPause.current = true; v.pause();
      }
    }, { threshold: [0, 0.6, 1] });
    io.observe(el);
    return () => { io.disconnect(); v.removeEventListener('pause', onPause); };
  }, [autoPlay, play]);

  useEffect(() => {
    const onFs = () => setFull(document.fullscreenElement === wrapRef.current);
    document.addEventListener('fullscreenchange', onFs);
    return () => document.removeEventListener('fullscreenchange', onFs);
  }, []);

  const setMute = (m) => { globalMuted = m; setMuted(m); if (vref.current) vref.current.muted = m; };
  const setVol = (val) => {
    globalVolume = val; setVolume(val);
    const v = vref.current;
    if (v) { v.volume = val; if (val > 0 && globalMuted) setMute(false); if (val === 0) setMute(true); }
  };
  const seek = (t) => { const v = vref.current; if (v && Number.isFinite(t)) { v.currentTime = Math.max(0, Math.min(t, v.duration || t)); setTime(v.currentTime); } };

  const fullscreen = () => {
    const el = wrapRef.current;
    const v = vref.current;
    if (document.fullscreenElement) { document.exitFullscreen?.(); return; }
    if (el?.requestFullscreen) el.requestFullscreen().catch(() => {});
    else if (v?.webkitEnterFullscreen) v.webkitEnterFullscreen(); // iPhone
  };

  const changeSpeed = (s) => { setSpeed(s); setSpeedOpen(false); if (vref.current) vref.current.playbackRate = s; };

  const onKey = (e) => {
    if (e.target.tagName === 'INPUT') return;
    if (e.key === ' ' || e.key === 'k' || e.key === 'K') { e.preventDefault(); toggle(); poke(); }
    else if (e.key === 'm' || e.key === 'M') { e.preventDefault(); setMute(!globalMuted); poke(); }
    else if (e.key === 'f' || e.key === 'F') { e.preventDefault(); fullscreen(); }
    else if (e.key === 'ArrowRight') { e.preventDefault(); seek((vref.current?.currentTime || 0) + 5); poke(); }
    else if (e.key === 'ArrowLeft') { e.preventDefault(); seek((vref.current?.currentTime || 0) - 5); poke(); }
  };

  const pct = dur ? (time / dur) * 100 : 0;
  const uiOn = showUi || !playing || speedOpen;
  // Dikey videolar çok uzamasın: oran 4:5'ten dik olmasın (çerçeve içinde sığdırılır)
  const boxRatio = postBoxRatio(ratio, 1);

  if (failed) return <div className="vp vp--failed" role="alert">{t('vp.failed')}</div>;

  return (
    <div
      ref={wrapRef}
      className={`vp ${full ? 'is-full' : ''} ${uiOn ? 'is-ui' : ''} ${className}`}
      style={full ? undefined : { aspectRatio: String(boxRatio) }}
      tabIndex={0}
      onKeyDown={onKey}
      onMouseMove={poke}
      onTouchStart={poke}
      role="group"
      aria-label={t('vp.player')}
    >
      <video
        ref={vref}
        src={src}
        poster={poster || undefined}
        muted={muted}
        playsInline
        preload="metadata"
        onClick={() => { toggle(); poke(); }}
        onLoadedMetadata={(e) => { setDur(e.currentTarget.duration || 0); const { videoWidth: w, videoHeight: h } = e.currentTarget; if (w && h) setRatio(w / h); }}
        onTimeUpdate={(e) => setTime(e.currentTarget.currentTime)}
        onPlay={(e) => { setPlaying(true); setEnded(false); poke(); setAudible(!e.currentTarget.muted); }}
        onPause={() => { setPlaying(false); setAudible(false); }}
        onEnded={() => { setEnded(true); setPlaying(false); setAudible(false); }}
        onVolumeChange={(e) => { const v = e.currentTarget; setAudible(!v.paused && !v.muted && v.volume > 0); }}
        onWaiting={() => setBuffering(true)}
        onPlaying={() => setBuffering(false)}
        onCanPlay={() => setBuffering(false)}
        onError={() => setFailed(true)}
      />

      {buffering && playing && <span className="vp__spin" aria-hidden="true"><span className="spinner spinner--lg" /></span>}

      {!playing && (
        <button type="button" className="vp__big" onClick={toggle} aria-label={ended ? 'Tekrar oynat' : 'Oynat'}>
          <Icon name={ended ? 'rotateCw' : 'play'} size={30} filled={!ended} />
        </button>
      )}

      {/* Instagram gibi: sağ üstte küçük ses düğmesi her zaman görünür */}
      <button type="button" className="vp__mute" onClick={() => { setMute(!muted); poke(); }} aria-label={muted ? t('vp.unmute') : t('vp.mute')} aria-pressed={!muted}>
        <Icon name={muted ? 'volumeOff' : 'volume'} size={16} />
      </button>

      <div className="vp__bar" onClick={(e) => e.stopPropagation()}>
        <input
          className="vp__seek"
          type="range"
          min="0"
          max={dur || 0}
          step="0.1"
          value={Math.min(time, dur || 0)}
          onChange={(e) => seek(+e.target.value)}
          aria-label="Videoda ilerle"
          style={{ '--p': `${pct}%` }}
        />
        <div className="vp__row">
          <button type="button" className="vp__btn" onClick={toggle} aria-label={playing ? 'Duraklat' : 'Oynat'}>
            <Icon name={playing ? 'pause' : 'play'} size={18} filled={!playing} />
          </button>
          <span className="vp__time">{fmt(time)} / {fmt(dur)}</span>
          <span className="vp__spacer" />
          <span className="vp__vol">
            <button type="button" className="vp__btn" onClick={() => setMute(!muted)} aria-label={muted ? t('vp.unmute') : t('vp.mute')}>
              <Icon name={muted || volume === 0 ? 'volumeOff' : 'volume'} size={18} />
            </button>
            <input type="range" min="0" max="1" step="0.05" value={muted ? 0 : volume} onChange={(e) => setVol(+e.target.value)} aria-label={t('vp.volume')} style={{ '--p': `${(muted ? 0 : volume) * 100}%` }} />
          </span>
          <span className="vp__speedwrap">
            <button type="button" className="vp__btn vp__speedbtn" onClick={() => setSpeedOpen((o) => !o)} aria-haspopup="menu" aria-expanded={speedOpen} aria-label={t('vp.speed')}>{speed}x</button>
            {speedOpen && (
              <ul className="vp__speeds" role="menu">
                {SPEEDS.map((s) => (
                  <li key={s}><button type="button" role="menuitemradio" aria-checked={speed === s} className={speed === s ? 'is-active' : ''} onClick={() => changeSpeed(s)}>{s === 1 ? 'Normal' : `${s}x`}</button></li>
                ))}
              </ul>
            )}
          </span>
          <button type="button" className="vp__btn" onClick={fullscreen} aria-label={full ? t('vp.exitFull') : t('vp.full')}>
            <Icon name={full ? 'minimize' : 'maximize'} size={18} />
          </button>
        </div>
      </div>
    </div>
  );
}
