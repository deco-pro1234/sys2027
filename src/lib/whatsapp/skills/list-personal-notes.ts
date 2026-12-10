import { appPath } from '@/lib/app-url'
import { prisma } from '@/lib/prisma'
import { formatHkDate } from '@/lib/working-days'
import { truncateWhatsAppText } from '@/lib/whatsapp/format-receivables-text'
import { requirePersonalWhatsAppAccess } from '@/lib/whatsapp/personal-access'
import type { WhatsAppSkill } from './types'

export const listPersonalNotesSkill: WhatsAppSkill = {
  intent: 'list_personal_notes',
  pillar: 'personal',
  capability: null,
  label: '查個人記事',
  shortCodes: ['M2', '記事清單'],
  requiresConfirm: false,
  helpText: [
    '【查個人記事】短代號 M2。例：',
    '· M2',
    '· 記事清單',
    '',
    '列出未完成記事（含到期日）。公事請用 P／U。',
  ].join('\n'),

  async prepare(actor) {
    const access = await requirePersonalWhatsAppAccess(actor)
    if (!access.ok) {
      return { ok: false, kind: access.kind, replyText: access.replyText }
    }

    const notes = await prisma.personalNote.findMany({
      where: { userId: actor.userId, completedAt: null },
      orderBy: [{ dueAt: 'asc' }, { createdAt: 'desc' }],
      take: 15,
    })

    if (!notes.length) {
      return {
        ok: true,
        immediate: true,
        replyText: truncateWhatsAppText(
          [
            '【個人記事】暫無未完成事項。',
            '新增：M1 標題（可加明天／日期）',
            '',
            `網頁：${appPath('/personal?tab=notes')}`,
          ].join('\n')
        ),
      }
    }

    const lines = ['【個人記事 · 未完成】']
    for (const n of notes) {
      const due = n.dueAt ? ` · 到期 ${formatHkDate(n.dueAt)}` : ''
      lines.push(`· ${n.title.slice(0, 80)}${due}`)
    }
    lines.push('', `網頁：${appPath('/personal?tab=notes')}`)

    return {
      ok: true,
      immediate: true,
      replyText: truncateWhatsAppText(lines.join('\n')),
    }
  },

  async execute() {
    return { ok: false, replyText: '查記事無需確認。' }
  },
}
