import { prisma } from '@/lib/prisma'
import { isModuleActive } from '@/lib/modules'
import { appPath } from '@/lib/app-url'
import { hkParts } from '@/lib/schedule-hub'
import { formatHkDate, hkStartOfDay } from '@/lib/working-days'
import {
  dispatchWhatsAppReminder,
  type DigestDispatchResult,
} from './dispatch-whatsapp'

function dayKeyFrom(d: Date) {
  const hp = hkParts(d)
  return `${hp.year}-${String(hp.month).padStart(2, '0')}-${String(hp.day).padStart(2, '0')}`
}

/**
 * Personal notes due on/before end of today (HK) → DM owner WhatsApp.
 * Requires personal + whatsapp modules; user must have canUsePersonal + USER target.
 * Idempotent: personal-note:due:{dayKey}:{noteId}:{address}
 */
export async function runPersonalNoteDigestPass(opts?: { forceDigestKey?: string }) {
  if (!(await isModuleActive('personal'))) {
    return {
      skipped: true as const,
      reason: 'personal_module_disabled',
      dayKey: '',
      noteCount: 0,
      results: [] as DigestDispatchResult[],
    }
  }

  const now = new Date()
  const today = hkStartOfDay(now)
  const endOfToday = new Date(today.getTime() + 24 * 60 * 60 * 1000)
  const dayKey = opts?.forceDigestKey || dayKeyFrom(now)

  const notes = await prisma.personalNote.findMany({
    where: {
      completedAt: null,
      dueAt: { not: null, lt: endOfToday },
      user: { canUsePersonal: true },
    },
    include: {
      user: { select: { id: true, name: true } },
    },
    orderBy: [{ dueAt: 'asc' }],
    take: 120,
  })

  if (!notes.length) {
    return {
      skipped: false as const,
      dayKey,
      noteCount: 0,
      results: [] as DigestDispatchResult[],
    }
  }

  const userIds = [...new Set(notes.map((n) => n.userId))]
  const targets = await prisma.whatsAppTarget.findMany({
    where: {
      enabled: true,
      kind: 'USER',
      userId: { in: userIds },
    },
    select: { address: true, userId: true },
    take: 200,
  })
  const byUser = new Map<string, string[]>()
  for (const t of targets) {
    if (!t.userId) continue
    const list = byUser.get(t.userId) || []
    list.push(t.address)
    byUser.set(t.userId, list)
  }

  const results: DigestDispatchResult[] = []

  for (const note of notes) {
    const addresses = byUser.get(note.userId) || []
    if (!addresses.length) continue
    const dueLabel = note.dueAt ? formatHkDate(note.dueAt) : '—'
    const overdue = note.dueAt && note.dueAt < today
    const text = [
      `【個人記事${overdue ? '逾期' : '到期'} · ${dayKey}】`,
      note.title,
      `到期：${dueLabel}`,
      `連結：${appPath('/personal')}`,
    ].join('\n')

    for (const address of addresses) {
      const result = await dispatchWhatsAppReminder({
        idempotencyKey: `personal-note:due:${dayKey}:${note.id}:${address}`,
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
    noteCount: notes.length,
    results,
  }
}
