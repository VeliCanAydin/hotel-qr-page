import { getEventsAdmin } from '@/lib/queries/admin-content'
import EventsClient from './events-client'

export default async function EventsListPage() {
  const typed = await getEventsAdmin()
  return <EventsClient initialEvents={typed} />
}
