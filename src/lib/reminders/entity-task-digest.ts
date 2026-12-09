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

function dayKeyFrom(d: Date) {
  const hp = hkParts(d)
  return `${hp.year}-${String(hp.month).padStart(2, '0')}-${String(hp.day).padStart(2, '0')}`
}

/**
 * OPEN entity tasks with dueAt on/before end of today (HK).
 * Idempotent: entity-task:due:{dayKey}:{taskId}:{address}
 */
export async function runEntityTaskDigestPass(opts?: { forceDigestKey?: string }) {
  if (!(await isModuleActive('entities'))) {
    return {
      skipped: true as const,
      reason: 'entities_module_disabled',
      dayKey: '',
      taskCount: 0,
      results: [] as DigestDispatchResult[],
    }
  }

  const now = new Date()
  const today = hkStartOfDay(now)
  const endOfToday = new Date(today.getTime() + 24 * 60 * 60 * 1000)
  const dayKey = opts?.forceDigestKey || dayKeyFrom(now)

  const tasks = await prisma.entityTask.findMany({
    where: {
      status: 'OPEN',
      dueAt: { not: null, lt: endOfToday },
      entity: { status: 'ACTIVE' },
    },
    include: {
      entity: { select: { id: true, name: true, code: true } },
      assignee: { select: { id: true, name: true } },
    },
    orderBy: [{ dueAt: 'asc' }],
    take: 80,
  })

  if (!tasks.length) {
    return {
      skipped: false as const,
      dayKey,
      taskCount: 0,
      results: [] as DigestDispatchResult[],
    }
  }

  const staffTargets = await listWhatsAppTargetsByRoles(['ADMIN', 'FINANCE'])
  const assigneeIds = [
    ...new Set(tasks.map((t) => t.assigneeId).filter((id): id is string => Boolean(id))),
  ]
  const assigneeTargets =
    assigneeIds.length > 0
      ? await prisma.whatsAppTarget.findMany({
          where: {
            enabled: true,
            kind: 'USER',
            userId: { in: assigneeIds },
          },
          select: { address: true, userId: true },
          take: 120,
        })
      : []

  const results: DigestDispatchResult[] = []

  for (const task of tasks) {
    const dueLabel = task.dueAt ? formatHkDate(task.dueAt) : '—'
    const overdue = task.dueAt && task.dueAt < today
    const entityLabel = task.entity.code
      ? `${task.entity.name}（${task.entity.code}）`
      : task.entity.name
    const text = [
      `【實體事項${overdue ? '逾期' : '到期'} · ${dayKey}】`,
      entityLabel,
      task.title,
      task.content ? task.content.slice(0, 120) : null,
      `到期：${dueLabel}`,
      task.assignee ? `負責人：${task.assignee.name}` : null,
      `連結：${appPath(`/entities/${task.entity.id}`)}`,
    ]
      .filter(Boolean)
      .join('\n')

    const destinations = new Map<string, string>()
    for (const t of staffTargets) destinations.set(t.address, t.address)
    if (task.assigneeId) {
      for (const t of assigneeTargets) {
        if (t.userId === task.assigneeId) destinations.set(t.address, t.address)
      }
    }

    for (const address of destinations.keys()) {
      const result = await dispatchWhatsAppReminder({
        idempotencyKey: `entity-task:due:${dayKey}:${task.id}:${address}`,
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
    taskCount: tasks.length,
    results,
  }
}
