'use server'

import { and, eq } from 'drizzle-orm'
import { z } from 'zod'
import { db } from '@/lib/db'
import { adminPushSubscriptions } from '@/lib/db/schema'
import { requireAdmin } from '@/lib/auth'

const subscriptionSchema = z.object({
  endpoint: z.string().url().startsWith('https://').max(2000),
  keys: z.object({
    p256dh: z.string().min(1).max(500),
    auth: z.string().min(1).max(500),
  }),
})

export async function subscribeAdminPush(input: {
  endpoint: string
  keys: { p256dh: string; auth: string }
}): Promise<{ ok: true } | { error: string }> {
  const session = await requireAdmin()
  const parsed = subscriptionSchema.safeParse(input)
  if (!parsed.success) {
    return { error: 'Geçersiz bildirim aboneliği.' }
  }

  await db
    .insert(adminPushSubscriptions)
    .values({
      userId: session.userId,
      roleName: session.roleName,
      endpoint: parsed.data.endpoint,
      p256dh: parsed.data.keys.p256dh,
      auth: parsed.data.keys.auth,
    })
    .onConflictDoUpdate({
      target: adminPushSubscriptions.endpoint,
      set: {
        userId: session.userId,
        roleName: session.roleName,
        p256dh: parsed.data.keys.p256dh,
        auth: parsed.data.keys.auth,
      },
    })

  return { ok: true }
}

export async function unsubscribeAdminPush(
  endpoint: string
): Promise<{ ok: true } | { error: string }> {
  const session = await requireAdmin()
  if (!endpoint || endpoint.length > 2000) {
    return { error: 'Geçersiz uç nokta.' }
  }

  await db
    .delete(adminPushSubscriptions)
    .where(
      and(
        eq(adminPushSubscriptions.endpoint, endpoint),
        eq(adminPushSubscriptions.userId, session.userId)
      )
    )

  return { ok: true }
}
