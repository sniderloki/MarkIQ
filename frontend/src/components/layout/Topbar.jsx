import { useEffect, useRef, useState } from 'react'
import { Bell, LogOut, Search, Settings2 } from 'lucide-react'
import { Link, useLocation, useNavigate } from 'react-router-dom'
import { session } from '../../services/api'

const titles = {
  '/': 'Dashboard', '/business': 'Business profile', '/campaigns': 'Campaigns',
  '/calendar': 'Content calendar', '/agents': 'AI agents', '/approvals': 'Approvals',
  '/analytics': 'Analytics and reports', '/knowledge': 'Knowledge base',
  '/integrations': 'Integrations', '/settings': 'Settings',
}

export default function Topbar() {
  const { pathname } = useLocation()
  const [open, setOpen] = useState(false)
  const nav = useNavigate()
  const user = session.get()?.user
  const initial = (user?.name || 'U').trim()[0].toUpperCase()
  const ref = useRef()
  useEffect(() => {
    const close = e => { if (!ref.current?.contains(e.target) || e.key === 'Escape') setOpen(false) }
    document.addEventListener('mousedown', close); document.addEventListener('keydown', close)
    return () => { document.removeEventListener('mousedown', close); document.removeEventListener('keydown', close) }
  }, [])
  useEffect(() => setOpen(false), [pathname])
  return (
    <header className="topbar">
      <div className="breadcrumb"><span>Workspace</span><span>/</span><strong>{titles[pathname] || 'Not found'}</strong></div>
      <div className="topbar-actions">
        <button className="icon-button" aria-label="Search"><Search size={18} /></button>
        <button className="icon-button" aria-label="Notifications"><Bell size={18} /></button>
        <div className="account" ref={ref}>
          <button className="mini-avatar" aria-haspopup="menu" aria-expanded={open} onClick={() => setOpen(o => !o)} title={user?.email}>{initial}</button>
          <div className={`menu ${open ? 'open' : ''}`} role="menu">
            <Link to="/settings" role="menuitem"><Settings2 size={16} /> Settings</Link>
            <button role="menuitem" onClick={() => { session.clear(); nav('/login') }}><LogOut size={16} /> Sign out</button>
          </div>
        </div>
      </div>
    </header>
  )
}
