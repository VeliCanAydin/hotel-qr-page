import 'server-only'
import { desc, eq } from 'drizzle-orm'
import { db } from '@/lib/db'
import { guestSupportRequests, roomServiceOrders } from '@/lib/db/schema'
import { getCurrentGuestReservation } from '@/lib/guest-session'
import type { RoomServiceOrder } from '@/lib/actions/room-service-orders'
import type { GuestSupportRequest } from '@/lib/actions/support-requests'

export async function getGuestRoomServiceOrders(
  reservationCode?: string
): Promise<RoomServiceOrder[]> {
  // Reservation code comes from the verified session, never from caller input.
  const code = reservationCode ?? (await getCurrentGuestReservation())?.reservationCode
  if (!code) return []

  return db
    .select()
    .from(roomServiceOrders)
    .where(eq(roomServiceOrders.reservationCode, code))
    .orderBy(desc(roomServiceOrders.createdAt))
}

export async function getGuestSupportRequests(
  reservationCode?: string
): Promise<GuestSupportRequest[]> {
  // Reservation code comes from the verified session, never from caller input.
  const code = reservationCode ?? (await getCurrentGuestReservation())?.reservationCode
  if (!code) return []

  return db
    .select()
    .from(guestSupportRequests)
    .where(eq(guestSupportRequests.reservationCode, code))
    .orderBy(desc(guestSupportRequests.createdAt))
}
