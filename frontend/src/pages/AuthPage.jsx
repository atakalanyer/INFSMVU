import { useCallback, useEffect, useRef, useState } from 'react';
import { withBusy } from '../utils/busy';
import { t, tj, useT } from '../i18n';
import { tn } from '../i18n/names';
import LangGlobe from '../components/auth/LangGlobe';
import CountUp from '../components/common/CountUp';
import { Navigate, useLocation, useNavigate } from 'react-router-dom';
import { useAuth } from '../context/AuthContext';
import {
  DEPARTMENTS,
  YEAR_OPTIONS,
  ROLES,
} from '../services/mockData';
import {
  OTP_LENGTH,
  OTP_RESEND_SECONDS,
  loginFinish,
  loginStart,
  registerFinish,
  requestOtp,
  resetPasswordWithCode,
  verifyOtp,
} from '../services/authService';
import usePublicStats from '../hooks/usePublicStats';
import {
  requiredDomainForRole,
  validateFullName,
  validateInstitutionalEmail,
  validatePassword,
} from '../utils/validators';
import Icon from '../components/common/Icon';
import { toast } from '../utils/toast';
import FormField from '../components/auth/FormField';
import RoleSelector from '../components/auth/RoleSelector';
import OtpInput from '../components/auth/OtpInput';
import FsmvuLogo from '../components/common/FsmvuLogo';
import CampusSlideshow from '../components/common/CampusSlideshow';
import CampusFilmButton from '../components/common/CampusFilm';
import ConsentModal from '../components/auth/ConsentModal';
import PasswordStrength from '../components/auth/PasswordStrength';
import AuthSteps from '../components/auth/AuthSteps';

/** "ad.soyad" yazıldıysa kurumsal uzantıyı öner (tek dokunuşla tamamla). */
function emailSuggestion(value, domain) {
  const v = (value || '').trim().toLowerCase();
  if (!v || v.length < 2) return '';
  if (!v.includes('@')) return /^[a-z0-9._-]+$/.test(v) ? `${v}${domain}` : '';
  const [local, dom = ''] = v.split('@');
  const full = domain.slice(1);
  if (local && dom !== full && full.startsWith(dom)) return `${local}@${full}`;
  return '';
}
const fmtSec = (s) => `${Math.floor(s / 60)}:${String(Math.max(0, s % 60)).padStart(2, '0')}`;

const INITIAL_FORM = { name: '', email: '', password: '', department: '', year: '', club: '', role: ROLES.STUDENT, consent: false };

export default function AuthPage() {
  useT(); // dil değişince yeniden çiz
  const { isAuthenticated, signInWithTokens } = useAuth();
  const stats = usePublicStats();
  const navigate = useNavigate();
  const location = useLocation();
  const redirectTo = location.state?.from || '/';
  const cardRef = useRef(null);
  const isFine = typeof window !== 'undefined' && window.matchMedia?.('(pointer: fine)').matches;
  const [now, setNow] = useState(Date.now());

  const [mode, setMode] = useState('login'); // 'login' | 'register'
  const [step, setStep] = useState('form'); // 'form' | 'otp' | 'success'
  const [form, setForm] = useState(INITIAL_FORM);
  const [errors, setErrors] = useState({});
  const [formError, setFormError] = useState('');
  const [loading, setLoading] = useState(false);
  const [consentOpen, setConsentOpen] = useState(false);

  // OTP durumu
  const [otp, setOtp] = useState({ expiresAt: 0, token: '' });
  const [otpValue, setOtpValue] = useState('');
  const [verifiedCode, setVerifiedCode] = useState('');
  const [otpError, setOtpError] = useState('');
  const [resendLeft, setResendLeft] = useState(0);

  // Parola sıfırlama durumu
  const [flow, setFlow] = useState('auth'); // 'auth' | 'reset'
  const [newPass, setNewPass] = useState({ password: '', confirm: '' });
  const [notice, setNotice] = useState(() => {
    let out = Boolean(location.state?.loggedOut);
    try { if (sessionStorage.getItem('cikis-yapildi') === '1') out = true; } catch { /* yoksay */ }
    return out ? `${t('au.loggedOut')} 👋` : '';
  });
  useEffect(() => { try { sessionStorage.removeItem('cikis-yapildi'); } catch { /* yoksay */ } }, []);
  const [justRegistered, setJustRegistered] = useState(false);

  // Adım değişince ilk alana odaklan (telefonda ilk açılışta klavye açılmasın diye yalnızca adım geçişlerinde)
  const firstRender = useRef(true);
  useEffect(() => {
    if (firstRender.current) { firstRender.current = false; if (!isFine) return undefined; }
    if (step === 'otp' || step === 'success') return undefined;
    const t = setTimeout(() => {
      const el = cardRef.current?.querySelector('input:not([type="checkbox"]):not([type="radio"]):not([disabled]), select');
      el?.focus({ preventScroll: true });
    }, 60);
    return () => clearTimeout(t);
  }, [step, mode, flow]); // eslint-disable-line react-hooks/exhaustive-deps
  // Kodun kalan süresi
  useEffect(() => {
    if (step !== 'otp') return undefined;
    const t = setInterval(() => setNow(Date.now()), 1000);
    return () => clearInterval(t);
  }, [step]);

  useEffect(() => {
    if (resendLeft <= 0) return undefined;
    const timer = setTimeout(() => setResendLeft((s) => s - 1), 1000);
    return () => clearTimeout(timer);
  }, [resendLeft]);

  const setField = (key, value) => {
    setForm((prev) => ({ ...prev, [key]: value }));
    setErrors((prev) => ({ ...prev, [key]: undefined }));
    setFormError('');
  };

  const switchMode = (next) => {
    setMode(next);
    setStep('form');
    setErrors({});
    setFormError('');
    setOtpValue('');
    setOtpError('');
    setFlow('auth');
    setNotice('');
  };

  const startReset = () => {
    setFlow('reset');
    setStep('forgot');
    setErrors({});
    setFormError('');
    setNotice('');
  };

  const handleForgotSubmit = async (e) => {
    e.preventDefault();
    if (loading) return;
    const email = form.email.trim().toLowerCase();
    if (!/^[^\s@]+@(stu\.)?fsm\.edu\.tr$/.test(email)) {
      setErrors({ email: 'Okul e-posta adresinizi girin (@stu.fsm.edu.tr).' });
      return;
    }
    setLoading(true);
    setFormError('');
    try {
      // Güvenlik: hesabın var olup olmadığı burada söylenmez (hesap listeleme engeli);
      // kayıtlı değilse kod doğrulandıktan sonra parola güncelleme adımında bildirilir.
      await sendCode(email);
      setStep('otp');
    } catch (err) {
      setFormError(err.message || t('au.codeSendFailed'));
    } finally {
      setLoading(false);
    }
  };

  const handleNewPasswordSubmit = async (e) => {
    e.preventDefault();
    if (loading) return;
    const check = validatePassword(newPass.password);
    if (!check.valid) {
      setErrors({ newPassword: check.message });
      return;
    }
    if (newPass.password !== newPass.confirm) {
      setErrors({ confirm: t('au.passMismatch') });
      return;
    }
    setLoading(true);
    try {
      await resetPasswordWithCode({
        email: form.email.trim().toLowerCase(),
        password: newPass.password,
        code: verifiedCode,
        token: otp.token,
      });
    } catch (err) {
      setFormError(err.message || t('au.passUpdateFailed'));
      return;
    } finally {
      setLoading(false);
    }
    setNewPass({ password: '', confirm: '' });
    setErrors({});
    setFormError('');
    setVerifiedCode('');
    setFlow('auth');
    setMode('login');
    setForm((prev) => ({ ...prev, password: '' }));
    setNotice(t('au.passUpdated'));
    setStep('form');
  };

  const validate = () => {
    const next = {};
    if (mode === 'register') {
      const nameCheck = validateFullName(form.name);
      if (!nameCheck.valid) next.name = nameCheck.message;
      if (!form.department) next.department = t('au.pickDept');
      if (form.role === ROLES.CLUB_REP) {
        if (form.club.trim().length < 3) next.club = t('au.clubName3');
      } else if (!form.year) next.year = t('au.pickYear');
    }
    const emailCheck = validateInstitutionalEmail(form.email, form.role);
    if (!emailCheck.valid) next.email = emailCheck.message;

    if (mode === 'register') {
      const passCheck = validatePassword(form.password);
      if (!passCheck.valid) next.password = passCheck.message;
      if (!form.consent) next.consent = t('au.consentRequired');
    } else if (!form.password) {
      next.password = 'Parola zorunludur.';
    }
    setErrors(next);
    return Object.keys(next).length === 0;
  };

  const sendCode = useCallback(async (email) => {
    const result = await requestOtp(email.trim().toLowerCase());
    setOtp(result);
    setOtpValue('');
    setOtpError('');
    setResendLeft(OTP_RESEND_SECONDS);
  }, []);

  const handleSubmit = async (e) => {
    e.preventDefault();
    if (loading || !validate()) return;
    setLoading(true);
    setFormError('');

    try {
      const email = form.email.trim().toLowerCase();
      if (mode === 'login') {
        // Giriş: e-posta + parola yeterli (kod yalnızca kayıt ve parola sıfırlamada istenir).
        await withBusy(async () => {
          const tokens = await loginStart(email, form.password, form.role);
          await signInWithTokens(tokens, form.role);
        }, { label: t('busy.signingIn'), timeout: 30000 });
        setStep('success');
        setTimeout(() => navigate(redirectTo, { replace: true }), 900);
        return;
      }
      // Güvenlik: "bu e-posta kayıtlı mı" önceden sorulmaz; hesap varsa kod doğrulandıktan sonra söylenir.
      try {
        await sendCode(email);
      } catch (err) {
        setFormError(err.message || t('au.codeSendFailed'));
        return;
      }
      setStep('otp');
    } catch (err) {
      setFormError(err.message || t('common.error'));
    } finally {
      setLoading(false);
    }
  };

  const handleVerify = useCallback(
    async (code) => {
      if (loading) return;
      setLoading(true);
      setOtpError('');
      const email = form.email.trim().toLowerCase();
      try {
        if (flow === 'reset') {
          const result = await verifyOtp({ email, input: code, token: otp.token });
          if (!result.ok) {
            setOtpError(result.error);
            return;
          }
          setVerifiedCode(code);
          setErrors({});
          setStep('newpass');
          return;
        }

        let tokens;
        const fresh0 = mode === 'register';
        await withBusy(async () => {
        if (mode === 'login') {
          tokens = await loginFinish({ email, password: form.password, code, token: otp.token, role: form.role });
        } else {
          const dep = DEPARTMENTS.find((d) => d.name === form.department);
          tokens = await registerFinish({
            email, password: form.password, code, token: otp.token,
            profile: {
              name: form.name.trim(), role: form.role, department: form.department, faculty: dep?.faculty || '',
              year: form.year, club: form.club.trim(),
            },
          });
        }
        if (tokens.access_token) await signInWithTokens(tokens, mode === 'login' ? form.role : undefined);
        }, { label: fresh0 ? t('busy.signingUp') : t('busy.signingIn'), timeout: 40000 });
        if (!tokens.access_token) {
          setMode('login');
          setStep('form');
          setNotice(t('au.accountCreated'));
          return;
        }
        const fresh = mode === 'register';
        if (fresh && tokens.basvuru) {
          toast(t('au.repApplied'), { duration: 9000 });
        }
        setJustRegistered(fresh);
        setStep('success');
        setTimeout(() => navigate(fresh ? '/' : redirectTo, { replace: true, state: fresh ? { yeniUye: true } : undefined }), fresh ? 1600 : 900);
      } catch (err) {
        setOtpError(err.message || t('au.verifyFailed'));
        setOtpValue('');
      } finally {
        setLoading(false);
      }
    },
    [loading, flow, mode, form, otp.token, signInWithTokens, navigate, redirectTo]
  );

  const handleOtpChange = (value) => {
    setOtpValue(value);
    setOtpError('');
    if (value.length === OTP_LENGTH) handleVerify(value);
  };

  const handleResend = async () => {
    if (resendLeft > 0 || loading) return;
    setLoading(true);
    try {
      await sendCode(form.email);
    } catch (err) {
      setOtpError(err.message || t('au.codeFailed'));
    } finally {
      setLoading(false);
    }
  };

  if (isAuthenticated && step !== 'success') return <Navigate to="/" replace />;

  const domain = requiredDomainForRole(form.role);
  const suggestion = emailSuggestion(form.email, domain);
  const nameHints = [...form.name.split(/\s+/), form.email.split('@')[0]];
  const stepIndex = { form: 0, forgot: 0, otp: 1, newpass: 2, success: 2 }[step] ?? 0;
  const showSteps = flow === 'reset' || mode === 'register';
  const otpLeft = Math.max(0, Math.round((otp.expiresAt - now) / 1000));

  return (
    <div className="auth">
      <aside className="auth__hero">
        <CampusSlideshow />
        <div className="auth__brand">
          <FsmvuLogo size={72} light />
        </div>

        <div className="auth__hero-body">
          <h1>{t('auth.heroTitle')}</h1>
          <p>{t('auth.heroText')}</p>
          <CampusFilmButton />
          <ul className="auth__features">
            <li>
              <Icon name="shield" size={20} />
              <span>{t('auth.f1')}</span>
            </li>
            <li>
              <Icon name="sparkles" size={20} />
              <span>{t('auth.f2')}</span>
            </li>
            <li>
              <Icon name="users" size={20} />
              <span>{t('auth.f3')}</span>
            </li>
          </ul>
        </div>

        <div className="auth__stats" aria-label="Platform istatistikleri">
          <div>
            <strong>{stats?.students == null ? '–' : <CountUp value={stats.students} />}</strong>
            <span>{t('auth.statStudents')}</span>
          </div>
          <div>
            <strong>{stats?.projects == null ? '–' : <CountUp value={stats.projects} />}</strong>
            <span>{t('auth.statProjects')}</span>
          </div>
          <div>
            <strong>{stats?.events == null ? '–' : <CountUp value={stats.events} />}</strong>
            <span>{t('auth.statEvents')}</span>
          </div>
        </div>
      </aside>

      <main className="auth__panel">
        <LangGlobe />
        <div className="auth-card" ref={cardRef} aria-busy={loading}>
          {showSteps && step !== 'success' && (
            <AuthSteps steps={flow === 'reset' ? [t('au.st.email'), t('au.st.code'), t('au.st.newPass')] : [t('au.st.info'), t('au.st.verify'), t('au.st.ready')]} current={stepIndex} />
          )}
          {step === 'form' && (
            <>
              <div className="auth-card__tabs" role="tablist">
                <button
                  type="button"
                  role="tab"
                  aria-selected={mode === 'login'}
                  className={mode === 'login' ? 'is-active' : ''}
                  onClick={() => switchMode('login')}
                >
                  {t('auth.tabLogin')}
                </button>
                <button
                  type="button"
                  role="tab"
                  aria-selected={mode === 'register'}
                  className={mode === 'register' ? 'is-active' : ''}
                  onClick={() => switchMode('register')}
                >
                  {t('auth.tabRegister')}
                </button>
              </div>

              <h2 className="auth-card__title">{mode === 'login' ? t('auth.loginTitle') : t('auth.registerTitle')}</h2>
              <p className="auth-card__subtitle">
                {mode === 'login' ? t('auth.loginSub') : t('auth.registerSub')}
              </p>
              <p className="auth-note">
                <Icon name="graduation" size={15} />
                <span>{t('auth.onlySchool')} <b>@stu.fsm.edu.tr</b></span>
              </p>

              <form onSubmit={handleSubmit} noValidate aria-describedby={formError ? 'auth-form-error' : undefined}>
                <RoleSelector value={form.role} onChange={(role) => setField('role', role)} />

                {mode === 'register' && (
                  <>
                    <FormField
                      id="name"
                      label={t('auth.name')}
                      icon="user"
                      placeholder={t('au.namePh')}
                      autoComplete="name"
                      value={form.name}
                      error={errors.name}
                      onChange={(e) => setField('name', e.target.value)}
                    />
                    <FormField
                      id="department"
                      label={t('auth.department')}
                      icon="graduation"
                      as="select"
                      value={form.department}
                      error={errors.department}
                      onChange={(e) => {
                        const level = DEPARTMENTS.find((d) => d.name === e.target.value)?.level || 'lisans';
                        setField('department', e.target.value);
                        if (form.year && !YEAR_OPTIONS[level].includes(form.year)) setField('year', '');
                      }}
                    >
                      <option value="">{t('auth.pickDepartment')}</option>
                      {DEPARTMENTS.map((d) => (
                        <option key={d.name} value={d.name}>
                          {tn(d.name)}
                        </option>
                      ))}
                    </FormField>
                    {form.role === ROLES.CLUB_REP ? (
                      <FormField
                        id="club"
                        label={t('au.clubLabel')}
                        icon="users"
                        placeholder={t('au.clubPh')}
                        value={form.club}
                        error={errors.club}
                        hint={t('au.clubHint')}
                        onChange={(e) => setField('club', e.target.value)}
                      />
                    ) : (
                      <FormField
                        id="year"
                        label={t('auth.year')}
                        icon="graduation"
                        as="select"
                        value={form.year}
                        error={errors.year}
                        onChange={(e) => setField('year', e.target.value)}
                      >
                        <option value="">{t('auth.pickYear')}</option>
                        {(YEAR_OPTIONS[DEPARTMENTS.find((d) => d.name === form.department)?.level] || YEAR_OPTIONS.lisans).map((y) => (
                          <option key={y} value={y}>{tn(y)}</option>
                        ))}
                      </FormField>
                    )}
                  </>
                )}

                <FormField
                  id="email"
                  label={t('auth.email')}
                  icon="mail"
                  type="email"
                  placeholder={`ad.soyad${domain}`}
                  autoComplete="email"
                  value={form.email}
                  error={errors.email}
                  hint={t('au.domainHint', { rol: t(`role.${form.role}`), domain })}
                  inputMode="email"
                  autoCapitalize="none"
                  spellCheck={false}
                  enterKeyHint="next"
                  onChange={(e) => setField('email', e.target.value)}
                  onBlur={() => form.email && setField('email', form.email.trim().toLowerCase())}
                  after={suggestion ? (
                    <button type="button" className="email-suggest" onClick={() => setField('email', suggestion)}>
                      <Icon name="mail" size={14} /> <span>{tj('au.didYouMean', { x: <b>{suggestion}</b> })}</span>
                    </button>
                  ) : null}
                />

                <FormField
                  id="password"
                  label={t('auth.password')}
                  icon="lock"
                  type="password"
                  placeholder={mode === 'register' ? t('auth.pwHint') : t('auth.pwPlaceholder')}
                  autoComplete={mode === 'login' ? 'current-password' : 'new-password'}
                  enterKeyHint={mode === 'login' ? 'go' : 'next'}
                  value={form.password}
                  error={errors.password}
                  onChange={(e) => setField('password', e.target.value)}
                  after={mode === 'register' ? <PasswordStrength value={form.password} hints={nameHints} /> : null}
                />

                {mode === 'login' && (
                  <p className="otp-step__resend" style={{ textAlign: 'right', margin: '-4px 0 12px' }}>
                    <button type="button" className="link-btn" onClick={startReset}>
                      {t('auth.forgot')}
                    </button>
                  </p>
                )}

                {mode === 'register' && (
                  <div className={`check consent-check ${errors.consent ? 'check--error' : ''}`}>
                    <label>
                      <input
                        type="checkbox"
                        checked={form.consent}
                        onChange={(e) => {
                          // İşaretlemeye çalışınca kutucuk işaretlenmez; metinler açılır, sonuna kadar kaydırıp kabul edilir
                          if (e.target.checked) setConsentOpen(true);
                          else setField('consent', false);
                        }}
                      />
                      <span>
                        {tj('au.consentLine', {
                          terms: <button type="button" className="link-btn" data-legal="terms" onClick={() => setConsentOpen(true)}>{t('legal.terms')}</button>,
                        kvkk: <button type="button" className="link-btn" data-legal="kvkk" onClick={() => setConsentOpen(true)}>{t('legal.kvkkFull')}</button>,
                        })}
                      </span>
                    </label>
                    {form.consent ? (
                      <p className="consent-check__ok"><Icon name="check" size={14} /> Metinleri okuyup kabul ettin.</p>
                    ) : (
                      <p className="consent-check__hint">{t('au.consentHint')}</p>
                    )}
                    {errors.consent && <p className="field__error">{errors.consent}</p>}
                  </div>
                )}

                {notice && (
                  <div className="alert alert--info" role="status">
                    <Icon name="check" size={18} />
                    <span>{notice}</span>
                  </div>
                )}

                {formError && (
                  <div className="alert alert--error" role="alert" id="auth-form-error">
                    <Icon name="alert" size={18} />
                    <span>{formError}</span>
                  </div>
                )}

                <button type="submit" className="btn btn--primary btn--block btn--lg" disabled={loading}>
                  {loading ? <span className="spinner" aria-hidden="true" /> : null}
                  {loading
                    ? (mode === 'login' ? t('busy.signingIn') : t('auth.sendingCode'))
                    : mode === 'login' ? t('auth.loginBtn') : t('auth.registerBtn')}
                </button>
                <p className="auth-switch">
                  {mode === 'login'
                    ? <>{t('auth.noAccount')} <button type="button" className="link-btn" onClick={() => switchMode('register')}>{t('auth.registerNow')}</button></>
                    : <>{t('auth.haveAccount')} <button type="button" className="link-btn" onClick={() => switchMode('login')}>{t('auth.loginBtn')}</button></>}
                </p>
              </form>
            </>
          )}

          {step === 'otp' && (
            <div className="otp-step">
              <button type="button" className="link-btn auth-back" onClick={() => (flow === 'reset' ? startReset() : switchMode(mode))}>
                <Icon name="chevronLeft" size={16} /> {t('au.goBack')}
              </button>
              <span className="otp-step__icon">
                <Icon name="mail" size={26} />
              </span>
              <h2 className="auth-card__title">{t('au.checkEmail')}</h2>
              <p className="auth-card__subtitle">
                {tj('au.sentTo', { email: <strong>{form.email}</strong>, n: OTP_LENGTH })}{' '}
                <button type="button" className="link-btn" onClick={() => (flow === 'reset' ? startReset() : switchMode(mode))}>{t('au.changeEmail')}</button>
              </p>

              <OtpInput
                length={OTP_LENGTH}
                value={otpValue}
                onChange={handleOtpChange}
                disabled={loading}
                hasError={Boolean(otpError)}
              />
              <p className={`otp-step__ttl ${otpLeft <= 20 ? 'is-low' : ''}`}>
                {otpLeft > 0 ? <>{tj('au.validFor', { time: <b>{fmtSec(otpLeft)}</b> })}</> : <>{t('au.codeExpired')}</>}
              </p>

              {otpError && (
                <p className="field__error otp-step__error" role="alert">
                  {otpError}
                </p>
              )}

              <button
                type="button"
                className="btn btn--primary btn--block btn--lg"
                disabled={loading || otpValue.length !== OTP_LENGTH}
                onClick={() => handleVerify(otpValue)}
              >
                {loading ? <span className="spinner" aria-hidden="true" /> : null}
                {loading ? t('au.verifying') : flow === 'reset' ? t('au.verifyCode') : mode === 'register' ? t('au.verifyCreate') : t('au.verifySignIn')}
              </button>

              <div className="otp-step__resend">
                <span>{t('au.noCode')}</span>
                {resendLeft > 0 ? (
                  <span className="resend-ring" aria-label={t('au.resendIn', { n: resendLeft })}>
                    <svg viewBox="0 0 36 36" aria-hidden="true">
                      <circle cx="18" cy="18" r="15" />
                      <circle cx="18" cy="18" r="15" className="resend-ring__val" style={{ strokeDashoffset: 94.25 * (1 - resendLeft / OTP_RESEND_SECONDS) }} />
                    </svg>
                    <b>{resendLeft}</b>
                  </span>
                ) : (
                  <button type="button" className="link-btn" onClick={handleResend} disabled={loading}>
                    {t('au.resend')}
                  </button>
                )}
              </div>
              <p className="otp-step__help"><Icon name="alert" size={13} /> {tj('au.spam', { folder: <b>{t('au.spamFolder')}</b> })}</p>
            </div>
          )}

          {step === 'forgot' && (
            <form onSubmit={handleForgotSubmit} noValidate>
              <button type="button" className="link-btn auth-back" onClick={() => switchMode('login')}>
                <Icon name="chevronLeft" size={16} /> {t('au.backToLogin')}
              </button>
              <h2 className="auth-card__title">{t('au.resetTitle')}</h2>
              <p className="auth-card__subtitle">
                {t('au.resetText')}
              </p>
              <FormField
                id="reset-email"
                label={t('auth.email')}
                icon="mail"
                type="email"
                placeholder="ad.soyad@stu.fsm.edu.tr"
                autoComplete="email"
                value={form.email}
                error={errors.email}
                onChange={(e) => setField('email', e.target.value)}
              />
              {formError && (
                <div className="alert alert--error" role="alert">
                  <Icon name="alert" size={18} />
                  <span>{formError}</span>
                </div>
              )}
              <button type="submit" className="btn btn--primary btn--block btn--lg" disabled={loading}>
                {loading ? <span className="spinner" aria-hidden="true" /> : null}
                {loading ? t('au.sendingCode') : t('au.sendCode')}
              </button>
            </form>
          )}

          {step === 'newpass' && (
            <form onSubmit={handleNewPasswordSubmit} noValidate>
              <h2 className="auth-card__title">{t('au.newPassTitle')}</h2>
              <p className="auth-card__subtitle">{t('au.newPassText')}</p>
              <FormField
                id="new-password"
                label={t('au.newPass')}
                icon="lock"
                type="password"
                placeholder={t('au.newPassPh')}
                autoComplete="new-password"
                value={newPass.password}
                error={errors.newPassword}
                onChange={(e) => {
                  setNewPass((p) => ({ ...p, password: e.target.value }));
                  setErrors({});
                }}
                after={<PasswordStrength value={newPass.password} hints={[form.email.split('@')[0]]} />}
              />
              <FormField
                id="confirm-password"
                label={t('au.newPass2')}
                icon="lock"
                type="password"
                placeholder={t('au.newPass2Ph')}
                autoComplete="new-password"
                value={newPass.confirm}
                error={errors.confirm}
                onChange={(e) => {
                  setNewPass((p) => ({ ...p, confirm: e.target.value }));
                  setErrors({});
                }}
                after={newPass.confirm ? (
                  <p className={`pw-match ${newPass.confirm === newPass.password ? 'is-ok' : ''}`} aria-live="polite">
                    <Icon name={newPass.confirm === newPass.password ? 'check' : 'x'} size={13} />
                    {newPass.confirm === newPass.password ? t('au.passMatch') : t('au.passNoMatch')}
                  </p>
                ) : null}
              />
              {formError && (
                <div className="alert alert--error" role="alert">
                  <Icon name="alert" size={18} />
                  <span>{formError}</span>
                </div>
              )}
              <button type="submit" className="btn btn--primary btn--block btn--lg" disabled={loading}>
                {loading ? <span className="spinner" aria-hidden="true" /> : null}
                {loading ? t('au.updating') : t('au.updatePass')}
              </button>
            </form>
          )}

          {step === 'success' && (
            <div className="success-step">
              <span className="success-step__icon">
                <Icon name="check" size={34} />
              </span>
              <h2 className="auth-card__title">{justRegistered ? `${t('au.readyTitle')} 🎉` : `${t('au.welcomeBack')} 👋`}</h2>
              <p className="auth-card__subtitle">{justRegistered ? t('au.readyText') : t('au.takingYou')}</p>
              <span className="success-step__bar" aria-hidden="true"><i /></span>
            </div>
          )}
        </div>
        <p className="auth__footnote">© 2026 FSMVÜ Sosyal Ağ · {t('au.footnote')}</p>
      </main>
      <ConsentModal
        open={consentOpen}
        onClose={() => setConsentOpen(false)}
        onAccept={() => { setField('consent', true); setConsentOpen(false); }}
      />
    </div>
  );
}