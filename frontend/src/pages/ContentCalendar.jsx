import { useMemo, useState } from 'react'
import { CalendarDays, ChevronLeft, ChevronRight, Clock3 } from 'lucide-react'
import PageHeader from '../components/ui/PageHeader'
import useApi from '../services/useApi'

const pad = value => String(value).padStart(2, '0')
const monthKey = date => `${date.getFullYear()}-${pad(date.getMonth() + 1)}`

export default function ContentCalendar() {
  const [month, setMonth] = useState(() => new Date())
  const start = new Date(month.getFullYear(), month.getMonth(), 1)
  const end = new Date(month.getFullYear(), month.getMonth() + 1, 0, 23, 59, 59)
  const params = new URLSearchParams({ start: start.toISOString(), end: end.toISOString() })
  const { data, loading, error } = useApi(`/api/calendar?${params}`)
  const items = data || []
  const days = useMemo(() => {
    const first = new Date(month.getFullYear(), month.getMonth(), 1)
    const offset = (first.getDay() + 6) % 7
    const count = new Date(month.getFullYear(), month.getMonth() + 1, 0).getDate()
    return Array.from({ length: Math.ceil((offset + count) / 7) * 7 }, (_, index) => {
      const date = new Date(month.getFullYear(), month.getMonth(), index - offset + 1)
      return { date, inMonth: date.getMonth() === month.getMonth() }
    })
  }, [monthKey(month)])
  const byDay = useMemo(() => items.reduce((map, item) => {
    const key = new Date(item.scheduled_at).toLocaleDateString()
    map[key] ||= []
    map[key].push(item)
    return map
  }, {}), [items])
  const move = amount => setMonth(new Date(month.getFullYear(), month.getMonth() + amount, 1))

  return <>
    <PageHeader title="Content calendar" description="Approved, scheduled and published content by date and channel." action={<div className="calendar-controls"><button className="icon-button" onClick={() => move(-1)} aria-label="Previous month"><ChevronLeft size={17} /></button><strong>{month.toLocaleDateString(undefined, { month: 'long', year: 'numeric' })}</strong><button className="icon-button" onClick={() => move(1)} aria-label="Next month"><ChevronRight size={17} /></button><button className="ghost-dark" onClick={() => setMonth(new Date())}>Today</button></div>} />
    {error && <p className="banner" role="alert">{error}</p>}
    {loading && <div className="panel loading-panel"><span className="spinner" /> Loading scheduled content…</div>}
    {!loading && !error && <section className="calendar-panel panel">
      {!items.length && <div className="calendar-empty-note"><CalendarDays size={15}/><span>Nothing scheduled this month. Approved content appears here when it has a scheduled date.</span></div>}
      <div className="calendar-weekdays">{['Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat', 'Sun'].map(day => <span key={day}>{day}</span>)}</div>
      <div className="calendar-grid">{days.map(({ date, inMonth }) => {
        const events = byDay[date.toLocaleDateString()] || []
        return <div key={date.toISOString()} className={`calendar-day ${inMonth ? '' : 'outside'} ${date.toDateString() === new Date().toDateString() ? 'today' : ''}`}>
          <span className="calendar-date">{date.getDate()}</span>
          <div className="calendar-events">{events.slice(0, 3).map(item => <article className="calendar-event" key={item.id} title={`${item.title || 'Untitled'} · ${item.campaign}`}><strong>{item.title || 'Untitled content'}</strong><small><Clock3 size={11} /> {new Date(item.scheduled_at).toLocaleTimeString([], { hour: 'numeric', minute: '2-digit' })} · {item.channel || item.status}</small></article>)}{events.length > 3 && <small className="calendar-more">+{events.length - 3} more</small>}</div>
        </div>
      })}</div>
    </section>}
  </>
}
