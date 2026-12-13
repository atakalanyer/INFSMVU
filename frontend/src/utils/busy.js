/**
 * Marka yükleme perdesi (tam ekran, ortada logo + dönen halka). YALNIZCA gerçek bekleme anlarında:
 * giriş, kayıt, gönderi/proje paylaşma, dosya yükleme…  SAHTE BEKLETME YOK: perde tam olarak işlem sürdüğü kadar
 * açık kalır, iş bitince hemen kapanır (işlem hiç bekletilmez). Çok kısa işlemlerde göz kırpmasın diye perde ancak
 * işlem `delay` ms'yi (varsayılan 200) geçerse belirir. İşlem zaman aşımına uğrarsa anlaşılır hata fırlatır.
 *
 *   await withBusy(() => supabase.from(...).insert(...), { label: t('busy.sharing') })
 */
import { t } from '../i18n';

let seq = 0;
export class BusyTimeoutError extends Error {}

export async function withBusy(task, { label = '', timeout = 45000, delay = 200 } = {}) {
  const id = ++seq;
  let shown = false;
  const showTimer = setTimeout(() => { shown = true; window.dispatchEvent(new CustomEvent('mesgul:goster', { detail: { id, label } })); }, delay);
  let timer;
  try {
    const run = Promise.resolve().then(() => (typeof task === 'function' ? task() : task));
    const limit = new Promise((_, rej) => { timer = setTimeout(() => rej(new BusyTimeoutError(t('busy.timeout'))), timeout); });
    return await Promise.race([run, limit]);
  } finally {
    clearTimeout(timer);
    clearTimeout(showTimer);
    if (shown) window.dispatchEvent(new CustomEvent('mesgul:gizle', { detail: { id } }));
  }
}

/** Perdenin üstündeki yazıyı işlem sırasında güncelle (ör. "Yükleniyor %40"). */
export function busyLabel(label) {
  window.dispatchEvent(new CustomEvent('mesgul:yazi', { detail: { label } }));
}
