import 'server-only'
import { and, desc, eq, gte, inArray, isNull, lte, ne, or, sql } from 'drizzle-orm'
import { differenceInDays, parseISO } from 'date-fns'
import { db } from '@/lib/db'
import {
  analyticsDailyMetrics,
  guestFeedbacks,
  guestSupportRequests,
  reservations,
  roomServiceOrders,
  systemMeta,
} from '@/lib/db/schema'
import { requireAdmin } from '@/lib/auth'
import { toHotelDateISO, todayISO } from '@/lib/dates'
import { calculateNps, type NpsSummary } from '@/lib/metrics'
import {
  buildRuleBasedExecutiveSummaryText,
  computeCancellationReasons,
  computeDurationStats,
  computeHourlyDistribution,
  computePercentDelta,
  computeTopOrderedItems,
  detectMaintenanceHotspots,
  getIsoWeekKey,
  type CancellationReasonSummary,
  type DurationStats,
  type FloorHotspot,
  type HourlyBucket,
  type RoomHotspot,
  type TopOrderedItem,
  type WeeklyAiSummary,
} from '@/lib/insights'
import { AI_TOPIC_ACTION_MAP, type AiTopic } from '@/lib/analytics'

export type RecoveryFeedbackItem = {
  id: number
  reservationCode: string
  guestName: string
  roomNumber: string
  checkOut: string
  nightsLeft: number
  overallRating: number
  negative: string
  staffActionNote: string
  createdAt: string
}

export type RecoveryComplaintItem = {
  id: number
  reservationCode: string | null
  guestName: string
  roomNumber: string
  issueCategory: string
  subject: string
  message: string
  status: string
  nightsLeft: number | null
  createdAt: string
}

export type SlaAlertItem = {
  kind: 'order' | 'support'
  id: number
  roomNumber: string
  label: string
  elapsedMinutes: number
  href: string
}

export type InsightsAnalyticsSection = {
  qrScans: Array<{ source: string; count: number }>
  moduleViews: Array<{ path: string; count: number }>
  localeBreakdown: Array<{ locale: string; count: number; pct: number }>
  roomServiceFunnel: Array<{ key: string; label: string; count: number; conversionPct: number }>
  spaFunnel: Array<{ key: string; label: string; count: number; conversionPct: number }>
  restaurantFunnel: Array<{ key: string; label: string; count: number; conversionPct: number }>
  aiTopics: Array<{
    topic: AiTopic
    label: string
    count: number
    actionLabel: string
    href: string
  }>
  aiUsage: {
    requests: number
    errors: number
    totalCostUsd: number
    avgLatencyMs: number | null
  }
}

export type InsightsData = {
  rangeDays: 7 | 30
  today: string
  weekKey: string
  radar: {
    recoveryFeedbacks: RecoveryFeedbackItem[]
    recoveryComplaints: RecoveryComplaintItem[]
    roomHotspots: RoomHotspot[]
    floorHotspots: FloorHotspot[]
    slaAlerts: SlaAlertItem[]
  }
  orders: {
    count: number
    prevCount: number
    countDeltaPct: number | null
    revenue: number
    prevRevenue: number
    revenueDeltaPct: number | null
    avgOrderValue: number
    cancelledCount: number
    cancellationRatePct: number
    prepSla: DurationStats
    deliverySla: DurationStats
    hourly: HourlyBucket[]
    topItems: TopOrderedItem[]
    cancellationReasons: CancellationReasonSummary[]
  } | null
  support: {
    count: number
    prevCount: number
    countDeltaPct: number | null
    openCount: number
    resolvedCount: number
    firstResponseSla: DurationStats
    resolutionSla: DurationStats
    categories: Array<{ category: string; count: number }>
  } | null
  satisfaction: {
    count: number
    prevCount: number
    avgRating: number | null
    prevAvgRating: number | null
    nps: NpsSummary
    categoryAverages: Array<{ key: string; label: string; avg: number | null; count: number }>
    tripTypes: Array<{ tripType: string; count: number; avgRating: number }>
  } | null
  analytics: InsightsAnalyticsSection
  ruleBasedSummaryText: string
  weeklyAiSummary: WeeklyAiSummary | null
  aiSummaryConfigured: boolean
}

function avgOrNull(values: Array<number | null | undefined>): { avg: number | null; count: number } {
  const valid = values.filter((v): v is number => typeof v === 'number' && Number.isFinite(v))
  if (!valid.length) return { avg: null, count: 0 }
  const sum = valid.reduce((a, b) => a + b, 0)
  return { avg: Math.round((sum / valid.length) * 10) / 10, count: valid.length }
}

function buildFunnelSteps(
  steps: Array<{ key: string; label: string; count: number }>
): Array<{ key: string; label: string; count: number; conversionPct: number }> {
  const top = steps[0]?.count ?? 0
  return steps.map((step, idx) => ({
    ...step,
    conversionPct: idx === 0 ? (top > 0 ? 100 : 0) : top > 0 ? Math.min(100, Math.round((step.count / top) * 100)) : 0,
  }))
}

export async function getInsightsData(
  rangeDays: 7 | 30,
  allowedHrefs: Set<string>
): Promise<InsightsData> {
  await requireAdmin('/dashboard/insights')

  const now = new Date()
  const today = todayISO()
  const todayDate = parseISO(today)
  const weekKey = getIsoWeekKey(today)

  const currentStart = new Date(now.getTime() - rangeDays * 86_400_000)
  const prevStart = new Date(now.getTime() - rangeDays * 2 * 86_400_000)
  const hotspotStart = new Date(now.getTime() - 14 * 86_400_000)
  const analyticsStartDate = toHotelDateISO(currentStart)

  const canOrders = allowedHrefs.has('/dashboard/orders/room-service-orders')
  const canSupport = allowedHrefs.has('/dashboard/guests/support-requests')
  const canFeedback = allowedHrefs.has('/dashboard/guests/feedback')

  const [
    activeReservations,
    orderRows,
    supportRows,
    openComplaintsRows,
    feedbackRows,
    pendingFeedbackRows,
    analyticsRows,
    aiSummaryMetaRows,
  ] = await Promise.all([
    db
      .select({
        reservationCode: reservations.reservationCode,
        roomNumber: reservations.roomNumber,
        guestName: reservations.guestName,
        checkOut: reservations.checkOut,
        floor: reservations.floor,
      })
      .from(reservations)
      .where(
        and(
          ne(reservations.status, 'checked-out'),
          lte(reservations.checkIn, today),
          gte(reservations.checkOut, today)
        )
      ),

    canOrders
      ? db
          .select()
          .from(roomServiceOrders)
          .where(gte(roomServiceOrders.createdAt, prevStart))
          .orderBy(desc(roomServiceOrders.createdAt))
      : Promise.resolve([]),

    canSupport
      ? db
          .select()
          .from(guestSupportRequests)
          .where(gte(guestSupportRequests.createdAt, prevStart))
          .orderBy(desc(guestSupportRequests.createdAt))
      : Promise.resolve([]),

    canSupport
      ? db
          .select()
          .from(guestSupportRequests)
          .where(
            and(
              inArray(guestSupportRequests.status, ['open', 'in-progress']),
              eq(guestSupportRequests.requestType, 'complaint')
            )
          )
          .orderBy(desc(guestSupportRequests.createdAt))
          .limit(30)
      : Promise.resolve([]),

    canFeedback
      ? db
          .select()
          .from(guestFeedbacks)
          .where(gte(guestFeedbacks.createdAt, prevStart))
          .orderBy(desc(guestFeedbacks.createdAt))
      : Promise.resolve([]),

    canFeedback
      ? db
          .select()
          .from(guestFeedbacks)
          .where(
            and(
              isNull(guestFeedbacks.staffResponseAt),
              or(
                lte(guestFeedbacks.overallRating, 3),
                sql`trim(${guestFeedbacks.negative}) <> ''`
              )
            )
          )
          .orderBy(desc(guestFeedbacks.createdAt))
          .limit(50)
      : Promise.resolve([]),

    db
      .select()
      .from(analyticsDailyMetrics)
      .where(gte(analyticsDailyMetrics.date, analyticsStartDate)),

    db
      .select()
      .from(systemMeta)
      .where(eq(systemMeta.key, `weekly-ai-summary:${weekKey}`))
      .limit(1),
  ])

  const activeByCode = new Map(activeReservations.map((r) => [r.reservationCode, r]))
  const roomFloors = new Map<string, number>()
  for (const r of activeReservations) {
    roomFloors.set(r.roomNumber, r.floor)
  }

  // --- Action Radar ---
  const recoveryFeedbacks: RecoveryFeedbackItem[] = []
  for (const fb of pendingFeedbackRows) {
    if (!fb.reservationCode) continue
    const active = activeByCode.get(fb.reservationCode)
    if (!active) continue
    const nightsLeft = Math.max(0, differenceInDays(parseISO(active.checkOut), todayDate))
    recoveryFeedbacks.push({
      id: fb.id,
      reservationCode: fb.reservationCode,
      guestName: fb.guestName || active.guestName,
      roomNumber: fb.roomNumber || active.roomNumber,
      checkOut: active.checkOut,
      nightsLeft,
      overallRating: fb.overallRating,
      negative: fb.negative,
      staffActionNote: fb.staffActionNote,
      createdAt: fb.createdAt.toISOString(),
    })
  }
  recoveryFeedbacks.sort((a, b) => a.nightsLeft - b.nightsLeft || a.overallRating - b.overallRating)

  const recoveryComplaints: RecoveryComplaintItem[] = openComplaintsRows
    .map((req) => {
      const active = req.reservationCode ? activeByCode.get(req.reservationCode) : undefined
      const nightsLeft = active
        ? Math.max(0, differenceInDays(parseISO(active.checkOut), todayDate))
        : null
      return {
        id: req.id,
        reservationCode: req.reservationCode,
        guestName: req.guestName || 'Misafir',
        roomNumber: req.roomNumber,
        issueCategory: req.issueCategory,
        subject: req.subject,
        message: req.message,
        status: req.status,
        nightsLeft,
        createdAt: req.createdAt.toISOString(),
      }
    })
    .sort((a, b) => (a.nightsLeft ?? 99) - (b.nightsLeft ?? 99))

  const hotspotSupportRows = supportRows.filter((r) => r.createdAt >= hotspotStart)
  const { rooms: roomHotspots, floors: floorHotspots } = canSupport
    ? detectMaintenanceHotspots(hotspotSupportRows, roomFloors, 2)
    : { rooms: [], floors: [] }

  const slaAlerts: SlaAlertItem[] = []
  if (canOrders) {
    for (const order of orderRows) {
      if (order.status !== 'pending') continue
      const elapsedMinutes = Math.floor((now.getTime() - order.createdAt.getTime()) / 60_000)
      if (elapsedMinutes >= 30) {
        slaAlerts.push({
          kind: 'order',
          id: order.id,
          roomNumber: order.roomNumber,
          label: `Sipariş #${order.id} ($${order.totalAmount.toFixed(2)})`,
          elapsedMinutes,
          href: '/dashboard/orders/room-service-orders',
        })
      }
    }
  }
  if (canSupport) {
    for (const req of supportRows) {
      if (req.status !== 'open') continue
      const elapsedMinutes = Math.floor((now.getTime() - req.createdAt.getTime()) / 60_000)
      if (elapsedMinutes >= 120) {
        slaAlerts.push({
          kind: 'support',
          id: req.id,
          roomNumber: req.roomNumber || '—',
          label: req.subject || req.issueCategory,
          elapsedMinutes,
          href: '/dashboard/guests/support-requests',
        })
      }
    }
  }
  slaAlerts.sort((a, b) => b.elapsedMinutes - a.elapsedMinutes)

  // --- Operations: Room Service ---
  let ordersSection: InsightsData['orders'] = null
  let currentOrderNonCancelledCount = 0
  if (canOrders) {
    const currentOrders = orderRows.filter((o) => o.createdAt >= currentStart)
    const prevOrders = orderRows.filter((o) => o.createdAt < currentStart)

    const currentValid = currentOrders.filter((o) => o.status !== 'cancelled')
    const prevValid = prevOrders.filter((o) => o.status !== 'cancelled')
    currentOrderNonCancelledCount = currentValid.length

    const revenue = Math.round(currentValid.reduce((s, o) => s + o.totalAmount, 0) * 100) / 100
    const prevRevenue = Math.round(prevValid.reduce((s, o) => s + o.totalAmount, 0) * 100) / 100
    const cancelledCount = currentOrders.length - currentValid.length

    ordersSection = {
      count: currentValid.length,
      prevCount: prevValid.length,
      countDeltaPct: computePercentDelta(currentValid.length, prevValid.length),
      revenue,
      prevRevenue,
      revenueDeltaPct: computePercentDelta(revenue, prevRevenue),
      avgOrderValue:
        currentValid.length > 0 ? Math.round((revenue / currentValid.length) * 100) / 100 : 0,
      cancelledCount,
      cancellationRatePct:
        currentOrders.length > 0 ? Math.round((cancelledCount / currentOrders.length) * 100) : 0,
      prepSla: computeDurationStats(
        currentValid.map((o) => ({ start: o.createdAt, end: o.confirmedAt }))
      ),
      deliverySla: computeDurationStats(
        currentValid.map((o) => ({ start: o.createdAt, end: o.deliveredAt }))
      ),
      hourly: computeHourlyDistribution(currentValid.map((o) => o.createdAt)),
      topItems: computeTopOrderedItems(currentOrders, 5),
      cancellationReasons: computeCancellationReasons(currentOrders, 5),
    }
  }

  // --- Operations: Support ---
  let supportSection: InsightsData['support'] = null
  if (canSupport) {
    const currentSupport = supportRows.filter((r) => r.createdAt >= currentStart)
    const prevSupport = supportRows.filter((r) => r.createdAt < currentStart)
    const categoryCounts = new Map<string, number>()
    for (const r of currentSupport) {
      const cat = r.issueCategory || 'other'
      categoryCounts.set(cat, (categoryCounts.get(cat) ?? 0) + 1)
    }

    supportSection = {
      count: currentSupport.length,
      prevCount: prevSupport.length,
      countDeltaPct: computePercentDelta(currentSupport.length, prevSupport.length),
      openCount: currentSupport.filter((r) => r.status !== 'resolved').length,
      resolvedCount: currentSupport.filter((r) => r.status === 'resolved').length,
      firstResponseSla: computeDurationStats(
        currentSupport.map((r) => ({ start: r.createdAt, end: r.firstResponseAt }))
      ),
      resolutionSla: computeDurationStats(
        currentSupport.map((r) => ({ start: r.createdAt, end: r.resolvedAt }))
      ),
      categories: Array.from(categoryCounts.entries())
        .map(([category, count]) => ({ category, count }))
        .sort((a, b) => b.count - a.count),
    }
  }

  // --- Operations: Satisfaction ---
  let satisfactionSection: InsightsData['satisfaction'] = null
  if (canFeedback) {
    const currentFb = feedbackRows.filter((f) => f.createdAt >= currentStart)
    const prevFb = feedbackRows.filter((f) => f.createdAt < currentStart)

    const { avg: avgRating } = avgOrNull(currentFb.map((f) => f.overallRating))
    const { avg: prevAvgRating } = avgOrNull(prevFb.map((f) => f.overallRating))

    const categoryAverages = [
      { key: 'cleanliness', label: 'Temizlik', ...avgOrNull(currentFb.map((f) => f.cleanlinessRating)) },
      { key: 'staff', label: 'Personel', ...avgOrNull(currentFb.map((f) => f.staffRating)) },
      { key: 'comfort', label: 'Konfor', ...avgOrNull(currentFb.map((f) => f.comfortRating)) },
      { key: 'value', label: 'Fiyat / Performans', ...avgOrNull(currentFb.map((f) => f.valueRating)) },
      { key: 'food', label: 'Yemek ve İçecek', ...avgOrNull(currentFb.map((f) => f.foodRating)) },
    ]

    const byTrip = new Map<string, { sum: number; count: number }>()
    for (const f of currentFb) {
      const trip = f.tripType.trim() || 'unspecified'
      const cur = byTrip.get(trip)
      if (cur) {
        cur.sum += f.overallRating
        cur.count += 1
      } else {
        byTrip.set(trip, { sum: f.overallRating, count: 1 })
      }
    }

    satisfactionSection = {
      count: currentFb.length,
      prevCount: prevFb.length,
      avgRating,
      prevAvgRating,
      nps: calculateNps(currentFb.map((f) => f.npsScore)),
      categoryAverages,
      tripTypes: Array.from(byTrip.entries())
        .map(([tripType, v]) => ({
          tripType,
          count: v.count,
          avgRating: Math.round((v.sum / v.count) * 10) / 10,
        }))
        .sort((a, b) => b.count - a.count),
    }
  }

  // --- Analytics: QR, Funnels & AI ---
  const qrMap = new Map<string, number>()
  const moduleMap = new Map<string, number>()
  const localeMap = new Map<string, number>()
  const funnelMap = new Map<string, number>()
  const aiTopicMap = new Map<AiTopic, number>()
  let aiRequests = 0
  let aiErrors = 0
  let aiCostUsd = 0
  let aiLatencySum = 0
  let aiLatencyCount = 0

  for (const row of analyticsRows) {
    if (row.metricType === 'qr_scan') {
      const label = row.dimension.replace(/^src:/, '')
      qrMap.set(label, (qrMap.get(label) ?? 0) + row.count)
      if (row.locale !== 'all') {
        localeMap.set(row.locale, (localeMap.get(row.locale) ?? 0) + row.count)
      }
    } else if (row.metricType === 'module_view') {
      moduleMap.set(row.dimension, (moduleMap.get(row.dimension) ?? 0) + row.count)
      if (row.locale !== 'all') {
        localeMap.set(row.locale, (localeMap.get(row.locale) ?? 0) + row.count)
      }
    } else if (row.metricType === 'funnel') {
      funnelMap.set(row.dimension, (funnelMap.get(row.dimension) ?? 0) + row.count)
    } else if (row.metricType === 'ai_topic') {
      const topic = (row.dimension in AI_TOPIC_ACTION_MAP ? row.dimension : 'other') as AiTopic
      aiTopicMap.set(topic, (aiTopicMap.get(topic) ?? 0) + row.count)
    } else if (row.metricType === 'ai_usage') {
      if (row.dimension === 'cost_usd') {
        aiRequests += row.count
        aiCostUsd += row.valueSum
      } else if (row.dimension === 'latency_ms') {
        aiLatencyCount += row.count
        aiLatencySum += row.valueSum
      } else if (row.dimension === 'error') {
        aiErrors += row.count
      }
    }
  }

  const totalLocaleHits = Array.from(localeMap.values()).reduce((a, b) => a + b, 0)
  const analytics: InsightsAnalyticsSection = {
    qrScans: Array.from(qrMap.entries())
      .map(([source, count]) => ({ source, count }))
      .sort((a, b) => b.count - a.count)
      .slice(0, 12),
    moduleViews: Array.from(moduleMap.entries())
      .map(([path, count]) => ({ path, count }))
      .sort((a, b) => b.count - a.count)
      .slice(0, 12),
    localeBreakdown: Array.from(localeMap.entries())
      .map(([locale, count]) => ({
        locale,
        count,
        pct: totalLocaleHits > 0 ? Math.round((count / totalLocaleHits) * 100) : 0,
      }))
      .sort((a, b) => b.count - a.count),
    roomServiceFunnel: buildFunnelSteps([
      { key: 'rs_menu_view', label: 'Oda Servisini Açtı', count: funnelMap.get('rs_menu_view') ?? 0 },
      { key: 'rs_cart_add', label: 'Sepete Ekledi', count: funnelMap.get('rs_cart_add') ?? 0 },
      { key: 'rs_checkout_click', label: "Sipariş Ver'e Bastı", count: funnelMap.get('rs_checkout_click') ?? 0 },
      { key: 'rs_order_db', label: 'Tamamlanan Sipariş (DB)', count: currentOrderNonCancelledCount },
    ]),
    spaFunnel: buildFunnelSteps([
      { key: 'spa_view', label: 'Spa Sayfasını Görüntüledi', count: funnelMap.get('spa_view') ?? 0 },
      { key: 'spa_detail', label: 'Hizmet Detayını Açtı', count: funnelMap.get('spa_detail') ?? 0 },
      { key: 'spa_reserve_open', label: 'Rezervasyon Çekmecesini Açtı', count: funnelMap.get('spa_reserve_open') ?? 0 },
      { key: 'spa_contact_click', label: "Telefon / WhatsApp'a Tıkladı", count: funnelMap.get('spa_contact_click') ?? 0 },
    ]),
    restaurantFunnel: buildFunnelSteps([
      { key: 'restaurant_view', label: 'Restoranları Görüntüledi', count: funnelMap.get('restaurant_view') ?? 0 },
      { key: 'restaurant_detail', label: 'Restoran Detayını Açtı', count: funnelMap.get('restaurant_detail') ?? 0 },
      { key: 'restaurant_reserve_open', label: 'Rezervasyon Çekmecesini Açtı', count: funnelMap.get('restaurant_reserve_open') ?? 0 },
      { key: 'restaurant_contact_click', label: "Telefon / WhatsApp'a Tıkladı", count: funnelMap.get('restaurant_contact_click') ?? 0 },
    ]),
    aiTopics: Array.from(aiTopicMap.entries())
      .map(([topic, count]) => ({
        topic,
        count,
        ...AI_TOPIC_ACTION_MAP[topic],
      }))
      .sort((a, b) => b.count - a.count),
    aiUsage: {
      requests: aiRequests,
      errors: aiErrors,
      totalCostUsd: Math.round(aiCostUsd * 10000) / 10000,
      avgLatencyMs: aiLatencyCount > 0 ? Math.round(aiLatencySum / aiLatencyCount) : null,
    },
  }

  // --- Cached Weekly AI Summary ---
  let weeklyAiSummary: WeeklyAiSummary | null = null
  const rawSummary = aiSummaryMetaRows[0]?.value
  if (rawSummary) {
    try {
      weeklyAiSummary = JSON.parse(rawSummary) as WeeklyAiSummary
    } catch {
      weeklyAiSummary = null
    }
  }

  const ruleBasedSummaryText = buildRuleBasedExecutiveSummaryText({
    rangeDays,
    today,
    orders: ordersSection
      ? {
          count: ordersSection.count,
          revenue: ordersSection.revenue,
          revenueDeltaPct: ordersSection.revenueDeltaPct,
          avgDeliveryMinutes: ordersSection.deliverySla.avgMinutes,
          cancelledCount: ordersSection.cancelledCount,
        }
      : null,
    support: supportSection
      ? {
          count: supportSection.count,
          avgFirstResponseMinutes: supportSection.firstResponseSla.avgMinutes,
          avgResolutionMinutes: supportSection.resolutionSla.avgMinutes,
          topCategory: supportSection.categories[0]?.category ?? null,
        }
      : null,
    satisfaction: satisfactionSection
      ? {
          avgRating: satisfactionSection.avgRating,
          nps: satisfactionSection.nps.nps,
          reviewCount: satisfactionSection.count,
          pendingRecoveryCount: recoveryFeedbacks.length,
        }
      : null,
    topHotspotRoom: roomHotspots[0]
      ? { roomNumber: roomHotspots[0].roomNumber, count: roomHotspots[0].count }
      : null,
  })

  return {
    rangeDays,
    today,
    weekKey,
    radar: {
      recoveryFeedbacks,
      recoveryComplaints,
      roomHotspots,
      floorHotspots,
      slaAlerts,
    },
    orders: ordersSection,
    support: supportSection,
    satisfaction: satisfactionSection,
    analytics,
    ruleBasedSummaryText,
    weeklyAiSummary,
    aiSummaryConfigured: Boolean(
      process.env.GEMINI_API_KEY?.trim() || process.env.OPENAI_API_KEY?.trim()
    ),
  }
}
