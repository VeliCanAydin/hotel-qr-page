import { describe, expect, it } from 'bun:test'
import {
  classifyAiTopic,
  sanitizeQrSource,
  validateClientAnalyticsEvent,
} from '@/lib/analytics'

describe('sanitizeQrSource', () => {
  it('normalizes names into safe slugs and rejects empty/symbol-only strings', () => {
    expect(sanitizeQrSource('Pool Bar #2')).toBe('pool-bar-2')
    expect(sanitizeQrSource('  Room_304  ')).toBe('room_304')
    expect(sanitizeQrSource('!!!')).toBeNull()
    expect(sanitizeQrSource('')).toBeNull()
  })
})

describe('validateClientAnalyticsEvent', () => {
  it('accepts allowlisted qr_scan, module_view, and funnel events', () => {
    expect(
      validateClientAnalyticsEvent({
        metricType: 'qr_scan',
        dimension: 'src:Pool Bar',
        locale: 'tr',
      })
    ).toEqual({
      metricType: 'qr_scan',
      dimension: 'src:pool-bar',
      locale: 'tr',
      count: 1,
    })

    expect(
      validateClientAnalyticsEvent({
        metricType: 'module_view',
        dimension: '/spa',
        locale: 'en',
        count: 1,
      })
    ).toEqual({
      metricType: 'module_view',
      dimension: '/spa',
      locale: 'en',
      count: 1,
    })

    expect(
      validateClientAnalyticsEvent({
        metricType: 'funnel',
        dimension: 'rs_cart_add',
        locale: 'de',
        count: 2,
      })
    ).toEqual({
      metricType: 'funnel',
      dimension: 'rs_cart_add',
      locale: 'de',
      count: 2,
    })
  })

  it('rejects unknown metric types, non-allowlisted dimensions, invalid locales, and spoofed counts', () => {
    expect(
      validateClientAnalyticsEvent({
        metricType: 'ai_usage',
        dimension: 'cost_usd',
        locale: 'en',
      })
    ).toBeNull()

    expect(
      validateClientAnalyticsEvent({
        metricType: 'module_view',
        dimension: '/admin/secret',
        locale: 'en',
      })
    ).toBeNull()

    expect(
      validateClientAnalyticsEvent({
        metricType: 'funnel',
        dimension: 'arbitrary_event',
        locale: 'en',
      })
    ).toBeNull()

    expect(
      validateClientAnalyticsEvent({
        metricType: 'qr_scan',
        dimension: 'src:lobby',
        locale: 'fr',
      })
    ).toBeNull()

    expect(
      validateClientAnalyticsEvent({
        metricType: 'qr_scan',
        dimension: 'src:lobby',
        locale: 'en',
        count: 999,
      })
    ).toBeNull()
  })
})

describe('classifyAiTopic', () => {
  it('classifies multilingual guest questions across EN, TR, DE, and RU', () => {
    expect(classifyAiTopic('What is the Wi-Fi password?')).toBe('wifi')
    expect(classifyAiTopic('Havalimanı transferi ayarlayabilir misiniz?')).toBe('transfer')
    expect(classifyAiTopic('Gibt es glutenfreie Optionen im Restaurant?')).toBe('allergen')
    expect(classifyAiTopic('Во сколько открывается бассейн и пляж?')).toBe('pool_beach')
    expect(classifyAiTopic('Can I book a massage at the spa?')).toBe('spa_wellness')
    expect(classifyAiTopic('Çocuk kulübü saat kaçta?')).toBe('kids')
    expect(classifyAiTopic('What time is late check-out?')).toBe('checkout_policy')
    expect(classifyAiTopic('Hello, nice weather today!')).toBe('other')
  })
})
