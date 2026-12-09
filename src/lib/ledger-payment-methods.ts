/** Default payment-method options for ledger / collections. */
export const DEFAULT_LEDGER_PAYMENT_METHODS = [
  '銀行轉賬',
  'FPS',
  '現金',
  '支票',
  '信用卡',
  'PayMe',
  '其他',
] as const

export function parsePaymentMethodList(raw: string | null | undefined): string[] {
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

export function serializePaymentMethodList(list: string[]): string {
  return list
    .map((s) => s.trim())
    .filter(Boolean)
    .filter((v, i, arr) => arr.indexOf(v) === i)
    .join('\n')
}

export function resolveLedgerPaymentMethods(company?: {
  ledgerPaymentMethods?: string | null
} | null): string[] {
  const custom = parsePaymentMethodList(company?.ledgerPaymentMethods)
  return custom.length > 0 ? custom : [...DEFAULT_LEDGER_PAYMENT_METHODS]
}

export function normalizePaymentMethodInput(raw: unknown, maxLen = 40): string | null {
  const s = String(raw || '').trim()
  if (!s) return null
  return s.slice(0, maxLen)
}
