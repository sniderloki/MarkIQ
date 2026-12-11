export default function StatCard({ label, value, icon: Icon, foot }) {
  return (
    <article className="stat-card">
      <div className="stat-card-top"><span>{label}</span><Icon size={18} /></div>
      <div className="stat-value">{value ?? '—'}</div>
      <div className="stat-foot">{foot}</div>
    </article>
  )
}
