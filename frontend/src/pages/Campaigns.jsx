import { useEffect, useState } from 'react'
import { useSearchParams } from 'react-router-dom'
import { Megaphone, Play, Plus, Trash2, X } from 'lucide-react'
import PageHeader from '../components/ui/PageHeader'
import EmptyState from '../components/ui/EmptyState'
import Field, { SubmitButton } from '../components/auth/Field'
import { TextArea } from './BusinessProfile'
import { apiRequest, API_BASE_URL } from '../services/api'
import useApi from '../services/useApi'

const BUSY = ['queued', 'running']
const RUNNABLE = ['draft', 'failed', 'changes_requested']
const label = s => s.replace(/_/g, ' ')

export default function Campaigns() {
  const [searchParams, setSearchParams] = useSearchParams()
  const { data: list, error, loading, reload } = useApi('/api/campaigns')
  const [creating, setCreating] = useState(false)
  const [open, setOpen] = useState(null)
  const [msg, setMsg] = useState('')

  useEffect(() => {
    const campaignId = Number(searchParams.get('campaign'))
    if (campaignId && list?.some(campaign => campaign.id === campaignId)) setOpen(campaignId)
  }, [list, searchParams])

  useEffect(() => {
    if (searchParams.get('create') === '1') {
      setCreating(true)
      setSearchParams(params => { params.delete('create'); return params }, { replace: true })
    }
  }, [searchParams, setSearchParams])

  useEffect(() => { // poll while the campaign workflow is working
    if (!list?.some(c => BUSY.includes(c.status))) return
    const t = setInterval(reload, 3000)
    return () => clearInterval(t)
  }, [list, reload])

  async function act(fn) { setMsg(''); try { await fn(); await reload() } catch (e) { setMsg(e.message) } }
  const run = id => act(() => apiRequest(`/api/campaigns/${id}/run`, { method: 'POST' }))
  const remove = id => act(() => apiRequest(`/api/campaigns/${id}`, { method: 'DELETE' }))

  return <>
    <PageHeader title="Campaigns" description="Create a campaign, generate research, strategy and content, then review drafts in Approvals."
      action={<button className="primary-button" onClick={() => setCreating(true)}><Plus size={16} /> New campaign</button>} />
    {(msg || error) && <p className="banner" role="alert">{msg || error}</p>}
    {creating && <CampaignForm onClose={() => setCreating(false)} onCreated={() => { setCreating(false); reload() }} />}
    {loading && !list && <div className="panel loading-panel"><span className="spinner"/> Loading campaigns…</div>}
    {list && !list.length && !creating && <EmptyState icon={Megaphone} title="No campaigns yet" text="Start a campaign and the marketing workflow will organize context, plan and draft content for your review."
      action={<button className="primary-button" onClick={() => setCreating(true)}><Plus size={16} /> New campaign</button>} />}
    {!!list?.length && <div className="panel list-panel">
      {list.map(c => <div key={c.id}>
        <div className="list-row">
          <button className="row-main" onClick={() => setOpen(open === c.id ? null : c.id)}>
            <strong>{c.name}</strong><span>{c.objective || 'No objective'} · {c.channels.join(', ') || 'no channels'}</span>
          </button>
          <span className={`badge ${c.status}`}>{BUSY.includes(c.status) && <span className="spinner small" />}{label(c.status)}</span>
          {RUNNABLE.includes(c.status) && <button className="ghost-dark" onClick={() => run(c.id)}><Play size={15} /> Generate campaign plan</button>}
          {!BUSY.includes(c.status) && <button className="icon-button" aria-label="Delete campaign" onClick={() => confirm(`Delete “${c.name}”?`) && remove(c.id)}><Trash2 size={16} /></button>}
        </div>
        {open === c.id && <CampaignDetail id={c.id} status={c.status} action={searchParams.get('action')} />}
      </div>)}
    </div>}
  </>
}


function CampaignDetail({ id, status, action }) {
  const { data, reload } = useApi(`/api/campaigns/${id}`)
  const { data: content, reload: reloadContent } = useApi(`/api/campaigns/${id}/content`)
  const { data: performance } = useApi(`/api/campaigns/${id}/analytics`)
  const [showComposer, setShowComposer] = useState(false)
  const [readiness, setReadiness] = useState({})
  const [posterTarget, setPosterTarget] = useState(null)
  const [posterOptions, setPosterOptions] = useState({ ratio: 'portrait', cta: 'Learn more' })
  const [posterBusy, setPosterBusy] = useState(false)
  const [posterError, setPosterError] = useState('')
  useEffect(() => { reload() }, [status, reload])
  useEffect(() => {
    if (action === 'content' || action === 'poster') setShowComposer(true)
  }, [action])
  if (!data) return <div className="detail">Loading…</div>
  return <div className="detail">
    <div className="form-actions" style={{ justifyContent: 'space-between' }}>
      <strong>Campaign workflow</strong>
      <button type="button" className="ghost-dark" onClick={() => setShowComposer(v => !v)}>
        {showComposer ? 'Close content studio' : 'Add poster / video'}
      </button>
    </div>
    {showComposer && <CampaignContentStudio campaignId={id} campaignName={data.name} onCreated={() => { setShowComposer(false); reloadContent() }} />}
    <div className="campaign-detail-grid">
      <section className="campaign-detail-card"><span className="eyebrow">Campaign overview</span><h3>{data.name}</h3><p>{data.description || 'No campaign brief has been added.'}</p><div className="detail-facts"><span><strong>Objective</strong>{data.objective || 'Not set'}</span><span><strong>Channels</strong>{data.channels?.join(', ') || 'Not set'}</span><span><strong>Budget</strong>{data.budget_amount == null ? 'Not set' : `${data.budget_currency} ${Number(data.budget_amount).toLocaleString()}`}</span></div></section>
      <section className="campaign-detail-card"><span className="eyebrow">Latest strategy</span>{data.strategy?.data ? <pre className="strategy-preview">{JSON.stringify(data.strategy.data, null, 2)}</pre> : <p>No saved strategy yet. Run the campaign workflow to prepare research and a strategy draft.</p>}</section>
      <section className="campaign-detail-card performance-summary"><span className="eyebrow">Recorded performance</span>{performance?.summary ? <div className="detail-metrics">{[['Impressions',performance.summary.impressions],['Clicks',performance.summary.clicks],['Conversions',performance.summary.conversions]].map(([name,value])=><span key={name}><strong>{name}</strong>{value == null ? '—' : Number(value).toLocaleString()}</span>)}</div> : <p>Performance will appear when campaign metric records are added.</p>}</section>
    </div>
    <div className="detail-section-heading"><div><h3>Content & assets</h3><p>Review drafts, generate approved posters, and check YouTube metadata readiness.</p></div><span className="badge">{content?.length || 0} items</span></div>
    {!content?.length && <p>No creative content added yet.</p>}
    {posterError && <p className="banner" role="alert">{posterError}</p>}
    {content?.map(item => <div className="campaign-content-item" key={item.id}>
      <div style={{ display: 'flex', justifyContent: 'space-between', gap: 12, flexWrap: 'wrap' }}>
        <strong>{item.title || 'Untitled content'}</strong>
        <span className={`badge ${item.status}`}>{label(item.status)}</span>
      </div>
      <p>{item.body}</p>
      <div style={{ display: 'flex', gap: 10, flexWrap: 'wrap' }}>
        {(item.media_urls || []).map((asset, index) => <a key={index} href={`${API_BASE_URL}${asset.url}`} target="_blank" rel="noreferrer">{asset.filename || asset.type}</a>)}
      </div>
      {(item.media_urls || []).filter(asset => asset.asset_type === 'generated_poster').map((asset, index) => <div className="poster-preview" key={index}><img src={`${API_BASE_URL}${asset.url}`} alt="Generated campaign poster" /><a className="ghost-dark" href={`${API_BASE_URL}${asset.url}`} download={asset.filename}>Download poster</a></div>)}
      {item.status === 'approved' && <button type="button" className="ghost-dark" style={{ marginTop: 10 }} onClick={() => { setPosterTarget(posterTarget === item.id ? null : item.id); setPosterError('') }}>{posterTarget === item.id ? 'Close poster settings' : 'Configure poster'}</button>}
      {posterTarget === item.id && <div className="poster-config"><span className="eyebrow">Poster composition</span><div className="field-pair"><div className="field"><label className="field-label" htmlFor={`ratio-${item.id}`}>Aspect ratio</label><div className="field-box"><select id={`ratio-${item.id}`} value={posterOptions.ratio} onChange={event => setPosterOptions(current => ({ ...current, ratio: event.target.value }))}><option value="portrait">Portrait · 4:5</option><option value="square">Square · 1:1</option><option value="story">Story · 9:16</option></select></div></div><Field id={`poster-cta-${item.id}`} label="Call to action" maxLength={80} value={posterOptions.cta} onChange={event => setPosterOptions(current => ({ ...current, cta: event.target.value }))} /></div><p className="field-hint">The poster uses the approved title and copy with the brand colors from your business profile.</p><button type="button" className="primary-button" disabled={posterBusy} onClick={async () => { setPosterBusy(true); setPosterError(''); const dimensions = posterOptions.ratio === 'square' ? [1080,1080] : posterOptions.ratio === 'story' ? [1080,1920] : [1080,1350]; try { await apiRequest(`/api/campaigns/${id}/generate-poster`, { method: 'POST', body: { content_id: item.id, width: dimensions[0], height: dimensions[1], cta: posterOptions.cta || 'Learn more' } }); await reloadContent() } catch (e) { setPosterError(e.message) } finally { setPosterBusy(false) } }}>{posterBusy ? 'Rendering poster…' : 'Generate poster'}</button></div>}
      <button type="button" className="ghost-dark" style={{ marginTop: 10 }} onClick={async () => {
        try {
          const result = await apiRequest(`/api/campaigns/${id}/content/${item.id}/youtube-readiness`, { method: 'POST' })
          setReadiness(x => ({ ...x, [item.id]: result }))
        } catch (e) { setReadiness(x => ({ ...x, [item.id]: { issues: [e.message], ready: false } })) }
      }}>Check YouTube readiness</button>
      {readiness[item.id] && <div className="field-hint" role="status">
        {readiness[item.id].ready ? 'Ready for final review.' : readiness[item.id].issues?.join(' · ')}
      </div>}
    </div>)}
    <h3 style={{ marginTop: 22 }}>Workflow activity</h3>
    {!data.agent_runs.length && <p>No workflow activity yet.</p>}
    {data.agent_runs.slice().sort((a, b) => a.id - b.id).map(r => <div key={r.id} className="run"><span className={`badge ${r.status}`}>{r.status}</span> <strong style={{ textTransform: 'capitalize' }}>{r.agent}</strong>{r.error && <span className="run-error">{r.error}</span>}</div>)}
  </div>
}

function CampaignContentStudio({ campaignId, campaignName, onCreated }) {
  const [title, setTitle] = useState('')
  const [body, setBody] = useState('')
  const [tone, setTone] = useState('professional')
  const [keyPoints, setKeyPoints] = useState('')
  const [contentType, setContentType] = useState('image')
  const [video, setVideo] = useState(null)
  const [poster, setPoster] = useState(null)
  const [previewUrl, setPreviewUrl] = useState('')
  const [youtubeTitle, setYoutubeTitle] = useState('')
  const [youtubeDescription, setYoutubeDescription] = useState('')
  const [tags, setTags] = useState('')
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState('')
  const [notice, setNotice] = useState('')

  useEffect(() => {
    const file = contentType === 'video' ? video : poster
    if (!file) { setPreviewUrl(''); return }
    const url = URL.createObjectURL(file)
    setPreviewUrl(url)
    return () => URL.revokeObjectURL(url)
  }, [contentType, poster, video])

  async function upload(file) {
    const form = new FormData()
    form.append('file', file)
    return apiRequest(`/api/campaigns/${campaignId}/assets`, { method: 'POST', body: form })
  }

  async function generateCaption() {
    setBusy(true); setError(''); setNotice('')
    try {
      const result = await apiRequest(`/api/campaigns/${campaignId}/generate-caption`, {
        method: 'POST',
        body: {
          campaign_id: campaignId, platform: 'youtube',
          title: title || video?.name || poster?.name || 'Campaign content',
          key_points: keyPoints.split('\n').map(x => x.trim()).filter(Boolean),
          tone,
        },
      })
      setYoutubeTitle(result.title)
      setYoutubeDescription(result.description)
      setBody(result.description)
      setTags((result.tags || []).join(', '))
      setNotice('Caption generated. Review and edit it before saving.')
    } catch (e) { setError(e.message) }
    finally { setBusy(false) }
  }

  async function saveDraft() {
    if (!title.trim() && !youtubeTitle.trim()) return setError('Add a content title.')
    if (!video && !poster) return setError('Upload a poster or video first.')
    setBusy(true); setError(''); setNotice('')
    try {
      const uploaded = []
      if (poster) uploaded.push(await upload(poster))
      if (video) uploaded.push(await upload(video))
      const metadata = {
        title: (youtubeTitle || title).slice(0, 100),
        description: (youtubeDescription || body).slice(0, 5000),
        tags: tags.split(',').map(x => x.trim()).filter(Boolean).slice(0, 30),
        privacy_status: 'private',
        category_id: '22',
      }
      await apiRequest(`/api/campaigns/${campaignId}/content`, {
        method: 'POST',
        body: {
          title: title || metadata.title,
          body: youtubeDescription || body,
          content_type: contentType,
          media_urls: uploaded,
          youtube_metadata: metadata,
        },
      })
      onCreated()
    } catch (e) { setError(e.message) }
    finally { setBusy(false) }
  }

  return <div className="panel form-panel" style={{ marginTop: 16 }}>
    <div className="form-head"><h2>Campaign content studio</h2></div>
    <div className="content-studio-context"><span><strong>Campaign</strong>{campaignName}</span><span><strong>Platform</strong>YouTube metadata</span></div>
    <p className="field-hint">Prepare image or video assets and edit the YouTube title and description. MarkIQ does not render or publish videos.</p>
    <div className="field"><span className="field-label">Content type</span><div className="chips"><button type="button" className={`chip ${contentType === 'image' ? 'on' : ''}`} aria-pressed={contentType === 'image'} onClick={() => { setContentType('image'); setVideo(null) }}>Image / poster</button><button type="button" className={`chip ${contentType === 'video' ? 'on' : ''}`} aria-pressed={contentType === 'video'} onClick={() => { setContentType('video'); setPoster(null) }}>Video file</button></div></div>
    <Field id={`creative-title-${campaignId}`} label="Content / video topic" value={title} onChange={e => setTitle(e.target.value)} placeholder="e.g. Introducing our new product" />
    {contentType === 'image' ? <Field id={`poster-${campaignId}`} label="Poster image (JPG, PNG, WEBP)" type="file" accept="image/jpeg,image/png,image/webp" onChange={e => setPoster(e.target.files?.[0] || null)} /> : <Field id={`video-${campaignId}`} label="Video file (MP4, MOV, WEBM)" type="file" accept="video/mp4,video/quicktime,video/webm" onChange={e => setVideo(e.target.files?.[0] || null)} />}
    {previewUrl && <div className="studio-preview">{contentType === 'image' ? <img src={previewUrl} alt="Selected poster preview" /> : <video src={previewUrl} controls aria-label="Selected video preview" />}<span>Local preview · {contentType === 'video' ? video?.name : poster?.name}</span></div>}
    {(poster || video) && <p className="field-hint">Selected: {[poster?.name, video?.name].filter(Boolean).join(' · ')}</p>}
    <Field id={`tone-${campaignId}`} label="Caption tone" value={tone} onChange={e => setTone(e.target.value)} />
    <div className="field">
      <label className="field-label" htmlFor={`points-${campaignId}`}>Key points / product facts</label>
      <textarea id={`points-${campaignId}`} rows="3" value={keyPoints} onChange={e => setKeyPoints(e.target.value)} placeholder="Enter only facts that should appear in the caption." />
    </div>
    <button type="button" className="ghost-dark" disabled={busy} onClick={generateCaption}>{busy ? 'Working…' : 'Generate YouTube caption'}</button>
    <div className="field-pair">
      <Field id={`yt-title-${campaignId}`} label="YouTube title (max 100 characters)" maxLength={100} value={youtubeTitle} onChange={e => setYoutubeTitle(e.target.value)} />
      <Field id={`yt-tags-${campaignId}`} label="YouTube tags (comma separated)" value={tags} onChange={e => setTags(e.target.value)} />
    </div>
    <div className="field">
      <label className="field-label" htmlFor={`yt-desc-${campaignId}`}>YouTube description (max 5,000 characters)</label>
      <textarea id={`yt-desc-${campaignId}`} rows="6" maxLength={5000} value={youtubeDescription} onChange={e => { setYoutubeDescription(e.target.value); setBody(e.target.value) }} />
      <span className="field-hint">{youtubeDescription.length}/5000 characters</span>
    </div>
    {error && <p className="field-error" role="alert">{error}</p>}
    {notice && <p className="field-hint" role="status">{notice}</p>}
    <div className="form-actions">
      <button type="button" className="primary-button" disabled={busy} onClick={saveDraft}>{busy ? 'Saving…' : 'Save content draft'}</button>
    </div>
  </div>
}

function CampaignForm({ onClose, onCreated }) {
  const { data: channels, error: channelsError, loading: channelsLoading } = useApi('/api/channels')
  const [f, setF] = useState({ name: '', objective: '', description: '', budget_amount: '', start_date: '', end_date: '', channels: [] })
  const [err, setErr] = useState('')
  const [saving, setSaving] = useState(false)
  const [step, setStep] = useState(0)
  const set = k => e => setF(x => ({ ...x, [k]: e.target.value }))
  const toggle = code => setF(x => ({ ...x, channels: x.channels.includes(code) ? x.channels.filter(c => c !== code) : [...x.channels, code] }))

  async function submit(e) {
    e.preventDefault()
    if (step < 2) {
      if (step === 0 && f.name.trim().length < 2) return setErr('Give the campaign a name of at least 2 characters.')
      if (step === 1 && f.start_date && f.end_date && f.end_date < f.start_date) return setErr('The end date must be after the start date.')
      setErr(''); setStep(value => value + 1); return
    }
    if (f.name.trim().length < 2) { setStep(0); return setErr('Give the campaign a name of at least 2 characters.') }
    if (!f.channels.length) return setErr('Pick at least one channel.')
    setSaving(true)
    try {
      await apiRequest('/api/campaigns', { body: { ...f, name: f.name.trim(), objective: f.objective || null, description: f.description || null,
        budget_amount: f.budget_amount ? Number(f.budget_amount) : null, start_date: f.start_date || null, end_date: f.end_date || null } })
      onCreated()
    } catch (e2) { setErr(e2.message); setSaving(false) }
  }

  return <form className="panel form-panel" onSubmit={submit} noValidate>
    <div className="form-head"><div><h2>New campaign</h2><p className="panel-sub">Build a clear brief, schedule and channel plan.</p></div><button type="button" className="icon-button" aria-label="Close" onClick={onClose}><X size={16} /></button></div>
    <div className="campaign-steps" aria-label="Campaign setup progress">{['Brief', 'Schedule', 'Channels'].map((title, index) => <div className={`campaign-step ${index === step ? 'current' : index < step ? 'complete' : ''}`} key={title}><span>{index + 1}</span><strong>{title}</strong></div>)}</div>
    {step === 0 && <section className="campaign-form-step"><div className="field-pair">
      <Field id="cn" label="Campaign name" value={f.name} onChange={set('name')} autoFocus required minLength={2} />
      <Field id="obj" label="Objective" value={f.objective} onChange={set('objective')} hint="Awareness, leads, sales…" />
    </div>
      <TextArea id="cd" label="Campaign brief" value={f.description} onChange={set('description')} hint="What you’re promoting, audience context and important constraints." />
    </section>}
    {step === 1 && <section className="campaign-form-step"><p className="step-context">Set an optional run window and budget. You can leave any of these blank.</p><div className="field-pair">
      <Field id="sd" label="Start date" type="date" value={f.start_date} onChange={set('start_date')} />
      <Field id="ed" label="End date" type="date" value={f.end_date} onChange={set('end_date')} />
    </div>
      <Field id="bud" label="Budget (INR)" type="number" min="0" value={f.budget_amount} onChange={set('budget_amount')} hint="Optional planned spend." />
    </section>}
    {step === 2 && <section className="campaign-form-step"><p className="step-context">Select where this campaign will be prepared. Choose at least one supported channel.</p>{channelsError && <p className="banner" role="alert">{channelsError}</p>}<div className="field"><span className="field-label">Channels</span><div className="chips">
      {channels?.map(c => <button type="button" key={c.code} className={`chip ${f.channels.includes(c.code) ? 'on' : ''}`} aria-pressed={f.channels.includes(c.code)} onClick={() => toggle(c.code)}>{c.name}</button>)}
    </div>{channelsLoading && <span className="field-hint">Loading supported channels…</span>}{channels && !channels.length && <span className="field-hint">No supported campaign channels are configured.</span>}</div><div className="campaign-review"><strong>{f.name || 'Untitled campaign'}</strong><span>{f.objective || 'No objective set'} · {f.channels.length} channel{f.channels.length === 1 ? '' : 's'}</span><small>{f.start_date || f.end_date ? `${f.start_date || 'No start'} → ${f.end_date || 'No end'}` : 'No date range set'}</small></div>
    </section>}
    {err && <span className="field-error" role="alert">{err}</span>}
    <div className="form-actions campaign-form-actions">{step > 0 && <button type="button" className="ghost-dark" disabled={saving} onClick={() => { setErr(''); setStep(value => value - 1) }}>Back</button>}<button type="button" className="ghost-dark" disabled={saving} onClick={onClose}>Cancel</button><button type="submit" className="primary-button" disabled={saving || (step === 2 && (channelsLoading || !!channelsError || !channels?.length))}>{saving ? <><span className="spinner" /> Creating…</> : step < 2 ? 'Continue' : 'Create campaign'}</button></div>
  </form>
}
