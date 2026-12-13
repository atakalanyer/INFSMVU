import { useEffect, useMemo, useState } from 'react';
import { useStories } from '../../context/StoriesContext';
import { inappropriateMsg, isInappropriate } from '../../utils/contentFilter';
import Modal from '../common/Modal';
import ConfirmDialog from '../common/ConfirmDialog';
import Icon from '../common/Icon';
import { filterCss } from './storyFx';

import { t as tt } from '../../i18n';
const fmt = (iso) => new Date(iso).toLocaleDateString('tr-TR', { day: 'numeric', month: 'short' });

/** Hikâye küçük resmi (fotoğraf ya da video kapağı). */
export function StoryThumb({ story, className = '' }) {
  if (!story) return <span className={`hl-thumb hl-thumb--empty ${className}`}><Icon name="image" size={18} /></span>;
  const src = story.type === 'video' ? story.poster : story.src;
  return src
    ? <img className={`hl-thumb ${className}`} src={src} alt="" loading="lazy" style={{ filter: filterCss(story.filter) }} />
    : <span className={`hl-thumb hl-thumb--empty ${className}`}><Icon name="video" size={18} /></span>;
}

/**
 * Öne çıkanlar (Instagram highlights):
 *  - mode="pick": izlenen hikâyeyi mevcut bir öne çıkana ya da yeni bir öne çıkana ekle (storyId verilir).
 *  - mode="edit": arşivden hikâye seç, ad ve kapak belirle; highlight verilirse düzenler / siler.
 */
export default function HighlightModal({ open, onClose, mode = 'edit', storyId = null, highlight = null, ownerId, onSaved }) {
  const { fetchArchive, fetchHighlights, createHighlight, updateHighlight, deleteHighlight } = useStories();
  const [archive, setArchive] = useState(null);
  const [mine, setMine] = useState(null);
  const [picked, setPicked] = useState([]);
  const [title, setTitle] = useState('');
  const [cover, setCover] = useState(null);
  const [step, setStep] = useState('stories'); // stories | details
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState('');
  const [newOpen, setNewOpen] = useState(false);
  const [askDel, setAskDel] = useState(false);

  useEffect(() => {
    if (!open) return;
    setErr(''); setBusy(false); setNewOpen(false); setAskDel(false);
    setTitle(highlight?.title || '');
    setPicked(highlight ? highlight.stories.map((s) => s.id) : storyId ? [storyId] : []);
    setCover(highlight?.coverStoryId || null);
    setStep('stories');
    if (mode === 'edit') fetchArchive().then(setArchive).catch((e) => { setErr(e.message); setArchive([]); });
    else fetchHighlights(ownerId).then(setMine).catch(() => setMine([]));
  }, [open, mode, highlight, storyId, ownerId, fetchArchive, fetchHighlights]);

  const all = useMemo(() => {
    // Düzenlemede, arşivden silinmiş ama öne çıkanda duran hikâyeler de görünsün
    const list = [...(archive || [])];
    (highlight?.stories || []).forEach((s) => { if (!list.some((x) => x.id === s.id)) list.push(s); });
    return list.sort((a, b) => new Date(b.createdAt) - new Date(a.createdAt));
  }, [archive, highlight]);

  const toggle = (id) => setPicked((p) => (p.includes(id) ? p.filter((x) => x !== id) : [...p, id]));
  const validTitle = () => {
    const t = title.trim();
    if (!t) { setErr(tt('hl.nameRequired')); return null; }
    if (isInappropriate(t)) { setErr(inappropriateMsg()); return null; }
    return t;
  };

  const save = async () => {
    const t = validTitle();
    if (!t || busy) return;
    setBusy(true); setErr('');
    try {
      if (highlight) {
        const before = highlight.stories.map((s) => s.id);
        await updateHighlight(highlight.id, {
          title: t,
          coverStoryId: picked.includes(cover) ? cover : picked[0] || null,
          add: picked.filter((id) => !before.includes(id)),
          remove: before.filter((id) => !picked.includes(id)),
        });
      } else {
        await createHighlight(t, picked, picked.includes(cover) ? cover : null);
      }
      onSaved?.(); onClose();
    } catch (e) { setErr(e.message); }
    setBusy(false);
  };

  const addTo = async (h) => {
    if (busy) return;
    setBusy(true); setErr('');
    try { await updateHighlight(h.id, { add: [storyId] }); onSaved?.(); onClose(); } catch (e) { setErr(e.message); }
    setBusy(false);
  };
  const createWith = async () => {
    const t = validTitle();
    if (!t || busy) return;
    setBusy(true); setErr('');
    try { await createHighlight(t, [storyId], storyId); onSaved?.(); onClose(); } catch (e) { setErr(e.message); }
    setBusy(false);
  };
  const remove = async () => {
    setBusy(true);
    try { await deleteHighlight(highlight.id); setAskDel(false); onSaved?.(); onClose(); } catch (e) { setErr(e.message); setAskDel(false); }
    setBusy(false);
  };

  /* ----------------------------- Hikâyeyi öne çıkar ----------------------------- */
  if (mode === 'pick') {
    return (
      <Modal open={open} onClose={onClose} title={tt('hl.addTo')} size="sm">
        <ul className="hl-pick">
          <li>
            <button type="button" className="hl-pick__item" onClick={() => setNewOpen((v) => !v)} aria-expanded={newOpen}>
              <span className="hl-ring hl-ring--new"><Icon name="plus" size={22} /></span>
              <span>{tt('common.new')}</span>
            </button>
          </li>
          {(mine || []).map((h) => (
            <li key={h.id}>
              <button type="button" className="hl-pick__item" onClick={() => addTo(h)} disabled={busy || h.stories.some((s) => s.id === storyId)}>
                <span className="hl-ring"><StoryThumb story={h.cover} /></span>
                <span>{h.title}</span>
                {h.stories.some((s) => s.id === storyId) && <small className="hl-pick__in"><Icon name="check" size={11} /> Ekli</small>}
              </button>
            </li>
          ))}
        </ul>
        {mine === null && <div className="boot-loader boot-loader--inline"><span className="spinner" /></div>}
        {newOpen && (
          <form className="hl-new" onSubmit={(e) => { e.preventDefault(); createWith(); }}>
            <input type="text" value={title} maxLength={30} onChange={(e) => { setTitle(e.target.value); setErr(''); }} placeholder={tt('hl.namePhEx')} aria-label={tt('hl.name')} autoFocus />
            <button type="submit" className="btn btn--primary btn--sm" disabled={busy || !title.trim()}>{tt('hl.createBtn')}</button>
          </form>
        )}
        {err && <p className="field__error" role="alert">{err}</p>}
        <p className="muted hl-note">{tt('hl.note')}</p>
      </Modal>
    );
  }

  /* ----------------------------- Oluştur / düzenle ----------------------------- */
  return (
    <Modal open={open} onClose={onClose} title={highlight ? tt('hl.editTitle') : tt('hl.newTitle')} size="md">
      {step === 'stories' ? (
        <>
          <p className="muted hl-note">{tt('hl.pickFromArchive')} {picked.length > 0 && <strong>{tt('sp.selectedN', { n: picked.length })}</strong>}</p>
          {archive === null && <div className="boot-loader boot-loader--inline"><span className="spinner" /></div>}
          {archive && all.length === 0 && (
            <div className="empty">
              <span className="empty__icon"><Icon name="image" size={26} /></span>
              <h3>{tt('hl.archiveEmpty')}</h3>
              <p>{tt('hl.archiveEmptyText')}</p>
            </div>
          )}
          <ul className="hl-grid">
            {all.map((s) => {
              const on = picked.includes(s.id);
              return (
                <li key={s.id}>
                  <button type="button" className={`hl-grid__item ${on ? 'is-on' : ''}`} onClick={() => toggle(s.id)} aria-pressed={on} aria-label={`${fmt(s.createdAt)} tarihli hikâye`}>
                    <StoryThumb story={s} />
                    <span className="hl-grid__date">{fmt(s.createdAt)}</span>
                    {s.type === 'video' && <span className="hl-grid__kind"><Icon name="video" size={13} /></span>}
                    <span className={`hl-grid__check ${on ? 'is-on' : ''}`}>{on ? picked.indexOf(s.id) + 1 : ''}</span>
                  </button>
                </li>
              );
            })}
          </ul>
          {err && <p className="field__error" role="alert">{err}</p>}
          <div className="modal__actions">
            {highlight && <button type="button" className="btn btn--ghost cmp__danger" onClick={() => setAskDel(true)} disabled={busy}><Icon name="trash" size={15} /> {tt('hl.delete')}</button>}
            <button type="button" className="btn btn--outline" onClick={onClose}>{tt('common.cancel')}</button>
            <button type="button" className="btn btn--primary" onClick={() => { setErr(''); setStep('details'); if (!cover || !picked.includes(cover)) setCover(picked[picked.length - 1] || null); }} disabled={!picked.length}>{tt('common.next')}</button>
          </div>
        </>
      ) : (
        <form onSubmit={(e) => { e.preventDefault(); save(); }} className="hl-details">
          <div className="hl-details__cover">
            <span className="hl-ring hl-ring--lg"><StoryThumb story={all.find((s) => s.id === cover)} /></span>
            <input type="text" value={title} maxLength={30} onChange={(e) => { setTitle(e.target.value); setErr(''); }} placeholder={tt('hl.name')} aria-label={tt('hl.name')} autoFocus />
            <small className="muted">{title.length}/30</small>
          </div>
          <p className="hl-note"><strong>{tt('hl.pickCover')}</strong></p>
          <ul className="hl-covers">
            {picked.map((id) => {
              const s = all.find((x) => x.id === id);
              return (
                <li key={id}>
                  <button type="button" className={`hl-covers__item ${cover === id ? 'is-on' : ''}`} onClick={() => setCover(id)} aria-pressed={cover === id} aria-label="Kapak yap">
                    <StoryThumb story={s} />
                  </button>
                </li>
              );
            })}
          </ul>
          {err && <p className="field__error" role="alert">{err}</p>}
          <div className="modal__actions">
            <button type="button" className="btn btn--outline" onClick={() => setStep('stories')} disabled={busy}><Icon name="chevronLeft" size={15} /> Geri</button>
            <button type="submit" className="btn btn--primary" disabled={busy || !title.trim()}>{busy ? tt('common.saving') : highlight ? tt('common.save') : tt('hl.createBtn')}</button>
          </div>
        </form>
      )}
      <ConfirmDialog
        open={askDel}
        danger
        busy={busy}
        title={tt('hl.deleteTitle')}
      message={tt('hl.deleteText')}
      confirmLabel={tt('common.delete')}
        onConfirm={remove}
        onCancel={() => setAskDel(false)}
      />
    </Modal>
  );
}
