import { Navigate } from 'react-router-dom';
import { useAuth } from '../../context/AuthContext';
import { isClubRep } from '../../utils/roles';

/** Yalnızca Kulüp Temsilcisi rolüne açık sayfalar için rota koruması. */
export default function ClubRepRoute({ children }) {
  const { user } = useAuth();
  if (!isClubRep(user)) return <Navigate to="/" replace />;
  return children;
}
