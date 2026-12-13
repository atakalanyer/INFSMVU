import { useCallback, useEffect, useRef, useState } from 'react';
import Modal from '../common/Modal';
import Icon from '../common/Icon';
import { KvkkBody, TermsBody } from '../../pages/LegalPages';
import { LEGAL } from '../../config/legal';

import { locale, t } from '../../i18n';
/**
 * Kayıt onayı: önce Kullanım Şartları, sonra KVKK Aydınlatma Metni gösterilir.
 * Her metin SONUNA KADAR kaydırılmadan "Kabul ediyorum" düğmesi açılmaz (kutucuk kendiliğinden işaretlenmez).
 */
const STEPS = [
  { id: 'terms', get title() { return t('legal.terms'); }, get next() { return t('cons.nextTerms'); } },
  { id: 'kvkk', get title() { return t('legal.kvkkFull'); }, get next() { return t('cons.nextKvkk'); } },
];

export default function ConsentModal({ open, onClose, onAccept }) {
  const [step, setStep] = useState(0);
  const [reached, setReached] = useState(false);
  const scroller = useRef(null);

  const check = useCallback(() => {
    const el = scroller.current;
    if (!el) return;
    // Metin kutuya sığıyorsa (kaydırma gerekmiyorsa) da onay açılır
    if (el.scrollHeight - el.scrollTop - el.clientHeight <= 12) setReached(true);
  }, []);

  useEffect(() => {
    if (open) setStep(0);
  }, [open]);

  useEffect(() => {
    setReached(false);
    if (scroller.current) scroller.current.scrollTop = 0;
    const t = setTimeout(check, 60);
    return () => clearTimeout(t);
  }, [step, open, check]);

  if (!open) return null;
  const cur = STEPS[step];
  const last = step === STEPS.length - 1;

  const proceed = () => {
    if (!reached) return;
    if (last) onAccept();
    else setStep((s) => s + 1);
  };

  return (
    <Modal open={open} onClose={onClose} title={cur.title} size="lg">
      <div className="consent">
        <ol className="consent__steps" aria-label={t('cons.steps')}>
          {STEPS.map((s, i) => (
            <li key={s.id} className={i === step ? 'is-active' : i < step ? 'is-done' : ''}>
              <b>{i < step ? <Icon name="check" size={13} /> : i + 1}</b>
              <span>{s.id === 'kvkk' ? t('legal.kvkkShort') : s.title}</span>
            </li>
          ))}
        </ol>

        <div className="consent__scroll legal__doc" ref={scroller} onScroll={check} tabIndex={0} role="region" aria-label={cur.title}>
          <p className="muted">{t('legal.updated', { x: new Date(`${LEGAL.guncelleme}T12:00:00Z`).toLocaleDateString(locale(), { day: 'numeric', month: 'long', year: 'numeric' }) })}</p>
          {cur.id === 'terms' ? <TermsBody plain /> : <KvkkBody />}
        </div>

        <p className={`consent__hint ${reached ? 'is-ok' : ''}`} role="status">
          {reached ? (
            <><Icon name="check" size={15} /> {t('cons.reachedEnd')}</>
          ) : (
            <><Icon name="chevronDown" size={15} /> {t('cons.scroll')}</>
          )}
        </p>

        <div className="modal__actions">
          {step > 0 && (
            <button type="button" className="btn btn--outline" onClick={() => setStep((s) => s - 1)}>Geri</button>
          )}
          <button type="button" className="btn btn--outline" onClick={onClose}>{t('common.cancel')}</button>
          <button type="button" className="btn btn--primary" disabled={!reached} onClick={proceed}>
            {cur.next}
          </button>
        </div>
      </div>
    </Modal>
  );
}
