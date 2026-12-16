import { useMemo, useState } from 'react'
import { Link } from 'react-router-dom'
import CustomSelect from '../ui/CustomSelect'
import {
  ArrowRight, ArrowUpRight, BarChart3, Check, CheckCircle2, Image, Layers,
  Lightbulb, Megaphone, Plus, Send, ShieldCheck, Sparkles, Target, Video, Zap,
} from 'lucide-react'

export function KPIStatCard({ label, value, icon: Icon, note, tone = 'orange' }) {
  return <article className="dashboard-kpi panel">
    <span className={`kpi-icon ${tone}`}><Icon size={22} strokeWidth={2} /></span>
    <div className="kpi-copy"><span>{label}</span><strong>{value ?? '—'}</strong><small>{note}</small></div>
  </article>
}

export function CompactStatusBar({ activeCampaigns, pendingApprovals, loading, error }) {
  return <section className="panel dashboard-status-bar" aria-label="Workspace overview">
    <div className="status-bar-metrics">
      <span className="status-bar-item"><Megaphone size={16} /> Active campaigns: <strong>{loading ? '…' : activeCampaigns ?? 0}</strong></span>
      <span className="status-bar-item"><CheckCircle2 size={16} /> Pending approvals: <strong>{loading ? '…' : pendingApprovals ?? 0}</strong></span>
    </div>
    <div className="status-bar-note">
      <span>{error ? 'Metrics unavailable while offline.' : 'KPI cards expand automatically once campaign metrics are logged.'}</span>
      <Link className="text-link" to="/analytics">Log metrics <ArrowRight size={13} /></Link>
    </div>
  </section>
}

const stages = [
  { key: 'research', label: 'Research', note: 'Market & audience insights', icon: BarChart3, href: '/agents' },
  { key: 'strategy', label: 'Strategy', note: 'Marketing plan & approach', icon: Target, href: '/campaigns' },
  { key: 'content', label: 'Content', note: 'Captions and visual assets', icon: Image, href: '/campaigns' },
  { key: 'approval', label: 'Approval', note: 'Review & approve drafts', icon: ShieldCheck, href: '/approvals' },
  { key: 'publish', label: 'Publish', note: 'Calendar & scheduling', icon: Send, href: '/calendar' },
]

function workflowState(key, workflow) {
  if (!workflow) return 'waiting'
  const runStatus = workflow.run_status
  const step = workflow.current_step
  const content = workflow.content_statuses || {}
  if (runStatus === 'failed' && ['research', 'strategy', 'content'].includes(key)) return 'failed'
  if (runStatus === 'running') {
    const stepOrder = { context: 0, research: 0, strategy: 1, content: 2, approval_pending: 3 }
    const index = stepOrder[step]
    const stageIndex = { research: 0, strategy: 1, content: 2, approval: 3 }[key]
    if (index != null && stageIndex < index) return 'complete'
    if (stageIndex === index) return 'active'
  }
  if (key === 'research') {
    if (workflow.campaign_status === 'completed' || workflow.campaign_status === 'pending_approval' || workflow.campaign_status === 'approved' || workflow.content_count) return 'complete'
  }
  if (key === 'strategy') {
    if (workflow.campaign_status === 'pending_approval' || workflow.campaign_status === 'approved' || workflow.content_count) return 'complete'
  }
  if (key === 'content') {
    if (workflow.content_count) return 'complete'
  }
  if (key === 'approval') {
    if (workflow.pending_approvals) return 'active'
    if (Number(content.approved || 0) > 0) return 'complete'
    if (Number(content.changes_requested || 0) > 0) return 'failed'
  }
  if (key === 'publish') {
    if (workflow.published_content) return 'complete'
    if (workflow.scheduled_content) return 'active'
    return 'waiting'
  }
  return 'waiting'
}

export function CampaignWorkflow({ workflow, campaign, loading, error }) {
  return <section className="panel workflow-panel">
    <div className="section-title-row"><div><div className="section-title"><Zap size={21} /><h2>Your campaign workflow</h2></div>
      <p>Connected 5-stage pipeline from research to scheduled publishing.</p></div>
        {(campaign || workflow) && <span className="workflow-campaign">{campaign?.name || `Campaign #${workflow.campaign_id}`}</span>}
    </div>
    {error && <p className="muted-line" role="alert">Workflow status is unavailable: {error}</p>}
    {!loading && !error && !workflow && <p className="muted-line">No campaign workflow has been recorded yet. Select any stage to explore.</p>}
    {workflow?.error && <p className="muted-line" role="status">Latest workflow error: {workflow.error}</p>}
    <div className="workflow-stepper" role="list" aria-label="Campaign workflow stages">
      {stages.map((stage, index) => {
        const state = workflowState(stage.key, workflow)
        const Icon = stage.icon
        const statusLabel = loading ? 'Loading' : error ? 'Unavailable' : state === 'active' ? 'In progress' : state === 'complete' ? 'Complete' : state === 'failed' ? 'Needs attention' : 'Upcoming'
        return <Link className={`workflow-node ${state}`} to={stage.href} key={stage.key} role="listitem" aria-label={`${stage.label}: ${statusLabel}`}>
          <span className="workflow-node-dot">{state === 'complete' ? <Check size={15} /> : index + 1}</span>
          <strong><Icon size={13} style={{ verticalAlign: '-2px', marginRight: 4 }} />{stage.label}</strong>
          <small>{stage.note}</small>
          <span className={`workflow-state ${state}`}>{statusLabel}</span>
        </Link>
      })}
    </div>
  </section>
}

export function CampaignPromo({ hasProfile, hasCampaigns, hasApproved }) {
  const steps = [
    { label: 'Complete business profile', done: hasProfile, to: '/business' },
    { label: 'Create first campaign', done: hasCampaigns, to: '/campaigns?create=1' },
    { label: 'Review & approve drafts', done: hasApproved, to: '/approvals' },
  ]
  const allDone = steps.every(s => s.done)

  return <article className="campaign-promo onboarding-card">
    <span className="promo-glow" />
    <div>
      <h2>{allDone ? 'Ready for your next campaign' : 'Workspace setup checklist'}</h2>
      <p>{allDone ? 'Turn a clear brief into a strategy and drafts ready for review.' : 'Complete these three steps to launch your marketing workflow.'}</p>
      {!allDone && (
        <div className="onboarding-steps">
          {steps.map((step, i) => (
            <Link key={step.label} to={step.to} className={`onboarding-step ${step.done ? 'done' : ''}`}>
              <span className="onboarding-step-num">{step.done ? <Check size={12} /> : i + 1}</span>
              <span>{step.label}</span>
            </Link>
          ))}
        </div>
      )}
    </div>
    <Link to="/campaigns?create=1" className="promo-button">
      <span style={{ display: 'inline-flex', alignItems: 'center', gap: 6 }}><Plus size={15} /> New campaign</span>
      <ArrowRight size={16} />
    </Link>
  </article>
}

export function AIAssistant({ campaign, hasProfile, campaignCount = 0 }) {
  const actions = [
    { label: 'Suggest a campaign strategy', note: 'Research & positioning brief', icon: Lightbulb, to: campaign ? `/campaigns?campaign=${campaign.id}` : '/campaigns?create=1' },
    { label: 'Generate campaign content', note: 'Captions, copy & variations', icon: Sparkles, to: campaign ? `/campaigns?campaign=${campaign.id}&action=content` : '/campaigns?create=1' },
    { label: 'Create poster for a campaign', note: 'Branded visual composition', icon: Image, to: campaign ? `/campaigns?campaign=${campaign.id}&action=poster` : '/campaigns?create=1' },
    { label: 'Analyze campaign performance', note: 'KPI trends & rules-based tips', icon: BarChart3, to: '/analytics' },
    { label: 'Generate a reel script', note: 'Video scripting (coming soon)', icon: Video, disabled: true, reason: 'Reel script generation is not available yet.' },
  ]
  return <section className="panel assistant-panel">
    <div>
      <div className="section-title"><h2>MarkIQ AI assistant</h2><Sparkles size={20} /></div>
      <p>Jump straight into strategy, content creation, poster design, or performance analysis.</p>
      <div className="assistant-actions">{actions.map(({ label, note, icon: Icon, to, disabled, reason }) => disabled
        ? <button className="assistant-action unavailable" key={label} disabled title={reason}><Icon size={18} /><span className="assistant-action-copy"><strong>{label}</strong><small>{note}</small></span><span className="assistant-tag">Unavailable</span></button>
        : <Link className="assistant-action" key={label} to={to}><Icon size={18} /><span className="assistant-action-copy"><strong>{label}</strong><small>{note}</small></span><ArrowRight size={15} /></Link>)}</div>
    </div>

    <div className="assistant-context">
      <div className="assistant-context-row">
        <span>Active campaign focus</span>
        <strong>{campaign ? campaign.name : `${campaignCount} campaigns created`}</strong>
      </div>
      <div className="assistant-context-row">
        <span>Brand context</span>
        <strong>{hasProfile ? 'Business profile connected' : 'Profile setup pending'}</strong>
      </div>
      <div className="assistant-context-links">
        <Link to="/business/guidelines">Brand guidelines &amp; assets <ArrowRight size={13} /></Link>
        <Link to="/agents">Workflow status <ArrowRight size={13} /></Link>
      </div>
    </div>
  </section>
}

const metricNames = { impressions: 'Impressions', clicks: 'Clicks', engagements: 'Engagements', conversions: 'Conversions' }

export function CampaignPerformanceChart({ rows = [], loading, error }) {
  const [period, setPeriod] = useState(30)
  const [metric, setMetric] = useState('impressions')
  const points = useMemo(() => {
    const since = new Date(); since.setDate(since.getDate() - period + 1); since.setHours(0, 0, 0, 0)
    const grouped = new Map()
    for (const row of rows) {
      if (!row.metric_date) continue
      const date = new Date(`${row.metric_date}T00:00:00`)
      if (date < since) continue
      grouped.set(row.metric_date, (grouped.get(row.metric_date) || 0) + Number(row[metric] || 0))
    }
    return [...grouped].sort(([a], [b]) => a.localeCompare(b)).map(([date, value]) => ({ date, value }))
  }, [rows, period, metric])
  const max = Math.max(...points.map(point => point.value), 0)
  const width = 640, height = 238, left = 52, right = 12, top = 14, bottom = 36
  const plotWidth = width - left - right, plotHeight = height - top - bottom
  const coords = points.map((point, index) => ({ ...point, x: left + (points.length < 2 ? plotWidth / 2 : index * plotWidth / (points.length - 1)), y: top + plotHeight - (max ? point.value / max * plotHeight : 0) }))
  const line = coords.map((point, index) => `${index ? 'L' : 'M'} ${point.x} ${point.y}`).join(' ')
  const area = coords.length ? `${line} L ${coords.at(-1).x} ${top + plotHeight} L ${coords[0].x} ${top + plotHeight} Z` : ''
  const axisMax = max ? Math.ceil(max / 4 / (10 ** Math.max(0, Math.floor(Math.log10(max)) - 1))) * (10 ** Math.max(0, Math.floor(Math.log10(max)) - 1)) * 4 : 0
  const axisStep = axisMax / 4
  return <section className="panel performance-panel">
    <div className="section-title-row"><div className="section-title"><BarChart3 size={21} /><h2>Campaign performance</h2></div>
      <div className="chart-controls">
        <CustomSelect
          ariaLabel="Metric"
          value={metric}
          onChange={setMetric}
          options={Object.entries(metricNames).map(([key, label]) => ({ value: key, label }))}
        />
        <CustomSelect
          ariaLabel="Date range"
          value={period}
          onChange={val => setPeriod(Number(val))}
          options={[
            { value: 7, label: 'Last 7 days' },
            { value: 30, label: 'Last 30 days' },
            { value: 90, label: 'Last 90 days' },
          ]}
        />
      </div>
    </div>
    {loading ? <div className="chart-empty">Loading campaign metrics…</div> : error ? <div className="chart-empty"><BarChart3 size={26} /><strong>Performance data unavailable</strong><span>Reconnect to the MarkIQ server to load metrics.</span></div> : !coords.length ? <div className="chart-empty"><BarChart3 size={26} /><strong>No performance data yet</strong><span>Add campaign metrics to see this chart.</span></div> :
      <svg className="performance-chart" viewBox={`0 0 ${width} ${height}`} role="img" aria-label={`${metricNames[metric]} over the last ${period} days`}>
        <defs><linearGradient id="chartFill" x1="0" x2="0" y1="0" y2="1"><stop offset="0%" stopColor="#ff7548" stopOpacity=".48" /><stop offset="100%" stopColor="#ff7548" stopOpacity=".015" /></linearGradient></defs>
        {[0, 1, 2, 3, 4].map(tick => { const y = top + plotHeight - tick * plotHeight / 4; const val = axisStep * tick; return <g key={tick}><line x1={left} y1={y} x2={width - right} y2={y} className="chart-grid" /><text x={left - 8} y={y + 4} textAnchor="end" className="chart-label">{formatCompact(val)}</text></g> })}
        <path d={area} fill="url(#chartFill)" /><path d={line} className="chart-line" />
        {coords.map(point => <circle key={point.date} cx={point.x} cy={point.y} r="3.5" className="chart-dot"><title>{point.date}: {point.value.toLocaleString()} {metricNames[metric].toLowerCase()}</title></circle>)}
        {coords.filter((_, i) => i === 0 || i === coords.length - 1 || i === Math.floor((coords.length - 1) / 2)).map(point => <text key={`${point.date}-label`} x={point.x} y={height - 9} textAnchor="middle" className="chart-label">{new Date(`${point.date}T00:00:00`).toLocaleDateString(undefined, { month: 'short', day: 'numeric' })}</text>)}
      </svg>}
  </section>
}

export function RecentCampaigns({ campaigns = [], loading, error }) {
  return <section className="panel recent-panel">
    <div className="section-title-row"><div className="section-title"><LayersIcon /><h2>Recent campaigns</h2></div><Link className="text-link" to="/campaigns">View all <ArrowRight size={14} /></Link></div>
    {loading ? <p className="muted-line">Loading campaigns…</p> : error ? <p className="muted-line">Campaign data is unavailable while the server is offline.</p> : !campaigns.length ? <p className="muted-line">Your campaigns will appear here when you create one.</p> :
      <div className="recent-list">{campaigns.slice(0, 4).map(campaign => <Link className="recent-campaign" to={`/campaigns?campaign=${campaign.id}`} key={campaign.id}>
        <span className="campaign-thumb"><Megaphone size={20} /></span><span className="recent-copy"><strong>{campaign.name}</strong><small>{campaign.channels?.length ? campaign.channels.join(' · ') : 'No channels selected'}</small></span>
        <span className={`status-badge ${campaign.status}`}>{campaign.status.replaceAll('_', ' ')}</span>
      </Link>)}</div>}
  </section>
}

function LayersIcon() { return <Layers size={21} className="orange-icon" /> }

export function OptimizationInsight({ recommendations = [], loading, error }) {
  const recommendation = recommendations[0]
  return <section className="panel insight-panel">
    <div className="insight-icon"><Target size={24} /></div>
    <div className="insight-heading"><strong>Optimization insight</strong><small>Rules-based insights from recorded results</small></div>
    <div className="insight-copy">{loading ? 'Checking available campaign metrics…' : error ? 'Optimization insights are unavailable until campaign data can be loaded.' : recommendation
      ? <><strong>{recommendation.title}</strong><span>{recommendation.description}</span></>
      : <span>Campaign insights will appear once sufficient performance data is available.</span>}</div>
    <Link className="insight-button" to="/analytics"><ArrowUpRight size={17} /> View insights</Link>
  </section>
}

export function Greeting({ name }) {
  const hour = new Date().getHours()
  const greeting = hour < 12 ? 'Good morning' : hour < 17 ? 'Good afternoon' : 'Good evening'
  return <div className="dashboard-greeting"><div><h1>{greeting}{name ? <>, <em>{name}!</em></> : '!'}</h1>
    <p>Plan smarter campaigns, create high-performing content, and grow your brand with AI.</p></div>
    </div>
}

export function DashboardLoading({ text }) { return <div className="dashboard-loading"><span className="spinner" />{text}</div> }

function formatCompact(value) {
  return Intl.NumberFormat(undefined, { notation: value >= 10000 ? 'compact' : 'standard', maximumFractionDigits: 1 }).format(value)
}

export function EngagementNote({ rate }) {
  if (rate == null) return 'Add campaign metrics to see performance'
  return `${(rate * 100).toFixed(2)}% recorded engagement rate`
}
