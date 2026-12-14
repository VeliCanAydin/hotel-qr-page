import {
  getNotificationHistory,
  getNotificationRecipients,
} from '@/lib/queries/admin-operations'
import NotificationsClient from './notifications-client'

export default async function NotificationsPage({
  searchParams,
}: {
  searchParams: Promise<{ target?: string; preset?: string }>
}) {
  const [{ target, preset }, recipients, history] = await Promise.all([
    searchParams,
    getNotificationRecipients(),
    getNotificationHistory(),
  ])
  return (
    <NotificationsClient
      initialRecipients={recipients}
      initialHistory={history}
      initialTarget={target}
      initialPreset={preset}
    />
  )
}
