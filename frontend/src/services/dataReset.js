/**
 * Yerel veri sıfırlama.
 * Hesaplar, oturum, kulüp etkinlikleri/başvuruları ve paylaşımlar tarayıcıda (localStorage) tutulur.
 * DATA_VERSION değiştirilirse siteyi açan HER tarayıcıda bu veriler bir kez silinir (herkes yeniden kayıt olur).
 * İleride tekrar sıfırlamak istersen yalnızca aşağıdaki değeri değiştirip siteyi yeniden yayınla.
 */
const DATA_VERSION = '2026-11-08-1';
const VERSION_KEY = 'fsmvu_data_version';

export function resetLocalDataIfNeeded() {
  try {
    if (localStorage.getItem(VERSION_KEY) === DATA_VERSION) return;

    const stale = [];
    for (let i = 0; i < localStorage.length; i += 1) {
      const key = localStorage.key(i);
      if (key && (key.startsWith('fsmvu_') || key === 'token')) stale.push(key);
    }
    stale.forEach((key) => localStorage.removeItem(key));
    localStorage.setItem(VERSION_KEY, DATA_VERSION);
  } catch {
    /* depolama kapalıysa yoksay */
  }
}
