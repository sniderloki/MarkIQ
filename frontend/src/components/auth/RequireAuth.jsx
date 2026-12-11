import { Navigate, Outlet, useLocation } from 'react-router-dom'
import { session } from '../../services/api'

export default function RequireAuth() {
  const location = useLocation()
  return session.get()?.access_token ? <Outlet /> : <Navigate to="/login" replace state={{ from: location.pathname }} />
}
