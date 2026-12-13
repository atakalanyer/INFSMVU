import { useEffect, useRef, useState } from 'react';
import Modal from '../common/Modal';
import Icon from '../common/Icon';
import { searchMusic } from '../../utils/music';
import { pauseClip, playClip, stopClip, useClipPlaying } from '../../utils/audioBus';

import { t as tx } from '../../i18n';
function Row({ t, onPick }) {
  const who = `picker-${t.id}`;
  const playing = useClipPlaying(who);
  return (
    <li className="mpick__row">
      <button type="button" className="mpick__play" onClick={() => (playing ? pauseClip(who) : playClip(t.preview, who))} aria-label={`${playing ? tx('music.pause') : tx('music.listen')}: ${t.title}`}>
        {t.artwork ? <img src={t.artwork} alt="" loading="lazy" /> : <span className="mpick__noart"><Icon name="sparkles" size={18} /></span>}
        <span className="mpick__state"><Icon name={playing ? 'pause' : 'play'} size={15} filled={!playing} /></span>
      </button>
      <span className="mpick__text"><strong>{t.title}</strong><small>{t.artist}</small></span>
      <button type="button" className="btn btn--primary btn--sm" onClick={() => onPick(t)}>{tx('music.pick')}</button>
    </li>
  );
}

/** Şarkı arama penceresi: gerçek şarkıları arar, dinletir, seçileni onPick ile döner. */
export default function MusicPicker({ open, onClose, onPick, title: titleProp }) {
  const title = titleProp || tx('music.add');
  const [q, setQ] = useState('');
  const [rows, setRows] = useState([]);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const [searched, setSearched] = useState(false);
  const ctl = useRef(null);

  useEffect(() => {
    if (!open) { stopClip(); return undefined; }
    return () => stopClip();
  }, [open]);

  useEffect(() => {
    if (!open) return undefined;
    const term = q.trim();
    if (term.length < 2) { setRows([]); setError(''); setSearched(false); setBusy(false); return undefined; }
    setBusy(true); setError('');
    const t = setTimeout(async () => {
      ctl.current?.abort();
      ctl.current = new AbortController();
      try {
        const res = await searchMusic(term, ctl.current.signal);
        setRows(res); setSearched(true); setBusy(false);
      } catch (e) {
        if (e?.name === 'AbortError') return;
        setError(e.message || tx('music.searchFailed')); setBusy(false);
      }
    }, 400);
    return () => clearTimeout(t);
  }, [q, open]);

  const pick = (t) => { stopClip(); onPick(t); setQ(''); setRows([]); };

  return (
    <Modal open={open} title={title} onClose={() => { stopClip(); onClose(); }} size="md">
      <div className="mpick">
        <label className="mpick__search">
          <Icon name="search" size={18} />
          <input type="search" value={q} onChange={(e) => setQ(e.target.value)} placeholder={tx('music.searchPh')} autoFocus aria-label={tx('music.search')} maxLength={80} />
        </label>
        <p className="mpick__note">{tx('music.note1')} <strong>{tx('music.note2')}</strong> {tx('music.note3')}</p>
        {error && <p className="field__error" role="alert">{error}</p>}
        {busy && <div className="mpick__busy"><span className="spinner" /> {tx('music.searching')}</div>}
        {!busy && searched && rows.length === 0 && !error && <p className="mpick__empty">{tx('music.none')}</p>}
        {!busy && !searched && !error && <p className="mpick__empty">{tx('music.hint')}</p>}
        <ul className="mpick__list">
          {rows.map((t) => <Row key={t.id} t={t} onPick={pick} />)}
        </ul>
      </div>
    </Modal>
  );
}
