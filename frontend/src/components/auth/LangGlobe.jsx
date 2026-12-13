import { useEffect, useRef, useState } from 'react';
import Icon from '../common/Icon';
import { LANGS, useT } from '../../i18n';

/** Giriş ekranında küçük, rahatsız etmeyen dil seçici (küre simgesi). Asıl dil ayarı: Ayarlar > Dil. */
export default function LangGlobe() {
  const { lang, setLang, t } = useT();
  const [open, setOpen] = useState(false);
  const ref = useRef(null);
  useEffect(() => {
    if (!open) return undefined;
    const close = (e) => { if (!ref.current?.contains(e.target)) setOpen(false); };
    const esc = (e) => { if (e.key === 'Escape') setOpen(false); };
    document.addEventListener('mousedown', close);
    document.addEventListener('keydown', esc);
    return () => { document.removeEventListener('mousedown', close); document.removeEventListener('keydown', esc); };
  }, [open]);
  return (
    <div className="lang-globe" ref={ref}>
      <button type="button" className="lang-globe__btn" aria-haspopup="menu" aria-expanded={open} aria-label={t('auth.language')} title={t('auth.language')} onClick={() => setOpen((o) => !o)}>
        <Icon name="globe" size={18} /> <span>{LANGS.find((l) => l.id === lang)?.short}</span>
      </button>
      {open && (
        <ul className="lang-globe__menu" role="menu">
          {LANGS.map((l) => (
            <li key={l.id}>
              <button type="button" role="menuitemradio" aria-checked={lang === l.id} lang={l.id} onClick={() => { setLang(l.id); setOpen(false); }}>
                <b>{l.short}</b> {l.label} {lang === l.id && <Icon name="check" size={15} />}
              </button>
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}
