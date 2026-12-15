import { useMemo, useState } from 'react'
import { BookOpen, FileText, Search, Trash2, UploadCloud } from 'lucide-react'
import PageHeader from '../components/ui/PageHeader'
import EmptyState from '../components/ui/EmptyState'
import Field from '../components/auth/Field'
import { apiRequest } from '../services/api'
import useApi from '../services/useApi'

const size = bytes => bytes < 1024 ? `${bytes} B` : bytes < 1024 * 1024 ? `${(bytes / 1024).toFixed(1)} KB` : `${(bytes / 1024 / 1024).toFixed(1)} MB`

export default function KnowledgeBase() {
  const { data, loading, error, reload } = useApi('/api/knowledge')
  const [query, setQuery] = useState('')
  const [results, setResults] = useState(null)
  const [busy, setBusy] = useState(false)
  const [message, setMessage] = useState('')
  const [problem, setProblem] = useState('')
  const docs = useMemo(() => data || [], [data])

  async function upload(event) {
    const file = event.target.files?.[0]
    if (!file) return
    setBusy(true); setProblem(''); setMessage('')
    const body = new FormData(); body.append('file', file)
    try { await apiRequest('/api/knowledge', { method: 'POST', body }); setMessage(`${file.name} added to brand assets.`); await reload() }
    catch (e) { setProblem(e.message) }
    finally { setBusy(false); event.target.value = '' }
  }

  async function search(event) {
    event.preventDefault(); setProblem(''); setResults(null)
    try { setResults(await apiRequest(`/api/knowledge/search?q=${encodeURIComponent(query.trim())}`)) }
    catch (e) { setProblem(e.message) }
  }

  async function remove(doc) {
    if (!window.confirm(`Delete “${doc.filename}” from brand assets?`)) return
    setBusy(true); setProblem('')
    try { await apiRequest(`/api/knowledge/${doc.id}`, { method: 'DELETE' }); await reload(); setMessage(`${doc.filename} deleted.`) }
    catch (e) { setProblem(e.message) }
    finally { setBusy(false) }
  }

  return <>
    <PageHeader title="Brand guidelines & assets" description="Keep organization reference documents together for keyword based context lookup." action={<label className={`primary-button file-action ${busy ? 'disabled' : ''}`}><UploadCloud size={16} /> Add a document<input type="file" accept=".txt,.md,.csv,.json" onChange={upload} disabled={busy} /></label>} />
    {(problem || error) && <p className="banner" role="alert">{problem || error}</p>}{message && <p className="success-banner" role="status">{message}</p>}
    <section className="knowledge-layout">
      <article className="panel knowledge-intro"><span className="feature-icon"><BookOpen size={22} /></span><p className="eyebrow">Workspace knowledge</p><h2>Give campaigns the right context.</h2><p>Upload text, Markdown, CSV, or JSON files with brand voice, product facts, and audience notes. Files are scoped to this workspace.</p><div className="supported-formats">TXT <span /> MD <span /> CSV <span /> JSON</div></article>
      <article className="panel knowledge-documents"><div className="section-title-row"><div><h2>Your documents</h2><p>{loading ? 'Loading library…' : `${docs.length} ${docs.length === 1 ? 'document' : 'documents'}`}</p></div></div>
        {loading && <div className="loading-panel"><span className="spinner" /> Loading documents…</div>}
        {!loading && error && <p className="panel-sub" role="alert">{error}</p>}
        {!loading && !error && docs.length === 0 && <EmptyState icon={FileText} title="Your library is empty" text="Add a supported text document to give campaign workflows helpful business context." />}
        <div className="document-list">{docs.map(doc => <div className="document-row" key={doc.id}><span className="document-icon"><FileText size={18} /></span><div className="document-copy"><strong>{doc.filename}</strong><small>{size(doc.size || 0)} · Added {new Date(doc.created_at).toLocaleDateString()}</small></div><span className={`badge ${doc.status}`}>{doc.status}</span><button className="icon-button" disabled={busy} aria-label={`Delete ${doc.filename}`} onClick={() => remove(doc)}><Trash2 size={15} /></button></div>)}</div>
      </article>
      <article className="panel knowledge-search"><div><p className="eyebrow">Context lookup</p><h2>Search document text</h2><p className="panel-sub">Find matching lines in ready documents.</p></div><form className="knowledge-search-form" onSubmit={search}><Field id="knowledge-query" label="Search terms" value={query} onChange={event => setQuery(event.target.value)} placeholder="e.g. launch offer, brand voice" /><button className="primary-button" type="submit" disabled={!query.trim()}><Search size={16} /> Search</button></form>
        {results && (results.length ? <div className="knowledge-results">{results.map(result => <section key={result.document_id}><strong>{result.filename}</strong>{result.matches.map((match, index) => <p key={index}>{match}</p>)}</section>)}</div> : <p className="panel-sub">No matching lines found.</p>)}
      </article>
    </section>
  </>
}
