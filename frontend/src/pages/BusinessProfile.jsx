import { useEffect, useState } from 'react'
import { Check } from 'lucide-react'
import PageHeader from '../components/ui/PageHeader'
import Field, { SubmitButton } from '../components/auth/Field'
import { apiRequest } from '../services/api'
import useApi from '../services/useApi'

const BUSINESS_TYPES = ['B2B', 'B2C', 'D2C', 'SaaS', 'E-commerce', 'Local Service', 'Agency', 'Nonprofit', 'Other']
const COMPANY_SIZES = ['Solo (1)', '2-10', '11-50', '51-200', '200+']
const CURRENCIES = ['INR', 'USD', 'EUR', 'GBP']
const CHANNELS = [
  { code: 'instagram', label: 'Instagram' },
  { code: 'youtube', label: 'YouTube' },
  { code: 'linkedin', label: 'LinkedIn' },
  { code: 'x', label: 'X' },
  { code: 'facebook', label: 'Facebook' },
  { code: 'tiktok', label: 'TikTok' },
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
  brand_voice: '',
  description: '',
  products_services: '',
  unique_selling_proposition: '',
  audience: '',
  goals: '',
  competitors_text: '',
  preferred_channels: [],
  monthly_marketing_budget: '',
  budget_currency: 'INR',
  background_color: '#111315',
  accent_color: '#FF7548',
  social_instagram: '',
  social_youtube: '',
  social_linkedin: '',
  social_x: '',
}

export default function BusinessProfile() {
  const { data, loading, error } = useApi('/api/business-profile')
  const [f, setF] = useState(empty)
  const [state, setState] = useState({ saving: false, saved: false, error: '' })

  useEffect(() => {
    if (data) {
      const guidelines = data.brand_guidelines || {}
      const socials = data.social_links || {}
      setF({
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
        brand_voice: data.brand_voice ?? '',
        description: data.description ?? '',
        products_services: data.products_services ?? '',
        unique_selling_proposition: data.unique_selling_proposition ?? '',
        audience: data.target_audience?.description || '',
        goals: (data.marketing_goals || []).join('\n'),
        competitors_text: (data.competitors || []).join('\n'),
        preferred_channels: Array.isArray(data.preferred_channels) ? data.preferred_channels : [],
        monthly_marketing_budget: data.monthly_marketing_budget ?? '',
        budget_currency: data.budget_currency || 'INR',
        background_color: guidelines.background_color || '#111315',
        accent_color: guidelines.accent_color || '#FF7548',
        social_instagram: socials.instagram || '',
        social_youtube: socials.youtube || '',
        social_linkedin: socials.linkedin || '',
        social_x: socials.x || '',
      })
    }
  }, [data])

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

  async function save(e) {
    e.preventDefault()
    if (!f.business_name.trim()) {
      return setState({ saving: false, saved: false, error: 'Business name is required.' })
    }
    setState({ saving: true, saved: false, error: '' })

    const trimOrNull = v => (String(v ?? '').trim() || null)
    const social_links = Object.fromEntries(
      [
        ['instagram', trimOrNull(f.social_instagram)],
        ['youtube', trimOrNull(f.social_youtube)],
        ['linkedin', trimOrNull(f.social_linkedin)],
        ['x', trimOrNull(f.social_x)],
      ].filter(([, v]) => v !== null)
    )

    const body = {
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
      brand_voice: trimOrNull(f.brand_voice),
      description: trimOrNull(f.description),
      products_services: trimOrNull(f.products_services),
      unique_selling_proposition: trimOrNull(f.unique_selling_proposition),
      target_audience: f.audience.trim() ? { description: f.audience.trim() } : null,
      marketing_goals: f.goals.split('\n').map(g => g.trim()).filter(Boolean),
      competitors: f.competitors_text.split('\n').map(c => c.trim()).filter(Boolean),
      preferred_channels: f.preferred_channels,
      monthly_marketing_budget: f.monthly_marketing_budget !== '' ? Number(f.monthly_marketing_budget) : null,
      budget_currency: f.budget_currency || 'INR',
      brand_guidelines: {
        background_color: f.background_color || '#111315',
        accent_color: f.accent_color || '#FF7548',
      },
      social_links: Object.keys(social_links).length ? social_links : null,
    }

    try {
      await apiRequest('/api/business-profile', { method: 'PUT', body })
      setState({ saving: false, saved: true, error: '' })
    } catch (err) {
      setState({ saving: false, saved: false, error: err.message })
    }
  }

  if (loading) {
    return (
      <>
        <PageHeader title="Business profile" description="Set the business context used for campaign research, planning and content." />
        <div className="panel loading-panel"><span className="spinner" /> Loading business profile…</div>
      </>
    )
  }

  return (
    <>
      <PageHeader title="Business profile" description="A complete business profile gives campaign research, strategy and content generation useful context." />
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
              <select id="btype" value={f.business_type} onChange={set('business_type')}>
                <option value="">Select type…</option>
                {BUSINESS_TYPES.map(t => <option key={t} value={t}>{t}</option>)}
              </select>
            </div>
          </div>
          <div className="field">
            <label className="field-label" htmlFor="csize">Company size</label>
            <div className="field-box">
              <select id="csize" value={f.company_size} onChange={set('company_size')}>
                <option value="">Select size…</option>
                {COMPANY_SIZES.map(s => <option key={s} value={s}>{s}</option>)}
              </select>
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
        <div className="field-pair">
          <Field id="voice" label="Brand voice" value={f.brand_voice} onChange={set('brand_voice')} hint="e.g. Warm, witty, plain-spoken" />
          <div className="field-pair" style={{ gap: 8 }}>
            <Field id="budget" label="Monthly budget" type="number" min="0" step="0.01" value={f.monthly_marketing_budget} onChange={set('monthly_marketing_budget')} placeholder="0" />
            <div className="field" style={{ maxWidth: 110 }}>
              <label className="field-label" htmlFor="curr">Currency</label>
              <div className="field-box">
                <select id="curr" value={f.budget_currency} onChange={set('budget_currency')}>
                  {CURRENCIES.map(c => <option key={c} value={c}>{c}</option>)}
                </select>
              </div>
            </div>
          </div>
        </div>
        <TextArea id="goals" label="Marketing goals" value={f.goals} onChange={set('goals')} hint="One per line" />
        <div className="field">
          <span className="field-label">Preferred channels</span>
          <div className="chips">
            {CHANNELS.map(ch => (
              <button
                key={ch.code}
                type="button"
                className={`chip ${f.preferred_channels.includes(ch.code) ? 'on' : ''}`}
                onClick={() => toggleChannel(ch.code)}
              >
                {ch.label}
              </button>
            ))}
          </div>
        </div>

        <div className="form-head" style={{ marginTop: 22, marginBottom: 14 }}>
          <h2>Brand guidelines &amp; social links</h2>
        </div>
        <div className="field-pair">
          <Field id="bgc" label="Poster background color" value={f.background_color} onChange={set('background_color')} hint="Hex color (#RRGGBB)" />
          <Field id="acc" label="Poster accent color" value={f.accent_color} onChange={set('accent_color')} hint="Hex color (#RRGGBB)" />
        </div>
        <div className="field-pair">
          <Field id="sig" label="Instagram URL / handle" value={f.social_instagram} onChange={set('social_instagram')} />
          <Field id="syt" label="YouTube channel URL" value={f.social_youtube} onChange={set('social_youtube')} />
        </div>
        <div className="field-pair">
          <Field id="sli" label="LinkedIn URL" value={f.social_linkedin} onChange={set('social_linkedin')} />
          <Field id="sx" label="X (Twitter) URL / handle" value={f.social_x} onChange={set('social_x')} />
        </div>

        {state.error && <span className="field-error" role="alert">{state.error}</span>}
        <div className="form-actions">
          <SubmitButton loading={state.saving}>Save profile</SubmitButton>
          {state.saved && <span className="saved"><Check size={16} /> Saved</span>}
        </div>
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
