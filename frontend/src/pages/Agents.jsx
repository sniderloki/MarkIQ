import { Link } from 'react-router-dom'
import { BarChart3, Bot, Image, Megaphone, Search, Send, ShieldCheck, Sparkles, Target } from 'lucide-react'
import PageHeader from '../components/ui/PageHeader'
import useApi from '../services/useApi'

const PIPELINE_STAGES = [
  { label: 'Research', icon: Search },
  { label: 'Strategy', icon: Target },
  { label: 'Content', icon: Image },
  { label: 'Approval', icon: ShieldCheck },
  { label: 'Publish', icon: Send },
]

export default function Agents() {
  const { data, loading, error } = useApi('/api/marketing-intelligence')
  const runs = data?.recent_workflows || []
  const done = runs.filter(run => ['completed', 'succeeded', 'success'].includes(run.status)).length
  const active = runs.filter(run => ['running', 'queued'].includes(run.status)).length
  const failed = runs.filter(run => run.status === 'failed').length

  return <>
    <PageHeader
      title="Workflow status"
      description="Monitor your 5-stage campaign workflow from research through approval and scheduled publishing."
    />
    {error && <p className="banner" role="alert">{error}</p>}
    {loading && !data && <div className="panel loading-panel"><span className="spinner" /> Loading workflow information…</div>}
    {data && <>
      <section className="intelligence-hero panel">
        <div className="intelligence-copy">
          <span className="feature-icon"><Sparkles size={20} /></span>
          <p className="eyebrow">Connected 5-stage pipeline</p>
          <h2>Turn business context into reviewed campaign content.</h2>
          <p>Campaign workflows bring research, strategy, and content drafting together, then route drafts through approval before scheduling.</p>
          <div className="intelligence-actions">
            <Link className="primary-button" to="/campaigns"><Megaphone size={16} /> Open campaigns</Link>
            <Link className="ghost-dark" to="/analytics"><BarChart3 size={16} /> View performance</Link>
          </div>
        </div>
        <div className="intelligence-flow" aria-label="5-stage campaign workflow">
          {PIPELINE_STAGES.map((stage, index) => {
            const Icon = stage.icon
            return (
              <span key={stage.label} style={{ display: 'contents' }}>
                {index > 0 && <i aria-hidden="true" />}
                <div><Icon size={18} /><span>{stage.label}</span></div>
              </span>
            )
          })}
        </div>
      </section>

      <div className="intelligence-grid">
        <article className="panel intelligence-status">
          <div className="section-title-row">
            <div>
              <h2>Pipeline readiness</h2>
              <p>Summary of campaign automation status.</p>
            </div>
            <span className={`badge ${data.llm?.configured ? 'completed' : 'pending'}`}>
              {data.llm?.configured ? 'Ready' : 'Setup required'}
            </span>
          </div>
          <dl>
            <div><dt>AI generation engine</dt><dd>{data.llm?.configured ? 'Connected' : 'Configuration needed'}</dd></div>
            <div><dt>Completed runs</dt><dd>{done}</dd></div>
            <div><dt>In progress</dt><dd>{active}</dd></div>
            <div><dt>Needs attention</dt><dd>{failed}</dd></div>
          </dl>
          <p className="field-hint">
            {data.llm?.configured
              ? 'Research, strategy, and drafting services are ready. Manage workspace configuration in Settings.'
              : 'Workspace AI engine credentials are not configured yet. Check Settings for status.'}{' '}
            <Link to="/settings" style={{ color: '#ff9a72' }}>Open Settings</Link>
          </p>
        </article>

        <article className="panel intelligence-activity">
          <div className="section-title-row">
            <div>
              <h2>Recent workflow activity</h2>
              <p>{runs.length} recent executions · {done} completed</p>
            </div>
          </div>
          {!runs.length && <div className="analytics-empty short">Campaign workflow activity will appear here after a campaign is run.</div>}
          <div className="workflow-activity-list">
            {runs.map(run => (
              <div className="workflow-activity-row" key={run.id}>
                <span className="workflow-activity-icon"><Bot size={16} /></span>
                <div>
                  <strong>{run.step}</strong>
                  <small>Campaign #{run.campaign_id} · {run.created_at ? new Date(run.created_at).toLocaleString() : 'Date unavailable'}</small>
                  {run.error && <small className="run-error">{run.error}</small>}
                </div>
                <span className={`badge ${run.status}`}>{run.status}</span>
              </div>
            ))}
          </div>
        </article>
      </div>
    </>}
  </>
}
