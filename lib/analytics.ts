// Pure analytics allowlist, QR source sanitization, and 4-language AI topic classifier.
// Intentionally framework-agnostic (no 'server-only') so client & bun test can import it.

export const CLIENT_METRIC_TYPES = ['qr_scan', 'module_view', 'funnel'] as const
export type ClientMetricType = (typeof CLIENT_METRIC_TYPES)[number]

export const ALL_METRIC_TYPES = [
  ...CLIENT_METRIC_TYPES,
  'ai_topic',
  'ai_usage',
  'calorie_usage',
] as const
export type AnalyticsMetricType = (typeof ALL_METRIC_TYPES)[number]

export const ALLOWED_ANALYTICS_LOCALES = ['en', 'tr', 'de', 'ru'] as const
export type AnalyticsLocale = (typeof ALLOWED_ANALYTICS_LOCALES)[number]

export const ALLOWED_MODULE_DIMENSIONS = [
  '/restaurants',
  '/bars',
  '/spa',
  '/wellness',
  '/room-service',
  '/events',
  '/kids-care',
  '/beach-pools',
  '/nearby-guide',
  '/ai-assistant',
  '/calorie-tracker',
  '/feedback',
  '/hotel-info',
] as const

export const ALLOWED_FUNNEL_DIMENSIONS = [
  'rs_menu_view',
  'rs_cart_add',
  'rs_checkout_click',
  'spa_view',
  'spa_detail',
  'spa_reserve_open',
  'spa_contact_click',
  'restaurant_view',
  'restaurant_detail',
  'restaurant_reserve_open',
  'restaurant_contact_click',
] as const

const MODULE_SET = new Set<string>(ALLOWED_MODULE_DIMENSIONS)
const FUNNEL_SET = new Set<string>(ALLOWED_FUNNEL_DIMENSIONS)
const LOCALE_SET = new Set<string>(ALLOWED_ANALYTICS_LOCALES)

export function sanitizeQrSource(raw: string): string | null {
  const cleaned = raw
    .trim()
    .toLowerCase()
    .replace(/\s+/g, '-')
    .replace(/[^a-z0-9_-]/g, '')
    .replace(/-+/g, '-')
    .replace(/^[-_]+|[-_]+$/g, '')
    .slice(0, 40)

  return cleaned.length > 0 ? cleaned : null
}

export type ValidatedClientAnalyticsEvent = {
  metricType: ClientMetricType
  dimension: string
  locale: AnalyticsLocale
  count: number
}

export function validateClientAnalyticsEvent(input: unknown): ValidatedClientAnalyticsEvent | null {
  if (!input || typeof input !== 'object') return null
  const record = input as Record<string, unknown>
  const metricType = record.metricType
  const rawDimension = record.dimension
  const rawLocale = record.locale
  const rawCount = record.count ?? 1

  if (typeof metricType !== 'string' || typeof rawDimension !== 'string') return null
  if (typeof rawLocale !== 'string' || !LOCALE_SET.has(rawLocale)) return null
  if (typeof rawCount !== 'number' || !Number.isInteger(rawCount) || rawCount < 1 || rawCount > 10) {
    return null
  }

  const locale = rawLocale as AnalyticsLocale

  if (metricType === 'module_view') {
    if (!MODULE_SET.has(rawDimension)) return null
    return { metricType, dimension: rawDimension, locale, count: rawCount }
  }

  if (metricType === 'funnel') {
    if (!FUNNEL_SET.has(rawDimension)) return null
    return { metricType, dimension: rawDimension, locale, count: rawCount }
  }

  if (metricType === 'qr_scan') {
    const body = rawDimension.startsWith('src:') ? rawDimension.slice(4) : rawDimension
    const sanitized = sanitizeQrSource(body)
    if (!sanitized) return null
    return { metricType, dimension: `src:${sanitized}`, locale, count: rawCount }
  }

  return null
}

export const AI_TOPICS = [
  'wifi',
  'transfer',
  'pool_beach',
  'spa_wellness',
  'dining_bars',
  'kids',
  'room_service',
  'checkout_policy',
  'allergen',
  'events',
  'other',
] as const
export type AiTopic = (typeof AI_TOPICS)[number]

const TOPIC_PATTERNS: Array<{ topic: Exclude<AiTopic, 'other'>; pattern: RegExp }> = [
  {
    topic: 'wifi',
    pattern: /(wi-?fi|internet|password|şifre|sifre|wlan|passwort|вай-?фай|вайфай|интернет|парол)/i,
  },
  {
    topic: 'transfer',
    pattern: /(transfer|airport|taxi|shuttle|havaliman|havaalan|taksi|flughafen|трансфер|аэропорт|такси)/i,
  },
  {
    topic: 'allergen',
    pattern: /(allerg|gluten|vegan|vegetarian|lactose|halal|alerj|vejetaryen|helal|laktoz|аллерг|глютен|веган|вегетариан|халял)/i,
  },
  {
    topic: 'room_service',
    pattern: /(room\s*service|oda\s*servis|zimmerservice|обслуживание\s*номеров|в\s*номер|towel|havlu|handtuch|полотенц)/i,
  },
  {
    topic: 'spa_wellness',
    pattern: /(\bspa\b|massage|hamam|hammam|sauna|\bgym\b|fitness|wellness|masaj|массаж|саун|хаммам|фитнес|\bспа\b)/i,
  },
  {
    topic: 'kids',
    pattern: /(\bkids?\b|child|baby|babysit|aquapark|çocuk|cocuk|bebek|kinder|детск|ребен|ребён|малыш|няня)/i,
  },
  {
    topic: 'pool_beach',
    pattern: /(pool|beach|\bsea\b|swim|sunbed|cabana|havuz|plaj|deniz|şezlong|sezlong|strand|meer|бассейн|пляж|море|лежак)/i,
  },
  {
    topic: 'dining_bars',
    pattern: /(restaurant|\bbar\b|bars\b|dinner|lunch|breakfast|buffet|a\s*la\s*carte|cocktail|menu|restoran|kahvaltı|kahvalti|akşam\s*yemeği|menü|essen|frühstück|ресторан|бар|завтрак|обед|ужин|меню|коктейл)/i,
  },
  {
    topic: 'events',
    pattern: /(event|\bshow\b|party|music|animation|concert|etkinlik|animasyon|konser|veranstaltung|шоу|вечеринк|анимац|концерт|мероприят)/i,
  },
  {
    topic: 'checkout_policy',
    pattern: /(check-?out|check-?in|late\s+check|early\s+check|luggage|policy|çıkış|cikis|giriş|giris|valiz|bagaj|abreise|anreise|gepäck|выезд|заезд|чекаут|багаж)/i,
  },
]

export function classifyAiTopic(message: string): AiTopic {
  const normalized = message.trim()
  if (!normalized) return 'other'
  for (const entry of TOPIC_PATTERNS) {
    if (entry.pattern.test(normalized)) {
      return entry.topic
    }
  }
  return 'other'
}

export const AI_TOPIC_ACTION_MAP: Record<
  AiTopic,
  { label: string; actionLabel: string; href: string }
> = {
  wifi: {
    label: 'Wi-Fi ve İnternet',
    actionLabel: 'Otel Bilgilerini Düzenle',
    href: '/dashboard/content/hotel-info',
  },
  transfer: {
    label: 'Havalimanı ve Transfer',
    actionLabel: 'Çevre Rehberini Düzenle',
    href: '/dashboard/content/nearby-guide',
  },
  pool_beach: {
    label: 'Havuzlar ve Plaj',
    actionLabel: 'Plaj ve Havuzları Düzenle',
    href: '/dashboard/content/beach-pools',
  },
  spa_wellness: {
    label: 'Spa ve Wellness',
    actionLabel: 'Spa Bilgilerini Düzenle',
    href: '/dashboard/content/spa',
  },
  dining_bars: {
    label: 'Restoran ve Barlar',
    actionLabel: 'Restoranları Düzenle',
    href: '/dashboard/services/restaurant',
  },
  kids: {
    label: 'Çocuk Kulübü ve Aile',
    actionLabel: 'Çocuk Kulübünü Düzenle',
    href: '/dashboard/content/kids-care',
  },
  room_service: {
    label: 'Oda Servisi ve Havlu',
    actionLabel: 'Oda Servisini Düzenle',
    href: '/dashboard/services/room-service',
  },
  checkout_policy: {
    label: 'Giriş / Çıkış Politikaları',
    actionLabel: 'Politikaları Düzenle',
    href: '/dashboard/content/hotel-info',
  },
  allergen: {
    label: 'Alerjen ve Diyet',
    actionLabel: 'Menüleri İncele',
    href: '/dashboard/services/restaurant',
  },
  events: {
    label: 'Etkinlikler ve Eğlence',
    actionLabel: 'Etkinlikleri Yönet',
    href: '/dashboard/events/list',
  },
  other: {
    label: 'Genel Sorular',
    actionLabel: 'Misafirlere Bildirim Gönder',
    href: '/dashboard/guests/notifications',
  },
}
