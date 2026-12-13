/**
 * Küçük IndexedDB sarmalayıcı (kütüphanesiz): çevrimdışı defter taslakları.
 * Gizli pencerede / engellenmişse sessizce çalışmaz (null döner); site bozulmaz.
 */
const DB = 'fsm-ogrenci-alani';
const STORE = 'taslak';
let dbp = null;
function open() {
  if (dbp) return dbp;
  dbp = new Promise((resolve) => {
    try {
      const req = indexedDB.open(DB, 1);
      req.onupgradeneeded = () => req.result.createObjectStore(STORE);
      req.onsuccess = () => resolve(req.result);
      req.onerror = () => resolve(null);
    } catch { resolve(null); }
  });
  return dbp;
}
async function tx(mode, fn) {
  const db = await open();
  if (!db) return null;
  return new Promise((resolve) => {
    try {
      const t = db.transaction(STORE, mode);
      const r = fn(t.objectStore(STORE));
      t.oncomplete = () => resolve(r?.result ?? null);
      t.onerror = () => resolve(null);
    } catch { resolve(null); }
  });
}
export const draftGet = (key) => tx('readonly', (s) => s.get(key));
export const draftSet = (key, val) => tx('readwrite', (s) => s.put(val, key));
export const draftDel = (key) => tx('readwrite', (s) => s.delete(key));
