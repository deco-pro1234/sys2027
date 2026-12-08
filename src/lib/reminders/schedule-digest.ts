import { randomUUID } from 'crypto'
import { prisma } from '@/lib/prisma'
import { sendTextMessage } from '@/lib/whatsapp/gateway'
import { resolveProjectOpsRoute } from '@/lib/whatsapp/ops-routing'
import { hkParts } from '@/lib/schedule-hub'
import { scheduleKindLabel } from '@/lib/schedule'
import { appPath } from '@/lib/app-url'

export type ScheduleDigestResult = {
  key: string
  status: 'already' | 'sent' | 'failed' | 'skipped'
  error?: string
}

function dayWindow(now: Date) {
  const hp = hkParts(now)
  const dayKey = `${hp.year}-${String(hp.month).padStart(2, '0')}-${String(hp.day).padStart(2, '0')}`
  const start = new Date(`${dayKey}T00:00:00+08:00`)
  const end = new Date(start.getTime() + 24 * 60 * 60 * 1000)
  const nextStart = end
  const nextEnd = new Date(end.getTime() + 24 * 60 * 60 * 1000)
  const nextHp = hkParts(nextStart)
  const nextKey = `${nextHp.year}-${String(nextHp.month).padStart(2, '0')}-${String(nextHp.day).padStart(2, '0')}`
  return { dayKey, start, end, nextStart, nextEnd, nextKey }
}

async function dispatchGroup(opts: {
  idempotencyKey: string
  targetAddress: string
  text: string
  projectId: string
  scheduleItemId?: string
}): Promise<ScheduleDigestResult> {
  const existing = await prisma.reminderDispatchLog.findUnique({
    where: { idempotencyKey: opts.idempotencyKey },
  })
  if (existing) return { key: opts.idempotencyKey, status: 'already' }

  const log = await prisma.reminderDispatchLog.create({
    data: {
      idempotencyKey: opts.idempotencyKey,
      eventType: 'SCHEDULE_DUE',
      targetAddress: opts.targetAddress,
      text: opts.text,
      status: 'QUEUED',
      projectId: opts.projectId,
      scheduleItemId: opts.scheduleItemId ?? null,
      channel: 'WHATSAPP',
      provider: 'whatsapp_gateway',
    },
  })

  try {
    if (!process.env.WA_PROJECT_TOKEN) {
      await prisma.reminderDispatchLog.update({
        where: { id: log.id },
        data: { status: 'SKIPPED', error: 'WA_PROJECT_TOKEN missing' },
      })
      return { key: opts.idempotencyKey, status: 'skipped', error: 'WA_PROJECT_TOKEN missing' }
    }
    const sent = await sendTextMessage({
      to: opts.targetAddress,
      text: opts.text,
      idempotencyKey: opts.idempotencyKey,
      priority: 'system',
    })
    const messageId =
      sent.json && typeof sent.json === 'object' && 'id' in sent.json
        ? String((sent.json as { id: string }).id)
        : null
    await prisma.reminderDispatchLog.update({
      where: { id: log.id },
      data: {
        status: sent.ok ? 'SENT' : 'FAILED',
        gatewayMessageId: messageId,
        error: sent.ok ? null : JSON.stringify(sent.json),
      },
    })
    return { key: opts.idempotencyKey, status: sent.ok ? 'sent' : 'failed' }
  } catch (error) {
    const message = error instanceof Error ? error.message : 'send_failed'
    await prisma.reminderDispatchLog.update({
      where: { id: log.id },
      data: { status: 'FAILED', error: message },
    })
    return { key: opts.idempotencyKey, status: 'failed', error: message }
  }
}

/**
 * Daily ops digest: schedule items starting today or tomorrow,
 * routed to project WhatsApp group (fallback: company default group).
 */
export async function runScheduleDigestPass(opts?: { forceDigestKey?: string }) {
  const now = new Date()
  const { dayKey, start, end, nextStart, nextEnd, nextKey } = dayWindow(now)
  const digestSuffix = opts?.forceDigestKey || dayKey

  const items = await prisma.scheduleItem.findMany({
    where: {
      completedAt: null,
      startsAt: { gte: start, lt: nextEnd },
      project: { status: { in: ['ACTIVE', 'ON_HOLD'] } },
    },
    include: {
      project: { select: { id: true, code: true, title: true } },
    },
    orderBy: { startsAt: 'asc' },
    take: 200,
  })

  const byProject = new Map<string, typeof items>()
  for (const item of items) {
    if (!item.projectId) continue
    const list = byProject.get(item.projectId) || []
    list.push(item)
    byProject.set(item.projectId, list)
  }

  const results: ScheduleDigestResult[] = []
  let routed = 0
  let skippedNoGroup = 0

  for (const [projectId, projectItems] of byProject) {
    const route = await resolveProjectOpsRoute(projectId)
    if (route.kind === 'none') {
      skippedNoGroup += 1
      continue
    }
    routed += 1

    const todayItems = projectItems.filter((i) => i.startsAt >= start && i.startsAt < end)
    const tomorrowItems = projectItems.filter((i) => i.startsAt >= nextStart && i.startsAt < nextEnd)

    const lines: string[] = [
      route.kind === 'default_group'
        ? `【排程提醒 · ${route.projectCode} ${route.projectTitle}】`
        : `【排程提醒】`,
      route.kind === 'project_group' ? `${route.projectCode} ${route.projectTitle}` : null,
      '',
    ].filter((x): x is string => Boolean(x))

    if (todayItems.length) {
      lines.push(`今日（${dayKey}）`)
      for (const item of todayItems.slice(0, 12)) {
        const t = hkParts(item.startsAt)
        const hm = `${String(t.hour).padStart(2, '0')}:${String(t.minute).padStart(2, '0')}`
        lines.push(
          `· ${hm} ${scheduleKindLabel(item.kind)} ${item.title}${item.location ? ` @ ${item.location}` : ''}`
        )
      }
      if (todayItems.length > 12) lines.push(`…另有 ${todayItems.length - 12} 項`)
      lines.push('')
    }

    if (tomorrowItems.length) {
      lines.push(`明日（${nextKey}）`)
      for (const item of tomorrowItems.slice(0, 12)) {
        const t = hkParts(item.startsAt)
        const hm = `${String(t.hour).padStart(2, '0')}:${String(t.minute).padStart(2, '0')}`
        lines.push(
          `· ${hm} ${scheduleKindLabel(item.kind)} ${item.title}${item.location ? ` @ ${item.location}` : ''}`
        )
      }
      if (tomorrowItems.length > 12) lines.push(`…另有 ${tomorrowItems.length - 12} 項`)
      lines.push('')
    }

    lines.push(`排程：${appPath('/schedule')}`)
    lines.push(`項目：${appPath(`/projects/${projectId}`)}`)

    results.push(
      await dispatchGroup({
        idempotencyKey: `schedule:digest:${digestSuffix}:${projectId}:${route.address}`,
        targetAddress: route.address,
        text: lines.filter(Boolean).join('\n'),
        projectId,
      })
    )
  }

  return {
    ok: true as const,
    itemCount: items.length,
    projectCount: byProject.size,
    routedProjectCount: routed,
    skippedNoGroup,
    results,
    runId: randomUUID().slice(0, 8),
  }
}
