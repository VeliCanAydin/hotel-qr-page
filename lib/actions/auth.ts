'use server'

import { eq } from 'drizzle-orm'
import { signToken, SESSION_COOKIE, verifyPassword } from '@/lib/auth'
import { db } from '@/lib/db'
import { adminRoles, adminUsers } from '@/lib/db/schema'
import { cookies } from 'next/headers'
import { redirect } from 'next/navigation'

export type LoginState = { error: string; redirectTo?: string }

export async function login(prevState: LoginState, formData: FormData): Promise<LoginState> {
  const email = (formData.get('email') as string)?.trim().toLowerCase()
  const password = formData.get('password') as string

  if (!email || !password) {
    return { error: 'E-posta ve şifre zorunludur' }
  }

  const [dbUser] = await db
    .select({
      id: adminUsers.id,
      email: adminUsers.email,
      passwordHash: adminUsers.passwordHash,
      roleId: adminUsers.roleId,
      roleName: adminRoles.name,
    })
    .from(adminUsers)
    .leftJoin(adminRoles, eq(adminUsers.roleId, adminRoles.id))
    .where(eq(adminUsers.email, email))
    .limit(1)

  if (!dbUser) {
    return { error: 'E-posta veya şifre hatalı' }
  }

  const isDbUserValid = await verifyPassword(password, dbUser.passwordHash)
  if (!isDbUserValid) {
    return { error: 'E-posta veya şifre hatalı' }
  }

  const token = await signToken({
    userId: dbUser.id,
    email: dbUser.email,
    roleName: dbUser.roleName ?? 'Unassigned',
  })
  const cookieStore = await cookies()
  cookieStore.set(SESSION_COOKIE, token, {
    httpOnly: true,
    secure: process.env.NODE_ENV === 'production',
    sameSite: 'lax',
    maxAge: 60 * 60 * 24 * 7, // 7 days
    path: '/',
  })

  return { error: '', redirectTo: '/dashboard' }
}

export async function logout() {
  const cookieStore = await cookies()
  cookieStore.delete(SESSION_COOKIE)
  redirect('/login')
}
