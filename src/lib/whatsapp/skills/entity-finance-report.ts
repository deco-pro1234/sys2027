import { can } from '@/lib/roles'
import { isModuleActive } from '@/lib/modules'
import { assertEntityAccess, buildEntityFinanceReport } from '@/lib/entities'
import { parseCompanyFinancePeriod } from '@/lib/company-finance-report'
import { hkParts, parseMonthParam, shiftMonth } from '@/lib/finance-receivables'
import { formatHkd } from '@/lib/money'
import { buildPullPdfReply } from '@/lib/whatsapp/pull-pdf'
import { resolveEntityForActor } from '@/lib/whatsapp/resolve-entity'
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

function formatEntityLabel(e: { name: string; code: string | null }) {
  return e.code ? `${e.name}（${e.code}）` : e.name
}

export const entityFinanceReportSkill: WhatsAppSkill = {
  intent: 'entity_finance_report',
  pillar: 'pull',
  capability: 'viewEntities',
  label: '實體財務報表 PDF',
  shortCodes: ['P9'],
  requiresConfirm: false,
  helpText: [
    '【實體財務報表】短代號 P9。例：',
    '· P9 ABC公司 本月',
    '· P9 2026-12 ABC',
    '· 我想要ABC公司十二月份的財務報表',
    '',
    '用實體名稱／短碼搜尋（需有權限）；回覆該期間實體財報列印連結。',
  ].join('\n'),

  async prepare(actor, analysis: AnalyzeResult) {
    if (!can(actor, 'viewEntities')) {
      return {
        ok: false,
        kind: 'forbidden',
        replyText: '你的帳號無權查閱實體財務報表。',
      }
    }
    if (!(await isModuleActive('entities'))) {
      return {
        ok: false,
        kind: 'unsupported',
        replyText: '實體板塊未開通，暫無法查實體財報。',
      }
    }
    if (!(await isModuleActive('finance'))) {
      return {
        ok: false,
        kind: 'unsupported',
        replyText: '財務板塊未開通，暫無法產生實體財報。',
      }
    }

    const entityQuery = String(
      analysis.fields.entityQuery ||
        analysis.fields.entityName ||
        analysis.fields.entity ||
        analysis.fields.entityCode ||
        ''
    ).trim()

    if (!entityQuery) {
      return {
        ok: false,
        kind: 'need_info',
        replyText: [
          '明白，你想睇【實體財務報表】。',
          '請回覆實體名稱或短碼，例如：',
          '· P9 ABC公司 十二月',
          '· 實體財報 ABC',
          '',
          '也可用自然句：「我想要ABC公司十二月份的財務報表」。',
        ].join('\n'),
      }
    }

    const resolved = await resolveEntityForActor(actor, entityQuery)
    if (resolved.kind === 'none') {
      return {
        ok: false,
        kind: 'need_info',
        replyText: `找不到你有權限的實體「${entityQuery}」。可改用短碼，或到網頁「實體」確認名稱。`,
      }
    }
    if (resolved.kind === 'many') {
      return {
        ok: false,
        kind: 'need_info',
        replyText: [
          `找到多個實體，請回更完整名稱／短碼（或 P9 + 名稱）：`,
          ...resolved.entities.map((e) => `· ${formatEntityLabel(e)}`),
        ].join('\n'),
      }
    }

    const entity = resolved.entity
    try {
      await assertEntityAccess(actor, entity.id, 'VIEW')
    } catch {
      return {
        ok: false,
        kind: 'forbidden',
        replyText: `無權限查閱實體「${formatEntityLabel(entity)}」。`,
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

    const data = await buildEntityFinanceReport(entity.id, period)
    const q = printQuery(analysis.fields)
    const label = formatEntityLabel(data.entity)

    return {
      ok: true,
      immediate: true,
      replyText: buildPullPdfReply({
        title: `【實體財務報表】${label} · ${data.periodLabel}`,
        actorName: actor.name,
        links: [
          {
            label: '實體財報 PDF（可直接列印／下載）',
            path: `/entities/${entity.id}/finance-report/print?${q}`,
          },
          {
            label: '重選期間',
            path: `/entities/${entity.id}/finance-report`,
          },
        ],
        summaryLines: [
          `收入 ${formatHkd(data.incomeTotal)} · 支出 ${formatHkd(data.expenseTotal)} · 結餘 ${formatHkd(data.balance)}`,
          `未付應付 ${formatHkd(data.openPayableTotal)} · 明細 ${data.entries.length} 筆`,
        ],
      }),
    }
  },

  async execute() {
    return { ok: false, replyText: '實體財務報表查詢無需確認。' }
  },
}
