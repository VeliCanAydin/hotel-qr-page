export type AdminPagePermission = {
  href: string
  key: string
  label: string
  section: string
  description: string
}

// UI display labels for internal role/section keys (DB, JWT, and RBAC checks
// MUST continue using the English internal keys).
export const ROLE_DISPLAY_LABELS: Record<string, string> = {
  'Super Admin': 'Süper Yönetici',
  'Content Manager': 'İçerik Yöneticisi',
  'Service Manager': 'Hizmet Yöneticisi',
  'Guest Relations': 'Misafir İlişkileri',
  Unassigned: 'Atanmamış',
}

export const SECTION_DISPLAY_LABELS: Record<string, string> = {
  Core: 'Genel',
  Content: 'İçerik Yönetimi',
  Services: 'Hizmetler',
  Operations: 'Operasyon',
  Administration: 'Ayarlar',
}

export function getRoleDisplayLabel(roleName: string): string {
  return ROLE_DISPLAY_LABELS[roleName] ?? roleName
}

export function getSectionDisplayLabel(section: string): string {
  return SECTION_DISPLAY_LABELS[section] ?? section
}

export const ADMIN_PAGE_PERMISSIONS: AdminPagePermission[] = [
  {
    href: '/dashboard',
    key: 'dashboard',
    label: 'Kontrol Paneli',
    section: 'Core',
    description: 'Ana metrikler, hızlı bağlantılar ve canlı operasyon özeti.',
  },
  {
    href: '/dashboard/content',
    key: 'content-overview',
    label: 'İçerik Özeti',
    section: 'Content',
    description: 'Tüm misafir içeriklerini yönetmek için merkezi ekran.',
  },
  {
    href: '/dashboard/content/hotel-info',
    key: 'hotel-info',
    label: 'Otel Bilgileri',
    section: 'Content',
    description: 'İletişim, Wi-Fi ve giriş-çıkış politikaları.',
  },
  {
    href: '/dashboard/content/kids-care',
    key: 'kids-care',
    label: 'Çocuk Kulübü',
    section: 'Content',
    description: 'Çocuk kulübü hizmetleri, avantajları ve haftalık program.',
  },
  {
    href: '/dashboard/content/nearby-guide',
    key: 'nearby-guide',
    label: 'Yakın Çevre Rehberi',
    section: 'Content',
    description: 'Yakındaki temel ihtiyaç noktaları ve turistik yerler.',
  },
  {
    href: '/dashboard/content/beach-pools',
    key: 'beach-pools',
    label: 'Plaj ve Havuzlar',
    section: 'Content',
    description: 'Plaj ve havuz çalışma saatleri ile bilgilendirme metinleri.',
  },
  {
    href: '/dashboard/content/spa',
    key: 'spa',
    label: 'Spa',
    section: 'Content',
    description: 'Spa hizmetleri, fiyatlandırma ve rezervasyon kuralları.',
  },
  {
    href: '/dashboard/content/wellness',
    key: 'wellness',
    label: 'Wellness',
    section: 'Content',
    description: 'Fitness ve wellness aktivite içerikleri.',
  },
  {
    href: '/dashboard/content/translations',
    key: 'translations',
    label: 'Çeviriler',
    section: 'Content',
    description: 'Desteklenen tüm diller için misafir içerik çevirileri.',
  },
  {
    href: '/dashboard/services/restaurant',
    key: 'restaurant',
    label: 'Restoran Menüsü',
    section: 'Services',
    description: 'A-la-carte ve restoran menü yönetimi.',
  },
  {
    href: '/dashboard/services/bars',
    key: 'bars',
    label: 'Bar Menüsü',
    section: 'Services',
    description: 'Bar listesi, çalışma saatleri ve içecek menüleri.',
  },
  {
    href: '/dashboard/services/room-service',
    key: 'room-service',
    label: 'Oda Servisi',
    section: 'Services',
    description: 'Oda servisi ürün kataloğu, fiyatlandırma ve stok durumu.',
  },
  {
    href: '/dashboard/insights',
    key: 'insights',
    label: 'Analizler',
    section: 'Operations',
    description: 'Aksiyon radarı, SLA metrikleri, yönetici özeti ve QR analitiği.',
  },
  {
    href: '/dashboard/orders/room-service-orders',
    key: 'room-service-orders',
    label: 'Oda Servisi Siparişleri',
    section: 'Operations',
    description: 'Misafir siparişleri ve teslimat akışı.',
  },
  {
    href: '/dashboard/events/list',
    key: 'events',
    label: 'Etkinlikler',
    section: 'Operations',
    description: 'Otel etkinlikleri ve program yönetimi.',
  },
  {
    href: '/dashboard/guests/list',
    key: 'guests',
    label: 'Misafir Listesi',
    section: 'Operations',
    description: 'Rezervasyonlar ve check-in / check-out takibi.',
  },
  {
    href: '/dashboard/guests/feedback',
    key: 'guest-feedback',
    label: 'Misafir Geri Bildirimleri',
    section: 'Operations',
    description: 'Günlük misafir puanları, yorumlar ve takip notları.',
  },
  {
    href: '/dashboard/guests/support-requests',
    key: 'support-requests',
    label: 'Destek Talepleri',
    section: 'Operations',
    description: 'Misafir destek talepleri ve şikayet takibi.',
  },
  {
    href: '/dashboard/guests/notifications',
    key: 'notifications',
    label: 'Bildirimler',
    section: 'Operations',
    description: 'Konaklayan misafirlere özel anlık bildirim gönderimi.',
  },
  {
    href: '/dashboard/settings/access-control',
    key: 'access-control',
    label: 'Erişim Kontrolü',
    section: 'Administration',
    description: 'Personel rolleri, sayfa izinleri ve sistem sağlığı.',
  },
]

export type AdminRolePreset = {
  name: string
  description: string
  allowedPageKeys: string[]
  isSystem: boolean
}

export const DEFAULT_ADMIN_ROLE_PRESETS: AdminRolePreset[] = [
  {
    name: 'Super Admin',
    description: 'Tüm yönetim paneli sayfalarına ve personel yetkilerine tam erişim.',
    allowedPageKeys: ADMIN_PAGE_PERMISSIONS.map((page) => page.href),
    isSystem: true,
  },
  {
    name: 'Content Manager',
    description: 'Misafire dönük otel içeriklerini ve çevirileri yönetir.',
    allowedPageKeys: [
      '/dashboard',
      '/dashboard/content',
      '/dashboard/content/hotel-info',
      '/dashboard/content/kids-care',
      '/dashboard/content/nearby-guide',
      '/dashboard/content/beach-pools',
      '/dashboard/content/spa',
      '/dashboard/content/wellness',
      '/dashboard/content/translations',
    ],
    isSystem: true,
  },
  {
    name: 'Service Manager',
    description: 'Oda servisi, restoran/bar menüleri ve sipariş operasyonlarını yönetir.',
    allowedPageKeys: [
      '/dashboard',
      '/dashboard/services/restaurant',
      '/dashboard/services/bars',
      '/dashboard/services/room-service',
      '/dashboard/orders/room-service-orders',
      '/dashboard/insights',
    ],
    isSystem: true,
  },
  {
    name: 'Guest Relations',
    description: 'Misafir kayıtları, etkinlikler, geri bildirimler ve talep takibini yönetir.',
    allowedPageKeys: [
      '/dashboard',
      '/dashboard/events/list',
      '/dashboard/guests/list',
      '/dashboard/guests/feedback',
      '/dashboard/guests/support-requests',
      '/dashboard/guests/notifications',
      '/dashboard/insights',
    ],
    isSystem: true,
  },
]

export function getAdminPageByHref(pathname: string) {
  return [...ADMIN_PAGE_PERMISSIONS]
    .sort((left, right) => right.href.length - left.href.length)
    .find((page) => pathname === page.href || pathname.startsWith(`${page.href}/`))
}

export function getRolePreset(roleName: string) {
  return DEFAULT_ADMIN_ROLE_PRESETS.find((preset) => preset.name === roleName)
}

export function isDashboardPathAllowed(pathname: string, roleName: string) {
  const rolePreset = getRolePreset(roleName)

  if (!rolePreset) {
    return false
  }

  // Resolve the pathname to its owning page first, then require an exact
  // grant. A plain prefix check would make the '/dashboard' entry every
  // preset contains match *all* dashboard pages (fail open).
  const page = getAdminPageByHref(pathname)
  if (!page) {
    return false
  }

  return rolePreset.allowedPageKeys.includes(page.href)
}