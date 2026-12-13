import { useEffect, useMemo, useRef, useState } from 'react';
import Icon from '../common/Icon';
import Modal from '../common/Modal';
import ConfirmDialog from '../common/ConfirmDialog';
import BrandLoader from '../common/BrandLoader';
import PromptModal from './PromptModal';
import { ActionMenu, EmptyState, FolderChips, UploadProgress, sortItems, useViewPref } from './AreaKit';
import { Toolbar } from './AreaPanels';
import {
  ACCEPT, MAX_FILE, TRASH_DAYS, cleanupPending, extOf, fmtBytes, isPinned, kindOf, moveFile, moveToTrash, renameFile, setPinned, signedUrl, uploadFile,
} from '../../lib/oa';
import { toast } from '../../utils/toast';
import { locale, useT } from '../../i18n';

const KIND_ICON = { pdf: 'file', word: 'fileText', slides: 'slides', sheet: 'sheet', text: 'alignLeft', image: 'image' };
const lower = (s) => String(s || '').toLocaleLowerCase('tr-TR');

/**
 * Dosyalarım: sürükle-bırak / çoklu yükleme (dosya başına ilerleme çubuğu), tür+boyut+içerik doğrulama, kota,
 * klasörler, PDF ve görsel ön izleme, indirme, sabitleme, çöp kutusu. Bağlantılar yalnızca sahibine, kısa süreli.
 */
export default function FilesPanel({ files, setFiles, folders, quota, refreshQuota, newFolder, v24, uploadReq }) {
  const { t } = useT();
  const [folder, setFolder] = useState('');
  const [q, setQ] = useState('');
  const [sort, setSort] = useState('son');
  const [view, setView] = useViewPref();
  const [over, setOver] = useState(false);
  const [jobs, setJobs] = useState([]);
  const [rename, setRename] = useState(null);
  const [del, setDel] = useState(null);
  const [preview, setPreview] = useState(null);
  const input = useRef(null);

  useEffect(() => { cleanupPending(); }, []);
  useEffect(() => { if (uploadReq) setTimeout(() => input.current?.click(), 60); }, [uploadReq]);

  const shown = useMemo(() => {
    const term = lower(q.trim());
    const l = (files || []).filter((f) => (!folder || f.klasor_id === folder) && (!term || lower(f.ad).includes(term)));
    const s = sortItems(l, sort, 'ad');
    return [...s.filter((x) => isPinned('dosya', x)), ...s.filter((x) => !isPinned('dosya', x))];
  }, [files, folder, q, sort]);

  const upload = async (list) => {
    const arr = [...list].slice(0, 20);
    if (!arr.length) return;
    const batch = arr.map((f, i) => ({ id: `${Date.now()}-${i}`, name: f.name, p: 0, file: f }));
    setJobs((j) => [...j.filter((x) => !x.done && !x.error), ...batch]);
    const upd = (id, patch) => setJobs((j) => j.map((x) => (x.id === id ? { ...x, ...patch } : x)));
    let ok = 0;
    for (const job of batch) {
      if (job.file.size > MAX_FILE) { upd(job.id, { error: t('oa.tooBig') }); continue; }
      try {
        const r = await uploadFile(job.file, { klasor: folder || null, onProgress: (p) => upd(job.id, { p }) });
        upd(job.id, { p: 1, done: true });
        setFiles((x) => [{ id: r.id, ad: r.ad, yol: r.yol, mime: r.mime, boyut: r.boyut, klasor_id: folder || null, created_at: new Date().toISOString(), tur: 'dosya' }, ...(x || [])]);
        ok++;
      } catch (e) { upd(job.id, { error: e.message }); }
    }
    if (ok) toast(t('oa.uploaded', { n: ok }));
    refreshQuota?.();
    setTimeout(() => setJobs((j) => j.filter((x) => !x.done)), 4000);
  };

  const open = async (f, download = false) => {
    try {
      const url = await signedUrl(f.yol, { download, name: f.ad });
      if (download) { const a = document.createElement('a'); a.href = url; a.rel = 'noopener'; document.body.appendChild(a); a.click(); a.remove(); }
      else window.open(url, '_blank', 'noopener,noreferrer');
    } catch (e) { toast(e.message, { type: 'error' }); }
  };
  const canPreview = (f) => ['pdf', 'image'].includes(kindOf(f.ad));
  const run = async (fn) => { try { await fn(); } catch (e) { toast(e.message, { type: 'error' }); } };
  const menu = (f) => [
    canPreview(f) && { icon: 'eye', label: t('oa.preview'), onClick: () => setPreview(f) },
    { icon: 'externalLink', label: t('oa.openNewTab'), onClick: () => open(f) },
    { icon: 'download', label: t('common.download'), onClick: () => open(f, true) },
    { icon: 'edit', label: t('common.rename'), onClick: () => setRename(f) },
    v24 && { icon: isPinned('dosya', f) ? 'pinOff' : 'pin', label: isPinned('dosya', f) ? t('oa.unpin') : t('oa.pin'), onClick: () => run(async () => { const on = !isPinned('dosya', f); await setPinned('dosya', f.id, on); setFiles((x) => x.map((y) => (y.id === f.id ? { ...y, oa_sabit: on } : y))); }) },
    folders.length > 0 && { header: t('oa.moveTo') },
    folders.length > 0 && f.klasor_id && { icon: 'hardDrive', label: t('oa.noFolder'), onClick: () => run(async () => { await moveFile(f.id, null); setFiles((x) => x.map((y) => (y.id === f.id ? { ...y, klasor_id: null } : y))); }) },
    ...folders.filter((x) => x.id !== f.klasor_id).map((x) => ({ icon: x.oa_kapak || 'folder', color: x.renk, label: x.ad, onClick: () => run(async () => { await moveFile(f.id, x.id); setFiles((l) => l.map((y) => (y.id === f.id ? { ...y, klasor_id: x.id } : y))); }) })),
    { icon: 'trash', label: v24 ? t('oa.toTrash') : t('common.delete'), danger: true, onClick: () => setDel(f) },
  ];
  const doRename = async (v) => {
    const f = rename; setRename(null);
    const ext = extOf(f.ad);
    const name = extOf(v) === ext ? v : `${v}.${ext}`;
    await run(async () => { await renameFile(f.id, name); setFiles((x) => x.map((y) => (y.id === f.id ? { ...y, ad: name } : y))); });
  };
  const doDelete = async () => {
    const f = del; setDel(null);
    await run(async () => {
      const r = await moveToTrash('dosya', f.id);
      setFiles((x) => x.filter((y) => y.id !== f.id));
      refreshQuota?.();
      toast(r === 'trash' ? t('oa.trashed', { n: TRASH_DAYS }) : t('oa.deleted'));
    });
  };

  const date = (iso) => new Date(iso).toLocaleDateString(locale(), { day: 'numeric', month: 'short', year: 'numeric' });
  const near = quota && quota.kullanilan / quota.kota > 0.85;
  const folderName = (id) => folders.find((x) => x.id === id)?.ad || '';

  return (
    <section
      className={`oa-sec oa-files ${over ? 'is-over' : ''}`}
      onDragOver={(e) => { if ([...(e.dataTransfer?.types || [])].includes('Files')) { e.preventDefault(); setOver(true); } }}
      onDragLeave={(e) => { if (!e.currentTarget.contains(e.relatedTarget)) setOver(false); }}
      onDrop={(e) => { if (e.dataTransfer?.files?.length) { e.preventDefault(); setOver(false); upload(e.dataTransfer.files); } }}
    >
      <Toolbar q={q} setQ={setQ} ph={t('oa.searchFiles')} sort={sort} setSort={setSort} view={view} setView={setView} withSize
        action={<button type="button" className="btn btn--primary" onClick={() => input.current?.click()} data-act="yukle"><Icon name="upload" size={17} /> <span>{t('common.upload')}</span></button>} />
      <input ref={input} type="file" multiple accept={ACCEPT} hidden onChange={(e) => { const fl = e.target.files; upload(fl); e.target.value = ''; }} />
      <FolderChips folders={folders} value={folder} onChange={setFolder} onNew={newFolder} />
      {near && <p className="notice notice--warn"><Icon name="alert" size={16} /> <span>{t('oa.quotaNear')}</span></p>}

      <button type="button" className="oa-drop" onClick={() => input.current?.click()}>
        <Icon name="fileUp" size={26} />
        <strong>{t('oa.dropTitle')}</strong>
        <small>{t('oa.dropText')}</small>
      </button>
      <UploadProgress jobs={jobs} />

      {files === null && [0, 1, 2].map((i) => <div key={i} className="sk" style={{ height: 58, margin: '8px 0' }} />)}
      {files && files.length === 0 && <EmptyState art="file" title={t('oa.noFiles')} text={t('oa.noFilesText')} />}
      {files && files.length > 0 && shown.length === 0 && <p className="muted oa-none">{t('oa.noMatch')}</p>}
      {files && shown.length > 0 && (view === 'liste' ? (
        <ul className="oa-rows">
          {shown.map((f) => {
            const kind = kindOf(f.ad);
            return (
              <li key={f.id} className="oa-row">
                <button type="button" className="oa-row__main" onClick={() => (canPreview(f) ? setPreview(f) : open(f))}>
                  <span className={`oa-row__ic oa-file__ic--${kind}`}><Icon name={KIND_ICON[kind] || 'file'} size={18} /></span>
                  <span className="oa-row__txt"><strong>{f.ad}</strong><small>{fmtBytes(f.boyut)} · {date(f.created_at)}{f.klasor_id && !folder ? ` · ${folderName(f.klasor_id)}` : ''}</small></span>
                  {isPinned('dosya', f) && <Icon name="pin" size={14} className="oa-pin" />}
                </button>
                <button type="button" className="icon-btn" onClick={() => open(f, true)} aria-label={t('common.download')} title={t('common.download')}><Icon name="download" size={17} /></button>
                <ActionMenu label={t('common.more')} items={menu(f)} />
              </li>
            );
          })}
        </ul>
      ) : (
        <div className="oa-fgrid">
          {shown.map((f) => {
            const kind = kindOf(f.ad);
            return (
              <article key={f.id} className="oa-fcard">
                <button type="button" className={`oa-fcard__thumb oa-file__ic--${kind}`} onClick={() => (canPreview(f) ? setPreview(f) : open(f))} aria-label={f.ad}>
                  <Icon name={KIND_ICON[kind] || 'file'} size={34} />
                  <span className="oa-fcard__ext">{extOf(f.ad).toUpperCase()}</span>
                  {isPinned('dosya', f) && <span className="oa-nb__pin"><Icon name="pin" size={13} /></span>}
                </button>
                <div className="oa-nb__meta">
                  <span className="oa-nb__txt"><strong title={f.ad}>{f.ad}</strong><small>{fmtBytes(f.boyut)} · {date(f.created_at)}</small></span>
                  <ActionMenu label={t('common.more')} items={menu(f)} />
                </div>
              </article>
            );
          })}
        </div>
      ))}
      <p className="muted oa-hint"><Icon name="shield" size={13} /> {t('oa.filesNote')}</p>

      <PreviewModal file={preview} onClose={() => setPreview(null)} onDownload={(f) => open(f, true)} />
      <PromptModal open={Boolean(rename)} title={t('common.rename')} label={t('oa.fileName')} initial={rename?.ad?.replace(/\.[^.]+$/, '') || ''} max={190} onSubmit={doRename} onClose={() => setRename(null)} />
      <ConfirmDialog open={Boolean(del)} danger title={v24 ? t('oa.trashQ') : t('oa.deleteFileQ')} message={v24 ? t('oa.trashText', { ad: del?.ad || '', n: TRASH_DAYS }) : t('oa.deleteFileText', { ad: del?.ad || '' })}
        confirmLabel={v24 ? t('oa.toTrash') : t('common.delete')} onConfirm={doDelete} onCancel={() => setDel(null)} />
    </section>
  );
}

/** Ön izleme: görsel doğrudan, PDF ilk sayfalar (pdf.js, tembel). */
function PreviewModal({ file, onClose, onDownload }) {
  const { t } = useT();
  const [state, setState] = useState({ loading: true });
  const pdfBox = useRef(null);
  useEffect(() => {
    if (!file) return undefined;
    let alive = true;
    setState({ loading: true });
    (async () => {
      try {
        const url = await signedUrl(file.yol, { name: file.ad });
        if (kindOf(file.ad) === 'image') { if (alive) setState({ img: url }); return; }
        const { openPdf, renderPdfPage } = await import('../../utils/pdfLoader');
        const doc = await openPdf(url);
        if (!alive) return;
        setState({ pdf: true, pages: doc.numPages });
        const w = Math.min(900, (pdfBox.current?.clientWidth || 600)) * Math.min(2, window.devicePixelRatio || 1);
        for (let i = 1; i <= Math.min(doc.numPages, 15) && alive; i++) {
          const c = await renderPdfPage(doc, i, Math.round(w));
          c.className = 'oa-prev__page';
          c.setAttribute('aria-label', `${t('nb.page')} ${i}`);
          pdfBox.current?.appendChild(c);
        }
      } catch (e) { if (alive) setState({ error: e.message || t('oa.previewError') }); }
    })();
    return () => { alive = false; if (pdfBox.current) pdfBox.current.innerHTML = ''; };
  }, [file]); // eslint-disable-line react-hooks/exhaustive-deps
  return (
    <Modal open={Boolean(file)} onClose={onClose} title={file?.ad || ''} size="lg">
      <div className="oa-prev">
        {state.loading && <div className="oa-prev__load"><BrandLoader size={72} /></div>}
        {state.error && <p className="notice notice--warn"><Icon name="alert" size={16} /> <span>{state.error}</span></p>}
        {state.img && <img src={state.img} alt={file?.ad} className="oa-prev__img" />}
        <div ref={pdfBox} className="oa-prev__pdf" hidden={!state.pdf} />
        {state.pdf && state.pages > 15 && <p className="muted">{t('oa.previewMore', { n: state.pages })}</p>}
        <div className="oa-form__actions"><button type="button" className="btn btn--primary" onClick={() => onDownload(file)}><Icon name="download" size={16} /> {t('common.download')}</button></div>
      </div>
    </Modal>
  );
}
