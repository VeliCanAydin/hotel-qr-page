import { getAccessControlSnapshot } from '@/lib/queries/access-control'
import { getSystemHealthSnapshot } from '@/lib/queries/system-health'
import { SystemHealthCard } from '@/components/admin/system-health-card'
import AccessControlClient from './access-control-client'

export default async function AccessControlPage() {
  const [snapshot, healthSnapshot] = await Promise.all([
    getAccessControlSnapshot(),
    getSystemHealthSnapshot(),
  ])

  return (
    <div className="space-y-6">
      <AccessControlClient initialData={snapshot} />
      {healthSnapshot ? <SystemHealthCard snapshot={healthSnapshot} /> : null}
    </div>
  )
}