import { Settings2 } from 'lucide-react'
import PageHeader from '../components/ui/PageHeader'
import EmptyState from '../components/ui/EmptyState'

export default function Settings() {
  return <>
    <PageHeader title="Settings" description="Manage your workspace, team and AI model configuration." />
    <EmptyState icon={Settings2} title="Settings coming soon" text="Workspace and model settings will be available once accounts are connected." />
  </>
}
