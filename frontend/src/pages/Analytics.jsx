import { BarChart3, Plus } from 'lucide-react'
import PageHeader from '../components/ui/PageHeader'
import EmptyState from '../components/ui/EmptyState'

export default function Analytics() {
  return <>
    <PageHeader title="Analytics and reports" description="Track how campaigns perform and what the Optimization Agent recommends." />
    <EmptyState icon={BarChart3} title="No performance data" text="Connect an ad or social platform to start collecting campaign results." action={<button className="primary-button"><Plus size={16} /> Connect a platform</button>} />
  </>
}
