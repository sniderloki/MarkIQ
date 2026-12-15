import { Link } from 'react-router-dom'
import { ArrowLeft, CircleHelp } from 'lucide-react'
import PageHeader from '../components/ui/PageHeader'
import EmptyState from '../components/ui/EmptyState'

export default function NotFound() {
  return <>
    <PageHeader title="Page not found" description="This address doesn’t match a MarkIQ workspace page." />
    <EmptyState icon={CircleHelp} title="We couldn’t find that page" text="The link may be outdated or the page may have moved." action={<Link to="/" className="primary-button"><ArrowLeft size={15}/> Return to dashboard</Link>} />
  </>
}
