import { getAccessControlSnapshot } from '@/lib/queries/access-control'
import AccessControlClient from './access-control-client'


export default async function AccessControlPage() {
  const snapshot = await getAccessControlSnapshot()
  return <AccessControlClient initialData={snapshot} />
}