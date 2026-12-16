import { useState } from 'react'
import { Link, useNavigate } from 'react-router-dom'
import Field, { SubmitButton, isEmail } from '../../components/auth/Field'
import { useAuth } from '../../context/AuthContext'

const labels = ['Too short', 'Weak', 'Fair', 'Good', 'Strong']
function strength(p) {
  if (p.length < 8) return 0
  return 1 + [/[A-Z]/, /\d/, /[^A-Za-z0-9]/].filter(r => r.test(p)).length
}

const BUSINESS_TYPES = [
  'B2B',
  'B2C',
  'D2C',
  'SaaS',
  'E-commerce',
  'Local Service',
  'Agency',
  'Nonprofit',
  'Other',
]

const COMPANY_SIZES = ['Solo (1)', '2-10', '11-50', '51-200', '200+']

export default function Register() {
  const nav = useNavigate()
  const { register } = useAuth()
  const [step, setStep] = useState(1)
  const [form, setForm] = useState({
    name: '',
    email: '',
    password: '',
    terms: false,
    business: '',
    industry: '',
    business_type: '',
    company_size: '',
    country: '',
    location: '',
    website: '',
    brand_voice: '',
    description: '',
    target_audience: '',
    products_services: '',
    marketing_goals: '',
  })
  const [errors, setErrors] = useState({})
  const [loading, setLoading] = useState(false)

  const set = k => e => {
    const value = e.target.type === 'checkbox' ? e.target.checked : e.target.value
    setForm(f => ({ ...f, [k]: value }))
    setErrors(x => ({ ...x, [k]: '', submit: '' }))
  }
  const score = strength(form.password)

  function nextStep(e) {
    e.preventDefault()
    const errs = {}
    if (form.name.trim().length < 2) errs.name = 'Enter your full name (at least 2 characters).'
    if (!isEmail(form.email)) errs.email = 'Enter a valid email address.'
    if (score < 2) errs.password = 'Use at least 8 characters and include an uppercase letter, number, or symbol.'
    if (!form.terms) errs.terms = 'Accept the terms to continue.'
    setErrors(errs)
    if (Object.keys(errs).length) return
    setStep(2)
  }

  async function submit(e) {
    e.preventDefault()
    const errs = {}
    if (form.business.trim().length < 2) errs.business = 'Business name is required.'
    if (form.industry.trim().length < 2) errs.industry = 'Industry is required.'
    if (!form.business_type) errs.business_type = 'Select your business type.'
    if (form.country.trim().length < 2) errs.country = 'Country is required.'
    if (form.description.trim().length < 10) errs.description = 'Describe what your business does (at least 10 characters).'
    if (form.target_audience.trim().length < 5) errs.target_audience = 'Describe your target audience (at least 5 characters).'
    setErrors(errs)
    if (Object.keys(errs).length) return

    setLoading(true)
    try {
      await register({
        name: form.name.trim(),
        email: form.email.trim(),
        password: form.password,
        business: form.business.trim(),
        industry: form.industry.trim(),
        business_type: form.business_type,
        company_size: form.company_size || null,
        country: form.country.trim(),
        location: form.location.trim() || null,
        website: form.website.trim() || null,
        brand_voice: form.brand_voice.trim() || null,
        description: form.description.trim(),
        target_audience: form.target_audience.trim(),
        products_services: form.products_services.trim() || null,
        marketing_goals: form.marketing_goals.split('\n').map(g => g.trim()).filter(Boolean),
      })
      nav('/business')
    } catch (err) {
      const msg = err.message || 'Registration failed.'
      if (/email/i.test(msg)) setStep(1)
      setErrors({ submit: msg })
      setLoading(false)
    }
  }

  return (
    <form onSubmit={step === 1 ? nextStep : submit} noValidate>
      <h1>{step === 1 ? 'Create your account' : 'Tell us about your business'}</h1>
      <p className="auth-sub">
        {step === 1 ? (
          <>Already have one? <Link to="/login">Sign in</Link></>
        ) : (
          'Required business context helps MarkIQ tailor research, strategy, and content.'
        )}
      </p>

      <div className="campaign-steps" style={{ gridTemplateColumns: 'repeat(2, 1fr)', marginBottom: 18 }}>
        <div className={`campaign-step ${step === 1 ? 'current' : 'complete'}`}>
          <span>1</span><strong>Account</strong>
        </div>
        <div className={`campaign-step ${step === 2 ? 'current' : ''}`}>
          <span>2</span><strong>Business profile</strong>
        </div>
      </div>

      {errors.submit && <p className="banner" role="alert" style={{ marginBottom: 14 }}>{errors.submit}</p>}

      {step === 1 ? (
        <>
          <Field id="name" label="Your full name *" autoComplete="name" value={form.name} onChange={set('name')} error={errors.name} autoFocus />
          <Field id="email" label="Work email *" type="email" autoComplete="email" value={form.email} onChange={set('email')} error={errors.email} />
          <Field id="password" label="Password *" type="password" autoComplete="new-password" value={form.password} onChange={set('password')} error={errors.password}>
            {form.password && <div className="meter" data-score={score}><span /><span /><span /><span /><small>{labels[score]}</small></div>}
          </Field>
          <label className={`check ${errors.terms ? 'check-error' : ''}`} htmlFor="register-terms"><input id="register-terms" name="terms" type="checkbox" checked={form.terms} onChange={set('terms')} /><span />I agree to the Terms and Privacy Policy</label>
          {errors.terms && <span className="field-error" role="alert">{errors.terms}</span>}
          <SubmitButton loading={false}>Continue to business details</SubmitButton>
        </>
      ) : (
        <>
          <div className="field-pair">
            <Field id="business" label="Business name *" autoComplete="organization" value={form.business} onChange={set('business')} error={errors.business} autoFocus />
            <Field id="industry" label="Industry *" placeholder="e.g. SaaS, Specialty coffee" value={form.industry} onChange={set('industry')} error={errors.industry} />
          </div>

          <div className="field-pair">
            <div className={`field ${errors.business_type ? 'has-error' : ''}`}>
              <label className="field-label" htmlFor="business_type">Business type *</label>
              <div className="field-box">
                <select id="business_type" value={form.business_type} onChange={set('business_type')}>
                  <option value="">Select type…</option>
                  {BUSINESS_TYPES.map(t => <option key={t} value={t}>{t}</option>)}
                </select>
              </div>
              {errors.business_type && <span className="field-error" role="alert">{errors.business_type}</span>}
            </div>
            <div className="field">
              <label className="field-label" htmlFor="company_size">Company size</label>
              <div className="field-box">
                <select id="company_size" value={form.company_size} onChange={set('company_size')}>
                  <option value="">Optional…</option>
                  {COMPANY_SIZES.map(s => <option key={s} value={s}>{s}</option>)}
                </select>
              </div>
            </div>
          </div>

          <div className="field-pair">
            <Field id="country" label="Country *" autoComplete="country-name" value={form.country} onChange={set('country')} error={errors.country} />
            <Field id="location" label="City or region" placeholder="Optional" value={form.location} onChange={set('location')} />
          </div>

          <div className="field-pair">
            <Field id="website" label="Website" placeholder="https://example.com" value={form.website} onChange={set('website')} />
            <Field id="brand_voice" label="Brand voice" placeholder="e.g. Warm, bold, plain-spoken" value={form.brand_voice} onChange={set('brand_voice')} />
          </div>

          <div className={`field ${errors.description ? 'has-error' : ''}`}>
            <label className="field-label" htmlFor="description">What your business does *</label>
            <div className="field-box">
              <textarea id="description" rows={2} placeholder="Describe what you sell and the value you deliver" value={form.description} onChange={set('description')} />
            </div>
            {errors.description && <span className="field-error" role="alert">{errors.description}</span>}
          </div>

          <div className={`field ${errors.target_audience ? 'has-error' : ''}`}>
            <label className="field-label" htmlFor="target_audience">Target audience *</label>
            <div className="field-box">
              <textarea id="target_audience" rows={2} placeholder="Who buys from you, their pain points, and where they hang out" value={form.target_audience} onChange={set('target_audience')} />
            </div>
            {errors.target_audience && <span className="field-error" role="alert">{errors.target_audience}</span>}
          </div>

          <div className="field">
            <label className="field-label" htmlFor="marketing_goals">Primary marketing goals</label>
            <div className="field-box">
              <textarea id="marketing_goals" rows={2} placeholder="One per line (e.g. Grow qualified leads by 30%)" value={form.marketing_goals} onChange={set('marketing_goals')} />
            </div>
          </div>

          <div className="form-actions" style={{ marginTop: 14 }}>
            <button type="button" className="ghost-dark" onClick={() => setStep(1)} disabled={loading}>Back</button>
            <SubmitButton loading={loading}>Create account</SubmitButton>
          </div>
        </>
      )}
    </form>
  )
}
