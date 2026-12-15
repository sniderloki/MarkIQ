import { useMemo, useState } from 'react'
import { BarChart3, MousePointer2, Eye, Users, ShoppingBag, Wallet, TrendingUp } from 'lucide-react'
import PageHeader from '../components/ui/PageHeader'
import useApi from '../services/useApi'

const number = value => value == null || !Number.isFinite(value) ? '—' : Number(value).toLocaleString(undefined, { maximumFractionDigits: 2 })
const sum = (rows, key) => rows.reduce((total, row) => total + (Number(row[key]) || 0), 0)

export default function Analytics() {
  const { data, loading, error } = useApi('/api/analytics')
  const [platform, setPlatform] = useState('all')
  const [period, setPeriod] = useState('30')
  const [chartMetric, setChartMetric] = useState('impressions')
  const rows = data?.campaigns || []
  const channels = [...new Set(rows.map(row => row.channel).filter(Boolean))]
  const filtered = useMemo(() => {
    const cutoff = period === 'all' ? null : new Date(Date.now() - Number(period) * 86400000)
    return rows.filter(row => (platform === 'all' || row.channel === platform) && (!cutoff || new Date(row.metric_date) >= cutoff))
  }, [rows, platform, period])
  const summary = useMemo(() => {
    if (!filtered.length) return { impressions: null, reach: null, clicks: null, engagements: null, conversions: null,
      spend: null, engagement_rate: null, click_through_rate: null, cost_per_click: null,
      cost_per_acquisition: null, return_on_ad_spend: null }
    const impressions = sum(filtered, 'impressions')
    const reach = sum(filtered, 'reach')
    const clicks = sum(filtered, 'clicks')
    const engagements = sum(filtered, 'engagements')
    const conversions = sum(filtered, 'conversions')
    const spend = sum(filtered, 'spend')
    const revenue = filtered.reduce((total, row) => total + (Number(row.revenue) || 0), 0)
    const revenueRecorded = filtered.some(row => row.revenue != null)
    return { impressions, reach, clicks, engagements, conversions, spend,
      engagement_rate: impressions ? engagements / impressions * 100 : null,
      click_through_rate: impressions ? clicks / impressions * 100 : null,
      cost_per_click: clicks ? spend / clicks : null,
      cost_per_acquisition: conversions ? spend / conversions : null,
      return_on_ad_spend: spend && revenueRecorded ? revenue / spend : null }
  }, [filtered])
  const points = useMemo(() => {
    const byDate = filtered.reduce((map, row) => {
      const key = row.metric_date
      map[key] = (map[key] || 0) + (Number(row[chartMetric]) || 0)
      return map
    }, {})
    return Object.entries(byDate).sort(([a], [b]) => a.localeCompare(b)).map(([date, value]) => ({ date, value }))
  }, [filtered, chartMetric])
  const metricCards = [
    ['Impressions', summary.impressions, Eye, '', ''], ['Reach', summary.reach, Users, '', ''], ['Clicks', summary.clicks, MousePointer2, '', ''],
    ['Engagement rate', summary.engagement_rate, TrendingUp, '%', ''], ['Click through rate', summary.click_through_rate, BarChart3, '%', ''],
    ['Conversions', summary.conversions, ShoppingBag, '', ''], ['Cost per click', summary.cost_per_click, Wallet, '', '₹'],
    ['Cost per acquisition', summary.cost_per_acquisition, Wallet, '', '₹'], ['Return on ad spend', summary.return_on_ad_spend, TrendingUp, '×', ''],
  ]

  return <>
    <PageHeader title="Analytics & reports" description="Review recorded campaign metrics and rules based recommendations. Filters recalculate from the metric records available to this workspace." action={<div className="analytics-filter"><label htmlFor="analytics-period">Period</label><select id="analytics-period" value={period} onChange={event => setPeriod(event.target.value)}><option value="30">Last 30 days</option><option value="90">Last 90 days</option><option value="all">All time</option></select><label htmlFor="analytics-platform">Platform</label><select id="analytics-platform" value={platform} onChange={event => setPlatform(event.target.value)}><option value="all">All platforms</option>{channels.map(channel => <option key={channel} value={channel}>{channel}</option>)}</select></div>} />
    {error && <p className="banner" role="alert">{error}</p>}
    {loading && !data && <div className="panel loading-panel"><span className="spinner" /> Loading campaign metrics…</div>}
    {data && <>
      <section className="stats-grid analytics-stats">{metricCards.map(([label, value, Icon, suffix, prefix]) => <article className="panel" key={label}><div className="analytics-card-label"><span>{label}</span><Icon size={17} /></div><h2>{value == null ? '—' : `${prefix}${number(value)}${suffix}`}</h2></article>)}</section>
      <div className="analytics-grid">
        <article className="panel analytics-panel"><div className="analytics-panel-heading"><div><h2>Performance over time</h2><p className="panel-sub">{filtered.length} metric records in this view</p></div><select aria-label="Chart metric" value={chartMetric} onChange={event => setChartMetric(event.target.value)}><option value="impressions">Impressions</option><option value="clicks">Clicks</option><option value="engagements">Engagements</option><option value="conversions">Conversions</option></select></div>
          {points.length ? <TrendChart points={points} /> : <div className="analytics-empty"><div><BarChart3 size={24} /><p>No recorded metrics match these filters.</p></div></div>}
        </article>
        <article className="panel analytics-panel recommendations"><div><h2>Optimization insights</h2><p className="panel-sub">Rules based observations from campaign performance.</p></div>
          {!data.recommendations?.length && <div className="analytics-empty short">No saved recommendations. Add campaign metrics and run optimization from a campaign.</div>}
          {data.recommendations?.map(item => <section className="recommendation-row" key={item.id}><div><span className={`badge ${item.priority}`}>{item.priority}</span><h3>{item.title}</h3><p>{item.description}</p></div></section>)}
        </article>
      </div>
    </>}
  </>
}

function TrendChart({ points }) {
  const width = 760, height = 235, left = 50, right = 14, top = 14, bottom = 30
  const values = points.map(point => point.value)
  const max = Math.max(...values, 1) * 1.12
  const x = index => left + (points.length <= 1 ? (width - left - right) / 2 : index * (width - left - right) / (points.length - 1))
  const y = value => top + (height - top - bottom) * (1 - value / max)
  const d = points.map((point, index) => `${index ? 'L' : 'M'} ${x(index)} ${y(point.value)}`).join(' ')
  const area = `${d} L ${x(points.length - 1)} ${height - bottom} L ${x(0)} ${height - bottom} Z`
  return <div className="analytics-chart"><svg viewBox={`0 0 ${width} ${height}`} role="img" aria-label="Selected campaign metric over time"><defs><linearGradient id="analytics-fill" x1="0" x2="0" y1="0" y2="1"><stop offset="0" stopColor="#ff7548" stopOpacity=".35"/><stop offset="1" stopColor="#ff7548" stopOpacity="0"/></linearGradient></defs>{[0,.25,.5,.75,1].map(t => <g key={t}><line className="analytics-grid-line" x1={left} x2={width-right} y1={top+t*(height-top-bottom)} y2={top+t*(height-top-bottom)}/><text className="analytics-label" x={left-8} y={top+t*(height-top-bottom)+4} textAnchor="end">{number(max*(1-t))}</text></g>)}<path className="analytics-area" d={area}/><path className="analytics-line" d={d}/>{points.length < 8 && points.map((point,index)=><circle key={point.date} cx={x(index)} cy={y(point.value)} r="3.5" fill="#ff9a72"/>)}{[0,Math.floor((points.length-1)/2),points.length-1].filter((value,index,array)=>array.indexOf(value)===index).map(index=><text className="analytics-label" key={index} x={x(index)} y={height-6} textAnchor={index===0?'start':index===points.length-1?'end':'middle'}>{new Date(`${points[index].date}T00:00:00`).toLocaleDateString(undefined,{month:'short',day:'numeric'})}</text>)}</svg></div>
}
