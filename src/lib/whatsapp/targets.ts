import { prisma } from '@/lib/prisma'
import { putRouting, type RoutingSnapshot } from './gateway'

/** Upsert or remove a USER whitelist row linked to a system user. */
export async function syncUserWhatsAppTarget(opts: {
  userId: string
  name: string
  phoneDigits: string | null
  enabled?: boolean
}) {
  const enabled = opts.enabled !== false

  // Remove previous rows for this user (phone may have changed).
  await prisma.whatsAppTarget.deleteMany({
    where: { userId: opts.userId, kind: 'USER' },
  })

  if (!opts.phoneDigits || !enabled) {
    return null
  }

  return prisma.whatsAppTarget.upsert({
    where: {
      kind_address: { kind: 'USER', address: opts.phoneDigits },
    },
    update: {
      label: opts.name,
      enabled: true,
      userId: opts.userId,
    },
    create: {
      kind: 'USER',
      address: opts.phoneDigits,
      label: opts.name,
      enabled: true,
      userId: opts.userId,
    },
  })
}

export async function removeUserWhatsAppTargets(userId: string) {
  await prisma.whatsAppTarget.deleteMany({ where: { userId, kind: 'USER' } })
}

/** Best-effort push of local whitelist to Gateway. Never throws to callers. */
export async function trySyncRoutingToGateway(): Promise<{ ok: boolean; error?: string }> {
  if (!process.env.WA_PROJECT_TOKEN) {
    return { ok: false, error: 'WA_PROJECT_TOKEN 未設定（本地白名單已更新）' }
  }
  try {
    const targets = await prisma.whatsAppTarget.findMany({ where: { enabled: true } })
    const snapshot: RoutingSnapshot = {
      allowedPhones: targets.filter((t) => t.kind === 'USER').map((t) => t.address),
      groups: targets
        .filter((t) => t.kind === 'GROUP')
        .map((t) => ({ jid: t.address, label: t.label, enabled: t.enabled })),
    }
    // Safety: Gateway docs say never PUT empty phones accidentally if previously non-empty —
    // still allow empty when admin intentionally clears all users.
    const res = await putRouting(snapshot)
    if (!res.ok) {
      return { ok: false, error: `Gateway 同步失敗（HTTP ${res.status}）` }
    }
    return { ok: true }
  } catch (err) {
    return {
      ok: false,
      error: err instanceof Error ? err.message : 'Gateway 同步失敗',
    }
  }
}
