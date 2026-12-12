import { appPath } from '@/lib/app-url'
import { ledgerBaseAmount, resolveCompanyCurrencies } from '@/lib/currency'
import { formatMoney } from '@/lib/money'
import { prisma } from '@/lib/prisma'
import { formatHkDate } from '@/lib/working-days'
import { truncateWhatsAppText } from '@/lib/whatsapp/format-receivables-text'
import { requirePersonalWhatsAppAccess } from '@/lib/whatsapp/personal-access'
import type { WhatsAppSkill } from './types'

export const listPersonalLedgerSkill: WhatsAppSkill = {
  intent: 'list_personal_ledger',
  pillar: 'personal',
  capability: null,
  label: '私帳清單',
  shortCodes: ['M4', '私帳清單'],
  requiresConfirm: false,
  helpText: ['【私帳清單】短代號 M4。顯示最近私帳（不入公司財務）。'].join('\n'),

  async prepare(actor) {
    const access = await requirePersonalWhatsAppAccess(actor)
    if (!access.ok) {
      return { ok: false, kind: access.kind, replyText: access.replyText }
    }

    const company = await prisma.companyProfile.findUnique({ where: { id: 'default' } })
    const { baseCurrency } = resolveCompanyCurrencies(company)

    const rows = await prisma.personalLedgerEntry.findMany({
      where: { userId: actor.userId },
      orderBy: [{ date: 'desc' }, { createdAt: 'desc' }],
      take: 12,
      select: {
        date: true,
        type: true,
        amount: true,
        amountBase: true,
        currency: true,
        fxRate: true,
        category: true,
        fundPool: true,
      },
    })

    if (!rows.length) {
      return {
        ok: true,
        immediate: true,
        replyText: truncateWhatsAppText(
          [
            '【私帳】暫無紀錄。',
            '新增：M3 支出 88 午餐',
            '外幣：M3 支出 100 USD 午餐',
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
      const base = ledgerBaseAmount(r)
      if (r.type === 'INCOME') income += base
      else expense += base
      const cat = r.category ? ` ${r.category}` : ''
      const pool = r.fundPool ? ` ·${r.fundPool}` : ''
      const cur = (r.currency || baseCurrency || 'HKD').toUpperCase()
      const money = formatMoney(r.amount, cur)
      const baseHint =
        cur !== baseCurrency.toUpperCase() && r.amountBase != null
          ? `≈${formatMoney(r.amountBase, baseCurrency)}`
          : ''
      lines.push(
        `· ${formatHkDate(r.date)} ${r.type === 'INCOME' ? '收' : '支'} ${money}${baseHint}${cat}${pool}`
      )
    }
    lines.push(
      '',
      `本頁小計（本位 ${baseCurrency}）：收 ${formatMoney(income, baseCurrency)}／支 ${formatMoney(expense, baseCurrency)}`,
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
