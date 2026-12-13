import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import Icon from '../common/Icon';
import Avatar from '../common/Avatar';
import MusicPicker from '../social/MusicPicker';
import MusicChip from '../social/MusicChip';
import StoryOverlayLayer from './StoryOverlayLayer';
import StoryTextEditor from './StoryTextEditor';
import { DrawPad } from './StoryDraw';
import CameraCapture, { boomerangSupported, cameraSupported } from './CameraCapture';
import {
  DEF_SIZE, EMOJI_GROUPS, FILTERS, LIM, LOC_VARIANTS, MAX_DRAW_POINTS, MAX_OVERLAYS, SLIDER_EMOJIS,
  TEXT_BACKDROPS, TEXT_COLORS, backdropCss, cleanPlace, drawPointCount, filterCss, overlayTexts,
} from './storyFx';
import { useAuth } from '../../context/AuthContext';
import { useStories } from '../../context/StoriesContext';
import { supabase } from '../../lib/supabase';
import { PROFILE_COLUMNS, toUser } from '../../lib/mappers';
import { bakeBackdrop, bakeStoryImage, checkPostImage, checkStoryVideo, MAX_STORY_SECONDS, MAX_VIDEO_MB } from '../../utils/postMedia';
import { inappropriateMsg, isInappropriate } from '../../utils/contentFilter';
import { pauseClip, playClip } from '../../utils/audioBus';
import { currentPosition, reversePlaces, searchPlaces } from '../../utils/places';
import { getLang, t as tt, tj } from '../../i18n';
import { lockScroll } from '../../utils/scrollLock';
import '../../styles/story-stickers.css';
import '../../styles/story-editor.css';

let uid = 0;
const nid = (p = 'n') => `${p}${Date.now().toString(36)}${(uid += 1)}`;
const MAX_SLIDES = 10;
const HISTORY = 40;
// Görünüm: fotoğraf 9:16 tuvalde 'contain' tabanlı; z/x/y ile sığdır (mode 'fit') ya da doldur (mode 'fill') yerleşimi.
// auto: true iken pencere boyutu değişince yeniden hesaplanır; kullanıcı sürükleyip büyütünce false olur.
const NO_VIEW = { z: 1, x: 0, y: 0, r: 0, fit: 'contain', mode: 'fit', auto: true };
const ZMIN = 0.3; const ZMAX = 8;
const TOP_PAD = 56; const BOTTOM_PAD = 96; // üst satır ve alt "açıklama + Hikâyelerin" bölümü için ayrılan pay (px)
/**
 * Fotoğrafı tuvale yerleştirir (hiç kırpmadan):
 *  - 'fit': görünen alanın kontrollerle örtülmeyen iç bölgesine sığdırır (büyütmeden fazla değil; tam sığar).
 *  - oran görünen alana çok yakınsa (±%8): görünen alanın tamamına sığdırır (yine kırpmadan).
 *  - 'fill' (Doldur, kullanıcı seçer): görünen alanı kaplar.
 * Dönen z/x/y, bakeStoryImage ve CSS dönüşümüyle birebir aynı yorumlanır (contain tabanı × z, merkez kayması %).
 */
function autoView(mode, w, h, g) {
  if (!w || !h || !g) return { ...NO_VIEW, mode };
  const base = Math.min(g.cw / w, g.ch / h);
  const vw = g.vis.x1 - g.vis.x0; const vh = g.vis.y1 - g.vis.y0;
  const near = Math.abs((w / h) / (vw / vh) - 1) < 0.08;
  let s; let cx; let cy;
  if (mode === 'fill') {
    s = Math.max(vw / w, vh / h); cx = (g.vis.x0 + g.vis.x1) / 2; cy = (g.vis.y0 + g.vis.y1) / 2;
  } else if (near) {
    // Oran ekrana çok yakın: tüm görünen alana sığdır (neredeyse tam dolu, ama tek piksel bile kırpılmaz)
    s = Math.min(vw / w, vh / h); cx = (g.vis.x0 + g.vis.x1) / 2; cy = (g.vis.y0 + g.vis.y1) / 2;
  } else {
    // Instagram gibi: yanlar SIFIR → önce görünen GENİŞLİĞE sığdır. Araç çubuklarının arasına sığıyorsa orada,
    // sığmıyorsa tüm görünen alanda ortala; görünen alandan da uzunsa (9:16'dan uzun) Sığdır = yüksekliğe sığdır.
    const ih = Math.max(40, g.inner.y1 - g.inner.y0);
    s = vw / w; cx = (g.vis.x0 + g.vis.x1) / 2;
    if (h * s <= ih) cy = (g.inner.y0 + g.inner.y1) / 2;
    else { s = Math.min(s, vh / h); cy = (g.vis.y0 + g.vis.y1) / 2; }
  }
  const r3 = (v) => Math.round(v * 1000) / 1000;
  return { z: r3(clamp(s / base, ZMIN, ZMAX)), x: r3(((cx - g.cw / 2) / g.cw) * 100), y: r3(((cy - g.ch / 2) / g.ch) * 100), r: 0, fit: 'contain', mode, auto: true };
}
const EDITABLE = ['poll', 'question', 'slider', 'countdown'];
const PRIVACY_KEY = 'hikaye-konum-bilgi';
const clamp = (v, a, b) => Math.min(b, Math.max(a, v));
const freeMedia = (m) => { try { if (m?.url) URL.revokeObjectURL(m.url); if (m?.posterUrl) URL.revokeObjectURL(m.posterUrl); } catch { /* yoksay */ } };
const pad2 = (n) => String(n).padStart(2, '0');
const toLocalInput = (ms) => { const d = new Date(ms); return `${d.getFullYear()}-${pad2(d.getMonth() + 1)}-${pad2(d.getDate())}T${pad2(d.getHours())}:${pad2(d.getMinutes())}`; };
const mmss = (s) => `${Math.floor(s / 60)}:${pad2(Math.floor(s % 60))}`;
const viewDiff = (v) => v.auto === false;
const store = { get(k) { try { return localStorage.getItem(k); } catch { return null; } }, set(k, v) { try { localStorage.setItem(k, v); } catch { /* yoksay */ } } };

/** Hikâye editörü (Instagram gibi): tam ekran medya; sağda dikey araç sütunu; altta açıklama + "Hikâyelerin" çubuğu. */
export default function StoryCreator({ onClose }) {
  const { user, cacheProfiles } = useAuth();
  const { createStory, locationReady } = useStories();
  const rootRef = useRef(null);
  const colRef = useRef(null);
  const canvasRef = useRef(null);
  const fileRef = useRef(null);
  const boomRef = useRef(null); // kamera API'si yoksa Bumerang yerine telefonun kamerasıyla kısa video
  const camRef = useRef(null);

  const [slides, setSlides] = useState([]); // [{ id, media, items, filter, view, music, caption }]
  const [cur, setCur] = useState(0);
  const [sel, setSel] = useState(null);
  const [panel, setPanel] = useState(null);
  const [editId, setEditId] = useState(null);
  const [form, setForm] = useState(null);
  const [more, setMore] = useState(false);
  const [pen, setPen] = useState({ c: '#ffffff', w: 1.6, mode: 'pen' });
  const [pickMusic, setPickMusic] = useState(false);
  const [camOpen, setCamOpen] = useState(null);
  const [sound, setSound] = useState(false);
  const [busy, setBusy] = useState(false);
  const [progress, setProgress] = useState(null);
  const [error, setError] = useState('');
  const [note, setNote] = useState('');
  const [askClose, setAskClose] = useState(false);
  const [q, setQ] = useState('');
  const [found, setFound] = useState([]);
  const [eq, setEq] = useState('');
  const [bounds, setBounds] = useState(null); // yeni öğelerin konacağı, kontrollerle örtülmeyen bölge (tuval %)
  const [visB, setVisB] = useState(null); // ekranda görünen bölge (tuval %, güvenli alan hariç): öğeler buranın tamamında sürüklenir
  const [dragging, setDragging] = useState(null); // { id, over } — sürüklerken kontroller söner, çöp kutusu çıkar
  const trashRef = useRef(null);
  const [capOpen, setCapOpen] = useState(false);
  const [geo, setGeo] = useState(null); // tuval boyutu (px), görünen alan ve kontrollerin örtmediği iç alan (tuval px)
  const safeRef = useRef(null);
  const [, setHistTick] = useState(0);
  const canBoom = useMemo(() => boomerangSupported(), []);

  const slide = slides[cur] || null;
  const media = slide?.media || null;
  const items = useMemo(() => slide?.items || [], [slide]);
  const filter = slide?.filter || 'none';
  const view = slide?.view || NO_VIEW;
  const music = slide?.music || null;
  const current = items.find((i) => i.id === sel) || null;
  const editing = items.find((i) => i.id === editId) || null;

  const slidesRef = useRef(slides);
  slidesRef.current = slides;
  useEffect(() => () => slidesRef.current.forEach((s) => freeMedia(s.media)), []);
  useEffect(() => lockScroll(), []);

  // Klavye açılınca (iOS) alt çubuk ve paneller klavyenin üstünde kalsın: görünür alan takip edilir.
  useEffect(() => {
    const vv = window.visualViewport;
    const el = rootRef.current;
    if (!vv || !el) return undefined;
    const upd = () => {
      el.style.setProperty('--kb', `${Math.round(Math.max(0, window.innerHeight - vv.height - vv.offsetTop))}px`);
      el.style.setProperty('--vvh', `${Math.round(vv.height)}px`);
      el.style.setProperty('--vvt', `${Math.round(Math.max(0, vv.offsetTop))}px`);
      // Klavye açıkken alttaki güvenli alan payı gereksiz (klavye zaten orayı kaplar)
      if (window.innerHeight - vv.height > 80) el.style.setProperty('--txpb', '6px'); else el.style.removeProperty('--txpb');
    };
    upd();
    vv.addEventListener('resize', upd); vv.addEventListener('scroll', upd);
    return () => { vv.removeEventListener('resize', upd); vv.removeEventListener('scroll', upd); };
  }, []);

  // Görünen bölge (yüzde): telefonda 9:16 çerçeve ekranı kaplamak için taşar; öğeler görünen alanda kalsın.
  const hasSlide = Boolean(slide);
  useEffect(() => {
    const col = colRef.current; const cv = canvasRef.current;
    if (!col || !cv) { setBounds(null); return undefined; }
    const upd = () => {
      const a = col.getBoundingClientRect(); const b = cv.getBoundingClientRect();
      if (!b.width || !b.height) return;
      const px = (v) => (v / b.width) * 100; const py = (v) => (v / b.height) * 100;
      const nb = {
        x0: clamp(px(a.left - b.left), 0, 100), x1: clamp(px(a.right - b.left), 0, 100),
        y0: clamp(py(a.top - b.top + 56), 0, 100), y1: clamp(py(a.bottom - b.top - 150), 0, 100),
      };
      if (nb.y1 - nb.y0 < 30) { nb.y0 = clamp(py(a.top - b.top), 0, 100); nb.y1 = clamp(py(a.bottom - b.top), 0, 100); }
      const same4 = (o, n) => o && Math.abs(o.x0 - n.x0) < 0.1 && Math.abs(o.y0 - n.y0) < 0.1 && Math.abs(o.x1 - n.x1) < 0.1 && Math.abs(o.y1 - n.y1) < 0.1;
      setBounds((o) => (same4(o, nb) ? o : nb));
      // Sığdırma için geometri (tuval pikseli): görünen alan + üst/alt kontrollerin örtmediği iç alan
      let st = 0; let sb = 0;
      try { const cs = getComputedStyle(safeRef.current); st = parseFloat(cs.paddingTop) || 0; sb = parseFloat(cs.paddingBottom) || 0; } catch { /* yoksay */ }
      const nv = {
        x0: clamp(px(a.left - b.left), 0, 100), x1: clamp(px(a.right - b.left), 0, 100),
        y0: clamp(py(a.top - b.top + st + 6), 0, 100), y1: clamp(py(a.bottom - b.top - sb - 6), 0, 100),
      };
      setVisB((o) => (same4(o, nv) ? o : nv));
      const vis = { x0: Math.max(0, a.left - b.left), x1: Math.min(b.width, a.right - b.left), y0: Math.max(0, a.top - b.top), y1: Math.min(b.height, a.bottom - b.top) };
      const inner = { x0: vis.x0, x1: vis.x1, y0: vis.y0 + st + TOP_PAD, y1: vis.y1 - BOTTOM_PAD - sb };
      if (inner.y1 - inner.y0 < (vis.y1 - vis.y0) * 0.45) { inner.y0 = vis.y0; inner.y1 = vis.y1; } // çok kısa ekran: tüm görünen alan
      const ng = { cw: b.width, ch: b.height, vis, inner };
      const same = (o) => o && ['cw', 'ch'].every((k) => Math.abs(o[k] - ng[k]) < 0.5) && ['x0', 'x1', 'y0', 'y1'].every((k) => Math.abs(o.vis[k] - vis[k]) < 0.5 && Math.abs(o.inner[k] - inner[k]) < 0.5);
      setGeo((o) => (same(o) ? o : ng));
    };
    upd();
    let ro = null;
    try { ro = new ResizeObserver(upd); ro.observe(col); ro.observe(cv); } catch { /* yoksay */ }
    window.addEventListener('resize', upd);
    return () => { ro?.disconnect(); window.removeEventListener('resize', upd); };
  }, [hasSlide]);
  const midX = bounds ? (bounds.x0 + bounds.x1) / 2 : 50;
  const yAt = (f) => (bounds ? bounds.y0 + (bounds.y1 - bounds.y0) * f : 10 + 80 * f);

  // Otomatik yerleşim: medya boyutu öğrenilince ya da pencere/cihaz değişince (yalnız 'auto' görünümler) yeniden hesapla
  useEffect(() => {
    if (!geo) return;
    setSlides((list) => {
      let changed = false;
      const next = list.map((s) => {
        if (!s.view?.auto || !s.media?.w || (s.media.kind !== 'image' && s.media.kind !== 'video')) return s;
        const v = autoView(s.view.mode || 'fit', s.media.w, s.media.h, geo);
        if (['z', 'x', 'y'].every((k) => Math.abs((s.view[k] || 0) - v[k]) < 0.01) && s.view.mode === v.mode) return s;
        changed = true;
        return { ...s, view: v };
      });
      return changed ? next : list;
    });
  }, [geo, slides.map((s) => `${s.id}:${s.media?.w || 0}:${s.view?.auto ? s.view.mode : 'm'}`).join('|')]); // eslint-disable-line react-hooks/exhaustive-deps
  /** Medyanın gerçek boyutu (img/video yüklenince) — sığdırma hesabı için. */
  const setDims = (id, w, h) => {
    if (!w || !h) return;
    setSlides((list) => list.map((s) => (s.id === id && (s.media.w !== w || s.media.h !== h) ? { ...s, media: { ...s.media, w, h } } : s)));
  };

  /* ------------------------------ Slayt yardımcıları ------------------------------ */
  const updSlide = useCallback((fn) => setSlides((list) => list.map((s, i) => (i === cur ? { ...s, ...fn(s) } : s))), [cur]);
  const setItems = useCallback((fn) => updSlide((s) => ({ items: typeof fn === 'function' ? fn(s.items) : fn })), [updSlide]);
  const patch = useCallback((id, p) => setItems((list) => list.map((i) => (i.id === id ? { ...i, ...p } : i))), [setItems]);
  const setFilter = (f) => updSlide(() => ({ filter: f }));
  const setView = (v) => updSlide((s) => ({ view: typeof v === 'function' ? v(s.view) : v }));
  const setMusic = (m) => updSlide(() => ({ music: m }));

  /* ------------------------------ Geri al / yinele ------------------------------ */
  const hist = useRef({});
  const gesturing = useRef(false);
  const H = () => {
    if (!slide) return null;
    if (!hist.current[slide.id]) hist.current[slide.id] = { past: [], future: [], base: slide.items };
    return hist.current[slide.id];
  };
  const commit = () => {
    const h = H();
    if (!h || h.base === items) return;
    h.past.push(h.base);
    if (h.past.length > HISTORY) h.past.shift();
    h.future = []; h.base = items;
    setHistTick((n) => n + 1);
  };
  useEffect(() => {
    if (!slide || gesturing.current) return undefined;
    const t = setTimeout(commit, 400);
    return () => clearTimeout(t);
  }, [items]); // eslint-disable-line react-hooks/exhaustive-deps
  const restore = (list) => {
    setItems(list);
    if (sel && !list.some((i) => i.id === sel)) setSel(null);
    if (editId && !list.some((i) => i.id === editId)) { setEditId(null); setPanel(null); }
    setHistTick((n) => n + 1);
  };
  const undo = () => {
    const h = H();
    if (!h) return;
    if (h.base !== items) { h.future.push(items); restore(h.base); return; }
    if (!h.past.length) return;
    h.future.push(items);
    h.base = h.past.pop();
    restore(h.base);
  };
  const redo = () => {
    const h = H();
    if (!h || !h.future.length) return;
    h.past.push(h.base);
    h.base = h.future.pop();
    restore(h.base);
  };
  const hNow = slide ? hist.current[slide.id] : null;
  const canUndo = Boolean(hNow && (hNow.past.length || hNow.base !== items));
  const canRedo = Boolean(hNow && hNow.future.length);

  /* ------------------------------ Dosya seçimi ------------------------------ */
  const mediaFrom = async (file, extra = {}) => {
    if (extra.boom) {
      if (file.size > MAX_VIDEO_MB * 1024 * 1024) throw new Error(tt('pm.videoMb', { n: MAX_VIDEO_MB }));
      return { file, kind: 'video', boom: true, poster: extra.poster || null, url: URL.createObjectURL(file), posterUrl: extra.poster ? URL.createObjectURL(extra.poster) : '' };
    }
    if (file.type.startsWith('video/')) {
      const { poster } = await checkStoryVideo(file);
      return { file, kind: 'video', poster, url: URL.createObjectURL(file), posterUrl: poster ? URL.createObjectURL(poster) : '' };
    }
    checkPostImage(file);
    return { file, kind: 'image', poster: null, url: URL.createObjectURL(file), posterUrl: '' };
  };
  const newSlide = (m, list = []) => {
    const s = { id: nid('s'), media: m, items: list, filter: 'none', view: NO_VIEW, music: null, caption: '' };
    hist.current[s.id] = { past: [], future: [], base: list };
    return s;
  };

  const addFiles = async (fileList, extra) => {
    const files = [...(fileList || [])].filter(Boolean);
    if (!files.length) return;
    setError(''); setNote('');
    const room = MAX_SLIDES - slidesRef.current.length;
    if (room <= 0) { setError(tt('st.multiMax', { n: MAX_SLIDES })); return; }
    if (files.length > room) setNote(tt('st.multiMax', { n: MAX_SLIDES }));
    const made = []; const errs = [];
    for (const f of files.slice(0, room)) {
      try { made.push(newSlide(await mediaFrom(f, extra))); } // eslint-disable-line no-await-in-loop
      catch (e) { errs.push(e.message || tt('st.fileFailed')); }
    }
    if (errs.length) setError(errs[0]);
    if (!made.length) return;
    const start = slidesRef.current.length;
    setSlides((list) => [...list, ...made]);
    setCur(start); setSel(null); setPanel(null); setEditId(null);
  };

  const startText = () => {
    setError(''); setNote('');
    const tx = { id: nid(), k: 'text', text: '', color: '#ffffff', bg: 'none', font: 'modern', align: 'center', size: DEF_SIZE.text, x: 50, y: 50 };
    const s = newSlide({ kind: 'text', backdrop: TEXT_BACKDROPS[0].id, url: '', posterUrl: '' }, [tx]);
    const start = slidesRef.current.length;
    setSlides((list) => [...list, s]);
    setCur(start); setSel(tx.id); setEditId(tx.id); setPanel('text');
  };

  const removeSlide = (i) => {
    const s = slides[i];
    if (!s) return;
    freeMedia(s.media);
    delete hist.current[s.id];
    const next = slides.filter((_, k) => k !== i);
    setSlides(next);
    setCur(Math.max(0, Math.min(next.length - 1, i < cur ? cur - 1 : cur)));
    setSel(null); setEditId(null);
    if (!next.length) setPanel(null);
  };
  const goSlide = (i) => { if (i === cur) return; setCur(i); setSel(null); setEditId(null); };

  const openCamera = (mode = 'photo') => {
    setError('');
    if (mode === 'boomerang') {
      if (canBoom) { setCamOpen('boomerang'); return; }
      // Sayfa içi kamera yok (ör. http:// yerel ağ adresi güvenli bağlam değil → navigator.mediaDevices yok):
      // sekme yine görünür; nedenini söyle ve telefonun kendi kamerasıyla kısa video çekmeyi aç.
      setError(tt('st.boomNoCam'));
      boomRef.current?.click();
      return;
    }
    if (cameraSupported()) setCamOpen('photo'); else camRef.current?.click();
  };

  /* ------------------------------ Öğeler ------------------------------ */
  const visibleCount = items.filter((i) => i.k !== 'crop').length;
  // Yeni öğe, görünen alanda ve mümkünse başka bir öğeyle çakışmayan bir yüksekliğe konur
  const freeY = () => {
    const ys = items.filter((i) => i.k !== 'draw' && i.k !== 'crop').map((i) => i.y);
    const span = bounds ? bounds.y1 - bounds.y0 : 80;
    const f = [0.5, 0.3, 0.7, 0.18, 0.4, 0.6, 0.82].find((v) => !ys.some((u) => Math.abs(u - yAt(v)) < span * 0.11));
    return yAt(f ?? 0.42 + (visibleCount % 4) * 0.06);
  };
  const add = (o) => {
    if (visibleCount >= MAX_OVERLAYS) { setError(tt('st.maxItems', { n: MAX_OVERLAYS })); return null; }
    setError('');
    const it = { id: nid(), x: midX, y: freeY(), size: DEF_SIZE[o.k], rot: 0, ...o };
    setItems((l) => [...l, it]); setSel(it.id);
    return it;
  };
  const remove = (id) => { setItems((list) => list.filter((i) => i.id !== id)); setSel(null); setDragging(null); if (editId === id) setEditId(null); setPanel(null); setForm(null); };

  const closePanel = () => {
    if (editId) {
      const t = items.find((i) => i.id === editId);
      if (t && t.k === 'text' && !t.text.trim()) setItems((l) => l.filter((i) => i.id !== editId));
      setEditId(null); setSel(null);
    }
    if (panel === 'music') pauseClip('story-compose');
    setPanel(null); setForm(null); setEq('');
  };
  const openPanel = (p) => { if (panel === p) { closePanel(); return; } closePanel(); setMore(false); setPanel(p); };
  const addText = () => {
    if (panel === 'text') { closePanel(); return; }
    closePanel(); setMore(false);
    const it = add({ k: 'text', text: '', color: '#ffffff', bg: 'none', font: 'modern', align: 'center', size: DEF_SIZE.text });
    if (it) { setEditId(it.id); setPanel('text'); }
  };
  const editText = (id) => { setSel(id); setEditId(id); setPanel('text'); };

  const addEmoji = (e) => { add({ k: 'emoji', e }); closePanel(); };
  const addMention = (u) => { add({ k: 'mention', uid: u.id, name: u.name }); closePanel(); setQ(''); setFound([]); };
  const addClock = () => { add({ k: 'clock', t: Date.now(), v: 'time' }); closePanel(); };
  const addPlace = (name) => {
    const text = cleanPlace(name);
    if (!text) return;
    if (isInappropriate(text)) { setError(inappropriateMsg()); return; }
    add({ k: 'location', text, variant: 'white' }); // yalnız yer adı — koordinat ASLA öğeye yazılmaz
    closePanel();
  };

  const openForm = (k, o = null) => {
    const base = {
      poll: { q: '', a: tt('st.pollYes'), b: tt('st.pollNo') },
      question: { q: tt('st.askDefault') },
      slider: { q: '', e: SLIDER_EMOJIS[0] },
      countdown: { q: '', at: toLocalInput(Math.ceil((Date.now() + 864e5) / 36e5) * 36e5) },
    }[k];
    const vals = o ? { ...base, ...o, at: o.k === 'countdown' ? toLocalInput(o.at) : base.at } : base;
    setForm({ k, id: o?.id || null, ...vals });
    setPanel('form');
  };
  const saveForm = () => {
    if (!form) return;
    const f = form;
    const fields = {};
    if (f.k === 'poll') {
      if (!f.a.trim() || !f.b.trim()) { setError(tt('st.pollNeed')); return; }
      Object.assign(fields, { q: f.q.trim(), a: f.a.trim(), b: f.b.trim() });
    } else if (f.k === 'question') {
      if (!f.q.trim()) { setError(tt('st.askNeed')); return; }
      fields.q = f.q.trim();
    } else if (f.k === 'slider') {
      Object.assign(fields, { q: f.q.trim(), e: f.e });
    } else if (f.k === 'countdown') {
      const at = new Date(f.at).getTime();
      if (!f.q.trim()) { setError(tt('st.cdNeed')); return; }
      if (!Number.isFinite(at) || at < Date.now() + 60e3 || at > Date.now() + 366 * 864e5) { setError(tt('st.cdBad')); return; }
      Object.assign(fields, { q: f.q.trim(), at });
    }
    if (overlayTexts([{ k: f.k, ...fields }]).some((s) => isInappropriate(s))) { setError(inappropriateMsg()); return; }
    setError('');
    if (f.id) patch(f.id, fields); else add({ k: f.k, ...fields });
    setForm(null); setPanel(null);
  };

  // Kişi arama (etiket)
  useEffect(() => {
    if (panel !== 'mention') return undefined;
    const term = q.trim().replace(/[%_,()]/g, '');
    if (term.length < 2) { setFound([]); return undefined; }
    let dead = false;
    const t = setTimeout(async () => {
      try {
        const { data } = await supabase.from('profiles').select(PROFILE_COLUMNS).ilike('name', `%${term}%`).neq('id', user.id).limit(8);
        if (!dead) { cacheProfiles(data || []); setFound((data || []).map(toUser)); }
      } catch { if (!dead) setFound([]); }
    }, 300);
    return () => { dead = true; clearTimeout(t); };
  }, [q, panel, user.id, cacheProfiles]);

  /* ------------------------------ Konum (gerçek yer adı) ------------------------------ */
  // GİZLİLİK: koordinat yalnız bu ref'te, bellekte durur (yakın yer adlarını bulmak için); öğeye/veritabanına yazılmaz.
  const coords = useRef(null);
  const [loc, setLoc] = useState({ st: 'idle', near: [], list: [], q: '', busy: false, sql: true, info: false, searchErr: false });
  const locate = useCallback(async () => {
    setLoc((l) => ({ ...l, st: 'asking' }));
    try {
      const pos = await currentPosition();
      coords.current = pos;
      if (typeof navigator !== 'undefined' && navigator.onLine === false) { setLoc((l) => ({ ...l, st: 'offline' })); return; }
      setLoc((l) => ({ ...l, st: 'finding' }));
      const near = await reversePlaces(pos.lat, pos.lon, getLang());
      setLoc((l) => ({ ...l, st: near.length ? 'ok' : 'none', near }));
    } catch (e) {
      const code = e?.code || (typeof navigator !== 'undefined' && navigator.onLine === false ? 'offline' : 'net');
      setLoc((l) => ({ ...l, st: code }));
    }
  }, []);
  useEffect(() => {
    if (panel !== 'loc') return undefined;
    let live = true;
    const firstTime = !store.get(PRIVACY_KEY);
    if (firstTime) store.set(PRIVACY_KEY, '1');
    setLoc((l) => ({ ...l, info: firstTime || l.info, q: '', list: [] }));
    locationReady().then((ok) => { if (live) setLoc((l) => ({ ...l, sql: ok })); });
    if (!coords.current) locate();
    else setLoc((l) => (l.near.length ? { ...l, st: 'ok' } : l));
    return () => { live = false; };
  }, [panel]); // eslint-disable-line react-hooks/exhaustive-deps
  useEffect(() => {
    if (panel !== 'loc') return undefined;
    const term = loc.q.trim();
    if (term.length < 2) { setLoc((l) => (l.list.length || l.busy ? { ...l, list: [], busy: false } : l)); return undefined; }
    const ac = new AbortController();
    setLoc((l) => ({ ...l, busy: true }));
    const t = setTimeout(async () => {
      try {
        const list = await searchPlaces(term, getLang(), coords.current, ac.signal);
        if (!ac.signal.aborted) setLoc((l) => ({ ...l, list, busy: false, searchErr: false }));
      } catch (e) {
        if (e?.name !== 'AbortError') setLoc((l) => ({ ...l, list: [], busy: false, searchErr: true }));
      }
    }, 400);
    return () => { clearTimeout(t); ac.abort(); };
  }, [loc.q, panel]);
  const locMsg = {
    asking: tt('st.locAsking'), finding: tt('st.locFinding'), denied: tt('st.locDenied'), unavailable: tt('st.locUnavailable'),
    unsupported: tt('st.locUnsupported'), timeout: tt('st.locTimeout'), offline: tt('st.locOffline'), net: tt('st.locNet'), none: tt('st.locNone'),
  }[loc.st];
  const placeList = loc.q.trim().length >= 2 ? loc.list : loc.near;
  const isOffline = typeof navigator !== 'undefined' && navigator.onLine === false;

  /* ------------------------------ Çizim ------------------------------ */
  const drawItem = items.find((i) => i.k === 'draw') || null;
  const strokes = drawItem?.s || [];
  const pointsLeft = MAX_DRAW_POINTS - drawPointCount(strokes);
  const addStroke = (s) => {
    if (drawItem) { patch(drawItem.id, { s: [...drawItem.s, s] }); return; }
    if (visibleCount >= MAX_OVERLAYS) { setError(tt('st.maxItems', { n: MAX_OVERLAYS })); return; }
    setItems((l) => [{ id: nid('d'), k: 'draw', x: 50, y: 50, rot: 0, s: [s] }, ...l]);
  };
  const undoStroke = () => {
    if (!drawItem) return;
    const s = drawItem.s.slice(0, -1);
    if (s.length) patch(drawItem.id, { s }); else setItems((l) => l.filter((i) => i.id !== drawItem.id));
  };

  /* ------------------------------ Fotoğraf/video: sürükle, iki parmakla büyüt + döndür ------------------------------ */
  const ptrs = useRef(new Map());
  const gest = useRef(null);
  const movable = media && (media.kind === 'image' || media.kind === 'video');
  const canvasDown = (e) => {
    setSel(null); setMore(false);
    if (panel) closePanel();
    if (!movable) return;
    ptrs.current.set(e.pointerId, { x: e.clientX, y: e.clientY });
    try { e.currentTarget.setPointerCapture?.(e.pointerId); } catch { /* yoksay */ }
    gest.current = { r: e.currentTarget.getBoundingClientRect(), v: view, p: [...ptrs.current.values()] };
  };
  const canvasMove = (e) => {
    const g = gest.current;
    if (!g || !ptrs.current.has(e.pointerId)) return;
    ptrs.current.set(e.pointerId, { x: e.clientX, y: e.clientY });
    const now = [...ptrs.current.values()];
    if (now.length >= 2 && g.p.length >= 2) {
      const d0 = Math.hypot(g.p[0].x - g.p[1].x, g.p[0].y - g.p[1].y) || 1;
      const d1 = Math.hypot(now[0].x - now[1].x, now[0].y - now[1].y);
      const a0 = Math.atan2(g.p[1].y - g.p[0].y, g.p[1].x - g.p[0].x);
      const a1 = Math.atan2(now[1].y - now[0].y, now[1].x - now[0].x);
      let r = (g.v.r || 0) + ((a1 - a0) * 180) / Math.PI;
      r = ((((r + 180) % 360) + 360) % 360) - 180;
      if (Math.abs(r) < 4) r = 0;
      setView({ ...g.v, z: clamp(g.v.z * (d1 / d0), ZMIN, ZMAX), r: Math.round(r), auto: false });
    } else if (now.length === 1 && g.p.length === 1) {
      const dx = ((now[0].x - g.p[0].x) / g.r.width) * 100; const dy = ((now[0].y - g.p[0].y) / g.r.height) * 100;
      if (Math.abs(dx) + Math.abs(dy) < 0.3 && g.v.auto) return; // dokunup bırakmak yerleşimi bozmasın
      setView({ ...g.v, x: clamp(g.v.x + dx, -150, 150), y: clamp(g.v.y + dy, -150, 150), auto: false });
    }
  };
  const canvasUp = (e) => {
    ptrs.current.delete(e.pointerId);
    gest.current = ptrs.current.size ? { r: gest.current?.r, v: view, p: [...ptrs.current.values()] } : null;
  };
  const canvasWheel = (e) => { if (movable && !sel) setView((v) => ({ ...v, z: clamp(v.z * (e.deltaY < 0 ? 1.08 : 0.92), ZMIN, ZMAX), auto: false })); };
  const fitMode = view.mode === 'fill' ? 'fill' : 'fit';
  const relayout = (mode) => setView(() => autoView(mode, media?.w, media?.h, geo));
  const toggleFit = () => { relayout(fitMode === 'fill' ? 'fit' : 'fill'); setMore(false); };
  const mediaTransform = `translate(${view.x}%, ${view.y}%) rotate(${view.r || 0}deg) scale(${view.z})`;

  /* ------------------------------ Şarkı ------------------------------ */
  const musicStart = music?.start || 0;
  const setMusicStart = (s) => { setMusic({ ...music, start: s }); playClip(music.preview, 'story-compose', { loop: true, start: s }); };
  const toolMusic = () => {
    if (panel === 'music') { closePanel(); return; }
    closePanel(); setMore(false);
    if (music) setPanel('music'); else setPickMusic(true);
  };

  /* ------------------------------ Paylaş ------------------------------ */
  const share = async () => {
    if (!slides.length || busy) return;
    for (const s of slides) {
      if ([...overlayTexts(s.items), s.caption].some((x) => x && isInappropriate(x))) { setError(inappropriateMsg()); return; }
      if (s.media.kind === 'text' && !s.items.some((i) => i.k !== 'text' || i.text.trim())) { setError(tt('st.textEmpty')); return; }
    }
    closePanel(); setMore(false);
    pauseClip('story-compose');
    setBusy(true); setError(''); setNote('');
    let done = 0;
    const list = slides;
    try {
      for (let i = 0; i < list.length; i += 1) {
        const s = list[i];
        setProgress({ i: i + 1, n: list.length });
        let file = s.media.file;
        let kind = s.media.kind;
        const overlays = s.items.filter((it) => it.k !== 'crop');
        if (kind === 'text') {
          file = await bakeBackdrop((TEXT_BACKDROPS.find((b) => b.id === s.media.backdrop) || TEXT_BACKDROPS[0]).stops); // eslint-disable-line no-await-in-loop
          kind = 'image';
        } else if (kind === 'image') {
          // Editörde görünen yerleşim 9:16 resme işlenir (bulanık dolgu + sığdırılmış fotoğraf): izleyicide aynısı görünür
          file = await bakeStoryImage(s.media.file, s.view); // eslint-disable-line no-await-in-loop
        } else if (kind === 'video') {
          overlays.push({ id: 'crop', k: 'crop', x: 50, y: 50, z: clamp(s.view.z, 0.5, 4), cx: clamp(s.view.x, -150, 150), cy: clamp(s.view.y, -150, 150), r: s.view.r || 0, fit: s.view.fit });
        }
        await createStory({ // eslint-disable-line no-await-in-loop
          file, kind, poster: s.media.poster, overlays, filter: s.filter, boom: Boolean(s.media.boom), caption: s.caption || '',
          music: s.music ? { title: s.music.title, artist: s.music.artist, preview_url: s.music.preview, artwork_url: s.music.artwork, start: s.music.start || 0 } : null,
        });
        done += 1;
      }
      setProgress(null);
      onClose();
    } catch (e) {
      const msg = e.message || tt('st.shareFailed');
      // Paylaşılanlar listeden çıkar; kalanlar (içerikleriyle) düzenleyicide kalır
      if (done > 0) {
        list.slice(0, done).forEach((s) => { freeMedia(s.media); delete hist.current[s.id]; });
        setSlides(list.slice(done));
        setCur(0);
        setError(tt('st.partial', { done, n: list.length, err: msg }));
      } else setError(msg);
      setProgress(null);
      setBusy(false);
    }
  };

  /* ------------------------------ Klavye kısayolları ------------------------------ */
  useEffect(() => {
    const onKey = (e) => {
      const tag = (e.target?.tagName || '').toLowerCase();
      const typing = tag === 'input' || tag === 'textarea' || e.target?.isContentEditable;
      if (e.key === 'Escape') { if (panel) { e.preventDefault(); closePanel(); } else if (sel) setSel(null); else if (more) setMore(false); return; }
      if (typing || !slide) return;
      if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'z') { e.preventDefault(); if (e.shiftKey) redo(); else undo(); }
      else if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'y') { e.preventDefault(); redo(); }
      else if ((e.key === 'Delete' || e.key === 'Backspace') && current && current.k !== 'draw') { e.preventDefault(); remove(current.id); }
    };
    document.addEventListener('keydown', onKey);
    return () => document.removeEventListener('keydown', onKey);
  });

  /* ------------------------------ Seçim / dokunma ------------------------------ */
  const onSelect = (id) => {
    setSel(id); setMore(false);
    if (panel && panel !== 'text') closePanel();
    if (panel === 'text' && id !== editId) closePanel();
  };
  const cycleLoc = (it) => patch(it.id, { variant: LOC_VARIANTS[(LOC_VARIANTS.indexOf(it.variant || 'white') + 1) % LOC_VARIANTS.length] });
  const onTap = (id) => {
    const it = items.find((i) => i.id === id);
    if (!it) return;
    // Instagram gibi: tek dokunuş düzenler (yazı → yazı düzenleyici; anket/soru… → form; saat/konum → görünüm değişir)
    if (it.k === 'text') { editText(id); return; }
    if (EDITABLE.includes(it.k)) openForm(it.k, it);
    else if (it.k === 'clock') patch(id, { v: it.v === 'date' ? 'time' : 'date' });
    else if (it.k === 'location') cycleLoc(it);
  };
  const onGesture = useCallback((on) => { gesturing.current = on; if (!on) setTimeout(() => commitRef.current(), 0); }, []);
  const commitRef = useRef(commit);
  commitRef.current = commit;
  const onDrag = useCallback((v) => setDragging(v), []);
  const removeRef = useRef(remove);
  removeRef.current = remove;
  const onRemove = useCallback((id) => removeRef.current(id), []);
  const onTapRef = useRef(onTap); onTapRef.current = onTap;
  const onSelectRef = useRef(onSelect); onSelectRef.current = onSelect;
  const onTapS = useCallback((id) => onTapRef.current(id), []);
  const onSelectS = useCallback((id) => onSelectRef.current(id), []);
  const textPx = geo ? geo.cw / 100 : 4;
  // Kontrollerin (araç sütunu, üst satır, alt çubuk) altında kalan öğe de sürüklenebilsin: kontrole basıp parmak 8px'ten
  // fazla kayarsa sürükleme alttaki öğeye devredilir; yalnız dokunmak yine düğmeye basar.
  const steal = useRef(null);
  const ctrlDown = (e) => {
    steal.current = null;
    if (panel || !slide || !e.target.closest?.('.sed__rail, .sed__top, .sed__bottom')) return;
    const hit = document.elementsFromPoint(e.clientX, e.clientY).map((el) => el.closest?.('.sol .so[data-id]')).find(Boolean);
    if (hit) steal.current = { id: e.pointerId, x: e.clientX, y: e.clientY, item: hit, type: e.pointerType };
  };
  const ctrlMove = (e) => {
    const st = steal.current;
    if (!st || st.id !== e.pointerId || Math.hypot(e.clientX - st.x, e.clientY - st.y) < 8) return;
    steal.current = null;
    if (document.activeElement?.closest?.('.sed__cap')) document.activeElement.blur();
    const kill = (ev) => { ev.stopPropagation(); ev.preventDefault(); };
    window.addEventListener('click', kill, true);
    window.addEventListener('pointerup', () => setTimeout(() => window.removeEventListener('click', kill, true), 0), { capture: true, once: true });
    st.item.dispatchEvent(new PointerEvent('pointerdown', { bubbles: true, cancelable: true, pointerId: st.id, pointerType: st.type, isPrimary: true, clientX: st.x, clientY: st.y, button: 0, buttons: 1 }));
  };
  const ctrlUp = () => { steal.current = null; };
  const patchText = useCallback((p) => { if (editId) patch(editId, p); }, [editId, patch]);
  const closeRef = useRef(closePanel); closeRef.current = closePanel;
  const doneText = useCallback(() => closeRef.current(), []);
  const textMention = useCallback(() => { closeRef.current(); setPanel('mention'); }, []);
  const textLocation = useCallback(() => { closeRef.current(); setPanel('loc'); }, []);

  const emojiTerm = eq.trim().toLocaleLowerCase();
  const emojiGroups = EMOJI_GROUPS.map((g) => {
    if (!emojiTerm) return g;
    const hay = `${tt(`st.ec.${g.id}`)} ${tt(`st.eck.${g.id}`)}`.toLocaleLowerCase();
    if (hay.includes(emojiTerm)) return g;
    return { ...g, list: g.list.filter((e) => e.includes(eq.trim())) };
  }).filter((g) => g.list.length);
  const stickerTiles = [
    { id: 'location', icon: 'mapPin', label: tt('st.stkLocation'), run: () => setPanel('loc') },
    { id: 'mention', icon: 'userPlus', label: tt('st.stkMention'), run: () => setPanel('mention') },
    { id: 'music', icon: 'music', label: tt('st.stkMusic'), run: () => { closePanel(); setPickMusic(true); } },
    { id: 'poll', icon: 'list', label: tt('st.stkPoll'), run: () => openForm('poll') },
    { id: 'question', icon: 'help', label: tt('st.stkQuestion'), run: () => openForm('question') },
    { id: 'slider', icon: 'sliders', label: tt('st.stkSlider'), run: () => openForm('slider') },
    { id: 'countdown', icon: 'timer', label: tt('st.stkCountdown'), run: () => openForm('countdown') },
    { id: 'clock', icon: 'clock', label: tt('st.stkClock'), run: addClock },
  ].filter((s) => !emojiTerm || s.label.toLocaleLowerCase().includes(emojiTerm));
  const thumb = (s) => (s.media.kind === 'text' ? { backgroundImage: backdropCss(s.media.backdrop) } : { backgroundImage: `url("${s.media.kind === 'image' ? s.media.url : s.media.posterUrl}")` });
  const back = () => { if (panel) { closePanel(); return; } if (slide && !busy) setAskClose(true); else if (!busy) onClose(); };
  const sheetTitle = { stickers: tt('st.stickers'), mention: tt('st.stkMention'), loc: tt('st.stkLocation'), draw: tt('st.draw'), filter: tt('st.effects'), backdrop: tt('st.backdrop'), music: tt('st.stkMusic'), slides: tt('st.slides') }[panel];
  const formTitle = form ? tt({ poll: 'st.stkPoll', question: 'st.stkQuestion', slider: 'st.stkSlider', countdown: 'st.stkCountdown' }[form.k]) : '';

  return createPortal(
    <div ref={rootRef} className={`sed sed--ig sed--v2 ${slide ? 'has-media' : 'is-pick'} ${panel ? `is-panel is-panel-${panel}` : ''} ${dragging ? 'is-dragging' : ''} ${dragging?.over ? 'is-over-trash' : ''}`} role="dialog" aria-modal="true" aria-label={tt('st.create')} onPointerDownCapture={ctrlDown} onPointerMoveCapture={ctrlMove} onPointerUpCapture={ctrlUp} onPointerCancelCapture={ctrlUp}>
      <div ref={colRef} className="sed__col">
        <span ref={safeRef} className="sed__safe" aria-hidden="true" />
        <div className="sed__stage">
          {!slide ? (
            <div className="sed__pick">
              <span className="sed__pickicon" aria-hidden="true"><Icon name="camera" size={30} /></span>
              <h2>{tt('st.pickTitle')}</h2>
              <p>{tj('st.intro', { h: <strong>{tt('st.24h')}</strong> })}</p>
              <div className="sed__btns">
                <button type="button" className="btn btn--primary" onClick={() => openCamera('photo')}><Icon name="camera" size={18} /> {tt('st.camera')}</button>
                <button type="button" className="btn btn--light" onClick={() => fileRef.current?.click()}><Icon name="images" size={18} /> {tt('st.gallery')}</button>
              </div>
              <small>{tt('st.multiHint', { n: MAX_SLIDES })} · {tt('st.videoLimit', { s: MAX_STORY_SECONDS, mb: MAX_VIDEO_MB })}</small>
              {error && <p className="sed__err" role="alert">{error}</p>}
            </div>
          ) : (
            <>
            {/* Tuvalin dışı (geniş pencerede yanlar / uzun telefonda üst-alt): izleyicideki gibi aynı fotoğrafın bulanığı, düz siyah şerit yok */}
            {media.kind !== 'text' && <div className="sed__sbg" style={{ backgroundImage: `url("${media.kind === 'image' ? media.url : media.posterUrl}")` }} aria-hidden="true" />}
            <div ref={canvasRef} className="sed__canvas" onPointerDown={canvasDown} onPointerMove={canvasMove} onPointerUp={canvasUp} onPointerCancel={canvasUp} onWheel={canvasWheel}>
              {media.kind === 'text' ? (
                <div className="sed__backdrop" style={{ backgroundImage: backdropCss(media.backdrop) }} aria-hidden="true" />
              ) : (
                <div className="sv__mbg" style={{ backgroundImage: `url("${media.kind === 'image' ? media.url : media.posterUrl}")` }} aria-hidden="true" />
              )}
              {media.kind === 'image' && (
                <img src={media.url} alt={tt('st.preview')} draggable={false} onLoad={(e) => setDims(slide.id, e.currentTarget.naturalWidth, e.currentTarget.naturalHeight)} style={{ objectFit: view.fit, filter: filterCss(filter), transform: mediaTransform }} />
              )}
              {media.kind === 'video' && (
                <video
                  key={slide.id}
                  className="sed__vid"
                  src={media.url}
                  poster={media.posterUrl || undefined}
                  autoPlay
                  loop
                  playsInline
                  muted={!sound || Boolean(music) || Boolean(media.boom)}
                  onLoadedMetadata={(e) => setDims(slide.id, e.currentTarget.videoWidth, e.currentTarget.videoHeight)}
                  style={{ objectFit: view.fit, filter: filterCss(filter), transform: mediaTransform }}
                />
              )}
              <StoryOverlayLayer
                items={items}
                editing
                selectedId={sel}
                editId={panel === 'text' ? editId : null}
                bounds={visB}
                hideDraw={panel === 'draw'}
                trashRef={trashRef}
                onSelect={onSelectS}
                onTap={onTapS}
                onChange={patch}
                onGesture={onGesture}
                onDrag={onDrag}
                onRemove={onRemove}
              />
              {panel === 'draw' && (
                <DrawPad strokes={strokes} color={pen.c} width={pen.mode === 'marker' ? Math.min(6, pen.w * 2.2) : pen.w} eraser={pen.mode === 'eraser'} marker={pen.mode === 'marker'} left={pointsLeft} onStroke={addStroke} onLimit={() => setNote(tt('st.drawLimit'))} />
              )}
            </div>
            </>
          )}
        </div>

        {!slide && (
          <>
            <div className="sed__top">
              <button type="button" className="sed__icon sed__back" onClick={back} aria-label={tt('common.close')}><Icon name="x" size={22} /></button>
            </div>
            <div className="sed__modes" role="tablist" aria-label={tt('st.modes')}>
              <button type="button" role="tab" aria-selected="true" className="is-on">{tt('st.modeStory')}</button>
              <button type="button" role="tab" aria-selected="false" onClick={() => openCamera('boomerang')}><Icon name="refresh" size={15} /> {tt('st.boomerang')}</button>
              <button type="button" role="tab" aria-selected="false" onClick={startText}><b>Aa</b> {tt('st.modeText')}</button>
            </div>
          </>
        )}

        {slide && (
          <>
            <div className="sed__shade sed__shade--top" aria-hidden="true" />
            <div className="sed__shade sed__shade--bot" aria-hidden="true" />

            {/* Üst: geri, geri al / yinele, ortada müzik çipi */}
            <div className="sed__top">
              <button type="button" className="sed__icon sed__back" onClick={back} disabled={busy} aria-label={panel ? tt('common.back') : tt('common.close')}><Icon name="chevronLeft" size={24} /></button>
              <span className="sed__hist">
                <button type="button" className="sed__mini" onClick={undo} disabled={!canUndo || busy} aria-label={tt('st.undo')} title={tt('st.undo')}><Icon name="undo" size={16} /></button>
                <button type="button" className="sed__mini" onClick={redo} disabled={!canRedo || busy} aria-label={tt('st.redo')} title={tt('st.redo')}><Icon name="redo" size={16} /></button>
              </span>
              {music && (
                <div className="sed__mchip">
                  <button type="button" className="sed__mchipmain" onClick={toolMusic} aria-label={tt('st.musicEdit', { x: `${music.title} • ${music.artist}` })}>
                    {music.artwork ? <img src={music.artwork} alt="" /> : <Icon name="music" size={14} />}
                    <span>{music.title}{music.artist ? ` • ${music.artist}` : ''}</span>
                  </button>
                  <button type="button" className="sed__mchipx" onClick={() => { pauseClip('story-compose'); setMusic(null); if (panel === 'music') setPanel(null); }} aria-label={tt('st.musicRemove')}><Icon name="x" size={14} /></button>
                </div>
              )}
            </div>

            {/* Sağ kenarda dikey araç sütunu (Arapçada solda) */}
            <div className={`sed__rail ${more ? 'is-more' : ''}`} role="toolbar" aria-orientation="vertical" aria-label={tt('st.tools')}>
              <button type="button" className={panel === 'text' ? 'is-on' : ''} onClick={addText} aria-label={tt('st.addText')} title={tt('st.addText')}><b>Aa</b></button>
              <button type="button" className={['stickers', 'form', 'mention', 'loc'].includes(panel) ? 'is-on' : ''} onClick={() => openPanel('stickers')} aria-label={tt('st.stickers')} title={tt('st.stickers')}><Icon name="smilePlus" size={21} /></button>
              <button type="button" className={music || panel === 'music' ? 'is-on' : ''} onClick={toolMusic} aria-label={tt('music.add')} title={tt('music.add')}><Icon name="music" size={20} /></button>
              <button type="button" className={['filter', 'backdrop'].includes(panel) || filter !== 'none' ? 'is-on' : ''} onClick={() => openPanel(media.kind === 'text' ? 'backdrop' : 'filter')} aria-label={tt('st.effects')} title={tt('st.effects')}><Icon name="wand" size={20} /></button>
              {more && (
                <>
                  <button type="button" className={panel === 'draw' ? 'is-on' : ''} onClick={() => { setSel(null); openPanel('draw'); }} aria-label={tt('st.draw')} title={tt('st.draw')}><Icon name="pen" size={19} /></button>
                  {movable && <button type="button" className={`sed__fitbtn ${fitMode === 'fill' ? 'is-on' : ''}`} onClick={toggleFit} aria-pressed={fitMode === 'fill'} aria-label={fitMode === 'fill' ? tt('st.fitContain') : tt('st.fitCover')} title={fitMode === 'fill' ? tt('st.fitContain') : tt('st.fitCover')}><Icon name={fitMode === 'fill' ? 'shrink' : 'expand'} size={19} /></button>}
                  <button type="button" className={`sed__count ${panel === 'slides' ? 'is-on' : ''}`} onClick={() => openPanel('slides')} aria-label={tt('st.slides')} title={tt('st.slides')}><Icon name="images" size={19} />{slides.length > 1 && <em>{slides.length}</em>}</button>
                  {canBoom && <button type="button" onClick={() => { setMore(false); openCamera('boomerang'); }} disabled={slides.length >= MAX_SLIDES} aria-label={tt('st.addBoomerang')} title={tt('st.addBoomerang')}><Icon name="refresh" size={19} /></button>}
                  {media.kind === 'video' && !media.boom && !music && <button type="button" className={sound ? 'is-on' : ''} onClick={() => setSound((v) => !v)} aria-label={sound ? tt('vp.mute') : tt('vp.unmute')} title={sound ? tt('vp.mute') : tt('vp.unmute')}><Icon name={sound ? 'volume' : 'volumeOff'} size={19} /></button>}
                </>
              )}
              <button type="button" className="sed__chev" onClick={() => setMore((m) => !m)} aria-expanded={more} aria-label={more ? tt('st.lessTools') : tt('st.moreTools')} title={more ? tt('st.lessTools') : tt('st.moreTools')}><Icon name={more ? 'chevronUp' : 'chevronDown'} size={20} /></button>
              {slides.length > 1 && !more && <span className="sed__pager" aria-label={tt('st.slideN', { n: cur + 1 })}>{cur + 1}/{slides.length}</span>}
            </div>
            {media.boom && <span className="sed__badge" aria-hidden="true"><Icon name="refresh" size={13} /> {tt('st.boomerang')}</span>}

            {/* Sürüklerken: "Silmek için sürükle" + çöp kutusu (Instagram gibi). Düzenle/Sil yüzen düğmeleri yok: tek dokunuş düzenler. */}
            <div className="sed__trash" aria-hidden={!dragging}>
              <span className="sed__trashlbl">{tt('st.dragDelete')}</span>
              <span ref={trashRef} className="sed__trashbtn"><Icon name="trash" size={22} /></span>
            </div>
            {!panel && !current && movable && viewDiff(view) && (
              <div className="sed__selbar">
                <button type="button" className="sed__chip sed__chip--sm" onClick={() => relayout('fit')}><Icon name="shrink" size={15} /> {tt('st.fitContain')}</button>
                <button type="button" className="sed__chip sed__chip--sm" onClick={() => relayout('fill')}><Icon name="expand" size={15} /> {tt('st.fitCover')}</button>
              </div>
            )}
            {!panel && (error || note) && (
              <div className="sed__toast" role={error ? 'alert' : 'status'}>
                <span>{error || note}</span>
                {!busy && <button type="button" onClick={() => { setError(''); setNote(''); }} aria-label={tt('common.close')}><Icon name="x" size={14} /></button>}
              </div>
            )}

            {/* Alt: açıklama + "Hikâyelerin" çubuğu (panel açıkken gizli) */}
            {!panel && (
              <div className="sed__bottom">
                <div className={`sed__cap ${capOpen ? 'is-open' : ''}`}>
                  <textarea
                    rows={1}
                    value={slide.caption}
                    maxLength={200}
                    onChange={(e) => updSlide(() => ({ caption: e.target.value.replace(/[\r\n]+/g, ' ') }))}
                    onKeyDown={(e) => { if (e.key === 'Enter') { e.preventDefault(); e.currentTarget.blur(); } }}
                    onInput={(e) => { const el = e.currentTarget; el.style.height = 'auto'; el.style.height = `${Math.min(el.scrollHeight, 66)}px`; }}
                    onFocus={(e) => { setSel(null); setCapOpen(true); const el = e.currentTarget; el.style.height = 'auto'; el.style.height = `${Math.min(el.scrollHeight, 66)}px`; }}
                    onBlur={(e) => { setCapOpen(false); e.currentTarget.style.height = ''; e.currentTarget.scrollTop = 0; }}
                    placeholder={tt('st.captionPh')}
                    aria-label={tt('st.captionAria')}
                    enterKeyHint="done"
                    disabled={busy}
                  />
                </div>
                <div className="sed__bar">
                  <button type="button" className="sed__yours" onClick={share} disabled={busy} aria-label={slides.length > 1 ? tt('st.shareN', { n: slides.length }) : tt('st.share')}>
                    <Avatar user={user} size={26} />
                    <span>{busy ? (progress && progress.n > 1 ? tt('st.sharing', { i: progress.i, n: progress.n }) : tt('np.posting')) : tt('st.yourStory')}</span>
                  </button>
                  <button type="button" className="sed__go" onClick={share} disabled={busy} aria-label={slides.length > 1 ? tt('st.shareN', { n: slides.length }) : tt('st.share')} title={tt('st.share')}>
                    {busy ? <span className="spinner" /> : <Icon name="arrowRight" size={22} />}
                  </button>
                </div>
              </div>
            )}

            {/* ---------------- Alttan açılan sayfa ---------------- */}
            {panel === 'text' && editing && (
              <StoryTextEditor item={editing} px={textPx} onPatch={patchText} onDone={doneText} onMention={textMention} onLocation={textLocation} />
            )}
            {panel && panel !== 'text' && (
              <div className={`sed__sheet is-open sed__sheet--${panel}`} role="dialog" aria-label={panel === 'form' ? formTitle : sheetTitle || tt('st.text')}>
                <span className="sed__grab" aria-hidden="true" />

                {panel === 'stickers' && (
                  <div className="sed__panel">
                    <input className="sed__input" type="search" value={eq} onChange={(e) => setEq(e.target.value)} placeholder={tt('st.stickerSearch')} aria-label={tt('st.stickerSearch')} maxLength={30} />
                    {stickerTiles.length > 0 && (
                      <div className="sed__tiles">
                        {stickerTiles.map((s) => <button key={s.id} type="button" className={`sed__tile sed__tile--${s.id}`} onClick={s.run}><Icon name={s.icon} size={16} /><span>{s.label}</span></button>)}
                      </div>
                    )}
                    {emojiGroups.map((g) => (
                      <section key={g.id} className="sed__egroup" aria-label={tt(`st.ec.${g.id}`)}>
                        <h3>{tt(`st.ec.${g.id}`)}</h3>
                        <div className="sed__emojis">{g.list.map((e) => <button key={e} type="button" onClick={() => addEmoji(e)} aria-label={tt('st.emojiAdd', { e })}>{e}</button>)}</div>
                      </section>
                    ))}
                    {!emojiGroups.length && !stickerTiles.length && <p className="sed__none">{tt('st.noEmoji')}</p>}
                  </div>
                )}

                {panel === 'mention' && (
                  <div className="sed__panel">
                    <div className="sed__row"><button type="button" className="sed__chip sed__chip--sm" onClick={() => setPanel('stickers')} aria-label={tt('common.back')}><Icon name="chevronLeft" size={16} /></button><strong className="sed__ptitle">{tt('st.stkMention')}</strong></div>
                    <input className="sed__input" type="search" value={q} autoFocus onChange={(e) => setQ(e.target.value)} placeholder={tt('st.mentionPh')} aria-label={tt('ppk.search')} maxLength={40} />
                    <ul className="sed__people">
                      {found.map((u) => <li key={u.id}><button type="button" onClick={() => addMention(u)}><Avatar user={u} size={36} /><span>{u.name}</span></button></li>)}
                      {q.trim().length >= 2 && found.length === 0 && <li className="sed__none">{tt('ppk.none')}</li>}
                    </ul>
                  </div>
                )}

                {panel === 'loc' && (
                  <div className="sed__panel sed__loc">
                    <div className="sed__row"><button type="button" className="sed__chip sed__chip--sm" onClick={() => setPanel('stickers')} aria-label={tt('common.back')}><Icon name="chevronLeft" size={16} /></button><strong className="sed__ptitle">{tt('st.stkLocation')}</strong></div>
                    {loc.info && <p className="sed__privacy"><Icon name="lock" size={14} /> {tt('st.locPrivacy')}</p>}
                    {!loc.sql && <p className="sed__warn" role="status">{tt('st.needsSql34')}</p>}
                    <input className="sed__input" type="search" value={loc.q} onChange={(e) => setLoc((l) => ({ ...l, q: e.target.value }))} placeholder={tt('st.locSearchPh')} aria-label={tt('st.locSearchPh')} maxLength={60} />
                    {loc.q.trim().length < 2 && locMsg && (
                      <p className={`sed__locmsg ${['asking', 'finding'].includes(loc.st) ? '' : 'is-warn'}`} role="status">
                        {['asking', 'finding'].includes(loc.st) && <span className="spinner" />}
                        <span>{locMsg}</span>
                        {['denied', 'unavailable', 'timeout', 'offline', 'net', 'none'].includes(loc.st) && <button type="button" className="sed__link" onClick={locate}>{tt('st.locRetry')}</button>}
                      </p>
                    )}
                    {loc.q.trim().length >= 2 && loc.busy && <p className="sed__locmsg" role="status"><span className="spinner" /> <span>{tt('st.locSearching')}</span></p>}
                    {loc.q.trim().length >= 2 && !loc.busy && loc.searchErr && <p className="sed__locmsg is-warn" role="status"><span>{isOffline ? tt('st.locOffline') : tt('st.locNet')}</span></p>}
                    <ul className="sed__places">
                      {placeList.map((p) => (
                        <li key={p.name}><button type="button" onClick={() => addPlace(p.name)}><Icon name="mapPin" size={16} /><span><b>{p.name}</b>{p.sub && <small>{p.sub}</small>}</span></button></li>
                      ))}
                      {loc.q.trim().length >= 2 && !loc.busy && (
                        <li><button type="button" className="sed__placeown" onClick={() => addPlace(loc.q)}><Icon name="plus" size={16} /><span><b>{tt('st.locUseTyped', { x: cleanPlace(loc.q) })}</b></span></button></li>
                      )}
                    </ul>
                    <small className="sed__osm">© OpenStreetMap</small>
                  </div>
                )}

                {panel === 'form' && form && (
                  <form className="sed__panel" onSubmit={(e) => { e.preventDefault(); saveForm(); }}>
                    <div className="sed__row">
                      {!form.id && <button type="button" className="sed__chip sed__chip--sm" onClick={() => { setForm(null); setPanel('stickers'); }} aria-label={tt('common.back')}><Icon name="chevronLeft" size={16} /></button>}
                      <strong className="sed__ptitle">{formTitle}</strong>
                    </div>
                    {form.k === 'poll' && (
                      <>
                        <input className="sed__input" value={form.q} maxLength={LIM.q} onChange={(e) => setForm({ ...form, q: e.target.value })} placeholder={tt('st.pollQ')} aria-label={tt('st.pollQ')} />
                        <div className="sed__two">
                          <input className="sed__input" value={form.a} maxLength={LIM.opt} onChange={(e) => setForm({ ...form, a: e.target.value })} placeholder={tt('st.pollA')} aria-label={tt('st.pollA')} />
                          <input className="sed__input" value={form.b} maxLength={LIM.opt} onChange={(e) => setForm({ ...form, b: e.target.value })} placeholder={tt('st.pollB')} aria-label={tt('st.pollB')} />
                        </div>
                      </>
                    )}
                    {form.k === 'question' && <input className="sed__input" value={form.q} maxLength={LIM.q} autoFocus onChange={(e) => setForm({ ...form, q: e.target.value })} placeholder={tt('st.askDefault')} aria-label={tt('st.askPh')} />}
                    {form.k === 'slider' && (
                      <>
                        <input className="sed__input" value={form.q} maxLength={LIM.q} onChange={(e) => setForm({ ...form, q: e.target.value })} placeholder={tt('st.sliderQ')} aria-label={tt('st.sliderQ')} />
                        <div className="sed__strip" role="group" aria-label={tt('st.sliderEmoji')}>
                          {SLIDER_EMOJIS.map((e) => <button key={e} type="button" className={`sed__emo ${form.e === e ? 'is-on' : ''}`} onClick={() => setForm({ ...form, e })} aria-pressed={form.e === e} aria-label={e}>{e}</button>)}
                        </div>
                      </>
                    )}
                    {form.k === 'countdown' && (
                      <>
                        <input className="sed__input" value={form.q} maxLength={LIM.cd} autoFocus onChange={(e) => setForm({ ...form, q: e.target.value })} placeholder={tt('st.cdTitle')} aria-label={tt('st.cdTitle')} />
                        <label className="sed__lbl"><span>{tt('st.cdWhen')}</span><input className="sed__input" type="datetime-local" value={form.at} min={toLocalInput(Date.now() + 60e3)} max={toLocalInput(Date.now() + 365 * 864e5)} onChange={(e) => setForm({ ...form, at: e.target.value })} /></label>
                      </>
                    )}
                    {error && <p className="sed__err" role="alert">{error}</p>}
                    <div className="sed__row sed__row--end">
                      {form.id && <button type="button" className="sed__chip sed__chip--danger sed__chip--sm" onClick={() => { setError(''); remove(form.id); }} aria-label={tt('st.deleteItem')} title={tt('st.deleteItem')}><Icon name="trash" size={15} /></button>}
                      <button type="button" className="sed__chip sed__chip--sm" onClick={() => { setForm(null); setPanel(null); setError(''); }}>{tt('common.cancel')}</button>
                      <button type="submit" className="sed__chip sed__chip--ok">{form.id ? tt('common.save') : tt('st.add')}</button>
                    </div>
                  </form>
                )}

                {panel === 'draw' && (
                  <div className="sed__panel">
                    <div className="sed__strip" role="group" aria-label={tt('st.draw')}>
                      {[['pen', 'pen', tt('st.pen')], ['marker', 'highlighter', tt('st.marker')], ['eraser', 'eraser', tt('st.eraser')]].map(([m, ic, label]) => (
                        <button key={m} type="button" className={`sed__chip sed__chip--sm ${pen.mode === m ? 'is-on' : ''}`} onClick={() => setPen({ ...pen, mode: m })} aria-pressed={pen.mode === m}><Icon name={ic} size={15} /> {label}</button>
                      ))}
                      <button type="button" className="sed__chip sed__chip--sm" onClick={undoStroke} disabled={!strokes.length} aria-label={tt('st.undoStroke')} title={tt('st.undoStroke')}><Icon name="undo" size={16} /></button>
                    </div>
                    <label className="sed__range">
                      <i className="sed__dot" style={{ width: 6, height: 6 }} aria-hidden="true" />
                      <input type="range" min={0.4} max={5} step={0.1} value={pen.w} onChange={(e) => setPen({ ...pen, w: +e.target.value })} aria-label={tt('st.drawWidth')} />
                      <i className="sed__dot" style={{ width: 18, height: 18, background: pen.mode === 'eraser' ? '#fff' : pen.c }} aria-hidden="true" />
                    </label>
                    {pen.mode !== 'eraser' && (
                      <div className="sed__strip">
                        {TEXT_COLORS.map((c) => <button key={c} type="button" className={`sed__swatch ${pen.c === c ? 'is-on' : ''}`} style={{ background: c }} onClick={() => setPen({ ...pen, c })} aria-label={tt('st.colorAria', { c })} aria-pressed={pen.c === c} />)}
                      </div>
                    )}
                    {note && <p className="sed__note" role="status">{note}</p>}
                    <div className="sed__row sed__row--end">
                      <small className="sed__hint">{tt('st.drawHint')}</small>
                      <button type="button" className="sed__chip sed__chip--ok" onClick={() => { setNote(''); closePanel(); }}>{tt('common.ok')}</button>
                    </div>
                  </div>
                )}

                {panel === 'filter' && (
                  <div className="sed__panel">
                    <div className="sed__filters">
                      {FILTERS.map((f) => (
                        <button key={f.id} type="button" className={filter === f.id ? 'is-on' : ''} onClick={() => setFilter(f.id)} aria-pressed={filter === f.id}>
                          <span style={{ backgroundImage: `url("${media.kind === 'image' ? media.url : media.posterUrl}")`, filter: f.css }} />
                          <small>{f.label}</small>
                        </button>
                      ))}
                    </div>
                    <div className="sed__row sed__row--end"><span /><button type="button" className="sed__chip sed__chip--ok" onClick={closePanel}>{tt('common.ok')}</button></div>
                  </div>
                )}

                {panel === 'backdrop' && (
                  <div className="sed__panel">
                    <div className="sed__strip" role="group" aria-label={tt('st.backdrop')}>
                      {TEXT_BACKDROPS.map((b, i) => <button key={b.id} type="button" className={`sed__bd ${media.backdrop === b.id ? 'is-on' : ''}`} style={{ backgroundImage: backdropCss(b.id) }} onClick={() => updSlide((s) => ({ media: { ...s.media, backdrop: b.id } }))} aria-pressed={media.backdrop === b.id} aria-label={tt('st.backdropN', { n: i + 1 })} />)}
                    </div>
                    <div className="sed__row sed__row--end"><span /><button type="button" className="sed__chip sed__chip--ok" onClick={closePanel}>{tt('common.ok')}</button></div>
                  </div>
                )}

                {panel === 'music' && music && (
                  <div className="sed__panel">
                    <MusicChip music={music} who="story-compose" onRemove={() => { setMusic(null); closePanel(); }} />
                    <label className="sed__range sed__range--music">
                      <span>{tt('st.musicStart', { t: mmss(musicStart) })}</span>
                      <input type="range" min={0} max={20} step={1} value={musicStart} onChange={(e) => setMusicStart(+e.target.value)} aria-label={tt('st.musicStartAria')} />
                    </label>
                    <div className="sed__row sed__row--end">
                      <button type="button" className="sed__chip sed__chip--sm" onClick={() => { closePanel(); setPickMusic(true); }}>{tt('st.musicChange')}</button>
                      <button type="button" className="sed__chip sed__chip--ok" onClick={closePanel}>{tt('common.ok')}</button>
                    </div>
                  </div>
                )}

                {panel === 'slides' && (
                  <div className="sed__panel">
                    <div className="sed__slides" role="tablist" aria-label={tt('st.slides')}>
                      {slides.map((s, i) => (
                        <span key={s.id} className={`sed__slide ${i === cur ? 'is-on' : ''}`}>
                          <button type="button" role="tab" aria-selected={i === cur} onClick={() => goSlide(i)} style={thumb(s)} aria-label={tt('st.slideN', { n: i + 1 })}>
                            {s.media.kind === 'video' && <Icon name={s.media.boom ? 'refresh' : 'play'} size={14} />}
                            {s.media.kind === 'text' && <b>Aa</b>}
                          </button>
                          {slides.length > 1 && <button type="button" className="sed__slidex" onClick={() => removeSlide(i)} aria-label={tt('st.removeSlideN', { n: i + 1 })}><Icon name="x" size={11} /></button>}
                        </span>
                      ))}
                      {slides.length < MAX_SLIDES && <button type="button" className="sed__slideadd" onClick={() => fileRef.current?.click()} disabled={busy} aria-label={tt('st.addMore')} title={tt('st.addMore')}><Icon name="plus" size={20} /></button>}
                    </div>
                    <small className="sed__hint">{tt('st.multiHint', { n: MAX_SLIDES })}</small>
                    <div className="sed__row sed__row--end">
                      <button type="button" className="sed__chip sed__chip--sm" onClick={() => { closePanel(); startText(); }} disabled={slides.length >= MAX_SLIDES}><b>Aa</b> {tt('st.modeText')}</button>
                      <button type="button" className="sed__chip sed__chip--ok" onClick={closePanel}>{tt('common.ok')}</button>
                    </div>
                  </div>
                )}
              </div>
            )}
          </>
        )}
      </div>

      {askClose && (
        <div className="sed__confirm" role="alertdialog" aria-modal="true" aria-label={tt('st.discardTitle')}>
          <div>
            <strong>{tt('st.discardTitle')}</strong>
            <p>{tt('st.discardText')}</p>
            <div className="sed__row sed__row--end">
              <button type="button" className="sed__chip sed__chip--sm" onClick={() => setAskClose(false)} autoFocus>{tt('common.cancel')}</button>
              <button type="button" className="sed__chip sed__chip--danger sed__chip--sm" onClick={() => { pauseClip('story-compose'); onClose(); }}>{tt('st.discard')}</button>
            </div>
          </div>
        </div>
      )}

      <input ref={fileRef} type="file" multiple accept="image/jpeg,image/png,image/webp,video/mp4,video/webm,video/quicktime" hidden onChange={(e) => { addFiles(e.target.files); e.target.value = ''; }} />
      <input ref={boomRef} type="file" accept="video/*" capture="environment" hidden onChange={(e) => { addFiles(e.target.files); e.target.value = ''; }} />
      <input ref={camRef} type="file" accept="image/*" capture="environment" hidden onChange={(e) => { addFiles(e.target.files); e.target.value = ''; }} />
      {camOpen && (
        <CameraCapture mode={camOpen} onClose={() => setCamOpen(null)} onCapture={(f, extra) => { setCamOpen(null); addFiles([f], extra); }} onFail={(m) => { setCamOpen(null); setError(m); }} />
      )}
      <MusicPicker open={pickMusic} onClose={() => setPickMusic(false)} onPick={(t) => { setMusic({ ...t, start: 0 }); setPickMusic(false); }} />
    </div>,
    document.body
  );
}
