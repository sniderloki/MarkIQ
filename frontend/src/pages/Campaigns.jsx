import { useEffect, useState } from 'react'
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
  const { data: list, error, reload } = useApi('/api/campaigns')
  const [creating, setCreating] = useState(false)
  const [open, setOpen] = useState(null)
  const [msg, setMsg] = useState('')

  useEffect(() => { // poll while agents are working
    if (!list?.some(c => BUSY.includes(c.status))) return
    const t = setInterval(reload, 3000)
    return () => clearInterval(t)
  }, [list, reload])

  async function act(fn) { setMsg(''); try { await fn(); await reload() } catch (e) { setMsg(e.message) } }
  const run = id => act(() => apiRequest(`/api/campaigns/${id}/run`, { method: 'POST' }))
  const remove = id => act(() => apiRequest(`/api/campaigns/${id}`, { method: 'DELETE' }))

  return <>
    <PageHeader title="Campaigns" description="Create a campaign, run the agents, then review their work in Approvals."
      action={<button className="primary-button" onClick={() => setCreating(true)}><Plus size={16} /> New campaign</button>} />
    {(msg || error) && <p className="banner" role="alert">{msg || error}</p>}
    {creating && <CampaignForm onClose={() => setCreating(false)} onCreated={() => { setCreating(false); reload() }} />}
    {list && !list.length && !creating && <EmptyState icon={Megaphone} title="No campaigns yet" text="Start a campaign and the four agents will research, plan and draft it for your review."
      action={<button className="primary-button" onClick={() => setCreating(true)}><Plus size={16} /> New campaign</button>} />}
    {!!list?.length && <div className="panel list-panel">
      {list.map(c => <div key={c.id}>
        <div className="list-row">
          <button className="row-main" onClick={() => setOpen(open === c.id ? null : c.id)}>
            <strong>{c.name}</strong><span>{c.objective || 'No objective'} · {c.channels.join(', ') || 'no channels'}</span>
          </button>
          <span className={`badge ${c.status}`}>{BUSY.includes(c.status) && <span className="spinner small" />}{label(c.status)}</span>
          {RUNNABLE.includes(c.status) && <button className="ghost-dark" onClick={() => run(c.id)}><Play size={15} /> Run agents</button>}
          {!BUSY.includes(c.status) && <button className="icon-button" aria-label="Delete campaign" onClick={() => confirm(`Delete “${c.name}”?`) && remove(c.id)}><Trash2 size={16} /></button>}
        </div>
        {open === c.id && <CampaignDetail id={c.id} status={c.status} />}
      </div>)}
    </div>}
  </>
}


function CampaignDetail({ id, status }) {
  const { data, reload } = useApi(`/api/campaigns/${id}`)
  const { data: content, reload: reloadContent } = useApi(`/api/campaigns/${id}/content`)
  const [showComposer, setShowComposer] = useState(false)
  const [readiness, setReadiness] = useState({})
  useEffect(() => { reload() }, [status, reload])
  if (!data) return <div className="detail">Loading…</div>
  return <div className="detail">
    <div className="form-actions" style={{ justifyContent: 'space-between' }}>
      <strong>Campaign workflow</strong>
      <button type="button" className="ghost-dark" onClick={() => setShowComposer(v => !v)}>
        {showComposer ? 'Close content studio' : 'Add poster / video'}
      </button>
    </div>
    {showComposer && <CampaignContentStudio campaignId={id} onCreated={() => { setShowComposer(false); reloadContent() }} />}
    <h3 style={{ marginTop: 18 }}>Content drafts</h3>
    {!content?.length && <p>No creative content added yet.</p>}
    {content?.map(item => <div className="run" key={item.id} style={{ display: 'block', padding: 12 }}>
      <div style={{ display: 'flex', justifyContent: 'space-between', gap: 12, flexWrap: 'wrap' }}>
        <strong>{item.title || 'Untitled content'}</strong>
        <span className={`badge ${item.status}`}>{label(item.status)}</span>
      </div>
      <p>{item.body}</p>
      <div style={{ display: 'flex', gap: 10, flexWrap: 'wrap' }}>
        {(item.media_urls || []).map((asset, index) => <a key={index} href={`${API_BASE_URL}${asset.url}`} target="_blank" rel="noreferrer">{asset.filename || asset.type}</a>)}
      </div>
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
    <h3 style={{ marginTop: 22 }}>Agent runs</h3>
    {!data.agent_runs.length && <p>The agents haven’t run yet.</p>}
    {data.agent_runs.slice().sort((a, b) => a.id - b.id).map(r => <div key={r.id} className="run"><span className={`badge ${r.status}`}>{r.status}</span> <strong style={{ textTransform: 'capitalize' }}>{r.agent}</strong>{r.error && <span className="run-error">{r.error}</span>}</div>)}
  </div>
}

function CampaignContentStudio({ campaignId, onCreated }) {
  const [title, setTitle] = useState('')
  const [body, setBody] = useState('')
  const [tone, setTone] = useState('professional')
  const [keyPoints, setKeyPoints] = useState('')
  const [video, setVideo] = useState(null)
  const [poster, setPoster] = useState(null)
  const [assets, setAssets] = useState([])
  const [youtubeTitle, setYoutubeTitle] = useState('')
  const [youtubeDescription, setYoutubeDescription] = useState('')
  const [tags, setTags] = useState('')
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState('')
  const [notice, setNotice] = useState('')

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
          content_type: video ? 'video' : 'image',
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
    <p className="field-hint">Upload a poster, a video, or both. Then generate and edit the YouTube title and description.</p>
    <Field id={`creative-title-${campaignId}`} label="Content / video topic" value={title} onChange={e => setTitle(e.target.value)} placeholder="e.g. Introducing our new product" />
    <div className="field-pair">
      <Field id={`poster-${campaignId}`} label="Poster image (JPG, PNG, WEBP)" type="file" accept="image/jpeg,image/png,image/webp" onChange={e => setPoster(e.target.files?.[0] || null)} />
      <Field id={`video-${campaignId}`} label="Video (MP4, MOV, WEBM)" type="file" accept="video/mp4,video/quicktime,video/webm" onChange={e => setVideo(e.target.files?.[0] || null)} />
    </div>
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
  const { data: channels } = useApi('/api/channels')
  const [f, setF] = useState({ name: '', objective: '', description: '', budget_amount: '', start_date: '', end_date: '', channels: [] })
  const [err, setErr] = useState('')
  const [saving, setSaving] = useState(false)
  const set = k => e => setF(x => ({ ...x, [k]: e.target.value }))
  const toggle = code => setF(x => ({ ...x, channels: x.channels.includes(code) ? x.channels.filter(c => c !== code) : [...x.channels, code] }))

  async function submit(e) {
    e.preventDefault()
    if (f.name.trim().length < 2) return setErr('Give the campaign a name.')
    if (!f.channels.length) return setErr('Pick at least one channel.')
    setSaving(true)
    try {
      await apiRequest('/api/campaigns', { body: { ...f, name: f.name.trim(), objective: f.objective || null, description: f.description || null,
        budget_amount: f.budget_amount ? Number(f.budget_amount) : null, start_date: f.start_date || null, end_date: f.end_date || null } })
      onCreated()
    } catch (e2) { setErr(e2.message); setSaving(false) }
  }

  return <form className="panel form-panel" onSubmit={submit} noValidate>
    <div className="form-head"><h2>New campaign</h2><button type="button" className="icon-button" aria-label="Close" onClick={onClose}><X size={16} /></button></div>
    <div className="field-pair">
      <Field id="cn" label="Campaign name" value={f.name} onChange={set('name')} autoFocus />
      <Field id="obj" label="Objective" value={f.objective} onChange={set('objective')} hint="e.g. Awareness, leads, sales" />
    </div>
    <TextArea id="cd" label="Brief" value={f.description} onChange={set('description')} hint="What you’re promoting and anything the agents should know" />
    <div className="field-pair">
      <Field id="sd" label="Start date" type="date" value={f.start_date} onChange={set('start_date')} />
      <Field id="ed" label="End date" type="date" value={f.end_date} onChange={set('end_date')} />
    </div>
    <Field id="bud" label="Budget (INR)" type="number" min="0" value={f.budget_amount} onChange={set('budget_amount')} />
    <div className="field"><span className="field-label">Channels</span><div className="chips">
      {channels?.map(c => <button type="button" key={c.code} className={`chip ${f.channels.includes(c.code) ? 'on' : ''}`} aria-pressed={f.channels.includes(c.code)} onClick={() => toggle(c.code)}>{c.name}</button>)}
    </div></div>
    {err && <span className="field-error" role="alert">{err}</span>}
    <div className="form-actions"><SubmitButton loading={saving}>Create campaign</SubmitButton></div>
  </form>
}
