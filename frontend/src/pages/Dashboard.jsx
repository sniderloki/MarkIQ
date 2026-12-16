import { useMemo } from 'react'
import { Eye, MousePointer2, Megaphone, Users } from 'lucide-react'
import { useAuth } from '../context/AuthContext'
import useApi from '../services/useApi'
import {
  AIAssistant, CampaignPerformanceChart, CampaignPromo, CampaignWorkflow,
  CompactStatusBar, EngagementNote, Greeting, KPIStatCard, OptimizationInsight,
  RecentCampaigns,
} from '../components/dashboard/DashboardWidgets'

const number = value => value == null ? '—' : Intl.NumberFormat(undefined, { notation: value >= 10000 ? 'compact' : 'standard', maximumFractionDigits: 1 }).format(value)

export default function Dashboard() {
  const { user } = useAuth()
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

  const rawUserName = (user?.full_name || user?.name || '').trim()
  const firstName = rawUserName ? rawUserName.split(/\s+/)[0] : ''
  const hasLiveMetrics = dashboard.data?.impressions != null || dashboard.data?.clicks != null || metrics.engagement_rate != null

  return <main className="dashboard-page">
    <Greeting name={firstName} />
    {!!errors.length && <div className="dashboard-error" role="alert">Some workspace data could not be loaded. {errors.join(' · ')}</div>}

    <div className="dashboard-top-grid">
      <section className="dashboard-main-column">
        {hasLiveMetrics ? (
          <div className="dashboard-kpis">
            <KPIStatCard label="Active campaigns" value={campaignCount ?? '—'} icon={Megaphone}
              note={dashboard.loading ? 'Loading workspace data' : dashboard.error ? 'Workspace data unavailable' : `${dashboard.data?.pending_approvals || 0} awaiting approval`} />
            <KPIStatCard label="Impressions" value={number(dashboard.data?.impressions)} icon={Eye}
              note={dashboard.error ? 'Workspace data unavailable' : 'Recorded across campaigns'} />
            <KPIStatCard label="Clicks" value={number(dashboard.data?.clicks)} icon={MousePointer2}
              note={dashboard.error ? 'Workspace data unavailable' : 'Recorded across campaigns'} />
            <KPIStatCard label="Engagement rate" value={metrics.engagement_rate == null ? '—' : `${(metrics.engagement_rate * 100).toFixed(2)}%`} icon={Users}
              note={analytics.error ? 'Performance data unavailable' : <EngagementNote rate={metrics.engagement_rate} />} />
          </div>
        ) : (
          <CompactStatusBar
            activeCampaigns={campaignCount}
            pendingApprovals={dashboard.data?.pending_approvals || 0}
            loading={dashboard.loading}
            error={dashboard.error}
          />
        )}

        <div className="workflow-promo-grid">
          <CampaignWorkflow workflow={workflow} campaign={latestCampaign} loading={dashboard.loading || campaigns.loading} error={dashboard.error || campaigns.error} />
          <CampaignPromo
            hasProfile={Boolean(profile.data?.business_name)}
            hasCampaigns={campaignList.length > 0}
            hasApproved={Boolean(workflow?.approved_content || (dashboard.data?.pending_approvals === 0 && campaignList.length > 0 && workflow?.content_count > 0))}
          />
        </div>

        <div className="dashboard-bottom-grid">
          <CampaignPerformanceChart rows={recentRows} loading={analytics.loading} error={analytics.error} />
          <RecentCampaigns campaigns={campaignList} loading={campaigns.loading} error={campaigns.error} />
        </div>
      </section>

      <aside className="dashboard-side-column">
        <AIAssistant
          campaign={latestCampaign}
          hasProfile={Boolean(profile.data?.business_name)}
          campaignCount={campaignList.length}
        />
      </aside>
    </div>

    <OptimizationInsight recommendations={analytics.data?.recommendations || []} loading={analytics.loading} error={analytics.error} />
  </main>
}
