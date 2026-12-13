/**
 * Öğrenci Alanım veri katmanı (ek-22 + ek-24). Her şey yalnızca sahibine açıktır (RLS + özel kova + imzalı bağlantı).
 * Tablolar: oa_klasorler, oa_defterler, oa_sayfalar, oa_belgeler, oa_dosyalar · Kova: oa-dosyalar
 * Ders programı (oa_dersler / oa_hatirlaticilar) arayüzden kaldırıldı; tablolar ve veri veritabanında durur.
 *
 * ÇAKIŞMA TASARIMI: her kayıt "bildiğim sürüm (taban) + istemci kimliği" ile gider (oa_sayfa_kaydet / oa_belge_kaydet).
 * Sunucu yalnızca BAŞKA bir istemci araya yazdıysa çakışma döner; kendi kayıtlarımız asla çakışma sayılmaz.
 */
import { supabase, errText } from './supabase';

import { t as tt } from '../i18n';
export const BUCKET = 'oa-dosyalar';
export const MAX_FILE = 25 * 1024 * 1024;
export const PAPERS = ['cizgili', 'kareli', 'noktali', 'bos'];
export const PAPER_COLORS = ['beyaz', 'krem', 'koyu'];
export const COVERS = ['#a3162f', '#13254a', '#1d4ed8', '#047857', '#6d28d9', '#c2410c', '#b7791f', '#334155'];
export const FOLDER_ICONS = ['folder', 'book', 'flask', 'calculator', 'palette', 'globe', 'code', 'music', 'briefcase', 'star'];
export const PAGE_W = 1000;
export const PAGE_H = 1414; // A4 oranı
export const TRASH_DAYS = 30;
export const PAGE_MAX_BYTES = 1400 * 1024; // sunucu sınırı 1.5 MB (pg_column_size); güvenlik payı
export const DOC_MAX_BYTES = 2 * 1024 * 1024;

/* ---------------- İstemci (sekme) kimliği ---------------- */
const rand = () => {
  try { return crypto.randomUUID().replace(/-/g, '').slice(0, 24); } catch { return Math.random().toString(36).slice(2) + Date.now().toString(36); }
};
let CLIENT = null;
/**
 * Her sekmenin kalıcı kimliği: sayfa yenilense de aynı kalır (sessionStorage); iki sekme farklıdır.
 * "Sekmeyi çoğalt" sessionStorage'ı kopyalar → BroadcastChannel ile aynı kimliği taşıyan ikinci sekme yeni kimlik alır.
 */
export function clientId() {
  if (CLIENT) return CLIENT;
  try { CLIENT = sessionStorage.getItem('oa:istemci'); } catch { /* yoksay */ }
  if (!CLIENT || !/^[A-Za-z0-9_-]{6,64}$/.test(CLIENT)) CLIENT = `t${rand()}`;
  try { sessionStorage.setItem('oa:istemci', CLIENT); } catch { /* yoksay */ }
  try {
    const ch = new BroadcastChannel('oa-istemci');
    ch.onmessage = (e) => {
      if (e.data?.q === CLIENT) ch.postMessage({ taken: CLIENT });
      else if (e.data?.taken === CLIENT && CLIENT_FRESH) { CLIENT = `t${rand()}`; try { sessionStorage.setItem('oa:istemci', CLIENT); } catch { /* */ } }
    };
    ch.postMessage({ q: CLIENT });
    setTimeout(() => { CLIENT_FRESH = false; }, 1500);
  } catch { /* eski tarayıcı */ }
  return CLIENT;
}
let CLIENT_FRESH = true;

/** İzin verilen türler: uzantı → { mime, imza (ilk baytlar), tür etiketi } */
export const FILE_TYPES = {
  pdf: { mime: 'application/pdf', magic: [[0x25, 0x50, 0x44, 0x46]], kind: 'pdf' },
  doc: { mime: 'application/msword', magic: [[0xd0, 0xcf, 0x11, 0xe0]], kind: 'word' },
  docx: { mime: 'application/vnd.openxmlformats-officedocument.wordprocessingml.document', magic: [[0x50, 0x4b, 0x03, 0x04]], kind: 'word' },
  ppt: { mime: 'application/vnd.ms-powerpoint', magic: [[0xd0, 0xcf, 0x11, 0xe0]], kind: 'slides' },
  pptx: { mime: 'application/vnd.openxmlformats-officedocument.presentationml.presentation', magic: [[0x50, 0x4b, 0x03, 0x04]], kind: 'slides' },
  xls: { mime: 'application/vnd.ms-excel', magic: [[0xd0, 0xcf, 0x11, 0xe0]], kind: 'sheet' },
  xlsx: { mime: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet', magic: [[0x50, 0x4b, 0x03, 0x04]], kind: 'sheet' },
  txt: { mime: 'text/plain', magic: null, kind: 'text' },
  jpg: { mime: 'image/jpeg', magic: [[0xff, 0xd8, 0xff]], kind: 'image' },
  jpeg: { mime: 'image/jpeg', magic: [[0xff, 0xd8, 0xff]], kind: 'image' },
  png: { mime: 'image/png', magic: [[0x89, 0x50, 0x4e, 0x47]], kind: 'image' },
  webp: { mime: 'image/webp', magic: [[0x52, 0x49, 0x46, 0x46]], kind: 'image' },
};
export const ACCEPT = Object.keys(FILE_TYPES).map((e) => `.${e}`).join(',');
export const extOf = (name) => (String(name).match(/\.([A-Za-z0-9]{1,5})$/)?.[1] || '').toLowerCase();
export const kindOf = (name) => FILE_TYPES[extOf(name)]?.kind || 'text';

/** Dosyayı yüklemeden önce denetle: uzantı izinli mi, MIME uyumlu mu, ilk baytlar türüyle uyuşuyor mu (sahte uzantı engeli). */
export async function checkFile(file) {
  const ext = extOf(file.name);
  const t = FILE_TYPES[ext];
  if (!t) throw new Error(tt('oae.type'));
  if (file.size <= 0) throw new Error(tt('oae.empty'));
  if (file.size > MAX_FILE) throw new Error(tt('oae.max25'));
  if (file.type && file.type !== t.mime && !(ext === 'txt' && file.type.startsWith('text/'))) {
    if (!/^(application\/octet-stream|application\/zip|application\/x-zip-compressed)?$/.test(file.type)) {
      throw new Error(tt('oae.typeMismatch'));
    }
  }
  if (t.magic) {
    const head = new Uint8Array(await file.slice(0, 8).arrayBuffer());
    const ok = t.magic.some((sig) => sig.every((b, i) => head[i] === b));
    if (!ok) throw new Error(tt('oae.contentMismatch'));
  } else {
    const head = new Uint8Array(await file.slice(0, 512).arrayBuffer());
    if (head.some((b) => b === 0)) throw new Error(tt('oae.binary'));
  }
  return { ext, mime: t.mime, kind: t.kind };
}

/** Görseli küçült ve JPEG'e çevir (Free plan depolaması için). */
export async function compressImage(file, { max = 2200, quality = 0.85 } = {}) {
  if (!/^image\/(jpeg|png|webp)$/.test(file.type) || file.size < 400 * 1024) return file;
  const bmp = await createImageBitmap(file).catch(() => null);
  if (!bmp) return file;
  const k = Math.min(1, max / Math.max(bmp.width, bmp.height));
  const c = document.createElement('canvas');
  c.width = Math.round(bmp.width * k); c.height = Math.round(bmp.height * k);
  const g = c.getContext('2d');
  g.fillStyle = '#fff'; g.fillRect(0, 0, c.width, c.height);
  g.drawImage(bmp, 0, 0, c.width, c.height);
  const blob = await new Promise((r) => c.toBlob(r, 'image/jpeg', quality));
  if (!blob || blob.size >= file.size) return file;
  return new File([blob], file.name.replace(/\.(png|webp|jpe?g)$/i, '') + '.jpg', { type: 'image/jpeg' });
}

const fail = (error, fb) => { throw new Error(errText(error, fb)); };
const missingFn = (e) => e && (e.code === 'PGRST202' || e.code === '42883' || /could not find the function|does not exist/i.test(e.message || ''));

/* ---------------- Hazırlık ---------------- */
let readyCache = null;
/** ek-22 çalıştırıldı mı? */
export async function oaReady() {
  if (readyCache !== null) return readyCache;
  const { error } = await supabase.from('oa_defterler').select('id', { head: true, count: 'exact' }).limit(1);
  readyCache = !error;
  return readyCache;
}
let v24Cache = null;
/** ek-24 çalıştırıldı mı? (Belgeler, çöp kutusu, sabitleme, kâğıt rengi) */
export async function oaV24() {
  if (v24Cache !== null) return v24Cache;
  const { error } = await supabase.from('oa_belgeler').select('id', { head: true, count: 'exact' }).limit(1);
  v24Cache = !error;
  return v24Cache;
}
const live = (q, v24, col = 'oa_silindi_at') => (v24 ? q.is(col, null) : q);

/* ---------------- Klasörler ---------------- */
export async function listFolders() {
  const { data, error } = await supabase.from('oa_klasorler').select('*').order('sira').order('created_at');
  if (error) fail(error, tt('oae.foldersLoad'));
  return data || [];
}
export async function createFolder({ ad, renk, kapak }) {
  const row = { ad: ad.trim().slice(0, 60), renk };
  if (kapak && (await oaV24())) row.oa_kapak = kapak;
  const { data, error } = await supabase.from('oa_klasorler').insert(row).select().single();
  if (error) fail(error, tt('oae.folderCreate'));
  return data;
}
export async function updateFolder(id, patch) {
  const p = { ...patch };
  if ('kapak' in p) { if (await oaV24()) p.oa_kapak = p.kapak; delete p.kapak; }
  const { error } = await supabase.from('oa_klasorler').update(p).eq('id', id);
  if (error) fail(error, tt('oae.folderUpdate'));
}
/** Klasör silinir; içindekiler silinmez, "klasörsüz"e düşer (veritabanı: on delete set null). */
export async function deleteFolder(id) {
  const { error } = await supabase.from('oa_klasorler').delete().eq('id', id);
  if (error) fail(error, tt('oae.folderDelete'));
}

/* ---------------- Defterler ---------------- */
export async function listNotebooks() {
  const v24 = await oaV24();
  const { data, error } = await live(supabase.from('oa_defterler').select('*'), v24).order('sira').order('updated_at', { ascending: false });
  if (error) fail(error, tt('oae.nbsLoad'));
  return data || [];
}
export async function getNotebook(id) {
  const { data, error } = await supabase.from('oa_defterler').select('*').eq('id', id).maybeSingle();
  if (error) fail(error, tt('oae.nbLoad'));
  return data;
}
export async function createNotebook({ baslik, kagit, kapak_renk, klasor_id = null, renk = 'beyaz', kenar = false }) {
  const row = { baslik: baslik.trim().slice(0, 80), kagit, kapak_renk, klasor_id };
  if (await oaV24()) { row.oa_kagit_renk = renk; row.oa_kenar = kenar; }
  const { data, error } = await supabase.from('oa_defterler').insert(row).select().single();
  if (error) fail(error, tt('oae.nbCreate'));
  const { error: e2 } = await supabase.from('oa_sayfalar').insert({ defter_id: data.id, sira: 0 });
  if (e2) fail(e2, tt('oae.pageCreate'));
  return data;
}
export async function updateNotebook(id, patch) {
  const { error } = await supabase.from('oa_defterler').update(patch).eq('id', id);
  if (error) fail(error, tt('oae.nbUpdate'));
}
/** Defteri çoğalt: tüm sayfalar kopyalanır (görseller ortak kullanılır; silmede korunur). */
export async function duplicateNotebook(n, suffix = ' (kopya)') {
  const { data: pages, error } = await supabase.from('oa_sayfalar').select('sira,veri,arka').eq('defter_id', n.id).order('sira');
  if (error) fail(error, tt('oae.nbCopy'));
  const row = { baslik: (n.baslik + suffix).slice(0, 80), kagit: n.kagit, kapak_renk: n.kapak_renk, klasor_id: n.klasor_id };
  if ('oa_kagit_renk' in n) { row.oa_kagit_renk = n.oa_kagit_renk; row.oa_kenar = n.oa_kenar; }
  const { data, error: e1 } = await supabase.from('oa_defterler').insert(row).select().single();
  if (e1) fail(e1, tt('oae.nbCopy'));
  const rows = (pages || []).map((p) => ({ defter_id: data.id, sira: p.sira, veri: p.veri, arka: p.arka }));
  for (let i = 0; i < rows.length; i += 20) {
    const { error: e2 } = await supabase.from('oa_sayfalar').insert(rows.slice(i, i + 20));
    if (e2) fail(e2, tt('oae.pagesCopy'));
  }
  return data;
}
/** Kalıcı silme: defterin görselleri / PDF arka planı da silinir (başka yerde kullanılmıyorsa). */
export async function deleteNotebook(id) {
  const { data: pages } = await supabase.from('oa_sayfalar').select('veri,arka').eq('defter_id', id);
  const fileIds = new Set();
  (pages || []).forEach((p) => {
    if (p.arka?.dosya) fileIds.add(p.arka.dosya);
    (p.veri?.items || []).forEach((it) => { if (it.t === 'img' && it.dosya) fileIds.add(it.dosya); });
  });
  const { error } = await supabase.from('oa_defterler').delete().eq('id', id);
  if (error) fail(error, 'Defter silinemedi.');
  for (const f of fileIds) {
    const { data: used } = await supabase.rpc('oa_dosya_kullanimda', { p_dosya: f, p_haric_defter: id });
    if (used !== true) await deleteFile(f).catch(() => {});
  }
}

/* ---------------- Sayfalar ---------------- */
export async function listPages(defterId) {
  const { data, error } = await supabase.from('oa_sayfalar').select('id,sira,veri,arka,surum,updated_at').eq('defter_id', defterId).order('sira');
  if (error) fail(error, tt('oae.pagesLoad'));
  return data || [];
}
export async function addPage(defterId, sira, veri = null) {
  const row = { defter_id: defterId, sira };
  if (veri) row.veri = veri;
  const { data, error } = await supabase.from('oa_sayfalar').insert(row).select('id,sira,veri,arka,surum,updated_at').single();
  if (error) fail(error, 'Sayfa eklenemedi.');
  return data;
}
export async function reorderPages(pages) {
  await Promise.all(pages.map((p, i) => (p.sira === i ? null : supabase.from('oa_sayfalar').update({ sira: i }).eq('id', p.id))));
}
export async function deletePage(id) {
  const { error } = await supabase.from('oa_sayfalar').delete().eq('id', id);
  if (error) fail(error, 'Sayfa silinemedi.');
}
export async function getPage(id) {
  const { data, error } = await supabase.from('oa_sayfalar').select('id,sira,veri,arka,surum,updated_at').eq('id', id).maybeSingle();
  if (error) fail(error, tt('oae.pageLoad'));
  return data;
}
/**
 * Sayfayı kaydet. Dönüş: { ok:true, surum } | { conflict:true, server:{ veri, surum } } | { gone:true }
 * ek-24 yoksa eski yönteme (yalnız beklenen sürüm hâlâ geçerliyse yaz) düşer.
 */
export async function savePage(id, veri, taban) {
  const { data, error } = await supabase.rpc('oa_sayfa_kaydet', { p_id: id, p_veri: veri, p_taban: taban, p_istemci: clientId() });
  if (!error) {
    if (data?.ok) return { ok: true, surum: data.surum };
    if (data?.cakisma) return { conflict: true, server: { veri: data.veri, surum: data.surum } };
    return { gone: true };
  }
  if (!missingFn(error)) fail(error, 'Sayfa kaydedilemedi.');
  const r = await supabase.from('oa_sayfalar').update({ veri }).eq('id', id).eq('surum', taban).select('surum');
  if (r.error) fail(r.error, 'Sayfa kaydedilemedi.');
  if (r.data?.length) return { ok: true, surum: r.data[0].surum };
  const s = await getPage(id);
  return s ? { conflict: true, server: { veri: s.veri, surum: s.surum } } : { gone: true };
}

/* ---------------- Belgeler (ek-24) ---------------- */
const DOC_COLS = 'id,baslik,kelime,yerlesim,surum,sabit,son_acilis,klasor_id,created_at,updated_at,silindi_at';
export async function listDocs() {
  if (!(await oaV24())) return [];
  const { data, error } = await supabase.from('oa_belgeler').select(DOC_COLS).is('silindi_at', null).order('updated_at', { ascending: false });
  if (error) fail(error, tt('oae.docsLoad'));
  return data || [];
}
export async function getDoc(id) {
  const { data, error } = await supabase.from('oa_belgeler').select('*').eq('id', id).maybeSingle();
  if (error) fail(error, tt('oae.docLoad'));
  return data;
}
export async function createDoc({ baslik = tt('oae.untitled'), klasor_id = null, govde = '<p></p>', yerlesim = 'a4' } = {}) {
  const { data, error } = await supabase.from('oa_belgeler').insert({ baslik: baslik.trim().slice(0, 120) || tt('oae.untitled'), klasor_id, govde, yerlesim }).select(DOC_COLS).single();
  if (error) fail(error, tt('oae.docCreate'));
  return data;
}
export async function updateDoc(id, patch) {
  const { error } = await supabase.from('oa_belgeler').update(patch).eq('id', id);
  if (error) fail(error, tt('oae.docUpdate'));
}
export async function saveDoc(id, { baslik, govde, kelime }, taban) {
  if (new Blob([govde]).size > DOC_MAX_BYTES) throw new Error(tt('oae.docTooBig'));
  const { data, error } = await supabase.rpc('oa_belge_kaydet', { p_id: id, p_baslik: baslik, p_govde: govde, p_kelime: kelime, p_taban: taban, p_istemci: clientId() });
  if (error) fail(error, 'Belge kaydedilemedi.');
  if (data?.ok) return { ok: true, surum: data.surum };
  if (data?.cakisma) return { conflict: true, server: { baslik: data.baslik, govde: data.govde, surum: data.surum } };
  return { gone: true };
}
export async function duplicateDoc(d, suffix = ' (kopya)') {
  const full = await getDoc(d.id);
  return createDoc({ baslik: (full.baslik + suffix).slice(0, 120), klasor_id: full.klasor_id, govde: full.govde, yerlesim: full.yerlesim });
}
export async function deleteDoc(id) {
  const full = await getDoc(id).catch(() => null);
  const ids = [...String(full?.govde || '').matchAll(/data-dosya="([0-9a-f-]{36})"/g)].map((m) => m[1]);
  const { error } = await supabase.from('oa_belgeler').delete().eq('id', id);
  if (error) fail(error, 'Belge silinemedi.');
  for (const f of new Set(ids)) {
    const { data: used } = await supabase.rpc('oa_dosya_kullanimda', { p_dosya: f, p_haric_belge: id });
    if (used !== true) await deleteFile(f).catch(() => {});
  }
}

/* ---------------- Sabitleme ve çöp kutusu (ek-24) ---------------- */
const TABLE = { defter: 'oa_defterler', belge: 'oa_belgeler', dosya: 'oa_dosyalar' };
const PIN_COL = { defter: 'oa_sabit', belge: 'sabit', dosya: 'oa_sabit' };
const DEL_COL = { defter: 'oa_silindi_at', belge: 'silindi_at', dosya: 'oa_silindi_at' };
export async function setPinned(kind, id, on) {
  const { error } = await supabase.from(TABLE[kind]).update({ [PIN_COL[kind]]: on }).eq('id', id);
  if (error) fail(error, 'Sabitlenemedi.');
}
export const isPinned = (kind, row) => Boolean(row?.[PIN_COL[kind]]);
export async function moveToTrash(kind, id) {
  if (!(await oaV24())) return permanentDelete(kind, id);
  const { error } = await supabase.from(TABLE[kind]).update({ [DEL_COL[kind]]: new Date().toISOString() }).eq('id', id);
  if (error) fail(error, tt('oae.trashMove'));
  return 'trash';
}
export async function restoreFromTrash(kind, id) {
  const { error } = await supabase.from(TABLE[kind]).update({ [DEL_COL[kind]]: null }).eq('id', id);
  if (error) fail(error, tt('oae.restore'));
}
export async function permanentDelete(kind, id) {
  if (kind === 'defter') await deleteNotebook(id);
  else if (kind === 'belge') await deleteDoc(id);
  else await deleteFile(id);
  return 'deleted';
}
export async function listTrash() {
  if (!(await oaV24())) return [];
  const [a, b, c] = await Promise.all([
    supabase.from('oa_defterler').select('id,baslik,kapak_renk,oa_silindi_at').not('oa_silindi_at', 'is', null),
    supabase.from('oa_belgeler').select('id,baslik,silindi_at').not('silindi_at', 'is', null),
    supabase.from('oa_dosyalar').select('id,ad,boyut,oa_silindi_at').eq('tur', 'dosya').not('oa_silindi_at', 'is', null),
  ]);
  const err = a.error || b.error || c.error;
  if (err) fail(err, tt('oae.trashLoad'));
  return [
    ...(a.data || []).map((x) => ({ kind: 'defter', id: x.id, ad: x.baslik, at: x.oa_silindi_at, renk: x.kapak_renk })),
    ...(b.data || []).map((x) => ({ kind: 'belge', id: x.id, ad: x.baslik, at: x.silindi_at })),
    ...(c.data || []).map((x) => ({ kind: 'dosya', id: x.id, ad: x.ad, at: x.oa_silindi_at, boyut: x.boyut })),
  ].sort((x, y) => y.at.localeCompare(x.at));
}
/** 30 günden eski çöpü kalıcı siler (Öğrenci Alanım açılınca sessizce). */
export async function purgeOldTrash() {
  try {
    const cutoff = Date.now() - TRASH_DAYS * 864e5;
    const items = (await listTrash()).filter((x) => new Date(x.at).getTime() < cutoff);
    for (const it of items) await permanentDelete(it.kind, it.id).catch(() => {});
    return items.length;
  } catch { return 0; }
}

/* ---------------- Dosyalar ---------------- */
export async function usage() {
  const { data, error } = await supabase.rpc('oa_kullanim');
  if (error) return null;
  return data;
}
export async function listFiles() {
  const v24 = await oaV24();
  const { data, error } = await live(supabase.from('oa_dosyalar').select('*').eq('tur', 'dosya'), v24).order('created_at', { ascending: false });
  if (error) fail(error, tt('oae.filesLoad'));
  return data || [];
}

/** Depolamaya ilerleme bilgisiyle yükleme (XHR; supabase-js yüklemesi ilerleme vermez). */
async function putWithProgress(yol, file, mime, onProgress) {
  const { data: s } = await supabase.auth.getSession();
  const token = s?.session?.access_token;
  const base = import.meta.env.VITE_SUPABASE_URL;
  const anon = import.meta.env.VITE_SUPABASE_ANON_KEY;
  if (!token || !base || typeof XMLHttpRequest === 'undefined') {
    const up = await supabase.storage.from(BUCKET).upload(yol, file, { contentType: mime, upsert: false, cacheControl: '3600' });
    if (up.error) throw up.error;
    return;
  }
  await new Promise((resolve, reject) => {
    const x = new XMLHttpRequest();
    x.open('POST', `${base}/storage/v1/object/${BUCKET}/${yol.split('/').map(encodeURIComponent).join('/')}`);
    x.setRequestHeader('authorization', `Bearer ${token}`);
    x.setRequestHeader('apikey', anon);
    x.setRequestHeader('content-type', mime);
    x.setRequestHeader('cache-control', 'max-age=3600');
    x.setRequestHeader('x-upsert', 'false');
    x.upload.onprogress = (e) => { if (e.lengthComputable) onProgress?.(0.1 + 0.8 * (e.loaded / e.total)); };
    x.onload = () => (x.status >= 200 && x.status < 300 ? resolve() : reject(new Error(x.status === 413 ? tt('oae.tooBig') : tt('oae.upload'))));
    x.onerror = () => reject(new Error(tt('oae.net')));
    x.send(file);
  });
}

/** Güvenli yükleme: denetle → (görselse küçült) → yer ayır (kota) → özel kovaya yükle (ilerlemeli) → doğrula. */
export async function uploadFile(file0, { klasor = null, tur = 'dosya', onProgress } = {}) {
  let file = file0;
  const info = await checkFile(file);
  if (info.kind === 'image') { file = await compressImage(file); }
  const ext = extOf(file.name);
  const mime = FILE_TYPES[ext]?.mime || info.mime;
  const { data: res, error } = await supabase.rpc('oa_dosya_ayir', { p_ad: file.name, p_mime: mime, p_boyut: file.size, p_klasor: klasor, p_tur: tur });
  if (error) fail(error, tt('oae.uploadStart'));
  onProgress?.(0.08);
  try {
    await putWithProgress(res.yol, file, mime, onProgress);
  } catch (e) {
    await supabase.from('oa_dosyalar').delete().eq('id', res.id);
    throw new Error(errText(e, tt('oae.upload')));
  }
  onProgress?.(0.95);
  const { data: v } = await supabase.rpc('oa_dosya_dogrula', { p_id: res.id });
  if (!v?.ok) {
    await supabase.storage.from(BUCKET).remove([res.yol]);
    await supabase.from('oa_dosyalar').delete().eq('id', res.id);
    throw new Error(tt('oae.verify'));
  }
  onProgress?.(1);
  return { id: res.id, yol: res.yol, ad: file.name, mime, boyut: file.size };
}
export async function renameFile(id, ad) {
  const { error } = await supabase.from('oa_dosyalar').update({ ad: ad.trim().slice(0, 200) }).eq('id', id);
  if (error) fail(error, tt('oae.rename'));
}
export async function moveFile(id, klasor_id) {
  const { error } = await supabase.from('oa_dosyalar').update({ klasor_id }).eq('id', id);
  if (error) fail(error, tt('oae.move'));
}
export async function deleteFile(id) {
  const { data } = await supabase.from('oa_dosyalar').select('yol').eq('id', id).maybeSingle();
  if (data?.yol) await supabase.storage.from(BUCKET).remove([data.yol]);
  const { error } = await supabase.from('oa_dosyalar').delete().eq('id', id);
  if (error) fail(error, tt('oae.delete'));
}
const signedCache = new Map();
/** Yalnızca sahibine, kısa süreli imzalı bağlantı. */
export async function signedUrl(idOrPath, { download = false, name } = {}) {
  let yol = idOrPath;
  if (!String(idOrPath).includes('/')) {
    const { data } = await supabase.from('oa_dosyalar').select('yol,ad').eq('id', idOrPath).maybeSingle();
    if (!data) throw new Error(tt('oae.notFound'));
    yol = data.yol; name = name || data.ad;
  }
  const key = `${yol}|${download}`;
  const hit = signedCache.get(key);
  if (hit && hit.exp > Date.now()) return hit.url;
  const { data, error } = await supabase.storage.from(BUCKET).createSignedUrl(yol, 600, download ? { download: name || true } : undefined);
  if (error) fail(error, tt('oae.link'));
  signedCache.set(key, { url: data.signedUrl, exp: Date.now() + 540_000 });
  return data.signedUrl;
}
export async function cleanupPending() { await supabase.rpc('oa_temizle').then(() => {}, () => {}); }

export function fmtBytes(n) {
  if (!n && n !== 0) return '';
  if (n < 1024) return `${n} B`;
  if (n < 1024 * 1024) return `${(n / 1024).toFixed(0)} KB`;
  return `${(n / 1024 / 1024).toFixed(n < 10 * 1024 * 1024 ? 1 : 0)} MB`;
}
