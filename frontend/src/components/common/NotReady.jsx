import Icon from './Icon';
import { useT } from '../../i18n';

/** SQL henüz çalıştırılmadıysa çökme yerine sakin bir "henüz hazır değil" kartı. */
export default function NotReady({ file, icon = 'hardDrive' }) {
  const { t } = useT();
  return (
    <div className="ds-empty card" role="status">
      <svg className="ds-empty__art" viewBox="0 0 200 120" aria-hidden="true">
        <rect x="30" y="22" width="140" height="84" rx="14" fill="var(--surface-3)" />
        <rect x="46" y="40" width="70" height="8" rx="4" fill="var(--border-strong)" />
        <rect x="46" y="56" width="108" height="8" rx="4" fill="var(--border)" />
        <rect x="46" y="72" width="88" height="8" rx="4" fill="var(--border)" />
        <circle cx="160" cy="28" r="18" fill="var(--brand)" opacity=".9" />
        <path d="M160 19v10M160 35v.5" stroke="#fff" strokeWidth="3.5" strokeLinecap="round" />
      </svg>
      <span className="empty__icon"><Icon name={icon} size={26} /></span>
      <h3>{t('common.notReady')}</h3>
      <p>{t('common.notReadyText', { file })}</p>
    </div>
  );
}
