/** Fund pools = where cash sits / moves (distinct from paymentMethod channel). */
export const DEFAULT_LEDGER_FUND_POOLS = [
  '公司現金',
  '公司銀行',
  '項目備用金',
  '私人現金',
  '私人銀行',
  '其他',
] as const

export function parseFundPoolList(raw: string | null | undefined): string[] {
  if (!raw?.trim()) return []
  const seen = new Set<string>()
  const out: string[] = []
  for (const line of raw.split(/\r?\n/)) {
    const v = line.trim()
    if (!v || seen.has(v)) continue
    seen.add(v)
    out.push(v)
  }
  return out
}

export function serializeFundPoolList(list: string[]): string {
  return list
    .map((s) => s.trim())
    .filter(Boolean)
    .filter((v, i, arr) => arr.indexOf(v) === i)
    .join('\n')
}

export function resolveLedgerFundPools(company?: {
  ledgerFundPools?: string | null
} | null): string[] {
  const custom = parseFundPoolList(company?.ledgerFundPools)
  return custom.length > 0 ? custom : [...DEFAULT_LEDGER_FUND_POOLS]
}

export function normalizeFundPoolInput(raw: unknown, maxLen = 40): string | null {
  const s = String(raw || '').trim()
  if (!s) return null
  return s.slice(0, maxLen)
}
