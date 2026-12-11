export default function EmptyState({ icon: Icon, title, text, action }) {
  return (
    <div className="panel empty-state">
      <div className="empty-icon"><Icon size={22} /></div>
      <h2>{title}</h2><p>{text}</p>{action}
    </div>
  )
}
