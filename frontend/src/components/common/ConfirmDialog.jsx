import { useRef } from 'react';
import { createPortal } from 'react-dom';
import useOverlay from './useOverlay';

import { useT } from '../../i18n';
/**
 * Onay penceresi (tarayıcının çirkin confirm() kutusu yerine).
 * Tehlikeli işlemde onay düğmesi kırmızıdır; işlem sürerken düğmeler kilitlenir.
 */
export default function ConfirmDialog({
  open, title, message, confirmLabel, cancelLabel, danger = false, busy = false, error = '',
  onConfirm, onCancel,
}) {
  const ref = useRef(null);
  const { t } = useT();
  useOverlay(open, busy ? () => {} : onCancel, ref);
  if (!open) return null;

  return createPortal(
    <div className="ig-layer ig-layer--center" data-overlay-layer onMouseDown={(e) => { if (e.target === e.currentTarget && !busy) onCancel(); }}>
      <div className="ig-confirm" role="alertdialog" aria-modal="true" aria-labelledby="ig-confirm-t" aria-describedby="ig-confirm-d" ref={ref} tabIndex={-1}>
        <div className="ig-confirm__body">
          <h2 id="ig-confirm-t">{title}</h2>
          {message && <p id="ig-confirm-d">{message}</p>}
          {error && <p className="ig-confirm__error" role="alert">{error}</p>}
        </div>
        <div className="ig-confirm__actions">
          <button type="button" className={`ig-confirm__btn${danger ? ' is-danger' : ' is-primary'}`} onClick={onConfirm} disabled={busy} data-autofocus={danger ? undefined : true}>
            {busy ? <span className="spinner spinner--sm" aria-hidden="true" /> : null}
            {busy ? t('common.pleaseWait') : (confirmLabel || t('common.confirm'))}
          </button>
          <button type="button" className="ig-confirm__btn" onClick={onCancel} disabled={busy} data-autofocus={danger ? true : undefined}>
            {cancelLabel || t('common.cancel')}
          </button>
        </div>
      </div>
    </div>,
    document.body
  );
}
