'use server'

import { and, eq } from 'drizzle-orm'
import { db } from '@/lib/db'
import { adminRolePages, adminRoles, adminUsers } from '@/lib/db/schema'
import { requireAdmin } from '@/lib/auth'

export async function updateRoleAccess(roleId: number, pageKey: string, isAllowed: boolean) {
  await requireAdmin('/dashboard/settings/access-control')

  const [role] = await db.select().from(adminRoles).where(eq(adminRoles.id, roleId)).limit(1)
  if (!role) {
    throw new Error('Rol bulunamadı')
  }

  const [existing] = await db
    .select()
    .from(adminRolePages)
    .where(and(eq(adminRolePages.roleId, roleId), eq(adminRolePages.pageKey, pageKey)))
    .limit(1)

  if (existing) {
    await db
      .update(adminRolePages)
      .set({ isAllowed })
      .where(eq(adminRolePages.id, existing.id))
    return
  }

  await db.insert(adminRolePages).values({
    roleId,
    pageKey,
    isAllowed,
  })
}

export async function updateStaffRole(userId: number, roleId: number | null) {
  const session = await requireAdmin('/dashboard/settings/access-control')
  if (session.userId === userId) {
    throw new Error('Kendi rolünüzü değiştiremezsiniz')
  }

  const [user] = await db.select().from(adminUsers).where(eq(adminUsers.id, userId)).limit(1)
  if (!user) {
    throw new Error('Kullanıcı bulunamadı')
  }

  await db.update(adminUsers).set({ roleId }).where(eq(adminUsers.id, userId))
}
