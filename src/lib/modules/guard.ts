import { notFound, redirect } from 'next/navigation'
import { requireSession, type SessionUser } from '@/lib/auth'
import type { ModuleId } from '@/lib/modules/catalog'
import { isModuleActive } from '@/lib/modules/entitlements'
import { prisma } from '@/lib/prisma'

export async function requirePlatformAdmin(): Promise<SessionUser> {
  const session = await requireSession()
  if (!session.isPlatformAdmin) {
    notFound()
  }
  return session
}

/** Mark PLATFORM_ADMIN_EMAIL user once (additive; no other users changed). */
export async function ensurePlatformAdminFromEnv() {
  const email = String(process.env.PLATFORM_ADMIN_EMAIL || '')
    .trim()
    .toLowerCase()
  if (!email) return
  try {
    await prisma.user.updateMany({
      where: { email, isPlatformAdmin: false },
      data: { isPlatformAdmin: true },
    })
  } catch {
    // Column may be missing before migration.
  }
}

export async function assertModulePage(moduleId: ModuleId) {
  if (!(await isModuleActive(moduleId))) {
    redirect(`/?module=disabled&id=${encodeURIComponent(moduleId)}`)
  }
}
