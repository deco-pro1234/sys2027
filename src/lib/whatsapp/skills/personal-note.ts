import { appPath } from '@/lib/app-url'
import { prisma } from '@/lib/prisma'
import { formatHkDateTime } from '@/lib/working-days'
import { truncateWhatsAppText } from '@/lib/whatsapp/format-receivables-text'
import { requirePersonalWhatsAppAccess } from '@/lib/whatsapp/personal-access'
import {
  extractPersonalDueAt,
  extractRemindBeforeMinutes,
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
    '· M1 明天 15:00 交租 提前1小時',
    '· 記事 買禮物 2026-12-20 09:30 提前1日',
    '',
    '可設日期時間＋提前 N 分鐘／小時／日；另可於網頁設「未來 N 天」每日匯報。查列表用 M2。',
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
          '· M1 明天 15:00 交租 提前1小時',
          '',
          `網頁：${appPath('/personal?tab=notes')}`,
        ].join('\n'),
      }
    }

    const dueFromField = fields.dueAt
      ? extractPersonalDueAt(String(fields.dueAt))
      : null
    const dueAt = dueFromField || extractPersonalDueAt(rawTitle)
    const remindFromField =
      fields.remindBeforeMinutes != null && String(fields.remindBeforeMinutes).trim() !== ''
        ? Number(fields.remindBeforeMinutes)
        : null
    const remindBeforeMinutes =
      remindFromField != null && Number.isFinite(remindFromField) && remindFromField >= 0
        ? Math.round(remindFromField)
        : extractRemindBeforeMinutes(rawTitle)
    const title = (stripDuePhrasesFromTitle(rawTitle) || rawTitle).slice(0, 200)

    await prisma.personalNote.create({
      data: {
        userId: actor.userId,
        title,
        body: null,
        dueAt,
        remindBeforeMinutes: dueAt ? remindBeforeMinutes : null,
      },
    })

    return {
      ok: true,
      immediate: true,
      replyText: truncateWhatsAppText(
        [
          `【個人記事】已新增：${title.slice(0, 120)}`,
          dueAt ? `到期：${formatHkDateTime(dueAt)}` : null,
          dueAt && remindBeforeMinutes != null
            ? `提前提醒：${remindBeforeMinutes >= 1440 ? `${Math.round(remindBeforeMinutes / 1440)} 日` : remindBeforeMinutes >= 60 ? `${Math.round(remindBeforeMinutes / 60)} 小時` : `${remindBeforeMinutes} 分鐘`}前`
            : null,
          '',
          `網頁：${appPath('/personal?tab=notes')}`,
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
