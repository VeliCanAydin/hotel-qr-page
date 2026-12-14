import 'server-only'
import { and, eq, gte, inArray } from 'drizzle-orm'
import { requireAdmin } from '@/lib/auth'
import { toHotelDateISO } from '@/lib/dates'
import { db } from '@/lib/db'
import {
  adminPushSubscriptions,
  analyticsDailyMetrics,
  guestFeedbacks,
  guestSupportRequests,
  pushSubscriptions,
  reservations,
  roomServiceOrders,
  systemMeta,
} from '@/lib/db/schema'

const CRON_HEARTBEAT_KEY = 'cron:event-reminders'
const CRON_HEALTHY_MAX_AGE_MINUTES = 35
const DAY_MS = 86_400_000

export type UsageWindowSummary = {
  requests: number
  errors: number
  costUsd: number
}

export type ServiceUsageSummary = {
  last7d: UsageWindowSummary
  last30d: UsageWindowSummary
}

export type SystemHealthSnapshot = {
  generatedAt: string
  cron: {
    lastRunAt: string | null
    sentCount: number | null
    ageMinutes: number | null
    status: 'healthy' | 'stale' | 'never'
  }
  usage: {
    aiChat: ServiceUsageSummary
    calorieVision: ServiceUsageSummary
  }
  tableCounts: {
    reservations: number
    roomServiceOrders: number
    guestSupportRequests: number
    guestFeedbacks: number
    analyticsDailyMetrics: number
    pushSubscriptions: number
    adminPushSubscriptions: number
  }
  env: {
    analyticsEnabled: boolean
    aiSummaryConfigured: boolean
    vapidConfigured: boolean
  }
}

type UsageAccumulator = {
  explicitRequests: number
  costRequests: number
  latencyRequests: number
  errors: number
  costUsd: number
}

function createAccumulator(): UsageAccumulator {
  return {
    explicitRequests: 0,
    costRequests: 0,
    latencyRequests: 0,
    errors: 0,
    costUsd: 0,
  }
}

function applyUsageRow(
  acc: UsageAccumulator,
  row: { dimension: string; count: number; valueSum: number }
) {
  if (row.dimension === 'cost_usd') {
    acc.costRequests += row.count
    acc.costUsd += row.valueSum
  } else if (row.dimension === 'requests' || row.dimension === 'request') {
    acc.explicitRequests += row.count
  } else if (row.dimension === 'latency_ms') {
    acc.latencyRequests += row.count
  } else if (row.dimension === 'error') {
    acc.errors += row.count
  }
}

function finalizeUsage(acc: UsageAccumulator): UsageWindowSummary {
  const requests =
    acc.explicitRequests > 0
      ? acc.explicitRequests
      : acc.costRequests > 0
        ? acc.costRequests
        : acc.latencyRequests

  return {
    requests,
    errors: acc.errors,
    costUsd: acc.costUsd,
  }
}

function parseCronHeartbeat(
  rawValue: string | undefined,
  nowMs: number
): SystemHealthSnapshot['cron'] {
  if (!rawValue) {
    return { lastRunAt: null, sentCount: null, ageMinutes: null, status: 'never' }
  }

  try {
    const parsed = JSON.parse(rawValue) as {
      lastRunAt?: unknown
      sentCount?: unknown
    }
    const lastRunAt = typeof parsed.lastRunAt === 'string' ? parsed.lastRunAt : null
    const sentCount =
      typeof parsed.sentCount === 'number' && Number.isFinite(parsed.sentCount)
        ? parsed.sentCount
        : null

    if (!lastRunAt) {
      return { lastRunAt: null, sentCount, ageMinutes: null, status: 'never' }
    }

    const parsedMs = Date.parse(lastRunAt)
    if (!Number.isFinite(parsedMs)) {
      return { lastRunAt: null, sentCount, ageMinutes: null, status: 'never' }
    }

    const ageMinutes = Math.max(0, Math.round((nowMs - parsedMs) / 60_000))
    const status = ageMinutes <= CRON_HEALTHY_MAX_AGE_MINUTES ? 'healthy' : 'stale'

    return { lastRunAt, sentCount, ageMinutes, status }
  } catch {
    return { lastRunAt: null, sentCount: null, ageMinutes: null, status: 'never' }
  }
}

export async function getSystemHealthSnapshot(): Promise<SystemHealthSnapshot | null> {
  const session = await requireAdmin('/dashboard/settings/access-control')
  if (session.roleName !== 'Super Admin') {
    return null
  }

  const nowMs = Date.now()
  const cutoff30d = toHotelDateISO(new Date(nowMs - 30 * DAY_MS))
  const cutoff7d = toHotelDateISO(new Date(nowMs - 7 * DAY_MS))

  const [
    cronRows,
    usageRows,
    reservationsCount,
    roomServiceOrdersCount,
    guestSupportRequestsCount,
    guestFeedbacksCount,
    analyticsDailyMetricsCount,
    pushSubscriptionsCount,
    adminPushSubscriptionsCount,
  ] = await Promise.all([
    db
      .select({ value: systemMeta.value })
      .from(systemMeta)
      .where(eq(systemMeta.key, CRON_HEARTBEAT_KEY))
      .limit(1),
    db
      .select({
        date: analyticsDailyMetrics.date,
        metricType: analyticsDailyMetrics.metricType,
        dimension: analyticsDailyMetrics.dimension,
        count: analyticsDailyMetrics.count,
        valueSum: analyticsDailyMetrics.valueSum,
      })
      .from(analyticsDailyMetrics)
      .where(
        and(
          gte(analyticsDailyMetrics.date, cutoff30d),
          inArray(analyticsDailyMetrics.metricType, ['ai_usage', 'calorie_usage'])
        )
      ),
    db.$count(reservations),
    db.$count(roomServiceOrders),
    db.$count(guestSupportRequests),
    db.$count(guestFeedbacks),
    db.$count(analyticsDailyMetrics),
    db.$count(pushSubscriptions),
    db.$count(adminPushSubscriptions),
  ])

  const ai7d = createAccumulator()
  const ai30d = createAccumulator()
  const calorie7d = createAccumulator()
  const calorie30d = createAccumulator()

  for (const row of usageRows) {
    const isLast7d = row.date >= cutoff7d
    if (row.metricType === 'ai_usage') {
      applyUsageRow(ai30d, row)
      if (isLast7d) applyUsageRow(ai7d, row)
    } else if (row.metricType === 'calorie_usage') {
      applyUsageRow(calorie30d, row)
      if (isLast7d) applyUsageRow(calorie7d, row)
    }
  }

  return {
    generatedAt: new Date(nowMs).toISOString(),
    cron: parseCronHeartbeat(cronRows[0]?.value, nowMs),
    usage: {
      aiChat: {
        last7d: finalizeUsage(ai7d),
        last30d: finalizeUsage(ai30d),
      },
      calorieVision: {
        last7d: finalizeUsage(calorie7d),
        last30d: finalizeUsage(calorie30d),
      },
    },
    tableCounts: {
      reservations: reservationsCount,
      roomServiceOrders: roomServiceOrdersCount,
      guestSupportRequests: guestSupportRequestsCount,
      guestFeedbacks: guestFeedbacksCount,
      analyticsDailyMetrics: analyticsDailyMetricsCount,
      pushSubscriptions: pushSubscriptionsCount,
      adminPushSubscriptions: adminPushSubscriptionsCount,
    },
    env: {
      analyticsEnabled: process.env.ANALYTICS_ENABLED !== 'false',
      aiSummaryConfigured: Boolean(
        process.env.GEMINI_API_KEY?.trim() || process.env.OPENAI_API_KEY?.trim()
      ),
      vapidConfigured: Boolean(
        process.env.NEXT_PUBLIC_VAPID_PUBLIC_KEY &&
          process.env.VAPID_PRIVATE_KEY &&
          process.env.VAPID_SUBJECT
      ),
    },
  }
}
