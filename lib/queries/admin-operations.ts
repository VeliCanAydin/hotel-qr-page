import 'server-only'
import { and, count, desc, eq, gte, lte, ne } from 'drizzle-orm'
import { db } from '@/lib/db'
import {
  adminNotifications,
  adminUsers,
  events,
  guestFeedbacks,
  guestSupportRequests,
  kidsActivities,
  menuItems,
  pushSubscriptions,
  reservations,
  roomServiceItems,
  roomServiceOrders,
} from '@/lib/db/schema'
import { requireAdmin } from '@/lib/auth'
import { todayISO } from '@/lib/dates'
import type { Reservation } from '@/lib/types/reservations'
import type { RoomServiceOrder } from '@/lib/actions/room-service-orders'
import type { GuestSupportRequest } from '@/lib/actions/support-requests'
import type { NotificationRecipient, SentNotification } from '@/lib/actions/admin-notifications'
import type { GuestFeedback } from '@/lib/actions/feedback'

export async function getAdminUserById(userId: number) {
  const rows = await db.select().from(adminUsers).where(eq(adminUsers.id, userId)).limit(1)
  return rows[0] ?? null
}

export async function getDashboardStats() {
  await requireAdmin()
  const [roomServiceRows, menuItemRows, eventRows, kidsActivityCount] = await Promise.all([
    db.select({ category: roomServiceItems.category }).from(roomServiceItems),
    db.select({ id: menuItems.id }).from(menuItems),
    db.select({ date: events.date }).from(events),
    db.$count(kidsActivities, ne(kidsActivities.event, 'Closed')),
  ])
  return { roomServiceRows, menuItemRows, eventRows, kidsActivityCount }
}

export async function getRoomServiceOrders(limit = 100): Promise<RoomServiceOrder[]> {
  await requireAdmin('/dashboard/orders/room-service-orders')
  return db
    .select()
    .from(roomServiceOrders)
    .orderBy(desc(roomServiceOrders.createdAt))
    .limit(limit)
}

export async function countRoomServiceOrders(): Promise<number> {
  await requireAdmin('/dashboard/orders/room-service-orders')
  return db.$count(roomServiceOrders)
}

export async function getGuestSupportRequests(limit = 100): Promise<GuestSupportRequest[]> {
  await requireAdmin('/dashboard/guests/support-requests')
  try {
    return await db
      .select()
      .from(guestSupportRequests)
      .orderBy(desc(guestSupportRequests.createdAt))
      .limit(limit)
  } catch (err) {
    console.error('[getGuestSupportRequests] failed:', err)
    return []
  }
}

export async function countGuestSupportRequests(): Promise<number> {
  await requireAdmin('/dashboard/guests/support-requests')
  return db.$count(guestSupportRequests)
}

export async function getGuestFeedbacks(): Promise<GuestFeedback[]> {
  await requireAdmin('/dashboard/guests/feedback')
  return db.select().from(guestFeedbacks).orderBy(desc(guestFeedbacks.createdAt))
}

export async function getReservations(): Promise<Reservation[]> {
  await requireAdmin('/dashboard/guests/list')
  return db
    .select()
    .from(reservations)
    .orderBy(desc(reservations.checkIn))
}

export async function getNotificationRecipients(): Promise<NotificationRecipient[]> {
  await requireAdmin('/dashboard/guests/notifications')

  const today = todayISO()
  return db
    .select({
      reservationCode: reservations.reservationCode,
      roomNumber: reservations.roomNumber,
      guestName: reservations.guestName,
      surname: reservations.surname,
      locale: reservations.locale,
      deviceCount: count(pushSubscriptions.id),
    })
    .from(reservations)
    .leftJoin(
      pushSubscriptions,
      eq(pushSubscriptions.reservationCode, reservations.reservationCode)
    )
    .where(
      and(
        ne(reservations.status, 'checked-out'),
        lte(reservations.checkIn, today),
        gte(reservations.checkOut, today)
      )
    )
    .groupBy(reservations.id)
    .orderBy(reservations.roomNumber)
}

export async function getNotificationHistory(): Promise<SentNotification[]> {
  await requireAdmin('/dashboard/guests/notifications')
  return db
    .select()
    .from(adminNotifications)
    .orderBy(desc(adminNotifications.createdAt))
    .limit(50)
}
