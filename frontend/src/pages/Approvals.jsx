import { useState } from 'react'
import { Check, CheckCircle2, X } from 'lucide-react'
import PageHeader from '../components/ui/PageHeader'
import EmptyState from '../components/ui/EmptyState'
import { apiRequest } from '../services/api'
import useApi from '../services/useApi'

export default function Approvals() {
  const { data, error, setData } = useApi('/api/approvals')
  const [busy, setBusy] = useState(null)
  const [msg, setMsg] = useState('')

  async function decide(a, decision) {
    const comment = decision === 'rejected' ? prompt('What should change? (optional)') ?? undefined : undefined
    setBusy(a.id); setMsg('')
    try {
      await apiRequest(`/api/approvals/${a.id}`, { body: { decision, comment: comment || null } })
      setData(list => list.filter(x => x.id !== a.id))
    } catch (e) { setMsg(e.message) }
    setBusy(null)
  }

  return <>
    <PageHeader title="Approvals" description="Nothing is scheduled until you approve it." />
    {(msg || error) && <p className="banner" role="alert">{msg || error}</p>}
    {data && !data.length && <EmptyState icon={CheckCircle2} title="Nothing to review" text="When the Content Agent drafts a campaign, each piece waits here for your approval." />}
    <div className="approval-grid">
      {data?.map(a => <article className="panel approval" key={a.id}>
        <div className="approval-meta"><span className="chip on">{a.content.channel || 'any channel'}</span><span>{a.campaign.name}</span></div>
        {a.content.title && <h2>{a.content.title}</h2>}
        <p className="approval-body">{a.content.body}</p>
        {a.content.hashtags?.length > 0 && <p className="tags">{a.content.hashtags.join(' ')}</p>}
        {a.content.scheduled_at && <p className="panel-sub">Scheduled for {new Date(a.content.scheduled_at).toLocaleString()}</p>}
        <div className="form-actions">
          <button className="primary-button" disabled={busy === a.id} onClick={() => decide(a, 'approved')}><Check size={16} /> Approve</button>
          <button className="ghost-dark" disabled={busy === a.id} onClick={() => decide(a, 'rejected')}><X size={16} /> Request changes</button>
        </div>
      </article>)}
    </div>
  </>
}
