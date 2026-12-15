import { useMemo, useState } from 'react'
import { BarChart3, Eye, MousePointer2, Plus, ShoppingBag, Sparkles, TrendingUp, Users, Wallet, X } from 'lucide-react'
import PageHeader from '../components/ui/PageHeader'
import Field from '../components/auth/Field'
import CustomSelect from '../components/ui/CustomSelect'
import { apiRequest } from '../services/api'
import useApi from '../services/useApi'

const number = value => value == null || !Number.isFinite(value) ? '—' : Number(value).toLocaleString(undefined, { maximumFractionDigits: 2 })
const sum = (rows, key) => rows.reduce((total, row) => total + (Number(row[key]) || 0), 0)

function todayIsoDate() {
  const now = new Date()
  return `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, '0')}-${String(now.getDate()).padStart(2, '0')}`
}

export default function Analytics() {
  const { data, loading, error, reload } = useApi('/api/analytics')
  const campaignsRes = useApi('/api/campaigns')
  const [platform, setPlatform] = useState('all')
  const [period, setPeriod] = useState('30')
  const [chartMetric, setChartMetric] = useState('impressions')

  const [loggingMetrics, setLoggingMetrics] = useState(false)
  const [metricForm, setMetricForm] = useState({
    campaign_id: '',
    channel: '',
    metric_date: todayIsoDate(),
    impressions: '',
    reach: '',
    clicks: '',
    engagements: '',
    conversions: '',
    spend: '',
    revenue: '',
  })
  const [actionBusy, setActionBusy] = useState(false)
  const [actionMsg, setActionMsg] = useState('')
  const [actionErr, setActionErr] = useState('')
  const [syncCampaignId, setSyncCampaignId] = useState('')

  const rows = data?.campaigns || []
  const campaignList = campaignsRes.data || []
  const channels = [...new Set(rows.map(row => row.channel).filter(Boolean))]
  const hasMetricRecords = rows.length > 0

  const filtered = useMemo(() => {
    const cutoff = period === 'all' ? null : new Date(Date.now() - Number(period) * 86400000)
    return rows.filter(row => (platform === 'all' || row.channel === platform) && (!cutoff || new Date(row.metric_date) >= cutoff))
  }, [rows, platform, period])

  const summary = useMemo(() => {
    if (!filtered.length) return {
      impressions: null, reach: null, clicks: null, engagements: null, conversions: null,
      spend: null, engagement_rate: null, click_through_rate: null, cost_per_click: null,
      cost_per_acquisition: null, return_on_ad_spend: null,
    }
    const impressions = sum(filtered, 'impressions')
    const reach = sum(filtered, 'reach')
    const clicks = sum(filtered, 'clicks')
    const engagements = sum(filtered, 'engagements')
    const conversions = sum(filtered, 'conversions')
    const spend = sum(filtered, 'spend')
    const revenue = filtered.reduce((total, row) => total + (Number(row.revenue) || 0), 0)
    const revenueRecorded = filtered.some(row => row.revenue != null)
    return {
      impressions, reach, clicks, engagements, conversions, spend,
      engagement_rate: impressions ? engagements / impressions * 100 : null,
      click_through_rate: impressions ? clicks / impressions * 100 : null,
      cost_per_click: clicks ? spend / clicks : null,
      cost_per_acquisition: conversions ? spend / conversions : null,
      return_on_ad_spend: spend && revenueRecorded ? revenue / spend : null,
    }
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
    ['Impressions', summary.impressions, Eye, '', ''],
    ['Reach', summary.reach, Users, '', ''],
    ['Clicks', summary.clicks, MousePointer2, '', ''],
    ['Engagement rate', summary.engagement_rate, TrendingUp, '%', ''],
    ['Click-through rate', summary.click_through_rate, BarChart3, '%', ''],
    ['Conversions', summary.conversions, ShoppingBag, '', ''],
    ['Total spend', summary.spend, Wallet, '', '₹'],
    ['Cost per click', summary.cost_per_click, Wallet, '', '₹'],
    ['Cost per acquisition', summary.cost_per_acquisition, Wallet, '', '₹'],
    ['Return on ad spend', summary.return_on_ad_spend, TrendingUp, '×', ''],
  ]

  const selectedCampaign = campaignList.find(c => String(c.id) === String(metricForm.campaign_id)) || campaignList[0] || null

  function openMetricModal() {
    const defaultCampaign = campaignList[0]
    setMetricForm(curr => ({
      ...curr,
      campaign_id: defaultCampaign ? String(defaultCampaign.id) : '',
      channel: defaultCampaign?.channels?.[0] || '',
    }))
    setActionErr('')
    setActionMsg('')
    setLoggingMetrics(true)
  }

  async function submitMetrics(event) {
    event.preventDefault()
    const targetId = metricForm.campaign_id || selectedCampaign?.id
    if (!targetId) return setActionErr('Create a campaign before logging metrics.')
    if (!metricForm.channel) return setActionErr('Select a campaign channel.')
    setActionBusy(true); setActionErr(''); setActionMsg('')
    try {
      await apiRequest(`/api/campaigns/${targetId}/metrics`, {
        method: 'POST',
        body: {
          channel: metricForm.channel,
          metric_date: metricForm.metric_date,
          impressions: Number(metricForm.impressions || 0),
          reach: Number(metricForm.reach || 0),
          clicks: Number(metricForm.clicks || 0),
          engagements: Number(metricForm.engagements || 0),
          conversions: Number(metricForm.conversions || 0),
          spend: Number(metricForm.spend || 0),
          revenue: metricForm.revenue !== '' ? Number(metricForm.revenue) : null,
        },
      })
      setLoggingMetrics(false)
      setActionMsg('Campaign metrics logged.')
      await reload()
    } catch (err) {
      setActionErr(err.message)
    } finally {
      setActionBusy(false)
    }
  }

  async function syncMetrics() {
    const targetId = syncCampaignId || (campaignList[0] ? String(campaignList[0].id) : '')
    if (!targetId) return setActionErr('Create a campaign before syncing metrics.')
    setActionBusy(true); setActionErr(''); setActionMsg('')
    try {
      const result = await apiRequest(`/api/campaigns/${targetId}/metrics/sync`, { method: 'POST' })
      setActionMsg(`Synced ${result.synced_videos} YouTube video${result.synced_videos === 1 ? '' : 's'} into metrics for ${result.metric_date}.`)
      await reload()
    } catch (err) {
      setActionErr(err.message)
    } finally {
      setActionBusy(false)
    }
  }

  async function runOptimization() {
    if (!hasMetricRecords) return
    const targetCampaignId = rows[0]?.id || campaignList[0]?.id
    if (!targetCampaignId) return
    setActionBusy(true); setActionErr(''); setActionMsg('')
    try {
      await apiRequest(`/api/campaigns/${targetCampaignId}/optimize`, { method: 'POST' })
      setActionMsg('Optimization analysis queued. Refresh shortly for updated recommendations.')
      await reload()
    } catch (err) {
      setActionErr(err.message)
    } finally {
      setActionBusy(false)
    }
  }

  return <>
    <PageHeader
      title="Analytics & reports"
      description="Review recorded campaign performance and rules-based recommendations across your workspace."
      action={
        <div className="analytics-filter">
          <label htmlFor="analytics-period">Period</label>
          <CustomSelect
            id="analytics-period"
            ariaLabel="Period"
            value={period}
            onChange={setPeriod}
            options={[
              { value: '30', label: 'Last 30 days' },
              { value: '90', label: 'Last 90 days' },
              { value: 'all', label: 'All time' },
            ]}
          />
          <label htmlFor="analytics-platform">Platform</label>
          <CustomSelect
            id="analytics-platform"
            ariaLabel="Platform"
            value={platform}
            onChange={setPlatform}
            options={[
              { value: 'all', label: 'All platforms' },
              ...channels.map(channel => ({ value: channel, label: channel })),
            ]}
          />
          {campaignList.length > 0 && <>
            <label htmlFor="analytics-sync-campaign">Sync campaign</label>
            <CustomSelect
              id="analytics-sync-campaign"
              ariaLabel="Campaign to sync metrics for"
              value={syncCampaignId || String(campaignList[0].id)}
              onChange={setSyncCampaignId}
              options={campaignList.map(c => ({ value: String(c.id), label: c.name }))}
            />
            <button
              type="button"
              className="ghost-dark"
              onClick={syncMetrics}
              disabled={actionBusy}
              title="Import YouTube video statistics for published content into today's metrics"
            >
              Sync YouTube metrics
            </button>
          </>}
          <button type="button" className="ghost-dark" onClick={openMetricModal} disabled={!campaignList.length}>
            <Plus size={15} /> Log metrics
          </button>
          <button
            type="button"
            className="primary-button"
            disabled={!hasMetricRecords || actionBusy}
            title={hasMetricRecords ? 'Generate rules-based optimization insights' : 'Log at least one metric entry before running optimization'}
            onClick={runOptimization}
          >
            <Sparkles size={15} /> Run optimization
          </button>
        </div>
      }
    />
    {(error || actionErr) && <p className="banner" role="alert">{actionErr || error}</p>}
    {actionMsg && <p className="success-banner" role="status">{actionMsg}</p>}

    {loggingMetrics && (
      <form className="panel form-panel" style={{ maxWidth: 'none' }} onSubmit={submitMetrics} noValidate>
        <div className="form-head">
          <div>
            <h2>Log campaign metrics</h2>
            <p className="panel-sub">Record daily performance numbers for a campaign channel.</p>
          </div>
          <button type="button" className="icon-button" aria-label="Close" onClick={() => setLoggingMetrics(false)}><X size={16} /></button>
        </div>
        <div className="field-pair">
          <div className="field">
            <label className="field-label" htmlFor="metric-campaign">Campaign</label>
            <div className="field-box">
              <CustomSelect
                id="metric-campaign"
                ariaLabel="Campaign"
                className="full field-variant"
                value={metricForm.campaign_id}
                onChange={val => {
                  const nextCampaign = campaignList.find(c => String(c.id) === String(val))
                  setMetricForm(curr => ({ ...curr, campaign_id: String(val), channel: nextCampaign?.channels?.[0] || '' }))
                }}
                options={campaignList.map(c => ({ value: String(c.id), label: c.name }))}
              />
            </div>
          </div>
          <div className="field">
            <label className="field-label" htmlFor="metric-channel">Channel</label>
            <div className="field-box">
              <CustomSelect
                id="metric-channel"
                ariaLabel="Channel"
                className="full field-variant"
                value={metricForm.channel}
                onChange={val => setMetricForm(curr => ({ ...curr, channel: val }))}
                options={(selectedCampaign?.channels || []).map(ch => ({ value: ch, label: ch }))}
              />
            </div>
          </div>
          <Field id="metric-date" label="Metric date" type="date" value={metricForm.metric_date} onChange={e => setMetricForm(curr => ({ ...curr, metric_date: e.target.value }))} />
        </div>
        <div className="field-pair">
          <Field id="metric-imp" label="Impressions" type="number" min="0" placeholder="0" value={metricForm.impressions} onChange={e => setMetricForm(curr => ({ ...curr, impressions: e.target.value }))} />
          <Field id="metric-reach" label="Reach" type="number" min="0" placeholder="0" value={metricForm.reach} onChange={e => setMetricForm(curr => ({ ...curr, reach: e.target.value }))} />
          <Field id="metric-clicks" label="Clicks" type="number" min="0" placeholder="0" value={metricForm.clicks} onChange={e => setMetricForm(curr => ({ ...curr, clicks: e.target.value }))} />
        </div>
        <div className="field-pair">
          <Field id="metric-eng" label="Engagements" type="number" min="0" placeholder="0" value={metricForm.engagements} onChange={e => setMetricForm(curr => ({ ...curr, engagements: e.target.value }))} />
          <Field id="metric-conv" label="Conversions" type="number" min="0" placeholder="0" value={metricForm.conversions} onChange={e => setMetricForm(curr => ({ ...curr, conversions: e.target.value }))} />
          <Field id="metric-spend" label="Spend (₹)" type="number" min="0" step="0.01" placeholder="0" value={metricForm.spend} onChange={e => setMetricForm(curr => ({ ...curr, spend: e.target.value }))} />
          <Field id="metric-rev" label="Revenue (₹)" type="number" min="0" step="0.01" placeholder="Optional" value={metricForm.revenue} onChange={e => setMetricForm(curr => ({ ...curr, revenue: e.target.value }))} />
        </div>
        <div className="form-actions">
          <button type="button" className="ghost-dark" onClick={() => setLoggingMetrics(false)}>Cancel</button>
          <button type="submit" className="primary-button" disabled={actionBusy}>{actionBusy ? 'Saving…' : 'Save metrics'}</button>
        </div>
      </form>
    )}

    {loading && !data && <div className="panel loading-panel"><span className="spinner" /> Loading campaign metrics…</div>}
    {data && <>
      <section className="stats-grid analytics-stats">
        {metricCards.map(([label, value, Icon, suffix, prefix]) => (
          <article className="panel" key={label}>
            <div className="analytics-card-label"><span>{label}</span><Icon size={17} /></div>
            <h2>{value == null ? '—' : `${prefix}${number(value)}${suffix}`}</h2>
          </article>
        ))}
      </section>
      <div className="analytics-grid">
        <article className="panel analytics-panel">
          <div className="analytics-panel-heading">
            <div>
              <h2>Performance over time</h2>
              <p className="panel-sub">{filtered.length} {filtered.length === 1 ? 'entry' : 'entries'} in this view</p>
            </div>
            <CustomSelect
              ariaLabel="Chart metric"
              value={chartMetric}
              onChange={setChartMetric}
              options={[
                { value: 'impressions', label: 'Impressions' },
                { value: 'clicks', label: 'Clicks' },
                { value: 'engagements', label: 'Engagements' },
                { value: 'conversions', label: 'Conversions' },
              ]}
            />
          </div>
          {points.length ? <TrendChart points={points} /> : <div className="analytics-empty"><div><BarChart3 size={24} /><p>No recorded metrics match these filters.</p></div></div>}
        </article>
        <article className="panel analytics-panel recommendations">
          <div>
            <h2>Optimization insights</h2>
            <p className="panel-sub">Rules-based observations from campaign performance.</p>
          </div>
          {!data.recommendations?.length && <div className="analytics-empty short">No saved recommendations yet. Log campaign metrics first to enable optimization.</div>}
          {data.recommendations?.map(item => (
            <section className="recommendation-row" key={item.id}>
              <div>
                <span className={`badge ${item.priority}`}>{item.priority}</span>
                <h3>{item.title}</h3>
                <p>{item.description}</p>
              </div>
            </section>
          ))}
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
  return <div className="analytics-chart"><svg viewBox={`0 0 ${width} ${height}`} role="img" aria-label="Selected campaign metric over time"><defs><linearGradient id="analytics-fill" x1="0" x2="0" y1="0" y2="1"><stop offset="0%" stopColor="#ff7548" stopOpacity=".35"/><stop offset="100%" stopColor="#ff7548" stopOpacity="0"/></linearGradient></defs>{[0,.25,.5,.75,1].map(t => <g key={t}><line className="analytics-grid-line" x1={left} x2={width-right} y1={top+t*(height-top-bottom)} y2={top+t*(height-top-bottom)}/><text className="analytics-label" x={left-8} y={top+t*(height-top-bottom)+4} textAnchor="end">{number(max*(1-t))}</text></g>)}<path className="analytics-area" d={area}/><path className="analytics-line" d={d}/>{points.length < 8 && points.map((point,index)=><circle key={point.date} cx={x(index)} cy={y(point.value)} r="3.5" fill="#ff9a72"/>)}{[0,Math.floor((points.length-1)/2),points.length-1].filter((value,index,array)=>array.indexOf(value)===index).map(index=><text className="analytics-label" key={index} x={x(index)} y={height-6} textAnchor={index===0?'start':index===points.length-1?'end':'middle'}>{new Date(`${points[index].date}T00:00:00`).toLocaleDateString(undefined,{month:'short',day:'numeric'})}</text>)}</svg></div>
}
