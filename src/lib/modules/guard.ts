import { redirect } from 'next/navigation'
import { getSession, type SessionUser } from '@/lib/auth'
import type { ModuleId } from '@/lib/modules/catalog'
import { isModuleActive } from '@/lib/modules/entitlements'
import { prisma } from '@/lib/prisma'

/** Mark PLATFORM_ADMIN_EMAIL user once (additive; no other users changed). */
export async function ensurePlatformAdminFromEnv() {
  const email = String(process.env.PLATFORM_ADMIN_EMAIL || '')
    .trim()
    .toLowerCase()
  if (!email) return { ok: false as const, reason: 'env_unset' as const }
  try {
    const result = await prisma.user.updateMany({
      where: { email, isPlatformAdmin: false },
      data: { isPlatformAdmin: true },
    })
    return {
      ok: true as const,
      email,
      updated: result.count > 0,
    }
  } catch {
    // Column may be missing before migration.
    return { ok: false as const, reason: 'db_error' as const, email }
  }
}

/**
 * First-time single-tenant escape hatch: if nobody is platform admin yet and
 * this user is company ADMIN, promote them (so /super is reachable without
 * waiting on env misconfig). Prefer PLATFORM_ADMIN_EMAIL when set.
 */
export async function tryBootstrapPlatformAdmin(session: SessionUser) {
  await ensurePlatformAdminFromEnv()

  try {
    const fresh = await prisma.user.findUnique({
      where: { id: session.userId },
      select: { isPlatformAdmin: true, role: true, email: true },
    })
    if (!fresh) return { ok: false as const, reason: 'user_missing' as const }
    if (fresh.isPlatformAdmin) {
      return { ok: true as const, already: true as const }
    }

    const envEmail = String(process.env.PLATFORM_ADMIN_EMAIL || '')
      .trim()
      .toLowerCase()
    if (envEmail && envEmail === fresh.email.toLowerCase()) {
      await prisma.user.update({
        where: { id: session.userId },
        data: { isPlatformAdmin: true },
      })
      return { ok: true as const, via: 'env' as const }
    }

    if (fresh.role !== 'ADMIN') {
      return { ok: false as const, reason: 'not_company_admin' as const }
    }

    const existing = await prisma.user.count({ where: { isPlatformAdmin: true } })
    if (existing > 0) {
      return { ok: false as const, reason: 'platform_admin_exists' as const }
    }

    // No platform admin yet → first company ADMIN may claim.
    await prisma.user.update({
      where: { id: session.userId },
      data: { isPlatformAdmin: true },
    })
    return { ok: true as const, via: 'first_admin' as const }
  } catch {
    return { ok: false as const, reason: 'db_error' as const }
  }
}

export async function getPlatformAdminSession(): Promise<SessionUser | null> {
  await ensurePlatformAdminFromEnv()
  const session = await getSession().catch(() => null)
  if (!session) return null
  if (session.isPlatformAdmin) return session

  // Re-read after env promote (getSession already hits DB; refresh if race).
  try {
    const row = await prisma.user.findUnique({
      where: { id: session.userId },
      select: { isPlatformAdmin: true },
    })
    if (row?.isPlatformAdmin) {
      return { ...session, isPlatformAdmin: true }
    }
  } catch {
    // ignore
  }
  return session.isPlatformAdmin ? session : { ...session, isPlatformAdmin: false }
}

export async function requirePlatformAdmin(): Promise<SessionUser> {
  const session = await getPlatformAdminSession()
  if (!session) {
    redirect('/login?next=/super')
  }
  if (!session.isPlatformAdmin) {
    throw new Error('需要 Super Admin 權限')
  }
  return session
}

export async function assertModulePage(moduleId: ModuleId) {
  if (!(await isModuleActive(moduleId))) {
    redirect(`/?module=disabled&id=${encodeURIComponent(moduleId)}`)
  }
}
