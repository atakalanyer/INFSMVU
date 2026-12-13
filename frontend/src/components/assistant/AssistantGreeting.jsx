import { useEffect, useRef, useState } from 'react';
import Icon from '../common/Icon';
import { useAuth } from '../../context/AuthContext';
import { getPref } from '../../lib/prefs';
import { useT } from '../../i18n';

const LAST = 'selam:son';
const PERIODS = { sabah: 4, ogle: 4, aksam: 4, gece: 4 };
const periodOf = (h) => (h >= 5 && h < 11 ? 'sabah' : h >= 11 && h < 17 ? 'ogle' : h >= 17 && h < 22 ? 'aksam' : 'gece');

/**
 * Karşılama ekranı bitince robot asistandan kısa, sıcak, günün saatine uygun selam.
 * YEREL şablonlar (Gemini çağrısı yok, kota harcamaz, kişisel veri hiçbir yere gönderilmez); art arda aynı şablon çıkmaz.
 * Birkaç saniye sonra kendiliğinden kapanır (üstüne gelince bekler), tıklanınca asistan açılır. Ayarlar > Görünüm'den kapatılır.
 */
export default function AssistantGreeting() {
  const { user } = useAuth();
  const { t } = useT();
  const [msg, setMsg] = useState(null);
  const [out, setOut] = useState(false);
  const timer = useRef(null);

  useEffect(() => {
    const show = () => {
      if (getPref('selam') === 'kapali' || !user) return;
      const p = periodOf(new Date().getHours());
      let last = ''; try { last = localStorage.getItem(LAST) || ''; } catch { /* yoksay */ }
      const options = Array.from({ length: PERIODS[p] }, (_, i) => `${p}.${i + 1}`).filter((k) => k !== last);
      const key = options[Math.floor(Math.random() * options.length)];
      try { localStorage.setItem(LAST, key); } catch { /* yoksay */ }
      const ad = (user.name || '').trim().split(/\s+/)[0] || '';
      setOut(false);
      setMsg({ title: t(`hello.${p}.title`, { ad }), text: t(`hello.${key}`, { ad }) });
    };
    window.addEventListener('karsilama:bitti', show);
    return () => window.removeEventListener('karsilama:bitti', show);
  }, [user, t]);

  const hide = () => { setOut(true); setTimeout(() => setMsg(null), 300); };
  const arm = (ms = 7000) => { clearTimeout(timer.current); timer.current = setTimeout(hide, ms); };
  useEffect(() => { if (msg) arm(); return () => clearTimeout(timer.current); }, [msg]); // eslint-disable-line react-hooks/exhaustive-deps

  if (!msg) return null;
  return (
    <div className={`ast-hello ${out ? 'is-out' : ''}`} role="status" aria-live="polite"
      onMouseEnter={() => clearTimeout(timer.current)} onMouseLeave={() => arm(3000)}
      onClick={() => { window.dispatchEvent(new Event('asistan:ac')); hide(); }}>
      <span className="ast-hello__txt">
        <strong>{msg.title}</strong>
        <span>{msg.text}</span>
      </span>
      <button type="button" className="ast-hello__x" onClick={(e) => { e.stopPropagation(); hide(); }} aria-label={t('common.close')}><Icon name="x" size={15} /></button>
    </div>
  );
}
