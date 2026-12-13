import { useEffect, useMemo, useRef, useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import Icon from '../common/Icon';
import Modal from '../common/Modal';
import ConfirmDialog from '../common/ConfirmDialog';
import PromptModal from './PromptModal';
import { ActionMenu, EmptyState, FolderChips, SortSelect, ViewToggle, sortItems, useViewPref } from './AreaKit';
import { drawPaper } from '../notebook/engine';
import {
  COVERS, PAPERS, PAPER_COLORS, TRASH_DAYS, createNotebook, duplicateDoc, duplicateNotebook, fmtBytes, isPinned, kindOf, listTrash,
  moveToTrash, permanentDelete, restoreFromTrash, setPinned, updateDoc, updateNotebook,
} from '../../lib/oa';
import { withBusy } from '../../utils/busy';
import { toast } from '../../utils/toast';
import { locale, useT } from '../../i18n';

const FILE_ICON = { pdf: 'file', word: 'fileText', slides: 'slides', sheet: 'sheet', text: 'alignLeft', image: 'image' };
const fmtDate = (iso) => (iso ? new Date(iso).toLocaleDateString(locale(), { day: 'numeric', month: 'short' }) : '');
const lower = (s) => String(s || '').toLocaleLowerCase('tr-TR');

/* ============================ Yeni defter ============================ */
function PaperPreview({ kagit, renk, kenar }) {
  const ref = useRef(null);
  useEffect(() => {
    const c = ref.current; if (!c) return;
    const k = 0.09; c.width = Math.round(1000 * k); c.height = Math.round(1414 * k);
    drawPaper(c.getContext('2d'), kagit, k * 1.6, { renk, kenar });
  }, [kagit, renk, kenar]);
  return <canvas ref={ref} className="oa-paper" aria-hidden="true" />;
}

export function NewNotebookModal({ open, onClose, folders, onCreated, v24, folderId = '' }) {
  const { t } = useT();
  const [f, setF] = useState({ baslik: '', kagit: 'cizgili', kapak_renk: COVERS[0], klasor_id: '', renk: 'beyaz', kenar: true });
  const [err, setErr] = useState('');
  useEffect(() => { if (open) { setF({ baslik: '', kagit: 'cizgili', kapak_renk: COVERS[0], klasor_id: folderId || '', renk: 'beyaz', kenar: true }); setErr(''); } }, [open, folderId]);
  const submit = async (e) => {
    e.preventDefault();
    if (!f.baslik.trim()) { setErr(t('oa.titleRequired')); return; }
    try {
      const nb = await withBusy(() => createNotebook({ ...f, klasor_id: f.klasor_id || null }), { label: t('busy.saving') });
      onCreated(nb);
    } catch (e2) { setErr(e2.message); }
  };
  return (
    <Modal open={open} onClose={onClose} title={t('oa.newNotebook')} size="md">
      <form className="oa-form" onSubmit={submit}>
        <label className="ds-label" htmlFor="nb-t">{t('oa.nbTitle')}</label>
        <input id="nb-t" className="ds-input" value={f.baslik} maxLength={80} onChange={(e) => setF({ ...f, baslik: e.target.value })} placeholder={t('oa.nbTitlePh')} autoFocus />
        <span className="ds-label">{t('oa.paper')}</span>
        <div className="oa-papers" role="radiogroup" aria-label={t('oa.paper')}>
          {PAPERS.map((p) => (
            <button key={p} type="button" role="radio" aria-checked={f.kagit === p} className={`oa-paperbtn ${f.kagit === p ? 'is-on' : ''}`} onClick={() => setF({ ...f, kagit: p })}>
              <PaperPreview kagit={p} renk={f.renk} kenar={f.kenar} />
              <span>{t(`oa.paper.${p}`)}</span>
            </button>
          ))}
        </div>
        {v24 && (
          <>
            <span className="ds-label">{t('oa.paperColor')}</span>
            <div className="nb-seg nb-seg--wrap" role="radiogroup" aria-label={t('oa.paperColor')}>
              {PAPER_COLORS.map((c) => <button key={c} type="button" role="radio" aria-checked={f.renk === c} className={f.renk === c ? 'is-on' : ''} onClick={() => setF({ ...f, renk: c })}><i className={`oa-swatch oa-swatch--${c}`} aria-hidden="true" /> {t(`oa.paperColor.${c}`)}</button>)}
            </div>
            <label className="oa-switch">
              <input type="checkbox" role="switch" checked={f.kenar} onChange={(e) => setF({ ...f, kenar: e.target.checked })} />
              <span>{t('oa.margin')}</span>
            </label>
          </>
        )}
        <span className="ds-label">{t('oa.cover')}</span>
        <div className="oa-covers" role="radiogroup" aria-label={t('oa.cover')}>
          {COVERS.map((c) => (
            <button key={c} type="button" role="radio" aria-checked={f.kapak_renk === c} aria-label={c} className={`oa-cover ${f.kapak_renk === c ? 'is-on' : ''}`} style={{ '--c': c }} onClick={() => setF({ ...f, kapak_renk: c })}>
              {f.kapak_renk === c && <Icon name="check" size={15} strokeWidth={3} />}
            </button>
          ))}
        </div>
        {folders.length > 0 && (
          <>
            <label className="ds-label" htmlFor="nb-f">{t('oa.folder')}</label>
            <select id="nb-f" className="ds-input" value={f.klasor_id} onChange={(e) => setF({ ...f, klasor_id: e.target.value })}>
              <option value="">{t('oa.noFolder')}</option>
              {folders.map((x) => <option key={x.id} value={x.id}>{x.ad}</option>)}
            </select>
          </>
        )}
        {err && <p className="field__error" role="alert">{err}</p>}
        <div className="oa-form__actions">
          <button type="button" className="btn btn--ghost" onClick={onClose}>{t('common.cancel')}</button>
          <button type="submit" className="btn btn--primary"><Icon name="plus" size={16} /> {t('common.create')}</button>
        </div>
      </form>
    </Modal>
  );
}

/* ============================ Ortak öğe eylemleri ============================ */
/** Defter / belge için menü + yeniden adlandırma + kapak rengi + çöp kutusu. */
function useItemActions(kind, props) {
  const { t } = useT();
  const navigate = useNavigate();
  const { v24, folders, setNotebooks, setDocs, refreshQuota } = props;
  const [rename, setRename] = useState(null);
  const [cover, setCover] = useState(null);
  const [del, setDel] = useState(null);
  const setList = kind === 'defter' ? setNotebooks : setDocs;
  const titleOf = (x) => x.baslik;
  const patch = async (x, p) => {
    if (kind === 'defter') await updateNotebook(x.id, p); else await updateDoc(x.id, p);
    setList((l) => l.map((y) => (y.id === x.id ? { ...y, ...p } : y)));
  };
  const run = async (fn) => { try { await fn(); } catch (e) { toast(e.message, { type: 'error' }); } };
  const openPath = (x) => (kind === 'defter' ? `/alan/defter/${x.id}` : `/alan/belge/${x.id}`);
  const menu = (x) => [
    { icon: 'bookText', label: t('common.open'), onClick: () => navigate(openPath(x)) },
    { icon: 'edit', label: t('common.rename'), onClick: () => setRename(x) },
    v24 && { icon: isPinned(kind, x) ? 'pinOff' : 'pin', label: isPinned(kind, x) ? t('oa.unpin') : t('oa.pin'), onClick: () => run(async () => { const on = !isPinned(kind, x); await setPinned(kind, x.id, on); setList((l) => l.map((y) => (y.id === x.id ? { ...y, [kind === 'belge' ? 'sabit' : 'oa_sabit']: on } : y))); }) },
    { icon: 'copy', label: t('oa.duplicate'), onClick: () => run(async () => {
      const copy = await withBusy(() => (kind === 'defter' ? duplicateNotebook(x, t('oa.copySuffix')) : duplicateDoc(x, t('oa.copySuffix'))), { label: t('busy.saving') });
      setList((l) => [copy, ...l]); toast(t('oa.duplicated'));
    }) },
    kind === 'defter' && { icon: 'palette', label: t('oa.cover'), onClick: () => setCover(x) },
    folders.length > 0 && { header: t('oa.moveTo') },
    folders.length > 0 && x.klasor_id && { icon: 'folder', label: t('oa.noFolder'), onClick: () => run(() => patch(x, { klasor_id: null })) },
    ...folders.filter((f) => f.id !== x.klasor_id).map((f) => ({ icon: f.oa_kapak || 'folder', color: f.renk, label: f.ad, onClick: () => run(() => patch(x, { klasor_id: f.id })) })),
    { icon: 'trash', label: v24 ? t('oa.toTrash') : t('common.delete'), danger: true, onClick: () => setDel(x) },
  ];
  const doDelete = async () => {
    const x = del; setDel(null);
    await run(async () => {
      const r = await withBusy(() => moveToTrash(kind, x.id), { label: t('busy.saving') });
      setList((l) => l.filter((y) => y.id !== x.id));
      refreshQuota?.();
      toast(r === 'trash' ? t('oa.trashed', { n: TRASH_DAYS }) : t('oa.deleted'));
    });
  };
  const dialogs = (
    <>
      <PromptModal open={Boolean(rename)} title={t('common.rename')} label={kind === 'defter' ? t('oa.nbTitle') : t('doc.title')} initial={rename ? titleOf(rename) : ''} max={kind === 'defter' ? 80 : 120}
        onSubmit={(v) => { const x = rename; setRename(null); run(() => patch(x, { baslik: v })); }} onClose={() => setRename(null)} />
      <Modal open={Boolean(cover)} onClose={() => setCover(null)} title={t('oa.cover')} size="sm">
        <div className="oa-covers oa-covers--modal" role="radiogroup" aria-label={t('oa.cover')}>
          {COVERS.map((c) => (
            <button key={c} type="button" role="radio" aria-checked={cover?.kapak_renk === c} aria-label={c} className={`oa-cover ${cover?.kapak_renk === c ? 'is-on' : ''}`} style={{ '--c': c }} onClick={() => { const x = cover; setCover(null); run(() => patch(x, { kapak_renk: c })); }}>
              {cover?.kapak_renk === c && <Icon name="check" size={15} strokeWidth={3} />}
            </button>
          ))}
        </div>
      </Modal>
      <ConfirmDialog open={Boolean(del)} danger title={v24 ? t('oa.trashQ') : t('oa.deleteQ')} message={v24 ? t('oa.trashText', { ad: del ? titleOf(del) : '', n: TRASH_DAYS }) : t('oa.deleteText', { ad: del ? titleOf(del) : '' })}
        confirmLabel={v24 ? t('oa.toTrash') : t('common.delete')} onConfirm={doDelete} onCancel={() => setDel(null)} />
    </>
  );
  return { menu, dialogs, openPath };
}

/* ============================ Kartlar ============================ */
function NotebookCard({ n, view, menu, t }) {
  const pinned = isPinned('defter', n);
  if (view === 'liste') {
    return (
      <li className="oa-row">
        <Link to={`/alan/defter/${n.id}`} className="oa-row__main">
          <span className="oa-row__ic" style={{ '--c': n.kapak_renk }}><Icon name="notebook" size={18} /></span>
          <span className="oa-row__txt"><strong>{n.baslik}</strong><small>{t('oa.pagesCount', { n: n.sayfa_sayisi })} · {fmtDate(n.updated_at)}</small></span>
          {pinned && <Icon name="pin" size={14} className="oa-pin" />}
        </Link>
        <ActionMenu label={t('common.more')} items={menu(n)} />
      </li>
    );
  }
  return (
    <article className="oa-nb" style={{ '--c': n.kapak_renk }}>
      <Link to={`/alan/defter/${n.id}`} className="oa-nb__cover" aria-label={n.baslik}>
        <span className="oa-nb__spine" aria-hidden="true" />
        {pinned && <span className="oa-nb__pin" aria-label={t('oa.pinned')}><Icon name="pin" size={13} /></span>}
        <span className="oa-nb__label">{n.baslik}</span>
        <span className="oa-nb__paper"><Icon name={n.kagit === 'bos' ? 'fileBlank' : 'notebook'} size={14} /> {t(`oa.paper.${n.kagit}`)}</span>
      </Link>
      <div className="oa-nb__meta">
        <span className="oa-nb__txt"><strong title={n.baslik}>{n.baslik}</strong><small>{t('oa.pagesCount', { n: n.sayfa_sayisi })} · {fmtDate(n.updated_at)}</small></span>
        <ActionMenu label={t('common.more')} items={menu(n)} />
      </div>
    </article>
  );
}

function DocCard({ d, view, menu, t }) {
  const pinned = isPinned('belge', d);
  if (view === 'liste') {
    return (
      <li className="oa-row">
        <Link to={`/alan/belge/${d.id}`} className="oa-row__main">
          <span className="oa-row__ic oa-row__ic--doc"><Icon name="fileText" size={18} /></span>
          <span className="oa-row__txt"><strong>{d.baslik}</strong><small>{t('doc.words', { n: d.kelime })} · {fmtDate(d.updated_at)}</small></span>
          {pinned && <Icon name="pin" size={14} className="oa-pin" />}
        </Link>
        <ActionMenu label={t('common.more')} items={menu(d)} />
      </li>
    );
  }
  return (
    <article className="oa-doc">
      <Link to={`/alan/belge/${d.id}`} className="oa-doc__sheet" aria-label={d.baslik}>
        {pinned && <span className="oa-nb__pin" aria-label={t('oa.pinned')}><Icon name="pin" size={13} /></span>}
        <span className="oa-doc__title">{d.baslik}</span>
        <span className="oa-doc__lines" aria-hidden="true"><i /><i /><i /><i /><i /></span>
      </Link>
      <div className="oa-nb__meta">
        <span className="oa-nb__txt"><strong title={d.baslik}>{d.baslik}</strong><small>{t('doc.words', { n: d.kelime })} · {fmtDate(d.updated_at)}</small></span>
        <ActionMenu label={t('common.more')} items={menu(d)} />
      </div>
    </article>
  );
}

function ListOrGrid({ view, children }) {
  return view === 'liste' ? <ul className="oa-rows">{children}</ul> : <div className="oa-grid">{children}</div>;
}

/* ============================ Defterler ============================ */
export function NotebooksPanel(props) {
  const { t } = useT();
  const { notebooks, folders, onNew, newFolder } = props;
  const [q, setQ] = useState('');
  const [folder, setFolder] = useState('');
  const [sort, setSort] = useState('son');
  const [view, setView] = useViewPref();
  const act = useItemActions('defter', props);
  const shown = useMemo(() => {
    const term = lower(q.trim());
    const l = (notebooks || []).filter((n) => (!folder || n.klasor_id === folder) && (!term || lower(n.baslik).includes(term)));
    const s = sortItems(l, sort);
    return [...s.filter((x) => isPinned('defter', x)), ...s.filter((x) => !isPinned('defter', x))];
  }, [notebooks, q, folder, sort]);
  return (
    <section className="oa-sec">
      <Toolbar q={q} setQ={setQ} ph={t('oa.searchNb')} sort={sort} setSort={setSort} view={view} setView={setView}
        action={<button type="button" className="btn btn--primary" onClick={onNew} data-act="defter"><Icon name="plus" size={17} /> <span>{t('oa.newNotebook')}</span></button>} />
      <FolderChips folders={folders} value={folder} onChange={setFolder} onNew={newFolder} />
      {notebooks === null && <div className="oa-grid">{[0, 1, 2, 3].map((i) => <div key={i} className="sk" style={{ height: 230, borderRadius: 16 }} />)}</div>}
      {notebooks && notebooks.length === 0 && (
        <EmptyState art="notebook" title={t('oa.emptyTitle')} text={t('oa.emptyText')} action={<button type="button" className="btn btn--primary" onClick={onNew}><Icon name="plus" size={16} /> {t('oa.newNotebook')}</button>} />
      )}
      {notebooks && notebooks.length > 0 && (shown.length
        ? <ListOrGrid view={view}>{shown.map((n) => <NotebookCard key={n.id} n={n} view={view} menu={act.menu} t={t} />)}</ListOrGrid>
        : <p className="muted oa-none">{t('oa.noMatch')}</p>)}
      {act.dialogs}
    </section>
  );
}

/* ============================ Belgeler ============================ */
export function DocsPanel(props) {
  const { t } = useT();
  const { docs, folders, onNew, newFolder } = props;
  const [q, setQ] = useState('');
  const [folder, setFolder] = useState('');
  const [sort, setSort] = useState('son');
  const [view, setView] = useViewPref();
  const act = useItemActions('belge', props);
  const shown = useMemo(() => {
    const term = lower(q.trim());
    const l = (docs || []).filter((d) => (!folder || d.klasor_id === folder) && (!term || lower(d.baslik).includes(term)));
    const s = sortItems(l, sort);
    return [...s.filter((x) => isPinned('belge', x)), ...s.filter((x) => !isPinned('belge', x))];
  }, [docs, q, folder, sort]);
  return (
    <section className="oa-sec">
      <Toolbar q={q} setQ={setQ} ph={t('doc.search')} sort={sort} setSort={setSort} view={view} setView={setView}
        action={<button type="button" className="btn btn--primary" onClick={() => onNew(folder || null)} data-act="belge"><Icon name="plus" size={17} /> <span>{t('doc.new')}</span></button>} />
      <FolderChips folders={folders} value={folder} onChange={setFolder} onNew={newFolder} />
      {docs === null && <div className="oa-grid">{[0, 1, 2].map((i) => <div key={i} className="sk" style={{ height: 230, borderRadius: 16 }} />)}</div>}
      {docs && docs.length === 0 && (
        <EmptyState art="doc" title={t('doc.emptyTitle')} text={t('doc.emptyText')} action={<button type="button" className="btn btn--primary" onClick={() => onNew()}><Icon name="plus" size={16} /> {t('doc.new')}</button>} />
      )}
      {docs && docs.length > 0 && (shown.length
        ? <ListOrGrid view={view}>{shown.map((d) => <DocCard key={d.id} d={d} view={view} menu={act.menu} t={t} />)}</ListOrGrid>
        : <p className="muted oa-none">{t('oa.noMatch')}</p>)}
      {act.dialogs}
    </section>
  );
}

function Toolbar({ q, setQ, ph, sort, setSort, view, setView, action, withSize }) {
  return (
    <div className="oa-toolbar">
      <label className="oa-search">
        <Icon name="search" size={17} />
        <input type="search" value={q} onChange={(e) => setQ(e.target.value)} placeholder={ph} aria-label={ph} />
      </label>
      <div className="oa-toolbar__actions">
        <SortSelect value={sort} onChange={setSort} withSize={withSize} />
        <ViewToggle value={view} onChange={setView} />
        {action}
      </div>
    </div>
  );
}
export { Toolbar };

/* ============================ Özet (ana sayfa) ============================ */
export function Overview(props) {
  const { t } = useT();
  const { notebooks, docs, files, folders, quick, editFolder, deleteFolder, v24 } = props;
  const [q, setQ] = useState('');
  const [openFolder, setOpenFolder] = useState(null);
  const nbAct = useItemActions('defter', props);
  const docAct = useItemActions('belge', props);
  const loading = notebooks === null || docs === null || files === null;
  const all = useMemo(() => [
    ...(notebooks || []).map((x) => ({ kind: 'defter', id: x.id, ad: x.baslik, at: x.son_acilis || x.updated_at, opened: x.son_acilis, x, folder: x.klasor_id, pinned: isPinned('defter', x) })),
    ...(docs || []).map((x) => ({ kind: 'belge', id: x.id, ad: x.baslik, at: x.son_acilis || x.updated_at, opened: x.son_acilis, x, folder: x.klasor_id, pinned: isPinned('belge', x) })),
    ...(files || []).map((x) => ({ kind: 'dosya', id: x.id, ad: x.ad, at: x.created_at, x, folder: x.klasor_id, pinned: isPinned('dosya', x) })),
  ], [notebooks, docs, files]);
  const recent = useMemo(() => all.filter((i) => i.kind !== 'dosya' && i.opened).sort((a, b) => b.opened.localeCompare(a.opened)).slice(0, 6), [all]);
  const pinned = useMemo(() => all.filter((i) => i.pinned).slice(0, 12), [all]);
  const results = useMemo(() => { const term = lower(q.trim()); return term ? all.filter((i) => lower(i.ad).includes(term)).slice(0, 30) : null; }, [all, q]);
  const counts = (fid) => all.filter((i) => i.folder === fid).length;
  const folderItems = openFolder ? all.filter((i) => i.folder === openFolder.id) : null;
  const empty = !loading && all.length === 0;

  return (
    <section className="oa-sec oa-home">
      <div className="oa-quick" role="group" aria-label={t('oa.quick')}>
        <button type="button" data-act="defter" onClick={quick.notebook}><span className="oa-quick__ic oa-quick__ic--nb"><Icon name="notebook" size={22} /></span><span><strong>{t('oa.newNotebook')}</strong><small>{t('oa.quick.nb')}</small></span></button>
        <button type="button" data-act="belge" onClick={quick.doc} disabled={!v24}><span className="oa-quick__ic oa-quick__ic--doc"><Icon name="fileText" size={22} /></span><span><strong>{t('doc.new')}</strong><small>{t('oa.quick.doc')}</small></span></button>
        <button type="button" data-act="yukle" onClick={quick.upload}><span className="oa-quick__ic oa-quick__ic--up"><Icon name="upload" size={22} /></span><span><strong>{t('oa.uploadFile')}</strong><small>{t('oa.quick.up')}</small></span></button>
        <button type="button" data-act="klasor" onClick={quick.folder}><span className="oa-quick__ic oa-quick__ic--fd"><Icon name="folderPlus" size={22} /></span><span><strong>{t('oa.newFolder')}</strong><small>{t('oa.quick.fd')}</small></span></button>
      </div>

      <label className="oa-search oa-search--big">
        <Icon name="search" size={18} />
        <input type="search" value={q} onChange={(e) => setQ(e.target.value)} placeholder={t('oa.searchAll')} aria-label={t('oa.searchAll')} />
      </label>

      {loading && <div className="oa-grid">{[0, 1, 2, 3].map((i) => <div key={i} className="sk" style={{ height: 120, borderRadius: 16 }} />)}</div>}

      {results && (
        <>
          <h2 className="oa-h"><Icon name="search" size={17} /> {t('oa.results')} <small>{results.length}</small></h2>
          {results.length ? <ul className="oa-rows">{results.map((i) => <MiniRow key={`${i.kind}${i.id}`} i={i} t={t} />)}</ul> : <p className="muted oa-none">{t('oa.noMatch')}</p>}
        </>
      )}

      {!results && empty && (
        <EmptyState art="notebook" title={t('oa.homeEmptyTitle')} text={t('oa.homeEmptyText')} action={<button type="button" className="btn btn--primary" onClick={quick.notebook}><Icon name="plus" size={16} /> {t('oa.newNotebook')}</button>} />
      )}

      {!results && !loading && pinned.length > 0 && (
        <>
          <h2 className="oa-h"><Icon name="pin" size={17} /> {t('oa.pinnedTitle')}</h2>
          <div className="oa-tiles">{pinned.map((i) => <Tile key={`${i.kind}${i.id}`} i={i} t={t} />)}</div>
        </>
      )}

      {!results && !loading && recent.length > 0 && (
        <>
          <h2 className="oa-h"><Icon name="history" size={17} /> {t('oa.recent')}</h2>
          <div className="oa-tiles">{recent.map((i) => <Tile key={`${i.kind}${i.id}`} i={i} t={t} />)}</div>
        </>
      )}

      {!results && !loading && (
        <>
          <h2 className="oa-h"><Icon name="folder" size={17} /> {t('oa.folders')} <small>{folders.length}</small></h2>
          {folders.length === 0 ? (
            <p className="muted oa-none">{t('oa.noFolders')}</p>
          ) : (
            <div className="oa-folds">
              {folders.map((f) => (
                <div key={f.id} className={`oa-foldcard ${openFolder?.id === f.id ? 'is-on' : ''}`} style={{ '--c': f.renk }}>
                  <button type="button" className="oa-foldcard__main" onClick={() => setOpenFolder(openFolder?.id === f.id ? null : f)} aria-expanded={openFolder?.id === f.id}>
                    <span className="oa-foldcard__ic"><Icon name={f.oa_kapak || 'folder'} size={20} /></span>
                    <span className="oa-foldcard__txt"><strong>{f.ad}</strong><small>{t('oa.itemsCount', { n: counts(f.id) })}</small></span>
                  </button>
                  <ActionMenu label={t('common.more')} items={[
                    { icon: 'edit', label: t('oa.editFolder'), onClick: () => editFolder(f) },
                    { icon: 'trash', label: t('oa.deleteFolder'), danger: true, onClick: () => deleteFolder(f) },
                  ]} />
                </div>
              ))}
            </div>
          )}
          {openFolder && (
            <div className="oa-foldview card">
              <div className="oa-foldview__head"><Icon name={openFolder.oa_kapak || 'folder'} size={18} style={{ color: openFolder.renk }} /> <strong>{openFolder.ad}</strong>
                <button type="button" className="icon-btn" onClick={() => setOpenFolder(null)} aria-label={t('common.close')}><Icon name="x" size={17} /></button></div>
              {folderItems.length ? <ul className="oa-rows">{folderItems.map((i) => <MiniRow key={`${i.kind}${i.id}`} i={i} t={t} />)}</ul> : <p className="muted oa-none">{t('oa.folderEmpty')}</p>}
            </div>
          )}
        </>
      )}

      {!loading && v24 && (
        <Link to="/alan/cop" className="oa-trashlink"><Icon name="trash" size={16} /> {t('oa.trash')} <small>{t('oa.trashHint', { n: TRASH_DAYS })}</small></Link>
      )}
      {nbAct.dialogs}{docAct.dialogs}
    </section>
  );
}

const pathOf = (i) => (i.kind === 'defter' ? `/alan/defter/${i.id}` : i.kind === 'belge' ? `/alan/belge/${i.id}` : '/alan/dosyalar');
const iconOf = (i) => (i.kind === 'defter' ? 'notebook' : i.kind === 'belge' ? 'fileText' : FILE_ICON[kindOf(i.ad)] || 'file');
function Tile({ i, t }) {
  return (
    <Link to={pathOf(i)} className={`oa-tile oa-tile--${i.kind}`} style={i.kind === 'defter' ? { '--c': i.x.kapak_renk } : undefined}>
      <span className="oa-tile__ic"><Icon name={iconOf(i)} size={18} /></span>
      <span className="oa-tile__txt"><strong title={i.ad}>{i.ad}</strong><small>{t(`oa.kind.${i.kind}`)} · {fmtDate(i.at)}</small></span>
    </Link>
  );
}
function MiniRow({ i, t }) {
  return (
    <li className="oa-row">
      <Link to={pathOf(i)} className="oa-row__main">
        <span className={`oa-row__ic oa-row__ic--${i.kind}`} style={i.kind === 'defter' ? { '--c': i.x.kapak_renk } : undefined}><Icon name={iconOf(i)} size={18} /></span>
        <span className="oa-row__txt"><strong>{i.ad}</strong><small>{t(`oa.kind.${i.kind}`)} · {fmtDate(i.at)}{i.kind === 'dosya' ? ` · ${fmtBytes(i.x.boyut)}` : ''}</small></span>
        {i.pinned && <Icon name="pin" size={14} className="oa-pin" />}
      </Link>
    </li>
  );
}

/* ============================ Çöp kutusu ============================ */
export function TrashPanel({ reload, refreshQuota }) {
  const { t } = useT();
  const [items, setItems] = useState(null);
  const [del, setDel] = useState(null);
  const [emptyAsk, setEmptyAsk] = useState(false);
  const load = () => listTrash().then(setItems).catch((e) => { toast(e.message, { type: 'error' }); setItems([]); });
  useEffect(() => { load(); }, []);
  const daysLeft = (at) => Math.max(0, TRASH_DAYS - Math.floor((Date.now() - new Date(at).getTime()) / 864e5));
  const restore = async (it) => {
    try { await restoreFromTrash(it.kind, it.id); setItems((l) => l.filter((x) => x !== it)); reload(); toast(t('oa.restored')); } catch (e) { toast(e.message, { type: 'error' }); }
  };
  const remove = async (list) => {
    try {
      await withBusy(async () => { for (const it of list) await permanentDelete(it.kind, it.id); }, { label: t('busy.saving') });
      setItems((l) => l.filter((x) => !list.includes(x))); refreshQuota(); toast(t('oa.deleted'));
    } catch (e) { toast(e.message, { type: 'error' }); load(); }
  };
  return (
    <section className="oa-sec">
      <div className="oa-toolbar">
        <Link to="/alan" className="btn btn--ghost"><Icon name="arrowLeft" size={16} /> {t('oa.tab.home')}</Link>
        <h2 className="oa-h oa-h--inline"><Icon name="trash" size={18} /> {t('oa.trash')}</h2>
        {items?.length > 0 && <button type="button" className="btn btn--outline nb-danger" onClick={() => setEmptyAsk(true)}><Icon name="trash" size={16} /> {t('oa.emptyTrash')}</button>}
      </div>
      <p className="muted oa-hint"><Icon name="info" size={13} /> {t('oa.trashInfo', { n: TRASH_DAYS })}</p>
      {items === null && [0, 1, 2].map((i) => <div key={i} className="sk" style={{ height: 58, margin: '8px 0' }} />)}
      {items && items.length === 0 && <EmptyState art="trash" title={t('oa.trashEmpty')} text={t('oa.trashEmptyText')} />}
      {items && items.length > 0 && (
        <ul className="oa-rows">
          {items.map((it) => (
            <li key={`${it.kind}${it.id}`} className="oa-row">
              <span className="oa-row__main">
                <span className={`oa-row__ic oa-row__ic--${it.kind}`} style={it.renk ? { '--c': it.renk } : undefined}><Icon name={it.kind === 'defter' ? 'notebook' : it.kind === 'belge' ? 'fileText' : 'file'} size={18} /></span>
                <span className="oa-row__txt"><strong>{it.ad}</strong><small>{t(`oa.kind.${it.kind}`)} · {t('oa.daysLeft', { n: daysLeft(it.at) })}</small></span>
              </span>
              <button type="button" className="btn btn--outline btn--sm" onClick={() => restore(it)}><Icon name="restore" size={15} /> <span>{t('oa.restore')}</span></button>
              <button type="button" className="icon-btn nb-danger" onClick={() => setDel(it)} aria-label={t('oa.deleteForever')} title={t('oa.deleteForever')}><Icon name="trash" size={17} /></button>
            </li>
          ))}
        </ul>
      )}
      <ConfirmDialog open={Boolean(del)} danger title={t('oa.deleteForeverQ')} message={t('oa.deleteForeverText', { ad: del?.ad || '' })} confirmLabel={t('oa.deleteForever')} onConfirm={() => { const x = del; setDel(null); remove([x]); }} onCancel={() => setDel(null)} />
      <ConfirmDialog open={emptyAsk} danger title={t('oa.emptyTrashQ')} message={t('oa.emptyTrashText')} confirmLabel={t('oa.emptyTrash')} onConfirm={() => { setEmptyAsk(false); remove(items); }} onCancel={() => setEmptyAsk(false)} />
    </section>
  );
}

