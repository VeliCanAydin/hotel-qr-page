'use client'

import { useEffect, useRef } from 'react'
import { useRouter } from 'next/navigation'

const VISIBILITY_REFRESH_MIN_MS = 15_000

// Periodically re-fetches the current route's server data so operational
// screens (orders, support requests) show new records without a manual
// reload. Skips ticks while the tab is hidden, and refreshes immediately
// when returning to the tab after at least 15s since the last refresh.
export function useAutoRefresh(intervalMs = 60_000) {
  const router = useRouter()
  const lastRefreshRef = useRef<number>(0)

  useEffect(() => {
    lastRefreshRef.current = Date.now()

    const refresh = () => {
      lastRefreshRef.current = Date.now()
      router.refresh()
    }

    const id = setInterval(() => {
      if (document.visibilityState === 'visible') {
        refresh()
      }
    }, intervalMs)

    const onVisibilityChange = () => {
      if (
        document.visibilityState === 'visible' &&
        Date.now() - lastRefreshRef.current >= VISIBILITY_REFRESH_MIN_MS
      ) {
        refresh()
      }
    }

    document.addEventListener('visibilitychange', onVisibilityChange)
    return () => {
      clearInterval(id)
      document.removeEventListener('visibilitychange', onVisibilityChange)
    }
  }, [router, intervalMs])
}
