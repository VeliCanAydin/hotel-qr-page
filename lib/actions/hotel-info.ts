'use server'

import { db } from '@/lib/db'
import { hotelInfo } from '@/lib/db/schema'
import { updateTag } from 'next/cache'
import { requireAdmin } from '@/lib/auth'
import { CONTENT_TAGS } from '@/lib/cache-tags'
import type { HotelInfoData } from '@/lib/types/hotel-info'

export type { HotelInfoData }

export async function updateHotelInfo(data: HotelInfoData) {
  await requireAdmin('/dashboard/content/hotel-info')
  await db
    .insert(hotelInfo)
    .values({ id: 1, ...data })
    .onConflictDoUpdate({ target: hotelInfo.id, set: data })
  updateTag(CONTENT_TAGS.hotelInfo)
}
