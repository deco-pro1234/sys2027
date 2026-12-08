import { randomUUID } from 'crypto'
import { prisma } from '@/lib/prisma'
import { formatHkd, roundMoney } from '@/lib/money'
import { sendTextMessage } from '@/lib/whatsapp/gateway'
import { hkParts } from '@/lib/schedule-hub'
import { hkStartOfDay } from '@/lib/working-days'
import { appPath } from '@/lib/app-url'

export type ReminderDispatchResult = {
  key: string
  status: 'already' | 'sent' | 'failed' | 'skipped'
  error?: string
}

type TargetRow = { address: string }

async function listFinanceTargets(): Promise<TargetRow[]> {
  const targets = await prisma.whatsAppTarget.findMany({
    where: { enabled: true, kind: 'USER', userId: { not: null } },
    take: 80,
  })
  const userIds = targets.map((t) => t.userId!).filter(Boolean)
  const users = await prisma.user.findMany({
    where: { id: { in: userIds }, role: { in: ['ADMIN', 'FINANCE'] } },
    select: { id: true },
  })
  const allowed = new Set(users.map((u) => u.id))
  return targets.filter((t) => t.userId && allowed.has(t.userId)).map((t) => ({ address: t.address }))
}

async function dispatchOne(opts: {
  idempotencyKey: string
  eventType: 'RECEIVABLE_DUE' | 'RECEIVABLE_OVERDUE'
  targetAddress: string
  text: string
  projectId?: string
  receivableId?: string
}): Promise<ReminderDispatchResult> {
  const existing = await prisma.reminderDispatchLog.findUnique({
    where: { idempotencyKey: opts.idempotencyKey },
  })
  if (existing) {
    return { key: opts.idempotencyKey, status: 'already' }
  }

  const log = await prisma.reminderDispatchLog.create({
    data: {
      idempotencyKey: opts.idempotencyKey,
      eventType: opts.eventType,
      targetAddress: opts.targetAddress,
      text: opts.text,
      status: 'QUEUED',
      projectId: opts.projectId,
      receivableId: opts.receivableId,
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

/** Cron / manual: due within next 24h + already overdue unpaid. */
export async function runReceivableReminderPass(opts?: { forceDigestKey?: string }) {
  const now = new Date()
  const today = hkStartOfDay(now)
  const inOneDay = new Date(now.getTime() + 24 * 60 * 60 * 1000)
  const hp = hkParts(now)
  const dayKey = `${hp.year}-${String(hp.month).padStart(2, '0')}-${String(hp.day).padStart(2, '0')}`
  const digestSuffix = opts?.forceDigestKey || dayKey

  const [dueSoon, overdue, targets] = await Promise.all([
    prisma.receivable.findMany({
      where: {
        status: { in: ['DUE', 'PARTIAL', 'OVERDUE'] },
        dueDate: { gte: now, lte: inOneDay },
      },
      include: { project: { select: { id: true, title: true, code: true } } },
      take: 100,
    }),
    prisma.receivable.findMany({
      where: {
        status: { notIn: ['PAID', 'WAIVED'] },
        dueDate: { not: null, lt: today },
      },
      include: { project: { select: { id: true, title: true, code: true } } },
      orderBy: { dueDate: 'asc' },
      take: 100,
    }),
    listFinanceTargets(),
  ])

  const results: ReminderDispatchResult[] = []

  for (const receivable of dueSoon) {
    const remaining = Math.max(0, roundMoney(receivable.amount - receivable.paidAmount))
    if (remaining <= 0) continue
    const day = receivable.dueDate?.toISOString().slice(0, 10) || 'nodate'
    const text = [
      '【收款提醒 · 即將到期】',
      `項目 ${receivable.project.code} ${receivable.project.title}`,
      `${receivable.label} 尚欠 ${formatHkd(remaining)}`,
      `到期：${day}`,
      `付款通知：${appPath(`/projects/${receivable.project.id}/payment-notice/print`)}`,
    ].join('\n')

    for (const target of targets) {
      const idempotencyKey = `receivable:${receivable.id}:due-1d:${day}:${target.address}`
      results.push(
        await dispatchOne({
          idempotencyKey,
          eventType: 'RECEIVABLE_DUE',
          targetAddress: target.address,
          text,
          projectId: receivable.projectId,
          receivableId: receivable.id,
        })
      )
    }
  }

  const overdueOpen = overdue
    .map((r) => ({
      ...r,
      remaining: Math.max(0, roundMoney(r.amount - r.paidAmount)),
    }))
    .filter((r) => r.remaining > 0)

  if (overdueOpen.length && targets.length) {
    const total = roundMoney(overdueOpen.reduce((s, r) => s + r.remaining, 0))
    const lines = overdueOpen.slice(0, 15).map((r, i) => {
      const due = r.dueDate ? r.dueDate.toISOString().slice(0, 10) : '—'
      return `${i + 1}. ${r.project.code} ${r.label} · 到期 ${due} · 尚欠 ${formatHkd(r.remaining)}`
    })
    const text = [
      '【逾期未收摘要】',
      `共 ${overdueOpen.length} 筆 · 合計 ${formatHkd(total)}`,
      '',
      ...lines,
      overdueOpen.length > 15 ? `…其餘 ${overdueOpen.length - 15} 筆見財務頁` : '',
      '',
      `財務頁：${appPath('/finance')}`,
    ]
      .filter(Boolean)
      .join('\n')

    for (const target of targets) {
      const idempotencyKey = `receivables:overdue-digest:${digestSuffix}:${target.address}`
      results.push(
        await dispatchOne({
          idempotencyKey,
          eventType: 'RECEIVABLE_OVERDUE',
          targetAddress: target.address,
          text,
        })
      )
    }
  }

  return {
    ok: true as const,
    dueSoonCount: dueSoon.length,
    overdueCount: overdueOpen.length,
    targetCount: targets.length,
    results,
    runId: randomUUID().slice(0, 8),
  }
}

export async function previewReceivableReminderPass() {
  const now = new Date()
  const today = hkStartOfDay(now)
  const inOneDay = new Date(now.getTime() + 24 * 60 * 60 * 1000)
  const [dueSoon, overdue, targets] = await Promise.all([
    prisma.receivable.count({
      where: {
        status: { in: ['DUE', 'PARTIAL', 'OVERDUE'] },
        dueDate: { gte: now, lte: inOneDay },
      },
    }),
    prisma.receivable.findMany({
      where: {
        status: { notIn: ['PAID', 'WAIVED'] },
        dueDate: { not: null, lt: today },
      },
      select: { amount: true, paidAmount: true },
      take: 200,
    }),
    listFinanceTargets(),
  ])
  const overdueOpen = overdue.filter((r) => r.amount - r.paidAmount > 0)
  const overdueTotal = roundMoney(
    overdueOpen.reduce((s, r) => s + Math.max(0, r.amount - r.paidAmount), 0)
  )
  return {
    dueSoonCount: dueSoon,
    overdueCount: overdueOpen.length,
    overdueTotal,
    targetCount: targets.length,
  }
}
