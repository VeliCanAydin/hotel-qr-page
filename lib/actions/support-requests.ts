"use server"

import { and, eq } from 'drizzle-orm'
import { cookies } from 'next/headers'
import { after } from 'next/server'
import { z } from 'zod'
import { db } from '@/lib/db'
import { guestSupportRequests } from '@/lib/db/schema'
import { requireAdmin, verifyGuestToken, GUEST_SESSION_COOKIE } from '@/lib/auth'
import { findActiveReservation, findActiveReservationByRoom } from '@/lib/reservations'
import { sendPushToReservation } from '@/lib/push'
import { supportRequestPush } from '@/lib/push-messages'

export type GuestSupportRequest = typeof guestSupportRequests.$inferSelect

export type GuestSupportRequestInput = {
  guestName?: string
  roomNumber?: string
  requestType: 'support' | 'complaint'
  issueCategory: string
  subject: string
  message: string
  imageUrl: string
}

const supportInputSchema = z.object({
  guestName: z.string().optional().default(''),
  roomNumber: z.string().optional().default(''),
  requestType: z.enum(['support', 'complaint']),
  issueCategory: z.string().trim().min(2).max(80),
  subject: z.string().trim().min(3).max(200),
  message: z.string().trim().min(10).max(5000),
  imageUrl: z.string().trim().min(1),
})

// `error` values are keys in the `errors` messages namespace — the client translates them.
export async function createGuestSupportRequest(
  input: GuestSupportRequestInput
): Promise<{ ok: true } | { error: string }> {
  const parsed = supportInputSchema.safeParse(input)
  if (!parsed.success) {
    return { error: 'invalidSupportRequest' }
  }

  const data = parsed.data
  try {
    await db.insert(guestSupportRequests).values({
      guestName: data.guestName.trim(),
      roomNumber: data.roomNumber.trim(),
      requestType: data.requestType,
      issueCategory: data.issueCategory,
      subject: data.subject,
      message: data.message,
      imageUrl: data.imageUrl,
      status: 'open',
      staffResponse: '',
      staffResponseBy: '',
      staffResponseAt: null,
    })
    return { ok: true }
  } catch (error) {
    console.error('[support-request] submit error:', error)
    return { error: 'supportSaveFailed' }
  }
}

// One-tap housekeeping/front-desk requests from the portal. Keyed templates —
// the client sends only a key + optional note; room and guest name come from
// the verified session, never from the caller.
const QUICK_REQUEST_TEMPLATES = {
  towels: {
    category: 'housekeeping',
    subject: 'Extra towels',
    message: 'The guest requested extra towels for their room.',
  },
  cleaning: {
    category: 'housekeeping',
    subject: 'Room cleaning',
    message: 'The guest requested their room to be cleaned.',
  },
  toiletries: {
    category: 'housekeeping',
    subject: 'Toiletries refill',
    message: 'The guest requested a refill of bathroom toiletries.',
  },
  'late-checkout': {
    category: 'reception',
    subject: 'Late checkout request',
    message: 'The guest asked whether a late checkout is possible.',
  },
} as const

export type QuickRequestKey = keyof typeof QUICK_REQUEST_TEMPLATES

// `error` values are keys in the `errors` messages namespace — the client translates them.
export async function createGuestQuickRequest(
  key: QuickRequestKey,
  note?: string
): Promise<{ ok: true } | { error: string }> {
  const template = QUICK_REQUEST_TEMPLATES[key]
  if (!template) return { error: 'unknownRequestType' }

  const cookieStore = await cookies()
  const token = cookieStore.get(GUEST_SESSION_COOKIE)?.value
  const guest = token ? await verifyGuestToken(token) : null
  if (!guest) return { error: 'sessionExpired' }

  const reservation = await findActiveReservation(guest.reservationCode)
  if (!reservation) return { error: 'stayEnded' }

  // One open request per type per room — resubmitting won't flood the staff queue.
  const [existing] = await db
    .select({ id: guestSupportRequests.id })
    .from(guestSupportRequests)
    .where(
      and(
        eq(guestSupportRequests.roomNumber, reservation.roomNumber),
        eq(guestSupportRequests.subject, template.subject),
        eq(guestSupportRequests.status, 'open')
      )
    )
    .limit(1)
  if (existing) {
    return { error: 'requestAlreadyOpen' }
  }

  const trimmedNote = note?.trim().slice(0, 500)
  await db.insert(guestSupportRequests).values({
    guestName: reservation.guestName,
    roomNumber: reservation.roomNumber,
    requestType: 'support',
    issueCategory: template.category,
    subject: template.subject,
    message: trimmedNote ? `${template.message}\n\nGuest note: ${trimmedNote}` : template.message,
    imageUrl: '',
    status: 'open',
    staffResponse: '',
    staffResponseBy: '',
    staffResponseAt: null,
  })

  return { ok: true }
}

export type GuestSupportRequestUpdateInput = {
  staffResponse?: string
  status?: string
  staffResponseBy?: string
}

const supportUpdateSchema = z.object({
  staffResponse: z.string().trim().max(4000).optional(),
  status: z.string().trim().max(50).optional(),
  staffResponseBy: z.string().trim().max(200).optional(),
})

export async function updateGuestSupportRequest(
  requestId: number,
  input: GuestSupportRequestUpdateInput
): Promise<GuestSupportRequest | null> {
  const session = await requireAdmin('/dashboard/guests/support-requests')
  if (!Number.isInteger(requestId) || requestId <= 0) {
    throw new Error('Invalid request id')
  }
  const parsed = supportUpdateSchema.parse(input)

  const [updated] = await db
    .update(guestSupportRequests)
    .set({
      staffResponse: parsed.staffResponse ?? '',
      status: parsed.status ?? 'open',
      staffResponseBy: parsed.staffResponseBy || session.email,
      staffResponseAt: new Date(),
    })
    .where(eq(guestSupportRequests.id, requestId))
    .returning()

  // Requests only store a room number, so route the push through whoever
  // currently occupies that room. Runs after the response — staff shouldn't
  // wait on push-service HTTP.
  if (updated && updated.roomNumber) {
    after(async () => {
      const reservation = await findActiveReservationByRoom(updated.roomNumber)
      if (!reservation) return
      await sendPushToReservation(
        reservation.reservationCode,
        supportRequestPush(
          reservation.locale,
          updated.status === 'resolved',
          updated.subject,
          updated.staffResponse.trim()
        )
      )
    })
  }

  return updated ?? null
}
