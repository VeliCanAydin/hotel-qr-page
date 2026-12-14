// Web push sender. Server-only module, deliberately NOT a server action —
// exposing send helpers as actions would let anyone push to any reservation.
import 'server-only'
import webpush from 'web-push'
import { and, eq, gte, inArray, lte, ne } from 'drizzle-orm'
import { db } from '@/lib/db'
import { adminPushSubscriptions, pushSubscriptions, reservations } from '@/lib/db/schema'
import { todayISO } from '@/lib/dates'

export type PushPayload = {
  title: string
  body: string
  url: string
}

let vapidConfigured: boolean | null = null

function ensureVapid(): boolean {
  if (vapidConfigured !== null) return vapidConfigured
  const publicKey = process.env.NEXT_PUBLIC_VAPID_PUBLIC_KEY
  const privateKey = process.env.VAPID_PRIVATE_KEY
  const subject = process.env.VAPID_SUBJECT
  if (!publicKey || !privateKey || !subject) {
    console.warn('[push] VAPID env vars missing — push notifications disabled')
    vapidConfigured = false
    return false
  }
  webpush.setVapidDetails(subject, publicKey, privateKey)
  vapidConfigured = true
  return true
}

/** Sends to every device subscribed for the stay. Never throws — push is a
 *  best-effort side effect of staff actions. Expired subscriptions (404/410
 *  from the push service) are pruned. Returns the number of devices the
 *  notification was actually delivered to. */
export async function sendPushToReservation(
  reservationCode: string,
  payload: PushPayload
): Promise<number> {
  try {
    if (!ensureVapid()) return 0

    const subscriptions = await db
      .select()
      .from(pushSubscriptions)
      .where(eq(pushSubscriptions.reservationCode, reservationCode))
    if (!subscriptions.length) return 0

    const body = JSON.stringify(payload)
    const gone: number[] = []
    let sent = 0

    await Promise.allSettled(
      subscriptions.map(async (sub) => {
        try {
          await webpush.sendNotification(
            { endpoint: sub.endpoint, keys: { p256dh: sub.p256dh, auth: sub.auth } },
            body
          )
          sent++
        } catch (err) {
          const statusCode = (err as { statusCode?: number }).statusCode
          if (statusCode === 404 || statusCode === 410) {
            gone.push(sub.id)
          } else {
            console.error(`[push] send failed for ${reservationCode}:`, err)
          }
        }
      })
    )

    if (gone.length) {
      await db.delete(pushSubscriptions).where(inArray(pushSubscriptions.id, gone))
    }
    return sent
  } catch (err) {
    console.error('[push] sendPushToReservation failed:', err)
    return 0
  }
}

/** Broadcasts a hotel-wide announcement (new event, event reminder) to every
 *  device of every in-house guest. `payloads` is keyed by locale — each device
 *  gets the text matching its reservation's language, falling back to `en`.
 *  Never throws; expired subscriptions are pruned like in the targeted send.
 *  Returns the number of devices the notification was delivered to. */
export async function sendPushToActiveGuests(
  payloads: Partial<Record<string, PushPayload>>
): Promise<number> {
  try {
    if (!ensureVapid()) return 0

    const today = todayISO()
    const rows = await db
      .select({
        id: pushSubscriptions.id,
        endpoint: pushSubscriptions.endpoint,
        p256dh: pushSubscriptions.p256dh,
        auth: pushSubscriptions.auth,
        locale: reservations.locale,
      })
      .from(pushSubscriptions)
      .innerJoin(
        reservations,
        eq(pushSubscriptions.reservationCode, reservations.reservationCode)
      )
      .where(
        and(
          ne(reservations.status, 'checked-out'),
          lte(reservations.checkIn, today),
          gte(reservations.checkOut, today)
        )
      )
    if (!rows.length) return 0

    const gone: number[] = []
    let sent = 0

    await Promise.allSettled(
      rows.map(async (sub) => {
        const payload = payloads[sub.locale] ?? payloads.en
        if (!payload) return
        try {
          await webpush.sendNotification(
            { endpoint: sub.endpoint, keys: { p256dh: sub.p256dh, auth: sub.auth } },
            JSON.stringify(payload)
          )
          sent++
        } catch (err) {
          const statusCode = (err as { statusCode?: number }).statusCode
          if (statusCode === 404 || statusCode === 410) {
            gone.push(sub.id)
          } else {
            console.error('[push] broadcast send failed:', err)
          }
        }
      })
    )

    if (gone.length) {
      await db.delete(pushSubscriptions).where(inArray(pushSubscriptions.id, gone))
    }
    return sent
  } catch (err) {
    console.error('[push] sendPushToActiveGuests failed:', err)
    return 0
  }
}

/** Sends a staff alert to every subscribed device belonging to the given admin
 *  roles. Never throws — push is a best-effort side effect. Expired
 *  subscriptions (404/410 from the push service) are pruned. Returns the
 *  number of devices the notification was actually delivered to. */
export async function sendPushToAdminRoles(
  roleNames: string[],
  payload: PushPayload
): Promise<number> {
  try {
    if (!ensureVapid() || !roleNames.length) return 0

    const subscriptions = await db
      .select()
      .from(adminPushSubscriptions)
      .where(inArray(adminPushSubscriptions.roleName, roleNames))
    if (!subscriptions.length) return 0

    const body = JSON.stringify(payload)
    const gone: number[] = []
    let sent = 0

    await Promise.allSettled(
      subscriptions.map(async (sub) => {
        try {
          await webpush.sendNotification(
            { endpoint: sub.endpoint, keys: { p256dh: sub.p256dh, auth: sub.auth } },
            body
          )
          sent++
        } catch (err) {
          const statusCode = (err as { statusCode?: number }).statusCode
          if (statusCode === 404 || statusCode === 410) {
            gone.push(sub.id)
          } else {
            console.error(`[push] admin send failed for role ${sub.roleName}:`, err)
          }
        }
      })
    )

    if (gone.length) {
      await db.delete(adminPushSubscriptions).where(inArray(adminPushSubscriptions.id, gone))
    }
    return sent
  } catch (err) {
    console.error('[push] sendPushToAdminRoles failed:', err)
    return 0
  }
}

/** Check-out cleanup — the stay is over, its devices should stop receiving. */
export async function deletePushSubscriptionsForReservation(
  reservationCode: string
): Promise<void> {
  try {
    await db
      .delete(pushSubscriptions)
      .where(eq(pushSubscriptions.reservationCode, reservationCode))
  } catch (err) {
    console.error('[push] subscription cleanup failed:', err)
  }
}
