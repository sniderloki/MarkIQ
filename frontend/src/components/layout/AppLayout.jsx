import { useState } from 'react'
import { Outlet } from 'react-router-dom'
import Sidebar from './Sidebar'
import Topbar from './Topbar'
import { WorkspaceProvider } from '../../context/WorkspaceContext'

export default function AppLayout() {
  const [mobileOpen, setMobileOpen] = useState(false)
  return (
    <WorkspaceProvider>
      <div className={`app-shell ${mobileOpen ? 'navigation-open' : ''}`}>
        <Sidebar mobileOpen={mobileOpen} onNavigate={() => setMobileOpen(false)} />
        <div className="main-area">
          <Topbar onMenuClick={() => setMobileOpen(open => !open)} />
          <div className="page-content"><Outlet /></div>
        </div>
      </div>
    </WorkspaceProvider>
  )
}
