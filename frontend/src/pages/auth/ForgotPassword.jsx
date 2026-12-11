import { useState } from 'react'
import { Link } from 'react-router-dom'
import { ArrowLeft, MailCheck } from 'lucide-react'
import { apiRequest } from '../../services/api'
import Field, { SubmitButton, isEmail } from '../../components/auth/Field'

export default function ForgotPassword() {
  const [email, setEmail] = useState('')
  const [error, setError] = useState('')
  const [loading, setLoading] = useState(false)
  const [sent, setSent] = useState(false)
  const [devUrl, setDevUrl] = useState('')

  async function submit(e) {
    e.preventDefault()
    if (!isEmail(email)) return setError('Enter a valid email address.')
    setLoading(true)
    try {
      const res = await apiRequest('/api/auth/forgot-password', { body: { email } })
      setDevUrl(res.dev_reset_url || ''); setSent(true)
    } catch (err) { setError(err.message) }
    setLoading(false)
  }

  if (sent) return (
    <div className="auth-done">
      <div className="done-icon"><MailCheck size={26} /></div>
      <h1>Check your inbox</h1>
      <p className="auth-sub">If an account exists for <strong>{email}</strong>, we sent a reset link. It expires in 30 minutes.</p>
      {devUrl && <p className="auth-sub">Email isn’t set up yet (development mode): <a href={devUrl}>open the reset link</a>.</p>}
      <button className="link-button" onClick={() => setSent(false)}>Use a different email</button>
      <Link to="/login" className="back-link"><ArrowLeft size={15} /> Back to sign in</Link>
    </div>
  )

  return (
    <form onSubmit={submit} noValidate>
      <h1>Reset your password</h1>
      <p className="auth-sub">Enter your account email and we'll send you a reset link.</p>
      <Field id="email" label="Email" type="email" autoComplete="email" value={email} onChange={e => { setEmail(e.target.value); setError('') }} error={error} autoFocus />
      <SubmitButton loading={loading}>Send reset link</SubmitButton>
      <Link to="/login" className="back-link"><ArrowLeft size={15} /> Back to sign in</Link>
    </form>
  )
}
