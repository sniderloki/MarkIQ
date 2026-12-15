import { useCallback, useEffect, useMemo, useState } from 'react'
import { Check, CheckCheck, CheckCircle2, X } from 'lucide-react'
import PageHeader from '../components/ui/PageHeader'
import EmptyState from '../components/ui/EmptyState'
import CustomSelect from '../components/ui/CustomSelect'
import { apiRequest, resolveAssetUrl } from '../services/api'

export default function Approvals() {
  const [status, setStatus] = useState('pending')
  const [queues, setQueues] = useState({ pending: [], approved: [], rejected: [] })
  const [counts, setCounts] = useState({ pending: 0, approved: 0, rejected: 0 })
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState('')
  const [busy, setBusy] = useState(null)
  const [batchBusy, setBatchBusy] = useState(false)
  const [msg, setMsg] = useState('')
  const [campaignFilter, setCampaignFilter] = useState('all')
  const [channelFilter, setChannelFilter] = useState('all')

  const loadAll = useCallback(async () => {
    try {
      const [pending, approved, rejected, counts] = await Promise.all([
        apiRequest('/api/approvals?status=pending'),
        apiRequest('/api/approvals?status=approved'),
        apiRequest('/api/approvals?status=rejected'),
        apiRequest('/api/approvals/counts'),
      ])
      setQueues({ pending: pending || [], approved: approved || [], rejected: rejected || [] })
      setCounts(counts || { pending: 0, approved: 0, rejected: 0 })
      setError('')
    } catch (e) {
      setError(e.message)
    } finally {
      setLoading(false)
    }
  }, [])

  useEffect(() => { loadAll() }, [loadAll])

  const activeList = queues[status] || []
  const campaignOptions = useMemo(() => {
    const map = new Map()
    for (const item of activeList) {
      if (item.campaign?.id != null) map.set(String(item.campaign.id), item.campaign.name)
    }
    return [...map.entries()]
  }, [activeList])

  const channelOptions = useMemo(
    () => [...new Set(activeList.map(item => item.content?.channel).filter(Boolean))],
    [activeList]
  )

  const filtered = useMemo(
    () => activeList.filter(a =>
      (campaignFilter === 'all' || String(a.campaign?.id) === campaignFilter) &&
      (channelFilter === 'all' || a.content?.channel === channelFilter)
    ),
    [activeList, campaignFilter, channelFilter]
  )

  async function decide(a, decision) {
    const comment = decision === 'rejected' ? prompt('What should change? (optional)') ?? undefined : undefined
    setBusy(a.id); setMsg('')
    try {
      await apiRequest(`/api/approvals/${a.id}`, { body: { decision, comment: comment || null } })
      await loadAll()
    } catch (e) { setMsg(e.message) }
    setBusy(null)
  }

  async function batchApprove() {
    if (!filtered.length) return
    if (!window.confirm(`Approve all ${filtered.length} visible pending item${filtered.length === 1 ? '' : 's'}?`)) return
    setBatchBusy(true); setMsg('')
    try {
      await apiRequest('/api/approvals/batch', {
        body: { approval_ids: filtered.map(a => a.id), decision: 'approved', comment: null },
      })
      await loadAll()
    } catch (e) {
      setMsg(e.message)
    } finally {
      setBatchBusy(false)
    }
  }

  const tabs = [
    ['pending', 'Pending', counts.pending],
    ['approved', 'Approved', counts.approved],
    ['rejected', 'Changes requested', counts.rejected],
  ]

  return <>
    <PageHeader title="Approvals" description="Review creative drafts and track decisions. Approval is required before campaign content can move forward." />
    {(msg || error) && <p className="banner" role="alert">{msg || error}</p>}

    <div className="approvals-toolbar">
      <div className="approval-tabs" role="tablist" aria-label="Filter approvals">
        {tabs.map(([key, label, count]) => (
          <button
            key={key}
            type="button"
            role="tab"
            aria-selected={status === key}
            className={status === key ? 'selected' : ''}
            onClick={() => { setStatus(key); setCampaignFilter('all'); setChannelFilter('all') }}
          >
            {label}
            <span className="tab-count">{count}</span>
          </button>
        ))}
      </div>

      <div className="approvals-filters">
        <CustomSelect
          ariaLabel="Filter by campaign"
          value={campaignFilter}
          onChange={setCampaignFilter}
          options={[
            { value: 'all', label: 'All campaigns' },
            ...campaignOptions.map(([id, name]) => ({ value: id, label: name })),
          ]}
        />
        <CustomSelect
          ariaLabel="Filter by channel"
          value={channelFilter}
          onChange={setChannelFilter}
          options={[
            { value: 'all', label: 'All channels' },
            ...channelOptions.map(ch => ({ value: ch, label: ch })),
          ]}
        />
        {status === 'pending' && filtered.length > 0 && (
          <button type="button" className="primary-button" disabled={batchBusy} onClick={batchApprove}>
            <CheckCheck size={15} /> {batchBusy ? 'Approving…' : `Approve visible (${filtered.length})`}
          </button>
        )}
      </div>
    </div>

    {loading && <div className="panel loading-panel"><span className="spinner"/> Loading review queue…</div>}
    {!loading && !filtered.length && <EmptyState icon={CheckCircle2} title={status === 'pending' ? 'Nothing to review' : `No ${status === 'approved' ? 'approved items' : 'change requests'} yet`} text={activeList.length ? 'No items match the selected campaign or channel filters.' : status === 'pending' ? 'Generated campaign drafts appear here and wait for your approval.' : 'Decisions made on campaign drafts will appear here.'} />}
    <div className="approval-grid">
      {filtered.map(a => <article className="panel approval" key={a.id}>
        <div className="approval-meta"><span className="chip on">{a.content.channel || 'any channel'}</span><span>{a.campaign.name}</span><span className={`badge ${a.status}`}>{a.status}</span></div>
        {a.content.title && <h2>{a.content.title}</h2>}
        <p className="approval-body">{a.content.body}</p>
        {a.content.media_urls?.filter(item => item.asset_type === 'generated_poster').map((asset,index)=><img className="approval-preview" key={index} src={resolveAssetUrl(asset.url)} alt="Campaign poster preview" />)}
        {a.content.hashtags?.length > 0 && <p className="tags">{a.content.hashtags.join(' ')}</p>}
        {a.content.scheduled_at && <p className="panel-sub">Scheduled for {new Date(a.content.scheduled_at).toLocaleString()}</p>}
        {a.comment && <div className="approval-review-note"><strong>Reviewer note</strong><p>{a.comment}</p></div>}
        {status === 'pending' && <div className="form-actions">
          <button className="primary-button" disabled={busy === a.id || batchBusy} onClick={() => decide(a, 'approved')}><Check size={16} /> Approve</button>
          <button className="ghost-dark" disabled={busy === a.id || batchBusy} onClick={() => decide(a, 'rejected')}><X size={16} /> Request changes</button>
        </div>}
      </article>)}
    </div>
  </>
}
