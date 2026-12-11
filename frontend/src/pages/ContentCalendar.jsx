import { CalendarDays } from 'lucide-react'
import PageHeader from '../components/ui/PageHeader'
import EmptyState from '../components/ui/EmptyState'

export default function ContentCalendar() {
  return <>
    <PageHeader title="Content calendar" description="See what is scheduled to publish, by day and channel." />
    <EmptyState icon={CalendarDays} title="Nothing scheduled" text="Approved content appears here with its publish date and channel." />
  </>
}
