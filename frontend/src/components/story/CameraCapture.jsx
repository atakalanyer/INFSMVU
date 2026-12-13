import { useCallback, useEffect, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import Icon from '../common/Icon';
import { t as tt } from '../../i18n';

/** Kamera desteği var mı? (https veya localhost gerekir.) */
export const cameraSupported = () => typeof navigator !== 'undefined' && Boolean(navigator.mediaDevices?.getUserMedia);

function stopStream(s) { try { s?.getTracks().forEach((t) => t.stop()); } catch { /* yoksay */ } }

/* ----------------------------- Boomerang ----------------------------- */
const BOOM_FRAMES = 14; // ~1 sn'lik çekim
const BOOM_STEP = 70; // kareler arası (ms)
const BOOM_LOOPS = 2; // videoda ileri-geri tekrar sayısı (izleyicide ayrıca döngü yapılır)

/** Tarayıcının kaydedebildiği video biçimleri (önce her yerde oynayan MP4, olmazsa WebM). */
function boomMimes() {
  try {
    if (typeof MediaRecorder === 'undefined' || typeof MediaRecorder.isTypeSupported !== 'function') return [];
    const list = ['video/mp4;codecs=avc1', 'video/mp4', 'video/webm;codecs=vp9', 'video/webm;codecs=vp8', 'video/webm'];
    return list.filter((m) => MediaRecorder.isTypeSupported(m));
  } catch { return []; }
}
/** Boomerang çekilebilir mi? (kamera + tuval akışı + MediaRecorder). Değilse düğme hiç gösterilmez. */
export const boomerangSupported = () => {
  try {
    return cameraSupported() && typeof HTMLCanvasElement !== 'undefined'
      && typeof HTMLCanvasElement.prototype.captureStream === 'function' && boomMimes().length > 0;
  } catch { return false; }
};
const wait = (ms) => new Promise((r) => { setTimeout(r, ms); });

/** Kareleri verilen sırayla tuvale çizip MediaRecorder ile kaydeder. Takılırsa süre sınırıyla hata verir. */
async function encodeFrames(frames, order, W, H, mime) {
  const out = document.createElement('canvas'); out.width = W; out.height = H;
  const octx = out.getContext('2d');
  octx.drawImage(frames[0], 0, 0);
  const stream = out.captureStream(30);
  const stopAll = () => { try { stream.getTracks().forEach((t) => t.stop()); } catch { /* yoksay */ } };
  let rec;
  try { rec = new MediaRecorder(stream, { mimeType: mime, videoBitsPerSecond: 2500000 }); } catch (e) { stopAll(); throw e; }
  const chunks = [];
  rec.ondataavailable = (e) => { if (e.data && e.data.size) chunks.push(e.data); };
  const done = new Promise((res, rej) => { rec.onstop = res; rec.onerror = (e) => rej(e?.error || new Error('rec')); });
  const limit = order.length * BOOM_STEP + 5000;
  const guard = wait(limit).then(() => { throw new Error('timeout'); });
  try {
    rec.start(250);
    for (const i of order) {
      octx.drawImage(frames[i], 0, 0);
      await wait(BOOM_STEP); // eslint-disable-line no-await-in-loop
    }
    await wait(BOOM_STEP);
    if (rec.state !== 'inactive') rec.stop();
    await Promise.race([done, guard]);
  } catch (e) {
    try { if (rec.state !== 'inactive') rec.stop(); } catch { /* yoksay */ }
    stopAll();
    throw e;
  }
  stopAll();
  const type = mime.startsWith('video/mp4') ? 'video/mp4' : 'video/webm';
  const blob = new Blob(chunks, { type });
  if (blob.size < 2000) throw new Error('empty');
  return { blob, type };
}

/** Kameradan kısa kare dizisi alır, ileri-geri sırayla tuvale çizip kısa bir video üretir. */
async function recordBoomerang(video, mirror) {
  const vw = video.videoWidth; const vh = video.videoHeight;
  if (!vw || !vh) throw new Error('video');
  const k = Math.min(1, 720 / Math.max(vw, vh));
  const W = Math.round((vw * k) / 2) * 2; const H = Math.round((vh * k) / 2) * 2;
  const frames = [];
  for (let i = 0; i < BOOM_FRAMES; i += 1) {
    const c = document.createElement('canvas'); c.width = W; c.height = H;
    const ctx = c.getContext('2d');
    if (mirror) { ctx.translate(W, 0); ctx.scale(-1, 1); }
    ctx.drawImage(video, 0, 0, W, H);
    frames.push(c);
    await wait(BOOM_STEP); // eslint-disable-line no-await-in-loop
  }
  const order = [];
  for (let l = 0; l < BOOM_LOOPS; l += 1) {
    for (let i = 0; i < frames.length; i += 1) order.push(i);
    for (let i = frames.length - 2; i > 0; i -= 1) order.push(i);
  }
  // MP4 olmazsa (bazı tarayıcılar "destekliyorum" deyip kaydedemez) sıradaki biçim denenir
  let res = null; let last = null;
  const tried = new Set();
  for (const mime of boomMimes()) {
    const base = mime.split(';')[0];
    if (tried.has(base)) continue; // aynı türün başka çeşidini boşuna deneme
    try { res = await encodeFrames(frames, order, W, H, mime); break; } // eslint-disable-line no-await-in-loop
    catch (e) { last = e; tried.add(base); }
  }
  if (!res) throw last || new Error('rec');
  const poster = await new Promise((r) => { frames[0].toBlob(r, 'image/jpeg', 0.82); });
  return {
    file: new File([res.blob], `boomerang-${Date.now()}.${res.type === 'video/mp4' ? 'mp4' : 'webm'}`, { type: res.type }),
    poster,
    seconds: (order.length * BOOM_STEP) / 1000,
  };
}

/**
 * Sayfa içi kamera: izin ister, canlı görüntü gösterir, fotoğraf çeker (mode='boomerang': kısa ileri-geri video).
 * Masaüstünde dosya penceresi yerine gerçek kamerayı açar. Hata olursa onFail(mesaj) çağrılır;
 * üst bileşen "Galeriden seç"e yönlendirebilir.
 */
export default function CameraCapture({ onCapture, onClose, onFail, mode = 'photo' }) {
  const boom = mode === 'boomerang';
  const videoRef = useRef(null);
  const streamRef = useRef(null);
  const [facing, setFacing] = useState('user');
  const [ready, setReady] = useState(false);
  const [shot, setShot] = useState(null); // { blob, url }
  const [multi, setMulti] = useState(false);
  const [rec, setRec] = useState(false);
  const [err, setErr] = useState('');

  const start = useCallback(async (face) => {
    stopStream(streamRef.current);
    streamRef.current = null;
    setReady(false);
    try {
      const stream = await navigator.mediaDevices.getUserMedia({ audio: false, video: { facingMode: { ideal: face }, width: { ideal: 1280 }, height: { ideal: 1280 } } });
      streamRef.current = stream;
      const v = videoRef.current;
      if (v) { v.srcObject = stream; await v.play().catch(() => {}); }
      setReady(true);
      try { const list = await navigator.mediaDevices.enumerateDevices(); setMulti(list.filter((d) => d.kind === 'videoinput').length > 1); } catch { /* yoksay */ }
    } catch (e) {
      const name = e?.name || '';
      const msg = name === 'NotAllowedError' || name === 'SecurityError' ? tt('cam.denied') : name === 'NotFoundError' || name === 'OverconstrainedError' ? tt('cam.none') : tt('cam.error');
      onFail?.(msg);
    }
  }, [onFail]);

  useEffect(() => {
    if (!cameraSupported()) { onFail?.(tt('cam.none')); return undefined; }
    start(facing);
    return () => stopStream(streamRef.current);
  }, [facing]); // eslint-disable-line react-hooks/exhaustive-deps

  useEffect(() => () => { if (shot?.url) URL.revokeObjectURL(shot.url); }, [shot]);
  // "Tekrar çek" sonrası canlı görüntü yeniden bağlansın
  useEffect(() => {
    const v = videoRef.current; const st = streamRef.current;
    if (!shot && v && st && v.srcObject !== st) { v.srcObject = st; v.play?.().catch(() => {}); }
  }, [shot]);
  const live = useRef(true);
  useEffect(() => { live.current = true; return () => { live.current = false; }; }, []);
  useEffect(() => {
    const onKey = (e) => { if (e.key === 'Escape') onClose?.(); };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [onClose]);

  const snap = () => {
    const v = videoRef.current;
    if (!v || !v.videoWidth) return;
    const c = document.createElement('canvas');
    c.width = v.videoWidth; c.height = v.videoHeight;
    const ctx = c.getContext('2d');
    if (facing === 'user') { ctx.translate(c.width, 0); ctx.scale(-1, 1); } // ön kamera aynalı önizleme gibi kaydedilsin
    ctx.drawImage(v, 0, 0, c.width, c.height);
    c.toBlob((blob) => { if (blob) setShot({ blob, url: URL.createObjectURL(blob) }); }, 'image/jpeg', 0.92);
  };
  const shootBoom = async () => {
    const v = videoRef.current;
    if (!v || !v.videoWidth || rec) return;
    setRec(true); setErr('');
    try {
      const r = await recordBoomerang(v, facing === 'user');
      if (!live.current) return;
      setShot({ blob: r.file, url: URL.createObjectURL(r.file), boom: r });
    } catch {
      if (live.current) setErr(tt('cam.boomFailed'));
    }
    if (live.current) setRec(false);
  };
  const use = () => {
    if (!shot) return;
    stopStream(streamRef.current);
    if (shot.boom) { onCapture(shot.boom.file, { boom: true, poster: shot.boom.poster, seconds: shot.boom.seconds }); return; }
    const file = new File([shot.blob], `kamera-${Date.now()}.jpg`, { type: 'image/jpeg' });
    onCapture(file);
  };

  return createPortal(
    <div className="cam" role="dialog" aria-modal="true" aria-label={tt('cam.title')}>
      <div className="cam__top">
        <button type="button" className="sed__icon" onClick={onClose} aria-label={tt('common.close')}><Icon name="x" size={22} /></button>
        <strong>{boom ? tt('st.boomerang') : tt('cam.title')}</strong>
        {multi && !shot && !rec ? <button type="button" className="sed__icon" onClick={() => setFacing((f) => (f === 'user' ? 'environment' : 'user'))} aria-label={tt('cam.flip')}><Icon name="refresh" size={20} /></button> : <span className="cam__sp" />}
      </div>
      <div className="cam__stage">
        {shot ? (shot.boom ? <video src={shot.url} autoPlay loop muted playsInline /> : <img src={shot.url} alt="" />) : <video ref={videoRef} playsInline muted autoPlay className={facing === 'user' ? 'is-mirror' : ''} />}
        {!shot && !ready && <p className="cam__hint"><span className="spinner" /> {tt('cam.starting')}</p>}
        {rec && <p className="cam__hint cam__hint--rec" role="status"><span className="spinner" /> {tt('cam.boomRec')}</p>}
        {err && <p className="cam__hint" role="alert">{err}</p>}
      </div>
      <div className="cam__bar">
        {shot ? (
          <>
            <button type="button" className="btn btn--light" onClick={() => setShot(null)}>{tt('cam.retake')}</button>
            <button type="button" className="btn btn--primary" onClick={use}><Icon name="check" size={16} /> {tt('cam.use')}</button>
          </>
        ) : (
          <button type="button" className={`cam__shutter ${boom ? 'cam__shutter--boom' : ''} ${rec ? 'is-rec' : ''}`} onClick={boom ? shootBoom : snap} disabled={!ready || rec} aria-label={boom ? tt('cam.boomShoot') : tt('cam.shoot')}><span>{boom ? <Icon name="refresh" size={22} /> : null}</span></button>
        )}
      </div>
    </div>,
    document.body
  );
}
