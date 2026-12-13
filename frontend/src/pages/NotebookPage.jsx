import { useCallback, useEffect, useLayoutEffect, useMemo, useRef, useState } from 'react';
import { Link, useNavigate, useParams } from 'react-router-dom';
import Icon from '../components/common/Icon';
import ConfirmDialog from '../components/common/ConfirmDialog';
import Modal from '../components/common/Modal';
import BrandLoader from '../components/common/BrandLoader';
import PageCanvas from '../components/notebook/PageCanvas';
import { measureTextHeight, pageBytes, renderPage, uid } from '../components/notebook/engine';
import {
  PAGE_H, PAGE_MAX_BYTES, PAGE_W, PAPERS, PAPER_COLORS, addPage, clientId, deletePage, getNotebook, listPages, oaV24, reorderPages, savePage,
  signedUrl, updateNotebook, uploadFile,
} from '../lib/oa';
import { draftDel, draftGet, draftSet } from '../utils/idb';
import { withBusy, busyLabel } from '../utils/busy';
import { toast } from '../utils/toast';
import { useT } from '../i18n';

const COLORS = ['#111827', '#1d4ed8', '#dc2626', '#047857', '#7c3aed', '#ea580c', '#0891b2', '#db2777'];
const HL_COLORS = ['#facc15', '#4ade80', '#60a5fa', '#f472b6', '#fb923c'];
const WIDTHS = [2, 4, 7];
const TOOL_KEY = 'defter:arac';
const readTool = () => { try { return JSON.parse(localStorage.getItem(TOOL_KEY) || '{}'); } catch { return {}; } };
const sameVeri = (a, b) => JSON.stringify(a?.items || []) === JSON.stringify(b?.items || []);

/**
 * Defter düzenleyici (Samsung Notes benzeri). Vektör çizim, otomatik kayıt, çevrimdışı taslak (IndexedDB).
 * Kayıt: her sayfa için "bildiğim sürüm" (taban) tutulur; kayıtlar sırayla gider (aynı anda iki kayıt olmaz) ve
 * sunucu kendi kayıtlarımızı asla çakışma saymaz (oa_sayfa_kaydet). Gerçek çakışmada iki sürüm de saklanır.
 */
export default function NotebookPage() {
  const { id } = useParams();
  const navigate = useNavigate();
  const { t } = useT();
  const saved0 = readTool();
  const [nb, setNb] = useState(null);
  const [pages, setPages] = useState(null);
  const [err, setErr] = useState('');
  const [v24, setV24] = useState(false);
  const [tool, setTool] = useState(saved0.tool === 'lasso' || !saved0.tool ? 'pen' : saved0.tool);
  const [color, setColor] = useState(saved0.color || COLORS[0]);
  const [hlColor, setHlColor] = useState(saved0.hl || HL_COLORS[0]);
  const [width, setWidth] = useState(saved0.width || WIDTHS[1]);
  const [eraserMode, setEraserMode] = useState(saved0.eraserMode || 'stroke');
  const [selMode, setSelMode] = useState(saved0.selMode || 'lasso');
  const [penOnly, setPenOnly] = useState(saved0.penOnly ?? false);
  const [autoShape, setAutoShape] = useState(saved0.autoShape ?? false);
  const [zoom, setZoom] = useState(1);
  const [boxW, setBoxW] = useState(800);
  const [cur, setCur] = useState(0);
  const [selection, setSelection] = useState(null);
  const [textEdit, setTextEdit] = useState(null); // { pageId, item, isNew }
  const [status, setStatus] = useState('saved'); // saved | saving | offline | conflict | error
  const [conflict, setConflict] = useState(null); // { pid, server }
  const [thumbs, setThumbs] = useState(() => window.innerWidth > 1100);
  const [askDelete, setAskDelete] = useState(false);
  const [paperOpen, setPaperOpen] = useState(false);
  const [images, setImages] = useState(() => new Map());
  const [bgs, setBgs] = useState(() => new Map());
  const undo = useRef([]);
  const redo = useRef([]);
  const dirty = useRef(new Set());
  const base = useRef(new Map()); // sayfa id → bildiğimiz sunucu sürümü
  const flushing = useRef(false);
  const again = useRef(false);
  const saveTimer = useRef(null);
  const scrollRef = useRef(null);
  const pagesRef = useRef(null);
  const penSeen = useRef(false);
  pagesRef.current = pages;

  useEffect(() => { clientId(); }, []);
  useEffect(() => {
    try { localStorage.setItem(TOOL_KEY, JSON.stringify({ tool, color, hl: hlColor, width, penOnly, autoShape, eraserMode, selMode })); } catch { /* yoksay */ }
  }, [tool, color, hlColor, width, penOnly, autoShape, eraserMode, selMode]);

  // Tam ekran düzenleyici: alt çubuk gizlenir, sayfa (body) kaydırılmaz
  useEffect(() => {
    document.documentElement.classList.add('nb-open');
    return () => document.documentElement.classList.remove('nb-open');
  }, []);

  // Yükle + cihazdaki taslakları uygula
  useEffect(() => {
    let alive = true;
    (async () => {
      try {
        const [n, has24] = await Promise.all([getNotebook(id), oaV24()]);
        if (!n || n.oa_silindi_at) { setErr(t('nb.notFound')); return; }
        const list = await listPages(id);
        let restored = 0;
        for (const p of list) {
          base.current.set(p.id, p.surum);
          const d = await draftGet(`sayfa:${p.id}`);
          if (!d) continue;
          if (sameVeri(d.veri, p.veri)) { await draftDel(`sayfa:${p.id}`); continue; }
          // Kaydedilmemiş yerel değişiklik: taslağı kullan, kendi bildiğimiz tabanla kaydet
          p.veri = d.veri; base.current.set(p.id, d.surum ?? p.surum); dirty.current.add(p.id); restored++;
        }
        if (!alive) return;
        setV24(has24); setNb(n); setPages(list);
        updateNotebook(id, { son_acilis: new Date().toISOString() }).catch(() => {});
        if (restored) { toast(t('nb.draftRestored', { n: restored })); scheduleSave(); }
        document.title = `${n.baslik} · ${t('nav.studentArea')}`;
      } catch (e) { if (alive) setErr(e.message); }
    })();
    return () => { alive = false; };
  }, [id]); // eslint-disable-line react-hooks/exhaustive-deps

  // Kutu genişliği (sayfa genişliği buna göre)
  useLayoutEffect(() => {
    const el = scrollRef.current;
    if (!el) return undefined;
    const ro = new ResizeObserver(() => setBoxW(el.clientWidth));
    ro.observe(el);
    return () => ro.disconnect();
  }, [pages !== null]); // eslint-disable-line react-hooks/exhaustive-deps
  const baseW = Math.min(Math.max(boxW - 24, 260), 920);
  const cssW = Math.round(baseW * zoom);

  // Görseller (yalnızca sahibine imzalı bağlantıyla)
  useEffect(() => {
    if (!pages) return;
    const need = new Set();
    pages.forEach((p) => (p.veri?.items || []).forEach((it) => { if (it.t === 'img' && it.dosya && !images.has(it.dosya)) need.add(it.dosya); }));
    need.forEach(async (fid) => {
      images.set(fid, null);
      try {
        const url = await signedUrl(fid);
        const blob = await (await fetch(url)).blob();
        const bmp = await createImageBitmap(blob);
        setImages((m) => new Map(m).set(fid, bmp));
      } catch { /* görsel yok */ }
    });
  }, [pages, images]);

  // Eski defterlerdeki PDF arka planları (yeni "PDF'ten defter" akışı kaldırıldı; var olan defterler bozulmasın)
  const pdfDocs = useRef(new Map());
  const loadBg = useCallback(async (arka, px) => {
    const key = `${arka.dosya}:${arka.s}:${px}`;
    if (bgs.has(key)) return;
    bgs.set(key, null);
    try {
      const { openPdf, renderPdfPage } = await import('../utils/pdfLoader');
      let doc = pdfDocs.current.get(arka.dosya);
      if (!doc) { doc = openPdf(await signedUrl(arka.dosya)); pdfDocs.current.set(arka.dosya, doc); }
      const c = await renderPdfPage(await doc, arka.s, px);
      setBgs((m) => new Map(m).set(key, c));
    } catch { /* PDF açılamadı */ }
  }, [bgs]);
  const bgPx = Math.min(2400, Math.ceil((cssW * (window.devicePixelRatio || 1)) / 400) * 400);
  const bgFor = (p) => (p.arka?.dosya ? bgs.get(`${p.arka.dosya}:${p.arka.s}:${bgPx}`) || [...bgs.entries()].find(([k2, v]) => v && k2.startsWith(`${p.arka.dosya}:${p.arka.s}:`))?.[1] || null : null);
  useEffect(() => {
    if (!pages) return;
    [cur - 1, cur, cur + 1, cur + 2].forEach((i) => { const p = pages[i]; if (p?.arka?.dosya) loadBg(p.arka, bgPx); });
  }, [pages, cur, bgPx, loadBg]);

  /* ---------------- Kayıt (sıralı) ---------------- */
  const flush = useCallback(async () => {
    if (flushing.current) { again.current = true; return; }
    if (!dirty.current.size) { setStatus((s) => (s === 'conflict' ? s : 'saved')); return; }
    if (!navigator.onLine) { setStatus('offline'); return; }
    flushing.current = true;
    setStatus('saving');
    try {
      for (const pid of [...dirty.current]) {
        const p = pagesRef.current?.find((x) => x.id === pid);
        if (!p) { dirty.current.delete(pid); continue; }
        const sent = p.veri;
        dirty.current.delete(pid); // gönderim sırasında yeni çizim olursa yeniden eklenir
        let r;
        try {
          r = await savePage(pid, sent, base.current.get(pid));
        } catch (e) {
          dirty.current.add(pid);
          setStatus(navigator.onLine ? 'error' : 'offline');
          if (navigator.onLine) toast(e.message, { type: 'error' });
          return;
        }
        if (r.ok) {
          base.current.set(pid, r.surum);
          if (dirty.current.has(pid)) {
            const now = pagesRef.current.find((x) => x.id === pid);
            draftSet(`sayfa:${pid}`, { veri: now.veri, surum: r.surum, ts: Date.now() });
          } else draftDel(`sayfa:${pid}`);
        } else if (r.conflict) {
          dirty.current.add(pid);
          setConflict({ pid, server: r.server });
          setStatus('conflict');
          return;
        }
        // r.gone: sayfa başka yerde silinmiş; yerel kopya taslakta kalır
      }
      setStatus(dirty.current.size ? 'saving' : 'saved');
    } finally {
      flushing.current = false;
      if (again.current) { again.current = false; clearTimeout(saveTimer.current); saveTimer.current = setTimeout(flush, 300); }
    }
  }, []);
  const firstDirty = useRef(0);
  const scheduleSave = useCallback(() => {
    clearTimeout(saveTimer.current);
    setStatus((s) => (s === 'conflict' ? s : navigator.onLine ? 'saving' : 'offline'));
    // Kesintisiz çizimde de en geç 4 sn'de bir kaydet (kayıt sonsuza ertelenmesin)
    if (!firstDirty.current) firstDirty.current = Date.now();
    const wait = Date.now() - firstDirty.current > 4000 ? 0 : 1200;
    saveTimer.current = setTimeout(() => { firstDirty.current = 0; flush(); }, wait);
  }, [flush]);
  useEffect(() => {
    const on = () => { if (dirty.current.size) flush(); };
    const off = () => setStatus('offline');
    const before = (e) => { if (dirty.current.size) { e.preventDefault(); e.returnValue = ''; } };
    const vis = () => { if (document.visibilityState === 'hidden' && dirty.current.size) flush(); };
    window.addEventListener('online', on);
    window.addEventListener('offline', off);
    window.addEventListener('beforeunload', before);
    document.addEventListener('visibilitychange', vis);
    return () => {
      window.removeEventListener('online', on); window.removeEventListener('offline', off);
      window.removeEventListener('beforeunload', before); document.removeEventListener('visibilitychange', vis);
      clearTimeout(saveTimer.current); flush();
    };
  }, [flush]);

  const setItems = useCallback((pageId, items, { record = true } = {}) => {
    const p0 = pagesRef.current.find((p) => p.id === pageId);
    if (!p0) return;
    const veri = { v: 2, items };
    if (pageBytes(veri) > PAGE_MAX_BYTES) { toast(t('nb.pageFull'), { type: 'error', duration: 6000 }); return; }
    if (record) { undo.current.push({ pageId, before: p0.veri?.items || [], after: items }); if (undo.current.length > 150) undo.current.shift(); redo.current = []; }
    draftSet(`sayfa:${pageId}`, { veri, surum: base.current.get(pageId), ts: Date.now() });
    dirty.current.add(pageId);
    setPages((list) => list.map((p) => (p.id === pageId ? { ...p, veri } : p)));
    scheduleSave();
  }, [scheduleSave, t]);

  const doUndo = useCallback(() => {
    const u = undo.current.pop(); if (!u) return;
    redo.current.push(u); setSelection(null); setItems(u.pageId, u.before, { record: false });
  }, [setItems]);
  const doRedo = useCallback(() => {
    const u = redo.current.pop(); if (!u) return;
    undo.current.push(u); setSelection(null); setItems(u.pageId, u.after, { record: false });
  }, [setItems]);

  /** Gerçek çakışma: iki sürüm de saklanır. Seçilmeyen sürüm hemen sonraki sayfaya kopya olarak eklenir. */
  const resolveConflict = async (keepMine) => {
    const { pid, server } = conflict; setConflict(null);
    const list = pagesRef.current;
    const at = list.findIndex((p) => p.id === pid);
    const mine = list[at].veri;
    try {
      await withBusy(async () => {
        const copy = await addPage(id, at + 1, keepMine ? server.veri : mine);
        base.current.set(copy.id, copy.surum);
        if (keepMine) {
          base.current.set(pid, server.surum);
          const r = await savePage(pid, mine, server.surum);
          if (r.ok) { base.current.set(pid, r.surum); dirty.current.delete(pid); draftDel(`sayfa:${pid}`); }
        } else {
          base.current.set(pid, server.surum); dirty.current.delete(pid); draftDel(`sayfa:${pid}`);
        }
        const next = [...list.slice(0, at), keepMine ? list[at] : { ...list[at], veri: server.veri, surum: server.surum }, copy, ...list.slice(at + 1)];
        await reorderPages(next); // sunucudaki sıra numaraları (p.sira) ile yeni konumu karşılaştırır
        setPages(next.map((p, i) => ({ ...p, sira: i })));
      }, { label: t('busy.saving') });
      undo.current = undo.current.filter((u) => u.pageId !== pid);
      toast(t('nb.conflictKept', { i: at + 2 }), { duration: 6000 });
      setStatus(dirty.current.size ? 'saving' : 'saved');
      if (dirty.current.size) scheduleSave();
    } catch (e) { toast(e.message, { type: 'error' }); setStatus('error'); }
  };

  /* ---------------- Seçim işlemleri ---------------- */
  const selPage = selection && pages?.find((x) => x.id === selection.pageId);
  const deleteSelection = () => {
    if (!selPage) return;
    setItems(selPage.id, (selPage.veri?.items || []).filter((it) => !selection.ids.includes(it.id)));
    setSelection(null);
  };
  const recolorSelection = (c) => {
    if (!selPage) return;
    setItems(selPage.id, (selPage.veri?.items || []).map((it) => (selection.ids.includes(it.id) && it.t !== 'img' && !(it.t === 's' && it.tool === 'hl') ? { ...it, c } : it)));
  };
  const duplicateSelection = () => {
    if (!selPage) return;
    const add = (selPage.veri?.items || []).filter((it) => selection.ids.includes(it.id)).map((it) => {
      const n = { ...it, id: uid() };
      if (n.t === 's') { const p = n.p.slice(); for (let i = 0; i < p.length; i += 3) { p[i] += 24; p[i + 1] += 24; } n.p = p; }
      else if (n.t === 'text' || n.t === 'img') { n.x += 24; n.y += 24; } else { n.x1 += 24; n.x2 += 24; n.y1 += 24; n.y2 += 24; }
      return n;
    });
    setItems(selPage.id, [...(selPage.veri?.items || []), ...add]);
    setSelection({ pageId: selPage.id, ids: add.map((x) => x.id) });
  };

  /* ---------------- Klavye ---------------- */
  useEffect(() => {
    const onKey = (e) => {
      if (textEdit || /^(INPUT|TEXTAREA|SELECT)$/.test(e.target.tagName) || e.target.isContentEditable) return;
      const mod = e.ctrlKey || e.metaKey;
      if (mod && e.key.toLowerCase() === 'z') { e.preventDefault(); if (e.shiftKey) doRedo(); else doUndo(); return; }
      if (mod && e.key.toLowerCase() === 'y') { e.preventDefault(); doRedo(); return; }
      if (mod && e.key.toLowerCase() === 'd' && selection) { e.preventDefault(); duplicateSelection(); return; }
      if ((e.key === 'Delete' || e.key === 'Backspace') && selection?.ids.length) { e.preventDefault(); deleteSelection(); return; }
      if (mod || e.altKey) return;
      const map = { p: 'pen', h: 'hl', e: 'eraser', l: 'lasso', s: 'lasso', t: 'text', ' ': 'hand' };
      if (map[e.key]) { e.preventDefault(); setTool(map[e.key]); }
      if (e.key === 'Escape') setSelection(null);
    };
    document.addEventListener('keydown', onKey);
    return () => document.removeEventListener('keydown', onKey);
  });

  /* ---------------- Yakınlaştırma (iki parmak, Ctrl+tekerlek) ---------------- */
  const zoomRef = useRef(zoom);
  zoomRef.current = zoom;
  const zoomRaf = useRef(0);
  const applyZoom = useCallback((nz, cx, cy) => {
    cancelAnimationFrame(zoomRaf.current);
    zoomRaf.current = requestAnimationFrame(() => {
      const el = scrollRef.current;
      if (!el) return;
      const r = el.getBoundingClientRect();
      const ox = (cx ?? r.left + r.width / 2) - r.left; const oy = (cy ?? r.top + r.height / 2) - r.top;
      const ratio = nz / zoomRef.current;
      const sx = (el.scrollLeft + ox) * ratio - ox; const sy = (el.scrollTop + oy) * ratio - oy;
      zoomRef.current = nz;
      setZoom(nz);
      requestAnimationFrame(() => { el.scrollLeft = sx; el.scrollTop = sy; });
    });
  }, []);
  const pinch = useRef(null);
  useEffect(() => {
    const el = scrollRef.current;
    if (!el) return undefined;
    const dist = (t0, t1) => Math.hypot(t0.clientX - t1.clientX, t0.clientY - t1.clientY);
    const ts = (e) => {
      if (e.touches.length === 2) pinch.current = { d: dist(e.touches[0], e.touches[1]), z: zoomRef.current, x: (e.touches[0].clientX + e.touches[1].clientX) / 2, y: (e.touches[0].clientY + e.touches[1].clientY) / 2 };
    };
    const tm = (e) => {
      if (e.touches.length !== 2 || !pinch.current) return;
      e.preventDefault();
      const p = pinch.current;
      const nz = Math.min(3, Math.max(0.5, p.z * (dist(e.touches[0], e.touches[1]) / p.d)));
      const mx = (e.touches[0].clientX + e.touches[1].clientX) / 2; const my = (e.touches[0].clientY + e.touches[1].clientY) / 2;
      el.scrollBy(p.x - mx, p.y - my);
      p.x = mx; p.y = my;
      applyZoom(nz, mx, my);
    };
    const te = (e) => { if (e.touches.length < 2) pinch.current = null; };
    const wheel = (e) => {
      if (!e.ctrlKey && !e.metaKey) return;
      e.preventDefault();
      applyZoom(Math.min(3, Math.max(0.5, zoomRef.current * (e.deltaY < 0 ? 1.1 : 0.9))), e.clientX, e.clientY);
    };
    // iOS Safari'nin kendi sayfa yakınlaştırma jesti (gesturestart) düzenleyicide kapalı
    const gesture = (e) => e.preventDefault();
    el.addEventListener('touchstart', ts, { passive: true });
    el.addEventListener('touchmove', tm, { passive: false });
    el.addEventListener('touchend', te);
    el.addEventListener('touchcancel', te);
    el.addEventListener('wheel', wheel, { passive: false });
    el.addEventListener('gesturestart', gesture);
    return () => {
      el.removeEventListener('touchstart', ts); el.removeEventListener('touchmove', tm); el.removeEventListener('touchend', te);
      el.removeEventListener('touchcancel', te); el.removeEventListener('wheel', wheel); el.removeEventListener('gesturestart', gesture);
    };
  }, [pages !== null, applyZoom]); // eslint-disable-line react-hooks/exhaustive-deps

  /* ---------------- Sayfalar ---------------- */
  const onVisible = useCallback((i, ratio) => { if (ratio >= 0.35) setCur(i); }, []);
  const onPenSeen = useCallback(() => {
    if (penSeen.current) return;
    penSeen.current = true;
    setPenOnly((v) => { if (!v) toast(t('nb.penDetected')); return true; });
  }, [t]);
  const goTo = (i) => {
    const el = scrollRef.current?.querySelector(`[data-page="${i}"]`);
    el?.scrollIntoView({ behavior: 'smooth', block: 'start' });
  };
  const insertPage = async () => {
    try {
      const at = cur + 1;
      const np = await addPage(id, at);
      base.current.set(np.id, np.surum);
      const list = [...pages.slice(0, at), np, ...pages.slice(at)];
      setPages(list.map((p, i) => ({ ...p, sira: i })));
      await reorderPages(list);
      setTimeout(() => goTo(at), 80);
    } catch (e) { toast(e.message, { type: 'error' }); }
  };
  const removePage = async () => {
    setAskDelete(false);
    if (pages.length <= 1) { toast(t('nb.lastPage'), { type: 'error' }); return; }
    const p = pages[cur];
    try {
      await deletePage(p.id);
      dirty.current.delete(p.id); draftDel(`sayfa:${p.id}`); base.current.delete(p.id);
      undo.current = undo.current.filter((u) => u.pageId !== p.id);
      redo.current = redo.current.filter((u) => u.pageId !== p.id);
      const list = pages.filter((x) => x.id !== p.id);
      setPages(list); await reorderPages(list);
    } catch (e) { toast(e.message, { type: 'error' }); }
  };
  const movePage = async (dir) => {
    const to = cur + dir;
    if (to < 0 || to >= pages.length) return;
    const list = [...pages];
    [list[cur], list[to]] = [list[to], list[cur]];
    setPages(list); setCur(to);
    await reorderPages(list).catch(() => {});
    setTimeout(() => goTo(to), 60);
  };

  /* ---------------- Metin ve görsel ---------------- */
  const onTextEdit = useCallback((pageId, item, isNew) => { setSelection(null); setTextEdit({ pageId, item: { ...item }, isNew }); }, []);
  const commitText = (remove = false) => {
    const te = textEdit; setTextEdit(null);
    if (!te) return;
    const p = pagesRef.current.find((x) => x.id === te.pageId);
    if (!p) return;
    const items = p.veri?.items || [];
    const txt = te.item.txt.replace(/\s+$/, '');
    if (te.isNew && (!txt || remove)) return;
    if (remove || !txt) { setItems(p.id, items.filter((x) => x.id !== te.item.id)); return; }
    const it = { ...te.item, txt };
    it.h = Math.round(measureTextHeight(it));
    setItems(p.id, te.isNew ? [...items, it] : items.map((x) => (x.id === it.id ? it : x)));
  };
  const addImage = async (file) => {
    if (!file) return;
    try {
      const up = await withBusy(() => uploadFile(file, { tur: 'defter-gorsel' }), { label: t('busy.uploading'), timeout: 90000 });
      const bmp = await createImageBitmap(file);
      const w = Math.min(600, PAGE_W - 120); const h = (w * bmp.height) / bmp.width;
      setImages((m) => new Map(m).set(up.id, bmp));
      const p = pages[cur];
      const it = { id: uid(), t: 'img', x: (PAGE_W - w) / 2, y: 160, w, h: Math.min(h, PAGE_H - 200), dosya: up.id };
      setItems(p.id, [...(p.veri?.items || []), it]);
      setTool('lasso'); setSelection({ pageId: p.id, ids: [it.id] });
    } catch (e) { toast(e.message, { type: 'error' }); }
  };

  /* ---------------- Kâğıt ayarları ---------------- */
  const paper = useMemo(() => ({ renk: nb?.oa_kagit_renk || 'beyaz', kenar: Boolean(nb?.oa_kenar) }), [nb]);
  const changePaper = async (patch) => {
    const next = { ...nb, ...patch };
    setNb(next);
    try { await updateNotebook(id, patch); } catch (e) { toast(e.message, { type: 'error' }); }
  };

  /* ---------------- Dışa aktarma ---------------- */
  const renderFull = async (p, k) => {
    const c = document.createElement('canvas');
    c.width = Math.round(PAGE_W * k); c.height = Math.round(PAGE_H * k);
    let bg = null;
    if (p.arka?.dosya) {
      const { openPdf, renderPdfPage } = await import('../utils/pdfLoader');
      let doc = pdfDocs.current.get(p.arka.dosya);
      if (!doc) { doc = openPdf(await signedUrl(p.arka.dosya)); pdfDocs.current.set(p.arka.dosya, doc); }
      bg = await renderPdfPage(await doc, p.arka.s, c.width);
    }
    renderPage(c.getContext('2d'), p, nb.kagit, k, { images, bg, paper, hlCanvas: document.createElement('canvas') });
    return c;
  };
  const exportPng = async () => {
    try {
      const { downloadBlob } = await import('../utils/pdfExport');
      const c = await withBusy(() => renderFull(pages[cur], 2), { label: t('nb.exporting') });
      const blob = await new Promise((r) => c.toBlob(r, 'image/png'));
      downloadBlob(blob, `${nb.baslik} - ${t('nb.page')} ${cur + 1}.png`);
    } catch (e) { toast(e.message, { type: 'error' }); }
  };
  const exportPdf = async () => {
    try {
      const { buildPdf, downloadBlob } = await import('../utils/pdfExport');
      const blob = await withBusy(async () => {
        const out = [];
        for (let i = 0; i < pages.length; i++) {
          busyLabel(t('nb.exportingN', { i: i + 1, n: pages.length }));
          const c = await renderFull(pages[i], 1.5);
          const b = await new Promise((r) => c.toBlob(r, 'image/jpeg', 0.86));
          out.push({ jpeg: new Uint8Array(await b.arrayBuffer()), w: c.width, h: c.height });
        }
        return buildPdf(out);
      }, { label: t('nb.exporting'), timeout: 180000 });
      downloadBlob(blob, `${nb.baslik}.pdf`);
    } catch (e) { toast(e.message, { type: 'error' }); }
  };

  const tools = useMemo(() => [
    { id: 'pen', icon: 'pen', label: t('nb.tool.pen'), key: 'P' },
    { id: 'hl', icon: 'highlighter', label: t('nb.tool.hl'), key: 'H' },
    { id: 'eraser', icon: 'eraser', label: t('nb.tool.eraser'), key: 'E' },
    { id: 'lasso', icon: 'lasso', label: t('nb.tool.lasso'), key: 'L' },
    { id: 'text', icon: 'type', label: t('nb.tool.text'), key: 'T' },
    { id: 'hand', icon: 'hand', label: t('nb.tool.hand'), key: t('nb.space') },
  ], [t]);

  if (err) {
    return (
      <div className="ds-empty card">
        <Icon name="alert" size={32} />
        <h3>{err}</h3>
        <Link to="/alan/defterler" className="btn btn--primary btn--sm">{t('nb.backToList')}</Link>
      </div>
    );
  }
  if (!pages || !nb) return <div className="nb-loading"><BrandLoader size={84} /><p>{t('common.loading')}</p></div>;

  const activeColor = tool === 'hl' ? hlColor : color;
  const statusText = { saved: t('nb.saved'), saving: t('nb.saving'), offline: t('nb.offline'), conflict: t('nb.conflict'), error: t('nb.saveError') }[status];
  const hasSel = tool === 'lasso' && selection?.ids.length > 0;

  return (
    <div className="nb">
      <header className="nb-bar">
        <button type="button" className="icon-btn icon-btn--lg" onClick={() => navigate('/alan/defterler')} aria-label={t('nb.backToList')}><Icon name="arrowLeft" size={20} /></button>
        <div className="nb-bar__title">
          <strong title={nb.baslik}>{nb.baslik}</strong>
          <span className={`nb-status nb-status--${status}`} role="status" aria-live="polite">
            <Icon name={status === 'saved' ? 'cloud' : status === 'offline' ? 'cloudOff' : status === 'saving' ? 'loader' : 'alert'} size={13} /> {statusText}
          </span>
        </div>
        <div className="nb-bar__actions">
          <button type="button" className="icon-btn" onClick={doUndo} aria-label={t('nb.undo')} title={`${t('nb.undo')} (Ctrl+Z)`}><Icon name="undo" size={19} /></button>
          <button type="button" className="icon-btn" onClick={doRedo} aria-label={t('nb.redo')} title={`${t('nb.redo')} (Ctrl+Y)`}><Icon name="redo" size={19} /></button>
          <span className="nb-sep" aria-hidden="true" />
          <button type="button" className={`icon-btn ${thumbs ? 'is-on' : ''}`} onClick={() => setThumbs((v) => !v)} aria-pressed={thumbs} aria-label={t('nb.pages')} title={t('nb.pages')}><Icon name="columns" size={19} /></button>
          <details className="nb-more">
            <summary className="icon-btn" aria-label={t('common.more')}><Icon name="more" size={19} /></summary>
            <div className="nb-more__menu">
              {v24 && <button type="button" onClick={(e) => { e.currentTarget.closest('details').open = false; setPaperOpen(true); }}><Icon name="palette" size={16} /> {t('nb.paperSettings')}</button>}
              <button type="button" onClick={exportPdf}><Icon name="download" size={16} /> {t('nb.exportPdf')}</button>
              <button type="button" onClick={exportPng}><Icon name="fileImage" size={16} /> {t('nb.exportPng')}</button>
              <hr />
              <button type="button" onClick={() => movePage(-1)} disabled={cur === 0}><Icon name="arrowUp" size={16} /> {t('nb.moveUp')}</button>
              <button type="button" onClick={() => movePage(1)} disabled={cur === pages.length - 1}><Icon name="arrowDown" size={16} /> {t('nb.moveDown')}</button>
              <button type="button" className="is-danger" onClick={() => setAskDelete(true)}><Icon name="trash" size={16} /> {t('nb.deletePage')}</button>
            </div>
          </details>
        </div>
      </header>

      <div className="nb-tools" role="toolbar" aria-label={t('nb.tools')}>
        <div className="nb-tools__group">
          {tools.map((x) => (
            <button key={x.id} type="button" className={`nb-tool ${tool === x.id ? 'is-on' : ''}`} onClick={() => { setTool(x.id); if (x.id !== 'lasso') setSelection(null); }} aria-pressed={tool === x.id} title={`${x.label} (${x.key})`} aria-label={x.label}>
              <Icon name={x.icon} size={20} />
            </button>
          ))}
          <label className="nb-tool" title={t('nb.tool.image')} aria-label={t('nb.tool.image')}>
            <Icon name="imagePlus" size={20} />
            <input type="file" accept="image/jpeg,image/png,image/webp" hidden onChange={(e) => { addImage(e.target.files?.[0]); e.target.value = ''; }} />
          </label>
        </div>
        {(tool === 'pen' || tool === 'hl' || tool === 'text' || hasSel) && (
          <div className="nb-tools__group nb-colors" aria-label={t('nb.color')}>
            {(tool === 'hl' ? HL_COLORS : COLORS).map((c) => (
              <button key={c} type="button" className={`nb-color ${!hasSel && activeColor === c ? 'is-on' : ''}`} style={{ '--c': c }} onClick={() => { if (hasSel) recolorSelection(c); else if (tool === 'hl') setHlColor(c); else setColor(c); }} aria-label={c} aria-pressed={!hasSel && activeColor === c} />
            ))}
            {tool !== 'hl' && (
              <label className="nb-color nb-color--pick" title={t('nb.customColor')} aria-label={t('nb.customColor')}>
                <Icon name="pipette" size={14} />
                <input type="color" value={color} onChange={(e) => { setColor(e.target.value); if (hasSel) recolorSelection(e.target.value); }} />
              </label>
            )}
          </div>
        )}
        {(tool === 'pen' || tool === 'hl' || tool === 'eraser') && (
          <div className="nb-tools__group" aria-label={t('nb.width')}>
            {WIDTHS.map((w) => (
              <button key={w} type="button" className={`nb-width ${width === w ? 'is-on' : ''}`} onClick={() => setWidth(w)} aria-label={`${t('nb.width')} ${w}`} aria-pressed={width === w}>
                <i style={{ width: w * 2 + 2, height: w * 2 + 2 }} />
              </button>
            ))}
          </div>
        )}
        {tool === 'eraser' && (
          <div className="nb-tools__group nb-seg" role="radiogroup" aria-label={t('nb.eraserMode')}>
            <button type="button" role="radio" aria-checked={eraserMode === 'stroke'} className={eraserMode === 'stroke' ? 'is-on' : ''} onClick={() => setEraserMode('stroke')}>{t('nb.eraser.stroke')}</button>
            <button type="button" role="radio" aria-checked={eraserMode === 'pixel'} className={eraserMode === 'pixel' ? 'is-on' : ''} onClick={() => setEraserMode('pixel')}>{t('nb.eraser.pixel')}</button>
          </div>
        )}
        {tool === 'lasso' && (
          <div className="nb-tools__group nb-seg" role="radiogroup" aria-label={t('nb.selMode')}>
            <button type="button" role="radio" aria-checked={selMode === 'lasso'} className={selMode === 'lasso' ? 'is-on' : ''} onClick={() => setSelMode('lasso')}><Icon name="lasso" size={14} /> {t('nb.sel.lasso')}</button>
            <button type="button" role="radio" aria-checked={selMode === 'rect'} className={selMode === 'rect' ? 'is-on' : ''} onClick={() => setSelMode('rect')}><Icon name="square" size={14} /> {t('nb.sel.rect')}</button>
          </div>
        )}
        {hasSel && (
          <div className="nb-tools__group">
            <button type="button" className="btn btn--outline btn--sm" onClick={duplicateSelection}><Icon name="copy" size={15} /> {t('nb.duplicateSel')}</button>
            <button type="button" className="btn btn--outline btn--sm nb-danger" onClick={deleteSelection}><Icon name="trash" size={15} /> {t('nb.deleteSel', { n: selection.ids.length })}</button>
          </div>
        )}
        <div className="nb-tools__group nb-tools__toggles">
          <button type="button" className={`nb-chip ${autoShape ? 'is-on' : ''}`} onClick={() => setAutoShape((v) => !v)} aria-pressed={autoShape} title={t('nb.autoShapeHint')}><Icon name="spline" size={15} /> {t('nb.autoShape')}</button>
          <button type="button" className={`nb-chip ${penOnly ? 'is-on' : ''}`} onClick={() => setPenOnly((v) => !v)} aria-pressed={penOnly} title={t('nb.penOnlyHint')}><Icon name="pen" size={15} /> {t('nb.penOnly')}</button>
          <span className="nb-zoom">
            <button type="button" className="icon-btn" onClick={() => applyZoom(Math.max(0.5, zoom - 0.25))} aria-label={t('nb.zoomOut')}><Icon name="zoomOut" size={17} /></button>
            <button type="button" className="nb-zoom__v" onClick={() => applyZoom(1)} title={t('nb.zoomReset')}>{Math.round(zoom * 100)}%</button>
            <button type="button" className="icon-btn" onClick={() => applyZoom(Math.min(3, zoom + 0.25))} aria-label={t('nb.zoomIn')}><Icon name="zoomIn" size={17} /></button>
          </span>
        </div>
      </div>

      <div className="nb-body">
        {thumbs && (
          <aside className="nb-thumbs" aria-label={t('nb.pages')}>
            {pages.map((p, i) => (
              <Thumb key={p.id} page={p} kagit={nb.kagit} paper={paper} index={i} active={i === cur} onClick={() => goTo(i)} images={images} bg={bgFor(p)} />
            ))}
            <button type="button" className="nb-thumbs__add" onClick={insertPage}><Icon name="plus" size={18} /> {t('nb.addPage')}</button>
          </aside>
        )}
        <div className={`nb-scroll ${tool === 'hand' ? 'is-hand' : ''}`} ref={scrollRef} onPointerDown={(e) => {
          if (tool !== 'hand' || e.pointerType === 'touch') return;
          const el = scrollRef.current; const sx = e.clientX; const sy = e.clientY; const l0 = el.scrollLeft; const t0 = el.scrollTop;
          const mv = (ev) => { el.scrollLeft = l0 - (ev.clientX - sx); el.scrollTop = t0 - (ev.clientY - sy); };
          const upf = () => { window.removeEventListener('pointermove', mv); window.removeEventListener('pointerup', upf); };
          window.addEventListener('pointermove', mv); window.addEventListener('pointerup', upf);
        }}>
          <div className="nb-pages" style={{ minWidth: cssW + 24 }}>
            {pages.map((p, i) => (
              <PageCanvas
                key={p.id}
                index={i}
                page={p}
                kagit={nb.kagit}
                paper={paper}
                cssW={cssW}
                tool={tool}
                eraserMode={eraserMode}
                selMode={selMode}
                color={tool === 'hl' ? hlColor : color}
                width={width}
                penOnly={penOnly}
                autoShape={autoShape}
                images={images}
                bg={bgFor(p)}
                onCommit={setItems}
                onTextEdit={onTextEdit}
                selection={selection?.pageId === p.id ? selection : null}
                setSelection={setSelection}
                onVisible={onVisible}
                onPenSeen={onPenSeen}
                scrollRef={scrollRef}
              />
            ))}
            <button type="button" className="nb-addpage" onClick={insertPage}><Icon name="filePlus" size={18} /> {t('nb.addPage')}</button>
            {textEdit && <TextBox edit={textEdit} setEdit={setTextEdit} onDone={commitText} scrollRef={scrollRef} cssW={cssW} pages={pages} t={t} />}
          </div>
        </div>
        <div className="nb-pager" aria-live="polite">{t('nb.pageOf', { i: cur + 1, n: pages.length })}</div>
      </div>

      <ConfirmDialog
        open={askDelete}
        title={t('nb.deletePageQ')}
        message={t('nb.deletePageText', { i: cur + 1 })}
        confirmLabel={t('common.delete')}
        danger
        onConfirm={removePage}
        onCancel={() => setAskDelete(false)}
      />
      <Modal open={Boolean(conflict)} onClose={() => {}} title={t('nb.conflictTitle')} size="sm">
        <div className="oa-form">
          <p>{t('nb.conflictText')}</p>
          <div className="oa-form__actions oa-form__actions--stack">
            <button type="button" className="btn btn--primary" onClick={() => resolveConflict(true)}><Icon name="check" size={16} /> {t('nb.keepMine')}</button>
            <button type="button" className="btn btn--outline" onClick={() => resolveConflict(false)}><Icon name="download" size={16} /> {t('nb.loadServer')}</button>
          </div>
        </div>
      </Modal>
      <PaperModal open={paperOpen} onClose={() => setPaperOpen(false)} nb={nb} onChange={changePaper} t={t} />
    </div>
  );
}

/** Kâğıt türü / rengi / kenar boşluğu (deftere uygulanır). */
function PaperModal({ open, onClose, nb, onChange, t }) {
  if (!nb) return null;
  return (
    <Modal open={open} onClose={onClose} title={t('nb.paperSettings')} size="sm">
      <div className="oa-form">
        <span className="ds-label">{t('oa.paper')}</span>
        <div className="nb-seg nb-seg--wrap" role="radiogroup" aria-label={t('oa.paper')}>
          {PAPERS.map((p) => <button key={p} type="button" role="radio" aria-checked={nb.kagit === p} className={nb.kagit === p ? 'is-on' : ''} onClick={() => onChange({ kagit: p })}>{t(`oa.paper.${p}`)}</button>)}
        </div>
        <span className="ds-label">{t('oa.paperColor')}</span>
        <div className="nb-seg nb-seg--wrap" role="radiogroup" aria-label={t('oa.paperColor')}>
          {PAPER_COLORS.map((c) => <button key={c} type="button" role="radio" aria-checked={(nb.oa_kagit_renk || 'beyaz') === c} className={(nb.oa_kagit_renk || 'beyaz') === c ? 'is-on' : ''} onClick={() => onChange({ oa_kagit_renk: c })}><i className={`oa-swatch oa-swatch--${c}`} aria-hidden="true" /> {t(`oa.paperColor.${c}`)}</button>)}
        </div>
        <label className="oa-switch">
          <input type="checkbox" role="switch" checked={Boolean(nb.oa_kenar)} onChange={(e) => onChange({ oa_kenar: e.target.checked })} />
          <span>{t('oa.margin')}</span>
        </label>
        <div className="oa-form__actions"><button type="button" className="btn btn--primary" onClick={onClose}>{t('common.finish')}</button></div>
      </div>
    </Modal>
  );
}

/** Metin kutusu düzenleyicisi: yaz, taşı (tutamaç), genişliği değiştir, renk/boyut/kalın/italik; Bitir ile yerine oturur. */
function TextBox({ edit, setEdit, onDone, scrollRef, cssW, pages, t }) {
  const ref = useRef(null);
  const [origin, setOrigin] = useState(null);
  const k = cssW / PAGE_W;
  useLayoutEffect(() => {
    const i = pages.findIndex((p) => p.id === edit.pageId);
    const pageEl = scrollRef.current?.querySelector(`[data-page="${i}"]`);
    if (!pageEl) return;
    setOrigin({ left: pageEl.offsetLeft, top: pageEl.offsetTop });
    setTimeout(() => { ref.current?.focus(); const v = ref.current?.value || ''; ref.current?.setSelectionRange(v.length, v.length); }, 30);
  }, [edit.pageId, cssW]); // eslint-disable-line react-hooks/exhaustive-deps
  // Yazdıkça yükseklik büyüsün
  useLayoutEffect(() => { const el = ref.current; if (el) { el.style.height = 'auto'; el.style.height = `${el.scrollHeight}px`; } });
  if (!origin) return null;
  const it = edit.item;
  const set = (patch) => setEdit({ ...edit, item: { ...it, ...patch } });
  const drag = (kind) => (e) => {
    e.preventDefault(); e.stopPropagation();
    const sx = e.clientX; const sy = e.clientY; const x0 = it.x; const y0 = it.y; const w0 = it.w;
    const mv = (ev) => {
      const dx = (ev.clientX - sx) / k; const dy = (ev.clientY - sy) / k;
      if (kind === 'move') setEdit((cur) => ({ ...cur, item: { ...cur.item, x: Math.round(Math.max(0, Math.min(PAGE_W - 60, x0 + dx))), y: Math.round(Math.max(0, Math.min(PAGE_H - 40, y0 + dy))) } }));
      else setEdit((cur) => ({ ...cur, item: { ...cur.item, w: Math.round(Math.max(120, Math.min(PAGE_W - cur.item.x, w0 + dx))) } }));
    };
    const upf = () => { window.removeEventListener('pointermove', mv); window.removeEventListener('pointerup', upf); window.removeEventListener('pointercancel', upf); };
    window.addEventListener('pointermove', mv); window.addEventListener('pointerup', upf); window.addEventListener('pointercancel', upf);
  };
  const SW = ['#111827', '#1d4ed8', '#dc2626', '#047857', '#7c3aed', '#ea580c'];
  return (
    <div className="nb-text" style={{ left: origin.left + it.x * k, top: origin.top + it.y * k, width: Math.max(140, it.w * k) }} onPointerDown={(e) => e.stopPropagation()}>
      <div className="nb-text__grip" onPointerDown={drag('move')} title={t('nb.textMove')} aria-label={t('nb.textMove')} role="button" tabIndex={-1}><Icon name="move" size={14} /></div>
      <textarea
        ref={ref}
        value={it.txt}
        onChange={(e) => set({ txt: e.target.value.slice(0, 4000) })}
        onKeyDown={(e) => { if (e.key === 'Escape' || (e.key === 'Enter' && (e.ctrlKey || e.metaKey))) { e.preventDefault(); onDone(); } }}
        style={{ fontSize: it.s * k, color: it.c, fontWeight: it.b ? 700 : 500, fontStyle: it.i ? 'italic' : 'normal' }}
        placeholder={t('nb.typeHere')}
        rows={1}
        aria-label={t('nb.tool.text')}
      />
      <span className="nb-text__resize" onPointerDown={drag('size')} aria-hidden="true" />
      <div className="nb-text__bar" role="toolbar" aria-label={t('nb.tool.text')}>
        {SW.map((c) => <button key={c} type="button" className={`nb-color nb-color--sm ${it.c === c ? 'is-on' : ''}`} style={{ '--c': c }} onClick={() => set({ c })} aria-label={c} aria-pressed={it.c === c} />)}
        <span className="nb-sep" aria-hidden="true" />
        <button type="button" className="icon-btn" onClick={() => set({ s: Math.max(14, it.s - 4) })} aria-label={t('nb.textSmaller')}><Icon name="minus" size={15} /></button>
        <span className="nb-text__size">{it.s}</span>
        <button type="button" className="icon-btn" onClick={() => set({ s: Math.min(96, it.s + 4) })} aria-label={t('nb.textBigger')}><Icon name="plus" size={15} /></button>
        <button type="button" className={`icon-btn ${it.b ? 'is-on' : ''}`} onClick={() => set({ b: !it.b })} aria-pressed={Boolean(it.b)} aria-label={t('doc.bold')}><Icon name="bold" size={15} /></button>
        <button type="button" className={`icon-btn ${it.i ? 'is-on' : ''}`} onClick={() => set({ i: !it.i })} aria-pressed={Boolean(it.i)} aria-label={t('doc.italic')}><Icon name="italic" size={15} /></button>
        {!edit.isNew && <button type="button" className="icon-btn nb-danger" onClick={() => onDone(true)} aria-label={t('common.delete')}><Icon name="trash" size={15} /></button>}
        <button type="button" className="btn btn--primary btn--sm" onClick={() => onDone()}>{t('common.finish')}</button>
      </div>
    </div>
  );
}

/** Sayfa küçük resmi (görünür olunca çizilir). */
function Thumb({ page, kagit, paper, index, active, onClick, images, bg }) {
  const ref = useRef(null);
  const [vis, setVis] = useState(index < 8);
  useEffect(() => {
    const io = new IntersectionObserver(([e]) => setVis(e.isIntersecting), { rootMargin: '300px' });
    if (ref.current) io.observe(ref.current.parentElement);
    return () => io.disconnect();
  }, []);
  useEffect(() => {
    const c = ref.current;
    if (!c || !vis) return undefined;
    const h = setTimeout(() => {
      const k = 0.13;
      c.width = Math.round(PAGE_W * k); c.height = Math.round(PAGE_H * k);
      renderPage(c.getContext('2d'), page, kagit, k, { images, bg, paper });
    }, 120); // çizim sırasında küçük resim her vuruşta değil, kısa bir aradan sonra güncellenir
    return () => clearTimeout(h);
  }, [vis, page, kagit, images, bg, paper]);
  return (
    <button type="button" className={`nb-thumb ${active ? 'is-on' : ''}`} onClick={onClick} aria-current={active ? 'page' : undefined}>
      <canvas ref={ref} aria-hidden="true" />
      <span>{index + 1}</span>
    </button>
  );
}

