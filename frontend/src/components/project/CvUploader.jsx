import { useRef, useState } from 'react';
import Icon from '../common/Icon';

import { t as tt } from '../../i18n';
const MAX = 5 * 1024 * 1024;

const size = (b) => (b > 1024 * 1024 ? `${(b / 1024 / 1024).toFixed(1)} MB` : `${Math.max(1, Math.round(b / 1024))} KB`);

/** CV (PDF) alanı: sürükle-bırak, dosya seç veya panodan yapıştır (Ctrl+V). */
export default function CvUploader({ file, onChange }) {
  const input = useRef(null);
  const [drag, setDrag] = useState(false);
  const [error, setError] = useState('');

  const accept = (f) => {
    if (!f) return;
    if (f.type !== 'application/pdf' && !/\.pdf$/i.test(f.name)) { setError(tt('cv.onlyPdf')); return; }
    if (f.size > MAX) { setError(tt('cv.tooBig', { x: size(f.size) })); return; }
    setError('');
    onChange(f);
  };

  const onPaste = (e) => {
    const f = [...(e.clipboardData?.files || [])][0];
    if (f) { e.preventDefault(); accept(f); }
    else setError(tt('cv.noClipboard'));
  };

  if (file) {
    return (
      <div className="cv cv--has">
        <Icon name="file" size={26} />
        <span className="cv__name"><strong>{file.name}</strong><small>{size(file.size)} · PDF</small></span>
        <button type="button" className="icon-btn" onClick={() => onChange(null)} aria-label={tt('cv.remove')}><Icon name="x" size={18} /></button>
      </div>
    );
  }

  return (
    <div>
      <div
        className={`cv ${drag ? 'is-drag' : ''}`}
        tabIndex={0}
        role="button"
        aria-label={tt('cv.uploadAria')}
        onClick={() => input.current?.click()}
        onKeyDown={(e) => (e.key === 'Enter' || e.key === ' ') && (e.preventDefault(), input.current?.click())}
        onDragOver={(e) => { e.preventDefault(); setDrag(true); }}
        onDragLeave={() => setDrag(false)}
        onDrop={(e) => { e.preventDefault(); setDrag(false); accept(e.dataTransfer.files?.[0]); }}
        onPaste={onPaste}
      >
        <Icon name="upload" size={28} />
        <strong>{tt('cv.drag')}</strong>
        <span>{tt('cv.orA')} <kbd>Ctrl</kbd>+<kbd>V</kbd> {tt('cv.orB')}</span>
        <small>{tt('cv.hint')}</small>
      </div>
      {error && <p className="field__error" role="alert">{error}</p>}
      <input ref={input} type="file" accept="application/pdf,.pdf" hidden onChange={(e) => { accept(e.target.files?.[0]); e.target.value = ''; }} />
    </div>
  );
}
