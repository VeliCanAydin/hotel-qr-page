import { describe, expect, it } from 'bun:test'
import { calculateNps, isFeedbackPendingFollowUp, OPEN_ORDER_STATUSES } from '@/lib/metrics'

describe('OPEN_ORDER_STATUSES', () => {
  it('includes active statuses and excludes terminal statuses', () => {
    expect(OPEN_ORDER_STATUSES).toContain('pending')
    expect(OPEN_ORDER_STATUSES).toContain('confirmed')
    expect(OPEN_ORDER_STATUSES).toContain('on_the_way')
    expect(OPEN_ORDER_STATUSES as readonly string[]).not.toContain('delivered')
    expect(OPEN_ORDER_STATUSES as readonly string[]).not.toContain('cancelled')
  })
})

describe('calculateNps', () => {
  it('returns nps: null and total: 0 for empty or all-null inputs', () => {
    expect(calculateNps([])).toEqual({
      nps: null,
      promoters: 0,
      passives: 0,
      detractors: 0,
      total: 0,
    })
    expect(calculateNps([null, undefined, null])).toEqual({
      nps: null,
      promoters: 0,
      passives: 0,
      detractors: 0,
      total: 0,
    })
  })

  it('returns nps: 100 when all scores are 9 or 10', () => {
    expect(calculateNps([9, 10, 9, 10])).toEqual({
      nps: 100,
      promoters: 4,
      passives: 0,
      detractors: 0,
      total: 4,
    })
  })

  it('returns nps: -100 when all scores are 0 through 6', () => {
    expect(calculateNps([0, 3, 5, 6])).toEqual({
      nps: -100,
      promoters: 0,
      passives: 0,
      detractors: 4,
      total: 4,
    })
  })

  it('ignores null, undefined, NaN, and out-of-range values and rounds NPS accurately', () => {
    // 2 promoters (10, 9), 1 passive (8), 0 detractors -> (2 - 0) / 3 * 100 = 66.67 -> 67
    expect(calculateNps([10, 9, 8, null, undefined, -1, 11, Number.NaN])).toEqual({
      nps: 67,
      promoters: 2,
      passives: 1,
      detractors: 0,
      total: 3,
    })
  })
})

describe('isFeedbackPendingFollowUp', () => {
  it('returns true for rating <= 3 without staffResponseAt', () => {
    expect(
      isFeedbackPendingFollowUp({
        overallRating: 3,
        negative: '',
        staffResponseAt: null,
      })
    ).toBe(true)
    expect(
      isFeedbackPendingFollowUp({
        overallRating: 1,
        negative: '   ',
        staffResponseAt: null,
      })
    ).toBe(true)
  })

  it('returns false for rating <= 3 when staffResponseAt is set', () => {
    expect(
      isFeedbackPendingFollowUp({
        overallRating: 2,
        negative: 'Slow room service',
        staffResponseAt: new Date('2026-07-15T12:00:00Z'),
      })
    ).toBe(false)
  })

  it('returns true for rating 5 with non-empty negative feedback and no staffResponseAt', () => {
    expect(
      isFeedbackPendingFollowUp({
        overallRating: 5,
        negative: 'Pool towels ran out in the afternoon',
        staffResponseAt: null,
      })
    ).toBe(true)
  })

  it('returns false for rating 5 with whitespace-only negative feedback', () => {
    expect(
      isFeedbackPendingFollowUp({
        overallRating: 5,
        negative: '   \n\t  ',
        staffResponseAt: null,
      })
    ).toBe(false)
  })
})
