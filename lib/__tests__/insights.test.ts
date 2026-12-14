import { describe, expect, it } from 'bun:test'
import {
  buildRuleBasedExecutiveSummaryText,
  computeCancellationReasons,
  computeDurationStats,
  computeHourlyDistribution,
  computePercentDelta,
  computeTopOrderedItems,
  detectMaintenanceHotspots,
  getIsoWeekKey,
} from '@/lib/insights'

describe('computeDurationStats', () => {
  it('computes average and median minutes while ignoring null, negative, and >7d outliers', () => {
    const base = new Date('2026-07-15T10:00:00Z')
    const stats = computeDurationStats([
      { start: base, end: new Date(base.getTime() + 10 * 60_000) },
      { start: base, end: new Date(base.getTime() + 20 * 60_000) },
      { start: base, end: new Date(base.getTime() + 60 * 60_000) },
      { start: base, end: null },
      { start: base, end: new Date(base.getTime() - 5 * 60_000) },
      { start: base, end: new Date(base.getTime() + 10 * 86_400_000) },
    ])
    expect(stats).toEqual({ avgMinutes: 30, medianMinutes: 20, count: 3 })
  })

  it('returns null stats when there are no valid pairs', () => {
    expect(computeDurationStats([])).toEqual({
      avgMinutes: null,
      medianMinutes: null,
      count: 0,
    })
  })
})

describe('computeHourlyDistribution', () => {
  it('buckets dates in Europe/Istanbul (+03:00) timezone', () => {
    // 20:30 UTC == 23:30 Istanbul; 21:15 UTC == 00:15 Istanbul
    const buckets = computeHourlyDistribution([
      new Date('2026-07-15T20:30:00Z'),
      new Date('2026-07-15T20:45:00Z'),
      new Date('2026-07-15T21:15:00Z'),
    ])
    expect(buckets.length).toBe(24)
    expect(buckets[23].count).toBe(2)
    expect(buckets[0].count).toBe(1)
  })
})

describe('computeTopOrderedItems & computeCancellationReasons', () => {
  it('aggregates non-cancelled items safely and ignores malformed JSON', () => {
    const top = computeTopOrderedItems([
      {
        status: 'delivered',
        items: JSON.stringify([
          { id: 'burger', name: 'Club Burger', price: 18, quantity: 2 },
          { id: 'cola', name: 'Cola', price: 5, quantity: 1 },
        ]),
      },
      {
        status: 'confirmed',
        items: JSON.stringify([{ id: 'burger', name: 'Club Burger', price: 18, quantity: 1 }]),
      },
      {
        status: 'cancelled',
        items: JSON.stringify([{ id: 'cola', name: 'Cola', price: 5, quantity: 99 }]),
      },
      { status: 'delivered', items: '{bad-json' },
    ])

    expect(top[0]).toEqual({ id: 'burger', name: 'Club Burger', quantity: 3, revenue: 54 })
    expect(top[1]).toEqual({ id: 'cola', name: 'Cola', quantity: 1, revenue: 5 })
  })

  it('groups cancellation reasons by actor and reason', () => {
    const reasons = computeCancellationReasons([
      { status: 'cancelled', cancellationReason: 'Too slow', cancelledBy: 'guest' },
      { status: 'cancelled', cancellationReason: 'too slow', cancelledBy: 'guest' },
      { status: 'cancelled', cancellationReason: '', cancelledBy: 'staff' },
      { status: 'delivered', cancellationReason: 'ignored', cancelledBy: 'staff' },
    ])
    expect(reasons[0].count).toBe(2)
    expect(reasons[0].cancelledBy).toBe('guest')
    expect(reasons[1].reason).toBe('Sebep belirtilmedi')
  })
})

describe('detectMaintenanceHotspots', () => {
  it('flags rooms and floors with >= 2 requests', () => {
    const floors = new Map([
      ['301', 3],
      ['302', 3],
      ['101', 1],
    ])
    const res = detectMaintenanceHotspots(
      [
        { roomNumber: '301', issueCategory: 'air-conditioning', createdAt: new Date('2026-07-10T10:00:00Z') },
        { roomNumber: '301', issueCategory: 'wifi', createdAt: new Date('2026-07-12T10:00:00Z') },
        { roomNumber: '302', issueCategory: 'wifi', createdAt: new Date('2026-07-11T10:00:00Z') },
        { roomNumber: '101', issueCategory: 'housekeeping', createdAt: new Date('2026-07-11T10:00:00Z') },
      ],
      floors,
      2
    )

    expect(res.rooms.length).toBe(1)
    expect(res.rooms[0].roomNumber).toBe('301')
    expect(res.rooms[0].floor).toBe(3)
    expect(res.rooms[0].count).toBe(2)
    expect(res.floors.length).toBe(1)
    expect(res.floors[0]).toEqual({ floor: 3, count: 3, rooms: ['301', '302'] })
  })
})

describe('getIsoWeekKey, computePercentDelta & executive summary', () => {
  it('formats ISO week keys and percentage deltas cleanly', () => {
    expect(getIsoWeekKey('2026-07-15')).toMatch(/^\d{4}-W\d{2}$/)
    expect(computePercentDelta(120, 100)).toBe(20)
    expect(computePercentDelta(80, 100)).toBe(-20)
    expect(computePercentDelta(0, 0)).toBeNull()
  })

  it('builds a readable plain-text executive summary', () => {
    const text = buildRuleBasedExecutiveSummaryText({
      rangeDays: 7,
      today: '2026-07-15',
      orders: {
        count: 42,
        revenue: 1250.5,
        revenueDeltaPct: 14,
        avgDeliveryMinutes: 26,
        cancelledCount: 2,
      },
      support: {
        count: 15,
        avgFirstResponseMinutes: 12,
        avgResolutionMinutes: 45,
        topCategory: 'housekeeping',
      },
      satisfaction: {
        avgRating: 4.7,
        nps: 68,
        reviewCount: 19,
        pendingRecoveryCount: 1,
      },
      topHotspotRoom: { roomNumber: '301', count: 3 },
    })

    expect(text).toContain('Yönetici Özeti (Son 7 gün · 2026-07-15)')
    expect(text).toContain('$1250.50 (önceki döneme göre +%14)')
    expect(text).toContain('NPS +68')
    expect(text).toContain('Oda 301 (14 günde 3 talep)')
  })
})
