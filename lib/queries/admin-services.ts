import 'server-only'
import { asc, eq, sql } from 'drizzle-orm'
import { db } from '@/lib/db'
import {
  barMenuCategories,
  barMenuItems,
  barMenuTemplateItems,
  barMenuTemplates,
  bars,
  menuCategories,
  menuItemImages,
  menuItems,
  menuTemplateItems,
  menuTemplates,
  restaurants,
  roomServiceCategories,
  roomServiceItems,
} from '@/lib/db/schema'
import { requireAdmin } from '@/lib/auth'
import type { RoomServiceCategory, RoomServiceItem } from '@/lib/types/room-service'

export async function getRestaurants() {
  await requireAdmin('/dashboard/services/restaurant')
  return db.select().from(restaurants).orderBy(asc(restaurants.orderIndex))
}

export async function getMenuTemplates(restaurantId: string) {
  await requireAdmin('/dashboard/services/restaurant')
  const templates = await db
    .select()
    .from(menuTemplates)
    .where(eq(menuTemplates.restaurantId, restaurantId))
    .orderBy(asc(menuTemplates.createdAt))

  const counts = await Promise.all(
    templates.map(async (t) => {
      const rows = await db
        .select({ count: sql<number>`count(*)::int` })
        .from(menuTemplateItems)
        .where(eq(menuTemplateItems.templateId, t.id))
      return { id: t.id, count: rows[0]?.count ?? 0 }
    })
  )
  const countMap = Object.fromEntries(counts.map((c) => [c.id, c.count]))
  return templates.map((t) => ({ ...t, itemCount: countMap[t.id] ?? 0 }))
}

export async function getRestaurantMenuAdmin() {
  await requireAdmin('/dashboard/services/restaurant')
  const [restaurantRows, allMenuItems, images, dbCategories] = await Promise.all([
    getRestaurants(),
    db.select().from(menuItems),
    db.select().from(menuItemImages),
    db.select().from(menuCategories).orderBy(asc(menuCategories.orderIndex)),
  ])

  const templatesByRestaurant = Object.fromEntries(
    await Promise.all(
      restaurantRows.map(async (r) => [r.id, await getMenuTemplates(r.id)])
    )
  )

  const imageMap = Object.fromEntries(images.map((i) => [i.itemId, i.proxyUrl]))
  const menuItemsTyped = allMenuItems.map((item) => ({
    ...item,
    image: imageMap[item.id] as string | undefined,
  }))

  return {
    restaurants: restaurantRows,
    menuItems: menuItemsTyped,
    templatesByRestaurant,
    categories: dbCategories,
  }
}

export async function getBars() {
  await requireAdmin('/dashboard/services/bars')
  return db.select().from(bars).orderBy(asc(bars.orderIndex))
}

export async function getBarMenuTemplates(barId: string) {
  await requireAdmin('/dashboard/services/bars')
  const templates = await db
    .select()
    .from(barMenuTemplates)
    .where(eq(barMenuTemplates.barId, barId))
    .orderBy(asc(barMenuTemplates.createdAt))

  const counts = await Promise.all(
    templates.map(async (t) => {
      const rows = await db
        .select({ count: sql<number>`count(*)::int` })
        .from(barMenuTemplateItems)
        .where(eq(barMenuTemplateItems.templateId, t.id))
      return { id: t.id, count: rows[0]?.count ?? 0 }
    })
  )
  const countMap = Object.fromEntries(counts.map((c) => [c.id, c.count]))
  return templates.map((t) => ({ ...t, itemCount: countMap[t.id] ?? 0 }))
}

export async function getBarMenuAdmin() {
  await requireAdmin('/dashboard/services/bars')
  const [barRows, itemRows, categoryRows] = await Promise.all([
    getBars(),
    db.select().from(barMenuItems).orderBy(asc(barMenuItems.orderIndex)),
    db.select().from(barMenuCategories).orderBy(asc(barMenuCategories.orderIndex)),
  ])

  const templatesByBar = Object.fromEntries(
    await Promise.all(
      barRows.map(async (b) => [b.id, await getBarMenuTemplates(b.id)])
    )
  )

  return {
    bars: barRows,
    items: itemRows,
    categories: categoryRows,
    templatesByBar,
  }
}

export async function getRoomServiceAdmin() {
  await requireAdmin('/dashboard/services/room-service')
  const [items, categories] = await Promise.all([
    db.select().from(roomServiceItems),
    db.select().from(roomServiceCategories).orderBy(asc(roomServiceCategories.orderIndex)),
  ])
  return {
    items: items as RoomServiceItem[],
    categories: categories as RoomServiceCategory[],
  }
}
