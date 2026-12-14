import 'server-only'
import { cache } from 'react'
import { cookies } from 'next/headers'
import { redirect } from 'next/navigation'
import { GUEST_SESSION_COOKIE, verifyGuestToken } from '@/lib/auth'
import { findActiveReservation } from '@/lib/reservations'
import type { Reservation } from '@/lib/types/reservations'

/** Request-memoized current guest reservation (cookies -> JWT -> DB). */
export const getCurrentGuestReservation = cache(async (): Promise<Reservation | null> => {
  const cookieStore = await cookies()
  const token = cookieStore.get(GUEST_SESSION_COOKIE)?.value
  if (!token) return null

  const guestPayload = await verifyGuestToken(token)
  if (!guestPayload) return null

  return findActiveReservation(guestPayload.reservationCode)
})

/** Requires an active guest reservation for the current request, redirecting to
 *  the localized login page when absent or expired. */
export async function requireGuestReservation(locale: string): Promise<Reservation> {
  const reservation = await getCurrentGuestReservation()
  if (!reservation) redirect(`/${locale}/login`)
  return reservation
}
