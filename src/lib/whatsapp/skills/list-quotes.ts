import { can } from '@/lib/roles'
import { prisma } from '@/lib/prisma'
import { formatHkd } from '@/lib/money'
import { appPath } from '@/lib/app-url'
import { truncateWhatsAppText } from '@/lib/whatsapp/format-receivables-text'
import type { AnalyzeResult, WhatsAppSkill } from './types'

export const listQuotesSkill: WhatsAppSkill = {
  intent: 'list_quotes',
  pillar: 'pull',
  capability: 'viewQuotes',
  label: '報價清單',
  requiresConfirm: false,
  helpText: [
    '【報價清單】例：',
    '· 報價清單',
    '· 查報價',
    '· 最近報價',
    '',
    '列出最近報價單號／客戶／狀態／合計（與網頁報價頁同一資料）。',
  ].join('\n'),

  async prepare(actor, _analysis: AnalyzeResult) {
    if (!can(actor, 'viewQuotes')) {
      return {
        ok: false,
        kind: 'forbidden',
        replyText: '你的帳號無權查看報價清單（需要業務員／財務員／管理員）。',
      }
    }

    const quotes = await prisma.quote.findMany({
      orderBy: { createdAt: 'desc' },
      take: 20,
      select: {
        number: true,
        title: true,
        status: true,
        createdAt: true,
        customer: { select: { name: true, companyName: true } },
        lines: { select: { amount: true } },
      },
    })

    if (!quotes.length) {
      return {
        ok: true,
        immediate: true,
        replyText: '【報價清單】暫無報價。',
      }
    }

    const lines = [
      `【報價清單】最近 ${quotes.length} 張`,
      '',
      ...quotes.map((q, i) => {
        const total = q.lines.reduce((s, l) => s + Number(l.amount || 0), 0)
        const cust =
          q.customer?.companyName || q.customer?.name
            ? q.customer.companyName || q.customer.name
            : '（無客戶）'
        const when = q.createdAt.toLocaleDateString('zh-HK', { timeZone: 'Asia/Hong_Kong' })
        return `${i + 1}. ${q.number} ${q.title}\n   ${cust} · ${q.status} · ${formatHkd(total)} · ${when}`
      }),
      '',
      `網頁：${appPath('/quotes')}`,
    ]

    return {
      ok: true,
      immediate: true,
      replyText: truncateWhatsAppText(lines.join('\n')),
    }
  },

  async execute() {
    return { ok: false, replyText: '查詢無需確認。' }
  },
}
