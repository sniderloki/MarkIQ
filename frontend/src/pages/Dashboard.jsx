import { useMemo } from 'react'
import { Eye, MousePointer2, Megaphone, Users } from 'lucide-react'
import { useAuth } from '../context/AuthContext'
import useApi from '../services/useApi'
import {
  AIAssistant, CampaignPerformanceChart, CampaignPromo, CampaignWorkflow,
  EngagementNote, Greeting, KPIStatCard, OptimizationInsight, QuickActions,
  RecentCampaigns,
} from '../components/dashboard/DashboardWidgets'

const number = value => value == null ? '—' : Intl.NumberFormat(undefined, { notation: value >= 10000 ? 'compact' : 'standard', maximumFractionDigits: 1 }).format(value)

export default function Dashboard() {
  const { organization } = useAuth()
  const dashboard = useApi('/api/dashboard')
  const profile = useApi('/api/business-profile')
  const campaigns = useApi('/api/campaigns')
  const analytics = useApi('/api/analytics')
  const campaignList = campaigns.data || []
  const latestCampaign = campaignList[0] || null
  const workflow = dashboard.data?.workflow || null
  const campaignCount = dashboard.data?.active_campaigns
  const metrics = analytics.data?.summary || {}
  const errors = [dashboard.error && `Dashboard summary: ${dashboard.error}`, profile.error && `Business profile: ${profile.error}`, campaigns.error && `Campaigns: ${campaigns.error}`, analytics.error && `Analytics: ${analytics.error}`].filter(Boolean)
  const recentRows = useMemo(() => analytics.data?.campaigns || [], [analytics.data])

  return <main className="dashboard-page">
    <Greeting name={profile.data?.business_name || organization?.name} />
    {!!errors.length && <div className="dashboard-error" role="alert">Some workspace data could not be loaded. {errors.join(' · ')}</div>}

    <div className="dashboard-top-grid">
      <section className="dashboard-main-column">
        <div className="dashboard-kpis">
          <KPIStatCard label="Active Campaigns" value={campaignCount ?? '—'} icon={Megaphone}
            note={dashboard.loading ? 'Loading workspace data' : dashboard.error ? 'Workspace data unavailable' : `${dashboard.data?.pending_approvals || 0} awaiting approval`} />
          <KPIStatCard label="Impressions" value={number(dashboard.data?.impressions)} icon={Eye}
            note={dashboard.error ? 'Workspace data unavailable' : dashboard.data?.impressions == null ? 'Add campaign metrics to see performance' : 'Recorded across campaigns'} />
          <KPIStatCard label="Clicks" value={number(dashboard.data?.clicks)} icon={MousePointer2}
            note={dashboard.error ? 'Workspace data unavailable' : dashboard.data?.clicks == null ? 'Add campaign metrics to see performance' : 'Recorded across campaigns'} />
          <KPIStatCard label="Engagement Rate" value={metrics.engagement_rate == null ? '—' : `${(metrics.engagement_rate * 100).toFixed(2)}%`} icon={Users}
            note={analytics.error ? 'Performance data unavailable' : <EngagementNote rate={metrics.engagement_rate} />} />
        </div>

        <div className="workflow-promo-grid">
          <CampaignWorkflow workflow={workflow} campaign={latestCampaign} loading={dashboard.loading || campaigns.loading} error={dashboard.error || campaigns.error} />
          <CampaignPromo />
        </div>

        <div className="dashboard-bottom-grid">
          <CampaignPerformanceChart rows={recentRows} loading={analytics.loading} error={analytics.error} />
          <RecentCampaigns campaigns={campaignList} loading={campaigns.loading} error={campaigns.error} />
        </div>
      </section>

      <aside className="dashboard-side-column">
        <AIAssistant campaign={latestCampaign} />
        <QuickActions campaign={latestCampaign} />
      </aside>
    </div>

    <OptimizationInsight recommendations={analytics.data?.recommendations || []} loading={analytics.loading} error={analytics.error} />
  </main>
}
