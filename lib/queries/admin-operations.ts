import 'server-only'
import { and, count, desc, eq, gte, inArray, isNull, lte, ne, or, sql, sum } from 'drizzle-orm'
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
import { todayISO, toHotelDateISO } from '@/lib/dates'
import { OPEN_ORDER_STATUSES, calculateNps, type NpsSummary } from '@/lib/metrics'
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

export async function getAllGuestSupportRequestsForExport(
  maxRows = 5000
): Promise<GuestSupportRequest[]> {
  await requireAdmin('/dashboard/guests/support-requests')
  return db
    .select()
    .from(guestSupportRequests)
    .orderBy(desc(guestSupportRequests.createdAt))
    .limit(maxRows)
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

export type OperationalOverview = {
  orders: {
    activeCount: number
    pendingCount: number
    todayCount: number
    todayRevenue: number
  } | null
  support: {
    openCount: number
    inProgressCount: number
    openComplaintCount: number
  } | null
  guests: {
    inHouseCount: number
    arrivalsToday: number
    departuresToday: number
  } | null
  satisfaction: {
    avgRating: number | null
    nps: NpsSummary
    totalRecent: number
    pendingFollowUps: number
  } | null
}

function pendingFeedbackWhere() {
  return and(
    isNull(guestFeedbacks.staffResponseAt),
    or(
      lte(guestFeedbacks.overallRating, 3),
      sql`trim(${guestFeedbacks.negative}) <> ''`
    )
  )
}

export async function getOperationalOverview(
  allowedHrefs: Set<string>
): Promise<OperationalOverview> {
  await requireAdmin()

  const now = new Date()
  const today = toHotelDateISO(now)
  const todayStart = new Date(`${today}T00:00:00+03:00`)
  const thirtyDaysAgo = new Date(now.getTime() - 30 * 86400_000)

  const [orders, support, guests, satisfaction] = await Promise.all([
    allowedHrefs.has('/dashboard/orders/room-service-orders')
      ? Promise.all([
          db.$count(
            roomServiceOrders,
            inArray(roomServiceOrders.status, [...OPEN_ORDER_STATUSES])
          ),
          db.$count(roomServiceOrders, eq(roomServiceOrders.status, 'pending')),
          db
            .select({
              todayCount: count(),
              todayRevenue: sum(roomServiceOrders.totalAmount),
            })
            .from(roomServiceOrders)
            .where(
              and(
                gte(roomServiceOrders.createdAt, todayStart),
                ne(roomServiceOrders.status, 'cancelled')
              )
            ),
        ]).then(([activeCount, pendingCount, todayRows]) => ({
          activeCount,
          pendingCount,
          todayCount: Number(todayRows[0]?.todayCount ?? 0),
          todayRevenue: Number(todayRows[0]?.todayRevenue ?? 0),
        }))
      : Promise.resolve(null),

    allowedHrefs.has('/dashboard/guests/support-requests')
      ? Promise.all([
          db.$count(guestSupportRequests, eq(guestSupportRequests.status, 'open')),
          db.$count(guestSupportRequests, eq(guestSupportRequests.status, 'in-progress')),
          db.$count(
            guestSupportRequests,
            and(
              inArray(guestSupportRequests.status, ['open', 'in-progress']),
              eq(guestSupportRequests.requestType, 'complaint')
            )
          ),
        ]).then(([openCount, inProgressCount, openComplaintCount]) => ({
          openCount,
          inProgressCount,
          openComplaintCount,
        }))
      : Promise.resolve(null),

    allowedHrefs.has('/dashboard/guests/list')
      ? Promise.all([
          db.$count(
            reservations,
            and(
              ne(reservations.status, 'checked-out'),
              lte(reservations.checkIn, today),
              gte(reservations.checkOut, today)
            )
          ),
          db.$count(
            reservations,
            and(ne(reservations.status, 'checked-out'), eq(reservations.checkIn, today))
          ),
          db.$count(
            reservations,
            and(ne(reservations.status, 'checked-out'), eq(reservations.checkOut, today))
          ),
        ]).then(([inHouseCount, arrivalsToday, departuresToday]) => ({
          inHouseCount,
          arrivalsToday,
          departuresToday,
        }))
      : Promise.resolve(null),

    allowedHrefs.has('/dashboard/guests/feedback')
      ? Promise.all([
          db
            .select({
              overallRating: guestFeedbacks.overallRating,
              npsScore: guestFeedbacks.npsScore,
            })
            .from(guestFeedbacks)
            .where(gte(guestFeedbacks.createdAt, thirtyDaysAgo)),
          db.$count(guestFeedbacks, pendingFeedbackWhere()),
        ]).then(([recentRows, pendingFollowUps]) => {
          const totalRecent = recentRows.length
          const avgRating =
            totalRecent > 0
              ? Math.round(
                  (recentRows.reduce((acc, row) => acc + row.overallRating, 0) /
                    totalRecent) *
                    10
                ) / 10
              : null
          return {
            avgRating,
            nps: calculateNps(recentRows.map((row) => row.npsScore)),
            totalRecent,
            pendingFollowUps,
          }
        })
      : Promise.resolve(null),
  ])

  return { orders, support, guests, satisfaction }
}

export async function getSidebarBadgeCounts(
  allowedHrefs: Set<string>
): Promise<Record<string, number>> {
  await requireAdmin()

  try {
    const entries = await Promise.all([
      allowedHrefs.has('/dashboard/orders/room-service-orders')
        ? db
            .$count(roomServiceOrders, eq(roomServiceOrders.status, 'pending'))
            .then((n) => ['/dashboard/orders/room-service-orders', n] as const)
            .catch(() => null)
        : Promise.resolve(null),
      allowedHrefs.has('/dashboard/guests/support-requests')
        ? db
            .$count(guestSupportRequests, eq(guestSupportRequests.status, 'open'))
            .then((n) => ['/dashboard/guests/support-requests', n] as const)
            .catch(() => null)
        : Promise.resolve(null),
      allowedHrefs.has('/dashboard/guests/feedback')
        ? db
            .$count(guestFeedbacks, pendingFeedbackWhere())
            .then((n) => ['/dashboard/guests/feedback', n] as const)
            .catch(() => null)
        : Promise.resolve(null),
    ])

    const counts: Record<string, number> = {}
    for (const entry of entries) {
      if (entry) {
        counts[entry[0]] = entry[1]
      }
    }
    return counts
  } catch {
    return {}
  }
}
