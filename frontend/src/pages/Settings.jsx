import { useEffect, useState } from 'react'
import { Building2, Check, LockKeyhole, Save, Settings2, Sparkles, Trash2, UserPlus, UserRound, Users } from 'lucide-react'
import PageHeader from '../components/ui/PageHeader'
import Field, { SubmitButton } from '../components/auth/Field'
import CustomSelect from '../components/ui/CustomSelect'
import { useWorkspace } from '../context/WorkspaceContext'
import { apiRequest } from '../services/api'
import useApi from '../services/useApi'

function capitalizeWord(value, fallback) {
  const raw = String(value || fallback || '').trim()
  if (!raw) return ''
  return raw.charAt(0).toUpperCase() + raw.slice(1).toLowerCase()
}

const PLAN_TIERS = [
  { id: 'Free', label: 'Free', desc: '1 workspace · Core campaign & approval workflow' },
  { id: 'Growth', label: 'Growth', desc: 'Multi-channel automation · Extended analytics history' },
  { id: 'Scale', label: 'Scale', desc: 'Priority AI workflows · Custom brand asset kits' },
]

const MEMBER_ROLES = [
  { value: 'member', label: 'Member' },
  { value: 'admin', label: 'Admin' },
]

export default function Settings() {
  const { settings, reloadWorkspace } = useWorkspace()
  const { data, loading, error } = settings
  const intelligence = useApi('/api/marketing-intelligence')
  const members = useApi('/api/workspaces/members')
  const [name, setName] = useState('')
  const [workspace, setWorkspace] = useState('')
  const [savingAccount, setSavingAccount] = useState(false)
  const [savingWorkspace, setSavingWorkspace] = useState(false)
  const [accountNotice, setAccountNotice] = useState('')
  const [workspaceNotice, setWorkspaceNotice] = useState('')
  const [problem, setProblem] = useState('')
  const [password, setPassword] = useState({ current_password: '', new_password: '' })
  const [passwordBusy, setPasswordBusy] = useState(false)
  const [passwordNotice, setPasswordNotice] = useState('')
  const [passwordError, setPasswordError] = useState('')
  const [showPlanTiers, setShowPlanTiers] = useState(false)
  const [planNotice, setPlanNotice] = useState('')
  const [planBusy, setPlanBusy] = useState('')
  const [memberEmail, setMemberEmail] = useState('')
  const [memberRole, setMemberRole] = useState('member')
  const [memberBusy, setMemberBusy] = useState(false)
  const [memberRowBusy, setMemberRowBusy] = useState(null)
  const [memberNotice, setMemberNotice] = useState('')
  const [memberError, setMemberError] = useState('')

  useEffect(() => {
    if (data) { setName(data.user?.name || ''); setWorkspace(data.organization?.name || '') }
  }, [data])

  async function saveAccount(event) {
    event.preventDefault(); setSavingAccount(true); setProblem(''); setAccountNotice('')
    try {
      await apiRequest('/api/settings', { method: 'PATCH', body: { name: name.trim() } })
      await reloadWorkspace()
      setAccountNotice('Account profile saved.')
    } catch (e) { setProblem(e.message) }
    finally { setSavingAccount(false) }
  }

  async function saveWorkspace(event) {
    event.preventDefault(); setSavingWorkspace(true); setProblem(''); setWorkspaceNotice('')
    try {
      await apiRequest('/api/settings', { method: 'PATCH', body: { organization_name: workspace.trim() } })
      await reloadWorkspace()
      setWorkspaceNotice('Workspace name updated.')
    } catch (e) { setProblem(e.message) }
    finally { setSavingWorkspace(false) }
  }

  async function savePassword(event) {
    event.preventDefault(); setPasswordBusy(true); setPasswordError(''); setPasswordNotice('')
    try { await apiRequest('/api/settings/password', { body: password }); setPassword({ current_password: '', new_password: '' }); setPasswordNotice('Password updated.') }
    catch (e) { setPasswordError(e.message) }
    finally { setPasswordBusy(false) }
  }

  async function changePlan(tierId) {
    setPlanBusy(tierId); setProblem(''); setPlanNotice('')
    try {
      const result = await apiRequest('/api/settings/plan', { method: 'PATCH', body: { plan: tierId } })
      await reloadWorkspace()
      setPlanNotice(`Workspace plan updated to ${capitalizeWord(result.plan)}.`)
    } catch (e) { setProblem(e.message) }
    finally { setPlanBusy('') }
  }

  async function addMember(event) {
    event.preventDefault()
    setMemberBusy(true); setMemberError(''); setMemberNotice('')
    try {
      const added = await apiRequest('/api/workspaces/members', {
        body: { email: memberEmail.trim(), role: memberRole },
      })
      setMemberEmail('')
      await members.reload()
      setMemberNotice(`Added ${added.name} (${capitalizeWord(added.role)}).`)
    } catch (e) { setMemberError(e.message) }
    finally { setMemberBusy(false) }
  }

  async function updateMemberRole(userId, role) {
    setMemberRowBusy(userId); setMemberError(''); setMemberNotice('')
    try {
      const updated = await apiRequest(`/api/workspaces/members/${userId}`, {
        method: 'PATCH',
        body: { role },
      })
      await members.reload()
      setMemberNotice(`Updated ${updated.name} to ${capitalizeWord(updated.role)}.`)
    } catch (e) { setMemberError(e.message) }
    finally { setMemberRowBusy(null) }
  }

  async function removeMember(member) {
    setMemberRowBusy(member.user_id); setMemberError(''); setMemberNotice('')
    try {
      await apiRequest(`/api/workspaces/members/${member.user_id}`, { method: 'DELETE' })
      await members.reload()
      setMemberNotice(`Removed ${member.name} from workspace.`)
    } catch (e) { setMemberError(e.message) }
    finally { setMemberRowBusy(null) }
  }

  const isOwner = data?.role === 'owner'
  const planName = capitalizeWord(data?.subscription?.plan, 'Free')
  const planStatus = capitalizeWord(data?.subscription?.status, 'Active')

  return <>
    <PageHeader title="Settings" description="Manage your personal account, sign-in security, and workspace configuration." />
    {(problem || error) && <p className="banner" role="alert">{problem || error}</p>}
    {loading && !data && <div className="panel loading-panel"><span className="spinner" /> Loading settings…</div>}
    {data && <div className="settings-layout">
      <form className="panel settings-card" onSubmit={saveAccount}>
        <div className="settings-card-heading">
          <span className="feature-icon"><UserRound size={20} /></span>
          <div>
            <h2>Account profile</h2>
            <p>Personal details · {data.user?.email}</p>
          </div>
        </div>
        <Field id="settings-name" label="Your name" autoComplete="name" value={name} onChange={event => setName(event.target.value)} required minLength={2} />
        <Field id="settings-email" label="Email address" value={data.user?.email || ''} disabled hint="Primary sign-in email for your account." />
        {accountNotice && <span className="saved"><Check size={16} /> {accountNotice}</span>}
        <div className="form-actions"><SubmitButton loading={savingAccount}><Save size={15} /> Save account</SubmitButton></div>
      </form>

      <form className="panel settings-card" onSubmit={savePassword}>
        <div className="settings-card-heading"><span className="feature-icon"><LockKeyhole size={20} /></span><div><h2>Password &amp; security</h2><p>Use a password with at least 8 characters.</p></div></div>
        <Field id="current-password" label="Current password" type="password" autoComplete="current-password" value={password.current_password} onChange={event => setPassword(value => ({ ...value, current_password: event.target.value }))} required />
        <Field id="new-password" label="New password" type="password" autoComplete="new-password" minLength={8} value={password.new_password} onChange={event => setPassword(value => ({ ...value, new_password: event.target.value }))} required />
        {passwordError && <span className="field-error" role="alert">{passwordError}</span>}{passwordNotice && <span className="saved"><Check size={16} /> {passwordNotice}</span>}
        <div className="form-actions"><SubmitButton loading={passwordBusy}>Update password</SubmitButton></div>
      </form>

      <form className="panel settings-card" onSubmit={saveWorkspace}>
        <div className="settings-card-heading">
          <span className="feature-icon"><Building2 size={20} /></span>
          <div>
            <h2>Workspace details</h2>
            <p>Your role is <strong>{capitalizeWord(data.role, 'Member')}</strong></p>
          </div>
        </div>
        <Field id="settings-workspace" label="Workspace name" autoComplete="organization" value={workspace} onChange={event => setWorkspace(event.target.value)} required minLength={2} disabled={!isOwner} hint={isOwner ? 'Visible to all members in this workspace.' : 'Only the workspace owner can rename the workspace.'} />
        {workspaceNotice && <span className="saved"><Check size={16} /> {workspaceNotice}</span>}
        {isOwner && <div className="form-actions"><SubmitButton loading={savingWorkspace}><Save size={15} /> Save workspace</SubmitButton></div>}
      </form>

      <article className="panel settings-card intelligence-status" style={{ padding: 22 }}>
        <div className="section-title-row" style={{ marginBottom: 4 }}>
          <div className="settings-card-heading" style={{ marginBottom: 0 }}>
            <span className="feature-icon"><Sparkles size={20} /></span>
            <div>
              <h2>Generation configuration</h2>
              <p>Workspace language model settings.</p>
            </div>
          </div>
          <span className={`badge ${intelligence.data?.llm?.configured ? 'completed' : 'pending'}`}>
            {intelligence.data?.llm?.configured ? 'Ready' : 'Setup required'}
          </span>
        </div>
        <dl style={{ margin: '18px 0 12px' }}>
          <div><dt>Provider</dt><dd>{intelligence.data?.llm?.provider || 'Not reported'}</dd></div>
          <div><dt>Model</dt><dd>{intelligence.data?.llm?.model || 'Not reported'}</dd></div>
          <div><dt>Scope</dt><dd>Campaign research, strategy &amp; captions</dd></div>
        </dl>
        <p className="field-hint">
          {intelligence.data?.llm?.configured
            ? 'Provider credentials are configured on the backend.'
            : 'Set LLM_API_KEY in the backend environment to enable automated research and content generation.'}
        </p>
      </article>

      <article className="panel settings-plan" id="plan">
        <div className="settings-plan-main">
          <div className="feature-icon"><Settings2 size={20} /></div>
          <div>
            <h2>Workspace plan</h2>
            <p>
              <strong>{planName}</strong> · <span className="badge completed">{planStatus}</span>
            </p>
            <small>
              {isOwner
                ? 'As workspace owner, you can review available tiers and manage plan upgrades.'
                : 'Plan changes are managed by your workspace owner.'}
            </small>
          </div>
        </div>

        {isOwner && (
          <div className="settings-plan-actions">
            <button type="button" className="primary-button" onClick={() => setShowPlanTiers(v => !v)}>
              {showPlanTiers ? 'Hide plan options' : 'Manage plan'}
            </button>
          </div>
        )}

        {showPlanTiers && isOwner && (
          <div className="plan-tiers">
            {PLAN_TIERS.map(tier => {
              const isCurrent = tier.id.toLowerCase() === planName.toLowerCase()
              return (
                <div key={tier.id} className={`plan-tier ${isCurrent ? 'current' : ''}`}>
                  <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
                    <strong>{tier.label}</strong>
                    {isCurrent && <span className="badge completed">Current</span>}
                  </div>
                  <span>{tier.desc}</span>
                  {!isCurrent && (
                    <button
                      type="button"
                      className="ghost-dark"
                      style={{ marginTop: 6 }}
                      disabled={!!planBusy}
                      onClick={() => changePlan(tier.id)}
                    >
                      {planBusy === tier.id ? 'Updating…' : `Select ${tier.label}`}
                    </button>
                  )}
                </div>
              )
            })}
          </div>
        )}
        {planNotice && <p className="success-banner" style={{ width: '100%', margin: '10px 0 0' }} role="status">{planNotice}</p>}
      </article>

      <article className="panel settings-card settings-members" id="members">
        <div className="settings-card-heading">
          <span className="feature-icon"><Users size={20} /></span>
          <div>
            <h2>Workspace members</h2>
            <p>Add existing MarkIQ accounts by email and manage workspace roles.</p>
          </div>
        </div>

        {isOwner && (
          <form className="member-add-form" onSubmit={addMember}>
            <Field
              id="member-email"
              label="Account email"
              type="email"
              autoComplete="email"
              placeholder="teammate@company.com"
              value={memberEmail}
              onChange={e => { setMemberEmail(e.target.value); setMemberError('') }}
              required
            />
            <div className="field">
              <label className="field-label" htmlFor="member-role">Role</label>
              <CustomSelect
                id="member-role"
                ariaLabel="New member role"
                value={memberRole}
                onChange={setMemberRole}
                options={MEMBER_ROLES}
              />
            </div>
            <SubmitButton loading={memberBusy}><UserPlus size={15} /> Add member</SubmitButton>
          </form>
        )}

        {(memberError || members.error) && <p className="banner" role="alert">{memberError || members.error}</p>}
        {memberNotice && <p className="success-banner" role="status">{memberNotice}</p>}

        {members.loading && !members.data && <p className="field-hint">Loading members…</p>}
        {members.data && (
          <div className="member-list">
            {members.data.map(member => {
              const isOwnerRow = member.role === 'owner'
              const busy = memberRowBusy === member.user_id
              return (
                <div key={member.user_id} className="member-row">
                  <div className="member-info">
                    <strong>{member.name}</strong>
                    <small>{member.email}</small>
                  </div>
                  <div className="member-actions">
                    {isOwner && !isOwnerRow ? (
                      <>
                        <CustomSelect
                          id={`member-role-${member.user_id}`}
                          ariaLabel={`Role for ${member.name}`}
                          value={member.role}
                          disabled={busy}
                          onChange={role => updateMemberRole(member.user_id, role)}
                          options={MEMBER_ROLES}
                        />
                        <button
                          type="button"
                          className="ghost-dark member-remove"
                          disabled={busy}
                          aria-label={`Remove ${member.name}`}
                          onClick={() => removeMember(member)}
                        >
                          <Trash2 size={14} /> Remove
                        </button>
                      </>
                    ) : (
                      <span className={`badge ${isOwnerRow ? 'completed' : ''}`}>{capitalizeWord(member.role)}</span>
                    )}
                  </div>
                </div>
              )
            })}
          </div>
        )}
      </article>
    </div>}
  </>
}
