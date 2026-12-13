import { Navigate, useLocation } from 'react-router-dom';
import { useAuth } from '../../context/AuthContext';
import BrandLoader from './BrandLoader';

import { t } from '../../i18n';
export default function ProtectedRoute({ children }) {
  const { isAuthenticated, ready } = useAuth();
  const location = useLocation();

  if (!ready) {
    return (
      <div className="boot-loader" role="status" aria-label={t('common.loading')}>
        <BrandLoader size={84} />
      </div>
    );
  }
  if (!isAuthenticated) {
    return <Navigate to="/giris" replace state={{ from: location.pathname + location.search }} />;
  }
  return children;
}
