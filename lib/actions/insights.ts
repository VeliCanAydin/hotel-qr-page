'use server'

import { and, desc, eq, gte } from 'drizzle-orm'
import { revalidatePath } from 'next/cache'
import { db } from '@/lib/db'
import { guestFeedbacks, guestSupportRequests, systemMeta } from '@/lib/db/schema'
import { requireAdmin } from '@/lib/auth'
import { todayISO } from '@/lib/dates'
import { getAllowedPageHrefs } from '@/lib/page-access'
import { getIsoWeekKey, type WeeklyAiSummary } from '@/lib/insights'
import { generateWeeklyAiSummary, type AnonymizedGuestComment } from '@/lib/ai-summary'
import { getInsightsData } from '@/lib/queries/admin-insights'

export async function generateAndCacheWeeklySummary(): Promise<
  { summary: WeeklyAiSummary } | { error: string }
> {
  const session = await requireAdmin('/dashboard/insights')
  const allowedHrefs = await getAllowedPageHrefs({
    userId: session.userId,
    roleName: session.roleName,
  })

  const weekKey = getIsoWeekKey(todayISO())
  const sevenDaysAgo = new Date(Date.now() - 7 * 86_400_000)

  const [recentFeedbacks, recentComplaints, snapshot] = await Promise.all([
    allowedHrefs.has('/dashboard/guests/feedback')
      ? db
          .select({
            overallRating: guestFeedbacks.overallRating,
            tripType: guestFeedbacks.tripType,
            positive: guestFeedbacks.positive,
            negative: guestFeedbacks.negative,
          })
          .from(guestFeedbacks)
          .where(gte(guestFeedbacks.createdAt, sevenDaysAgo))
          .orderBy(desc(guestFeedbacks.createdAt))
          .limit(60)
      : Promise.resolve([]),

    allowedHrefs.has('/dashboard/guests/support-requests')
      ? db
          .select({
            issueCategory: guestSupportRequests.issueCategory,
            subject: guestSupportRequests.subject,
            message: guestSupportRequests.message,
          })
          .from(guestSupportRequests)
          .where(
            and(
              gte(guestSupportRequests.createdAt, sevenDaysAgo),
              eq(guestSupportRequests.requestType, 'complaint')
            )
          )
          .orderBy(desc(guestSupportRequests.createdAt))
          .limit(30)
      : Promise.resolve([]),

    getInsightsData(7, allowedHrefs),
  ])

  const comments: AnonymizedGuestComment[] = []
  for (const fb of recentFeedbacks) {
    const pos = fb.positive.trim()
    const neg = fb.negative.trim()
    if (!pos && !neg) continue
    comments.push({
      type: 'feedback',
      rating: fb.overallRating,
      tripType: fb.tripType || undefined,
      positive: pos || undefined,
      negative: neg || undefined,
    })
  }
  for (const req of recentComplaints) {
    const text = [req.subject.trim(), req.message.trim()].filter(Boolean).join(' — ')
    if (!text) continue
    comments.push({
      type: 'complaint',
      category: req.issueCategory || undefined,
      message: text,
    })
  }

  const result = await generateWeeklyAiSummary({
    weekKey,
    comments,
    statsSummary: snapshot.ruleBasedSummaryText,
  })

  if ('error' in result) {
    return result
  }

  await db
    .insert(systemMeta)
    .values({
      key: `weekly-ai-summary:${weekKey}`,
      value: JSON.stringify(result.summary),
      updatedAt: new Date(),
    })
    .onConflictDoUpdate({
      target: systemMeta.key,
      set: {
        value: JSON.stringify(result.summary),
        updatedAt: new Date(),
      },
    })

  revalidatePath('/dashboard/insights')
  return result
}
