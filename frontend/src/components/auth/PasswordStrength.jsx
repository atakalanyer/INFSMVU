import Icon from '../common/Icon';

import { t } from '../../i18n';
// i18n-yok (yaygın parolalar listesi)
const COMMON = ['12345678', '123456789', 'parola', 'password', 'qwerty', 'fsmvu', 'fsm123', 'sifre', 'şifre', 'abc12345', '11111111'];

/** Parolanın gücünü 0–4 arasında puanlar (yalnızca gösterge; kurallar validatePassword'da). */
export function scorePassword(pw = '', hints = []) {
  if (!pw) return 0;
  let s = 0;
  if (pw.length >= 8) s += 1;
  if (pw.length >= 12) s += 1;
  if (/[A-Za-zÇĞİÖŞÜçğıöşü]/.test(pw) && /\d/.test(pw)) s += 1;
  if (/[a-zçğıöşü]/.test(pw) && /[A-ZÇĞİÖŞÜ]/.test(pw)) s += 1;
  if (/[^A-Za-z0-9ÇĞİÖŞÜçğıöşü]/.test(pw)) s += 1;
  const low = pw.toLocaleLowerCase('tr');
  if (COMMON.some((c) => low.includes(c))) s -= 2;
  if (hints.filter((h) => h && h.length >= 3).some((h) => low.includes(h.toLocaleLowerCase('tr')))) s -= 1;
  if (/^(.)\1+$/.test(pw)) s = 0;
  return Math.max(0, Math.min(4, s));
}
const LEVELS = [
  { get label() { return t('pw.veryWeak'); }, tone: 'bad' },
  { get label() { return t('pw.weak'); }, tone: 'bad' },
  { label: 'Orta', tone: 'mid' },
  { get label() { return t('pw.good'); }, tone: 'good' },
  { get label() { return t('pw.strong'); }, tone: 'great' },
];

/**
 * Parola gücü çubuğu + şart listesi. hints: kullanıcının adı / e-posta parçaları (parolada geçmesin diye).
 */
export default function PasswordStrength({ value = '', hints = [], id }) {
  if (!value) return null;
  const score = scorePassword(value, hints);
  const lvl = LEVELS[score];
  const rules = [
    { ok: value.length >= 8, text: 'En az 8 karakter' },
    { ok: /[A-Za-zÇĞİÖŞÜçğıöşü]/.test(value), text: t('pw.letter') },
    { ok: /\d/.test(value), text: t('pw.digit') },
  ];
  const tips = [
    !(/[a-zçğıöşü]/.test(value) && /[A-ZÇĞİÖŞÜ]/.test(value)) && t('pw.tipCase'),
    !/[^A-Za-z0-9ÇĞİÖŞÜçğıöşü]/.test(value) && t('pw.tipSymbol'),
    value.length < 12 && t('pw.tipLength'),
  ].filter(Boolean);
  return (
    <div className={`pw-meter pw-meter--${lvl.tone}`} id={id} aria-live="polite">
      <div className="pw-meter__bar" role="meter" aria-valuemin={0} aria-valuemax={4} aria-valuenow={score} aria-label={t('pw.strength', { x: lvl.label })}>
        {[0, 1, 2, 3].map((i) => <i key={i} className={i < Math.max(1, score) ? 'is-on' : ''} />)}
      </div>
      <div className="pw-meter__row">
        <strong>{t('pw.strength', { x: lvl.label })}</strong>
        {score >= 2 && tips.length > 0 && <small>{t('pw.tip', { x: tips[0] })}</small>}
      </div>
      <ul className="pw-meter__rules">
        {rules.map((r) => (
          <li key={r.text} className={r.ok ? 'is-ok' : ''}>
            <Icon name={r.ok ? 'check' : 'x'} size={13} /> {r.text}
          </li>
        ))}
      </ul>
    </div>
  );
}
