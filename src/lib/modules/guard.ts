import { redirect } from 'next/navigation'
import { getSession, type SessionUser } from '@/lib/auth'
import type { ModuleId } from '@/lib/modules/catalog'
import { isModuleActive } from '@/lib/modules/entitlements'
import { prisma } from '@/lib/prisma'

function platformAdminEmailFromEnv() {
  return String(process.env.PLATFORM_ADMIN_EMAIL || '')
    .trim()
    .toLowerCase()
    .replace(/^["']|["']$/g, '')
}

/** Mark PLATFORM_ADMIN_EMAIL user once (additive; no other users changed). */
export async function ensurePlatformAdminFromEnv() {
  const email = platformAdminEmailFromEnv()
  if (!email) return { ok: false as const, reason: 'env_unset' as const, email: '' }
  try {
    // Case-insensitive match (Postgres).
    const result = await prisma.user.updateMany({
      where: {
        isPlatformAdmin: false,
        email: { equals: email, mode: 'insensitive' },
      },
      data: { isPlatformAdmin: true },
    })
    return {
      ok: true as const,
      email,
      updated: result.count > 0,
    }
  } catch {
    // Column may be missing before migration — try raw SQL once.
    try {
      const rows = await prisma.$executeRaw`
        UPDATE "User"
        SET "isPlatformAdmin" = true
        WHERE lower(email) = ${email} AND "isPlatformAdmin" = false
      `
      return {
        ok: true as const,
        email,
        updated: Number(rows) > 0,
      }
    } catch {
      return { ok: false as const, reason: 'db_error' as const, email }
    }
  }
}

/**
 * First-time single-tenant escape hatch: if nobody is platform admin yet and
 * this user is company ADMIN, promote them (so /super is reachable without
 * waiting on env misconfig). Prefer PLATFORM_ADMIN_EMAIL when set.
 */
export async function tryBootstrapPlatformAdmin(session: SessionUser) {
  const ensured = await ensurePlatformAdminFromEnv()

  try {
    const fresh = await prisma.user.findUnique({
      where: { id: session.userId },
      select: { isPlatformAdmin: true, role: true, email: true },
    })
    if (!fresh) return { ok: false as const, reason: 'user_missing' as const }
    if (fresh.isPlatformAdmin) {
      return { ok: true as const, already: true as const }
    }

    const envEmail = platformAdminEmailFromEnv()
    if (envEmail && envEmail === fresh.email.toLowerCase()) {
      await prisma.user.update({
        where: { id: session.userId },
        data: { isPlatformAdmin: true },
      })
      return { ok: true as const, via: 'env' as const }
    }

    // Env set but points at a different account — still allow first ADMIN claim
    // only when zero platform admins exist (single-tenant rescue).
    if (fresh.role !== 'ADMIN') {
      return {
        ok: false as const,
        reason: 'not_company_admin' as const,
        envEmail: ensured.email || envEmail,
      }
    }

    const existing = await prisma.user.count({ where: { isPlatformAdmin: true } })
    if (existing > 0) {
      return {
        ok: false as const,
        reason: 'platform_admin_exists' as const,
        envEmail: ensured.email || envEmail,
      }
    }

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
  return { ...session, isPlatformAdmin: false }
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

export async function diagnosePlatformAdminAccess(session: SessionUser) {
  const envEmail = platformAdminEmailFromEnv()
  let columnOk = false
  let dbFlag = false
  let platformAdminCount = -1
  let dbError: string | null = null
  try {
    const row = await prisma.user.findUnique({
      where: { id: session.userId },
      select: { isPlatformAdmin: true, email: true, role: true },
    })
    columnOk = true
    dbFlag = Boolean(row?.isPlatformAdmin)
    platformAdminCount = await prisma.user.count({ where: { isPlatformAdmin: true } })
  } catch (e) {
    dbError = e instanceof Error ? e.message : 'db_error'
  }

  return {
    loginEmail: session.email,
    role: session.role,
    sessionFlag: session.isPlatformAdmin,
    dbFlag,
    columnOk,
    platformAdminCount,
    envSet: Boolean(envEmail),
    envEmail: envEmail || null,
    envMatchesLogin: Boolean(envEmail && envEmail === session.email.toLowerCase()),
    dbError,
  }
}

export async function assertModulePage(moduleId: ModuleId) {
  if (!(await isModuleActive(moduleId))) {
    redirect(`/?module=disabled&id=${encodeURIComponent(moduleId)}`)
  }
}
