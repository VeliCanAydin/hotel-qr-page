import { describe, expect, it } from 'bun:test'
import {
  ADMIN_PAGE_PERMISSIONS,
  DEFAULT_ADMIN_ROLE_PRESETS,
  getAdminPageByHref,
  isDashboardPathAllowed,
} from '@/lib/permissions'

describe('ADMIN_PAGE_PERMISSIONS and DEFAULT_ADMIN_ROLE_PRESETS', () => {
  it('ensures every preset allowedPageKeys entry exists in ADMIN_PAGE_PERMISSIONS', () => {
    const validHrefs = new Set(ADMIN_PAGE_PERMISSIONS.map((page) => page.href))

    for (const preset of DEFAULT_ADMIN_ROLE_PRESETS) {
      expect(preset.allowedPageKeys.length).toBeGreaterThan(0)
      for (const pageKey of preset.allowedPageKeys) {
        expect(validHrefs.has(pageKey)).toBe(true)
      }
    }
  })
})

describe('getAdminPageByHref', () => {
  it('resolves exact dashboard page paths', () => {
    expect(getAdminPageByHref('/dashboard')?.key).toBe('dashboard')
    expect(getAdminPageByHref('/dashboard/content')?.key).toBe('content-overview')
    expect(getAdminPageByHref('/dashboard/content/spa')?.key).toBe('spa')
    expect(getAdminPageByHref('/dashboard/settings/access-control')?.key).toBe('access-control')
  })

  it('resolves nested subpaths to the most specific owning page', () => {
    expect(getAdminPageByHref('/dashboard/guests/list/123')?.key).toBe('guests')
    expect(getAdminPageByHref('/dashboard/content/hotel-info/edit')?.key).toBe('hotel-info')
    expect(getAdminPageByHref('/dashboard/orders/room-service-orders/42')?.key).toBe(
      'room-service-orders'
    )
  })

  it('resolves unknown subpaths to nearest parent page and returns undefined for non-dashboard paths', () => {
    expect(getAdminPageByHref('/unknown')).toBeUndefined()
    expect(getAdminPageByHref('/admin/settings')).toBeUndefined()
    expect(getAdminPageByHref('/dashboard-extra')).toBeUndefined()
    expect(getAdminPageByHref('')).toBeUndefined()
    expect(getAdminPageByHref('/dashboard/nonexistent')?.key).toBe('dashboard')
    expect(getAdminPageByHref('/dashboard/content/spa-extra')?.key).toBe('content-overview')
  })
})

describe('isDashboardPathAllowed', () => {
  it('allows Super Admin across all dashboard pages and nested paths', () => {
    for (const page of ADMIN_PAGE_PERMISSIONS) {
      expect(isDashboardPathAllowed(page.href, 'Super Admin')).toBe(true)
    }
    expect(isDashboardPathAllowed('/dashboard/settings/access-control/roles', 'Super Admin')).toBe(
      true
    )
  })

  it('enforces Content Manager boundaries', () => {
    expect(isDashboardPathAllowed('/dashboard', 'Content Manager')).toBe(true)
    expect(isDashboardPathAllowed('/dashboard/content', 'Content Manager')).toBe(true)
    expect(isDashboardPathAllowed('/dashboard/content/translations', 'Content Manager')).toBe(true)
    expect(isDashboardPathAllowed('/dashboard/services/restaurant', 'Content Manager')).toBe(false)
    expect(isDashboardPathAllowed('/dashboard/guests/list', 'Content Manager')).toBe(false)
    expect(isDashboardPathAllowed('/dashboard/settings/access-control', 'Content Manager')).toBe(
      false
    )
  })

  it('enforces Service Manager boundaries', () => {
    expect(isDashboardPathAllowed('/dashboard', 'Service Manager')).toBe(true)
    expect(isDashboardPathAllowed('/dashboard/services/restaurant', 'Service Manager')).toBe(true)
    expect(isDashboardPathAllowed('/dashboard/services/bars', 'Service Manager')).toBe(true)
    expect(isDashboardPathAllowed('/dashboard/services/room-service', 'Service Manager')).toBe(true)
    expect(
      isDashboardPathAllowed('/dashboard/orders/room-service-orders/101', 'Service Manager')
    ).toBe(true)
    expect(isDashboardPathAllowed('/dashboard/content/spa', 'Service Manager')).toBe(false)
    expect(isDashboardPathAllowed('/dashboard/guests/feedback', 'Service Manager')).toBe(false)
  })

  it('enforces Guest Relations boundaries', () => {
    expect(isDashboardPathAllowed('/dashboard', 'Guest Relations')).toBe(true)
    expect(isDashboardPathAllowed('/dashboard/events/list', 'Guest Relations')).toBe(true)
    expect(isDashboardPathAllowed('/dashboard/guests/list/abc', 'Guest Relations')).toBe(true)
    expect(isDashboardPathAllowed('/dashboard/guests/feedback', 'Guest Relations')).toBe(true)
    expect(isDashboardPathAllowed('/dashboard/guests/support-requests', 'Guest Relations')).toBe(true)
    expect(isDashboardPathAllowed('/dashboard/guests/notifications', 'Guest Relations')).toBe(true)
    expect(isDashboardPathAllowed('/dashboard/orders/room-service-orders', 'Guest Relations')).toBe(
      false
    )
    expect(isDashboardPathAllowed('/dashboard/content/hotel-info', 'Guest Relations')).toBe(false)
  })

  it('fails closed for unknown paths and unknown roles', () => {
    expect(isDashboardPathAllowed('/unknown', 'Super Admin')).toBe(false)
    expect(isDashboardPathAllowed('/outside-dashboard', 'Super Admin')).toBe(false)
    expect(isDashboardPathAllowed('/dashboard-extra', 'Super Admin')).toBe(false)
    expect(isDashboardPathAllowed('', 'Super Admin')).toBe(false)
    expect(isDashboardPathAllowed('/dashboard', 'Unknown Role')).toBe(false)
    expect(isDashboardPathAllowed('/dashboard/content', '')).toBe(false)
  })
})
