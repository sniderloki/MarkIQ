import { Link } from 'react-router-dom'
import { Bot, Eye, Megaphone, MousePointerClick, Plus } from 'lucide-react'
import PageHeader from '../components/ui/PageHeader'
import StatCard from '../components/ui/StatCard'
import EmptyState from '../components/ui/EmptyState'
import useApi from '../services/useApi'

export const agents = [
  { name: 'Research Agent', task: 'Studies your audience, market and competitors', file: 'research_agent.py' },
  { name: 'Strategy Agent', task: 'Turns research into goals, channels and a plan', file: 'strategy_agent.py' },
  { name: 'Content Agent', task: 'Drafts posts, ads and messaging for your review', file: 'content_agent.py' },
  { name: 'Optimization Agent', task: 'Reads results and recommends improvements', file: 'optimization_agent.py' },
]

export default function Dashboard() {
  const { data: d } = useApi('/api/dashboard')
  const noData = 'Add campaign metrics to see this'
  return (
    <>
      <PageHeader title="Dashboard" description="Plan campaigns, coordinate your AI agents and see how they perform."
        action={<Link to="/campaigns" className="primary-button" style={{ textDecoration: 'none' }}><Plus size={16} /> New campaign</Link>} />

      <section className="hero">
        <div>
          <h2>Every campaign runs through four agents, in order.</h2>
          <p>Research feeds strategy, strategy shapes content, and results feed back into optimization. You approve before anything goes live.</p>
          <Link to="/agents" className="ghost-button" style={{ textDecoration: 'none' }}><Bot size={16} /> View agents</Link>
        </div>
        <div className="pipeline" aria-label="Agent workflow">
          {agents.map((a, i) => <Link to="/agents" className="stage" key={a.name}><small>Step {i + 1}</small><strong>{a.name.replace(' Agent', '')}</strong></Link>)}
        </div>
      </section>

      <div className="section-heading"><h2>Workspace snapshot</h2></div>
      <section className="stats-grid">
        <StatCard label="Active campaigns" value={d?.active_campaigns} icon={Megaphone} foot={d ? `${d.pending_approvals} waiting for approval` : ''} />
        <StatCard label="Impressions" value={d?.impressions?.toLocaleString()} icon={Eye} foot={d?.impressions == null ? noData : 'All campaigns'} />
        <StatCard label="Clicks" value={d?.clicks?.toLocaleString()} icon={MousePointerClick} foot={d?.clicks == null ? noData : 'All campaigns'} />
        <StatCard label="Agent runs" value={d?.agent_runs} icon={Bot} foot="Research, strategy, content, optimization" />
      </section>

      <section className="dashboard-lower">
        <article className="panel">
          <h2>Your AI agents</h2><p className="panel-sub">Coordinated by the MarkIQ orchestrator</p>
          {agents.map((a, i) => <div className="agent-row" key={a.name}><div className="agent-step">{i + 1}</div><div className="agent-info"><strong>{a.name}</strong><span>{a.task}</span></div><span className="state">Ready</span></div>)}
        </article>
        {d?.recent_runs?.length ? <article className="panel"><h2>Recent agent runs</h2><p className="panel-sub">Latest first</p>
          {d.recent_runs.map(r => <div className="agent-row" key={r.id}><div className="agent-info"><strong style={{ textTransform: 'capitalize' }}>{r.agent} agent</strong><span>Campaign #{r.campaign_id} · {new Date(r.created_at).toLocaleString()}</span></div><span className={`badge ${r.status}`}>{r.status}</span></div>)}
        </article> : <EmptyState icon={Bot} title="No activity yet" text="Agent runs and campaign events will show up here once you start a campaign." />}
      </section>
    </>
  )
}
