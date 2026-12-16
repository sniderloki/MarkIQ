import { Fragment, useEffect, useRef, useState } from 'react'
import { Bell, ChevronDown, Command, LogOut, Megaphone, Menu, Search, X } from 'lucide-react'
import { Link, useLocation, useNavigate } from 'react-router-dom'
import { useAuth } from '../../context/AuthContext'
import useApi from '../../services/useApi'
import { apiRequest } from '../../services/api'

const breadcrumbs = {
  '/': ['Dashboard'],
  '/business': ['Business profile', 'Business details'],
  '/business/guidelines': ['Business profile', 'Brand guidelines & assets'],
  '/business/integrations': ['Business profile', 'Integrations & URLs'],
  '/campaigns': ['Content studio', 'Campaigns'],
  '/calendar': ['Content studio', 'Content calendar'],
  '/approvals': ['Content studio', 'Approvals'],
  '/agents': ['Content studio', 'Workflow status'],
  '/analytics': ['Analytics & reports'],
  '/settings': ['Settings'],
}

export default function Topbar({ onMenuClick }) {
  const { pathname } = useLocation()
  const { user, logout } = useAuth()
  const nav = useNavigate()
  const notifications = useApi('/api/notifications')
  const [query, setQuery] = useState('')
  const [searchOpen, setSearchOpen] = useState(false)
  const [searchResults, setSearchResults] = useState([])
  const [searchLoading, setSearchLoading] = useState(false)
  const [searchError, setSearchError] = useState('')
  const [noticeOpen, setNoticeOpen] = useState(false)
  const [accountOpen, setAccountOpen] = useState(false)
  const searchRef = useRef(null)
  const noticeRef = useRef(null)
  const accountRef = useRef(null)
  const initial = (user?.full_name || user?.name || 'U').trim()[0].toUpperCase()
  const unread = (notifications.data || []).filter(n => !n.is_read).length
  const trail = breadcrumbs[pathname] || ['MarkIQ']

  useEffect(() => {
    const outside = event => {
      if (!searchRef.current?.contains(event.target)) setSearchOpen(false)
      if (!noticeRef.current?.contains(event.target)) setNoticeOpen(false)
      if (!accountRef.current?.contains(event.target)) setAccountOpen(false)
      if (event.key === 'Escape') { setSearchOpen(false); setNoticeOpen(false); setAccountOpen(false) }
      if ((event.ctrlKey || event.metaKey) && event.key.toLowerCase() === 'k') { event.preventDefault(); setSearchOpen(true); searchRef.current?.querySelector('input')?.focus() }
    }
    document.addEventListener('mousedown', outside); document.addEventListener('keydown', outside)
    return () => { document.removeEventListener('mousedown', outside); document.removeEventListener('keydown', outside) }
  }, [])
  useEffect(() => { setSearchOpen(false); setNoticeOpen(false); setAccountOpen(false) }, [pathname])
  useEffect(() => {
    if (query.trim().length < 2) { setSearchResults([]); setSearchError(''); setSearchLoading(false); return }
    let active = true
    const timer = setTimeout(async () => {
      setSearchLoading(true)
      try { const result = await apiRequest(`/api/search?q=${encodeURIComponent(query.trim())}`); if (active) { setSearchResults(result.results || []); setSearchError('') } }
      catch (error) { if (active) { setSearchResults([]); setSearchError(error.message) } }
      finally { if (active) setSearchLoading(false) }
    }, 220)
    return () => { active = false; clearTimeout(timer) }
  }, [query])

  async function readAll() {
    try { await apiRequest('/api/notifications/read-all', { method: 'POST' }); await notifications.reload() } catch { /* notification read state remains available in inbox */ }
  }

  return <header className="topbar">
    <nav className="topbar-context" aria-label="Breadcrumb">
      <button type="button" className="mobile-menu-button" onClick={onMenuClick} aria-label="Open navigation"><Menu size={20} /></button>
      <span>Workspace</span>
      {trail.map((segment, index) => (
        <Fragment key={segment}>
          <span className="topbar-divider" aria-hidden="true">/</span>
          {index === trail.length - 1 ? <strong>{segment}</strong> : <span>{segment}</span>}
        </Fragment>
      ))}
    </nav>
    <div className="topbar-actions">
      <div className={`global-search ${searchOpen ? 'focused' : ''}`} ref={searchRef}>
        <Search size={17} /><input id="global-search" name="q" autoComplete="off" value={query} onFocus={() => setSearchOpen(true)} onChange={event => setQuery(event.target.value)} placeholder="Search campaigns, content, or insights..." aria-label="Search campaigns" />
        {query && <button type="button" className="search-clear" aria-label="Clear search" onClick={() => setQuery('')}><X size={14} /></button>}
        {!query && <kbd><Command size={11} /> K</kbd>}
        {searchOpen && <div className="search-results">
          {query ? searchLoading ? <span className="search-empty">Searching campaigns and content…</span> : searchError ? <span className="search-empty">Search unavailable: {searchError}</span> : searchResults.length ? searchResults.map(item => <button type="button" key={`${item.type}-${item.id}`} onClick={() => { nav(`/campaigns?campaign=${item.campaign_id}`); setQuery(''); setSearchOpen(false) }}><Search size={15} /><span><strong>{item.title}</strong><small>{item.type === 'campaign' ? 'Campaign' : item.detail}</small></span></button>) : <span className="search-empty">No matching campaigns or content</span>
            : <><Link to="/campaigns" onClick={() => setSearchOpen(false)}><MegaphoneIcon /><span><strong>Campaigns</strong><small>Search and manage campaign briefs</small></span></Link><Link to="/analytics" onClick={() => setSearchOpen(false)}><Search size={15} /><span><strong>Insights</strong><small>View recorded performance</small></span></Link></>}
        </div>}
      </div>
      <div className="topbar-popover-anchor" ref={noticeRef}>
        <button type="button" className={`topbar-icon-button ${noticeOpen ? 'selected' : ''}`} aria-label={`Notifications${unread ? `, ${unread} unread` : ''}`} onClick={() => { setNoticeOpen(value => !value); setAccountOpen(false) }}>
          <Bell size={19} />{unread > 0 && <span className="notification-dot" />}
        </button>
        {noticeOpen && <div className="topbar-popover notifications-popover"><div className="popover-heading"><strong>Notifications</strong>{unread > 0 && <button type="button" onClick={readAll}>Mark all read</button>}</div>
          {notifications.loading ? <p>Loading notifications…</p> : !notifications.data?.length ? <p>You’re all caught up.</p> : notifications.data.slice(0, 6).map(item => <div className={`notification-item ${item.is_read ? '' : 'unread'}`} key={item.id}><span className="notification-dot small" /><div><strong>{item.title}</strong><p>{item.message}</p><small>{new Date(item.created_at).toLocaleString()}</small></div></div>)}
        </div>}
      </div>
      <div className="topbar-popover-anchor" ref={accountRef}>
        <button type="button" className="account-trigger" aria-haspopup="menu" aria-expanded={accountOpen} aria-label="Account menu" onClick={() => { setAccountOpen(value => !value); setNoticeOpen(false) }}>
          <span className="user-avatar">{initial}</span><ChevronDown size={15} />
        </button>
        {accountOpen && <div className="topbar-popover account-popover" role="menu"><div className="account-summary"><strong>{user?.full_name || user?.name || 'Account'}</strong><small>{user?.email}</small></div>
          <button role="menuitem" onClick={() => { logout(); nav('/login') }}><LogOut size={16} />Sign out</button>
        </div>}
      </div>
    </div>
  </header>
}

function MegaphoneIcon() { return <Megaphone size={15} /> }
