import { useEffect, useState } from 'react'
import { Check } from 'lucide-react'
import PageHeader from '../components/ui/PageHeader'
import Field, { SubmitButton } from '../components/auth/Field'
import { apiRequest } from '../services/api'
import useApi from '../services/useApi'

const empty = { business_name: '', industry: '', website: '', country: '', location: '', brand_voice: '', description: '', audience: '', goals: '' }

export default function BusinessProfile() {
  const { data, loading, error } = useApi('/api/business-profile')
  const [f, setF] = useState(empty)
  const [state, setState] = useState({ saving: false, saved: false, error: '' })
  useEffect(() => {
    if (data) setF({ ...empty, ...Object.fromEntries(Object.entries(data).map(([k, v]) => [k, v ?? ''])),
      audience: data.target_audience?.description || '', goals: (data.marketing_goals || []).join('\n') })
  }, [data])
  const set = k => e => { setF(x => ({ ...x, [k]: e.target.value })); setState(s => ({ ...s, saved: false })) }

  async function save(e) {
    e.preventDefault()
    if (!f.business_name.trim()) return setState({ saving: false, saved: false, error: 'Business name is required.' })
    setState({ saving: true, saved: false, error: '' })
    const { audience, goals, id, updated_at, target_audience, marketing_goals, brand_guidelines, ...rest } = f
    try {
      await apiRequest('/api/business-profile', { method: 'PUT', body: { ...Object.fromEntries(Object.entries(rest).map(([k, v]) => [k, v.trim() || null])),
        business_name: f.business_name.trim(), target_audience: audience.trim() ? { description: audience.trim() } : null,
        marketing_goals: goals.split('\n').map(g => g.trim()).filter(Boolean) } })
      setState({ saving: false, saved: true, error: '' })
    } catch (err) { setState({ saving: false, saved: false, error: err.message }) }
  }

  if (loading) return <><PageHeader title="Business profile" description="Set the business context used for campaign research, planning and content." /><div className="panel loading-panel"><span className="spinner"/> Loading business profile…</div></>
  return <>
    <PageHeader title="Business profile" description="A complete business profile gives campaign research, strategy and content generation useful context." />
    {error && <p className="banner" role="alert">{error}</p>}
    <form className="panel form-panel" onSubmit={save} noValidate>
      <div className="field-pair">
        <Field id="bn" label="Business name" value={f.business_name} onChange={set('business_name')} />
        <Field id="ind" label="Industry" value={f.industry} onChange={set('industry')} hint="e.g. Specialty coffee" />
      </div>
      <div className="field-pair">
        <Field id="web" label="Website" value={f.website} onChange={set('website')} />
        <Field id="voice" label="Brand voice" value={f.brand_voice} onChange={set('brand_voice')} hint="e.g. Warm, witty, plain-spoken" />
      </div>
      <div className="field-pair">
        <Field id="country" label="Country" value={f.country} onChange={set('country')} />
        <Field id="loc" label="City or region" value={f.location} onChange={set('location')} />
      </div>
      <TextArea id="desc" label="What you sell" value={f.description} onChange={set('description')} />
      <TextArea id="aud" label="Target audience" value={f.audience} onChange={set('audience')} hint="Who buys from you, and why" />
      <TextArea id="goals" label="Marketing goals" value={f.goals} onChange={set('goals')} hint="One per line" />
      {state.error && <span className="field-error" role="alert">{state.error}</span>}
      <div className="form-actions"><SubmitButton loading={state.saving}>Save profile</SubmitButton>{state.saved && <span className="saved"><Check size={16} /> Saved</span>}</div>
    </form>
  </>
}

export function TextArea({ id, label, hint, ...props }) {
  return <div className="field"><label className="field-label" htmlFor={id}>{label}</label>
    <div className="field-box"><textarea id={id} rows={3} {...props} /></div>{hint && <span className="field-hint">{hint}</span>}</div>
}
