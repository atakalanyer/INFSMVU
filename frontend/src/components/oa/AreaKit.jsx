import { useEffect, useLayoutEffect, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import Icon from '../common/Icon';
import Modal from '../common/Modal';
import { COVERS, FOLDER_ICONS, fmtBytes } from '../../lib/oa';
import { useT } from '../../i18n';

/**
 * Açılır eylem menüsü. Ekrana sabit konumlanır ve görünür alana sığacak şekilde kaydırılır
 * (telefonda/RTL'de taşma ya da kesilme olmaz). Esc / dışarı tıklama kapatır.
 */
export function ActionMenu({ label, items, icon = 'more', className = '' }) {
  const [open, setOpen] = useState(false);
  const [pos, setPos] = useState(null);
  const btn = useRef(null);
  const list = useRef(null);
  useLayoutEffect(() => {
    if (!open || !btn.current || !list.current) return;
    const b = btn.current.getBoundingClientRect();
    const m = list.current.getBoundingClientRect();
    const vw = window.innerWidth; const vh = window.innerHeight; const pad = 8;
    const rtl = document.documentElement.dir === 'rtl';
    let left = rtl ? b.left : b.right - m.width;
    left = Math.max(pad, Math.min(vw - m.width - pad, left));
    let top = b.bottom + 6;
    if (top + m.height > vh - pad) top = Math.max(pad, b.top - m.height - 6);
    setPos({ left, top, maxH: vh - pad * 2 });
  }, [open]);
  useEffect(() => {
    if (!open) return undefined;
    const close = (e) => { if (!list.current?.contains(e.target) && !btn.current?.contains(e.target)) setOpen(false); };
    const key = (e) => { if (e.key === 'Escape') { setOpen(false); btn.current?.focus(); } };
    const scroll = () => setOpen(false);
    document.addEventListener('pointerdown', close);
    document.addEventListener('keydown', key);
    window.addEventListener('resize', scroll);
    window.addEventListener('scroll', scroll, true);
    setTimeout(() => list.current?.querySelector('button')?.focus(), 0);
    return () => { document.removeEventListener('pointerdown', close); document.removeEventListener('keydown', key); window.removeEventListener('resize', scroll); window.removeEventListener('scroll', scroll, true); };
  }, [open]);
  return (
    <>
      <button ref={btn} type="button" className={`icon-btn ${className}`} onClick={(e) => { e.preventDefault(); e.stopPropagation(); setOpen((v) => !v); setPos(null); }} aria-label={label} aria-haspopup="menu" aria-expanded={open}>
        <Icon name={icon} size={18} />
      </button>
      {open && createPortal(
        <div ref={list} className="oa-pop" role="menu" style={pos ? { left: pos.left, top: pos.top, maxHeight: pos.maxH } : { left: -9999, top: 0 }}>
          {items.filter(Boolean).map((it, i) => (it.header
            ? <span key={i} className="oa-pop__h">{it.header}</span>
            : (
              <button key={i} type="button" role="menuitem" className={it.danger ? 'is-danger' : ''} disabled={it.disabled} onClick={() => { setOpen(false); it.onClick(); }}>
                <Icon name={it.icon} size={16} style={it.color ? { color: it.color } : undefined} /> <span>{it.label}</span>
              </button>
            )))}
        </div>,
        document.body,
      )}
    </>
  );
}

/** Klasör oluştur / düzenle: ad, renk, kapak simgesi. */
export function FolderModal({ open, folder, onClose, onSubmit, canIcon = true }) {
  const { t } = useT();
  const [f, setF] = useState({ ad: '', renk: COVERS[0], kapak: 'folder' });
  useEffect(() => { if (open) setF({ ad: folder?.ad || '', renk: folder?.renk || COVERS[0], kapak: folder?.oa_kapak || 'folder' }); }, [open, folder]);
  return (
    <Modal open={open} onClose={onClose} title={folder ? t('oa.editFolder') : t('oa.newFolder')} size="sm">
      <form className="oa-form" onSubmit={(e) => { e.preventDefault(); if (f.ad.trim()) onSubmit({ ...f, ad: f.ad.trim().slice(0, 60) }); }}>
        <label className="ds-label" htmlFor="fd-ad">{t('oa.folderName')}</label>
        <input id="fd-ad" className="ds-input" value={f.ad} maxLength={60} onChange={(e) => setF({ ...f, ad: e.target.value })} placeholder={t('oa.folderPh')} autoFocus />
        <span className="ds-label">{t('oa.color')}</span>
        <div className="oa-covers" role="radiogroup" aria-label={t('oa.color')}>
          {COVERS.map((c) => (
            <button key={c} type="button" role="radio" aria-checked={f.renk === c} aria-label={c} className={`oa-cover ${f.renk === c ? 'is-on' : ''}`} style={{ '--c': c }} onClick={() => setF({ ...f, renk: c })}>
              {f.renk === c && <Icon name="check" size={15} strokeWidth={3} />}
            </button>
          ))}
        </div>
        {canIcon && (
          <>
            <span className="ds-label">{t('oa.folderIcon')}</span>
            <div className="oa-icons" role="radiogroup" aria-label={t('oa.folderIcon')}>
              {FOLDER_ICONS.map((ic) => (
                <button key={ic} type="button" role="radio" aria-checked={f.kapak === ic} aria-label={ic} className={`oa-iconpick ${f.kapak === ic ? 'is-on' : ''}`} style={{ '--c': f.renk }} onClick={() => setF({ ...f, kapak: ic })}>
                  <Icon name={ic} size={18} />
                </button>
              ))}
            </div>
          </>
        )}
        <div className="oa-form__actions">
          <button type="button" className="btn btn--ghost" onClick={onClose}>{t('common.cancel')}</button>
          <button type="submit" className="btn btn--primary" disabled={!f.ad.trim()}>{folder ? t('common.save') : t('common.create')}</button>
        </div>
      </form>
    </Modal>
  );
}

/** Izgara / liste görünüm anahtarı (tercih tarayıcıda saklanır). */
export function useViewPref(key = 'alan:gorunum') {
  const [v, setV] = useState(() => { try { return localStorage.getItem(key) === 'liste' ? 'liste' : 'izgara'; } catch { return 'izgara'; } });
  const set = (x) => { setV(x); try { localStorage.setItem(key, x); } catch { /* yoksay */ } };
  return [v, set];
}
export function ViewToggle({ value, onChange }) {
  const { t } = useT();
  return (
    <div className="oa-view" role="radiogroup" aria-label={t('oa.view')}>
      <button type="button" role="radio" aria-checked={value === 'izgara'} className={value === 'izgara' ? 'is-on' : ''} onClick={() => onChange('izgara')} aria-label={t('oa.viewGrid')} title={t('oa.viewGrid')}><Icon name="grid" size={17} /></button>
      <button type="button" role="radio" aria-checked={value === 'liste'} className={value === 'liste' ? 'is-on' : ''} onClick={() => onChange('liste')} aria-label={t('oa.viewList')} title={t('oa.viewList')}><Icon name="list" size={17} /></button>
    </div>
  );
}
export function SortSelect({ value, onChange, withSize = false }) {
  const { t } = useT();
  return (
    <label className="oa-sort">
      <Icon name="sortDesc" size={16} />
      <span className="sr-only">{t('oa.sort')}</span>
      <select value={value} onChange={(e) => onChange(e.target.value)} aria-label={t('oa.sort')}>
        <option value="son">{t('oa.sort.recent')}</option>
        <option value="ad">{t('oa.sort.name')}</option>
        <option value="yeni">{t('oa.sort.created')}</option>
        {withSize && <option value="boyut">{t('oa.sort.size')}</option>}
      </select>
    </label>
  );
}
export function sortItems(list, sort, nameKey = 'baslik') {
  const a = [...list];
  const name = (x) => String(x[nameKey] || '').toLocaleLowerCase('tr-TR');
  if (sort === 'ad') a.sort((x, y) => name(x).localeCompare(name(y), 'tr'));
  else if (sort === 'yeni') a.sort((x, y) => String(y.created_at).localeCompare(String(x.created_at)));
  else if (sort === 'boyut') a.sort((x, y) => (y.boyut || 0) - (x.boyut || 0));
  else a.sort((x, y) => String(y.son_acilis || y.updated_at || y.created_at).localeCompare(String(x.son_acilis || x.updated_at || x.created_at)));
  return a;
}

export function QuotaBar({ quota, compact = false }) {
  const { t } = useT();
  if (!quota) return null;
  const pct = Math.min(100, Math.round((quota.kullanilan / quota.kota) * 100));
  return (
    <div className={`oa-quota ${compact ? 'oa-quota--compact' : ''}`} title={t('oa.quotaTitle')}>
      <span className="oa-quota__txt"><Icon name="hardDrive" size={14} /> {t('oa.quotaUsed', { a: fmtBytes(quota.kullanilan), b: fmtBytes(quota.kota) })}</span>
      <span className="oa-quota__bar" role="progressbar" aria-valuenow={pct} aria-valuemin={0} aria-valuemax={100} aria-label={t('oa.quotaTitle')}>
        <i style={{ width: `${pct}%` }} className={pct > 85 ? 'is-full' : ''} />
      </span>
    </div>
  );
}

/** Klasör süzgeci (yatay kaydırılabilir çipler). */
export function FolderChips({ folders, value, onChange, onNew }) {
  const { t } = useT();
  return (
    <div className="oa-folders" role="tablist" aria-label={t('oa.folders')}>
      <button type="button" role="tab" aria-selected={!value} className={`oa-chip ${!value ? 'is-on' : ''}`} onClick={() => onChange('')}>{t('common.all')}</button>
      {folders.map((f) => (
        <button key={f.id} type="button" role="tab" aria-selected={value === f.id} className={`oa-chip ${value === f.id ? 'is-on' : ''}`} onClick={() => onChange(f.id)} style={{ '--c': f.renk }}>
          <Icon name={f.oa_kapak || 'folder'} size={14} className="oa-chip__ic" /> <span>{f.ad}</span>
        </button>
      ))}
      {onNew && <button type="button" className="oa-chip oa-chip--add" onClick={onNew}><Icon name="folderPlus" size={15} /> <span>{t('oa.newFolder')}</span></button>}
    </div>
  );
}

export function EmptyState({ art = 'notebook', title, text, action }) {
  return (
    <div className="ds-empty card oa-empty">
      <svg className="ds-empty__art" viewBox="0 0 200 130" aria-hidden="true">
        {art === 'notebook' && <><rect x="50" y="14" width="90" height="110" rx="10" fill="var(--brand)" opacity=".9" /><rect x="62" y="14" width="4" height="110" fill="#fff" opacity=".35" /><rect x="74" y="34" width="52" height="10" rx="5" fill="#fff" opacity=".85" /><path d="M120 100l44-52 12 10-44 52-16 6z" fill="var(--gold)" /></>}
        {art === 'doc' && <><rect x="56" y="10" width="88" height="114" rx="8" fill="var(--surface)" stroke="var(--border-strong)" strokeWidth="2" /><path d="M70 34h60M70 48h60M70 62h44M70 80h60M70 94h36" stroke="var(--brand)" strokeWidth="5" strokeLinecap="round" opacity=".75" /></>}
        {art === 'file' && <><path d="M40 40h40l10 12h70v62H40z" fill="var(--brand)" opacity=".85" /><path d="M40 58h120v56H40z" fill="var(--brand-2)" /><path d="M100 72v30M88 84l12-12 12 12" stroke="#fff" strokeWidth="5" fill="none" strokeLinecap="round" strokeLinejoin="round" /></>}
        {art === 'trash' && <><path d="M64 36h72l-6 84H70z" fill="var(--surface-3)" stroke="var(--border-strong)" strokeWidth="2" /><rect x="56" y="26" width="88" height="10" rx="5" fill="var(--faint)" /><path d="M86 54v48M100 54v48M114 54v48" stroke="var(--faint)" strokeWidth="4" strokeLinecap="round" /></>}
      </svg>
      <h3>{title}</h3>
      {text && <p>{text}</p>}
      {action}
    </div>
  );
}

/** Basit ilerleme listesi (dosya yükleme). */
export function UploadProgress({ jobs }) {
  const { t } = useT();
  if (!jobs.length) return null;
  return (
    <ul className="oa-uploads" aria-live="polite" aria-label={t('oa.uploads')}>
      {jobs.map((j) => (
        <li key={j.id} className={`oa-up ${j.error ? 'is-err' : j.done ? 'is-done' : ''}`}>
          <Icon name={j.error ? 'alert' : j.done ? 'check' : 'upload'} size={16} />
          <span className="oa-up__name" title={j.name}>{j.name}</span>
          <span className="oa-up__bar" role="progressbar" aria-valuenow={Math.round(j.p * 100)} aria-valuemin={0} aria-valuemax={100} aria-label={j.name}><i style={{ width: `${Math.round(j.p * 100)}%` }} /></span>
          <small>{j.error || (j.done ? t('oa.uploadDone') : `${Math.round(j.p * 100)}%`)}</small>
        </li>
      ))}
    </ul>
  );
}
