import { useCallback, useEffect, useRef, useState } from 'react';
import { Link, useNavigate, useParams } from 'react-router-dom';
import { EditorContent, useEditor, useEditorState } from '@tiptap/react';
import '@fontsource/arimo/400.css';
import '@fontsource/arimo/700.css';
import '@fontsource/arimo/400-italic.css';
import '@fontsource/tinos/400.css';
import '@fontsource/tinos/700.css';
import '@fontsource/tinos/400-italic.css';
import '@fontsource/carlito/400.css';
import '@fontsource/carlito/700.css';
import '@fontsource/carlito/400-italic.css';
import '@fontsource/gelasio/400.css';
import '@fontsource/gelasio/700.css';
import '@fontsource/gelasio/400-italic.css';
import '@fontsource/cousine/400.css';
import '@fontsource/cousine/700.css';
import '../styles/doc.css';
import Icon from '../components/common/Icon';
import Modal from '../components/common/Modal';
import BrandLoader from '../components/common/BrandLoader';
import { FONTS, LINE_HEIGHTS, SIZES, buildExtensions, sanitizeForSave, sanitizeForView } from '../components/doc/docExtensions';
import { clientId, createDoc, getDoc, oaV24, saveDoc, signedUrl, updateDoc, uploadFile } from '../lib/oa';
import { draftDel, draftGet, draftSet } from '../utils/idb';
import { withBusy } from '../utils/busy';
import { toast } from '../utils/toast';
import { useT } from '../i18n';

const TEXT_COLORS = ['#111827', '#475569', '#a3162f', '#dc2626', '#ea580c', '#b7791f', '#047857', '#0891b2', '#1d4ed8', '#7c3aed', '#db2777', '#ffffff'];
const HL_COLORS = ['#fef08a', '#bbf7d0', '#bfdbfe', '#fbcfe8', '#fed7aa', '#e9d5ff'];

/** Belgedeki görsellerin kısa süreli bağlantılarını doldurur (kalıcı kimlik: data-dosya). */
async function hydrateImages(html) {
  if (!/data-dosya=/.test(html)) return html;
  const doc = new DOMParser().parseFromString(html, 'text/html');
  await Promise.all([...doc.querySelectorAll('img[data-dosya]')].map(async (img) => {
    try { img.setAttribute('src', await signedUrl(img.getAttribute('data-dosya'))); } catch { img.setAttribute('src', ''); }
  }));
  return doc.body.innerHTML;
}

/**
 * Belgeler — Word benzeri yazı düzenleyici. Otomatik kayıt (sürüm + istemci kimliği), çevrimdışı taslak,
 * gerçek çakışmada iki sürüm de saklanır (diğeri "kopya" belge olur). A4 sayfa / geniş görünüm, yazdır / PDF.
 */
export default function DocumentPage() {
  const { id } = useParams();
  const navigate = useNavigate();
  const { t } = useT();
  const [meta, setMeta] = useState(null);
  const [err, setErr] = useState('');
  const [title, setTitle] = useState('');
  const [status, setStatus] = useState('saved');
  const [conflict, setConflict] = useState(null);
  const [linkAsk, setLinkAsk] = useState(null);
  const base = useRef(null);
  const dirty = useRef(false);
  const flushing = useRef(false);
  const again = useRef(false);
  const timer = useRef(null);
  const titleRef = useRef('');
  titleRef.current = title;
  const edRef = useRef(null);
  const markDirtyRef = useRef(() => {});

  const editor = useEditor({
    extensions: buildExtensions(t('doc.placeholder')),
    content: '',
    editable: false,
    editorProps: { attributes: { class: 'doc-prose', spellcheck: 'true', 'aria-label': t('doc.editorLabel'), role: 'textbox', 'aria-multiline': 'true' } },
    onUpdate: () => markDirtyRef.current(),
    immediatelyRender: true,
    shouldRerenderOnTransaction: false,
  });

  const st = useEditorState({
    editor,
    selector: ({ editor: e }) => (e ? {
      bold: e.isActive('bold'), italic: e.isActive('italic'), underline: e.isActive('underline'), strike: e.isActive('strike'),
      h: e.isActive('heading', { level: 1 }) ? '1' : e.isActive('heading', { level: 2 }) ? '2' : e.isActive('heading', { level: 3 }) ? '3' : '0',
      bullet: e.isActive('bulletList'), ordered: e.isActive('orderedList'), task: e.isActive('taskList'),
      align: ['center', 'right', 'justify'].find((a) => e.isActive({ textAlign: a })) || 'left',
      font: e.getAttributes('textStyle').fontFamily || '', size: e.getAttributes('textStyle').fontSize || '',
      color: e.getAttributes('textStyle').color || '', link: e.isActive('link'), table: e.isActive('table'),
      lh: e.getAttributes('paragraph').lineHeight || e.getAttributes('heading').lineHeight || '',
      words: e.storage.characterCount?.words?.() ?? 0, chars: e.storage.characterCount?.characters?.() ?? 0,
      canUndo: e.can().undo(), canRedo: e.can().redo(),
    } : null),
  });

  edRef.current = editor;

  useEffect(() => { clientId(); document.documentElement.classList.add('doc-open'); return () => document.documentElement.classList.remove('doc-open'); }, []);

  // Yükle (+ cihazdaki kaydedilmemiş taslak)
  useEffect(() => {
    if (!editor) return undefined;
    let alive = true;
    (async () => {
      try {
        if (!(await oaV24())) { setErr(t('oa.needsUpdate')); return; }
        const d = await getDoc(id);
        if (!d || d.silindi_at) { setErr(t('doc.notFound')); return; }
        let govde = d.govde; let baslik = d.baslik; base.current = d.surum;
        const draft = await draftGet(`belge:${id}`);
        if (draft && (draft.govde !== d.govde || draft.baslik !== d.baslik)) {
          govde = draft.govde; baslik = draft.baslik; base.current = draft.surum ?? d.surum; dirty.current = true;
          toast(t('doc.draftRestored'));
        } else if (draft) await draftDel(`belge:${id}`);
        const html = await hydrateImages(sanitizeForView(govde));
        if (!alive) return;
        editor.commands.setContent(html, { emitUpdate: false });
        editor.setEditable(true);
        setTitle(baslik); setMeta(d);
        document.title = `${baslik} · ${t('oa.tab.docs')}`;
        updateDoc(id, { son_acilis: new Date().toISOString() }).catch(() => {});
        if (dirty.current) schedule();
        setTimeout(() => editor.commands.focus('end'), 50);
      } catch (e) { if (alive) setErr(e.message); }
    })();
    return () => { alive = false; };
  }, [id, editor]); // eslint-disable-line react-hooks/exhaustive-deps

  /* ---------------- Kayıt ---------------- */
  const snapshot = () => { const ed = edRef.current; return { baslik: titleRef.current.trim() || t('doc.untitled'), govde: sanitizeForSave(ed.getHTML()), kelime: ed.storage.characterCount?.words?.() ?? 0 }; };
  const flush = useCallback(async () => {
    if (!editor || base.current == null) return;
    if (flushing.current) { again.current = true; return; }
    if (!dirty.current) { setStatus((s) => (s === 'conflict' ? s : 'saved')); return; }
    if (!navigator.onLine) { setStatus('offline'); return; }
    flushing.current = true;
    setStatus('saving');
    try {
      const snap = snapshot();
      dirty.current = false;
      let r;
      try { r = await saveDoc(id, snap, base.current); } catch (e) {
        dirty.current = true;
        setStatus(navigator.onLine ? 'error' : 'offline');
        if (navigator.onLine) toast(e.message, { type: 'error' });
        return;
      }
      if (r.ok) {
        base.current = r.surum;
        if (dirty.current) draftSet(`belge:${id}`, { ...snapshot(), surum: r.surum, ts: Date.now() }); else draftDel(`belge:${id}`);
        setStatus(dirty.current ? 'saving' : 'saved');
      } else if (r.conflict) {
        dirty.current = true; setConflict(r.server); setStatus('conflict');
      }
    } finally {
      flushing.current = false;
      if (again.current) { again.current = false; clearTimeout(timer.current); timer.current = setTimeout(flush, 300); }
    }
  }, [editor, id]); // eslint-disable-line react-hooks/exhaustive-deps
  const firstDirty = useRef(0);
  const schedule = useCallback(() => {
    clearTimeout(timer.current);
    setStatus((s) => (s === 'conflict' ? s : navigator.onLine ? 'saving' : 'offline'));
    if (!firstDirty.current) firstDirty.current = Date.now();
    const wait = Date.now() - firstDirty.current > 5000 ? 0 : 1500; // sürekli yazarken de en geç 5 sn'de bir kaydet
    timer.current = setTimeout(() => { firstDirty.current = 0; flush(); }, wait);
  }, [flush]);
  const draftTimer = useRef(null);
  function markDirty() {
    if (base.current == null) return;
    dirty.current = true;
    clearTimeout(draftTimer.current);
    draftTimer.current = setTimeout(() => { if (edRef.current) draftSet(`belge:${id}`, { ...snapshot(), surum: base.current, ts: Date.now() }); }, 400);
    schedule();
  }
  markDirtyRef.current = markDirty;
  useEffect(() => {
    const on = () => { if (dirty.current) flush(); };
    const off = () => setStatus('offline');
    const before = (e) => { if (dirty.current) { e.preventDefault(); e.returnValue = ''; } };
    const vis = () => { if (document.visibilityState === 'hidden' && dirty.current) flush(); };
    window.addEventListener('online', on); window.addEventListener('offline', off);
    window.addEventListener('beforeunload', before); document.addEventListener('visibilitychange', vis);
    return () => {
      window.removeEventListener('online', on); window.removeEventListener('offline', off);
      window.removeEventListener('beforeunload', before); document.removeEventListener('visibilitychange', vis);
      clearTimeout(timer.current); clearTimeout(draftTimer.current); flush();
    };
  }, [flush]);

  const resolveConflict = async (keepMine) => {
    const server = conflict; setConflict(null);
    try {
      await withBusy(async () => {
        const mine = snapshot();
        if (keepMine) {
          await createDoc({ baslik: `${server.baslik} ${t('doc.conflictCopy')}`.slice(0, 120), klasor_id: meta?.klasor_id || null, govde: server.govde });
          const r = await saveDoc(id, mine, server.surum);
          if (r.ok) { base.current = r.surum; dirty.current = false; draftDel(`belge:${id}`); }
        } else {
          await createDoc({ baslik: `${mine.baslik} ${t('doc.conflictCopy')}`.slice(0, 120), klasor_id: meta?.klasor_id || null, govde: mine.govde });
          base.current = server.surum; dirty.current = false; draftDel(`belge:${id}`);
          editor.commands.setContent(await hydrateImages(sanitizeForView(server.govde)), { emitUpdate: false });
          setTitle(server.baslik);
        }
      }, { label: t('busy.saving') });
      toast(t('doc.conflictKept'), { duration: 6000 });
      setStatus('saved');
    } catch (e) { toast(e.message, { type: 'error' }); setStatus('error'); }
  };

  /* ---------------- Eylemler ---------------- */
  const chain = () => editor.chain().focus();
  const addImage = async (file) => {
    if (!file) return;
    try {
      const up = await withBusy(() => uploadFile(file, { tur: 'defter-gorsel' }), { label: t('busy.uploading'), timeout: 90000 });
      const url = await signedUrl(up.id);
      chain().setImage({ src: url, alt: file.name.replace(/\.[^.]+$/, ''), dosya: up.id }).run();
    } catch (e) { toast(e.message, { type: 'error' }); }
  };
  const applyLink = (href) => {
    setLinkAsk(null);
    const v = href.trim();
    if (!v) { chain().extendMarkRange('link').unsetLink().run(); return; }
    const url = /^(https?:|mailto:)/i.test(v) ? v : `https://${v}`;
    if (!/^(https?:\/\/[^\s<>"']+|mailto:[^\s<>"']+)$/i.test(url)) { toast(t('doc.badLink'), { type: 'error' }); return; }
    chain().extendMarkRange('link').setLink({ href: url }).run();
  };
  const print = () => { flush(); setTimeout(() => window.print(), 80); };
  const setLayout = (yerlesim) => { setMeta((m) => ({ ...m, yerlesim })); updateDoc(id, { yerlesim }).catch(() => {}); };

  // Telefon: araç çubuğu klavyenin üstünde sabit kalsın
  const [kb, setKb] = useState(0);
  useEffect(() => {
    const vv = window.visualViewport;
    if (!vv) return undefined;
    const on = () => setKb(Math.max(0, window.innerHeight - vv.height - vv.offsetTop));
    vv.addEventListener('resize', on); vv.addEventListener('scroll', on);
    return () => { vv.removeEventListener('resize', on); vv.removeEventListener('scroll', on); };
  }, []);

  if (err) {
    return (
      <div className="ds-empty card">
        <Icon name="alert" size={32} />
        <h3>{err}</h3>
        <Link to="/alan/belgeler" className="btn btn--primary btn--sm">{t('doc.back')}</Link>
      </div>
    );
  }

  const statusText = { saved: t('nb.saved'), saving: t('nb.saving'), offline: t('nb.offline'), conflict: t('nb.conflict'), error: t('nb.saveError') }[status];
  const layout = meta?.yerlesim || 'a4';
  const fontId = FONTS.find((f) => st?.font && st.font === f.css)?.id || '';
  const sizeVal = st?.size ? String(parseInt(st.size, 10)) : '';

  return (
    <div className={`doc doc--${layout}`} style={{ '--kb': `${kb}px` }}>
      <header className="doc-bar">
        <button type="button" className="icon-btn icon-btn--lg" onClick={() => navigate('/alan/belgeler')} aria-label={t('doc.back')}><Icon name="arrowLeft" size={20} /></button>
        <div className="doc-bar__title">
          <input className="doc-title" value={title} maxLength={120} onChange={(e) => { setTitle(e.target.value); markDirty(); }} placeholder={t('doc.untitled')} aria-label={t('doc.title')} disabled={!meta} />
          <span className={`nb-status nb-status--${status}`} role="status" aria-live="polite">
            <Icon name={status === 'saved' ? 'cloud' : status === 'offline' ? 'cloudOff' : status === 'saving' ? 'loader' : 'alert'} size={13} /> {statusText}
          </span>
        </div>
        <div className="doc-bar__actions">
          <div className="oa-view" role="radiogroup" aria-label={t('doc.layout')}>
            <button type="button" role="radio" aria-checked={layout === 'a4'} className={layout === 'a4' ? 'is-on' : ''} onClick={() => setLayout('a4')} title={t('doc.layoutA4')} aria-label={t('doc.layoutA4')}><Icon name="fileText" size={17} /></button>
            <button type="button" role="radio" aria-checked={layout === 'genis'} className={layout === 'genis' ? 'is-on' : ''} onClick={() => setLayout('genis')} title={t('doc.layoutWide')} aria-label={t('doc.layoutWide')}><Icon name="layoutList" size={17} /></button>
          </div>
          <button type="button" className="icon-btn" onClick={print} aria-label={t('doc.print')} title={t('doc.print')}><Icon name="printer" size={19} /></button>
        </div>
      </header>

      {editor && st && (
        <div className="doc-tools" role="toolbar" aria-label={t('doc.toolbar')}>
          <div className="doc-tools__row">
            <TB icon="undo" label={t('nb.undo')} onClick={() => chain().undo().run()} disabled={!st.canUndo} />
            <TB icon="redo" label={t('nb.redo')} onClick={() => chain().redo().run()} disabled={!st.canRedo} />
            <i className="doc-sep" />
            <select className="doc-sel doc-sel--style" value={st.h} onChange={(e) => { const v = e.target.value; if (v === '0') chain().setParagraph().run(); else chain().setHeading({ level: Number(v) }).run(); }} aria-label={t('doc.style')}>
              <option value="0">{t('doc.normal')}</option>
              <option value="1">{t('doc.h1')}</option>
              <option value="2">{t('doc.h2')}</option>
              <option value="3">{t('doc.h3')}</option>
            </select>
            <select className="doc-sel doc-sel--font" value={fontId} onChange={(e) => { const f = FONTS.find((x) => x.id === e.target.value); if (f) chain().setFontFamily(f.css).run(); else chain().unsetFontFamily().run(); }} aria-label={t('doc.font')}>
              <option value="">{t('doc.fontDefault')}</option>
              {FONTS.map((f) => <option key={f.id} value={f.id} style={{ fontFamily: f.css }}>{f.label}</option>)}
            </select>
            <select className="doc-sel doc-sel--size" value={sizeVal} onChange={(e) => { const v = e.target.value; if (v) chain().setFontSize(`${v}pt`).run(); else chain().unsetFontSize().run(); }} aria-label={t('doc.size')}>
              <option value="">{t('doc.sizeAuto')}</option>
              {SIZES.map((s) => <option key={s} value={s}>{s}</option>)}
            </select>
            <i className="doc-sep" />
            <TB icon="bold" label={t('doc.bold')} on={st.bold} onClick={() => chain().toggleBold().run()} />
            <TB icon="italic" label={t('doc.italic')} on={st.italic} onClick={() => chain().toggleItalic().run()} />
            <TB icon="underline" label={t('doc.underline')} on={st.underline} onClick={() => chain().toggleUnderline().run()} />
            <TB icon="strikethrough" label={t('doc.strike')} on={st.strike} onClick={() => chain().toggleStrike().run()} />
            <ColorPick icon="baseline" label={t('doc.textColor')} colors={TEXT_COLORS} value={st.color} onPick={(c) => (c ? chain().setColor(c).run() : chain().unsetColor().run())} t={t} />
            <ColorPick icon="highlighter" label={t('doc.highlight')} colors={HL_COLORS} onPick={(c) => (c ? chain().setHighlight({ color: c }).run() : chain().unsetHighlight().run())} t={t} />
            <i className="doc-sep" />
            <TB icon="list" label={t('doc.bullets')} on={st.bullet} onClick={() => chain().toggleBulletList().run()} />
            <TB icon="listOrdered" label={t('doc.numbers')} on={st.ordered} onClick={() => chain().toggleOrderedList().run()} />
            <TB icon="listTodo" label={t('doc.tasks')} on={st.task} onClick={() => chain().toggleTaskList().run()} />
            <i className="doc-sep" />
            <TB icon="alignLeft" label={t('doc.alignLeft')} on={st.align === 'left'} onClick={() => chain().setTextAlign('left').run()} />
            <TB icon="alignCenter" label={t('doc.alignCenter')} on={st.align === 'center'} onClick={() => chain().setTextAlign('center').run()} />
            <TB icon="alignRight" label={t('doc.alignRight')} on={st.align === 'right'} onClick={() => chain().setTextAlign('right').run()} />
            <TB icon="alignJustify" label={t('doc.alignJustify')} on={st.align === 'justify'} onClick={() => chain().setTextAlign('justify').run()} />
            <select className="doc-sel doc-sel--lh" value={st.lh} onChange={(e) => chain().setLineHeight(e.target.value || null).run()} aria-label={t('doc.lineHeight')} title={t('doc.lineHeight')}>
              <option value="">{t('doc.lineHeight')}</option>
              {LINE_HEIGHTS.map((l) => <option key={l} value={l}>{l}</option>)}
            </select>
            <TB icon="outdent" label={t('doc.outdent')} onClick={() => (editor.isActive('listItem') || editor.isActive('taskItem') ? chain().liftListItem(editor.isActive('taskItem') ? 'taskItem' : 'listItem').run() : chain().outdentBlock().run())} />
            <TB icon="indent" label={t('doc.indent')} onClick={() => (editor.isActive('listItem') || editor.isActive('taskItem') ? chain().sinkListItem(editor.isActive('taskItem') ? 'taskItem' : 'listItem').run() : chain().indentBlock().run())} />
            <i className="doc-sep" />
            <TB icon="link2" label={t('doc.link')} on={st.link} onClick={() => setLinkAsk(editor.getAttributes('link').href || '')} />
            <TB icon="table" label={t('doc.table')} on={st.table} onClick={() => chain().insertTable({ rows: 3, cols: 3, withHeaderRow: true }).run()} />
            <label className="doc-tb" title={t('doc.image')} aria-label={t('doc.image')}>
              <Icon name="imagePlus" size={18} />
              <input type="file" accept="image/jpeg,image/png,image/webp" hidden onChange={(e) => { addImage(e.target.files?.[0]); e.target.value = ''; }} />
            </label>
            <TB icon="clearFormat" label={t('doc.clear')} onClick={() => chain().unsetAllMarks().clearNodes().run()} />
          </div>
          {st.table && (
            <div className="doc-tools__row doc-tools__row--table">
              <span className="doc-tools__lbl"><Icon name="table" size={14} /> {t('doc.table')}</span>
              <button type="button" className="doc-chip" onClick={() => chain().addRowAfter().run()}>{t('doc.addRow')}</button>
              <button type="button" className="doc-chip" onClick={() => chain().addColumnAfter().run()}>{t('doc.addCol')}</button>
              <button type="button" className="doc-chip" onClick={() => chain().deleteRow().run()}>{t('doc.delRow')}</button>
              <button type="button" className="doc-chip" onClick={() => chain().deleteColumn().run()}>{t('doc.delCol')}</button>
              <button type="button" className="doc-chip doc-chip--danger" onClick={() => chain().deleteTable().run()}>{t('doc.delTable')}</button>
            </div>
          )}
        </div>
      )}

      <div className="doc-scroll">
        {!meta && <div className="nb-loading"><BrandLoader size={84} /><p>{t('common.loading')}</p></div>}
        <div className={`doc-paper doc-print ${meta ? '' : 'is-hidden'}`}>
          <EditorContent editor={editor} />
        </div>
      </div>

      <footer className="doc-foot" aria-live="polite">
        <span>{t('doc.words', { n: st?.words ?? 0 })}</span>
        <span>{t('doc.chars', { n: st?.chars ?? 0 })}</span>
      </footer>

      <Modal open={linkAsk !== null} onClose={() => setLinkAsk(null)} title={t('doc.link')} size="sm">
        <LinkForm initial={linkAsk || ''} onSubmit={applyLink} onCancel={() => setLinkAsk(null)} t={t} />
      </Modal>
      <Modal open={Boolean(conflict)} onClose={() => {}} title={t('doc.conflictTitle')} size="sm">
        <div className="oa-form">
          <p>{t('doc.conflictText')}</p>
          <div className="oa-form__actions oa-form__actions--stack">
            <button type="button" className="btn btn--primary" onClick={() => resolveConflict(true)}><Icon name="check" size={16} /> {t('nb.keepMine')}</button>
            <button type="button" className="btn btn--outline" onClick={() => resolveConflict(false)}><Icon name="download" size={16} /> {t('nb.loadServer')}</button>
          </div>
        </div>
      </Modal>
    </div>
  );
}

function TB({ icon, label, on, onClick, disabled }) {
  return (
    <button type="button" className={`doc-tb ${on ? 'is-on' : ''}`} onMouseDown={(e) => e.preventDefault()} onClick={onClick} disabled={disabled} aria-pressed={on === undefined ? undefined : Boolean(on)} aria-label={label} title={label}>
      <Icon name={icon} size={18} />
    </button>
  );
}

function ColorPick({ icon, label, colors, value, onPick, t }) {
  const [open, setOpen] = useState(false);
  const ref = useRef(null);
  useEffect(() => {
    if (!open) return undefined;
    const close = (e) => { if (!ref.current?.contains(e.target)) setOpen(false); };
    document.addEventListener('pointerdown', close);
    return () => document.removeEventListener('pointerdown', close);
  }, [open]);
  return (
    <span className="doc-color" ref={ref}>
      <button type="button" className="doc-tb" onMouseDown={(e) => e.preventDefault()} onClick={() => setOpen((v) => !v)} aria-label={label} title={label} aria-expanded={open}>
        <Icon name={icon} size={18} /><i className="doc-color__bar" style={{ background: value || 'currentColor' }} />
      </button>
      {open && (
        <span className="doc-color__pop" role="dialog" aria-label={label}>
          {colors.map((c) => <button key={c} type="button" className="doc-color__sw" style={{ '--c': c }} onMouseDown={(e) => e.preventDefault()} onClick={() => { onPick(c); setOpen(false); }} aria-label={c} />)}
          <label className="doc-color__sw doc-color__sw--custom" aria-label={t('nb.customColor')} title={t('nb.customColor')}>
            <Icon name="pipette" size={13} />
            <input type="color" onChange={(e) => onPick(e.target.value)} />
          </label>
          <button type="button" className="doc-color__none" onMouseDown={(e) => e.preventDefault()} onClick={() => { onPick(null); setOpen(false); }}>{t('doc.noColor')}</button>
        </span>
      )}
    </span>
  );
}

function LinkForm({ initial, onSubmit, onCancel, t }) {
  const [v, setV] = useState(initial);
  return (
    <form className="oa-form" onSubmit={(e) => { e.preventDefault(); onSubmit(v); }}>
      <label className="ds-label" htmlFor="doc-link">{t('doc.linkUrl')}</label>
      <input id="doc-link" className="ds-input" value={v} onChange={(e) => setV(e.target.value)} placeholder="https://" autoFocus inputMode="url" />
      <div className="oa-form__actions">
        {initial && <button type="button" className="btn btn--ghost" onClick={() => onSubmit('')}>{t('doc.unlink')}</button>}
        <button type="button" className="btn btn--ghost" onClick={onCancel}>{t('common.cancel')}</button>
        <button type="submit" className="btn btn--primary">{t('common.save')}</button>
      </div>
    </form>
  );
}
