/* eslint-disable no-unused-vars, no-empty, react-hooks/set-state-in-effect, react-refresh/only-export-components */
import { Navigate, useLocation } from 'react-router-dom';
import { useAuth } from '../context/AuthContext';
import { ROLE_HOME } from '../constants/roles';

// allowedRoles opsional: jika diisi, hanya role tersebut yang boleh masuk.
export default function ProtectedRoute({ children, allowedRoles }) {
  const { isAuthenticated, roleSelected, user } = useAuth();
  const location = useLocation();

  if (!isAuthenticated) {
    return <Navigate to="/login" replace state={{ from: location }} />;
  }

  if (!roleSelected) {
    return <Navigate to="/pilih-peran" replace />;
  }

  if (allowedRoles && !allowedRoles.includes(user.role)) {
    return <Navigate to={ROLE_HOME[user.role] ?? '/pilih-peran'} replace />;
  }

  return children;
}
