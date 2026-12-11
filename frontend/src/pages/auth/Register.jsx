import { useState } from 'react'
import { Link, useNavigate } from 'react-router-dom'
import { apiRequest, session } from '../../services/api'
import Field, { SubmitButton, isEmail } from '../../components/auth/Field'

const labels = ['Too short', 'Weak', 'Fair', 'Good', 'Strong']
function strength(p) {
  if (p.length < 8) return 0
  return 1 + [/[A-Z]/, /\d/, /[^A-Za-z0-9]/].filter(r => r.test(p)).length
}

export default function Register() {
  const nav = useNavigate()
  const [form, setForm] = useState({ name: '', business: '', email: '', password: '', terms: false })
  const [errors, setErrors] = useState({})
  const [loading, setLoading] = useState(false)
  const set = k => e => { setForm(f => ({ ...f, [k]: e.target.type === 'checkbox' ? e.target.checked : e.target.value })); setErrors(x => ({ ...x, [k]: '' })) }
  const score = strength(form.password)

  async function submit(e) {
    e.preventDefault()
    const errs = {}
    if (!form.name.trim()) errs.name = 'Enter your name.'
    if (!isEmail(form.email)) errs.email = 'Enter a valid email address.'
    if (score < 2) errs.password = 'Use at least 8 characters with a number or capital letter.'
    if (!form.terms) errs.terms = 'Accept the terms to continue.'
    setErrors(errs)
    if (Object.keys(errs).length) return
    setLoading(true)
    try {
      session.set(await apiRequest('/api/auth/register', { body: { name: form.name, email: form.email, password: form.password, business: form.business || null } }))
      nav('/business')
    } catch (err) {
      setErrors({ email: err.message }); setLoading(false)
    }
  }

  return (
    <form onSubmit={submit} noValidate>
      <h1>Create your account</h1>
      <p className="auth-sub">Already have one? <Link to="/login">Sign in</Link></p>
      <div className="field-pair">
        <Field id="name" label="Your name" autoComplete="name" value={form.name} onChange={set('name')} error={errors.name} autoFocus />
        <Field id="business" label="Business name" autoComplete="organization" value={form.business} onChange={set('business')} hint="Optional" />
      </div>
      <Field id="email" label="Work email" type="email" autoComplete="email" value={form.email} onChange={set('email')} error={errors.email} />
      <Field id="password" label="Password" type="password" autoComplete="new-password" value={form.password} onChange={set('password')} error={errors.password}>
        {form.password && <div className="meter" data-score={score}><span /><span /><span /><span /><small>{labels[score]}</small></div>}
      </Field>
      <label className={`check ${errors.terms ? 'check-error' : ''}`}><input type="checkbox" checked={form.terms} onChange={set('terms')} /><span />I agree to the Terms and Privacy Policy</label>
      {errors.terms && <span className="field-error" role="alert">{errors.terms}</span>}
      <SubmitButton loading={loading}>Create account</SubmitButton>
    </form>
  )
}

