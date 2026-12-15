import { useEffect, useState } from 'react'
import { Youtube, CheckCircle2, Unplug, ShieldCheck, LockKeyhole, Plug } from 'lucide-react'
import youtubeLogo from '../assets/youtube.webp'
import PageHeader from '../components/ui/PageHeader'
import { apiRequest } from '../services/api'
import useApi from '../services/useApi'

const YOUTUBE_CALLBACK_KEY = 'markiq_youtube_callback_result'

export function YouTubeIntegrationCard() {
  const [status, setStatus] = useState(null)
  const [error, setError] = useState('')
  const [busy, setBusy] = useState(false)
  const [message, setMessage] = useState('')
  const [loading, setLoading] = useState(true)

  async function load({ preserveError = false } = {}) {
    if (!preserveError) setError('')
    try {
      const result = await apiRequest('/api/integrations/youtube/status')
      setStatus(result)
    } catch (e) {
      setError(current => preserveError && current ? current : `Could not load YouTube connection status: ${e.message}`)
    }
    finally { setLoading(false) }
  }
  useEffect(() => {
    const url = new URL(window.location.href)
    const query = url.searchParams
    let callback = null
    const result = query.get('youtube')
    if (result) {
      callback = { result, reason: query.get('reason') }
      sessionStorage.setItem(YOUTUBE_CALLBACK_KEY, JSON.stringify(callback))
    } else {
      try { callback = JSON.parse(sessionStorage.getItem(YOUTUBE_CALLBACK_KEY) || 'null') } catch { callback = null }
    }
    const callbackResult = callback?.result
    if (callbackResult === 'connected') setMessage('YouTube channel connected successfully.')
    else if (callbackResult === 'denied') setError('YouTube authorization was cancelled. You can connect again when ready.')
    else if (callbackResult === 'invalid_state') setError('The YouTube authorization expired or could not be verified. Start the connection again.')
    else if (callbackResult === 'no_channel') setError('Google authorization succeeded, but this account has no YouTube channel available to MarkIQ.')
    else if (callbackResult === 'error') {
      const reason = callback?.reason
      const messages = {
        token_exchange: 'Google rejected the authorization code. Check the OAuth redirect URI in Google Cloud and restart the connection.',
        missing_code_verifier: 'This authorization was started before the PKCE fix. Start a new YouTube connection to finish safely.',
        channel_lookup: 'Google authorization succeeded, but MarkIQ could not read the YouTube channel. Check YouTube Data API access and granted permissions.',
        save_connection: 'The YouTube channel was read, but MarkIQ could not save the connection. Check backend database and token encryption settings.',
        missing_callback_parameters: 'Google returned an incomplete authorization response. Start the connection again.',
      }
      setError(messages[reason] || 'YouTube connection failed. Check the backend logs for the callback error and try again.')
    }
    if (result) {
      url.searchParams.delete('youtube')
      url.searchParams.delete('reason')
      window.history.replaceState({}, '', `${url.pathname}${url.search}${url.hash}`)
    }
    if (callback) window.setTimeout(() => sessionStorage.removeItem(YOUTUBE_CALLBACK_KEY), 0)
    load({ preserveError: callbackResult === 'error' || callbackResult === 'denied' || callbackResult === 'invalid_state' || callbackResult === 'no_channel' })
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
    {message && <p className="success-banner" role="status">{message}</p>}
    {error && <p className="banner" role="alert">{error}</p>}
    <section className="panel integration-card" style={{ maxWidth: 'none', marginBottom: 16 }}>
      <div className="integration-heading">
        <div className="integration-icon"><img src={youtubeLogo} alt="YouTube" /></div>
        <div className="integration-title"><span className="eyebrow">Platform integration</span><h2>YouTube</h2><p>Google OAuth 2.0 connection for video publishing, readiness checks, and metric sync.</p></div>
        {loading ? <span className="badge">Checking connection…</span> : status?.connected
          ? <span className="badge completed"><CheckCircle2 size={13} /> Connected</span>
          : <span className="badge pending">Not connected</span>}
      </div>
      {loading ? <div className="loading-panel"><span className="spinner"/> Checking account and permission status…</div> : <>
      <div className="integration-permissions"><div><ShieldCheck size={16}/><span><strong>Readiness checks</strong><small>Check whether approved content has required YouTube metadata.</small></span></div><div><LockKeyhole size={16}/><span><strong>Google OAuth permissions</strong><small>Read channel details, authorize uploads for approved videos, and sync video statistics.</small></span></div></div>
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

export function ProviderCatalog() {
  const { data, loading, error } = useApi('/api/integrations/providers')
  if (loading && !data) return <div className="panel loading-panel"><span className="spinner" /> Loading platform providers…</div>
  if (error) return <p className="banner" role="alert">{error}</p>
  const providers = (data || []).filter(provider => provider.platform !== 'youtube')
  if (!providers.length) return null
  return <>
    <div className="detail-section-heading" style={{ marginTop: 22 }}>
      <div>
        <h3>More platform providers</h3>
        <p>YouTube is the only live publisher and metric-sync provider today. Other platforms are registered for future adapters.</p>
      </div>
    </div>
    {providers.map(provider => (
      <section className="panel integration-card" style={{ maxWidth: 'none', marginBottom: 12 }} key={provider.platform}>
        <div className="integration-heading">
          <div className="integration-icon" aria-hidden="true">
            <span style={{ display: 'grid', placeItems: 'center', width: 48, height: 48, borderRadius: 10, background: '#23262b', color: '#ff946b' }}>
              <Plug size={22} />
            </span>
          </div>
          <div className="integration-title">
            <span className="eyebrow">Platform provider</span>
            <h2>{provider.name}</h2>
            <p>{provider.description}</p>
          </div>
          {provider.connected
            ? <span className="badge completed"><CheckCircle2 size={13} /> Connected</span>
            : <span className="badge pending">Not connected</span>}
        </div>
        <div className="integration-account">
          {provider.connected && <p className="field-hint">Connected account: <strong>{provider.account_name || provider.name}</strong></p>}
          <p className="field-hint">
            {provider.configured
              ? 'Backend credentials detected; direct OAuth is not enabled for this provider yet.'
              : `Backend credentials not configured${provider.missing_configuration?.length ? `: ${provider.missing_configuration.join(', ')}` : '.'}`}
          </p>
          <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap', marginTop: 10 }}>
            <span className={`badge ${provider.supports_publish ? 'completed' : 'pending'}`}>{provider.supports_publish ? 'Publishing supported' : 'Publishing not enabled'}</span>
            <span className={`badge ${provider.supports_metrics ? 'completed' : 'pending'}`}>{provider.supports_metrics ? 'Metrics sync supported' : 'Metrics sync not enabled'}</span>
          </div>
        </div>
      </section>
    ))}
  </>
}

export default function Integrations() {
  return <>
    <PageHeader title="Integrations" description="Manage connected platform accounts and the access MarkIQ needs for supported workflows." />
    <YouTubeIntegrationCard />
    <ProviderCatalog />
  </>
}
