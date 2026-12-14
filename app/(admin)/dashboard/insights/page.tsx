import { cookies } from 'next/headers'
import { verifyToken } from '@/lib/auth'
import { getAllowedPageHrefs } from '@/lib/page-access'
import { getInsightsData } from '@/lib/queries/admin-insights'
import InsightsClient from './insights-client'

export default async function InsightsPage({
  searchParams,
}: {
  searchParams: Promise<{ range?: string; tab?: string }>
}) {
  const { range, tab } = await searchParams
  const rangeDays: 7 | 30 = range === '30' ? 30 : 7
  const initialTab = tab === 'operations' || tab === 'qr' ? tab : 'radar'

  const cookieStore = await cookies()
  const session = cookieStore.get('admin-session')?.value
  const token = session ? await verifyToken(session) : null
  const allowedHrefs = token
    ? await getAllowedPageHrefs({ userId: token.userId, roleName: token.roleName })
    : new Set<string>()

  const data = await getInsightsData(rangeDays, allowedHrefs)

  return (
    <InsightsClient
      data={data}
      initialTab={initialTab}
      canSendNotifications={allowedHrefs.has('/dashboard/guests/notifications')}
      canManageFeedback={allowedHrefs.has('/dashboard/guests/feedback')}
      canManageRoomService={allowedHrefs.has('/dashboard/services/room-service')}
    />
  )
}
