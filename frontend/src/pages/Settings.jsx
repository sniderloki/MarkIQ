import { useEffect, useState } from 'react'
import { Check, LockKeyhole, Save, Settings2, UserRound } from 'lucide-react'
import PageHeader from '../components/ui/PageHeader'
import Field, { SubmitButton } from '../components/auth/Field'
import { apiRequest } from '../services/api'
import useApi from '../services/useApi'

export default function Settings() {
  const { data, loading, error, reload } = useApi('/api/settings')
  const [name, setName] = useState('')
  const [workspace, setWorkspace] = useState('')
  const [saving, setSaving] = useState(false)
  const [notice, setNotice] = useState('')
  const [problem, setProblem] = useState('')
  const [password, setPassword] = useState({ current_password: '', new_password: '' })
  const [passwordBusy, setPasswordBusy] = useState(false)
  const [passwordNotice, setPasswordNotice] = useState('')
  const [passwordError, setPasswordError] = useState('')

  useEffect(() => {
    if (data) { setName(data.user?.name || ''); setWorkspace(data.organization?.name || '') }
  }, [data])

  async function saveProfile(event) {
    event.preventDefault(); setSaving(true); setProblem(''); setNotice('')
    try { await apiRequest('/api/settings', { method: 'PATCH', body: { name: name.trim(), ...(data.role === 'owner' ? { organization_name: workspace.trim() } : {}) } }); await reload(); setNotice('Account settings saved.') }
    catch (e) { setProblem(e.message) }
    finally { setSaving(false) }
  }

  async function savePassword(event) {
    event.preventDefault(); setPasswordBusy(true); setPasswordError(''); setPasswordNotice('')
    try { await apiRequest('/api/settings/password', { body: password }); setPassword({ current_password: '', new_password: '' }); setPasswordNotice('Password updated.') }
    catch (e) { setPasswordError(e.message) }
    finally { setPasswordBusy(false) }
  }

  return <>
    <PageHeader title="Settings" description="Manage your account, workspace, and sign-in security." />
    {(problem || error) && <p className="banner" role="alert">{problem || error}</p>}
    {loading && !data && <div className="panel loading-panel"><span className="spinner" /> Loading settings…</div>}
    {data && <div className="settings-layout">
      <form className="panel settings-card" onSubmit={saveProfile}>
        <div className="settings-card-heading"><span className="feature-icon"><UserRound size={20} /></span><div><h2>Account and workspace</h2><p>Your role is <strong>{data.role}</strong> · {data.user?.email}</p></div></div>
        <Field id="settings-name" label="Your name" autoComplete="name" value={name} onChange={event => setName(event.target.value)} required minLength={2} />
        <Field id="settings-workspace" label="Workspace name" value={workspace} onChange={event => setWorkspace(event.target.value)} required minLength={2} disabled={data.role !== 'owner'} hint={data.role === 'owner' ? 'Visible to members in this workspace.' : 'Only the workspace owner can change this name.'} />
        {notice && <span className="saved"><Check size={16} /> {notice}</span>}
        <div className="form-actions"><SubmitButton loading={saving}><Save size={15} /> Save changes</SubmitButton></div>
      </form>
      <form className="panel settings-card" onSubmit={savePassword}>
        <div className="settings-card-heading"><span className="feature-icon"><LockKeyhole size={20} /></span><div><h2>Password and security</h2><p>Use a password with at least 8 characters.</p></div></div>
        <Field id="current-password" label="Current password" type="password" autoComplete="current-password" value={password.current_password} onChange={event => setPassword(value => ({ ...value, current_password: event.target.value }))} required />
        <Field id="new-password" label="New password" type="password" autoComplete="new-password" minLength={8} value={password.new_password} onChange={event => setPassword(value => ({ ...value, new_password: event.target.value }))} required />
        {passwordError && <span className="field-error" role="alert">{passwordError}</span>}{passwordNotice && <span className="saved"><Check size={16} /> {passwordNotice}</span>}
        <div className="form-actions"><SubmitButton loading={passwordBusy}>Update password</SubmitButton></div>
      </form>
      <article className="panel settings-plan"><div className="feature-icon"><Settings2 size={20} /></div><div><h2>Workspace plan</h2><p>{data.subscription?.plan || 'Standard workspace'} · <span className="badge completed">{data.subscription?.status || 'Active'}</span></p><small>Plan changes are managed by your workspace administrator.</small></div></article>
    </div>}
  </>
}
