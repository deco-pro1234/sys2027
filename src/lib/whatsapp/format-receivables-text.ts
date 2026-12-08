import { formatHkd } from '@/lib/money'
import type { FinanceReceivableRow } from '@/lib/finance-receivables'
import { appPath } from '@/lib/app-url'

const MAX = 3800

export function formatReceivableLines(
  rows: FinanceReceivableRow[],
  opts: { title: string; total: number; emptyLabel: string; limit?: number }
) {
  const limit = opts.limit ?? 25
  if (!rows.length) {
    return [`【${opts.title}】`, opts.emptyLabel].join('\n')
  }

  const shown = rows.slice(0, limit)
  const lines = [
    `【${opts.title}】共 ${rows.length} 筆 · 尚欠合計 ${formatHkd(opts.total)}`,
    '',
    ...shown.map((r, i) => {
      const code = r.project.code
      return `${i + 1}. ${code} ${r.project.title}\n   ${r.label} · ${r.dueDateLabel} · 尚欠 ${formatHkd(r.remaining)}`
    }),
  ]
  if (rows.length > limit) {
    lines.push('', `…其餘 ${rows.length - limit} 筆請到網頁財務頁查看。`)
  }
  lines.push('', `網頁：${appPath('/finance')}`)
  return truncateWhatsAppText(lines.join('\n'))
}

export function truncateWhatsAppText(text: string, max = MAX) {
  if (text.length <= max) return text
  return `${text.slice(0, max - 20)}\n…（已截斷）`
}
