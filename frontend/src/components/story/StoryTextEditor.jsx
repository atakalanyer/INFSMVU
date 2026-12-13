import { memo, useEffect, useLayoutEffect, useRef, useState } from 'react';
import Icon from '../common/Icon';
import { LIM, SIZE_RANGE, TEXT_ALIGNS, TEXT_BGS, TEXT_COLORS, TEXT_FONTS, isDark } from './storyFx';
import { t as tt } from '../../i18n';

const clamp = (v, a, b) => Math.min(b, Math.max(a, v));
const cycle = (list, v) => list[(list.indexOf(v) + 1) % list.length];
/** Kontrole dokununca odak yazıdan kaçmasın (klavye kapanmasın). */
const keep = (e) => e.preventDefault();
const KEEP = { onPointerDown: keep, onMouseDown: keep };

/** Solda dikey boyut kaydırıcısı (Instagram gibi). Dokunmak klavyeyi kapatmaz. */
function SizeSlider({ value, min, max, onChange }) {
  const ref = useRef(null);
  const set = (y) => {
    const r = ref.current.getBoundingClientRect();
    const f = clamp(1 - (y - r.top) / r.height, 0, 1);
    onChange(Math.round((min + f * (max - min)) * 10) / 10);
  };
  const down = (e) => {
    e.preventDefault();
    try { e.currentTarget.setPointerCapture?.(e.pointerId); } catch { /* yoksay */ }
    set(e.clientY);
  };
  const move = (e) => { if (e.buttons || e.pointerType === 'touch') { if (e.currentTarget.hasPointerCapture?.(e.pointerId)) set(e.clientY); } };
  const key = (e) => {
    const step = (max - min) / 20;
    if (e.key === 'ArrowUp' || e.key === 'ArrowRight') { e.preventDefault(); onChange(clamp(value + step, min, max)); }
    if (e.key === 'ArrowDown' || e.key === 'ArrowLeft') { e.preventDefault(); onChange(clamp(value - step, min, max)); }
  };
  const f = (value - min) / (max - min);
  return (
    <div
      ref={ref}
      className="sed__txsize"
      role="slider"
      tabIndex={-1}
      aria-label={tt('st.tabSize')}
      aria-orientation="vertical"
      aria-valuemin={min}
      aria-valuemax={max}
      aria-valuenow={Math.round(value * 10) / 10}
      onPointerDown={down}
      onPointerMove={move}
      onMouseDown={keep}
      onKeyDown={key}
    >
      <span className="sed__txsize-track" aria-hidden="true" />
      <span className="sed__txsize-thumb" style={{ top: `${(1 - f) * 100}%` }} aria-hidden="true" />
    </div>
  );
}

/**
 * Satır içi yazı düzenleyici (Instagram gibi): yazı doğrudan hikâyenin üstünde, görünen alanın (klavyenin üstü)
 * ortasında düzenlenir. Sağ üstte "Bitti", solda dikey boyut kaydırıcısı, klavyenin hemen üstünde stil çipleri /
 * renk şeridi ve tek satır ikon araç çubuğu. Kontroller odağı çalmaz, klavye açık kalır.
 * px: 1 boyut biriminin piksel karşılığı (tuval genişliği / 100) — hikâyedeki görünümle birebir aynı boyut ve satır kırılımı.
 */
function StoryTextEditor({ item, px, onPatch, onDone, onMention, onLocation }) {
  const ta = useRef(null);
  const sol = useRef(null);
  const [strip, setStrip] = useState('font'); // 'font' | 'color'
  const refocus = () => { const el = ta.current; if (el && document.activeElement !== el) { try { el.focus({ preventScroll: true }); } catch { /* yoksay */ } } };
  useLayoutEffect(() => {
    const el = ta.current;
    if (!el) return;
    try { el.focus({ preventScroll: true }); } catch { el.focus(); }
    const n = el.value.length; try { el.setSelectionRange(n, n); } catch { /* yoksay */ }
  }, [item.id]);
  // Yazı alana sığmayınca (uzun yazı / büyük boyut) alan kendi içinde kayar; imleç sondaysa son satır görünür kalsın
  useLayoutEffect(() => {
    const el = ta.current; const box = sol.current;
    if (!el || !box || box.scrollHeight <= box.clientHeight + 1) return;
    if (el.selectionEnd >= el.value.length) box.scrollTop = box.scrollHeight;
  }, [item.text, item.size, item.font, item.bg, px]);
  // Bilgisayarda Ctrl/⌘+Enter: bitti
  useEffect(() => {
    const k = (e) => { if (e.key === 'Enter' && (e.ctrlKey || e.metaKey)) { e.preventDefault(); onDone(); } };
    document.addEventListener('keydown', k);
    return () => document.removeEventListener('keydown', k);
  }, [onDone]);

  const set = (p) => { onPatch(p); refocus(); };
  const colored = item.bg === 'color';
  const tc = colored ? (isDark(item.color) ? '#ffffff' : '#111111') : item.color;
  const [lo, hi] = SIZE_RANGE.text;
  const size = clamp(item.size || 6.5, lo, hi);
  const boxStyle = { fontSize: `${(size * px).toFixed(2)}px`, maxWidth: `min(${(70 * px).toFixed(1)}px, 100%)`, color: tc, ...(colored ? { background: item.color } : {}) };
  const ph = tt('st.writePh');
  const alignIcon = { center: 'alignCenter', left: 'alignLeft', right: 'alignRight' }[item.align || 'center'];
  return (
    <div className="sed__tx" role="dialog" aria-label={tt('st.text')}>
      <div className="sed__txtop">
        <button type="button" className="sed__done" onClick={onDone}>{tt('st.done')}</button>
      </div>
      <div className="sed__txmid" onPointerDown={(e) => { if (e.target === e.currentTarget) { e.preventDefault(); onDone(); } }}>
        <SizeSlider value={size} min={lo} max={hi} onChange={(v) => set({ size: v })} />
        <div ref={sol} className="sol sed__txsol">
          <div className={`sed__txbox so--text so--bg-${item.bg} so--f-${item.font} so--a-${item.align || 'center'}`} style={boxStyle}>
            <span className="sed__txmirror" aria-hidden="true">{`${item.text || ph}​`}</span>
            <textarea
              ref={ta}
              className="sed__txta"
              rows={1}
              value={item.text}
              maxLength={LIM.text}
              onChange={(e) => onPatch({ text: e.target.value })}
              placeholder={ph}
              aria-label={tt('st.textAria')}
              spellCheck={false}
              autoComplete="off"
              enterKeyHint="enter"
            />
          </div>
        </div>
      </div>
      <div className="sed__txtools">
        <div className="sed__txstrip" role="group" aria-label={strip === 'font' ? tt('st.tabFont') : tt('st.colors')}>
          {strip === 'font'
            ? TEXT_FONTS.map((f) => (
              <button key={f.id} type="button" {...KEEP} className={`sed__txchip ${item.font === f.id ? 'is-on' : ''}`} onClick={() => set({ font: f.id })} aria-pressed={item.font === f.id}><span className={`so--f-${f.id}`}>{f.label}</span></button>
            ))
            : TEXT_COLORS.map((c) => (
              <button key={c} type="button" {...KEEP} className={`sed__txcolor ${item.color === c ? 'is-on' : ''}`} onClick={() => set({ color: c })} aria-label={tt('st.colorAria', { c })} aria-pressed={item.color === c}><i style={{ background: c }} /></button>
            ))}
        </div>
        <div className="sed__txbar" role="toolbar" aria-label={tt('st.text')}>
          <button type="button" {...KEEP} className={`sed__txbtn ${strip === 'font' ? 'is-on' : ''}`} onClick={() => { setStrip('font'); refocus(); }} aria-pressed={strip === 'font'} aria-label={tt('st.tabFont')} title={tt('st.tabFont')}><b>Aa</b></button>
          <button type="button" {...KEEP} className={`sed__txbtn sed__txwheel ${strip === 'color' ? 'is-on' : ''}`} onClick={() => { setStrip(strip === 'color' ? 'font' : 'color'); refocus(); }} aria-pressed={strip === 'color'} aria-label={tt('st.colors')} title={tt('st.colors')}><i style={{ '--c': item.color }} /></button>
          <button type="button" {...KEEP} className="sed__txbtn" onClick={() => set({ align: cycle(TEXT_ALIGNS, item.align || 'center') })} aria-label={`${tt('st.tabAlign')}: ${tt(`st.align.${item.align || 'center'}`)}`} title={tt('st.tabAlign')}><Icon name={alignIcon} size={20} /></button>
          <button type="button" {...KEEP} className={`sed__txbtn sed__txbg is-${item.bg}`} onClick={() => set({ bg: cycle(TEXT_BGS, item.bg) })} aria-label={`${tt('st.bg')}: ${tt(`st.bg.${item.bg}`)}`} title={tt('st.bg')}><b>A</b></button>
          <span className="sed__txgap" aria-hidden="true" />
          <button type="button" {...KEEP} className="sed__txbtn sed__txlink" onClick={onMention} aria-label={tt('st.stkMention')} title={tt('st.stkMention')}><Icon name="userPlus" size={18} /></button>
          <button type="button" {...KEEP} className="sed__txbtn sed__txlink" onClick={onLocation} aria-label={tt('st.stkLocation')} title={tt('st.stkLocation')}><Icon name="mapPin" size={18} /></button>
        </div>
      </div>
    </div>
  );
}

export default memo(StoryTextEditor);
