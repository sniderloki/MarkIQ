import { useEffect, useState } from 'react'
import { Youtube, CheckCircle2, Unplug, ShieldCheck, LockKeyhole } from 'lucide-react'
import PageHeader from '../components/ui/PageHeader'
import { apiRequest } from '../services/api'

export default function Integrations() {
  const [status, setStatus] = useState(null)
  const [error, setError] = useState('')
  const [busy, setBusy] = useState(false)
  const [message, setMessage] = useState('')
  const [loading, setLoading] = useState(true)

  async function load() {
    try {
      const result = await apiRequest('/api/integrations/youtube/status')
      setStatus(result)
    } catch (e) { setError(e.message) }
    finally { setLoading(false) }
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
    <PageHeader title="Integrations" description="Manage connected platform accounts and the access MarkIQ needs for supported workflows." />
    {message && <p className="banner" role="status">{message}</p>}
    {error && <p className="banner" role="alert">{error}</p>}
    <section className="panel integration-card">
      <div className="integration-heading">
        <div className="integration-icon"><Youtube size={23} /></div>
        <div className="integration-title"><span className="eyebrow">Video platform</span><h2>YouTube</h2><p>Google OAuth 2.0 connection for account status and readiness checks.</p></div>
        {loading ? <span className="badge">Checking connection…</span> : status?.connected
          ? <span className="badge completed"><CheckCircle2 size={13} /> Connected</span>
          : <span className="badge pending">Not connected</span>}
      </div>
      {loading ? <div className="loading-panel"><span className="spinner"/> Checking account and permission status…</div> : <>
      <div className="integration-permissions"><div><ShieldCheck size={16}/><span><strong>Readiness checks</strong><small>Check whether approved content has required YouTube metadata.</small></span></div><div><LockKeyhole size={16}/><span><strong>Google OAuth permissions</strong><small>Read account details and authorize video upload scope. Publishing is not enabled in MarkIQ.</small></span></div></div>
      <div className="integration-account">
        {status?.connected ? <>
          <p className="field-hint">Connected account</p><p><strong>{status.account_name || 'YouTube channel'}</strong></p>
          <p className="field-hint">Channel ID: {status.external_account_id || 'Unavailable'}</p>
          <button className="ghost-dark" type="button" disabled={busy} onClick={disconnect}><Unplug size={15} /> Disconnect YouTube</button>
        </> : <>
          <p className="field-hint">Configuration: {status?.configured ? 'Google OAuth credentials detected.' : 'Google OAuth credentials are not configured on the backend.'}</p>
          {!status?.configured && status?.missing_configuration?.map(item => <p className="field-error" key={item}>{item}</p>)}
          <button className="primary-button" type="button" disabled={busy || !status?.configured} onClick={connect}>
            <Youtube size={16} /> {busy ? 'Connecting…' : 'Connect YouTube'}
          </button>
        </>}
      </div></>}
      {!status?.configured && !loading && <p className="integration-help">To enable connection, configure the Google OAuth client and callback URI in the backend environment.</p>}
    </section>
  </>
}
