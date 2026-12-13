import { useT } from '../../i18n';

export default function RoleBadge({ role }) {
  const { t } = useT();
  const label = t(`role.${role}`);
  return <span className={`role-badge role-badge--${role}`}>{label === `role.${role}` ? role : label}</span>;
}
