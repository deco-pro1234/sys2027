import { notFound, redirect } from 'next/navigation'
import { getSession, type SessionUser } from '@/lib/auth'
import type { ModuleId } from '@/lib/modules/catalog'
import { isModuleActive } from '@/lib/modules/entitlements'
import { prisma } from '@/lib/prisma'

export async function requirePlatformAdmin(): Promise<SessionUser> {
  const session = await getSession().catch(() => null)
  if (!session) {
    redirect('/login?next=/super')
  }
  if (!session.isPlatformAdmin) {
    // Do not advertise that /super exists to non–platform admins.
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
