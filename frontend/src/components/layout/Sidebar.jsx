import logo from '../../assets/markiq-logo.png'
import { useEffect, useRef, useState } from 'react'
import { NavLink, Link, useLocation } from 'react-router-dom'
import { useAuth } from '../../context/AuthContext'
import { useWorkspace } from '../../context/WorkspaceContext'
import { apiRequest } from '../../services/api'
import {
  BarChart3, Building2, CalendarDays, CheckCircle2, ChevronDown,
  ChevronRight, Clapperboard, LayoutDashboard,
  Megaphone, Palette, Plug, Store, Workflow,
} from 'lucide-react'

const navigation = [
  { to: '/', label: 'Dashboard', icon: LayoutDashboard, end: true },
]
const groups = [
  { label: 'Business profile', icon: Store, items: [
    { label: 'Business details', icon: Store, to: '/business', end: true },
    { label: 'Brand guidelines & assets', icon: Palette, to: '/business/guidelines' },
    { label: 'Integrations & URLs', icon: Plug, to: '/business/integrations' },
  ] },
  { label: 'Content studio', icon: Clapperboard, items: [
    { label: 'Campaigns', icon: Megaphone, to: '/campaigns' },
    { label: 'Content calendar', icon: CalendarDays, to: '/calendar' },
    { label: 'Approvals', icon: CheckCircle2, to: '/approvals' },
    { label: 'Workflow status', icon: Workflow, to: '/agents' },
  ] },
]
const finalLinks = [
  { to: '/analytics', label: 'Analytics & reports', icon: BarChart3 },
]

function capitalizeWord(value, fallback) {
  const raw = String(value || fallback || '').trim()
  if (!raw) return ''
  return raw.charAt(0).toUpperCase() + raw.slice(1).toLowerCase()
}

export default function Sidebar({ mobileOpen = false, onNavigate = () => {} }) {
  const location = useLocation()
  const { organization, switchWorkspace } = useAuth()
  const { settings, workspaces } = useWorkspace()
  const [expanded, setExpanded] = useState({ 'Business profile': true, 'Content studio': true })
  const [wsOpen, setWsOpen] = useState(false)
  const [wsBusy, setWsBusy] = useState(false)
  const [creatingWs, setCreatingWs] = useState(false)
  const [newWsName, setNewWsName] = useState('')
  const [wsError, setWsError] = useState('')
  const wsRef = useRef(null)

  function activateWorkspace(workspace) {
    switchWorkspace(workspace)
    window.location.reload()
  }

  async function createWorkspace(event) {
    event.preventDefault()
    const trimmed = newWsName.trim()
    if (trimmed.length < 2) {
      setWsError('Enter at least 2 characters.')
      return
    }
    setWsBusy(true)
    setWsError('')
    try {
      const created = await apiRequest('/api/workspaces', { body: { name: trimmed } })
      activateWorkspace(created)
    } catch (e) {
      setWsError(e.message)
      setWsBusy(false)
    }
  }

  useEffect(() => {
    setExpanded(current => ({
      ...current,
      'Business profile': location.pathname.startsWith('/business') || current['Business profile'],
      'Content studio': ['/campaigns', '/calendar', '/approvals', '/agents'].includes(location.pathname) || current['Content studio'],
    }))
    setWsOpen(false)
    setCreatingWs(false)
    setWsError('')
  }, [location.pathname])

  useEffect(() => {
    if (!wsOpen) return undefined
    const onKeyDown = event => { if (event.key === 'Escape') { setWsOpen(false); setCreatingWs(false); setWsError('') } }
    const onPointerDown = event => {
      if (wsRef.current && !wsRef.current.contains(event.target)) { setWsOpen(false); setCreatingWs(false); setWsError('') }
    }
    window.addEventListener('keydown', onKeyDown)
    window.addEventListener('mousedown', onPointerDown)
    return () => {
      window.removeEventListener('keydown', onKeyDown)
      window.removeEventListener('mousedown', onPointerDown)
    }
  }, [wsOpen])

  const org = settings.data?.organization?.name || organization?.name || 'Workspace'
  const role = capitalizeWord(settings.data?.role, 'Member')
  const plan = capitalizeWord(settings.data?.subscription?.plan, 'Workspace')
  const status = capitalizeWord(settings.data?.subscription?.status, 'Active')

  return <>
    {mobileOpen && <button aria-label="Close navigation" className="sidebar-backdrop" onClick={onNavigate} />}
    <aside className={`sidebar ${mobileOpen ? 'mobile-open' : ''}`}>
      <Link to="/" className="brand" onClick={onNavigate}><img src={logo} alt="MarkIQ" /><span>Marketing Automation Platform</span></Link>

      <div className="sidebar-workspace-wrap" ref={wsRef}>
        <button
          type="button"
          className="sidebar-workspace"
          aria-expanded={wsOpen}
          onClick={() => setWsOpen(open => !open)}
        >
          <span className="workspace-badge-icon"><Building2 size={15} /></span>
          <span className="workspace-meta">
            <strong>{org}</strong>
            <small>{role} workspace</small>
          </span>
          <ChevronDown size={15} className={`workspace-chevron ${wsOpen ? 'open' : ''}`} />
        </button>
        {wsOpen && (
          <div className="sidebar-workspace-menu">
            <div className="sidebar-workspace-active">
              <span>Active workspace</span>
              <strong>{org}</strong>
            </div>
            {(workspaces.data || []).map(workspace => (
              <button
                key={workspace.id}
                type="button"
                className={`sidebar-workspace-option ${workspace.is_active ? 'active' : ''}`}
                disabled={workspace.is_active || wsBusy}
                onClick={() => activateWorkspace(workspace)}
              >
                <span>{workspace.name}</span>
                <small>{workspace.role === 'owner' ? 'Owner' : 'Member'}</small>
              </button>
            ))}
            {creatingWs ? (
              <form className="sidebar-workspace-create" onSubmit={createWorkspace}>
                <input
                  id="new-workspace-name"
                  name="workspace_name"
                  type="text"
                  autoComplete="organization"
                  placeholder="Workspace name…"
                  value={newWsName}
                  onChange={e => { setNewWsName(e.target.value); setWsError('') }}
                  disabled={wsBusy}
                  autoFocus
                />
                {wsError && <small className="field-error" role="alert">{wsError}</small>}
                <div className="sidebar-workspace-create-actions">
                  <button type="submit" className="primary-button" disabled={wsBusy}>
                    {wsBusy ? 'Creating…' : 'Create'}
                  </button>
                  <button type="button" className="ghost-dark" disabled={wsBusy} onClick={() => { setCreatingWs(false); setNewWsName(''); setWsError('') }}>
                    Cancel
                  </button>
                </div>
              </form>
            ) : (
              <button type="button" className="sidebar-workspace-option new" disabled={wsBusy} onClick={() => { setCreatingWs(true); setWsError('') }}>
                <span>+ New workspace</span>
              </button>
            )}
            <Link to="/settings" onClick={() => { setWsOpen(false); onNavigate() }}>Manage workspace settings</Link>
          </div>
        )}
      </div>

      <div className="sidebar-scroll">
        <p className="nav-label">Workspace</p>
        <nav className="nav-links">
          {navigation.map(({ to, label, icon: Icon, end }) => (
            <NavLink key={to} to={to} end={end} onClick={onNavigate} className={({ isActive }) => `nav-link ${isActive ? 'active' : ''}`}>
              <Icon size={18} strokeWidth={1.8} /><span>{label}</span>
            </NavLink>
          ))}
          {groups.map(group => {
            const open = expanded[group.label]
            const GroupIcon = group.icon
            const groupActive = group.items.some(item => location.pathname === item.to)
            return (
              <div className={`nav-group ${open ? 'expanded' : ''}`} key={group.label}>
                <button
                  type="button"
                  aria-expanded={open}
                  className={`nav-link nav-group-toggle ${groupActive ? 'group-active' : ''}`}
                  onClick={() => setExpanded(s => ({ ...s, [group.label]: !s[group.label] }))}
                >
                  <GroupIcon size={18} strokeWidth={1.8} />
                  <span>{group.label}</span>
                  {open ? <ChevronDown size={15} /> : <ChevronRight size={15} />}
                </button>
                {open && (
                  <div className="nav-submenu">
                    {group.items.map(item => {
                      const Icon = item.icon
                      return (
                        <NavLink
                          key={item.to}
                          to={item.to}
                          end={item.end}
                          onClick={onNavigate}
                          className={({ isActive }) => `nav-sublink ${isActive ? 'active' : ''}`}
                        >
                          <Icon size={15} />
                          <span>{item.label}</span>
                        </NavLink>
                      )
                    })}
                  </div>
                )}
              </div>
            )
          })}
          {finalLinks.map(({ to, label, icon: Icon }) => (
            <NavLink key={to} to={to} onClick={onNavigate} className={({ isActive }) => `nav-link ${isActive ? 'active' : ''}`}>
              <Icon size={18} strokeWidth={1.8} /><span>{label}</span>
            </NavLink>
          ))}
        </nav>
      </div>
      <div className="sidebar-bottom">
        <Link to="/settings" onClick={onNavigate} className="workspace-plan">
          <span>
            <strong>{plan}</strong>
            <small>{status} · {org}</small>
          </span>
        </Link>
        <SystemStatus />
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
