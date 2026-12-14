'use server'

import { z } from 'zod'
import { db } from '@/lib/db'
import { guestFeedbacks } from '@/lib/db/schema'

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
    await db.insert(guestFeedbacks).values({
      guestName: data.guestName.trim(),
      email: data.email.trim(),
      roomNumber: data.roomNumber.trim(),
      stayFrom: data.stayFrom.trim(),
      stayTo: data.stayTo.trim(),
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
    return { ok: true }
  } catch (error) {
    console.error('[feedback] submit error:', error)
    return { error: 'feedbackSaveFailed' }
  }
}
