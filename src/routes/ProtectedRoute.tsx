import { Navigate, Outlet, useLocation } from 'react-router-dom';
import { useAuthStore } from '@/store/useAuthStore';

export function CustomerProtectedRoute() {
  const { currentUser, authToken } = useAuthStore();
  const location = useLocation();

  if (!currentUser || !authToken || currentUser.role !== 'customer') {
    const redirect = encodeURIComponent(location.pathname + location.search);
    return <Navigate to={`/login?redirect=${redirect}`} replace />;
  }

  return <Outlet />;
}

export function AdminProtectedRoute() {
  const { currentUser, authToken } = useAuthStore();

  if (!currentUser || !authToken) {
    return <Navigate to="/admin/login" replace />;
  }

  if (currentUser.role !== 'admin') {
    return <Navigate to="/" replace />;
  }

  return <Outlet />;
}
