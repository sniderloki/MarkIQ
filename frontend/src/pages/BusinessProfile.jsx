import { useEffect, useMemo, useState } from 'react'
import { NavLink } from 'react-router-dom'
import { Check, Palette, Plug, Plus, Store, X } from 'lucide-react'
import PageHeader from '../components/ui/PageHeader'
import Field, { SubmitButton } from '../components/auth/Field'
import CustomSelect from '../components/ui/CustomSelect'
import { BrandGuidelinesPanel, buildProfilePayload, KnowledgeAssetsPanel, SocialUrlsPanel, WorkspaceAssetsPanel } from './KnowledgeBase'
import { YouTubeIntegrationCard } from './Integrations'
import { apiRequest } from '../services/api'
import useApi from '../services/useApi'

const BUSINESS_TYPES = ['B2B', 'B2C', 'D2C', 'SaaS', 'E-commerce', 'Local Service', 'Agency', 'Nonprofit', 'Other']
const COMPANY_SIZES = ['Solo (1)', '2-10', '11-50', '51-200', '200+']
const CURRENCIES = ['INR', 'USD', 'EUR', 'GBP']
const PRESET_GOALS = ['Brand awareness', 'Lead generation', 'Sales', 'Engagement', 'Customer retention', 'Product launch']
const CHANNELS = [
  { code: 'instagram', label: 'Instagram' },
  { code: 'youtube', label: 'YouTube' },
  { code: 'linkedin', label: 'LinkedIn' },
  { code: 'x', label: 'X' },
  { code: 'facebook', label: 'Facebook' },
]

const SECTION_META = {
  core: {
    title: 'Business details',
    description: 'Main details about your business, offerings, audience, budget, and preferred channels.',
  },
  guidelines: {
    title: 'Brand guidelines & assets',
    description: 'Define brand voice, visual color tokens, and reference documents used across campaigns.',
  },
  integrations: {
    title: 'Integrations & URLs',
    description: 'Manage your public social URLs, handles, and connected platform integrations.',
  },
}

const SECTION_TABS = [
  { to: '/business', label: 'Business details', icon: Store, end: true },
  { to: '/business/guidelines', label: 'Brand guidelines & assets', icon: Palette },
  { to: '/business/integrations', label: 'Integrations & URLs', icon: Plug },
]

const empty = {
  business_name: '',
  industry: '',
  business_type: '',
  company_size: '',
  founded_year: '',
  website: '',
  contact_email: '',
  contact_phone: '',
  country: '',
  location: '',
  description: '',
  products_services: '',
  unique_selling_proposition: '',
  audience: '',
  marketing_goals: [],
  competitors_text: '',
  preferred_channels: [],
  monthly_marketing_budget: '',
  budget_currency: 'INR',
}

function hydrateForm(data) {
  if (!data) return empty
  return {
    ...empty,
    business_name: data.business_name ?? '',
    industry: data.industry ?? '',
    business_type: data.business_type ?? '',
    company_size: data.company_size ?? '',
    founded_year: data.founded_year ?? '',
    website: data.website ?? '',
    contact_email: data.contact_email ?? '',
    contact_phone: data.contact_phone ?? '',
    country: data.country ?? '',
    location: data.location ?? '',
    description: data.description ?? '',
    products_services: data.products_services ?? '',
    unique_selling_proposition: data.unique_selling_proposition ?? '',
    audience: data.target_audience?.description || '',
    marketing_goals: Array.isArray(data.marketing_goals) ? data.marketing_goals.filter(Boolean) : [],
    competitors_text: (data.competitors || []).join('\n'),
    preferred_channels: Array.isArray(data.preferred_channels) ? data.preferred_channels : [],
    monthly_marketing_budget: data.monthly_marketing_budget ?? '',
    budget_currency: data.budget_currency || 'INR',
  }
}

export default function BusinessProfile({ section = 'core' }) {
  const meta = SECTION_META[section] || SECTION_META.core

  return (
    <>
      <PageHeader title={meta.title} description={meta.description} />
      <nav className="business-subtabs" aria-label="Business profile sections">
        {SECTION_TABS.map(({ to, label, icon: Icon, end }) => (
          <NavLink
            key={to}
            to={to}
            end={end}
            className={({ isActive }) => `business-subtab ${isActive ? 'active' : ''}`}
          >
            <Icon size={14} />
            <span>{label}</span>
          </NavLink>
        ))}
      </nav>

      {section === 'core' && <CoreDetailsForm />}
      {section === 'guidelines' && (
        <>
          <BrandGuidelinesPanel />
          <WorkspaceAssetsPanel />
          <KnowledgeAssetsPanel />
        </>
      )}
      {section === 'integrations' && (
        <>
          <SocialUrlsPanel />
          <YouTubeIntegrationCard />
        </>
      )}
    </>
  )
}

function CoreDetailsForm() {
  const { data, loading, error, reload } = useApi('/api/business-profile')
  const [f, setF] = useState(empty)
  const [savedSnapshot, setSavedSnapshot] = useState(() => JSON.stringify(empty))
  const [customGoal, setCustomGoal] = useState('')
  const [state, setState] = useState({ saving: false, saved: false, error: '' })

  useEffect(() => {
    if (data) {
      const next = hydrateForm(data)
      setF(next)
      setSavedSnapshot(JSON.stringify(next))
    }
  }, [data])

  const isDirty = useMemo(() => JSON.stringify(f) !== savedSnapshot, [f, savedSnapshot])

  const set = k => e => {
    setF(x => ({ ...x, [k]: e.target.value }))
    setState(s => ({ ...s, saved: false }))
  }

  function toggleChannel(code) {
    setF(x => {
      const has = x.preferred_channels.includes(code)
      return {
        ...x,
        preferred_channels: has ? x.preferred_channels.filter(c => c !== code) : [...x.preferred_channels, code],
      }
    })
    setState(s => ({ ...s, saved: false }))
  }

  function toggleGoal(goal) {
    setF(x => {
      const exists = x.marketing_goals.some(g => g.toLowerCase() === goal.toLowerCase())
      return {
        ...x,
        marketing_goals: exists
          ? x.marketing_goals.filter(g => g.toLowerCase() !== goal.toLowerCase())
          : [...x.marketing_goals, goal],
      }
    })
    setState(s => ({ ...s, saved: false }))
  }

  function addCustomGoal() {
    const clean = customGoal.trim()
    if (!clean) return
    if (!f.marketing_goals.some(g => g.toLowerCase() === clean.toLowerCase())) {
      setF(x => ({ ...x, marketing_goals: [...x.marketing_goals, clean] }))
      setState(s => ({ ...s, saved: false }))
    }
    setCustomGoal('')
  }

  function discardChanges() {
    try {
      setF(JSON.parse(savedSnapshot))
    } catch {
      setF(empty)
    }
    setState({ saving: false, saved: false, error: '' })
  }

  async function save(e) {
    e.preventDefault()
    if (!f.business_name.trim()) {
      return setState({ saving: false, saved: false, error: 'Business name is required.' })
    }
    setState({ saving: true, saved: false, error: '' })

    const trimOrNull = v => (String(v ?? '').trim() || null)
    const body = buildProfilePayload(data, f.business_name.trim(), {
      business_name: f.business_name.trim(),
      industry: trimOrNull(f.industry),
      business_type: trimOrNull(f.business_type),
      company_size: trimOrNull(f.company_size),
      founded_year: f.founded_year ? Number(f.founded_year) : null,
      website: trimOrNull(f.website),
      contact_email: trimOrNull(f.contact_email),
      contact_phone: trimOrNull(f.contact_phone),
      country: trimOrNull(f.country),
      location: trimOrNull(f.location),
      description: trimOrNull(f.description),
      products_services: trimOrNull(f.products_services),
      unique_selling_proposition: trimOrNull(f.unique_selling_proposition),
      target_audience: f.audience.trim() ? { description: f.audience.trim() } : null,
      marketing_goals: f.marketing_goals,
      competitors: f.competitors_text.split('\n').map(c => c.trim()).filter(Boolean),
      preferred_channels: f.preferred_channels,
      monthly_marketing_budget: f.monthly_marketing_budget !== '' ? Number(f.monthly_marketing_budget) : null,
      budget_currency: f.budget_currency || 'INR',
    })

    try {
      const updated = await apiRequest('/api/business-profile', { method: 'PUT', body })
      const next = hydrateForm(updated)
      setF(next)
      setSavedSnapshot(JSON.stringify(next))
      setState({ saving: false, saved: true, error: '' })
      reload()
    } catch (err) {
      setState({ saving: false, saved: false, error: err.message })
    }
  }

  const customSelectedGoals = f.marketing_goals.filter(
    g => !PRESET_GOALS.some(p => p.toLowerCase() === g.toLowerCase())
  )

  if (loading) {
    return <div className="panel loading-panel"><span className="spinner" /> Loading core business details…</div>
  }

  return (
    <>
      {error && <p className="banner" role="alert">{error}</p>}
      <form className="panel form-panel" onSubmit={save} noValidate>
        <div className="form-head" style={{ marginBottom: 14 }}>
          <h2>Core identity</h2>
        </div>
        <div className="field-pair">
          <Field id="bn" label="Business name *" value={f.business_name} onChange={set('business_name')} />
          <Field id="ind" label="Industry *" value={f.industry} onChange={set('industry')} hint="e.g. SaaS, Specialty coffee" />
        </div>
        <div className="field-pair">
          <div className="field">
            <label className="field-label" htmlFor="btype">Business type</label>
            <div className="field-box">
              <CustomSelect
                id="btype"
                ariaLabel="Business type"
                className="full field-variant"
                value={f.business_type}
                onChange={val => set('business_type')({ target: { value: val } })}
                placeholder="Select type…"
                options={[{ value: '', label: 'Select type…' }, ...BUSINESS_TYPES.map(t => ({ value: t, label: t }))]}
              />
            </div>
          </div>
          <div className="field">
            <label className="field-label" htmlFor="csize">Company size</label>
            <div className="field-box">
              <CustomSelect
                id="csize"
                ariaLabel="Company size"
                className="full field-variant"
                value={f.company_size}
                onChange={val => set('company_size')({ target: { value: val } })}
                placeholder="Select size…"
                options={[{ value: '', label: 'Select size…' }, ...COMPANY_SIZES.map(s => ({ value: s, label: s }))]}
              />
            </div>
          </div>
        </div>
        <div className="field-pair">
          <Field id="web" label="Website" value={f.website} onChange={set('website')} placeholder="https://example.com" />
          <Field id="fyear" label="Founded year" type="number" min="1800" max="2100" value={f.founded_year} onChange={set('founded_year')} placeholder="e.g. 2022" />
        </div>

        <div className="form-head" style={{ marginTop: 22, marginBottom: 14 }}>
          <h2>Location &amp; contact</h2>
        </div>
        <div className="field-pair">
          <Field id="country" label="Country" value={f.country} onChange={set('country')} />
          <Field id="loc" label="City or region" value={f.location} onChange={set('location')} />
        </div>
        <div className="field-pair">
          <Field id="cemail" label="Business email" type="email" value={f.contact_email} onChange={set('contact_email')} />
          <Field id="cphone" label="Contact phone" value={f.contact_phone} onChange={set('contact_phone')} />
        </div>

        <div className="form-head" style={{ marginTop: 22, marginBottom: 14 }}>
          <h2>Offerings &amp; positioning</h2>
        </div>
        <TextArea id="desc" label="What you sell / business overview" value={f.description} onChange={set('description')} />
        <TextArea id="prods" label="Key products &amp; services" value={f.products_services} onChange={set('products_services')} hint="Main offerings, pricing tiers, or flagship items" />
        <TextArea id="usp" label="Unique selling proposition (USP)" value={f.unique_selling_proposition} onChange={set('unique_selling_proposition')} hint="What sets you apart from competitors" />
        <TextArea id="comp" label="Key competitors" value={f.competitors_text} onChange={set('competitors_text')} hint="One competitor name or URL per line" />

        <div className="form-head" style={{ marginTop: 22, marginBottom: 14 }}>
          <h2>Audience &amp; marketing strategy</h2>
        </div>
        <TextArea id="aud" label="Target audience" value={f.audience} onChange={set('audience')} hint="Who buys from you, and why" />

        <div className="field">
          <label className="field-label" htmlFor="budget">Monthly marketing budget</label>
          <div className="compound-field">
            <CustomSelect
              id="curr"
              ariaLabel="Budget currency"
              className="compound-variant"
              value={f.budget_currency}
              onChange={val => set('budget_currency')({ target: { value: val } })}
              options={CURRENCIES.map(c => ({ value: c, label: c }))}
            />
            <input
              id="budget"
              name="monthly_marketing_budget"
              type="number"
              min="0"
              step="0.01"
              className="compound-input"
              value={f.monthly_marketing_budget}
              onChange={set('monthly_marketing_budget')}
              placeholder="e.g. 25,000"
            />
          </div>
          <span className="field-hint">Optional planned monthly spend.</span>
        </div>

        <div className="field">
          <span className="field-label">Marketing goals</span>
          <div className="chips">
            {PRESET_GOALS.map(goal => {
              const active = f.marketing_goals.some(g => g.toLowerCase() === goal.toLowerCase())
              return (
                <button
                  key={goal}
                  type="button"
                  className={`chip ${active ? 'on' : ''}`}
                  aria-pressed={active}
                  onClick={() => toggleGoal(goal)}
                >
                  {active && <Check size={13} />} {goal}
                </button>
              )
            })}
            {customSelectedGoals.map(goal => (
              <button
                key={goal}
                type="button"
                className="chip on"
                aria-pressed="true"
                onClick={() => toggleGoal(goal)}
                title="Click to remove custom goal"
              >
                {goal} <X size={13} />
              </button>
            ))}
          </div>
          <div className="goal-custom-row">
            <div className="field-box">
              <input
                id="custom-goal"
                name="custom_goal"
                type="text"
                aria-label="Add custom marketing goal"
                value={customGoal}
                onChange={e => setCustomGoal(e.target.value)}
                onKeyDown={e => { if (e.key === 'Enter') { e.preventDefault(); addCustomGoal() } }}
                placeholder="Add a custom goal (e.g. App downloads)…"
              />
            </div>
            <button type="button" className="ghost-dark" onClick={addCustomGoal}><Plus size={14} /> Add</button>
          </div>
          <span className="field-hint">Select structured goals so campaign workflows align strategy and messaging.</span>
        </div>

        <div className="field">
          <span className="field-label">Preferred channels</span>
          <div className="chips">
            {CHANNELS.map(ch => {
              const active = f.preferred_channels.includes(ch.code)
              return (
                <button
                  key={ch.code}
                  type="button"
                  className={`chip ${active ? 'on' : ''}`}
                  aria-pressed={active}
                  onClick={() => toggleChannel(ch.code)}
                >
                  {active && <Check size={13} />} {ch.label}
                </button>
              )
            })}
          </div>
        </div>

        {state.error && <span className="field-error" role="alert">{state.error}</span>}
        <div className="form-actions" style={{ marginTop: 18 }}>
          <SubmitButton loading={state.saving}>Save profile</SubmitButton>
          {state.saved && <span className="saved"><Check size={16} /> Saved</span>}
        </div>

        {isDirty && (
          <div className="sticky-save-bar" role="region" aria-label="Unsaved changes bar">
            <div className="sticky-save-status">
              <span className="sticky-save-dot" />
              <span>Unsaved changes to your business profile</span>
            </div>
            <div className="sticky-save-actions">
              <button type="button" className="ghost-dark" disabled={state.saving} onClick={discardChanges}>Discard</button>
              <SubmitButton loading={state.saving}>Save profile</SubmitButton>
            </div>
          </div>
        )}
      </form>
    </>
  )
}

export function TextArea({ id, label, hint, ...props }) {
  return (
    <div className="field">
      <label className="field-label" htmlFor={id}>{label}</label>
      <div className="field-box"><textarea id={id} rows={3} {...props} /></div>
      {hint && <span className="field-hint">{hint}</span>}
    </div>
  )
}
