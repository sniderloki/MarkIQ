import { Navigate, Route, Routes, useLocation } from 'react-router-dom'
import AppLayout from './components/layout/AppLayout'
import Dashboard from './pages/Dashboard'
import Campaigns from './pages/Campaigns'
import ContentCalendar from './pages/ContentCalendar'
import Agents from './pages/Agents'
import Approvals from './pages/Approvals'
import Analytics from './pages/Analytics'
import BusinessProfile from './pages/BusinessProfile'
import Settings from './pages/Settings'
import NotFound from './pages/NotFound'
import AuthLayout from './components/auth/AuthLayout'
import Login from './pages/auth/Login'
import Register from './pages/auth/Register'
import ForgotPassword from './pages/auth/ForgotPassword'
import ResetPassword from './pages/auth/ResetPassword'
import RequireAuth from './components/auth/RequireAuth'

export default function App() {
  return (
    <Routes>
      <Route element={<RequireAuth />}>
      <Route element={<AppLayout />}>
        <Route index element={<Dashboard />} />
        <Route path="business" element={<BusinessProfile section="core" />} />
        <Route path="business/guidelines" element={<BusinessProfile section="guidelines" />} />
        <Route path="business/assets" element={<Navigate to="/business/guidelines" replace />} />
        <Route path="business/integrations" element={<BusinessProfile section="integrations" />} />
        <Route path="campaigns" element={<Campaigns />} />
        <Route path="calendar" element={<ContentCalendar />} />
        <Route path="agents" element={<Agents />} />
        <Route path="approvals" element={<Approvals />} />
        <Route path="analytics" element={<Analytics />} />
        <Route path="knowledge" element={<Navigate to="/business/guidelines" replace />} />
        <Route path="integrations" element={<IntegrationsRedirect />} />
        <Route path="settings" element={<Settings />} />
        <Route path="*" element={<NotFound />} />
      </Route>
      </Route>
      <Route element={<AuthLayout />}>
        <Route path="/login" element={<Login />} />
        <Route path="/register" element={<Register />} />
        <Route path="/forgot-password" element={<ForgotPassword />} />
        <Route path="/reset-password" element={<ResetPassword />} />
      </Route>
    </Routes>
  )
}

function IntegrationsRedirect() {
  const { search } = useLocation()
  return <Navigate to={`/business/integrations${search}`} replace />
}
