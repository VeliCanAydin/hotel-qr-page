import { getRoomServiceAdmin } from '@/lib/queries/admin-services'
import RoomServiceClient from './room-service-client'

export default async function RoomServicePage() {
  const { items, categories } = await getRoomServiceAdmin()
  return <RoomServiceClient initialItems={items} initialCategories={categories} />
}
