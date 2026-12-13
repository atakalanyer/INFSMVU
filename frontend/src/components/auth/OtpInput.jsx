import { useEffect, useRef } from 'react';

import { t } from '../../i18n';
/**
 * Tek karakterlik kutulardan oluşan OTP girişi.
 * - Otomatik odak ilerletme, Backspace ile geri gitme
 * - Yapıştırma (paste) desteği
 */
export default function OtpInput({ length = 6, value, onChange, disabled = false, hasError = false, success = false }) {
  const inputs = useRef([]);
  const digits = Array.from({ length }, (_, i) => value[i] || '');

  useEffect(() => {
    inputs.current[0]?.focus();
  }, []);
  // Kod temizlenince (hata / yeni kod) ilk kutuya dön
  useEffect(() => {
    if (!value) inputs.current[0]?.focus();
  }, [value]);

  const update = (next) => onChange(next.join('').slice(0, length));

  const handleChange = (index, raw) => {
    const digit = raw.replace(/\D/g, '').slice(-1);
    const next = [...digits];
    next[index] = digit;
    update(next);
    if (digit && index < length - 1) inputs.current[index + 1]?.focus();
  };

  const handleKeyDown = (index, e) => {
    if (e.key === 'Backspace' && !digits[index] && index > 0) {
      inputs.current[index - 1]?.focus();
    }
    if (e.key === 'ArrowLeft' && index > 0) inputs.current[index - 1]?.focus();
    if (e.key === 'ArrowRight' && index < length - 1) inputs.current[index + 1]?.focus();
  };

  const handlePaste = (e) => {
    const pasted = e.clipboardData.getData('text').replace(/\D/g, '').slice(0, length);
    if (!pasted) return;
    e.preventDefault();
    onChange(pasted);
    inputs.current[Math.min(pasted.length, length - 1)]?.focus();
  };

  return (
    <div className={`otp ${hasError ? 'otp--error' : ''} ${success ? 'otp--ok' : ''}`} onPaste={handlePaste} role="group" aria-label={t('auth.otpCode')}>
      {digits.map((digit, i) => (
        <input
          key={i}
          ref={(el) => (inputs.current[i] = el)}
          className="otp__cell"
          type="text"
          inputMode="numeric"
          autoComplete={i === 0 ? 'one-time-code' : 'off'}
          maxLength={1}
          value={digit}
          disabled={disabled}
          aria-label={`${i + 1}. hane`}
          enterKeyHint={i === length - 1 ? 'done' : 'next'}
          onChange={(e) => handleChange(i, e.target.value)}
          onKeyDown={(e) => handleKeyDown(i, e)}
          onFocus={(e) => e.target.select()}
        />
      ))}
    </div>
  );
}
