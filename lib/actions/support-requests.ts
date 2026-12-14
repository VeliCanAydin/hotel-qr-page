"use server"

import { and, eq } from 'drizzle-orm'
import { revalidatePath } from 'next/cache'
import { cookies } from 'next/headers'
import { after } from 'next/server'
import { z } from 'zod'
import { db } from '@/lib/db'
import { guestSupportRequests } from '@/lib/db/schema'
import { requireAdmin, verifyGuestToken, GUEST_SESSION_COOKIE } from '@/lib/auth'
import { findActiveReservation, findActiveReservationByRoom } from '@/lib/reservations'
import { sendPushToAdminRoles, sendPushToReservation } from '@/lib/push'
import { supportRequestPush } from '@/lib/push-messages'

export type GuestSupportRequest = typeof guestSupportRequests.$inferSelect

export type GuestSupportRequestInput = {
  guestName?: string
  roomNumber?: string
  requestType: 'support' | 'complaint'
  issueCategory: string
  subject: string
  message: string
  imageUrl?: string
}

const supportInputSchema = z.object({
  guestName: z.string().optional().default(''),
  roomNumber: z.string().optional().default(''),
  requestType: z.enum(['support', 'complaint']),
  issueCategory: z.string().trim().min(2).max(80),
  subject: z.string().trim().min(3).max(200),
  message: z.string().trim().min(10).max(5000),
  imageUrl: z.string().trim().max(2000).optional().default(''),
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
    const cookieStore = await cookies()
    const token = cookieStore.get(GUEST_SESSION_COOKIE)?.value
    const guest = token ? await verifyGuestToken(token) : null
    const reservation = guest ? await findActiveReservation(guest.reservationCode) : null

    await db.insert(guestSupportRequests).values({
      reservationCode: reservation?.reservationCode ?? null,
      guestName: reservation ? reservation.guestName : data.guestName.trim(),
      roomNumber: reservation ? reservation.roomNumber : data.roomNumber.trim(),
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
    if (data.requestType === 'complaint') {
      const room = reservation ? reservation.roomNumber : data.roomNumber.trim()
      after(async () => {
        await sendPushToAdminRoles(['Super Admin', 'Guest Relations'], {
          title: 'Yeni Misafir Şikayeti',
          body: `${room ? `Oda ${room} · ` : ''}${data.subject}`,
          url: '/dashboard/guests/support-requests',
        })
      })
    }

    revalidatePath('/dashboard/guests/support-requests')
    if (reservation) {
      revalidatePath('/[locale]/portal/requests', 'page')
    }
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

  // One open request per type per reservation — resubmitting won't flood the staff queue.
  const [existing] = await db
    .select({ id: guestSupportRequests.id })
    .from(guestSupportRequests)
    .where(
      and(
        eq(guestSupportRequests.reservationCode, reservation.reservationCode),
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
    reservationCode: reservation.reservationCode,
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

  revalidatePath('/dashboard/guests/support-requests')
  revalidatePath('/[locale]/portal/requests', 'page')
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
    throw new Error('Geçersiz talep kimliği')
  }
  const parsed = supportUpdateSchema.parse(input)

  const [existing] = await db
    .select()
    .from(guestSupportRequests)
    .where(eq(guestSupportRequests.id, requestId))
    .limit(1)
  if (!existing) return null

  const nextStatus = parsed.status ?? existing.status
  const hasStaffResponse = Boolean(parsed.staffResponse?.trim())
  const now = new Date()

  const [updated] = await db
    .update(guestSupportRequests)
    .set({
      staffResponse: parsed.staffResponse ?? existing.staffResponse,
      status: nextStatus,
      staffResponseBy: parsed.staffResponseBy || session.email,
      staffResponseAt: now,
      firstResponseAt: existing.firstResponseAt ?? (hasStaffResponse || nextStatus !== 'open' ? now : null),
      resolvedAt: nextStatus === 'resolved' ? (existing.resolvedAt ?? now) : null,
    })
    .where(eq(guestSupportRequests.id, requestId))
    .returning()

  // Prefer the stay-scoped reservationCode; only fall back to roomNumber for
  // legacy/anonymous rows so we never notify the next occupant of the room.
  // Runs after the response — staff shouldn't wait on push-service HTTP.
  if (updated && (updated.reservationCode || updated.roomNumber)) {
    after(async () => {
      const reservation = updated.reservationCode
        ? await findActiveReservation(updated.reservationCode)
        : updated.roomNumber
          ? await findActiveReservationByRoom(updated.roomNumber)
          : null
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

  revalidatePath('/dashboard/guests/support-requests')
  revalidatePath('/[locale]/portal/requests', 'page')
  return updated ?? null
}
