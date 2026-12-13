import Icon from '../common/Icon';

import { t } from '../../i18n';
/** Akış adımları (ör. Bilgiler → Doğrulama → Hazır). current: 0'dan başlayan sıra. */
export default function AuthSteps({ steps, current }) {
  return (
    <ol className="auth-steps" aria-label={t('auth.stepOf', { n: current + 1, total: steps.length })}>
      {steps.map((s, i) => (
        <li key={s} className={i < current ? 'is-done' : i === current ? 'is-current' : ''} aria-current={i === current ? 'step' : undefined}>
          <span className="auth-steps__dot">{i < current ? <Icon name="check" size={12} /> : i + 1}</span>
          <span className="auth-steps__label">{s}</span>
        </li>
      ))}
    </ol>
  );
}
