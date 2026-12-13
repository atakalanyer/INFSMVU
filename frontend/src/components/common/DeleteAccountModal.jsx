import { useEffect, useState } from 'react';
import Modal from './Modal';
import Icon from './Icon';
import OtpInput from '../auth/OtpInput';
import { useAuth } from '../../context/AuthContext';
import { OTP_LENGTH, OTP_RESEND_SECONDS, requestOtp } from '../../services/authService';

import { t, tj } from '../../i18n';
/** Hesabı silmeden önce e-postaya kod gönderir; kod girilince hesap ve tüm veriler veritabanından silinir. */
export default function DeleteAccountModal({ open, onClose }) {
  const { user, deleteAccount } = useAuth();
  const [step, setStep] = useState('confirm'); // confirm | code
  const [otp, setOtp] = useState({ token: '' });
  const [code, setCode] = useState('');
  const [error, setError] = useState('');
  const [loading, setLoading] = useState(false);
  const [left, setLeft] = useState(0);

  useEffect(() => {
    if (open) { setStep('confirm'); setCode(''); setError(''); setLoading(false); }
  }, [open]);

  useEffect(() => {
    if (left <= 0) return undefined;
    const t = setTimeout(() => setLeft((s) => s - 1), 1000);
    return () => clearTimeout(t);
  }, [left]);

  const send = async () => {
    setLoading(true); setError('');
    try {
      const res = await requestOtp(user.email);
      setOtp(res); setStep('code'); setCode(''); setLeft(OTP_RESEND_SECONDS);
    } catch (e) {
      setError(e.message || t('au.codeFailed'));
    } finally { setLoading(false); }
  };

  const confirm = async (value) => {
    if (loading) return;
    setLoading(true); setError('');
    try {
      await deleteAccount({ code: value, token: otp.token });
    } catch (e) {
      setError(e.message || t('del.failed'));
      setLoading(false);
    }
  };

  const onChange = (v) => {
    setCode(v); setError('');
    if (v.length === OTP_LENGTH) confirm(v);
  };

  return (
    <Modal open={open} onClose={loading ? () => {} : onClose} title={t('del.title')} size="sm">
      {step === 'confirm' ? (
        <div className="del-acc">
          <div className="alert alert--error"><Icon name="alert" size={18} /><span>{t('del.irreversible')}</span></div>
          <p>{tj('del.text', { all: <strong>{t('del.allData')}</strong> })}</p>
          <p>{tj('del.code', { email: <strong>{user.email}</strong> })}</p>
          {error && <p className="field__error" role="alert">{error}</p>}
          <div className="del-acc__actions">
            <button type="button" className="btn btn--outline" onClick={onClose}>{t('common.cancel')}</button>
            <button type="button" className="btn btn--danger" onClick={send} disabled={loading}>
              {loading && <span className="spinner" aria-hidden="true" />} {t('del.sendCode')}
            </button>
          </div>
        </div>
      ) : (
        <div className="del-acc">
          <p>{tj('del.sent', { email: <strong>{user.email}</strong>, n: OTP_LENGTH })}</p>
          <OtpInput length={OTP_LENGTH} value={code} onChange={onChange} disabled={loading} hasError={Boolean(error)} />
          {error && <p className="field__error" role="alert">{error}</p>}
          <button type="button" className="btn btn--danger btn--block" disabled={loading || code.length !== OTP_LENGTH} onClick={() => confirm(code)}>
            {loading && <span className="spinner" aria-hidden="true" />} {t('del.confirm')}
          </button>
          <p className="otp-step__resend">
            {left > 0 ? <span>{t('del.retryIn', { n: left })}</span> : <button type="button" className="link-btn" onClick={send}>{t('del.resend')}</button>}
          </p>
        </div>
      )}
    </Modal>
  );
}
