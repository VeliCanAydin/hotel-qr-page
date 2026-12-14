
import { getGuestFeedbacks } from '@/lib/queries/admin-operations'
import FeedbackManagementClient from './feedback-management-client'

export default async function GuestFeedbackPage() {
  const feedbacks = await getGuestFeedbacks()
  return <FeedbackManagementClient initialFeedbacks={feedbacks} />
}
