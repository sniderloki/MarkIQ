import { useEffect, useMemo, useState } from 'react'
import { BookOpen, Check, FileText, Image as ImageIcon, Link2, Palette, Search, Trash2, UploadCloud } from 'lucide-react'
import EmptyState from '../components/ui/EmptyState'
import Field, { SubmitButton } from '../components/auth/Field'
import { useAuth } from '../context/AuthContext'
import { apiRequest, resolveAssetUrl } from '../services/api'
import useApi from '../services/useApi'

const size = bytes => bytes < 1024 ? `${bytes} B` : bytes < 1024 * 1024 ? `${(bytes / 1024).toFixed(1)} KB` : `${(bytes / 1024 / 1024).toFixed(1)} MB`
const isHexColor = value => /^#[0-9a-fA-F]{6}$/.test(String(value || '').trim())
const trimOrNull = v => (String(v ?? '').trim() || null)

export function buildProfilePayload(existing = {}, organizationName = 'Workspace', overrides = {}) {
  return {
    business_name: existing?.business_name || organizationName || 'Workspace',
    industry: existing?.industry ?? null,
    business_type: existing?.business_type ?? null,
    company_size: existing?.company_size ?? null,
    founded_year: existing?.founded_year ?? null,
    website: existing?.website ?? null,
    contact_email: existing?.contact_email ?? null,
    contact_phone: existing?.contact_phone ?? null,
    country: existing?.country ?? null,
    location: existing?.location ?? null,
    description: existing?.description ?? null,
    products_services: existing?.products_services ?? null,
    unique_selling_proposition: existing?.unique_selling_proposition ?? null,
    target_audience: existing?.target_audience ?? null,
    marketing_goals: existing?.marketing_goals ?? [],
    competitors: existing?.competitors ?? [],
    preferred_channels: existing?.preferred_channels ?? [],
    monthly_marketing_budget: existing?.monthly_marketing_budget ?? null,
    budget_currency: existing?.budget_currency || 'INR',
    brand_voice: existing?.brand_voice ?? null,
    brand_guidelines: existing?.brand_guidelines || { background_color: '#111315', accent_color: '#FF7548' },
    social_links: existing?.social_links || null,
    ...overrides,
  }
}

export function BrandGuidelinesPanel() {
  const { organization } = useAuth()
  const profile = useApi('/api/business-profile')
  const [brand, setBrand] = useState({
    brand_voice: '',
    background_color: '#111315',
    accent_color: '#FF7548',
  })
  const [state, setState] = useState({ saving: false, saved: false, error: '' })

  useEffect(() => {
    if (profile.data) {
      const guidelines = profile.data.brand_guidelines || {}
      setBrand({
        brand_voice: profile.data.brand_voice ?? '',
        background_color: guidelines.background_color || '#111315',
        accent_color: guidelines.accent_color || '#FF7548',
      })
    }
  }, [profile.data])

  const setField = key => event => {
    const value = event.target.value
    setBrand(curr => ({ ...curr, [key]: value }))
    setState(s => ({ ...s, saved: false, error: '' }))
  }

  async function save(event) {
    event.preventDefault()
    if (!isHexColor(brand.background_color) || !isHexColor(brand.accent_color)) {
      return setState({ saving: false, saved: false, error: 'Brand colors must use #RRGGBB hex format.' })
    }
    setState({ saving: true, saved: false, error: '' })
    const body = buildProfilePayload(profile.data, organization?.name, {
      brand_voice: trimOrNull(brand.brand_voice),
      brand_guidelines: {
        ...(profile.data?.brand_guidelines || {}),
        background_color: brand.background_color.trim().toUpperCase(),
        accent_color: brand.accent_color.trim().toUpperCase(),
      },
    })
    try {
      await apiRequest('/api/business-profile', { method: 'PUT', body })
      await profile.reload()
      setState({ saving: false, saved: true, error: '' })
    } catch (err) {
      setState({ saving: false, saved: false, error: err.message })
    }
  }

  const previewBg = isHexColor(brand.background_color) ? brand.background_color : '#111315'
  const previewAccent = isHexColor(brand.accent_color) ? brand.accent_color : '#FF7548'

  if (profile.loading && !profile.data) {
    return <div className="panel loading-panel"><span className="spinner" /> Loading brand guidelines…</div>
  }

  return (
    <form className="panel form-panel" style={{ maxWidth: 'none' }} onSubmit={save} noValidate>
      {profile.error && <p className="banner" role="alert">{profile.error}</p>}
      <div className="section-title-row" style={{ marginBottom: 16 }}>
        <div className="section-title">
          <Palette size={19} />
          <div>
            <h2>Visual identity &amp; brand voice</h2>
            <p className="panel-sub">Single source of truth for generated campaign posters, captions, and channel drafts.</p>
          </div>
        </div>
      </div>

      <Field
        id="brand-voice"
        label="Brand voice"
        value={brand.brand_voice}
        onChange={setField('brand_voice')}
        placeholder="e.g. Warm, authoritative, plain-spoken"
        hint="Guides tone across strategy and copywriting."
      />

      <div className="field-pair">
        <div className="field">
          <label className="field-label" htmlFor="brand-bgc">Poster background color</label>
          <div className="field-box color-field-box">
            <input id="brand-bgc-picker" name="background_color_picker" type="color" className="color-swatch-input" aria-label="Pick poster background color" value={previewBg} onChange={setField('background_color')} />
            <input id="brand-bgc" name="background_color" type="text" maxLength={7} value={brand.background_color} onChange={setField('background_color')} placeholder="#111315" />
          </div>
          <span className="field-hint">Hex color (#RRGGBB)</span>
        </div>

        <div className="field">
          <label className="field-label" htmlFor="brand-acc">Poster accent color</label>
          <div className="field-box color-field-box">
            <input id="brand-acc-picker" name="accent_color_picker" type="color" className="color-swatch-input" aria-label="Pick poster accent color" value={previewAccent} onChange={setField('accent_color')} />
            <input id="brand-acc" name="accent_color" type="text" maxLength={7} value={brand.accent_color} onChange={setField('accent_color')} placeholder="#FF7548" />
          </div>
          <span className="field-hint">Hex color (#RRGGBB)</span>
        </div>
      </div>

      <div className="brand-preview-card" style={{ backgroundColor: previewBg, color: '#F5F3EF', borderColor: previewAccent }}>
        <div className="brand-preview-copy">
          <span style={{ color: previewAccent }}>Live poster token preview</span>
          <strong>{profile.data?.business_name || organization?.name || 'Your Brand'}</strong>
          <small>Accent contrast and headline framing previewed on your background token.</small>
        </div>
        <span className="brand-preview-cta" style={{ backgroundColor: previewAccent, color: '#111315' }}>Learn more</span>
      </div>

      {state.error && <span className="field-error" role="alert" style={{ display: 'block', marginTop: 12 }}>{state.error}</span>}
      <div className="form-actions" style={{ marginTop: 16 }}>
        <SubmitButton loading={state.saving}>Save brand guidelines</SubmitButton>
        {state.saved && <span className="saved"><Check size={16} /> Saved</span>}
      </div>
    </form>
  )
}

export function SocialUrlsPanel() {
  const { organization } = useAuth()
  const profile = useApi('/api/business-profile')
  const [socials, setSocials] = useState({
    instagram: '',
    youtube: '',
    linkedin: '',
    x: '',
  })
  const [state, setState] = useState({ saving: false, saved: false, error: '' })

  useEffect(() => {
    if (profile.data) {
      const links = profile.data.social_links || {}
      setSocials({
        instagram: links.instagram || '',
        youtube: links.youtube || '',
        linkedin: links.linkedin || '',
        x: links.x || '',
      })
    }
  }, [profile.data])

  const setField = key => event => {
    const value = event.target.value
    setSocials(curr => ({ ...curr, [key]: value }))
    setState(s => ({ ...s, saved: false, error: '' }))
  }

  async function save(event) {
    event.preventDefault()
    setState({ saving: true, saved: false, error: '' })
    const social_links = Object.fromEntries(
      [
        ['instagram', trimOrNull(socials.instagram)],
        ['youtube', trimOrNull(socials.youtube)],
        ['linkedin', trimOrNull(socials.linkedin)],
        ['x', trimOrNull(socials.x)],
      ].filter(([, v]) => v !== null)
    )
    const body = buildProfilePayload(profile.data, organization?.name, {
      social_links: Object.keys(social_links).length ? social_links : null,
    })
    try {
      await apiRequest('/api/business-profile', { method: 'PUT', body })
      await profile.reload()
      setState({ saving: false, saved: true, error: '' })
    } catch (err) {
      setState({ saving: false, saved: false, error: err.message })
    }
  }

  return (
    <form className="panel form-panel" style={{ maxWidth: 'none', marginBottom: 16 }} onSubmit={save} noValidate>
      {profile.error && <p className="banner" role="alert">{profile.error}</p>}
      <div className="section-title-row" style={{ marginBottom: 16 }}>
        <div className="section-title">
          <Link2 size={19} />
          <div>
            <h2>Social URLs &amp; handles</h2>
            <p className="panel-sub">Public profile links and handles referenced across campaigns and assets.</p>
          </div>
        </div>
      </div>

      <div className="field-pair">
        <Field id="brand-sig" label="Instagram URL / handle" value={socials.instagram} onChange={setField('instagram')} placeholder="@yourbrand" />
        <Field id="brand-syt" label="YouTube channel URL" value={socials.youtube} onChange={setField('youtube')} placeholder="https://youtube.com/@yourbrand" />
      </div>
      <div className="field-pair">
        <Field id="brand-sli" label="LinkedIn URL" value={socials.linkedin} onChange={setField('linkedin')} placeholder="https://linkedin.com/company/yourbrand" />
        <Field id="brand-sx" label="X (Twitter) URL / handle" value={socials.x} onChange={setField('x')} placeholder="@yourbrand" />
      </div>

      {state.error && <span className="field-error" role="alert">{state.error}</span>}
      <div className="form-actions" style={{ marginTop: 12 }}>
        <SubmitButton loading={state.saving}>Save URLs</SubmitButton>
        {state.saved && <span className="saved"><Check size={16} /> Saved</span>}
      </div>
    </form>
  )
}

export function KnowledgeAssetsPanel() {
  const { data, loading, error, reload } = useApi('/api/knowledge')
  const [query, setQuery] = useState('')
  const [results, setResults] = useState(null)
  const [busy, setBusy] = useState(false)
  const [message, setMessage] = useState('')
  const [problem, setProblem] = useState('')
  const docs = useMemo(() => data || [], [data])

  async function upload(event) {
    const file = event.target.files?.[0]
    if (!file) return
    setBusy(true); setProblem(''); setMessage('')
    const body = new FormData(); body.append('file', file)
    try { await apiRequest('/api/knowledge', { method: 'POST', body }); setMessage(`${file.name} added to assets.`); await reload() }
    catch (e) { setProblem(e.message) }
    finally { setBusy(false); event.target.value = '' }
  }

  async function search(event) {
    event.preventDefault(); setProblem(''); setResults(null)
    try { setResults(await apiRequest(`/api/knowledge/search?q=${encodeURIComponent(query.trim())}`)) }
    catch (e) { setProblem(e.message) }
  }

  async function remove(doc) {
    if (!window.confirm(`Delete “${doc.filename}” from assets?`)) return
    setBusy(true); setProblem('')
    try { await apiRequest(`/api/knowledge/${doc.id}`, { method: 'DELETE' }); await reload(); setMessage(`${doc.filename} deleted.`) }
    catch (e) { setProblem(e.message) }
    finally { setBusy(false) }
  }

  return (
    <>
      {(problem || error) && <p className="banner" role="alert">{problem || error}</p>}
      {message && <p className="success-banner" role="status">{message}</p>}
      <section className="knowledge-layout">
        <article className="panel knowledge-intro">
          <span className="feature-icon"><BookOpen size={22} /></span>
          <p className="eyebrow">Files &amp; documents</p>
          <h2>Give campaigns the right context.</h2>
          <p>Upload text, Markdown, CSV, JSON, PDF, or Word (.docx) files with product facts, positioning notes, and messaging docs. Files are scoped to this workspace.</p>
          <div className="supported-formats">TXT <span /> MD <span /> CSV <span /> JSON <span /> PDF <span /> DOCX</div>
          <label className={`primary-button file-action ${busy ? 'disabled' : ''}`} style={{ marginTop: 18, width: 'fit-content' }}>
            <UploadCloud size={16} /> Add document
            <input id="knowledge-file-upload" name="knowledge_file" type="file" accept=".txt,.md,.csv,.json,.pdf,.docx" onChange={upload} disabled={busy} />
          </label>
        </article>

        <article className="panel knowledge-documents">
          <div className="section-title-row">
            <div>
              <h2>Reference documents</h2>
              <p>{loading ? 'Loading library…' : `${docs.length} ${docs.length === 1 ? 'document' : 'documents'}`}</p>
            </div>
          </div>
          {loading && <div className="loading-panel"><span className="spinner" /> Loading documents…</div>}
          {!loading && error && <p className="panel-sub" role="alert">{error}</p>}
          {!loading && !error && docs.length === 0 && <EmptyState icon={FileText} title="Your library is empty" text="Add a supported text document to give campaign workflows helpful business context." />}
          <div className="document-list">
            {docs.map(doc => (
              <div className="document-row" key={doc.id}>
                <span className="document-icon"><FileText size={18} /></span>
                <div className="document-copy">
                  <strong>{doc.filename}</strong>
                  <small>{size(doc.size || 0)} · Added {new Date(doc.created_at).toLocaleDateString()}</small>
                </div>
                <span className={`badge ${doc.status}`}>{doc.status}</span>
                <button className="icon-button" disabled={busy} aria-label={`Delete ${doc.filename}`} onClick={() => remove(doc)}><Trash2 size={15} /></button>
              </div>
            ))}
          </div>
        </article>

        <article className="panel knowledge-search">
          <div>
            <p className="eyebrow">Context lookup</p>
            <h2>Search document text</h2>
            <p className="panel-sub">Find matching lines in ready documents using keyword-based lookup.</p>
          </div>
          <form className="knowledge-search-form" onSubmit={search}>
            <Field id="knowledge-query" label="Search terms" value={query} onChange={event => setQuery(event.target.value)} placeholder="e.g. launch offer, brand voice" />
            <button className="primary-button" type="submit" disabled={!query.trim()}><Search size={16} /> Search</button>
          </form>
          {results && (results.length ? <div className="knowledge-results">{results.map(result => <section key={result.document_id}><strong>{result.filename}</strong>{result.matches.map((match, index) => <p key={index}>{match}</p>)}</section>)}</div> : <p className="panel-sub">No matching lines found.</p>)}
        </article>
      </section>
    </>
  )
}

export function WorkspaceAssetsPanel() {
  const { data, loading, error, reload } = useApi('/api/assets')
  const [busy, setBusy] = useState(false)
  const [message, setMessage] = useState('')
  const [problem, setProblem] = useState('')
  const assets = useMemo(() => data || [], [data])
  const logos = assets.filter(asset => asset.asset_type === 'logo')
  const media = assets.filter(asset => asset.asset_type !== 'logo')

  async function upload(event, assetType) {
    const file = event.target.files?.[0]
    if (!file) return
    setBusy(true); setProblem(''); setMessage('')
    const body = new FormData()
    body.append('file', file)
    body.append('asset_type', assetType)
    try {
      await apiRequest('/api/assets', { method: 'POST', body })
      setMessage(`${file.name} uploaded as ${assetType === 'logo' ? 'workspace logo' : 'brand media'}.`)
      await reload()
    } catch (e) {
      setProblem(e.message)
    } finally {
      setBusy(false); event.target.value = ''
    }
  }

  async function remove(asset) {
    if (!window.confirm(`Delete “${asset.filename}” from workspace assets?`)) return
    setBusy(true); setProblem(''); setMessage('')
    try {
      await apiRequest(`/api/assets/${asset.id}`, { method: 'DELETE' })
      setMessage(`${asset.filename} deleted.`)
      await reload()
    } catch (e) {
      setProblem(e.message)
    } finally {
      setBusy(false)
    }
  }

  return (
    <>
      {(problem || error) && <p className="banner" role="alert">{problem || error}</p>}
      {message && <p className="success-banner" role="status">{message}</p>}
      <section className="panel form-panel" style={{ maxWidth: 'none', marginBottom: 16 }}>
        <div className="section-title-row" style={{ marginBottom: 14 }}>
          <div className="section-title">
            <ImageIcon size={19} />
            <div>
              <h2>Brand logo &amp; media</h2>
              <p className="panel-sub">Upload a workspace logo for generated posters and keep reusable brand images in one place.</p>
            </div>
          </div>
        </div>
        <div style={{ display: 'flex', gap: 10, flexWrap: 'wrap' }}>
          <label className={`ghost-dark file-action ${busy ? 'disabled' : ''}`} style={{ width: 'fit-content', cursor: 'pointer' }}>
            <UploadCloud size={15} /> Upload logo
            <input id="workspace-logo-upload" name="workspace_logo" type="file" accept="image/jpeg,image/png,image/webp" onChange={event => upload(event, 'logo')} disabled={busy} />
          </label>
          <label className={`ghost-dark file-action ${busy ? 'disabled' : ''}`} style={{ width: 'fit-content', cursor: 'pointer' }}>
            <UploadCloud size={15} /> Upload media
            <input id="workspace-media-upload" name="workspace_media" type="file" accept="image/jpeg,image/png,image/webp" onChange={event => upload(event, 'media')} disabled={busy} />
          </label>
        </div>
        <p className="field-hint" style={{ marginTop: 10 }}>JPG, PNG, or WEBP. The most recently uploaded logo is placed on new campaign posters.</p>
        {loading && !data && <div className="loading-panel"><span className="spinner" /> Loading workspace assets…</div>}
        {data && !assets.length && <p className="panel-sub" style={{ marginTop: 12 }}>No logos or media uploaded yet.</p>}
        {logos.length > 0 && <>
          <h3 style={{ marginTop: 18 }}>Logo</h3>
          <div className="document-list" style={{ marginTop: 8 }}>
            {logos.map(asset => (
              <div className="document-row" key={asset.id}>
                <img src={resolveAssetUrl(asset.url)} alt={`${asset.filename} logo preview`} style={{ width: 56, height: 56, objectFit: 'contain', borderRadius: 8, background: '#111315' }} />
                <div className="document-copy">
                  <strong>{asset.filename}</strong>
                  <small>{asset.width}×{asset.height} · {size(asset.size_bytes || 0)}</small>
                </div>
                <button className="icon-button" disabled={busy} aria-label={`Delete ${asset.filename}`} onClick={() => remove(asset)}><Trash2 size={15} /></button>
              </div>
            ))}
          </div>
        </>}
        {media.length > 0 && <>
          <h3 style={{ marginTop: 18 }}>Media</h3>
          <div className="document-list" style={{ marginTop: 8 }}>
            {media.map(asset => (
              <div className="document-row" key={asset.id}>
                <img src={resolveAssetUrl(asset.url)} alt={`${asset.filename} media preview`} style={{ width: 56, height: 56, objectFit: 'cover', borderRadius: 8, background: '#111315' }} />
                <div className="document-copy">
                  <strong>{asset.filename}</strong>
                  <small>{asset.width}×{asset.height} · {size(asset.size_bytes || 0)}</small>
                </div>
                <button className="icon-button" disabled={busy} aria-label={`Delete ${asset.filename}`} onClick={() => remove(asset)}><Trash2 size={15} /></button>
              </div>
            ))}
          </div>
        </>}
      </section>
    </>
  )
}

export default function KnowledgeBase() {
  return <><KnowledgeAssetsPanel /><WorkspaceAssetsPanel /></>
}
