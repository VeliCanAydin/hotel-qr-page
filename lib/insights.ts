// Pure operational intelligence & SLA calculations for /dashboard/insights.
// Framework-agnostic (no 'server-only') so bun test can unit-test every rule directly.

const HOTEL_HOUR_FORMATTER = new Intl.DateTimeFormat('en-GB', {
  timeZone: 'Europe/Istanbul',
  hour: '2-digit',
  hourCycle: 'h23',
})

const MAX_VALID_SLA_MINUTES = 7 * 24 * 60 // Ignore >7 day anomalies

export type DurationStats = {
  avgMinutes: number | null
  medianMinutes: number | null
  count: number
}

export function computeDurationStats(
  pairs: Array<{ start: Date; end: Date | null }>
): DurationStats {
  const durations: number[] = []
  for (const { start, end } of pairs) {
    if (!end) continue
    const diffMs = end.getTime() - start.getTime()
    if (!Number.isFinite(diffMs) || diffMs < 0) continue
    const mins = diffMs / 60_000
    if (mins > MAX_VALID_SLA_MINUTES) continue
    durations.push(mins)
  }

  if (durations.length === 0) {
    return { avgMinutes: null, medianMinutes: null, count: 0 }
  }

  durations.sort((a, b) => a - b)
  const sum = durations.reduce((acc, v) => acc + v, 0)
  const mid = Math.floor(durations.length / 2)
  const median =
    durations.length % 2 === 0
      ? (durations[mid - 1] + durations[mid]) / 2
      : durations[mid]

  return {
    avgMinutes: Math.round(sum / durations.length),
    medianMinutes: Math.round(median),
    count: durations.length,
  }
}

export type HourlyBucket = {
  hour: number
  label: string
  count: number
}

export function computeHourlyDistribution(dates: Date[]): HourlyBucket[] {
  const counts = Array.from({ length: 24 }, () => 0)
  for (const d of dates) {
    if (!(d instanceof Date) || Number.isNaN(d.getTime())) continue
    const hour = Number(HOTEL_HOUR_FORMATTER.format(d))
    if (Number.isInteger(hour) && hour >= 0 && hour < 24) {
      counts[hour] += 1
    }
  }
  return counts.map((count, hour) => ({
    hour,
    label: `${String(hour).padStart(2, '0')}:00`,
    count,
  }))
}

export type TopOrderedItem = {
  id: string
  name: string
  quantity: number
  revenue: number
}

export function computeTopOrderedItems(
  orders: Array<{ items: string; status: string }>,
  limit = 5
): TopOrderedItem[] {
  const byItem = new Map<string, TopOrderedItem>()

  for (const order of orders) {
    if (order.status === 'cancelled') continue
    let parsed: unknown
    try {
      parsed = JSON.parse(order.items)
    } catch {
      continue
    }
    if (!Array.isArray(parsed)) continue

    for (const raw of parsed) {
      if (!raw || typeof raw !== 'object') continue
      const item = raw as Record<string, unknown>
      const id = typeof item.id === 'string' && item.id ? item.id : String(item.name ?? '')
      const name = typeof item.name === 'string' && item.name ? item.name : id
      const quantity = typeof item.quantity === 'number' && Number.isFinite(item.quantity) ? item.quantity : 0
      const price = typeof item.price === 'number' && Number.isFinite(item.price) ? item.price : 0
      if (!id || quantity <= 0) continue

      const existing = byItem.get(id)
      if (existing) {
        existing.quantity += quantity
        existing.revenue += price * quantity
      } else {
        byItem.set(id, { id, name, quantity, revenue: price * quantity })
      }
    }
  }

  return Array.from(byItem.values())
    .sort((a, b) => b.quantity - a.quantity || b.revenue - a.revenue)
    .slice(0, limit)
    .map((item) => ({
      ...item,
      revenue: Math.round(item.revenue * 100) / 100,
    }))
}

export type CancellationReasonSummary = {
  reason: string
  cancelledBy: string
  count: number
}

export function computeCancellationReasons(
  orders: Array<{ status: string; cancellationReason: string; cancelledBy: string }>,
  limit = 5
): CancellationReasonSummary[] {
  const counts = new Map<string, CancellationReasonSummary>()

  for (const order of orders) {
    if (order.status !== 'cancelled') continue
    const reason = order.cancellationReason.trim() || 'Sebep belirtilmedi'
    const by = order.cancelledBy.trim() || 'unknown'
    const key = `${by}::${reason.toLowerCase()}`
    const existing = counts.get(key)
    if (existing) {
      existing.count += 1
    } else {
      counts.set(key, { reason, cancelledBy: by, count: 1 })
    }
  }

  return Array.from(counts.values())
    .sort((a, b) => b.count - a.count)
    .slice(0, limit)
}

export type RoomHotspot = {
  roomNumber: string
  floor: number | null
  count: number
  categories: string[]
  latestAt: string
}

export type FloorHotspot = {
  floor: number
  count: number
  rooms: string[]
}

export function detectMaintenanceHotspots(
  requests: Array<{ roomNumber: string; issueCategory: string; createdAt: Date }>,
  roomFloors: Map<string, number>,
  minCount = 2
): { rooms: RoomHotspot[]; floors: FloorHotspot[] } {
  const byRoom = new Map<
    string,
    { count: number; categories: Set<string>; latestAt: Date }
  >()
  const byFloor = new Map<number, { count: number; rooms: Set<string> }>()

  for (const req of requests) {
    const room = req.roomNumber.trim()
    if (!room) continue

    const existing = byRoom.get(room)
    if (existing) {
      existing.count += 1
      if (req.issueCategory) existing.categories.add(req.issueCategory)
      if (req.createdAt > existing.latestAt) existing.latestAt = req.createdAt
    } else {
      const categories = new Set<string>()
      if (req.issueCategory) categories.add(req.issueCategory)
      byRoom.set(room, { count: 1, categories, latestAt: req.createdAt })
    }

    const floor = roomFloors.get(room)
    if (typeof floor === 'number') {
      const floorEntry = byFloor.get(floor)
      if (floorEntry) {
        floorEntry.count += 1
        floorEntry.rooms.add(room)
      } else {
        byFloor.set(floor, { count: 1, rooms: new Set([room]) })
      }
    }
  }

  const rooms: RoomHotspot[] = Array.from(byRoom.entries())
    .filter(([, entry]) => entry.count >= minCount)
    .map(([roomNumber, entry]) => ({
      roomNumber,
      floor: roomFloors.get(roomNumber) ?? null,
      count: entry.count,
      categories: Array.from(entry.categories),
      latestAt: entry.latestAt.toISOString(),
    }))
    .sort((a, b) => b.count - a.count || b.latestAt.localeCompare(a.latestAt))

  const floors: FloorHotspot[] = Array.from(byFloor.entries())
    .filter(([, entry]) => entry.count >= minCount)
    .map(([floor, entry]) => ({
      floor,
      count: entry.count,
      rooms: Array.from(entry.rooms).sort(),
    }))
    .sort((a, b) => b.count - a.count)

  return { rooms, floors }
}

/** ISO week key (YYYY-Www) derived from a YYYY-MM-DD calendar date. */
export function getIsoWeekKey(dateStr: string): string {
  const [y, m, d] = dateStr.split('-').map(Number)
  if (!y || !m || !d) return 'unknown-week'
  const date = new Date(Date.UTC(y, m - 1, d))
  const dayNum = date.getUTCDay() || 7
  date.setUTCDate(date.getUTCDate() + 4 - dayNum)
  const yearStart = new Date(Date.UTC(date.getUTCFullYear(), 0, 1))
  const weekNo = Math.ceil(((date.getTime() - yearStart.getTime()) / 86_400_000 + 1) / 7)
  return `${date.getUTCFullYear()}-W${String(weekNo).padStart(2, '0')}`
}

export function computePercentDelta(current: number, previous: number): number | null {
  if (previous <= 0) return current > 0 ? 100 : null
  return Math.round(((current - previous) / previous) * 100)
}

export type WeeklyAiSummary = {
  weekKey: string
  generatedAt: string
  provider: 'gemini' | 'openai'
  reviewCount: number
  executiveBrief: string
  topPraise: string[]
  topComplaints: string[]
  recommendedActions: string[]
}

export type RuleBasedSummaryInput = {
  rangeDays: 7 | 30
  today: string
  orders?: {
    count: number
    revenue: number
    revenueDeltaPct: number | null
    avgDeliveryMinutes: number | null
    cancelledCount: number
  } | null
  support?: {
    count: number
    avgFirstResponseMinutes: number | null
    avgResolutionMinutes: number | null
    topCategory: string | null
  } | null
  satisfaction?: {
    avgRating: number | null
    nps: number | null
    reviewCount: number
    pendingRecoveryCount: number
  } | null
  topHotspotRoom?: { roomNumber: string; count: number } | null
}

export function buildRuleBasedExecutiveSummaryText(input: RuleBasedSummaryInput): string {
  const lines: string[] = [
    `Dosinia Luxury Resort — Yönetici Özeti (Son ${input.rangeDays} gün · ${input.today})`,
    '',
  ]

  if (input.orders) {
    const delta =
      input.orders.revenueDeltaPct !== null
        ? ` (önceki döneme göre ${input.orders.revenueDeltaPct >= 0 ? '+' : '-'}%${Math.abs(input.orders.revenueDeltaPct)})`
        : ''
    const sla =
      input.orders.avgDeliveryMinutes !== null
        ? ` · Ort. teslimat ${input.orders.avgDeliveryMinutes} dk`
        : ''
    lines.push(
      `• Oda Servisi: ${input.orders.count} sipariş · $${input.orders.revenue.toFixed(2)}${delta}${sla} · ${input.orders.cancelledCount} iptal`
    )
  }

  if (input.support) {
    const firstResp =
      input.support.avgFirstResponseMinutes !== null
        ? ` · Ort. ilk yanıt ${input.support.avgFirstResponseMinutes} dk`
        : ''
    const topCat = input.support.topCategory ? ` · En yoğun kategori: ${input.support.topCategory}` : ''
    lines.push(`• Destek ve Kat Hizmetleri: ${input.support.count} talep${firstResp}${topCat}`)
  }

  if (input.satisfaction) {
    const rating =
      input.satisfaction.avgRating !== null ? `${input.satisfaction.avgRating.toFixed(1)}/5` : '—'
    const nps =
      input.satisfaction.nps !== null
        ? `${input.satisfaction.nps > 0 ? '+' : ''}${input.satisfaction.nps}`
        : '—'
    lines.push(
      `• Misafir Memnuniyeti: ${rating} (${input.satisfaction.reviewCount} değerlendirme) · NPS ${nps} · ${input.satisfaction.pendingRecoveryCount} konaklayan misafir takip bekliyor`
    )
  }

  if (input.topHotspotRoom) {
    lines.push(
      `• Tekrarlayan Arıza: Oda ${input.topHotspotRoom.roomNumber} (14 günde ${input.topHotspotRoom.count} talep)`
    )
  }

  return lines.join('\n')
}
