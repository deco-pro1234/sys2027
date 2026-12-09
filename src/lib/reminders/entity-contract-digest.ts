import { prisma } from '@/lib/prisma'
import { isModuleActive } from '@/lib/modules'
import { appPath } from '@/lib/app-url'
import { hkParts } from '@/lib/schedule-hub'
import { formatHkDate, hkStartOfDay } from '@/lib/working-days'
import {
  dispatchWhatsAppReminder,
  listWhatsAppTargetsByRoles,
  type DigestDispatchResult,
} from './dispatch-whatsapp'
import { formatRelationLines } from './relation-labels'

/** Inclusive calendar days ahead of today (HK) for ACTIVE contract endAt. */
export const ENTITY_CONTRACT_SOON_DAYS = 7

function dayKeyFrom(d: Date) {
  const hp = hkParts(d)
  return `${hp.year}-${String(hp.month).padStart(2, '0')}-${String(hp.day).padStart(2, '0')}`
}

/**
 * ACTIVE entity contracts with endAt on/before end of today+N (HK), including
 * already-past endAt still marked ACTIVE (催促改狀態).
 * Idempotent: entity-contract:due:{dayKey}:{contractId}:{address}
 */
export async function runEntityContractDigestPass(opts?: { forceDigestKey?: string }) {
  if (!(await isModuleActive('entities'))) {
    return {
      skipped: true as const,
      reason: 'entities_module_disabled',
      dayKey: '',
      contractCount: 0,
      results: [] as DigestDispatchResult[],
    }
  }

  const now = new Date()
  const today = hkStartOfDay(now)
  const soonEnd = new Date(
    today.getTime() + (ENTITY_CONTRACT_SOON_DAYS + 1) * 24 * 60 * 60 * 1000
  )
  const dayKey = opts?.forceDigestKey || dayKeyFrom(now)

  const contracts = await prisma.entityContract.findMany({
    where: {
      status: 'ACTIVE',
      endAt: { not: null, lt: soonEnd },
      entity: { status: 'ACTIVE' },
    },
    include: {
      entity: { select: { id: true, name: true, code: true } },
    },
    orderBy: [{ endAt: 'asc' }],
    take: 80,
  })

  if (!contracts.length) {
    return {
      skipped: false as const,
      dayKey,
      contractCount: 0,
      results: [] as DigestDispatchResult[],
    }
  }

  const staffTargets = await listWhatsAppTargetsByRoles(['ADMIN', 'FINANCE'])
  const entityIds = [...new Set(contracts.map((c) => c.entityId))]
  const editMembers =
    entityIds.length > 0
      ? await prisma.entityMember.findMany({
          where: { entityId: { in: entityIds }, role: 'EDIT' },
          select: { entityId: true, userId: true },
          take: 200,
        })
      : []
  const editUserIds = [...new Set(editMembers.map((m) => m.userId))]
  const editTargets =
    editUserIds.length > 0
      ? await prisma.whatsAppTarget.findMany({
          where: {
            enabled: true,
            kind: 'USER',
            userId: { in: editUserIds },
          },
          select: { address: true, userId: true },
          take: 120,
        })
      : []

  const results: DigestDispatchResult[] = []

  for (const contract of contracts) {
    const endAt = contract.endAt!
    const overdue = endAt < today
    const daysLeft = Math.ceil((endAt.getTime() - today.getTime()) / (24 * 60 * 60 * 1000))
    const text = [
      `【實體合約${overdue ? '已過期' : '即將到期'} · ${dayKey}】`,
      ...formatRelationLines({ entity: contract.entity }),
      contract.title,
      contract.counterparty ? `對方：${contract.counterparty}` : null,
      `到期：${formatHkDate(endAt)}${overdue ? '（已過）' : daysLeft === 0 ? '（今日）' : `（尚餘 ${daysLeft} 日）`}`,
      contract.note ? contract.note.slice(0, 120) : null,
      `連結：${appPath(`/entities/${contract.entity.id}?tab=contracts`)}`,
    ]
      .filter(Boolean)
      .join('\n')

    const destinations = new Map<string, string>()
    for (const t of staffTargets) destinations.set(t.address, t.address)
    const memberUserIds = new Set(
      editMembers.filter((m) => m.entityId === contract.entityId).map((m) => m.userId)
    )
    for (const t of editTargets) {
      if (t.userId && memberUserIds.has(t.userId)) destinations.set(t.address, t.address)
    }

    for (const address of destinations.keys()) {
      const result = await dispatchWhatsAppReminder({
        idempotencyKey: `entity-contract:due:${dayKey}:${contract.id}:${address}`,
        eventType: 'CUSTOM',
        targetAddress: address,
        text,
      })
      results.push(result)
    }
  }

  return {
    skipped: false as const,
    dayKey,
    contractCount: contracts.length,
    results,
  }
}
