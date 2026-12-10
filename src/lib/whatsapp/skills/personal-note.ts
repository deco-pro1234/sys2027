import { appPath } from '@/lib/app-url'
import { prisma } from '@/lib/prisma'
import { canUsePersonalWorkspace } from '@/lib/roles'
import { isModuleActive } from '@/lib/modules'
import { truncateWhatsAppText } from '@/lib/whatsapp/format-receivables-text'
import type { AnalyzeResult, WhatsAppSkill } from './types'
import { fieldsFor } from './intent-fields'

export const personalNoteSkill: WhatsAppSkill = {
  intent: 'personal_note',
  pillar: 'upload',
  capability: null,
  label: '個人記事',
  shortCodes: ['M1', '記事'],
  requiresConfirm: false,
  helpText: [
    '【個人記事】短代號 M1。例：',
    '· M1 明天交租',
    '· 記事 買禮物',
    '',
    '需公司開通「個人記事／私帳」且你的帳號已勾選座位；WhatsApp 通道需已開通。',
  ].join('\n'),

  async prepare(actor, analysis: AnalyzeResult) {
    if (!(await isModuleActive('personal'))) {
      return {
        ok: false,
        kind: 'unsupported',
        replyText: '公司尚未開通「個人記事／私帳」板塊。',
      }
    }
    if (!canUsePersonalWorkspace(actor)) {
      return {
        ok: false,
        kind: 'forbidden',
        replyText: '你的帳號未開放個人域座位。請聯絡管理員於「用戶」設定勾選。',
      }
    }

    const fields = fieldsFor(analysis, 'personal_note')
    const title = String(fields.title || fields.body || fields.query || '').trim()
    if (!title) {
      return {
        ok: true,
        immediate: true,
        replyText: [
          '【個人記事】',
          '請回標題，例如：',
          '· M1 明天交租',
          '',
          `網頁：${appPath('/personal')}`,
        ].join('\n'),
      }
    }

    await prisma.personalNote.create({
      data: {
        userId: actor.userId,
        title: title.slice(0, 200),
        body: null,
      },
    })

    return {
      ok: true,
      immediate: true,
      replyText: truncateWhatsAppText(
        [`【個人記事】已新增：${title.slice(0, 120)}`, '', `網頁：${appPath('/personal')}`].join(
          '\n'
        )
      ),
    }
  },

  async execute() {
    return { ok: false, replyText: '記事已直接寫入，無需確認。' }
  },
}
