import { prisma } from '@/lib/prisma'
import { isModuleActive } from '@/lib/modules'
import { appPath } from '@/lib/app-url'
import { hkParts } from '@/lib/schedule-hub'
import { formatHkDateTime, hkStartOfDay } from '@/lib/working-days'
import {
  dispatchWhatsAppReminder,
  type DigestDispatchResult,
} from './dispatch-whatsapp'

function dayKeyFrom(d: Date) {
  const hp = hkParts(d)
  return `${hp.year}-${String(hp.month).padStart(2, '0')}-${String(hp.day).padStart(2, '0')}`
}

async function targetsByUserIds(userIds: string[]) {
  if (!userIds.length) return new Map<string, string[]>()
  const targets = await prisma.whatsAppTarget.findMany({
    where: {
      enabled: true,
      kind: 'USER',
      userId: { in: userIds },
    },
    select: { address: true, userId: true },
    take: 300,
  })
  const byUser = new Map<string, string[]>()
  for (const t of targets) {
    if (!t.userId) continue
    const list = byUser.get(t.userId) || []
    list.push(t.address)
    byUser.set(t.userId, list)
  }
  return byUser
}

/**
 * Advance (dueAt − remindBeforeMinutes) + due-moment WhatsApp DMs.
 * Idempotent via remindSentAt / dueRemindSentAt on the note row.
 * Cron should run at least hourly for hour-level advance reminders.
 */
export async function runPersonalNoteRemindPass() {
  if (!(await isModuleActive('personal'))) {
    return {
      skipped: true as const,
      reason: 'personal_module_disabled',
      advanceCount: 0,
      dueCount: 0,
      results: [] as DigestDispatchResult[],
    }
  }

  const now = new Date()
  const results: DigestDispatchResult[] = []

  const candidates = await prisma.personalNote.findMany({
    where: {
      completedAt: null,
      dueAt: { not: null },
      user: { canUsePersonal: true },
      OR: [
        {
          remindBeforeMinutes: { not: null },
          remindSentAt: null,
        },
        { dueRemindSentAt: null },
      ],
    },
    include: { user: { select: { id: true, name: true } } },
    orderBy: [{ dueAt: 'asc' }],
    take: 200,
  })

  const byUser = await targetsByUserIds([...new Set(candidates.map((n) => n.userId))])
  let advanceCount = 0
  let dueCount = 0

  for (const note of candidates) {
    if (!note.dueAt) continue
    const addresses = byUser.get(note.userId) || []
    if (!addresses.length) continue

    const dueLabel = formatHkDateTime(note.dueAt)

    if (
      note.remindBeforeMinutes != null &&
      note.remindBeforeMinutes >= 0 &&
      !note.remindSentAt
    ) {
      const remindAt = new Date(
        note.dueAt.getTime() - note.remindBeforeMinutes * 60 * 1000
      )
      if (now >= remindAt) {
        const text = [
          '【個人記事 · 提前提醒】',
          note.title,
          note.body ? note.body.slice(0, 120) : null,
          `到期：${dueLabel}`,
          `（提前 ${note.remindBeforeMinutes >= 1440 ? `${Math.round(note.remindBeforeMinutes / 1440)} 日` : note.remindBeforeMinutes >= 60 ? `${Math.round(note.remindBeforeMinutes / 60)} 小時` : `${note.remindBeforeMinutes} 分鐘`}）`,
          `連結：${appPath('/personal?tab=notes')}`,
        ]
          .filter(Boolean)
          .join('\n')
        for (const address of addresses) {
          const result = await dispatchWhatsAppReminder({
            idempotencyKey: `personal-note:advance:${note.id}:${address}`,
            eventType: 'CUSTOM',
            targetAddress: address,
            text,
          })
          results.push(result)
        }
        await prisma.personalNote.update({
          where: { id: note.id },
          data: { remindSentAt: now },
        })
        advanceCount += 1
      }
    }

    if (!note.dueRemindSentAt && now >= note.dueAt) {
      const overdue = note.dueAt < hkStartOfDay(now)
      const text = [
        `【個人記事 · ${overdue ? '逾期' : '到期'}】`,
        note.title,
        note.body ? note.body.slice(0, 120) : null,
        `到期：${dueLabel}`,
        `連結：${appPath('/personal?tab=notes')}`,
      ]
        .filter(Boolean)
        .join('\n')
      for (const address of addresses) {
        const result = await dispatchWhatsAppReminder({
          idempotencyKey: `personal-note:due-at:${note.id}:${address}`,
          eventType: 'CUSTOM',
          targetAddress: address,
          text,
        })
        results.push(result)
      }
      await prisma.personalNote.update({
        where: { id: note.id },
        data: { dueRemindSentAt: now },
      })
      dueCount += 1
    }
  }

  return {
    skipped: false as const,
    advanceCount,
    dueCount,
    results,
  }
}

/**
 * Daily agenda: incomplete notes due within each user's personalDigestDays window.
 * Idempotent: personal-agenda:{dayKey}:{userId}:{address}
 */
export async function runPersonalAgendaDigestPass(opts?: { forceDigestKey?: string }) {
  if (!(await isModuleActive('personal'))) {
    return {
      skipped: true as const,
      reason: 'personal_module_disabled',
      dayKey: '',
      userCount: 0,
      results: [] as DigestDispatchResult[],
    }
  }

  const now = new Date()
  const today = hkStartOfDay(now)
  const dayKey = opts?.forceDigestKey || dayKeyFrom(now)

  const users = await prisma.user.findMany({
    where: {
      canUsePersonal: true,
      personalDigestDays: { gt: 0 },
    },
    select: {
      id: true,
      name: true,
      personalDigestDays: true,
    },
    take: 200,
  })
  const byUser = await targetsByUserIds(users.map((u) => u.id))

  const results: DigestDispatchResult[] = []
  let userCount = 0

  for (const user of users) {
    const addresses = byUser.get(user.id) || []
    if (!addresses.length) continue

    const days = Math.min(90, Math.max(1, user.personalDigestDays))
    const windowEnd = new Date(today.getTime() + days * 24 * 60 * 60 * 1000)
    const notes = await prisma.personalNote.findMany({
      where: {
        userId: user.id,
        completedAt: null,
        dueAt: { not: null, gte: today, lt: windowEnd },
      },
      orderBy: [{ dueAt: 'asc' }],
      take: 40,
    })
    if (!notes.length) continue

    userCount += 1
    const lines = [
      `【個人記事匯報 · 未來 ${days} 日 · ${dayKey}】`,
      `你好 ${user.name}`,
      '',
      ...notes.map((n) => `· ${formatHkDateTime(n.dueAt)}　${n.title.slice(0, 60)}`),
      '',
      `連結：${appPath('/personal?tab=notes')}`,
    ]

    for (const address of addresses) {
      const result = await dispatchWhatsAppReminder({
        idempotencyKey: `personal-agenda:${dayKey}:${user.id}:${address}`,
        eventType: 'CUSTOM',
        targetAddress: address,
        text: lines.join('\n'),
      })
      results.push(result)
    }
  }

  return {
    skipped: false as const,
    dayKey,
    userCount,
    results,
  }
}

/** @deprecated use runPersonalNoteRemindPass + runPersonalAgendaDigestPass */
export async function runPersonalNoteDigestPass(opts?: { forceDigestKey?: string }) {
  const remind = await runPersonalNoteRemindPass()
  const agenda = await runPersonalAgendaDigestPass(opts)
  return {
    skipped: Boolean(remind.skipped && agenda.skipped),
    remind,
    agenda,
    dayKey: 'dayKey' in agenda ? agenda.dayKey : '',
    noteCount:
      ('advanceCount' in remind ? remind.advanceCount : 0) +
      ('dueCount' in remind ? remind.dueCount : 0),
    results: [...remind.results, ...agenda.results],
  }
}
