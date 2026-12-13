/**
 * Sayfa kaydırma kilidi (sayaçlı). Üst üste açılan pencereler (ör. profil penceresi + fotoğraf düzenleyici)
 * her biri kendi kilidini alır; en son kilit bırakılınca sayfa mutlaka açılır — "site donuyor" hatasını önler.
 */
let count = 0;
export function lockScroll() {
  count += 1;
  document.body.style.overflow = 'hidden';
  let done = false;
  return () => {
    if (done) return;
    done = true;
    count = Math.max(0, count - 1);
    if (count === 0) document.body.style.overflow = '';
  };
}
