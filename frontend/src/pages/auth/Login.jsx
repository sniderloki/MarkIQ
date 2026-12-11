import { useState } from 'react'
import { Link, useLocation, useNavigate } from 'react-router-dom'
import { apiRequest, session } from '../../services/api'
import Field, { SubmitButton, isEmail } from '../../components/auth/Field'

export default function Login() {
  const nav = useNavigate()
  const from = useLocation().state?.from || '/'
  const [form, setForm] = useState({ email: '', password: '', remember: true })
  const [errors, setErrors] = useState({})
  const [loading, setLoading] = useState(false)
  const [shake, setShake] = useState(false)
  const set = k => e => { setForm(f => ({ ...f, [k]: e.target.type === 'checkbox' ? e.target.checked : e.target.value })); setErrors(x => ({ ...x, [k]: '' })) }

  async function submit(e) {
    e.preventDefault()
    const errs = {}
    if (!isEmail(form.email)) errs.email = 'Enter a valid email address.'
    if (!form.password) errs.password = 'Enter your password.'
    setErrors(errs)
    if (Object.keys(errs).length) { setShake(true); setTimeout(() => setShake(false), 400); return }
    setLoading(true)
    try {
      session.set(await apiRequest('/api/auth/login', { body: { email: form.email, password: form.password } }))
      nav(from, { replace: true })
    } catch (err) {
      setErrors({ password: err.message }); setLoading(false); setShake(true); setTimeout(() => setShake(false), 400)
    }
  }

  return (
    <form onSubmit={submit} noValidate className={shake ? 'shake' : ''}>
      <h1>Sign in</h1>
      <p className="auth-sub">New to MarkIQ? <Link to="/register">Create an account</Link></p>
      <Field id="email" label="Email" type="email" autoComplete="email" value={form.email} onChange={set('email')} error={errors.email} autoFocus />
      <Field id="password" label="Password" type="password" autoComplete="current-password" value={form.password} onChange={set('password')} error={errors.password} />
      <div className="auth-row">
        <label className="check"><input type="checkbox" checked={form.remember} onChange={set('remember')} /><span />Keep me signed in</label>
        <Link to="/forgot-password">Forgot password?</Link>
      </div>
      <SubmitButton loading={loading}>Sign in</SubmitButton>
    </form>
  )
}
