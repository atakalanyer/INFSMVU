/**
 * Küçük bildirim balonu: toast('Kaydedildi') · toast('Hata', { type: 'error' }) · toast('…', { action: { label, to } })
 * Ekranın altında belirir, birkaç saniyede kaybolur. Ekran okuyucular duyurur.
 */
export function toast(message, { type = 'success', action = null, duration = 3200 } = {}) {
  if (typeof window === 'undefined' || !message) return;
  window.dispatchEvent(new CustomEvent('toast:goster', { detail: { message, type, action, duration, id: Date.now() + Math.random() } }));
}
