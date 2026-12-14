import 'server-only'
import { sql } from 'drizzle-orm'
import { db } from '@/lib/db'
import { analyticsDailyMetrics } from '@/lib/db/schema'
import { todayISO } from '@/lib/dates'
import type { AnalyticsMetricType } from '@/lib/analytics'

export type AnalyticsMetricWrite = {
  date?: string
  metricType: AnalyticsMetricType
  dimension: string
  locale?: string
  count?: number
  valueSum?: number
}

/**
 * Atomic write-time daily rollup into `analytics_daily_metrics`.
 * Merges duplicate composite keys in memory first so Postgres ON CONFLICT DO UPDATE
 * never hits the same row twice within a single batch statement.
 * Controlled by `ANALYTICS_ENABLED=false` kill-switch; never throws.
 */
export async function recordAnalyticsMetrics(items: AnalyticsMetricWrite[]): Promise<void> {
  if (process.env.ANALYTICS_ENABLED === 'false') return
  if (!items.length) return

  const defaultDate = todayISO()
  const merged = new Map<
    string,
    {
      date: string
      metricType: AnalyticsMetricType
      dimension: string
      locale: string
      count: number
      valueSum: number
    }
  >()

  for (const item of items) {
    const date = item.date ?? defaultDate
    const locale = item.locale ?? 'all'
    const count = typeof item.count === 'number' && Number.isFinite(item.count) ? Math.trunc(item.count) : 1
    const valueSum = typeof item.valueSum === 'number' && Number.isFinite(item.valueSum) ? item.valueSum : 0
    if (!item.dimension || count < 0) continue

    const key = `${date}|${item.metricType}|${item.dimension}|${locale}`
    const existing = merged.get(key)
    if (existing) {
      existing.count += count
      existing.valueSum += valueSum
    } else {
      merged.set(key, {
        date,
        metricType: item.metricType,
        dimension: item.dimension.slice(0, 120),
        locale,
        count,
        valueSum,
      })
    }
  }

  const rows = Array.from(merged.values())
  if (!rows.length) return

  try {
    await db
      .insert(analyticsDailyMetrics)
      .values(rows)
      .onConflictDoUpdate({
        target: [
          analyticsDailyMetrics.date,
          analyticsDailyMetrics.metricType,
          analyticsDailyMetrics.dimension,
          analyticsDailyMetrics.locale,
        ],
        set: {
          count: sql`${analyticsDailyMetrics.count} + excluded.count`,
          valueSum: sql`${analyticsDailyMetrics.valueSum} + excluded.value_sum`,
        },
      })
  } catch (err) {
    console.error('[analytics-store] rollup write failed:', err)
  }
}
