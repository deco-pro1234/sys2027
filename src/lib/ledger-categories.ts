/** Shared ledger categories for project-linked and company overhead entries (Phase 4 v1). */
export const LEDGER_CATEGORIES = [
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

export type LedgerCategory = (typeof LEDGER_CATEGORIES)[number]

export function isLedgerCategory(value: string): value is LedgerCategory {
  return (LEDGER_CATEGORIES as readonly string[]).includes(value)
}

export function parseLedgerCategory(raw: unknown): LedgerCategory {
  const s = String(raw || '').trim()
  if (!isLedgerCategory(s)) throw new Error('請選擇有效分類')
  return s
}
