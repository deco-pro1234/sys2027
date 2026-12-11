import { normalizeHeaderKey, parseCsv } from '@/lib/csv'
import { parseHkDateInput } from '@/lib/hk-date-input'
import { roundMoney } from '@/lib/money'
import { normalizeCurrencyCode } from '@/lib/currency'

export const LEDGER_CSV_IMPORT_MAX_ROWS = 300

export type ParsedLedgerCsvRow = {
  lineNo: number
  type: 'INCOME' | 'EXPENSE'
  amount: number
  date: Date
  category: string | null
  content: string | null
  note: string | null
  projectCode: string | null
  currency: string | null
  fxRate: number | null
  fundPool: string | null
}

export type LedgerCsvParseFailure = { lineNo: number; message: string }

const HEADER_ALIASES: Record<string, string> = {
  date: 'date',
  日期: 'date',
  type: 'type',
  類型: 'type',
  类型: 'type',
  amount: 'amount',
  金額: 'amount',
  金额: 'amount',
  category: 'category',
  分類: 'category',
  分类: 'category',
  content: 'content',
  內容: 'content',
  内容: 'content',
  note: 'note',
  備註: 'note',
  备注: 'note',
  projectcode: 'projectCode',
  項目編號: 'projectCode',
  项目编号: 'projectCode',
  項目: 'projectCode',
  currency: 'currency',
  幣種: 'currency',
  币种: 'currency',
  fxrate: 'fxRate',
  匯率: 'fxRate',
  汇率: 'fxRate',
  fundpool: 'fundPool',
  資金池: 'fundPool',
  资金池: 'fundPool',
}

function mapHeaders(headers: string[]) {
  const map = new Map<string, number>()
  headers.forEach((h, i) => {
    const key = HEADER_ALIASES[normalizeHeaderKey(h)] || HEADER_ALIASES[h.trim()]
    if (key && !map.has(key)) map.set(key, i)
  })
  return map
}

function cell(row: string[], map: Map<string, number>, key: string) {
  const idx = map.get(key)
  if (idx == null) return ''
  return String(row[idx] ?? '').trim()
}

export function parseLedgerType(raw: string): 'INCOME' | 'EXPENSE' | null {
  const s = raw.trim().toUpperCase()
  if (s === 'INCOME' || s === '收入' || s === '收') return 'INCOME'
  if (s === 'EXPENSE' || s === '支出' || s === '支') return 'EXPENSE'
  const c = raw.trim()
  if (c === '收入' || c === '收') return 'INCOME'
  if (c === '支出' || c === '支') return 'EXPENSE'
  return null
}

export function parseLedgerCsvText(
  text: string,
  opts?: { requireCategory?: boolean }
): { rows: ParsedLedgerCsvRow[]; errors: LedgerCsvParseFailure[] } {
  const requireCategory = Boolean(opts?.requireCategory)
  const { headers, rows: rawRows } = parseCsv(text)
  if (!headers.length) {
    return { rows: [], errors: [{ lineNo: 1, message: '檔案空白或缺少表頭' }] }
  }
  const map = mapHeaders(headers)
  if (!map.has('date') || !map.has('type') || !map.has('amount')) {
    return {
      rows: [],
      errors: [
        {
          lineNo: 1,
          message: '表頭須含：日期／類型／金額（可用 date,type,amount）',
        },
      ],
    }
  }
  if (requireCategory && !map.has('category')) {
    return {
      rows: [],
      errors: [{ lineNo: 1, message: '公司帳目匯入表頭須含：分類（category）' }],
    }
  }

  if (rawRows.length > LEDGER_CSV_IMPORT_MAX_ROWS) {
    return {
      rows: [],
      errors: [
        {
          lineNo: 1,
          message: `最多一次匯入 ${LEDGER_CSV_IMPORT_MAX_ROWS} 列（不含表頭）`,
        },
      ],
    }
  }

  const rows: ParsedLedgerCsvRow[] = []
  const errors: LedgerCsvParseFailure[] = []

  rawRows.forEach((row, idx) => {
    const lineNo = idx + 2
    if (row.every((c) => !String(c || '').trim())) return

    const type = parseLedgerType(cell(row, map, 'type'))
    if (!type) {
      errors.push({ lineNo, message: '類型須為 收入／支出 或 INCOME／EXPENSE' })
      return
    }
    const amount = roundMoney(Number(cell(row, map, 'amount').replace(/,/g, '')))
    if (!(amount > 0)) {
      errors.push({ lineNo, message: '金額須大於 0' })
      return
    }
    const date = parseHkDateInput(cell(row, map, 'date'))
    if (!date) {
      errors.push({ lineNo, message: '日期無效（請用 YYYY-MM-DD）' })
      return
    }
    const category = cell(row, map, 'category') || null
    if (requireCategory && !category) {
      errors.push({ lineNo, message: '分類必填' })
      return
    }
    const contentRaw = cell(row, map, 'content')
    const content = contentRaw ? contentRaw.slice(0, 40) : null
    const note = cell(row, map, 'note') || null
    const projectCode = cell(row, map, 'projectCode') || null
    const currencyRaw = cell(row, map, 'currency')
    const currency = currencyRaw ? normalizeCurrencyCode(currencyRaw) : null
    const fxRaw = cell(row, map, 'fxRate')
    let fxRate: number | null = null
    if (fxRaw) {
      const n = Number(fxRaw)
      if (!(n > 0)) {
        errors.push({ lineNo, message: '匯率須大於 0' })
        return
      }
      fxRate = n
    }
    const fundPool = cell(row, map, 'fundPool') || null

    rows.push({
      lineNo,
      type,
      amount,
      date,
      category,
      content,
      note,
      projectCode,
      currency,
      fxRate,
      fundPool,
    })
  })

  return { rows, errors }
}

export const PERSONAL_LEDGER_CSV_TEMPLATE_HEADERS = [
  '日期',
  '類型',
  '金額',
  '幣種',
  '匯率',
  '分類',
  '資金池',
  '備註',
] as const

export const COMPANY_LEDGER_CSV_TEMPLATE_HEADERS = [
  '日期',
  '類型',
  '金額',
  '幣種',
  '匯率',
  '分類',
  '內容',
  '備註',
  '資金池',
  '項目編號',
] as const

export const PERSONAL_LEDGER_CSV_SAMPLE_ROWS: Array<Array<string | number>> = [
  ['2026-12-01', '支出', 88, 'HKD', 1, '午餐', '私人現金', '堂食'],
  ['2026-12-02', '收入', 100, 'USD', 7.8, '退款', '私人銀行', ''],
]

export const COMPANY_LEDGER_CSV_SAMPLE_ROWS: Array<Array<string | number>> = [
  ['2026-12-01', '支出', 1200, 'HKD', 1, '行政／文具', '影印', '辦公室', '公司銀行', ''],
  ['2026-12-02', '收入', 500, 'USD', 7.8, '其他收入／雜項', '利息', '', '公司銀行', ''],
]
