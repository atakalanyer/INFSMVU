import { useEffect, useState } from 'react';
import { usePosts } from '../../context/PostsContext';
import { useAuth } from '../../context/AuthContext';
import { uploadCv } from '../../utils/images';
import Modal from '../common/Modal';
import Icon from '../common/Icon';
import FormField from '../auth/FormField';
import CvUploader from './CvUploader';

import { tn } from '../../i18n/names';
import { t as tt, tc } from '../../i18n';
const GENERAL_ROLE = 'Genel başvuru (rol belirtmeden)'; // i18n-yok (veritabanı değeri; ekranda çevrilir)
const MIN_LENGTH = 20;

/** Takıma katılma başvurusu: rol + kısa tanıtım + CV (PDF) yükleme. */
export default function ApplyModal({ open, onClose, project, owner, initialRole = '' }) {
  const { user } = useAuth();
  const { sendApplication } = usePosts();

  const [role, setRole] = useState(initialRole || GENERAL_ROLE);
  const [message, setMessage] = useState('');
  const [cv, setCv] = useState(null);
  const [error, setError] = useState('');
  const [sending, setSending] = useState(false);
  const [sent, setSent] = useState(false);

  useEffect(() => {
    if (open) { setRole(initialRole || GENERAL_ROLE); setMessage(''); setCv(null); setError(''); setSending(false); setSent(false); }
  }, [open, initialRole]);

  const handleSubmit = async (e) => {
    e.preventDefault();
    if (message.trim().length < MIN_LENGTH) {
      setError(tt('apl.minLength', { n: MIN_LENGTH }));
      return;
    }
    setSending(true);
    try {
      const cvPath = cv ? await uploadCv(cv, user.id) : null;
      await sendApplication({
        projectId: project.id, kind: 'join', role: role !== GENERAL_ROLE ? role : null, message: message.trim(), cvPath,
      });
      setSent(true);
    } catch (err) {
      setError(err.message || tt('cl.err.apply'));
    } finally {
      setSending(false);
    }
  };

  return (
    <Modal open={open} onClose={onClose} title={tt('pd.joinBtn')}>
      {sent ? (
        <div className="success-step">
          <span className="success-step__icon"><Icon name="check" size={34} /></span>
          <h3 className="auth-card__title">{tt('apl.sent')}</h3>
          <p className="auth-card__subtitle">
            {tt('apl.sentText', { ad: owner?.name || tt('pd.owner') })}
          </p>
          <button type="button" className="btn btn--primary" onClick={onClose}>{tt('common.ok')}</button>
        </div>
      ) : (
        <form onSubmit={handleSubmit} noValidate>
          <div className="apply-summary">
            <strong>{project.title}</strong>
            <span>{tn(project.type)} · {tn(project.department)}</span>
          </div>

          <FormField id="apply-role" label={tt('apl.role')} icon="briefcase" as="select" value={role} onChange={(e) => setRole(e.target.value)}>
            <option value={GENERAL_ROLE}>{tt('apl.general')}</option>
            {project.lookingFor.map((r) => <option key={r.role} value={r.role}>{r.role}</option>)}
          </FormField>

          <FormField
            id="apply-message"
            label={tt('apl.intro')}
            as="textarea"
            rows={4}
            maxLength={1200}
            placeholder={tt('apl.introPh')}
            value={message}
            error={error}
            hint={`${message.length}/1200 · ${tt('apl.from', { ad: user.name })}`}
            onChange={(e) => { setMessage(e.target.value); setError(''); }}
          />

          <span className="imgup__label">CV (PDF)</span>
          <CvUploader file={cv} onChange={setCv} />

          <div className="modal__actions">
            <button type="button" className="btn btn--outline" onClick={onClose}>{tt('common.cancel')}</button>
            <button type="submit" className="btn btn--primary" disabled={sending}>
              {sending && <span className="spinner" aria-hidden="true" />}
              {sending ? tt('adm.fb.sending') : tt('cl.sendApplication')}
            </button>
          </div>
        </form>
      )}
    </Modal>
  );
}
