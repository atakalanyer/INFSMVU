import { useEffect, useState } from 'react';
import Modal from '../common/Modal';
import { useT } from '../../i18n';

/** Tarayıcının prompt() kutusu yerine şık, tek alanlı soru penceresi. */
export default function PromptModal({ open, title, label, initial = '', max = 60, onSubmit, onClose }) {
  const { t } = useT();
  const [v, setV] = useState(initial);
  useEffect(() => { if (open) setV(initial); }, [open, initial]);
  return (
    <Modal open={open} onClose={onClose} title={title} size="sm">
      <form className="oa-form" onSubmit={(e) => { e.preventDefault(); if (v.trim()) onSubmit(v.trim().slice(0, max)); }}>
        <label className="ds-label" htmlFor="pm-in">{label}</label>
        <input id="pm-in" className="ds-input" value={v} maxLength={max} onChange={(e) => setV(e.target.value)} autoFocus />
        <div className="oa-form__actions">
          <button type="button" className="btn btn--ghost" onClick={onClose}>{t('common.cancel')}</button>
          <button type="submit" className="btn btn--primary" disabled={!v.trim()}>{t('common.save')}</button>
        </div>
      </form>
    </Modal>
  );
}
