import { useState } from 'react'
import { Outlet } from 'react-router-dom'
import Sidebar from './Sidebar'
import Topbar from './Topbar'

export default function AppLayout() {
  const [mobileOpen, setMobileOpen] = useState(false)
  return (
    <div className={`app-shell ${mobileOpen ? 'navigation-open' : ''}`}>
      <Sidebar mobileOpen={mobileOpen} onNavigate={() => setMobileOpen(false)} />
      <div className="main-area">
        <Topbar onMenuClick={() => setMobileOpen(open => !open)} />
        <div className="page-content"><Outlet /></div>
      </div>
    </div>
  )
}
