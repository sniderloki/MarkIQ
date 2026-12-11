import { BookOpen, Plus } from 'lucide-react'
import PageHeader from '../components/ui/PageHeader'
import EmptyState from '../components/ui/EmptyState'

export default function KnowledgeBase() {
  return <>
    <PageHeader title="Knowledge base" description="Documents the agents use to write in your brand’s voice." />
    <EmptyState icon={BookOpen} title="No documents added" text="Upload brand guidelines, product sheets or past campaigns to ground agent output." action={<button className="primary-button"><Plus size={16} /> Upload documents</button>} />
  </>
}
