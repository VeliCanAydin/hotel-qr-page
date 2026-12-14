import { getKidsCareAdminData } from '@/lib/queries/admin-content'
import KidsCareClient from './kids-care-client'

export default async function KidsCarePage() {
  const { services, itemsByService, scheduleByService } = await getKidsCareAdminData()

  return (
    <KidsCareClient
      initialServices={services}
      initialItemsByService={itemsByService}
      initialScheduleByService={scheduleByService}
    />
  )
}
