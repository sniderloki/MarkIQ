import { useMemo, useState } from 'react'
import { Link } from 'react-router-dom'
import { CalendarDays, ChevronLeft, ChevronRight, Clock3, Plus } from 'lucide-react'
import PageHeader from '../components/ui/PageHeader'
import CustomSelect from '../components/ui/CustomSelect'
import useApi from '../services/useApi'

const pad = value => String(value).padStart(2, '0')
const toIsoDate = date => `${date.getFullYear()}-${pad(date.getMonth() + 1)}-${pad(date.getDate())}`

function startOfWeek(date) {
  const copy = new Date(date.getFullYear(), date.getMonth(), date.getDate())
  const offset = (copy.getDay() + 6) % 7
  copy.setDate(copy.getDate() - offset)
  return copy
}

export default function ContentCalendar() {
  const [anchor, setAnchor] = useState(() => new Date())
  const [view, setView] = useState('month')
  const [channel, setChannel] = useState('all')

  const rangeStart = useMemo(() => {
    if (view === 'week') return startOfWeek(anchor)
    return new Date(anchor.getFullYear(), anchor.getMonth(), 1)
  }, [anchor, view])

  const rangeEnd = useMemo(() => {
    if (view === 'week') {
      const s = startOfWeek(anchor)
      return new Date(s.getFullYear(), s.getMonth(), s.getDate() + 6, 23, 59, 59)
    }
    return new Date(anchor.getFullYear(), anchor.getMonth() + 1, 0, 23, 59, 59)
  }, [anchor, view])

  const params = new URLSearchParams({ start: rangeStart.toISOString(), end: rangeEnd.toISOString() })
  const { data, loading, error } = useApi(`/api/calendar?${params}`)
  const allItems = data || []
  const channels = useMemo(() => [...new Set(allItems.map(item => item.channel).filter(Boolean))], [allItems])
  const items = useMemo(
    () => (channel === 'all' ? allItems : allItems.filter(item => item.channel === channel)),
    [allItems, channel]
  )

  const monthDays = useMemo(() => {
    const first = new Date(anchor.getFullYear(), anchor.getMonth(), 1)
    const offset = (first.getDay() + 6) % 7
    const count = new Date(anchor.getFullYear(), anchor.getMonth() + 1, 0).getDate()
    return Array.from({ length: Math.ceil((offset + count) / 7) * 7 }, (_, index) => {
      const date = new Date(anchor.getFullYear(), anchor.getMonth(), index - offset + 1)
      return { date, inMonth: date.getMonth() === anchor.getMonth() }
    })
  }, [anchor])

  const weekDays = useMemo(() => {
    const start = startOfWeek(anchor)
    return Array.from({ length: 7 }, (_, index) => {
      const date = new Date(start.getFullYear(), start.getMonth(), start.getDate() + index)
      return { date, inMonth: true }
    })
  }, [anchor])

  const byDay = useMemo(() => items.reduce((map, item) => {
    const key = new Date(item.scheduled_at).toLocaleDateString()
    map[key] ||= []
    map[key].push(item)
    return map
  }, {}), [items])

  const move = amount => {
    if (view === 'week') {
      setAnchor(new Date(anchor.getFullYear(), anchor.getMonth(), anchor.getDate() + amount * 7))
    } else {
      setAnchor(new Date(anchor.getFullYear(), anchor.getMonth() + amount, 1))
    }
  }

  const periodLabel = view === 'week'
    ? `${rangeStart.toLocaleDateString(undefined, { month: 'short', day: 'numeric' })} – ${rangeEnd.toLocaleDateString(undefined, { month: 'short', day: 'numeric', year: 'numeric' })}`
    : anchor.toLocaleDateString(undefined, { month: 'long', year: 'numeric' })

  const todayStr = new Date().toDateString()

  return <>
    <PageHeader
      title="Content calendar"
      description="Approved, scheduled, and published content by date and channel."
      action={
        <div className="calendar-toolbar">
          <div className="segmented-control" role="group" aria-label="Calendar view">
            <button type="button" className={view === 'month' ? 'active' : ''} onClick={() => setView('month')}>Month</button>
            <button type="button" className={view === 'week' ? 'active' : ''} onClick={() => setView('week')}>Week</button>
          </div>
          <CustomSelect
            ariaLabel="Filter by channel"
            value={channel}
            onChange={setChannel}
            options={[
              { value: 'all', label: 'All channels' },
              ...channels.map(ch => ({ value: ch, label: ch })),
            ]}
          />
          <div className="calendar-controls">
            <button className="icon-button" onClick={() => move(-1)} aria-label={view === 'week' ? 'Previous week' : 'Previous month'}><ChevronLeft size={17} /></button>
            <strong>{periodLabel}</strong>
            <button className="icon-button" onClick={() => move(1)} aria-label={view === 'week' ? 'Next week' : 'Next month'}><ChevronRight size={17} /></button>
            <button className="ghost-dark" onClick={() => setAnchor(new Date())}>Today</button>
          </div>
        </div>
      }
    />
    {error && <p className="banner" role="alert">{error}</p>}
    {loading && <div className="panel loading-panel"><span className="spinner" /> Loading scheduled content…</div>}
    {!loading && !error && <section className="calendar-panel panel">
      {!items.length && (
        <div className="calendar-empty-note">
          <div className="calendar-empty-left">
            <CalendarDays size={15} />
            <span>Nothing scheduled this {view}. Approved content appears here once it has a scheduled date.</span>
          </div>
          <Link to="/campaigns?create=1" className="text-link"><Plus size={13} /> Create campaign</Link>
        </div>
      )}

      {view === 'month' ? (
        <>
          <div className="calendar-weekdays">{['Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat', 'Sun'].map(day => <span key={day}>{day}</span>)}</div>
          <div className="calendar-grid">{monthDays.map(({ date, inMonth }) => {
            const events = byDay[date.toLocaleDateString()] || []
            const iso = toIsoDate(date)
            return <div key={date.toISOString()} className={`calendar-day ${inMonth ? '' : 'outside'} ${date.toDateString() === todayStr ? 'today' : ''}`}>
              <div className="calendar-day-head">
                <span className="calendar-date">{date.getDate()}</span>
                <Link
                  to={`/campaigns?create=1&date=${iso}`}
                  className="calendar-add-btn"
                  aria-label={`Schedule campaign for ${date.toLocaleDateString()}`}
                >
                  <Plus size={12} />
                </Link>
              </div>
              <div className="calendar-events">
                {events.slice(0, 3).map(item => (
                  <article className="calendar-event" key={item.id}>
                    <strong>{item.title || 'Untitled content'}</strong>
                    <small><Clock3 size={11} /> {new Date(item.scheduled_at).toLocaleTimeString([], { hour: 'numeric', minute: '2-digit' })} · {item.channel || item.status}</small>
                  </article>
                ))}
                {events.length > 3 && <small className="calendar-more">+{events.length - 3} more</small>}
              </div>
            </div>
          })}</div>
        </>
      ) : (
        <div className="calendar-week-grid">
          {weekDays.map(({ date }) => {
            const events = byDay[date.toLocaleDateString()] || []
            const iso = toIsoDate(date)
            return (
              <div key={date.toISOString()} className={`calendar-week-col ${date.toDateString() === todayStr ? 'today' : ''}`}>
                <div className="calendar-week-col-head">
                  <strong>{date.toLocaleDateString(undefined, { weekday: 'short', month: 'short', day: 'numeric' })}</strong>
                  <Link
                    to={`/campaigns?create=1&date=${iso}`}
                    className="calendar-add-btn"
                    style={{ opacity: 1 }}
                    aria-label={`Schedule campaign for ${date.toLocaleDateString()}`}
                  >
                    <Plus size={12} />
                  </Link>
                </div>
                <div className="calendar-events">
                  {!events.length && <span className="field-hint">No items</span>}
                  {events.map(item => (
                    <article className="calendar-event" key={item.id}>
                      <strong>{item.title || 'Untitled content'}</strong>
                      <small><Clock3 size={11} /> {new Date(item.scheduled_at).toLocaleTimeString([], { hour: 'numeric', minute: '2-digit' })} · {item.channel || item.status}</small>
                    </article>
                  ))}
                </div>
              </div>
            )
          })}
        </div>
      )}
    </section>}
  </>
}
