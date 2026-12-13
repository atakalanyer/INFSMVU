import { useRef } from 'react';
import { createPortal } from 'react-dom';
import Icon from './Icon';
import useOverlay from './useOverlay';

import { useT } from '../../i18n';
/**
 * Instagram tarzı seçenek sayfası: telefonda alttan açılır, masaüstünde ortada çıkar.
 * items: [{ key, label, icon, onClick, danger, hint, hidden }]
 */
export default function ActionSheet({ open, onClose, title, items = [] }) {
  const ref = useRef(null);
  const { t } = useT();
  useOverlay(open, onClose, ref);
  if (!open) return null;
  const list = items.filter((i) => i && !i.hidden);

  return createPortal(
    <div className="ig-layer" data-overlay-layer onMouseDown={(e) => { if (e.target === e.currentTarget) onClose(); }}>
      <div className="ig-sheet" role="dialog" aria-modal="true" aria-label={title || t('common.options')} ref={ref} tabIndex={-1}>
        <span className="ig-sheet__grip" aria-hidden="true" />
        {title && <p className="ig-sheet__title">{title}</p>}
        <ul className="ig-sheet__list" role="menu">
          {list.map((i) => (
            <li key={i.key || i.label}>
              <button
                type="button"
                role="menuitem"
                className={`ig-sheet__item${i.danger ? ' is-danger' : ''}`}
                onClick={() => { onClose(); i.onClick?.(); }}
              >
                {i.icon && <Icon name={i.icon} size={19} />}
                <span>
                  {i.label}
                  {i.hint && <small>{i.hint}</small>}
                </span>
              </button>
            </li>
          ))}
          <li>
            <button type="button" className="ig-sheet__item ig-sheet__cancel" onClick={onClose}>
              <span>{t('common.cancel')}</span>
            </button>
          </li>
        </ul>
      </div>
    </div>,
    document.body
  );
}
