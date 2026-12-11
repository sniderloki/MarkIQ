import logo from '../../assets/markiq-logo.png'
import { useEffect, useState } from 'react'
import { apiRequest } from '../../services/api'
import { NavLink } from 'react-router-dom'
import {
  BarChart3, BookOpen, Bot, CalendarDays, CheckCircle2,
  LayoutDashboard, Megaphone, Plug, Settings2, Store
} from 'lucide-react'

const primary = [
  { to: '/', label: 'Dashboard', icon: LayoutDashboard, end: true },
  { to: '/business', label: 'Business Profile', icon: Store },
  { to: '/campaigns', label: 'Campaigns', icon: Megaphone },
  { to: '/calendar', label: 'Content Calendar', icon: CalendarDays },
  { to: '/agents', label: 'AI Agents', icon: Bot },
  { to: '/approvals', label: 'Approvals', icon: CheckCircle2 },
  { to: '/analytics', label: 'Analytics & Reports', icon: BarChart3 },
]
const resources = [
  { to: '/knowledge', label: 'Knowledge Base', icon: BookOpen },
  { to: '/integrations', label: 'Integrations', icon: Plug },
]

export default function Sidebar() {
  return (
    <aside className="sidebar">
      <div className="brand"><img src={logo} alt="MarkIQ" /></div>

      <p className="nav-label">Workspace</p>
      <nav className="nav-links">
        {primary.map(({ to, label, icon: Icon, end }) => (
          <NavLink key={to} to={to} end={end} className={({ isActive }) => `nav-link ${isActive ? 'active' : ''}`}>
            <Icon size={18} strokeWidth={1.8} /><span>{label}</span>
          </NavLink>
        ))}
      </nav>

      <p className="nav-label">Resources</p>
      <nav className="nav-links">
        {resources.map(({ to, label, icon: Icon }) => (
          <NavLink key={to} to={to} className={({ isActive }) => `nav-link ${isActive ? 'active' : ''}`}>
            <Icon size={18} strokeWidth={1.8} /><span>{label}</span>
          </NavLink>
        ))}
      </nav>

      <div className="sidebar-bottom">
        <SystemStatus />
        <NavLink to="/settings" className={({ isActive }) => `nav-link ${isActive ? 'active' : ''}`}>
          <Settings2 size={18} /><span>Settings</span>
        </NavLink>
      </div>
    </aside>
  )
}

function SystemStatus() {
  const [state, setState] = useState('checking')
  useEffect(() => { apiRequest('/api/health/database').then(() => setState('ok')).catch(() => setState('down')) }, [])
  const text = { checking: 'Checking connection…', ok: 'Database connected', down: 'Backend or database offline' }[state]
  return <div className="system-status"><span className={`status-dot ${state}`} /><div><strong>Agent workspace</strong><span>{text}</span></div></div>
}
