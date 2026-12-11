export type FinanceReportDetailCol =
  | 'date'
  | 'type'
  | 'category'
  | 'content'
  | 'note'
  | 'project'
  | 'currency'
  | 'fundPool'
  | 'paymentMethod'
  | 'amount'

export const FINANCE_REPORT_DETAIL_COL_LABELS: Record<FinanceReportDetailCol, string> = {
  date: '日期',
  type: '類型',
  category: '分類',
  content: '內容',
  note: '備註',
  project: '項目',
  currency: '幣種',
  fundPool: '資金池',
  paymentMethod: '付款方式',
  amount: '金額',
}

export const DEFAULT_FINANCE_REPORT_DETAIL_COLS: FinanceReportDetailCol[] = [
  'date',
  'type',
  'category',
  'content',
  'note',
  'project',
  'currency',
  'fundPool',
  'paymentMethod',
  'amount',
]

const STORAGE_KEY = 'deco.financeReportDetailCols.v1'

export function parseFinanceReportDetailCols(
  raw: string | null | undefined
): FinanceReportDetailCol[] | null {
  if (!raw) return null
  try {
    const parsed = JSON.parse(raw) as unknown
    if (!Array.isArray(parsed)) return null
    const allowed = new Set(DEFAULT_FINANCE_REPORT_DETAIL_COLS)
    const cols = parsed.filter(
      (c): c is FinanceReportDetailCol =>
        typeof c === 'string' && allowed.has(c as FinanceReportDetailCol)
    )
    return cols.length ? cols : null
  } catch {
    return null
  }
}

export function loadFinanceReportDetailCols(): FinanceReportDetailCol[] {
  if (typeof window === 'undefined') return DEFAULT_FINANCE_REPORT_DETAIL_COLS
  return (
    parseFinanceReportDetailCols(window.localStorage.getItem(STORAGE_KEY)) ||
    DEFAULT_FINANCE_REPORT_DETAIL_COLS
  )
}

export function saveFinanceReportDetailCols(cols: FinanceReportDetailCol[]) {
  if (typeof window === 'undefined') return
  window.localStorage.setItem(STORAGE_KEY, JSON.stringify(cols))
}

export function hasFinanceReportDetailCol(
  cols: FinanceReportDetailCol[],
  col: FinanceReportDetailCol
) {
  return cols.includes(col)
}
