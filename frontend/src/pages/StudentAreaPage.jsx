import { useCallback, useEffect, useMemo, useState } from 'react';
import { Navigate, NavLink, useNavigate, useParams } from 'react-router-dom';
import Icon from '../components/common/Icon';
import NotReady from '../components/common/NotReady';
import ConfirmDialog from '../components/common/ConfirmDialog';
import { FolderModal, QuotaBar } from '../components/oa/AreaKit';
import { DocsPanel, NotebooksPanel, Overview, TrashPanel, NewNotebookModal } from '../components/oa/AreaPanels';
import FilesPanel from '../components/oa/FilesPanel';
import {
  createDoc, createFolder, deleteFolder, listDocs, listFiles, listFolders, listNotebooks, oaReady, oaV24, purgeOldTrash, updateFolder, usage,
} from '../lib/oa';
import { withBusy } from '../utils/busy';
import { toast } from '../utils/toast';
import { useT } from '../i18n';

const TABS = ['defterler', 'belgeler', 'dosyalar'];

/**
 * Öğrenci Alanım — tamamen özel (yalnızca sahibi görür).
 * /alan: özet (hızlı eylemler, son açılanlar, sabitlenenler, klasörler) · /alan/defterler · /alan/belgeler · /alan/dosyalar · /alan/cop
 * Ders programı kaldırıldı: /alan/program → /alan
 */
export default function StudentAreaPage() {
  const { sekme = '' } = useParams();
  const { t } = useT();
  const navigate = useNavigate();
  const [ready, setReady] = useState(null);
  const [v24, setV24] = useState(false);
  const [quota, setQuota] = useState(null);
  const [folders, setFolders] = useState([]);
  const [notebooks, setNotebooks] = useState(null);
  const [docs, setDocs] = useState(null);
  const [files, setFiles] = useState(null);
  const [folderEdit, setFolderEdit] = useState(null); // {} yeni | klasör
  const [folderDel, setFolderDel] = useState(null);
  const [newNb, setNewNb] = useState(false);
  const [uploadReq, setUploadReq] = useState(0);

  const refreshQuota = useCallback(() => usage().then(setQuota), []);
  const loadAll = useCallback(async () => {
    try {
      const [f, n, d, fl] = await Promise.all([listFolders(), listNotebooks(), listDocs(), listFiles()]);
      setFolders(f); setNotebooks(n); setDocs(d); setFiles(fl);
    } catch (e) { toast(e.message, { type: 'error' }); setNotebooks((x) => x || []); setDocs((x) => x || []); setFiles((x) => x || []); }
  }, []);

  useEffect(() => {
    oaReady().then(async (r) => {
      setReady(r);
      if (!r) return;
      const has24 = await oaV24();
      setV24(has24);
      await loadAll();
      refreshQuota();
      if (has24) purgeOldTrash().then((n) => { if (n) { loadAll(); refreshQuota(); } });
    });
  }, [loadAll, refreshQuota]);
  useEffect(() => { document.title = `${t('nav.studentArea')} · FSMVÜ Sosyal Ağ`; }, [t]);

  const newDoc = async (klasor_id = null) => {
    if (!v24) { toast(t('oa.needsUpdate'), { type: 'error' }); return; }
    try {
      const d = await withBusy(() => createDoc({ baslik: t('doc.untitled'), klasor_id }), { label: t('busy.saving') });
      navigate(`/alan/belge/${d.id}`);
    } catch (e) { toast(e.message, { type: 'error' }); }
  };
  const quick = {
    notebook: () => setNewNb(true),
    doc: () => newDoc(),
    upload: () => { navigate('/alan/dosyalar'); setUploadReq((x) => x + 1); },
    folder: () => setFolderEdit({}),
  };
  const saveFolder = async (f) => {
    const target = folderEdit; setFolderEdit(null);
    try {
      if (target?.id) { await updateFolder(target.id, { ad: f.ad, renk: f.renk, kapak: f.kapak }); setFolders((x) => x.map((y) => (y.id === target.id ? { ...y, ad: f.ad, renk: f.renk, oa_kapak: f.kapak } : y))); }
      else { const nf = await createFolder({ ad: f.ad, renk: f.renk, kapak: f.kapak }); setFolders((x) => [...x, nf]); toast(t('oa.folderCreated')); }
    } catch (e) { toast(e.message, { type: 'error' }); }
  };
  const removeFolder = async () => {
    const f = folderDel; setFolderDel(null);
    try { await deleteFolder(f.id); setFolders((x) => x.filter((y) => y.id !== f.id)); await loadAll(); toast(t('oa.folderDeleted')); } catch (e) { toast(e.message, { type: 'error' }); }
  };

  const shared = useMemo(() => ({
    v24, folders, notebooks, docs, files, setNotebooks, setDocs, setFiles, reload: loadAll, refreshQuota, quota,
    newFolder: () => setFolderEdit({}), editFolder: (f) => setFolderEdit(f), deleteFolder: (f) => setFolderDel(f), quick,
  }), [v24, folders, notebooks, docs, files, loadAll, refreshQuota, quota]); // eslint-disable-line react-hooks/exhaustive-deps

  if (sekme === 'program') return <Navigate to="/alan" replace />;
  if (sekme && ![...TABS, 'cop'].includes(sekme)) return <Navigate to="/alan" replace />;

  return (
    <div className="page oa">
      <header className="ph oa-ph">
        <svg className="ph__art" viewBox="0 0 220 150" aria-hidden="true">
          <g fill="none" stroke="#fff" strokeWidth="2.4" strokeLinecap="round" strokeLinejoin="round" opacity=".5">
            <rect x="40" y="20" width="96" height="122" rx="10" />
            <path d="M58 20v122M74 48h46M74 66h46M74 84h30" />
            <path d="M150 112l42-70 14 8-42 70-18 10z" />
            <path d="M186 52l14 8" />
          </g>
        </svg>
        <div className="oa-ph__txt">
          <span className="ph__eyebrow"><Icon name="lock" size={13} /> {t('oa.private')}</span>
          <h1>{t('nav.studentArea')}</h1>
          <p>{t('oa.subtitle')}</p>
        </div>
        {quota && <QuotaBar quota={quota} />}
      </header>

      <nav className="oa-tabs" aria-label={t('nav.studentArea')}>
        <NavLink to="/alan" end className={({ isActive }) => `oa-tab ${isActive ? 'is-on' : ''}`}><Icon name="home" size={16} /> <span>{t('oa.tab.home')}</span></NavLink>
        <NavLink to="/alan/defterler" className={({ isActive }) => `oa-tab ${isActive ? 'is-on' : ''}`}><Icon name="notebook" size={16} /> <span>{t('oa.tab.notebooks')}</span></NavLink>
        <NavLink to="/alan/belgeler" className={({ isActive }) => `oa-tab ${isActive ? 'is-on' : ''}`}><Icon name="fileText" size={16} /> <span>{t('oa.tab.docs')}</span></NavLink>
        <NavLink to="/alan/dosyalar" className={({ isActive }) => `oa-tab ${isActive ? 'is-on' : ''}`}><Icon name="folder" size={16} /> <span>{t('oa.tab.files')}</span></NavLink>
      </nav>

      {ready === null && <div className="oa-skel">{[0, 1, 2, 3].map((i) => <div key={i} className="sk" style={{ height: 160 }} />)}</div>}
      {ready === false && <NotReady file="ek-22" icon="notebook" />}
      {ready && !sekme && <Overview {...shared} />}
      {ready && sekme === 'defterler' && <NotebooksPanel {...shared} onNew={() => setNewNb(true)} />}
      {ready && sekme === 'belgeler' && (v24 ? <DocsPanel {...shared} onNew={newDoc} /> : <NotReady file="ek-24" icon="fileText" />)}
      {ready && sekme === 'dosyalar' && <FilesPanel {...shared} uploadReq={uploadReq} />}
      {ready && sekme === 'cop' && (v24 ? <TrashPanel {...shared} /> : <NotReady file="ek-24" icon="trash" />)}

      <NewNotebookModal open={newNb} folders={folders} v24={v24} onClose={() => setNewNb(false)} onCreated={(nb) => { setNewNb(false); navigate(`/alan/defter/${nb.id}`); }} />
      <FolderModal open={Boolean(folderEdit)} folder={folderEdit?.id ? folderEdit : null} canIcon={v24} onClose={() => setFolderEdit(null)} onSubmit={saveFolder} />
      <ConfirmDialog open={Boolean(folderDel)} danger title={t('oa.deleteFolderQ')} message={t('oa.deleteFolderText')} confirmLabel={t('common.delete')} onConfirm={removeFolder} onCancel={() => setFolderDel(null)} />
    </div>
  );
}
