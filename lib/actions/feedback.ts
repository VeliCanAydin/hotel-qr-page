'use server'

import { eq } from 'drizzle-orm'
import { revalidatePath } from 'next/cache'
import { cookies } from 'next/headers'
import { after } from 'next/server'
import { z } from 'zod'
import { GUEST_SESSION_COOKIE, requireAdmin, verifyGuestToken } from '@/lib/auth'
import { db } from '@/lib/db'
import { guestFeedbacks } from '@/lib/db/schema'
import { sendPushToAdminRoles } from '@/lib/push'
import { findActiveReservation } from '@/lib/reservations'

export type GuestFeedback = typeof guestFeedbacks.$inferSelect

export type GuestFeedbackInput = {
  guestName?: string
  email?: string
  roomNumber?: string
  stayFrom?: string
  stayTo?: string
  tripType?: string
  overallRating: number
  cleanlinessRating: number | null
  staffRating: number | null
  comfortRating: number | null
  valueRating: number | null
  foodRating: number | null
  npsScore?: number | null
  positive?: string
  negative?: string
  consent?: boolean
}

const feedbackInputSchema = z.object({
  guestName: z.string().optional().default(''),
  email: z.string().optional().default(''),
  roomNumber: z.string().optional().default(''),
  stayFrom: z.string().optional().default(''),
  stayTo: z.string().optional().default(''),
  tripType: z.string().optional().default(''),
  overallRating: z.number().int().min(1).max(5),
  cleanlinessRating: z.number().int().min(1).max(5).nullable(),
  staffRating: z.number().int().min(1).max(5).nullable(),
  comfortRating: z.number().int().min(1).max(5).nullable(),
  valueRating: z.number().int().min(1).max(5).nullable(),
  foodRating: z.number().int().min(1).max(5).nullable(),
  npsScore: z.number().int().min(0).max(10).nullable().optional(),
  positive: z.string().optional().default(''),
  negative: z.string().optional().default(''),
  consent: z.boolean().optional().default(false),
})

// `error` values are keys in the `errors` messages namespace — the client translates them.
export async function createGuestFeedback(
  input: GuestFeedbackInput
): Promise<{ ok: true } | { error: string }> {
  const parsed = feedbackInputSchema.safeParse(input)
  if (!parsed.success) {
    return { error: 'invalidFeedback' }
  }

  const data = parsed.data
  try {
    const cookieStore = await cookies()
    const token = cookieStore.get(GUEST_SESSION_COOKIE)?.value
    const guest = token ? await verifyGuestToken(token) : null
    const reservation = guest ? await findActiveReservation(guest.reservationCode) : null

    await db.insert(guestFeedbacks).values({
      reservationCode: reservation?.reservationCode ?? null,
      guestName: reservation ? reservation.guestName : data.guestName.trim(),
      email: data.email.trim(),
      roomNumber: reservation ? reservation.roomNumber : data.roomNumber.trim(),
      stayFrom: reservation ? reservation.checkIn : data.stayFrom.trim(),
      stayTo: reservation ? reservation.checkOut : data.stayTo.trim(),
      tripType: data.tripType.trim(),
      overallRating: data.overallRating,
      cleanlinessRating: data.cleanlinessRating,
      staffRating: data.staffRating,
      comfortRating: data.comfortRating,
      valueRating: data.valueRating,
      foodRating: data.foodRating,
      npsScore: data.npsScore ?? null,
      positive: data.positive.trim(),
      negative: data.negative.trim(),
      staffResponse: '',
      staffActionNote: '',
      staffResponseBy: '',
      staffResponseAt: null,
      consent: data.consent,
    })
    if (reservation && data.overallRating <= 3) {
      after(async () => {
        await sendPushToAdminRoles(['Super Admin', 'Guest Relations'], {
          title: 'Servis Kurtarma Uyarısı',
          body: `Oda ${reservation.roomNumber} · ${data.overallRating}/5 puan verdi`,
          url: '/dashboard/insights?tab=radar',
        })
      })
    }

    revalidatePath('/dashboard/guests/feedback')
    return { ok: true }
  } catch (error) {
    console.error('[feedback] submit error:', error)
    return { error: 'feedbackSaveFailed' }
  }
}

const feedbackFollowUpSchema = z.object({
  staffActionNote: z.string().trim().max(4000),
  staffResponse: z.string().trim().max(4000).optional(),
})

export async function updateGuestFeedbackFollowUp(
  feedbackId: number,
  input: { staffActionNote: string; staffResponse?: string }
): Promise<GuestFeedback | null> {
  const session = await requireAdmin('/dashboard/guests/feedback')
  if (!Number.isInteger(feedbackId) || feedbackId <= 0) {
    throw new Error('Geçersiz geri bildirim kimliği')
  }
  const parsed = feedbackFollowUpSchema.parse(input)

  const [updated] = await db
    .update(guestFeedbacks)
    .set({
      staffActionNote: parsed.staffActionNote,
      ...(parsed.staffResponse !== undefined ? { staffResponse: parsed.staffResponse } : {}),
      staffResponseBy: session.email,
      staffResponseAt: new Date(),
    })
    .where(eq(guestFeedbacks.id, feedbackId))
    .returning()

  revalidatePath('/dashboard/guests/feedback')
  return updated ?? null
}
