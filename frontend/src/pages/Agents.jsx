import { Link } from 'react-router-dom'
import { ArrowRight, BarChart3, Bot, Megaphone, Search, Sparkles } from 'lucide-react'
import PageHeader from '../components/ui/PageHeader'
import useApi from '../services/useApi'

export default function Agents() {
  const { data, loading, error } = useApi('/api/marketing-intelligence')
  const runs = data?.recent_workflows || []
  const done = runs.filter(run => ['completed','succeeded','success'].includes(run.status)).length
  return <>
    <PageHeader title="Marketing intelligence" description="Research and strategy workflows use your business context. Performance recommendations are based on recorded campaign metrics." />
    {error && <p className="banner" role="alert">{error}</p>}
    {loading && !data && <div className="panel loading-panel"><span className="spinner" /> Loading workflow information…</div>}
    {data && <>
      <section className="intelligence-hero panel"><div className="intelligence-copy"><span className="feature-icon"><Sparkles size={20}/></span><p className="eyebrow">One connected workflow</p><h2>Turn business context into reviewed campaign content.</h2><p>Campaign workflows bring research, strategy, and content drafting together, then send generated drafts through approval.</p><div className="intelligence-actions"><Link className="primary-button" to="/campaigns"><Megaphone size={16}/> Open campaigns</Link><Link className="ghost-dark" to="/analytics"><BarChart3 size={16}/> View performance</Link></div></div><div className="intelligence-flow"><div><Search size={18}/><span>Research</span></div><i/><div><Bot size={18}/><span>Strategy</span></div><i/><div><Sparkles size={18}/><span>Content</span></div><i/><div><ArrowRight size={18}/><span>Review</span></div></div></section>
      <div className="intelligence-grid"><article className="panel intelligence-status"><div className="section-title-row"><div><h2>Generation configuration</h2><p>Current backend language model settings.</p></div><span className={`badge ${data.llm?.configured ? 'completed' : 'pending'}`}>{data.llm?.configured ? 'Ready' : 'Setup required'}</span></div><dl><div><dt>Provider</dt><dd>{data.llm?.provider || 'Not reported'}</dd></div><div><dt>Model</dt><dd>{data.llm?.model || 'Not reported'}</dd></div></dl><p className="field-hint">{data.llm?.configured ? 'Provider credentials are configured on the backend.' : 'Set LLM_API_KEY in the backend environment to enable research and content generation.'}</p></article>
      <article className="panel intelligence-activity"><div className="section-title-row"><div><h2>Recent workflow activity</h2><p>{runs.length} recent executions · {done} completed</p></div></div>{!runs.length && <div className="analytics-empty short">Campaign workflow activity will appear here after a campaign is run.</div>}<div className="workflow-activity-list">{runs.map(run=><div className="workflow-activity-row" key={run.id}><span className="workflow-activity-icon"><Bot size={16}/></span><div><strong>{run.step}</strong><small>Campaign #{run.campaign_id} · {run.created_at ? new Date(run.created_at).toLocaleString() : 'Date unavailable'}</small>{run.error && <small className="run-error">{run.error}</small>}</div><span className={`badge ${run.status}`}>{run.status}</span></div>)}</div></article></div>
    </>}
  </>
}
