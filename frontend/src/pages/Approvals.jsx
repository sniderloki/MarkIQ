import { useState } from 'react'
import { Check, CheckCircle2, X } from 'lucide-react'
import PageHeader from '../components/ui/PageHeader'
import EmptyState from '../components/ui/EmptyState'
import { apiRequest } from '../services/api'
import useApi from '../services/useApi'
import { API_BASE_URL } from '../services/api'

export default function Approvals() {
  const [status, setStatus] = useState('pending')
  const { data, error, setData, loading } = useApi(`/api/approvals?status=${status}`)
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
    <PageHeader title="Approvals" description="Review creative drafts and track decisions. Approval is required before campaign content can move forward." />
    {(msg || error) && <p className="banner" role="alert">{msg || error}</p>}
    <div className="approval-tabs" role="tablist" aria-label="Filter approvals">{[['pending','Pending'],['approved','Approved'],['rejected','Changes requested']].map(([key,label])=><button key={key} type="button" role="tab" aria-selected={status===key} className={status===key?'selected':''} onClick={()=>setStatus(key)}>{label}</button>)}</div>
    {loading && !data && <div className="panel loading-panel"><span className="spinner"/> Loading review queue…</div>}
    {data && !data.length && <EmptyState icon={CheckCircle2} title={status === 'pending' ? 'Nothing to review' : `No ${status === 'approved' ? 'approved items' : 'change requests'} yet`} text={status === 'pending' ? 'Generated campaign drafts appear here and wait for your approval.' : 'Decisions made on campaign drafts will appear here.'} />}
    <div className="approval-grid">
      {data?.map(a => <article className="panel approval" key={a.id}>
        <div className="approval-meta"><span className="chip on">{a.content.channel || 'any channel'}</span><span>{a.campaign.name}</span><span className={`badge ${a.status}`}>{a.status}</span></div>
        {a.content.title && <h2>{a.content.title}</h2>}
        <p className="approval-body">{a.content.body}</p>
        {a.content.media_urls?.filter(item => item.asset_type === 'generated_poster').map((asset,index)=><img className="approval-preview" key={index} src={`${API_BASE_URL}${asset.url}`} alt="Campaign poster preview" />)}
        {a.content.hashtags?.length > 0 && <p className="tags">{a.content.hashtags.join(' ')}</p>}
        {a.content.scheduled_at && <p className="panel-sub">Scheduled for {new Date(a.content.scheduled_at).toLocaleString()}</p>}
        {a.comment && <div className="approval-review-note"><strong>Reviewer note</strong><p>{a.comment}</p></div>}
        {status === 'pending' && <div className="form-actions">
          <button className="primary-button" disabled={busy === a.id} onClick={() => decide(a, 'approved')}><Check size={16} /> Approve</button>
          <button className="ghost-dark" disabled={busy === a.id} onClick={() => decide(a, 'rejected')}><X size={16} /> Request changes</button>
        </div>}
      </article>)}
    </div>
  </>
}
