export const OPEN_ORDER_STATUSES = ['pending', 'confirmed', 'on_the_way'] as const

export type NpsSummary = {
  nps: number | null
  promoters: number
  passives: number
  detractors: number
  total: number
}

/** Calculates Net Promoter Score (-100..100) from 0..10 ratings. */
export function calculateNps(scores: Array<number | null | undefined>): NpsSummary {
  const valid = scores.filter(
    (s): s is number => typeof s === 'number' && Number.isFinite(s) && s >= 0 && s <= 10
  )

  const total = valid.length
  if (total === 0) {
    return { nps: null, promoters: 0, passives: 0, detractors: 0, total: 0 }
  }

  let promoters = 0
  let passives = 0
  let detractors = 0

  for (const score of valid) {
    if (score >= 9) {
      promoters += 1
    } else if (score >= 7) {
      passives += 1
    } else {
      detractors += 1
    }
  }

  const nps = Math.round(((promoters - detractors) / total) * 100)
  return { nps, promoters, passives, detractors, total }
}

/** Returns true when guest feedback still requires staff follow-up. */
export function isFeedbackPendingFollowUp(f: {
  overallRating: number
  negative: string
  staffResponseAt: Date | null
}): boolean {
  return (f.overallRating <= 3 || Boolean(f.negative.trim())) && !f.staffResponseAt
}
