'use client'

import { useEffect } from 'react'
import { useSearchParams } from 'next/navigation'
import { useLocale } from 'next-intl'
import { usePathname } from '@/i18n/navigation'
import { ALLOWED_MODULE_DIMENSIONS, sanitizeQrSource } from '@/lib/analytics'
import { trackEvent } from '@/lib/client-analytics'

const ALLOWED_MODULE_SET = new Set<string>(ALLOWED_MODULE_DIMENSIONS)

const ENTRY_FUNNEL_BY_MODULE: Record<string, string> = {
  '/room-service': 'rs_menu_view',
  '/spa': 'spa_view',
  '/restaurants': 'restaurant_view',
}

export default function AnalyticsTracker() {
  const pathname = usePathname()
  const searchParams = useSearchParams()
  const locale = useLocale()
  const rawSrc = searchParams.get('src')

  useEffect(() => {
    if (rawSrc) {
      const sanitized = sanitizeQrSource(rawSrc)
      if (sanitized) {
        trackEvent('qr_scan', `src:${sanitized}`, { locale })
      }
    }

    const firstSegment = pathname.split('/').filter(Boolean)[0] ?? ''
    const modulePath = `/${firstSegment}`

    if (ALLOWED_MODULE_SET.has(modulePath)) {
      trackEvent('module_view', modulePath, { locale })
    }

    const entryFunnel = ENTRY_FUNNEL_BY_MODULE[modulePath]
    if (entryFunnel) {
      trackEvent('funnel', entryFunnel, { locale })
    }
  }, [pathname, rawSrc, locale])

  return null
}
