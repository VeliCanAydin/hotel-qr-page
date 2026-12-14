'use server'

import { db } from '@/lib/db'
import { roomServiceOrders, roomServiceItems } from '@/lib/db/schema'
import { verifyGuestToken, requireAdmin, GUEST_SESSION_COOKIE } from '@/lib/auth'
import { findActiveReservation } from '@/lib/reservations'
import { cookies } from 'next/headers'
import { after } from 'next/server'
import { eq, inArray } from 'drizzle-orm'
import { revalidatePath } from 'next/cache'
import { sendPushToAdminRoles, sendPushToReservation } from '@/lib/push'
import { orderStatusPush } from '@/lib/push-messages'

export type OrderItem = {
  id: string
  name: string
  price: number
  quantity: number
}

// `error` values are keys in the `errors` messages namespace — the client translates them.
export type CreateOrderResult =
  | { orderId: number }
  | { error: string; redirectTo?: string }

export async function createRoomServiceOrder(
  items: OrderItem[],
  note: string
): Promise<CreateOrderResult> {
  const cookieStore = await cookies()
  const token = cookieStore.get(GUEST_SESSION_COOKIE)?.value

  if (!token) {
    return { error: 'notAuthenticated', redirectTo: '/login?redirect=/room-service/cart' }
  }

  const guest = await verifyGuestToken(token)
  if (!guest) {
    return { error: 'sessionExpired', redirectTo: '/login?redirect=/room-service/cart' }
  }

  // The DB is the authority, not the token: this drops orders from guests who
  // were checked out mid-session, and delivers to the current room if the
  // guest moved after logging in.
  const reservation = await findActiveReservation(guest.reservationCode)
  if (!reservation) {
    return { error: 'stayEnded', redirectTo: '/login?redirect=/room-service/cart' }
  }

  if (!items.length) {
    return { error: 'cartEmpty' }
  }

  // Never trust client-side prices — rebuild every line from the catalog.
  const catalogRows = await db
    .select()
    .from(roomServiceItems)
    .where(inArray(roomServiceItems.id, items.map((item) => item.id)))
  const catalog = new Map(catalogRows.map((row) => [row.id, row]))

  const safeItems: OrderItem[] = []
  for (const item of items) {
    const catalogItem = catalog.get(item.id)
    if (!catalogItem || !catalogItem.isAvailable) {
      return { error: 'itemsUnavailable' }
    }
    const quantity = Math.min(Math.max(Math.trunc(item.quantity), 1), 99)
    safeItems.push({
      id: catalogItem.id,
      name: catalogItem.name,
      price: catalogItem.price,
      quantity,
    })
  }

  const totalAmount = safeItems.reduce((sum, item) => sum + item.price * item.quantity, 0)

  const [order] = await db
    .insert(roomServiceOrders)
    .values({
      reservationCode: reservation.reservationCode,
      roomNumber: reservation.roomNumber,
      guestSurname: reservation.surname,
      items: JSON.stringify(safeItems),
      totalAmount,
      note,
      status: 'pending',
    })
    .returning({ id: roomServiceOrders.id })

  after(async () => {
    await sendPushToAdminRoles(['Super Admin', 'Service Manager'], {
      title: 'Yeni Oda Servisi Siparişi',
      body: `Oda ${reservation.roomNumber} · $${totalAmount.toFixed(2)}`,
      url: '/dashboard/orders/room-service-orders',
    })
  })

  revalidatePath('/dashboard/orders/room-service-orders')
  revalidatePath('/[locale]/portal/room-service', 'page')
  return { orderId: order.id }
}

export type RoomServiceOrder = typeof roomServiceOrders.$inferSelect

export type OrderStatus = 'confirmed' | 'on_the_way' | 'delivered' | 'cancelled'

export async function updateOrderStatus(
  orderId: number,
  status: OrderStatus,
  cancellationReason?: string,
  cancelledBy: 'guest' | 'staff' = 'staff'
): Promise<void> {
  await requireAdmin('/dashboard/orders/room-service-orders')
  const now = new Date()
  const [order] = await db
    .update(roomServiceOrders)
    .set({
      status,
      ...(status === 'confirmed' ? { confirmedAt: now } : {}),
      ...(status === 'on_the_way' ? { onTheWayAt: now } : {}),
      ...(status === 'delivered' ? { deliveredAt: now } : {}),
      ...(status === 'cancelled'
        ? {
            cancelledAt: now,
            cancellationReason: cancellationReason ?? '',
            cancelledBy,
          }
        : {}),
    })
    .where(eq(roomServiceOrders.id, orderId))
    .returning()

  // Push after the response is sent — staff shouldn't wait on push-service HTTP.
  // The text is composed in the guest's language (reservations.locale).
  if (order) {
    after(async () => {
      const reservation = await findActiveReservation(order.reservationCode)
      await sendPushToReservation(
        order.reservationCode,
        orderStatusPush(reservation?.locale ?? 'en', status, order.id, cancellationReason)
      )
    })
  }

  revalidatePath('/dashboard/orders/room-service-orders')
  revalidatePath('/[locale]/portal/room-service', 'page')
}

export async function cancelGuestOrder(
  orderId: number,
  reason?: string
): Promise<{ success: true } | { error: string }> {
  const cookieStore = await cookies()
  const token = cookieStore.get(GUEST_SESSION_COOKIE)?.value

  if (!token) return { error: 'notAuthenticated' }

  const guest = await verifyGuestToken(token)
  if (!guest) return { error: 'sessionExpired' }

  const [order] = await db
    .select()
    .from(roomServiceOrders)
    .where(eq(roomServiceOrders.id, orderId))

  if (!order) return { error: 'orderNotFound' }
  if (order.reservationCode !== guest.reservationCode) return { error: 'unauthorized' }
  if (order.status !== 'pending') return { error: 'orderNotCancellable' }

  await db
    .update(roomServiceOrders)
    .set({
      status: 'cancelled',
      cancellationReason: reason ?? '',
      cancelledBy: 'guest',
      cancelledAt: new Date(),
    })
    .where(eq(roomServiceOrders.id, orderId))

  revalidatePath('/[locale]/portal/room-service', 'page')
  revalidatePath('/dashboard/orders/room-service-orders')
  return { success: true }
}
