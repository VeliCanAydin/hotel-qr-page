import { getWellnessServices } from '@/lib/queries/admin-content'
import WellnessClient from './wellness-client'


export default async function WellnessAdminPage() {
  const services = await getWellnessServices()
  return <WellnessClient initialServices={services} />
}
