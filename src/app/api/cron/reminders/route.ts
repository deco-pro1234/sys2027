import { NextResponse } from 'next/server'
import { prisma } from '@/lib/prisma'
import { sendTextMessage } from '@/lib/whatsapp/gateway'
import { formatHkd } from '@/lib/money'

/**
 * Cron endpoint for receivable due reminders (WhatsApp).
 * Schedule-due + EMAIL/Resend channels are reserved via ReminderChannel /
 * scheduleItemId on ReminderDispatchLog — wire in a later iteration.
 * Protect with CRON_SECRET header: Authorization: Bearer <CRON_SECRET>
 */
export async function POST(request: Request) {
  const cronSecret = process.env.CRON_SECRET
  const auth = request.headers.get('authorization') || ''
  if (!cronSecret || auth !== `Bearer ${cronSecret}`) {
    return NextResponse.json({ error: 'unauthorized' }, { status: 401 })
  }

  const now = new Date()
  const inOneDay = new Date(now.getTime() + 24 * 60 * 60 * 1000)

  const dueSoon = await prisma.receivable.findMany({
    where: {
      status: { in: ['DUE', 'PARTIAL', 'OVERDUE'] },
      dueDate: { gte: now, lte: inOneDay },
    },
    include: {
      project: { select: { id: true, title: true, code: true } },
    },
    take: 100,
  })

  const targets = await prisma.whatsAppTarget.findMany({
    where: { enabled: true, kind: 'USER' },
    take: 50,
  })

  const results: Array<{ key: string; status: string }> = []

  for (const receivable of dueSoon) {
    for (const target of targets) {
      const day = receivable.dueDate?.toISOString().slice(0, 10) || 'nodate'
      const idempotencyKey = `receivable:${receivable.id}:due-1d:${day}:${target.address}`
      const existing = await prisma.reminderDispatchLog.findUnique({
        where: { idempotencyKey },
      })
      if (existing) {
        results.push({ key: idempotencyKey, status: 'already' })
        continue
      }

      const remaining = Math.max(receivable.amount - receivable.paidAmount, 0)
      const text = [
        '【收款提醒】',
        `項目 ${receivable.project.code} ${receivable.project.title}`,
        `${receivable.label} 尚欠 ${formatHkd(remaining)}`,
        receivable.dueDate ? `到期：${day}` : '',
      ]
        .filter(Boolean)
        .join('\n')

      const log = await prisma.reminderDispatchLog.create({
        data: {
          idempotencyKey,
          eventType: 'RECEIVABLE_DUE',
          targetAddress: target.address,
          text,
          status: 'QUEUED',
          projectId: receivable.projectId,
          receivableId: receivable.id,
        },
      })

      try {
        if (!process.env.WA_PROJECT_TOKEN) {
          await prisma.reminderDispatchLog.update({
            where: { id: log.id },
            data: { status: 'SKIPPED', error: 'WA_PROJECT_TOKEN missing' },
          })
          results.push({ key: idempotencyKey, status: 'skipped' })
          continue
        }
        const sent = await sendTextMessage({
          to: target.address,
          text,
          idempotencyKey,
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
        results.push({ key: idempotencyKey, status: sent.ok ? 'sent' : 'failed' })
      } catch (error) {
        const message = error instanceof Error ? error.message : 'send_failed'
        await prisma.reminderDispatchLog.update({
          where: { id: log.id },
          data: { status: 'FAILED', error: message },
        })
        results.push({ key: idempotencyKey, status: 'failed' })
      }
    }
  }

  return NextResponse.json({ ok: true, count: results.length, results })
}
