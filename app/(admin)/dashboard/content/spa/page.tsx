import { getSpaServices } from '@/lib/queries/admin-content'
import SpaClient from './spa-client'


export default async function SpaAdminPage() {
  const services = await getSpaServices()
  return <SpaClient initialServices={services} />
}
