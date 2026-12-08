import { can } from '@/lib/roles'
import { formatHkd } from '@/lib/money'
import { appPath } from '@/lib/app-url'
import {
  buildCompanyFinanceReport,
  parseCompanyFinancePeriod,
} from '@/lib/company-finance-report'
import { hkParts, parseMonthParam, shiftMonth } from '@/lib/finance-receivables'
import { truncateWhatsAppText } from '@/lib/whatsapp/format-receivables-text'
import type { AnalyzeResult, WhatsAppSkill } from './types'

function resolvePeriod(fields: Record<string, unknown>) {
  const modeRaw = String(fields.mode || '').trim().toLowerCase()
  if (modeRaw === 'year') {
    const year =
      typeof fields.year === 'number'
        ? fields.year
        : Number(fields.year) || hkParts(new Date()).year
    return parseCompanyFinancePeriod({ mode: 'year', year: String(year) })
  }

  if (typeof fields.month === 'string' && /^\d{4}-\d{2}$/.test(fields.month)) {
    const { year, month } = parseMonthParam(fields.month)
    return parseCompanyFinancePeriod({
      mode: 'month',
      year: String(year),
      month: String(month),
    })
  }

  const offset = Number(fields.monthOffset ?? 0)
  const base = hkParts(new Date())
  const { year, month } = shiftMonth(
    base.year,
    base.month,
    Number.isFinite(offset) ? offset : 0
  )
  return parseCompanyFinancePeriod({
    mode: 'month',
    year: String(year),
    month: String(month),
  })
}

function printQuery(fields: Record<string, unknown>) {
  const modeRaw = String(fields.mode || '').trim().toLowerCase()
  if (modeRaw === 'year') {
    const year =
      typeof fields.year === 'number'
        ? fields.year
        : Number(fields.year) || hkParts(new Date()).year
    return `mode=year&year=${year}`
  }
  if (typeof fields.month === 'string' && /^\d{4}-\d{2}$/.test(fields.month)) {
    const [y, m] = fields.month.split('-')
    return `mode=month&year=${y}&month=${Number(m)}`
  }
  const offset = Number(fields.monthOffset ?? 0)
  const base = hkParts(new Date())
  const { year, month } = shiftMonth(
    base.year,
    base.month,
    Number.isFinite(offset) ? offset : 0
  )
  return `mode=month&year=${year}&month=${month}`
}

export const companyFinanceReportSkill: WhatsAppSkill = {
  intent: 'company_finance_report',
  pillar: 'pull',
  capability: 'viewFinance',
  label: '綜合／公司財務報表',
  requiresConfirm: false,
  helpText: [
    '【綜合財務報表】例：',
    '· 綜合財務報表',
    '· 公司財務報告',
    '· 本月財務報表',
    '· 上月公司盈虧',
    '· 2026年財務報表',
    '',
    '彙總期間內全部 Ledger 收支（項目＋公司恆常），並附網頁 PDF 連結。',
    '需要財務員／管理員。單項項目請用「財務報告 P-xxx」。',
  ].join('\n'),

  async prepare(actor, analysis: AnalyzeResult) {
    if (!can(actor, 'viewFinance')) {
      return {
        ok: false,
        kind: 'forbidden',
        replyText: '你的帳號無權查閱綜合財務報表（需要財務員／管理員）。',
      }
    }

    let period
    try {
      period = resolvePeriod(analysis.fields)
    } catch (err) {
      return {
        ok: false,
        kind: 'need_info',
        replyText: err instanceof Error ? err.message : '期間無效',
      }
    }

    const data = await buildCompanyFinanceReport(period)
    const topCats = [...data.categories]
      .sort((a, b) => b.income + b.expense - (a.income + a.expense))
      .slice(0, 8)
      .map((c, i) => {
        const parts = [
          c.income > 0 ? `收 ${formatHkd(c.income)}` : '',
          c.expense > 0 ? `支 ${formatHkd(c.expense)}` : '',
        ].filter(Boolean)
        return `${i + 1}. ${c.category} · ${parts.join('／')}`
      })

    const recent = data.rows
      .slice(-8)
      .reverse()
      .map(
        (r, i) =>
          `${i + 1}. ${r.dateLabel} ${r.typeLabel} ${formatHkd(r.amount)} · ${r.category} · ${r.projectLabel}`
      )

    const pdfUrl = appPath(`/finance/report/print?${printQuery(analysis.fields)}`)
    const replyText = truncateWhatsAppText(
      [
        `【綜合財務報表】${data.periodLabel}`,
        data.companyName,
        '',
        '· 期間盈虧（全部收支）',
        `  收入合計 ${formatHkd(data.incomeTotal)}`,
        `    項目 ${formatHkd(data.projectIncome)} · 公司恆常 ${formatHkd(data.companyIncome)}`,
        `    其中應收收款 ${formatHkd(data.collectionIncome)} · 其他收入 ${formatHkd(data.otherIncome)}`,
        `  支出合計 ${formatHkd(data.expenseTotal)}`,
        `    項目 ${formatHkd(data.projectExpense)} · 公司恆常 ${formatHkd(data.companyExpense)}`,
        `  結餘 ${formatHkd(data.balance)}`,
        '',
        '· 應收／應付現況（全站）',
        `  應收已開立 ${formatHkd(data.arBilled)} · 已收 ${formatHkd(data.arCollected)}`,
        `  應收尚欠 ${formatHkd(data.arOutstanding)}`,
        `  未付應付 ${formatHkd(data.openPayableTotal)}`,
        ...(topCats.length
          ? ['', '· 分類摘要（金額較大）：', ...topCats.map((l) => `  ${l}`)]
          : ['', '· 此期間無收支分類']),
        ...(recent.length
          ? ['', '· 最近收支：', ...recent.map((l) => `  ${l}`)]
          : []),
        '',
        '開啟／下載完整報表：',
        pdfUrl,
      ].join('\n')
    )

    return { ok: true, immediate: true, replyText }
  },

  async execute() {
    return { ok: false, replyText: '財務報表查詢無需確認。' }
  },
}
