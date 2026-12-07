'use server'

import { revalidatePath } from 'next/cache'
import { UserRole } from '@prisma/client'
import { prisma } from '@/lib/prisma'
import { hashPassword, requireSession } from '@/lib/auth'
import { requireCapability } from '@/lib/roles'
import { writeAudit } from '@/lib/audit'

const ROLES: UserRole[] = ['ADMIN', 'FINANCE', 'QUOTER', 'UPDATER']

function parseRole(raw: FormDataEntryValue | null): UserRole {
  const value = String(raw || '')
  if (!ROLES.includes(value as UserRole)) throw new Error('無效角色')
  return value as UserRole
}

export async function createUser(formData: FormData) {
  const session = await requireSession()
  requireCapability(session, 'manageUsers')

  const email = String(formData.get('email') || '')
    .trim()
    .toLowerCase()
  const name = String(formData.get('name') || '').trim()
  const password = String(formData.get('password') || '')
  const role = parseRole(formData.get('role'))
  const phoneDigits = String(formData.get('phoneDigits') || '').trim() || null

  if (!email || !name) throw new Error('請填寫姓名與電郵')
  if (password.length < 8) throw new Error('密碼最少 8 位')

  const passwordHash = await hashPassword(password)
  const user = await prisma.user.create({
    data: { email, name, role, passwordHash, phoneDigits },
  })

  await writeAudit({
    entityType: 'User',
    entityId: user.id,
    action: 'CREATE',
    summary: `建立用戶 ${user.email}（${role}）`,
    actorId: session.userId,
  })

  revalidatePath('/settings/users')
}

export async function updateUserRole(userId: string, formData: FormData) {
  const session = await requireSession()
  requireCapability(session, 'manageUsers')
  const role = parseRole(formData.get('role'))

  if (userId === session.userId && role !== 'ADMIN') {
    throw new Error('不可移除自己的管理員身分')
  }

  const user = await prisma.user.update({
    where: { id: userId },
    data: { role },
  })

  await writeAudit({
    entityType: 'User',
    entityId: user.id,
    action: 'ROLE',
    summary: `用戶 ${user.email} 角色 → ${role}`,
    actorId: session.userId,
  })

  revalidatePath('/settings/users')
}

export async function resetUserPassword(userId: string, formData: FormData) {
  const session = await requireSession()
  requireCapability(session, 'manageUsers')
  const password = String(formData.get('password') || '')
  if (password.length < 8) throw new Error('密碼最少 8 位')

  const passwordHash = await hashPassword(password)
  const user = await prisma.user.update({
    where: { id: userId },
    data: { passwordHash },
  })

  await writeAudit({
    entityType: 'User',
    entityId: user.id,
    action: 'PASSWORD',
    summary: `重設用戶密碼 ${user.email}`,
    actorId: session.userId,
  })

  revalidatePath('/settings/users')
}
