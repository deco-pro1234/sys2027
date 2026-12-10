import { appPath } from '@/lib/app-url'
import { prisma } from '@/lib/prisma'
import { formatHkDate } from '@/lib/working-days'
import { truncateWhatsAppText } from '@/lib/whatsapp/format-receivables-text'
import { requirePersonalWhatsAppAccess } from '@/lib/whatsapp/personal-access'
import {
  extractPersonalDueAt,
  stripDuePhrasesFromTitle,
} from '@/lib/whatsapp/personal-fields'
import type { AnalyzeResult, WhatsAppSkill } from './types'
import { fieldsFor } from './intent-fields'

export const personalNoteSkill: WhatsAppSkill = {
  intent: 'personal_note',
  pillar: 'personal',
  capability: null,
  label: '新增個人記事',
  shortCodes: ['M1', '個人記事', '記事'],
  requiresConfirm: false,
  helpText: [
    '【個人記事】短代號 M1。例：',
    '· M1 明天交租',
    '· 記事 買禮物',
    '· M1 交保險 2026-12-20',
    '',
    '有到期日會於當日 WhatsApp 提醒（需開通 WhatsApp）。查列表用 M2。',
  ].join('\n'),

  async prepare(actor, analysis: AnalyzeResult) {
    const access = await requirePersonalWhatsAppAccess(actor)
    if (!access.ok) {
      return { ok: false, kind: access.kind, replyText: access.replyText }
    }

    const fields = fieldsFor(analysis, 'personal_note')
    const rawTitle = String(fields.title || fields.body || fields.query || '').trim()
    if (!rawTitle) {
      return {
        ok: true,
        immediate: true,
        replyText: [
          '【個人記事】',
          '請回標題，例如：',
          '· M1 明天交租',
          '· 記事 買禮物',
          '',
          `網頁：${appPath('/personal')}`,
        ].join('\n'),
      }
    }

    const dueFromField = fields.dueAt
      ? extractPersonalDueAt(String(fields.dueAt))
      : null
    const dueAt = dueFromField || extractPersonalDueAt(rawTitle)
    const title = (stripDuePhrasesFromTitle(rawTitle) || rawTitle).slice(0, 200)

    await prisma.personalNote.create({
      data: {
        userId: actor.userId,
        title,
        body: null,
        dueAt,
      },
    })

    return {
      ok: true,
      immediate: true,
      replyText: truncateWhatsAppText(
        [
          `【個人記事】已新增：${title.slice(0, 120)}`,
          dueAt ? `到期：${formatHkDate(dueAt)}（到期日會提醒你）` : null,
          '',
          `網頁：${appPath('/personal')}`,
        ]
          .filter(Boolean)
          .join('\n')
      ),
    }
  },

  async execute() {
    return { ok: false, replyText: '記事已直接寫入，無需確認。' }
  },
}
