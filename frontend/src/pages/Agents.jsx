import PageHeader from '../components/ui/PageHeader'
import { agents } from './Dashboard'

export default function Agents() {
  return <>
    <PageHeader title="AI agents" description="Four specialised agents, run in sequence by the workflow orchestrator." />
    <div className="agent-cards">
      {agents.map((a, i) => <article className="panel agent-card" key={a.name}>
        <div className="agent-step">{i + 1}</div><h2>{a.name}</h2><p>{a.task}.</p><code>{a.file}</code>
      </article>)}
    </div>
    <p className="note">The orchestrator coordinates these agents; it isn't a fifth agent.</p>
  </>
}
