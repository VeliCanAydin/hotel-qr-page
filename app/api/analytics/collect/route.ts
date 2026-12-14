import { after } from 'next/server'
import {
  validateClientAnalyticsEvent,
  type ValidatedClientAnalyticsEvent,
} from '@/lib/analytics'
import { recordAnalyticsMetrics } from '@/lib/analytics-store'

const MAX_BODY_BYTES = 8 * 1024
const MAX_BATCH_SIZE = 20

export async function POST(request: Request) {
  if (process.env.ANALYTICS_ENABLED === 'false') {
    return new Response(null, { status: 204 })
  }

  try {
    const rawText = await request.text()
    if (!rawText || rawText.length > MAX_BODY_BYTES) {
      return new Response(null, { status: 204 })
    }

    const parsed = JSON.parse(rawText) as { events?: unknown[] } | unknown[]
    const list = Array.isArray(parsed)
      ? parsed
      : Array.isArray(parsed?.events)
        ? parsed.events
        : []

    if (!list.length) {
      return new Response(null, { status: 204 })
    }

    const validated: ValidatedClientAnalyticsEvent[] = []
    for (const raw of list.slice(0, MAX_BATCH_SIZE)) {
      const event = validateClientAnalyticsEvent(raw)
      if (event) {
        validated.push(event)
      }
    }

    if (validated.length > 0) {
      after(async () => {
        await recordAnalyticsMetrics(validated)
      })
    }
  } catch {
    // Telemetry is strictly best-effort and must never return noise to guests.
  }

  return new Response(null, { status: 204 })
}
