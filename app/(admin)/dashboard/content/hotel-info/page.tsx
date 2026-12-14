import { getHotelInfo } from '@/lib/queries/admin-content'
import HotelInfoClient from './hotel-info-client'


export default async function HotelInfoAdminPage() {
  const info = await getHotelInfo()
  return <HotelInfoClient initialData={info} />
}
