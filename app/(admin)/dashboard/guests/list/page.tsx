
import { getReservations } from '@/lib/queries/admin-operations'
import GuestsListClient from './guests-list-client'

export default async function GuestsListPage() {
  const reservationList = await getReservations()
  return <GuestsListClient initialReservations={reservationList} />
}
