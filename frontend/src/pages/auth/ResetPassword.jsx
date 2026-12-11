import { useState } from 'react'
import { Link, useNavigate, useSearchParams } from 'react-router-dom'
import { apiRequest } from '../../services/api'
import Field, { SubmitButton } from '../../components/auth/Field'

export default function ResetPassword() {
  const token = useSearchParams()[0].get('token') || ''
  const nav = useNavigate()
  const [password, setPassword] = useState('')
  const [error, setError] = useState('')
  const [loading, setLoading] = useState(false)

  async function submit(e) {
    e.preventDefault()
    if (password.length < 8) return setError('Use at least 8 characters.')
    setLoading(true)
    try {
      await apiRequest('/api/auth/reset-password', { body: { token, password } })
      nav('/login', { replace: true })
    } catch (err) { setError(err.message); setLoading(false) }
  }

  if (!token) return <><h1>Link incomplete</h1><p className="auth-sub">This reset link is missing its token. <Link to="/forgot-password">Request a new one</Link>.</p></>
  return (
    <form onSubmit={submit} noValidate>
      <h1>Choose a new password</h1>
      <p className="auth-sub">You’ll sign in with it from now on.</p>
      <Field id="password" label="New password" type="password" autoComplete="new-password" value={password} onChange={e => { setPassword(e.target.value); setError('') }} error={error} autoFocus />
      <SubmitButton loading={loading}>Update password</SubmitButton>
    </form>
  )
}
