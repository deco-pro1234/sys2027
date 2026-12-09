/**
 * Production bootstrap: ensure admin@example.com exists.
 *
 * - Create only when missing.
 * - Never rewrite passwordHash / role on every boot (so Settings password changes stick).
 * - Optional one-shot reset: set SEED_ADMIN_PASSWORD and RESET_ADMIN_PASSWORD=true, then redeploy once.
 */
import { PrismaClient } from '@prisma/client'
import bcrypt from 'bcryptjs'

const prisma = new PrismaClient()

const ADMIN_EMAIL = 'admin@example.com'

async function main() {
  const existing = await prisma.user.findUnique({ where: { email: ADMIN_EMAIL } })
  const resetRequested =
    String(process.env.RESET_ADMIN_PASSWORD || '').trim().toLowerCase() === 'true'
  const seedPassword = String(process.env.SEED_ADMIN_PASSWORD || '').trim()

  if (!existing) {
    const password = seedPassword || 'changeme123'
    if (!seedPassword) {
      console.warn(
        '[ensure-admin] SEED_ADMIN_PASSWORD unset — creating admin with temporary default; change it after first login'
      )
    }
    const passwordHash = await bcrypt.hash(password, 10)
    const admin = await prisma.user.create({
      data: {
        email: ADMIN_EMAIL,
        name: '系統管理員',
        role: 'ADMIN',
        passwordHash,
        phoneDigits: '85290000000',
      },
    })
    console.log(`[ensure-admin] created id=${admin.id} email=${admin.email}`)
  } else if (resetRequested) {
    if (!seedPassword) {
      throw new Error(
        '[ensure-admin] RESET_ADMIN_PASSWORD=true requires SEED_ADMIN_PASSWORD to be set'
      )
    }
    const passwordHash = await bcrypt.hash(seedPassword, 10)
    const admin = await prisma.user.update({
      where: { email: ADMIN_EMAIL },
      data: { passwordHash, role: 'ADMIN' },
    })
    console.log(`[ensure-admin] password reset id=${admin.id} email=${admin.email}`)
  } else {
    console.log(`[ensure-admin] OK exists id=${existing.id} email=${existing.email}`)
  }

  const token = String(
    process.env.PLATFORM_ADMIN_TOKEN || process.env.SUPER_ADMIN_PASSWORD || ''
  ).trim()
  if (!token) {
    console.log(
      '[ensure-admin] tip: set PLATFORM_ADMIN_TOKEN (≥8 chars) for /super/login'
    )
  } else if (token.length < 8) {
    console.log('[ensure-admin] warn: PLATFORM_ADMIN_TOKEN should be ≥8 chars')
  } else {
    console.log('[ensure-admin] PLATFORM_ADMIN_TOKEN configured for /super/login')
  }
}

main()
  .catch((err) => {
    console.error('[ensure-admin] failed', err)
    process.exit(1)
  })
  .finally(async () => {
    await prisma.$disconnect()
  })
