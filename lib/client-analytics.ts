'use client'

import type { AnalyticsLocale, ClientMetricType } from '@/lib/analytics'

const COLLECT_ENDPOINT = '/api/analytics/collect'
const FLUSH_DEBOUNCE_MS = 10_000
const MAX_BATCH_SIZE = 20
const SESSION_KEY_PREFIX = 'dosinia_ana'
const PATH_LOCALE_RE = /^\/(en|tr|de|ru)(?=\/|$)/
const EXACT_LOCALE_RE = /^(en|tr|de|ru)$/

type BufferedEvent = {
  metricType: ClientMetricType
  dimension: string
  locale: AnalyticsLocale
  count: number
}

let buffer: BufferedEvent[] = []
let flushTimer: ReturnType<typeof setTimeout> | null = null
let listenersAttached = false
const memorySessionSeen = new Set<string>()

function resolveLocale(explicit?: string): AnalyticsLocale {
  if (explicit && EXACT_LOCALE_RE.test(explicit)) {
    return explicit as AnalyticsLocale
  }
  try {
    if (typeof window !== 'undefined') {
      const match = window.location.pathname.match(PATH_LOCALE_RE)
      if (match?.[1]) {
        return match[1] as AnalyticsLocale
      }
    }
  } catch {
    // Fallback to 'en'
  }
  return 'en'
}

function isAlreadyTrackedInSession(key: string): boolean {
  if (memorySessionSeen.has(key)) return true
  try {
    if (typeof sessionStorage !== 'undefined') {
      if (sessionStorage.getItem(key) === '1') {
        memorySessionSeen.add(key)
        return true
      }
      sessionStorage.setItem(key, '1')
    }
  } catch {
    // Ignore storage errors (e.g. restricted/private contexts)
  }
  memorySessionSeen.add(key)
  return false
}

function sendBatch(events: BufferedEvent[]): void {
  if (!events.length) return
  try {
    const payload = JSON.stringify({ events })
    let sent = false

    if (typeof navigator !== 'undefined' && typeof navigator.sendBeacon === 'function') {
      const blob = new Blob([payload], { type: 'application/json' })
      sent = navigator.sendBeacon(COLLECT_ENDPOINT, blob)
    }

    if (!sent && typeof fetch === 'function') {
      void fetch(COLLECT_ENDPOINT, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: payload,
        keepalive: true,
      }).catch(() => {
        // Telemetry is strictly best-effort
      })
    }
  } catch {
    // Never throw or block UI
  }
}

function flush(): void {
  if (flushTimer !== null) {
    clearTimeout(flushTimer)
    flushTimer = null
  }
  if (!buffer.length) return

  const toSend = buffer
  buffer = []

  for (let i = 0; i < toSend.length; i += MAX_BATCH_SIZE) {
    sendBatch(toSend.slice(i, i + MAX_BATCH_SIZE))
  }
}

function ensureLifecycleListeners(): void {
  if (listenersAttached) return
  if (typeof window === 'undefined' || typeof document === 'undefined') return
  listenersAttached = true

  document.addEventListener('visibilitychange', () => {
    if (document.visibilityState === 'hidden') {
      flush()
    }
  })

  window.addEventListener('pagehide', () => {
    flush()
  })
}

export function trackEvent(
  metricType: ClientMetricType,
  dimension: string,
  options?: { locale?: string; dedupeSession?: boolean }
): void {
  if (typeof window === 'undefined') return
  if (!dimension) return

  try {
    const dedupeSession = options?.dedupeSession !== false
    if (dedupeSession) {
      const storageKey = `${SESSION_KEY_PREFIX}:${metricType}:${dimension}`
      if (isAlreadyTrackedInSession(storageKey)) {
        return
      }
    }

    ensureLifecycleListeners()

    buffer.push({
      metricType,
      dimension,
      locale: resolveLocale(options?.locale),
      count: 1,
    })

    if (buffer.length >= MAX_BATCH_SIZE) {
      flush()
      return
    }

    if (flushTimer !== null) {
      clearTimeout(flushTimer)
    }
    flushTimer = setTimeout(flush, FLUSH_DEBOUNCE_MS)
  } catch {
    // Never throw or block UI
  }
}
