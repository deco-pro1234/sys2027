import type { LedgerType } from '@prisma/client'

/** Default expense categories (project costs + company overhead). */
export const DEFAULT_LEDGER_EXPENSE_CATEGORIES = [
  '材料',
  '外判',
  '運輸',
  '器材',
  '租金',
  '水電',
  '薪金',
  '行政',
  '市場',
  '交通',
  '其他',
] as const

/** Default income categories. 「應收收款」可沖減項目應收餘款。 */
export const DEFAULT_LEDGER_INCOME_CATEGORIES = [
  '應收收款',
  '雜項收入',
  '利息',
  '資助／津貼',
  '退款',
  '其他收入',
] as const

/** Category that implies reducesReceivable when linked to a project. */
export const RECEIVABLE_INCOME_CATEGORY = '應收收款'

export function categoryImpliesReducesReceivable(category: string) {
  return category.trim() === RECEIVABLE_INCOME_CATEGORY
}

/** @deprecated use type-specific defaults; kept for older call sites */
export const LEDGER_CATEGORIES = DEFAULT_LEDGER_EXPENSE_CATEGORIES

export function parseCategoryLines(raw: string | null | undefined): string[] {
  if (!raw) return []
  const seen = new Set<string>()
  const out: string[] = []
  for (const line of raw.split(/\r?\n/)) {
    const s = line.trim()
    if (!s || seen.has(s)) continue
    seen.add(s)
    out.push(s)
  }
  return out
}

export function formatCategoryLines(list: string[]): string {
  return list.join('\n')
}

export function resolveLedgerCategories(
  type: LedgerType,
  company?: {
    ledgerIncomeCategories?: string | null
    ledgerExpenseCategories?: string | null
  } | null
): string[] {
  if (type === 'INCOME') {
    const custom = parseCategoryLines(company?.ledgerIncomeCategories)
    return custom.length > 0 ? custom : [...DEFAULT_LEDGER_INCOME_CATEGORIES]
  }
  const custom = parseCategoryLines(company?.ledgerExpenseCategories)
  return custom.length > 0 ? custom : [...DEFAULT_LEDGER_EXPENSE_CATEGORIES]
}

export function parseLedgerCategoryForType(
  raw: unknown,
  type: LedgerType,
  company?: {
    ledgerIncomeCategories?: string | null
    ledgerExpenseCategories?: string | null
  } | null
): string {
  const s = String(raw || '').trim()
  if (!s) throw new Error('請選擇分類')
  const allowed = resolveLedgerCategories(type, company)
  if (!allowed.includes(s)) throw new Error('請選擇有效分類（須符合收入／支出清單）')
  return s
}

/** Normalize settings textarea: trim lines, drop empties, require at least one if provided. */
export function normalizeCategorySettingsInput(raw: string): string | null {
  const lines = parseCategoryLines(raw)
  if (lines.length === 0) return null
  return formatCategoryLines(lines)
}

/** Build initial category lists from DB (custom or defaults). Server-safe. */
export function resolveInitialCategoryLists(
  incomeRaw: string | null | undefined,
  expenseRaw: string | null | undefined
) {
  const income = parseCategoryLines(incomeRaw)
  const expense = parseCategoryLines(expenseRaw)
  return {
    income: income.length > 0 ? income : [...DEFAULT_LEDGER_INCOME_CATEGORIES],
    expense: expense.length > 0 ? expense : [...DEFAULT_LEDGER_EXPENSE_CATEGORIES],
  }
}
