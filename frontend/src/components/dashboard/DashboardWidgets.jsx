import { useMemo, useState } from 'react'
import { Link } from 'react-router-dom'
import {
  ArrowRight, ArrowUpRight, BarChart3, Check, Image, Layers,
  Lightbulb, Megaphone, Send, ShieldCheck, Sparkles, Target, Video, Zap,
} from 'lucide-react'

export function KPIStatCard({ label, value, icon: Icon, note, tone = 'orange' }) {
  return <article className="dashboard-kpi panel">
    <span className={`kpi-icon ${tone}`}><Icon size={22} strokeWidth={2} /></span>
    <div className="kpi-copy"><span>{label}</span><strong>{value ?? '—'}</strong><small>{note}</small></div>
  </article>
}

const stages = [
  { key: 'research', label: 'Research', note: 'Market & audience insights', icon: BarChart3, href: '/agents' },
  { key: 'strategy', label: 'Strategy', note: 'Marketing plan & content approach', icon: Target, href: '/campaigns' },
  { key: 'content', label: 'Content', note: 'Captions and visual assets', icon: Image, href: '/campaigns' },
  { key: 'approval', label: 'Approval', note: 'Review & approve content', icon: ShieldCheck, href: '/approvals' },
  { key: 'publish', label: 'Publish', note: 'Publishing is not enabled', icon: Send, href: null },
]

function workflowState(key, workflow) {
  if (!workflow) return key === 'publish' ? 'unavailable' : 'waiting'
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
    return 'unavailable'
  }
  return 'waiting'
}

export function CampaignWorkflow({ workflow, campaign, loading, error }) {
  return <section className="panel workflow-panel">
    <div className="section-title-row"><div><div className="section-title"><Zap size={21} /><h2>Your Campaign Workflow</h2></div>
      <p>Go from a campaign idea to reviewed content in a streamlined flow.</p></div>
        {(campaign || workflow) && <span className="workflow-campaign">{campaign?.name || `Campaign #${workflow.campaign_id}`}</span>}
    </div>
    {error && <p className="muted-line" role="alert">Workflow status is unavailable: {error}</p>}
    {!loading && !error && !workflow && <p className="muted-line">No campaign workflow has been recorded yet.</p>}
    {workflow?.error && <p className="muted-line" role="status">Latest workflow error: {workflow.error}</p>}
    <div className="workflow-steps">
      {stages.map((stage, index) => {
        const state = workflowState(stage.key, workflow)
        const Icon = stage.icon
        const content = <><span className={`workflow-number ${state}`}>{state === 'complete' ? <Check size={15} /> : index + 1}</span>
          <span className={`workflow-icon ${state}`}><Icon size={24} /></span><strong>{stage.label}</strong><small>{stage.note}</small>
          <span className={`workflow-state ${state}`}>{loading ? 'Loading' : error ? 'Unavailable' : state === 'unavailable' ? 'Unavailable' : state === 'active' ? 'In progress' : state === 'complete' ? 'Complete' : state === 'failed' ? 'Needs attention' : 'Upcoming'}</span></>
        return <div className="workflow-step-wrap" key={stage.key}>
          {stage.href ? <Link className={`workflow-step ${state}`} to={stage.href} aria-label={`${stage.label}: ${state}`}>{content}</Link>
            : <div className={`workflow-step ${state}`} aria-label={`${stage.label}: publishing unavailable`}>{content}</div>}
          {index < stages.length - 1 && <ArrowRight className="workflow-connector" size={18} aria-hidden="true" />}
        </div>
      })}
    </div>
  </section>
}

export function CampaignPromo() {
  return <article className="campaign-promo">
    <span className="promo-glow" /><Sparkles className="promo-sparkle" size={20} />
    <div className="promo-mark"><Megaphone size={26} /></div>
    <h2>Generate marketing content for your next campaign</h2>
    <p>Turn a clear brief into a strategy and drafts ready for review.</p>
    <Link to="/campaigns" className="promo-button"><span>＋ Create Campaign</span><ArrowRight size={17} /></Link>
  </article>
}

export function AIAssistant({ campaign }) {
  const actions = [
    { label: 'Suggest a campaign strategy', icon: Lightbulb, to: campaign ? `/campaigns?campaign=${campaign.id}` : '/campaigns' },
    { label: 'Create poster for a campaign', icon: Image, to: campaign ? `/campaigns?campaign=${campaign.id}&action=poster` : '/campaigns' },
    { label: 'Generate a reel script', icon: Video, disabled: true, reason: 'Reel script generation is not available yet.' },
    { label: 'Analyze campaign performance', icon: BarChart3, to: '/analytics' },
  ]
  return <section className="panel assistant-panel">
    <div className="section-title"><h2>MarkIQ AI Assistant</h2><Sparkles size={19} /></div>
    <p>Get strategy ideas, content suggestions and optimization tips for your business.</p>
    <div className="assistant-actions">{actions.map(({ label, icon: Icon, to, disabled, reason }) => disabled
      ? <button className="assistant-action unavailable" key={label} disabled title={reason}><Icon size={16} /><span>{label}</span><small>Unavailable</small></button>
      : <Link className="assistant-action" key={label} to={to}><Icon size={16} /><span>{label}</span><ArrowRight size={14} /></Link>)}</div>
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
    <div className="section-title-row"><div className="section-title"><BarChart3 size={21} /><h2>Campaign Performance</h2></div>
      <div className="chart-controls"><select aria-label="Metric" value={metric} onChange={event => setMetric(event.target.value)}>{Object.entries(metricNames).map(([key, label]) => <option key={key} value={key}>{label}</option>)}</select>
        <select aria-label="Date range" value={period} onChange={event => setPeriod(Number(event.target.value))}><option value={7}>Last 7 days</option><option value={30}>Last 30 days</option><option value={90}>Last 90 days</option></select></div>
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
    <div className="section-title-row"><div className="section-title"><LayersIcon /><h2>Recent Campaigns</h2></div><Link className="text-link" to="/campaigns">View all <ArrowRight size={14} /></Link></div>
    {loading ? <p className="muted-line">Loading campaigns…</p> : error ? <p className="muted-line">Campaign data is unavailable while the server is offline.</p> : !campaigns.length ? <p className="muted-line">Your campaigns will appear here when you create one.</p> :
      <div className="recent-list">{campaigns.slice(0, 4).map(campaign => <Link className="recent-campaign" to="/campaigns" key={campaign.id}>
        <span className="campaign-thumb"><Megaphone size={20} /></span><span className="recent-copy"><strong>{campaign.name}</strong><small>{campaign.channels?.length ? campaign.channels.join(' · ') : 'No channels selected'}</small></span>
        <span className={`status-badge ${campaign.status}`}>{campaign.status.replaceAll('_', ' ')}</span>
      </Link>)}</div>}
  </section>
}

function LayersIcon() { return <Layers size={21} className="orange-icon" /> }

export function QuickActions({ campaign }) {
  const actions = [
    { label: 'New Campaign', icon: Megaphone, to: '/campaigns?create=1', featured: true },
    { label: 'Generate Content', icon: Sparkles, to: campaign ? `/campaigns?campaign=${campaign.id}&action=content` : '/campaigns?create=1' },
    { label: 'Create Poster', icon: Image, to: campaign ? `/campaigns?campaign=${campaign.id}&action=poster` : '/campaigns?create=1' },
    { label: 'Create Reel / Video', icon: Video, disabled: true },
  ]
  return <section className="panel quick-actions-panel"><div className="section-title"><Zap size={21} /><h2>Quick Actions</h2></div>
    <div className="quick-actions-grid">{actions.map(({ label, icon: Icon, to, featured, disabled }) => disabled
      ? <button className="quick-action unavailable" key={label} disabled title="Reel and video rendering is not available yet."><Icon size={24} /><span>{label}</span></button>
      : <Link className={`quick-action ${featured ? 'featured' : ''}`} to={to} key={label}><Icon size={24} /><span>{label}</span></Link>)}</div>
  </section>
}

export function OptimizationInsight({ recommendations = [], loading, error }) {
  const recommendation = recommendations[0]
  return <section className="panel insight-panel">
    <div className="insight-icon"><Target size={24} /></div>
    <div className="insight-heading"><strong>Optimization Insight</strong><small>Rules based on recorded campaign results</small></div>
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
    <span className="greeting-wave" aria-hidden="true">✦</span></div>
}

export function DashboardLoading({ text }) { return <div className="dashboard-loading"><span className="spinner" />{text}</div> }

function formatCompact(value) {
  return Intl.NumberFormat(undefined, { notation: value >= 10000 ? 'compact' : 'standard', maximumFractionDigits: 1 }).format(value)
}

export function EngagementNote({ rate }) {
  if (rate == null) return 'Add campaign metrics to see performance'
  return `${(rate * 100).toFixed(2)}% recorded engagement rate`
}
