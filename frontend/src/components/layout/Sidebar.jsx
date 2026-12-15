import logo from '../../assets/markiq-logo.png'
import { useEffect, useState } from 'react'
import { NavLink, Link, useLocation } from 'react-router-dom'
import { apiRequest } from '../../services/api'
import useApi from '../../services/useApi'
import {
  BarChart3, BookOpen, Bot, CalendarDays, CheckCircle2, ChevronDown,
  ChevronRight, Clapperboard, LayoutDashboard,
  Megaphone, Plug, Settings2, Sparkles, Store,
} from 'lucide-react'

const navigation = [
  { to: '/', label: 'Dashboard', icon: LayoutDashboard, end: true },
  { to: '/business', label: 'Business Profile', icon: Store },
  { to: '/campaigns', label: 'Campaigns', icon: Megaphone },
]
const groups = [
  { label: 'Content Studio', icon: Clapperboard, items: [
    { label: 'Campaign workspace', icon: Megaphone, to: '/campaigns' },
    { label: 'Content calendar', icon: CalendarDays, to: '/calendar' },
  ] },
  { label: 'Marketing Intelligence', icon: Bot, items: [
    { label: 'Workflow status', icon: Sparkles, to: '/agents' },
    { label: 'Analytics & reports', icon: BarChart3, to: '/analytics' },
  ] },
]
const finalLinks = [
  { to: '/approvals', label: 'Approvals', icon: CheckCircle2 },
  { to: '/knowledge', label: 'Brand Guidelines & Assets', icon: BookOpen },
  { to: '/integrations', label: 'Integrations', icon: Plug },
]

export default function Sidebar({ mobileOpen = false, onNavigate = () => {} }) {
  const location = useLocation()
  const settings = useApi('/api/settings')
  const [expanded, setExpanded] = useState({ 'Content Studio': true, 'Marketing Intelligence': true })
  useEffect(() => {
    setExpanded(current => ({ ...current, 'Content Studio': ['/campaigns', '/calendar'].includes(location.pathname) || current['Content Studio'],
      'Marketing Intelligence': ['/agents', '/analytics'].includes(location.pathname) || current['Marketing Intelligence'] }))
  }, [location.pathname])
  const org = settings.data?.organization?.name || 'Workspace'
  const plan = settings.data?.subscription?.plan || 'Workspace'
  const status = settings.data?.subscription?.status || 'Active'
  return <>
    {mobileOpen && <button aria-label="Close navigation" className="sidebar-backdrop" onClick={onNavigate} />}
    <aside className={`sidebar ${mobileOpen ? 'mobile-open' : ''}`}>
      <Link to="/" className="brand" onClick={onNavigate}><img src={logo} alt="MarkIQ" /><span>Marketing Automation Platform</span></Link>
      <div className="sidebar-scroll">
        <p className="nav-label">Workspace</p>
        <nav className="nav-links">
          {navigation.map(({ to, label, icon: Icon, end }) => <NavLink key={to} to={to} end={end} onClick={onNavigate} className={({ isActive }) => `nav-link ${isActive ? 'active' : ''}`}>
            <Icon size={18} strokeWidth={1.8} /><span>{label}</span></NavLink>)}
          {groups.map(group => { const open = expanded[group.label]; const GroupIcon = group.icon
            return <div className={`nav-group ${open ? 'expanded' : ''}`} key={group.label}>
              <button type="button" aria-expanded={open} className={`nav-link nav-group-toggle ${group.items.some(item => location.pathname === item.to) ? 'group-active' : ''}`} onClick={() => setExpanded(s => ({ ...s, [group.label]: !s[group.label] }))}>
                <GroupIcon size={18} strokeWidth={1.8} /><span>{group.label}</span>{open ? <ChevronDown size={15} /> : <ChevronRight size={15} />}
              </button>
              {open && <div className="nav-submenu">{group.items.map(item => { const Icon = item.icon
                return <NavLink key={item.label} to={item.to} onClick={onNavigate} className={({ isActive }) => `nav-sublink ${isActive ? 'active' : ''}`} title={item.label}>
                  <span className="submenu-dot" /><Icon size={15} /><span>{item.label}</span>
                </NavLink>})}</div>}
            </div>})}
          {finalLinks.map(({ to, label, icon: Icon }) => <NavLink key={to} to={to} onClick={onNavigate} className={({ isActive }) => `nav-link ${isActive ? 'active' : ''}`}>
            <Icon size={18} strokeWidth={1.8} /><span>{label}</span></NavLink>)}
        </nav>
      </div>
      <div className="sidebar-bottom">
        <Link to="/settings" onClick={onNavigate} className="workspace-plan"><span className="plan-crown"><Sparkles size={19} /></span><span><strong>{plan}</strong><small>{status} · {org}</small></span><ChevronRight size={17} /></Link>
        <SystemStatus />
        <NavLink to="/settings" onClick={onNavigate} className={({ isActive }) => `nav-link settings-link ${isActive ? 'active' : ''}`}><Settings2 size={18} /><span>Settings</span></NavLink>
      </div>
    </aside>
  </>
}

function SystemStatus() {
  const [state, setState] = useState('checking')
  useEffect(() => {
    let active = true
    Promise.all([apiRequest('/api/health'), apiRequest('/api/health/database')])
      .then(([, database]) => { if (active) setState(database.status === 'connected' ? 'ok' : 'database-down') })
      .catch(error => { if (active) setState(error.path === '/api/health/database' ? 'database-down' : 'down') })
    return () => { active = false }
  }, [])
  const text = { checking: 'Checking API and database…', ok: 'API and database healthy', 'database-down': 'API available · database unavailable', down: 'Backend API unavailable' }[state]
  return <div className="system-status"><span className={`status-dot ${state}`} /><div><strong>Workspace status</strong><span>{text}</span></div></div>
}
