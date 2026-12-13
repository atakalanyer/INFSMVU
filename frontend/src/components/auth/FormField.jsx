import { forwardRef, useState } from 'react';
import Icon from '../common/Icon';

import { useT } from '../../i18n';
/**
 * İkonlu, hata mesajlı ve (parola için) göster/gizle butonlu form alanı.
 * as: 'input' | 'select' | 'textarea'
 * Parola alanında Caps Lock açıksa uyarır. `after` alanın altına ek içerik koyar (ör. parola gücü).
 */
const FormField = forwardRef(function FormField({
  id,
  label,
  icon,
  error,
  hint,
  type = 'text',
  as = 'input',
  after = null,
  children,
  ...inputProps
}, ref) {
  const [visible, setVisible] = useState(false);
  const { t } = useT();
  const [caps, setCaps] = useState(false);
  const isPassword = type === 'password';
  const describedBy = [error ? `${id}-error` : hint ? `${id}-hint` : null, caps ? `${id}-caps` : null].filter(Boolean).join(' ') || undefined;
  const capsCheck = (e) => { if (isPassword && e.getModifierState) setCaps(e.getModifierState('CapsLock')); };
  const common = {
    id, ref, 'aria-invalid': Boolean(error), 'aria-describedby': describedBy, ...inputProps,
    onKeyUp: (e) => { capsCheck(e); inputProps.onKeyUp?.(e); },
    onKeyDown: (e) => { capsCheck(e); inputProps.onKeyDown?.(e); },
    onBlur: (e) => { setCaps(false); inputProps.onBlur?.(e); },
  };

  let control;
  if (as === 'select') control = <select {...common}>{children}</select>;
  else if (as === 'textarea') control = <textarea rows={4} {...common} />;
  else control = <input type={isPassword && visible ? 'text' : type} {...common} />;

  return (
    <div className={`field ${error ? 'field--error' : ''}`}>
      <label htmlFor={id} className="field__label">
        {label}
      </label>
      <div className={`field__control ${icon ? '' : 'field__control--plain'}`}>
        {icon && <Icon name={icon} size={18} className="field__icon" />}
        {control}
        {isPassword && (
          <button
            type="button"
            className="field__toggle"
            onClick={() => setVisible((v) => !v)}
            aria-label={visible ? t('auth.hidePassword') : t('auth.showPassword')}
            aria-pressed={visible}
          >
            <Icon name={visible ? 'eyeOff' : 'eye'} size={18} />
          </button>
        )}
      </div>
      {caps && (
        <p className="field__caps" id={`${id}-caps`} role="status">
          <Icon name="alert" size={14} /> {t('auth.capsLock')}
        </p>
      )}
      {error ? (
        <p className="field__error" id={`${id}-error`} role="alert">
          {error}
        </p>
      ) : hint ? (
        <p className="field__hint" id={`${id}-hint`}>
          {hint}
        </p>
      ) : null}
      {after}
    </div>
  );
});

export default FormField;
