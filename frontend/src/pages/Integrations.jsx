import { useEffect, useState } from 'react'
import { Plug, Youtube, CheckCircle2, AlertCircle, ExternalLink, Unplug } from 'lucide-react'
import PageHeader from '../components/ui/PageHeader'
import { apiRequest } from '../services/api'

export default function Integrations() {
  const [status, setStatus] = useState(null)
  const [error, setError] = useState('')
  const [busy, setBusy] = useState(false)
  const [message, setMessage] = useState('')

  async function load() {
    try {
      const result = await apiRequest('/api/integrations/youtube/status')
      setStatus(result)
    } catch (e) { setError(e.message) }
  }
  useEffect(() => {
    const query = new URLSearchParams(window.location.search)
    const result = query.get('youtube')
    if (result === 'connected') setMessage('YouTube channel connected successfully.')
    else if (result) setError(`YouTube connection result: ${result.replaceAll('_', ' ')}.`)
    load()
  }, [])

  async function connect() {
    setBusy(true); setError('')
    try {
      const result = await apiRequest('/api/integrations/youtube/connect')
      window.location.assign(result.authorization_url)
    } catch (e) { setError(e.message); setBusy(false) }
  }
  async function disconnect() {
    if (!window.confirm('Disconnect this YouTube channel from MarkIQ?')) return
    setBusy(true)
    try { await apiRequest('/api/integrations/youtube/disconnect', { method: 'DELETE' }); await load() }
    catch (e) { setError(e.message) }
    finally { setBusy(false) }
  }

  return <>
    <PageHeader title="Integrations" description="Connect the platforms MarkIQ can prepare content for and publish to." />
    {message && <p className="banner" role="status">{message}</p>}
    {error && <p className="banner" role="alert">{error}</p>}
    <section className="panel" style={{ maxWidth: 760 }}>
      <div style={{ display: 'flex', alignItems: 'center', gap: 14 }}>
        <div className="agent-step"><Youtube size={22} /></div>
        <div style={{ flex: 1 }}>
          <h2>YouTube</h2>
          <p className="panel-sub">Connect a channel using Google OAuth 2.0.</p>
        </div>
        {status?.connected
          ? <span className="badge completed"><CheckCircle2 size={13} /> Connected</span>
          : <span className="badge pending">Not connected</span>}
      </div>
      <div style={{ marginTop: 20 }}>
        {status?.connected ? <>
          <p><strong>{status.account_name}</strong></p>
          <p className="field-hint">Channel ID: {status.external_account_id}</p>
          <button className="ghost-dark" type="button" disabled={busy} onClick={disconnect}><Unplug size={15} /> Disconnect YouTube</button>
        </> : <>
          <p className="field-hint">Configuration: {status?.configured ? 'Google OAuth credentials detected.' : 'Google OAuth credentials are not configured on the backend.'}</p>
          {!status?.configured && status?.missing_configuration?.map(item => <p className="field-error" key={item}>{item}</p>)}
          <button className="primary-button" type="button" disabled={busy || !status?.configured} onClick={connect}>
            <Youtube size={16} /> {busy ? 'Connecting…' : 'Connect YouTube'}
          </button>
        </>}
      </div>
      <div className="field-hint" style={{ marginTop: 18 }}>
        Required Google Cloud setup: enable YouTube Data API v3, create a Web application OAuth client, and register the backend callback URI shown in your backend `.env`.
      </div>
    </section>
  </>
}
