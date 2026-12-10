import { appPath } from '@/lib/app-url'
import { prisma } from '@/lib/prisma'
import { formatHkDate } from '@/lib/working-days'
import { truncateWhatsAppText } from '@/lib/whatsapp/format-receivables-text'
import { requirePersonalWhatsAppAccess } from '@/lib/whatsapp/personal-access'
import type { WhatsAppSkill } from './types'

function formatHkd(n: number) {
  return `HK$${n.toFixed(2)}`
}

export const listPersonalLedgerSkill: WhatsAppSkill = {
  intent: 'list_personal_ledger',
  pillar: 'personal',
  capability: null,
  label: '查私帳',
  shortCodes: ['M4', '私帳清單'],
  requiresConfirm: false,
  helpText: [
    '【查私帳】短代號 M4。例：',
    '· M4',
    '· 私帳清單',
    '',
    '列出最近私帳（不入公司財務）。公事請用 P／U。',
  ].join('\n'),

  async prepare(actor) {
    const access = await requirePersonalWhatsAppAccess(actor)
    if (!access.ok) {
      return { ok: false, kind: access.kind, replyText: access.replyText }
    }

    const rows = await prisma.personalLedgerEntry.findMany({
      where: { userId: actor.userId },
      orderBy: [{ date: 'desc' }, { createdAt: 'desc' }],
      take: 12,
    })

    if (!rows.length) {
      return {
        ok: true,
        immediate: true,
        replyText: truncateWhatsAppText(
          [
            '【私帳】暫無紀錄。',
            '新增：M3 支出 88 午餐',
            '',
            `網頁：${appPath('/personal?tab=ledger')}`,
          ].join('\n')
        ),
      }
    }

    let income = 0
    let expense = 0
    const lines = ['【私帳 · 最近】']
    for (const r of rows) {
      if (r.type === 'INCOME') income += r.amount
      else expense += r.amount
      const cat = r.category ? ` ${r.category}` : ''
      lines.push(
        `· ${formatHkDate(r.date)} ${r.type === 'INCOME' ? '收' : '支'} ${formatHkd(r.amount)}${cat}`
      )
    }
    lines.push(
      '',
      `本頁小計：收 ${formatHkd(income)}／支 ${formatHkd(expense)}`,
      `（不入公司財務）網頁：${appPath('/personal?tab=ledger')}`
    )

    return {
      ok: true,
      immediate: true,
      replyText: truncateWhatsAppText(lines.join('\n')),
    }
  },

  async execute() {
    return { ok: false, replyText: '查私帳無需確認。' }
  },
}
