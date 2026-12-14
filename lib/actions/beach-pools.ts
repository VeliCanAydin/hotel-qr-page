'use server'

import { db } from '@/lib/db'
import { beachPoolsInfo } from '@/lib/db/schema'
import { eq } from 'drizzle-orm'
import { updateTag } from 'next/cache'
import { requireAdmin } from '@/lib/auth'
import { CONTENT_TAGS } from '@/lib/cache-tags'
import type { BeachPoolsInfoData } from '@/lib/types/beach-pools'

export type { BeachPoolsInfoData }

function normalizeTimeValue(value: string | null | undefined) {
  if (!value) return null
  if (/^\d{2}:\d{2}:\d{2}$/.test(value)) return value
  if (/^\d{2}:\d{2}$/.test(value)) return `${value}:00`
  return value
}

export async function updateBeachPoolsInfo(data: BeachPoolsInfoData) {
  await requireAdmin('/dashboard/content/beach-pools')

  const toSave = {
    ...data,
    beachOpenTime: normalizeTimeValue(data.beachOpenTime),
    beachCloseTime: normalizeTimeValue(data.beachCloseTime),
    mainPoolOpenTime: normalizeTimeValue(data.mainPoolOpenTime),
    mainPoolCloseTime: normalizeTimeValue(data.mainPoolCloseTime),
    indoorPoolOpenTime: normalizeTimeValue(data.indoorPoolOpenTime),
    indoorPoolCloseTime: normalizeTimeValue(data.indoorPoolCloseTime),
    kidsPoolOpenTime: normalizeTimeValue(data.kidsPoolOpenTime),
    kidsPoolCloseTime: normalizeTimeValue(data.kidsPoolCloseTime),
  }
  await db.insert(beachPoolsInfo).values({ id: 1 }).onConflictDoNothing()
  await db.update(beachPoolsInfo).set(toSave).where(eq(beachPoolsInfo.id, 1))
  updateTag(CONTENT_TAGS.beachPools)
}
