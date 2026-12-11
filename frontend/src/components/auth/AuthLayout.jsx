import { Outlet } from 'react-router-dom'
import logo from '../../assets/markiq-logo.png'

export default function AuthLayout() {
  return (
    <div className="auth-shell">
      <aside className="auth-side">
        <img src={logo} alt="MarkIQ" className="auth-logo" />
        <div>
          <h2>Four AI agents. One marketing workflow.</h2>
          <p>Research, strategy, content and optimization, with you approving every step before it goes live.</p>
        </div>
        <div className="auth-bars" aria-hidden="true"><span /><span /><span /><span /></div>
      </aside>
      <main className="auth-main"><div className="auth-card"><Outlet /></div></main>
    </div>
  )
}
