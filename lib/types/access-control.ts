import type { AdminPagePermission } from '@/lib/permissions'

export type AccessControlRole = {
  id: number
  name: string
  description: string
  isSystem: boolean
  staffCount: number
  allowedCount: number
  permissions: Record<string, boolean>
}

export type AccessControlStaffMember = {
  id: number
  email: string
  roleId: number | null
  roleName: string | null
  roleDescription: string | null
}

export type AccessControlSnapshot = {
  roles: AccessControlRole[]
  staff: AccessControlStaffMember[]
  pages: AdminPagePermission[]
  isReadOnly: boolean
  warning?: string
}
