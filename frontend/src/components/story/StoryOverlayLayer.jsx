import { memo, useEffect, useRef, useState } from 'react';
import { Link } from 'react-router-dom';
import { useAuth } from '../../context/AuthContext';
import Icon from '../common/Icon';
import { DrawCanvas } from './StoryDraw';
import { DEF_SIZE, SIZE_RANGE, isDark } from './storyFx';
import { locale, t as tt } from '../../i18n';
import '../../styles/story-stickers.css';

const clamp = (v, a, b) => Math.min(b, Math.max(a, v));
const SNAP = 2; // merkeze bu kadar (%) yaklaşınca yapışır

/* ------------------------------- Çıkartmalar ------------------------------- */

function Poll({ o, ctx, editing }) {
  const r = ctx?.results?.[o.idx] || (ctx?.mine && !editing ? { n: 0, p0: 0, p1: 0 } : null);
  const voted = r && r.my != null;
  const show = !editing && (voted || ctx?.mine) && r;
  const pct = (i) => (r ? (i === 0 ? r.p0 : r.p1) || 0 : 0);
  const opts = [o.a || tt('st.pollYes'), o.b || tt('st.pollNo')];
  return (
    <div className="stk stk--poll">
      {o.q && <div className="stk__q">{o.q}</div>}
      <div className="stk__opts">
        {opts.map((label, i) => (
          <button
            key={label + i}
            type="button"
            className={`stk__opt ${show ? 'is-res' : ''} ${r?.my === i ? 'is-mine' : ''}`}
            disabled={editing || voted || ctx?.mine || !ctx?.onVote}
            onClick={() => ctx?.onVote?.(o, i)}
            aria-label={show ? `${label}: ${tt('st.pct', { n: pct(i) })}` : label}
          >
            {show && <i style={{ width: `${pct(i)}%` }} aria-hidden="true" />}
            <span>{label}</span>
            {show && <b>{tt('st.pct', { n: pct(i) })}</b>}
          </button>
        ))}
      </div>
      {!editing && ctx?.mine && r && <small className="stk__meta">{tt('st.votes', { n: r.n ?? 0 })}</small>}
    </div>
  );
}

function Question({ o, ctx, editing, author }) {
  return (
    <div className="stk stk--question">
      <div className="stk__qhead">{o.q || tt('st.askDefault')}</div>
      {ctx?.mine && !editing ? (
        <div className="stk__qfield is-hint">{tt('st.askOwnerHint')}</div>
      ) : (
        <button type="button" className="stk__qfield" disabled={editing || !ctx?.onAsk} onClick={() => ctx?.onAsk?.(o)}>
          {tt('st.askReplyPh', { ad: author || '' })}
        </button>
      )}
    </div>
  );
}

function Slider({ o, ctx, editing }) {
  const r = ctx?.results?.[o.idx] || (ctx?.mine && !editing ? { n: 0 } : null);
  const voted = r && r.my != null;
  const [val, setVal] = useState(null);
  const track = useRef(null);
  const live = !editing && !voted && !ctx?.mine && ctx?.onVote;
  const at = (e) => {
    const b = track.current.getBoundingClientRect();
    return Math.round(clamp(((e.clientX - b.left) / b.width) * 100, 0, 100));
  };
  const down = (e) => {
    if (!live) return;
    e.stopPropagation();
    try { e.currentTarget.setPointerCapture(e.pointerId); } catch { /* yoksay */ }
    setVal(at(e));
  };
  const move = (e) => { if (live && val != null) setVal(at(e)); };
  const up = () => { if (live && val != null) { ctx.onVote(o, val); } };
  const pos = voted ? r.my : val ?? (editing ? 22 : 0);
  return (
    <div className="stk stk--slider">
      {o.q && <div className="stk__q">{o.q}</div>}
      <div
        ref={track}
        className={`stk__track ${live ? 'is-live' : ''}`}
        onPointerDown={down}
        onPointerMove={move}
        onPointerUp={up}
        role={live ? 'slider' : undefined}
        aria-label={live ? o.q || tt('st.sliderAria') : undefined}
        aria-valuenow={live ? pos : undefined}
        aria-valuemin={live ? 0 : undefined}
        aria-valuemax={live ? 100 : undefined}
        tabIndex={live ? 0 : undefined}
        onKeyDown={(e) => {
          if (!live) return;
          if (e.key === 'ArrowRight' || e.key === 'ArrowLeft') { e.preventDefault(); e.stopPropagation(); setVal(clamp((val ?? 0) + (e.key === 'ArrowRight' ? 10 : -10), 0, 100)); }
          if (e.key === 'Enter' && val != null) { e.preventDefault(); e.stopPropagation(); ctx.onVote(o, val); }
        }}
      >
        <span className="stk__fill" style={{ width: `${pos}%` }} />
        {(voted || (ctx?.mine && !editing)) && r?.avg != null && <span className="stk__avg" style={{ left: `${r.avg}%` }} title={tt('st.sliderAvg')} />}
        <span className="stk__thumb" style={{ left: `${pos}%` }}>{o.e}</span>
      </div>
      {!editing && ctx?.mine && r && <small className="stk__meta">{r.n ? tt('st.sliderOwner', { n: r.n, avg: r.avg ?? 0 }) : tt('st.votes', { n: 0 })}</small>}
      {!editing && voted && !ctx?.mine && <small className="stk__meta">{tt('st.sliderAvgIs', { avg: r.avg ?? 0 })}</small>}
    </div>
  );
}

function Countdown({ o, editing }) {
  const [now, setNow] = useState(() => Date.now());
  useEffect(() => {
    if (editing) return undefined;
    const t = setInterval(() => setNow(Date.now()), 1000);
    return () => clearInterval(t);
  }, [editing]);
  const left = Math.max(0, (o.at || 0) - now);
  const d = Math.floor(left / 864e5); const h = Math.floor((left % 864e5) / 36e5); const m = Math.floor((left % 36e5) / 6e4); const s = Math.floor((left % 6e4) / 1000);
  const two = (n) => String(n).padStart(2, '0');
  let when = '';
  try { when = new Intl.DateTimeFormat(locale(), { day: 'numeric', month: 'short', hour: '2-digit', minute: '2-digit' }).format(new Date(o.at)); } catch { when = ''; }
  return (
    <div className="stk stk--countdown">
      <div className="stk__q">{o.q || tt('st.countdown')}</div>
      {left > 0 ? (
        <div className="stk__digits" aria-label={tt('st.cdLeft', { d, h, m })}>
          {d > 0 && <span><b>{d}</b><small>{tt('st.cdD')}</small></span>}
          <span><b>{two(h)}</b><small>{tt('st.cdH')}</small></span>
          <span><b>{two(m)}</b><small>{tt('st.cdM')}</small></span>
          {d === 0 && <span><b>{two(s)}</b><small>{tt('st.cdS')}</small></span>}
        </div>
      ) : (
        <div className="stk__done">{tt('st.cdDone')}</div>
      )}
      {when && <small className="stk__meta">{when}</small>}
    </div>
  );
}

function Clock({ o }) {
  let txt = '';
  try {
    const d = new Date(o.t || Date.now());
    txt = o.v === 'date'
      ? new Intl.DateTimeFormat(locale(), { day: 'numeric', month: 'long' }).format(d)
      : new Intl.DateTimeFormat(locale(), { hour: '2-digit', minute: '2-digit' }).format(d);
  } catch { txt = ''; }
  return <div className={`stk stk--clock stk--clock-${o.v}`}>{txt}</div>;
}

/* ------------------------------- Tek öğe ------------------------------- */

const Item = memo(function Item({ o, editing, selected, drag = '', onDown, name, onNavigate, ctx, author }) {
  const style = { left: `${o.x}%`, top: `${o.y}%`, transform: `translate(-50%, -50%) rotate(${o.rot || 0}deg)${drag === 'trash' ? ' scale(.5)' : ''}`, '--s': o.size || DEF_SIZE[o.k] };
  const common = {
    onPointerDown: editing ? (e) => onDown(e, o) : (e) => e.stopPropagation(),
    onPointerUp: editing ? undefined : (e) => e.stopPropagation(),
    'data-k': o.k,
    'data-id': editing ? o.id : undefined,
  };
  const cls = (extra) => `so ${extra} ${selected ? 'is-sel' : ''} ${editing ? 'is-edit' : ''} ${drag ? `is-drag${drag === 'trash' ? ' is-trash' : ''}` : ''}`;
  // Seçili öğe: ince çerçeve + köşe tutamakları (yalnız görsel)
  const handles = editing && selected ? (<>{['nw', 'ne', 'sw', 'se'].map((h) => <i key={h} className={`so__h so__h--${h}`} aria-hidden="true" />)}</>) : null;
  switch (o.k) {
    case 'text': {
      const colored = o.bg === 'color';
      const tc = colored ? (isDark(o.color) ? '#ffffff' : '#111111') : o.color;
      return (
        <div className={cls(`so--text so--bg-${o.bg} so--f-${o.font} so--a-${o.align || 'center'}`)} style={{ ...style, color: tc, ...(colored ? { background: o.color } : {}) }} {...common}>
          {o.text || (editing ? tt('st.writePh') : '')}{handles}
        </div>
      );
    }
    case 'emoji': return <div className={cls('so--emoji')} style={style} {...common}>{o.e}{handles}</div>;
    case 'mention': {
      const label = `@${name || tt('st.person')}`;
      return editing || !onNavigate ? (
        <div className={cls('so--mention')} style={style} {...common}>{label}{handles}</div>
      ) : (
        <Link to={`/profil/${o.uid}`} className="so so--mention" style={style} onClick={onNavigate} {...common}>{label}</Link>
      );
    }
    case 'location':
      return <div className={cls(`so--location so--loc-${o.variant || 'white'}`)} style={style} {...common}><Icon name="mapPin" size={16} /><span>{o.text || (editing ? tt('st.locationPh') : '')}</span>{handles}</div>;
    case 'poll': return <div className={cls('so--stk')} style={style} {...common}><Poll o={o} ctx={ctx} editing={editing} />{handles}</div>;
    case 'question': return <div className={cls('so--stk')} style={style} {...common}><Question o={o} ctx={ctx} editing={editing} author={author} />{handles}</div>;
    case 'slider': return <div className={cls('so--stk')} style={style} {...common}><Slider o={o} ctx={ctx} editing={editing} />{handles}</div>;
    case 'countdown': return <div className={cls('so--stk')} style={style} {...common}><Countdown o={o} editing={editing} />{handles}</div>;
    case 'clock': return <div className={cls('so--stk')} style={style} {...common}><Clock o={o} />{handles}</div>;
    default: return null;
  }
});

/**
 * Hikâye öğeleri katmanı. editing=true iken öğeler sürüklenir (konum % olarak kaydedilir), iki parmakla
 * büyür/küçülür/döner, fare tekerleği büyütür; görünen alanın ortasına yaklaşınca (±6px) kılavuz çizgisi çıkar ve yapışır.
 * bounds: görünen alan (tuval %). Öğe bu alanın tamamında (üst ve alt kenara kadar) sürüklenebilir; yatayda kutu
 *         sığıyorsa kenardan taşmaz (kesilmez), dikeyde merkez görünen alanda kalır.
 * trashRef + onDrag + onRemove: Instagram gibi "silmek için sürükle" — sürüklerken onDrag({ id, over }) çağrılır,
 *         öğe çöp kutusunun üstünde bırakılırsa onRemove(id).
 * editId: yazısı düzenlenen öğe (yazı editörü kendi kopyasını gösterir; burada gizlenir).
 * hideDraw: kalem modunda çizim ayrı tuvalde gösterildiği için burada gizlenir.
 */
export default function StoryOverlayLayer({ items, editing = false, selectedId = null, editId = null, bounds = null, hideDraw = false, trashRef = null, onSelect, onTap, onChange, onGesture, onDrag, onRemove, onNavigate, ctx = null, author = '' }) {
  const B = bounds || { x0: 0, x1: 100, y0: 0, y1: 100 };
  const midX = (B.x0 + B.x1) / 2; const midY = (B.y0 + B.y1) / 2;
  const { getUser } = useAuth();
  const ref = useRef(null);
  /*
   * Jest durum makinesi (Görev 7): idle → pressing → dragging ⇄ pinching → idle.
   * pts: YALNIZ bu jeste ait parmaklar (pointerId → konum). Fotoğrafa giden parmaklar buraya girmez.
   * Hareket/bırakma olayları pencerede (yakalama aşamasında) dinlenir: parmağı başka bir öğe yakalasa
   * (ör. tuval setPointerCapture) ya da öğe yeniden çizilse bile bırakma kaçmaz. Map boşalınca TÜM görsel durum sıfırlanır.
   */
  const pts = useRef(new Map());
  const drag = useRef(null);
  const pinch = useRef(null);
  const phaseR = useRef('idle');
  const dog = useRef(0); // emniyet zamanlayıcısı
  const raf = useRef(0);
  const pend = useRef(null);
  const last = useRef(null); // { id, v } henüz çizilmemiş son konum/boyut (2→1 geçişinde zıplamasın)
  const [phase, setPhaseS] = useState('idle');
  const [guide, setGuide] = useState({ v: false, h: false });
  const [dragUi, setDragUi] = useState(null); // { id, over } yalnız gerçekten sürüklenirken
  // Kararlı işleyiciler (Item memo kalsın diye) en güncel değerleri bu ref'ten okur
  const L = useRef({});
  L.current = { items, selectedId, B, midX, midY, guide, dragUi, onSelect, onTap, onChange, onGesture, onDrag, onRemove, trashRef };

  const setPhase = (p) => { if (phaseR.current !== p) { phaseR.current = p; setPhaseS(p); } };
  const flush = () => { raf.current = 0; const p = pend.current; pend.current = null; if (p) L.current.onChange?.(p.id, p.v); };
  const queue = (id, v) => {
    last.current = last.current && last.current.id === id ? { id, v: { ...last.current.v, ...v } } : { id, v };
    pend.current = pend.current && pend.current.id === id ? { id, v: { ...pend.current.v, ...v } } : (flush(), { id, v });
    if (!raf.current) raf.current = requestAnimationFrame(flush);
  };
  const itemNow = (id) => {
    const o = L.current.items.find((i) => i.id === id);
    return o && last.current?.id === id ? { ...o, ...last.current.v } : o;
  };
  const setUi = (v) => {
    const o = L.current.dragUi;
    if ((!o && !v) || (o && v && o.id === v.id && o.over === v.over)) return;
    L.current.dragUi = v; // aynı olay döngüsünde tekrar çağrılırsa eski değeri görmesin
    setDragUi(v); L.current.onDrag?.(v);
  };
  /** Her şeyi sıfırla: parmaklar, sürükleme, iki parmak, çöp kutusu, kılavuz, karartma, zamanlayıcı. */
  const reset = () => {
    clearTimeout(dog.current); dog.current = 0;
    for (const [pid, p] of pts.current) { try { if (p.cap?.hasPointerCapture?.(pid)) p.cap.releasePointerCapture(pid); } catch { /* yoksay */ } }
    const was = phaseR.current !== 'idle' || pts.current.size > 0;
    pts.current.clear(); drag.current = null; pinch.current = null; last.current = null;
    if (raf.current) { cancelAnimationFrame(raf.current); flush(); }
    setGuide((g) => (g.v || g.h ? { v: false, h: false } : g));
    setUi(null);
    setPhase('idle');
    if (was) L.current.onGesture?.(false);
  };
  // Emniyet: jest açıkken 2.5 sn hiç pointer olayı gelmezse (olay kaçtıysa) her şeyi sıfırla
  const kick = () => { clearTimeout(dog.current); dog.current = setTimeout(reset, 2500); };
  const overTrash = (x, y) => {
    const el = L.current.trashRef?.current;
    if (!el) return false;
    const r = el.getBoundingClientRect();
    if (!r.width) return false;
    return Math.hypot(x - (r.left + r.width / 2), y - (r.top + r.height / 2)) < Math.max(46, r.width * 0.9);
  };

  // Öğeye ilk parmak (ya da fare) basıldı. Kararlı kimlik: Item memo'su bozulmasın; güncel işleyiciyi ref'ten çağırır.
  const H = useRef({});
  const down = useRef((e, o) => H.current.down(e, o)).current;
  H.current.down = (e, o) => {
    e.preventDefault(); e.stopPropagation();
    if (pts.current.size) {
      // Ekranda başka parmak yokken gelen basış (isPrimary) yeni bir jesttir: eski kalıntıyı zorla temizle (savunma).
      // Jest sürerken başka bir öğeye değen ek parmak ise yok sayılır (iki parmak hareketi .sol yakalamasında başlar).
      if (!e.isPrimary || pts.current.has(e.pointerId)) return;
      reset();
    }
    const el = e.currentTarget;
    let cap = null;
    try { el.setPointerCapture?.(e.pointerId); cap = el; } catch { /* yoksay: pencere dinleyicileri yine yakalar */ }
    const r = ref.current.getBoundingClientRect();
    const b = el.getBoundingClientRect();
    pts.current.set(e.pointerId, { x: e.clientX, y: e.clientY, type: e.pointerType, cap });
    drag.current = { id: o.id, pid: e.pointerId, sx: e.clientX, sy: e.clientY, dx: ((e.clientX - r.left) / r.width) * 100 - o.x, dy: ((e.clientY - r.top) / r.height) * 100 - o.y, hw: (b.width / 2 / r.width) * 100, moved: false };
    setPhase('pressing');
    kick();
    L.current.onGesture?.(true);
    L.current.onSelect?.(o.id);
  };

  const move = (e) => {
    const p = pts.current.get(e.pointerId);
    if (!p) return; // bu jeste ait olmayan parmak (ör. fotoğrafı kaydıran)
    p.x = e.clientX; p.y = e.clientY;
    kick();
    const pz = pinch.current;
    if (pz) {
      const pa = pts.current.get(pz.a); const pb = pts.current.get(pz.b);
      if (pa && pb) {
        const dist = Math.hypot(pa.x - pb.x, pa.y - pb.y) || 1;
        const ang = Math.atan2(pb.y - pa.y, pb.x - pa.x);
        const [lo, hi] = SIZE_RANGE[pz.k] || [4, 16];
        let rot = pz.rot0 + ((ang - pz.r0) * 180) / Math.PI;
        rot = ((((rot + 180) % 360) + 360) % 360) - 180;
        if (Math.abs(rot) < 4) rot = 0; // düz konuma yapış
        queue(pz.id, { size: clamp(pz.s0 * (dist / pz.d0), lo, hi), rot: Math.round(rot) });
      }
      return;
    }
    const d = drag.current;
    if (!d || d.pid !== e.pointerId) return;
    const r = ref.current.getBoundingClientRect();
    if (!d.moved && Math.hypot(e.clientX - d.sx, e.clientY - d.sy) < 5) return;
    d.moved = true;
    setPhase('dragging');
    const { B: b, midX: mx, midY: my, guide: g } = L.current;
    // Yatay: kutu görünen alana sığıyorsa kenardan taşmasın; dikey: merkez görünen alanın içinde (üst/alt kenara kadar)
    const hw = Math.min(d.hw, (b.x1 - b.x0) / 2);
    let x = clamp(((e.clientX - r.left) / r.width) * 100 - d.dx, b.x0 + hw, b.x1 - hw);
    let y = clamp(((e.clientY - r.top) / r.height) * 100 - d.dy, b.y0, b.y1);
    const v = Math.abs(((x - mx) / 100) * r.width) < 6; const h = Math.abs(((y - my) / 100) * r.height) < 6;
    if (v) x = mx;
    if (h) y = my;
    if (v !== g.v || h !== g.h) {
      if ((v && !g.v) || (h && !g.h)) { try { navigator.vibrate?.(8); } catch { /* yoksay */ } }
      setGuide({ v, h });
    }
    const over = overTrash(e.clientX, e.clientY);
    if (over && !L.current.dragUi?.over) { try { navigator.vibrate?.(12); } catch { /* yoksay */ } }
    setUi({ id: d.id, over });
    queue(d.id, { x, y });
  };
  /** Bir parmak bitti (pointerup) ya da iptal edildi (pointercancel, lostpointercapture). */
  const end = (e, cancelled) => {
    const pid = e.pointerId;
    if (!pts.current.has(pid)) return;
    const d0 = drag.current;
    const mine = d0 && d0.pid === pid && !pinch.current;
    if (!cancelled && mine && !d0.moved && !d0.pinched && !d0.long) L.current.onTap?.(d0.id);
    if (!cancelled && mine && d0.moved && overTrash(e.clientX, e.clientY)) {
      cancelAnimationFrame(raf.current); raf.current = 0; pend.current = null; last.current = null;
      L.current.onRemove?.(d0.id);
    }
    const pz = pinch.current;
    pts.current.delete(pid);
    if (!pts.current.size) { reset(); return; }
    kick();
    if (pz && (pz.a === pid || pz.b === pid)) {
      pinch.current = null;
      // 2 → 1 parmak: kalan parmakla zıplamadan devam (başlangıç noktası kalan parmağın şu anki konumu)
      const left = [...pts.current.entries()][0];
      const o = itemNow(pz.id);
      if (left && o && ref.current) {
        const r = ref.current.getBoundingClientRect();
        const el = ref.current.querySelector(`[data-id="${CSS.escape(String(pz.id))}"]`);
        const hw = el ? (el.getBoundingClientRect().width / 2 / r.width) * 100 : drag.current?.hw || 0;
        drag.current = { id: pz.id, pid: left[0], sx: left[1].x, sy: left[1].y, dx: ((left[1].x - r.left) / r.width) * 100 - o.x, dy: ((left[1].y - r.top) / r.height) * 100 - o.y, hw, moved: true, pinched: true };
        setPhase('dragging');
      } else reset();
    } else if (d0 && d0.pid === pid) {
      // Sürükleyen parmak kalktı, jeste ait başka parmak kaldıysa o devralır
      const left = [...pts.current.entries()][0];
      const o = itemNow(d0.id);
      if (left && o && ref.current) {
        const r = ref.current.getBoundingClientRect();
        drag.current = { ...d0, pid: left[0], sx: left[1].x, sy: left[1].y, dx: ((left[1].x - r.left) / r.width) * 100 - o.x, dy: ((left[1].y - r.top) / r.height) * 100 - o.y, moved: true };
      } else reset();
    }
  };

  // İki parmakla seçili öğeyi büyüt/küçült ve döndür (Instagram gibi). Bilgisayarda fare tekerleği büyütür.
  // Yalnız bir öğe tutulurken gelen parmak jeste katılır; ilk parmak öğede değilse (fotoğraf) hiç izlenmez.
  const lay = (e) => {
    if (!editing || !pts.current.size || pts.current.has(e.pointerId)) return;
    if (e.isPrimary) { reset(); return; } // ekranda başka parmak yok: Map'teki kalıntıdır, yeni jest öğeye/fotoğrafa gitsin
    if (pinch.current || pts.current.size >= 2) { e.stopPropagation(); return; } // 3. parmak: yok say, fotoğrafı da oynatmasın
    const id = drag.current?.id;
    const o = id && itemNow(id);
    if (!o || !SIZE_RANGE[o.k]) { e.stopPropagation(); return; }
    e.preventDefault(); e.stopPropagation();
    pts.current.set(e.pointerId, { x: e.clientX, y: e.clientY, type: e.pointerType, cap: null });
    const [a, b] = [...pts.current.keys()];
    const pa = pts.current.get(a); const pb = pts.current.get(b);
    pinch.current = { a, b, id: o.id, d0: Math.hypot(pa.x - pb.x, pa.y - pb.y) || 1, r0: Math.atan2(pb.y - pa.y, pb.x - pa.x), s0: o.size || DEF_SIZE[o.k], rot0: o.rot || 0, k: o.k };
    if (drag.current) drag.current.pinched = true;
    setPhase('pinching');
    kick();
    setGuide({ v: false, h: false });
    setUi(null);
  };

  // Pencere düzeyinde dinleyiciler (yakalama aşaması: React'taki stopPropagation ya da tuvalin pointer yakalaması engelleyemez)
  H.current.move = move;
  H.current.end = end;
  H.current.reset = reset;
  useEffect(() => {
    if (!editing) return undefined;
    const has = () => pts.current.size > 0 || phaseR.current !== 'idle';
    const onMove = (e) => H.current.move(e);
    const onUp = (e) => H.current.end(e, false);
    const onCancel = (e) => H.current.end(e, true);
    const onLost = (e) => {
      // Yalnız bizim yakaladığımız öğe yakalamayı kaybederse (ör. öğe DOM'dan kalktı) parmağı bitir.
      // pointerup'tan sonra gelen ya da başka öğenin (düğme) örtük yakalamasından gelen kayıp zararsızdır.
      const p = pts.current.get(e.pointerId);
      if (p && p.cap && e.target === p.cap) H.current.end(e, true);
    };
    const onTouchEnd = (e) => {
      // Ekranda hiç parmak kalmadıysa izlenen dokunma parmaklarının hepsi bitmiştir (pointerup kaçmış olsa bile)
      if (e.touches.length || !has()) return;
      // pointerup kaçmış demektir: iptal say (dokunuş/çöpe atma tetiklenmesin)
      for (const [pid, p] of [...pts.current]) if (p.type === 'touch') H.current.end({ pointerId: pid, clientX: p.x, clientY: p.y }, true);
    };
    const onMenu = (e) => {
      // Uzun basış: bağlam menüsü/yazı seçimi jesti çalmasın. Basılı tutup sürüklemek (Instagram) devam etsin, ama dokunuş sayılmasın.
      if (!has() && !(ref.current?.contains(e.target) && e.target.closest?.('.so'))) return;
      e.preventDefault();
      if (drag.current) drag.current.long = true;
    };
    const onSelectStart = (e) => { if (has() || ref.current?.contains(e.target)) e.preventDefault(); };
    const onBlur = () => { if (has()) H.current.reset(); };
    const onVis = () => { if (document.visibilityState === 'hidden' && has()) H.current.reset(); };
    const onIosGesture = (e) => e.preventDefault(); // iOS Safari: sayfa yakınlaştırması iki parmak jestini çalmasın
    const C = { capture: true };
    const A = { capture: true, passive: false };
    window.addEventListener('pointermove', onMove, C);
    window.addEventListener('pointerup', onUp, C);
    window.addEventListener('pointercancel', onCancel, C);
    window.addEventListener('lostpointercapture', onLost, C);
    window.addEventListener('touchend', onTouchEnd, C);
    window.addEventListener('touchcancel', onTouchEnd, C);
    window.addEventListener('contextmenu', onMenu, A);
    window.addEventListener('selectstart', onSelectStart, A);
    window.addEventListener('blur', onBlur);
    document.addEventListener('visibilitychange', onVis);
    for (const g of ['gesturestart', 'gesturechange', 'gestureend']) window.addEventListener(g, onIosGesture, A);
    return () => {
      window.removeEventListener('pointermove', onMove, C);
      window.removeEventListener('pointerup', onUp, C);
      window.removeEventListener('pointercancel', onCancel, C);
      window.removeEventListener('lostpointercapture', onLost, C);
      window.removeEventListener('touchend', onTouchEnd, C);
      window.removeEventListener('touchcancel', onTouchEnd, C);
      window.removeEventListener('contextmenu', onMenu, A);
      window.removeEventListener('selectstart', onSelectStart, A);
      window.removeEventListener('blur', onBlur);
      document.removeEventListener('visibilitychange', onVis);
      for (const g of ['gesturestart', 'gesturechange', 'gestureend']) window.removeEventListener(g, onIosGesture, A);
      H.current.reset();
    };
  }, [editing]);
  useEffect(() => () => { clearTimeout(dog.current); cancelAnimationFrame(raf.current); }, []);
  const wheel = (e) => {
    if (!editing) return;
    // İmlecin altındaki öğe, yoksa seçili öğe büyür/küçülür (ikisi de yoksa fotoğraf yakınlaşır)
    const hit = e.target.closest?.('[data-id]')?.getAttribute('data-id');
    const o = items.find((i) => i.id === (hit || selectedId));
    if (!o || !SIZE_RANGE[o.k]) return;
    if (hit && hit !== selectedId) onSelect?.(hit);
    const [lo, hi] = SIZE_RANGE[o.k];
    onChange?.(o.id, { size: clamp((o.size || DEF_SIZE[o.k]) * (e.deltaY < 0 ? 1.06 : 0.94), lo, hi) });
    e.stopPropagation();
  };

  const draw = items.find((o) => o.k === 'draw');
  const authorFirst = (author || '').split(' ')[0];
  return (
    <div
      ref={ref}
      className={`sol ${editing ? 'is-editing' : ''} ${editId ? 'is-texting' : ''} ${dragUi ? 'is-dragging' : ''}`}
      data-phase={editing ? phase : undefined}
      onPointerDownCapture={editing ? lay : undefined}
      onWheel={editing ? wheel : undefined}
    >
      {draw && !hideDraw && <DrawCanvas strokes={draw.s} />}
      {editing && guide.v && <span className="sol__guide sol__guide--v" style={{ left: `${midX}%` }} aria-hidden="true" />}
      {editing && guide.h && <span className="sol__guide sol__guide--h" style={{ top: `${midY}%` }} aria-hidden="true" />}
      {items.map((o) => {
        if (o.k === 'draw' || (editing && o.id === editId)) return null;
        return (
          <Item
            key={o.id}
            o={o}
            editing={editing}
            selected={selectedId === o.id}
            drag={dragUi?.id === o.id ? (dragUi.over ? 'trash' : 'drag') : ''}
            onDown={down}
            name={o.k === 'mention' ? (o.name || getUser(o.uid)?.name) : ''}
            onNavigate={onNavigate}
            ctx={ctx}
            author={authorFirst}
          />
        );
      })}
    </div>
  );
}
