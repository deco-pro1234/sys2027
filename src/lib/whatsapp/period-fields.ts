/** Shared period parsing for WhatsApp short-codes / heuristics / finance skills. */

import {
  parseCompanyFinancePeriod,
  type CompanyFinancePeriod,
} from '@/lib/company-finance-report'
import { hkParts, parseMonthParam, shiftMonth } from '@/lib/finance-receivables'
import type {
  CompanyPeriodFields,
  MonthFields,
} from '@/lib/whatsapp/skills/intent-fields'

const CN_MONTH: Record<string, number> = {
  一: 1,
  二: 2,
  三: 3,
  四: 4,
  五: 5,
  六: 6,
  七: 7,
  八: 8,
  九: 9,
  十: 10,
  十一: 11,
  十二: 12,
}

function padMonth(m: number) {
  return String(m).padStart(2, '0')
}

/** Parse「2026年12月」「十二月」「12月份」「本月」等 → month YYYY-MM or monthOffset. */
export function extractMonthFields(text: string): MonthFields {
  const ym = text.match(/(20\d{2})\s*[-/年]\s*(\d{1,2})\s*月?/)
  if (ym) {
    const monthNum = Number(ym[2])
    if (monthNum >= 1 && monthNum <= 12) {
      return { month: `${ym[1]}-${padMonth(monthNum)}` }
    }
  }

  const cnYm = text.match(/(20\d{2})\s*年\s*([一二三四五六七八九十]+)\s*月/)
  if (cnYm && CN_MONTH[cnYm[2]]) {
    return { month: `${cnYm[1]}-${padMonth(CN_MONTH[cnYm[2]])}` }
  }

  // Bare month without year → current HK calendar year
  const bareNum = text.match(/(?:^|[^\d])(\d{1,2})\s*月份?(?:的|之)?(?:財務|財報|報表|收支)?/)
  if (bareNum) {
    const monthNum = Number(bareNum[1])
    if (monthNum >= 1 && monthNum <= 12) {
      const y = new Date().toLocaleDateString('en-CA', { timeZone: 'Asia/Hong_Kong' }).slice(0, 4)
      return { month: `${y}-${padMonth(monthNum)}` }
    }
  }
  const bareCn = text.match(/([一二三四五六七八九十]+)\s*月份?/)
  if (bareCn && CN_MONTH[bareCn[1]]) {
    const y = new Date().toLocaleDateString('en-CA', { timeZone: 'Asia/Hong_Kong' }).slice(0, 4)
    return { month: `${y}-${padMonth(CN_MONTH[bareCn[1]])}` }
  }

  if (/下下?個?月|next\s*month/i.test(text)) return { monthOffset: 1 }
  if (/上個?月|last\s*month|prev/i.test(text)) return { monthOffset: -1 }
  if (/本月|這個月|今個月|this\s*month/i.test(text)) return { monthOffset: 0 }
  return { monthOffset: 0 }
}

export function extractCompanyPeriodFields(text: string): CompanyPeriodFields {
  if (
    (/(20\d{2})\s*年/.test(text) || /全年|整年|本年|今年|this\s*year/i.test(text)) &&
    !/\d{1,2}\s*月/.test(text) &&
    !/[一二三四五六七八九十]+\s*月/.test(text) &&
    !/本月|上月|下月|這個月|今個月/i.test(text)
  ) {
    const y = text.match(/(20\d{2})\s*年/)
    if (y) return { mode: 'year', year: Number(y[1]) }
    return { mode: 'year' }
  }
  return { mode: 'month', ...extractMonthFields(text) }
}

/** Map analyze/short-code fields → company／entity finance period. */
export function resolveCompanyPeriodFromFields(
  fields: CompanyPeriodFields
): CompanyFinancePeriod {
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

/** Query string for `/finance/report/print` and entity finance print pages. */
export function companyPeriodPrintQuery(fields: CompanyPeriodFields): string {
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
