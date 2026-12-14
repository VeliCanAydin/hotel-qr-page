import { describe, expect, it } from 'bun:test'
import { nowHotelMinutes, todayISO, toHotelDateISO } from '@/lib/dates'

describe('toHotelDateISO', () => {
  it('converts UTC instants around the Europe/Istanbul (+03:00) midnight boundary', () => {
    expect(toHotelDateISO(new Date('2026-07-15T20:59:59Z'))).toBe('2026-07-15')
    expect(toHotelDateISO(new Date('2026-07-15T21:00:00Z'))).toBe('2026-07-16')
    expect(toHotelDateISO(new Date('2026-07-15T22:30:00Z'))).toBe('2026-07-16')
  })

  it('handles year boundaries in Europe/Istanbul timezone', () => {
    expect(toHotelDateISO(new Date('2025-12-31T20:59:59Z'))).toBe('2025-12-31')
    expect(toHotelDateISO(new Date('2025-12-31T21:00:00Z'))).toBe('2026-01-01')
  })
})

describe('todayISO', () => {
  it('returns today as YYYY-MM-DD', () => {
    expect(todayISO()).toMatch(/^\d{4}-\d{2}-\d{2}$/)
  })
})

describe('nowHotelMinutes', () => {
  it('returns an integer in 0..1439', () => {
    const minutes = nowHotelMinutes()
    expect(Number.isInteger(minutes)).toBe(true)
    expect(minutes).toBeGreaterThanOrEqual(0)
    expect(minutes).toBeLessThanOrEqual(1439)
  })
})
