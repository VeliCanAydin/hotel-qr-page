import 'server-only'
import { and, asc, eq } from 'drizzle-orm'
import { db } from '@/lib/db'
import {
  allergens,
  barMenuCategories,
  barMenuItems,
  bars,
  beachPoolsInfo,
  contentTranslations,
  events,
  hotelInfo,
  kidsActivities,
  kidsServiceItems,
  kidsServices,
  menuCategories,
  menuItems,
  nearbyGuideItems as nearbyGuideItemsTable,
  restaurants,
  roomServiceCategories,
  roomServiceItems,
  spaServices,
  wellnessServices,
} from '@/lib/db/schema'
import { requireAdmin } from '@/lib/auth'
import { LOCALES, type Locale } from '@/i18n/routing'
import { TRANSLATABLE_ENTITIES, type TranslatableEntityType } from '@/lib/i18n-entities'
import { nearbyGuideItems as seedNearbyGuideItems } from '@/lib/constants/nearby-guide'
import type { BeachPoolsInfoData } from '@/lib/types/beach-pools'
import type { HotelEvent } from '@/lib/types/events'
import type { HotelInfoData } from '@/lib/types/hotel-info'
import type { NearbyGuideIconKey, NearbyGuideItem, NearbyGuideSection } from '@/lib/types/nearby-guide'

const HOTEL_INFO_DEFAULTS: HotelInfoData = {
  phone: '',
  email: '',
  whatsapp: '',
  wifiName: '',
  wifiPassword: '',
  checkInStart: '',
  checkInEnd: '',
  checkOut: '',
  cancellationPolicy: '',
  aboutText: '',
}

const BEACH_POOLS_DEFAULTS: BeachPoolsInfoData = {
  beachDescription: '',
  beachOpenTime: null,
  beachCloseTime: null,
  beachNotes: '',
  mainPoolDescription: '',
  mainPoolOpenTime: null,
  mainPoolCloseTime: null,
  indoorPoolDescription: '',
  indoorPoolOpenTime: null,
  indoorPoolCloseTime: null,
  kidsPoolDescription: '',
  kidsPoolOpenTime: null,
  kidsPoolCloseTime: null,
  generalNotes: '',
}

export async function getHotelInfo(): Promise<HotelInfoData> {
  await requireAdmin('/dashboard/content/hotel-info')
  const [row] = await db.select().from(hotelInfo).where(eq(hotelInfo.id, 1)).limit(1)
  return row ?? HOTEL_INFO_DEFAULTS
}

export async function getBeachPoolsInfo(): Promise<BeachPoolsInfoData> {
  const [row] = await db.select().from(beachPoolsInfo).where(eq(beachPoolsInfo.id, 1)).limit(1)
  return row ?? BEACH_POOLS_DEFAULTS
}

export async function getSpaServices() {
  return db.select().from(spaServices).orderBy(asc(spaServices.orderIndex))
}

export async function getWellnessServices() {
  return db.select().from(wellnessServices).orderBy(asc(wellnessServices.orderIndex))
}

export async function getNearbyGuideItems(): Promise<NearbyGuideItem[]> {
  const rows = await db
    .select()
    .from(nearbyGuideItemsTable)
    .orderBy(asc(nearbyGuideItemsTable.section), asc(nearbyGuideItemsTable.orderIndex), asc(nearbyGuideItemsTable.name))

  if (rows.length === 0) {
    return seedNearbyGuideItems
  }

  return rows.map((row) => ({
    id: row.id,
    name: row.name,
    distance: row.distance,
    eta: row.eta,
    note: row.note,
    phone: row.phone ?? null,
    mapQuery: row.mapQuery,
    tone: row.tone,
    section: row.section as NearbyGuideSection,
    iconKey: row.iconKey as NearbyGuideIconKey,
    orderIndex: row.orderIndex,
  }))
}

const DAYS = ['Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday', 'Sunday']

export async function getKidsCareAdminData() {
  await requireAdmin('/dashboard/content/kids-care')
  const [services, items, activityRows] = await Promise.all([
    db.select().from(kidsServices).orderBy(asc(kidsServices.orderIndex)),
    db.select().from(kidsServiceItems).orderBy(asc(kidsServiceItems.orderIndex)),
    db.select().from(kidsActivities).orderBy(asc(kidsActivities.orderIndex)),
  ])

  const itemsByService: Record<string, { id: string; serviceId: string; trigger: string; content: string; orderIndex: number }[]> = {}
  for (const item of items) {
    if (!itemsByService[item.serviceId]) itemsByService[item.serviceId] = []
    itemsByService[item.serviceId].push(item)
  }

  const scheduleByService: Record<string, { day: string; activities: { id: number; time: string; event: string }[] }[]> = {}
  for (const service of services) {
    const serviceRows = activityRows.filter((r) => r.serviceId === service.id)
    scheduleByService[service.id] = DAYS.map((day) => ({
      day,
      activities: serviceRows
        .filter((r) => r.day === day)
        .map((r) => ({ id: r.id, time: r.time, event: r.event })),
    }))
  }

  return { services, itemsByService, scheduleByService }
}

export async function getEventsAdmin(): Promise<HotelEvent[]> {
  await requireAdmin('/dashboard/events/list')
  const rows = await db.select().from(events).orderBy(asc(events.date))
  return rows.map((e) => ({
    ...e,
    category: e.category as HotelEvent['category'],
    color: e.color ?? undefined,
  }))
}

// ── Translations Admin Query ───────────────────────────────────────────────────

const TRANSLATIONS_PAGE_HREF = '/dashboard/content/translations'
const TARGET_LOCALES = LOCALES.filter((locale) => locale !== 'en')

export type TranslationSourceRow = {
  entityId: string
  entityLabel: string
  fields: Array<{ field: string; source: string; value: string }>
}

type SourceRecord = { id: string; label: string; values: Record<string, string> }
const str = (value: unknown) => (value == null ? '' : String(value))

const ENTITY_SOURCES: Record<TranslatableEntityType, () => Promise<SourceRecord[]>> = {
  hotel_info: async () => {
    const [row] = await db.select().from(hotelInfo).limit(1)
    if (!row) return []
    return [{
      id: '1',
      label: 'Hotel Information',
      values: { cancellationPolicy: row.cancellationPolicy, aboutText: row.aboutText },
    }]
  },
  beach_pools_info: async () => {
    const [row] = await db.select().from(beachPoolsInfo).limit(1)
    if (!row) return []
    return [{
      id: '1',
      label: 'Beach & Pools',
      values: {
        beachDescription: row.beachDescription,
        beachNotes: row.beachNotes,
        mainPoolDescription: row.mainPoolDescription,
        indoorPoolDescription: row.indoorPoolDescription,
        kidsPoolDescription: row.kidsPoolDescription,
        generalNotes: row.generalNotes,
      },
    }]
  },
  spa_service: async () => {
    const rows = await db.select().from(spaServices).orderBy(asc(spaServices.orderIndex))
    return rows.map((row) => ({
      id: row.id,
      label: row.name,
      values: { name: row.name, description: row.description, tags: row.tags },
    }))
  },
  wellness_service: async () => {
    const rows = await db.select().from(wellnessServices).orderBy(asc(wellnessServices.orderIndex))
    return rows.map((row) => ({
      id: row.id,
      label: row.name,
      values: { name: row.name, description: row.description },
    }))
  },
  restaurant: async () => {
    const rows = await db.select().from(restaurants).orderBy(asc(restaurants.orderIndex))
    return rows.map((row) => ({
      id: row.id,
      label: row.name,
      values: { name: row.name, cuisine: row.cuisine, description: row.description },
    }))
  },
  menu_item: async () => {
    const restaurantRows = await db.select({ id: restaurants.id, name: restaurants.name }).from(restaurants)
    const restaurantNames = new Map(restaurantRows.map((row) => [row.id, row.name]))
    const rows = await db
      .select()
      .from(menuItems)
      .orderBy(asc(menuItems.restaurantId), asc(menuItems.category), asc(menuItems.name))
    return rows.map((row) => ({
      id: row.id,
      label: `${row.name} — ${restaurantNames.get(row.restaurantId) ?? row.restaurantId}`,
      values: { name: row.name, description: row.description },
    }))
  },
  bar: async () => {
    const rows = await db.select().from(bars).orderBy(asc(bars.orderIndex))
    return rows.map((row) => ({
      id: row.id,
      label: row.name,
      values: { name: row.name, description: row.description, highlights: row.highlights },
    }))
  },
  bar_menu_item: async () => {
    const barRows = await db.select({ id: bars.id, name: bars.name }).from(bars)
    const barNames = new Map(barRows.map((row) => [row.id, row.name]))
    const rows = await db
      .select()
      .from(barMenuItems)
      .orderBy(asc(barMenuItems.barId), asc(barMenuItems.category), asc(barMenuItems.orderIndex))
    return rows.map((row) => ({
      id: row.id,
      label: `${row.name} — ${barNames.get(row.barId) ?? row.barId}`,
      values: { name: row.name, description: row.description },
    }))
  },
  bar_menu_category: async () => {
    const rows = await db.select().from(barMenuCategories).orderBy(asc(barMenuCategories.orderIndex))
    return rows.map((row) => ({
      id: row.id,
      label: row.label,
      values: { label: row.label },
    }))
  },
  room_service_item: async () => {
    const rows = await db
      .select()
      .from(roomServiceItems)
      .orderBy(asc(roomServiceItems.category), asc(roomServiceItems.name))
    return rows.map((row) => ({
      id: row.id,
      label: row.name,
      values: { name: row.name, description: row.description },
    }))
  },
  event: async () => {
    const rows = await db.select().from(events).orderBy(asc(events.date), asc(events.startTime))
    return rows.map((row) => ({
      id: row.id,
      label: `${row.title} (${row.date})`,
      values: { title: row.title, description: row.description, location: row.location },
    }))
  },
  nearby_guide_item: async () => {
    const rows = await db.select().from(nearbyGuideItemsTable).orderBy(asc(nearbyGuideItemsTable.orderIndex))
    return rows.map((row) => ({
      id: row.id,
      label: row.name,
      values: { name: row.name, note: row.note, distance: row.distance, eta: row.eta },
    }))
  },
  kids_service: async () => {
    const rows = await db.select().from(kidsServices).orderBy(asc(kidsServices.orderIndex))
    return rows.map((row) => ({
      id: row.id,
      label: row.title,
      values: { title: row.title, description: row.description },
    }))
  },
  kids_service_item: async () => {
    const rows = await db.select().from(kidsServiceItems).orderBy(asc(kidsServiceItems.serviceId), asc(kidsServiceItems.orderIndex))
    return rows.map((row) => ({
      id: row.id,
      label: row.trigger,
      values: { trigger: row.trigger, content: row.content },
    }))
  },
  kids_activity: async () => {
    const rows = await db.select().from(kidsActivities).orderBy(asc(kidsActivities.day), asc(kidsActivities.orderIndex))
    return rows.map((row) => ({
      id: String(row.id),
      label: `${row.day} ${row.time}`,
      values: { event: row.event },
    }))
  },
  menu_category: async () => {
    const rows = await db.select().from(menuCategories).orderBy(asc(menuCategories.orderIndex))
    return rows.map((row) => ({
      id: row.id,
      label: row.label,
      values: { label: row.label },
    }))
  },
  room_service_category: async () => {
    const rows = await db.select().from(roomServiceCategories).orderBy(asc(roomServiceCategories.orderIndex))
    return rows.map((row) => ({
      id: row.id,
      label: row.label,
      values: { label: row.label },
    }))
  },
  allergen: async () => {
    const rows = await db.select().from(allergens).orderBy(asc(allergens.orderIndex))
    return rows.map((row) => ({
      id: row.id,
      label: row.label,
      values: { label: row.label },
    }))
  },
}

function assertEntityType(entityType: string): asserts entityType is TranslatableEntityType {
  if (!(entityType in TRANSLATABLE_ENTITIES)) {
    throw new Error(`Unknown translatable entity type: ${entityType}`)
  }
}

function assertTargetLocale(locale: string): asserts locale is Locale {
  if (!(TARGET_LOCALES as readonly string[]).includes(locale)) {
    throw new Error(`Unsupported target locale: ${locale}`)
  }
}

export async function getTranslationEntriesQuery(
  entityType: string,
  locale: string,
): Promise<TranslationSourceRow[]> {
  await requireAdmin(TRANSLATIONS_PAGE_HREF)
  assertEntityType(entityType)
  assertTargetLocale(locale)

  const [sourceRows, translationRows] = await Promise.all([
    ENTITY_SOURCES[entityType](),
    db
      .select({
        entityId: contentTranslations.entityId,
        field: contentTranslations.field,
        value: contentTranslations.value,
      })
      .from(contentTranslations)
      .where(and(eq(contentTranslations.entityType, entityType), eq(contentTranslations.locale, locale))),
  ])

  const translated = new Map<string, string>()
  for (const row of translationRows) {
    translated.set(`${row.entityId}::${row.field}`, row.value)
  }

  const fields = TRANSLATABLE_ENTITIES[entityType].fields
  return sourceRows.map((row) => ({
    entityId: row.id,
    entityLabel: row.label,
    fields: fields.map((field) => ({
      field,
      source: str(row.values[field]),
      value: translated.get(`${row.id}::${field}`) ?? '',
    })),
  }))
}
