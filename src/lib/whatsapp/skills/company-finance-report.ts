import { can } from '@/lib/roles'
import { buildCompanyFinanceReport } from '@/lib/company-finance-report'
import { formatHkd } from '@/lib/money'
import { buildPullPdfReply } from '@/lib/whatsapp/pull-pdf'
import {
  companyPeriodPrintQuery,
  resolveCompanyPeriodFromFields,
} from '@/lib/whatsapp/period-fields'
import type { AnalyzeResult, WhatsAppSkill } from './types'
import { fieldsFor } from './intent-fields'

export const companyFinanceReportSkill: WhatsAppSkill = {
  intent: 'company_finance_report',
  pillar: 'pull',
  capability: 'viewFinance',
  label: '綜合財務報表 PDF',
  shortCodes: ['P1'],
  requiresConfirm: false,
  helpText: [
    '【綜合財務報表】短代號 P1。例：',
    '· P1',
    '· P1 本月',
    '· P1 2026年',
    '· 綜合財務報表',
    '',
    '回覆公司財務報表 PDF 列印頁（期間內全部收支）。',
  ].join('\n'),

  async prepare(actor, analysis: AnalyzeResult) {
    if (!can(actor, 'viewFinance')) {
      return {
        ok: false,
        kind: 'forbidden',
        replyText: '你的帳號無權查閱綜合財務報表（需要財務員／管理員）。',
      }
    }

    const fields = fieldsFor(analysis, 'company_finance_report')
    let period
    try {
      period = resolveCompanyPeriodFromFields(fields)
    } catch (err) {
      return {
        ok: false,
        kind: 'need_info',
        replyText: err instanceof Error ? err.message : '期間無效',
      }
    }

    const data = await buildCompanyFinanceReport(period)
    const q = companyPeriodPrintQuery(fields)

    return {
      ok: true,
      immediate: true,
      replyText: buildPullPdfReply({
        title: `【綜合財務報表】${data.periodLabel}`,
        actorName: actor.name,
        links: [
          { label: '報表 PDF（可直接列印／下載）', path: `/finance/report/print?${q}` },
          { label: '重選期間', path: '/finance/report' },
        ],
        summaryLines: [
          `收入 ${formatHkd(data.incomeTotal)} · 支出 ${formatHkd(data.expenseTotal)} · 結餘 ${formatHkd(data.balance)}（本位）`,
          `應收尚欠 ${formatHkd(data.arOutstanding)} · 未付應付 ${formatHkd(data.openPayableTotal)}`,
        ],
      }),
    }
  },

  async execute() {
    return { ok: false, replyText: '財務報表查詢無需確認。' }
  },
}
