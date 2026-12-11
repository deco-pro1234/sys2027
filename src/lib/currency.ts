import { formatMoney, roundMoney } from '@/lib/money'

export { formatMoney }

export const DEFAULT_BASE_CURRENCY = 'HKD'

/** Common ISO codes offered when multi-currency module is on. */
export const CURRENCY_PRESETS = ['HKD', 'USD', 'CNY', 'EUR', 'GBP', 'JPY', 'SGD'] as const

export function normalizeCurrencyCode(raw: unknown): string {
  const s = String(raw || '')
    .trim()
    .toUpperCase()
  if (!/^[A-Z]{3}$/.test(s)) return DEFAULT_BASE_CURRENCY
  return s
}

export function parseAllowedCurrencies(raw: string | null | undefined): string[] {
  if (!raw?.trim()) return [DEFAULT_BASE_CURRENCY]
  const seen = new Set<string>()
  const out: string[] = []
  for (const line of raw.split(/[\r\n,]+/)) {
    const c = normalizeCurrencyCode(line)
    if (seen.has(c)) continue
    seen.add(c)
    out.push(c)
  }
  if (!out.includes(DEFAULT_BASE_CURRENCY)) out.unshift(DEFAULT_BASE_CURRENCY)
  return out.length ? out : [DEFAULT_BASE_CURRENCY]
}

export function serializeAllowedCurrencies(list: string[]): string {
  return [...new Set(list.map(normalizeCurrencyCode))].join('\n')
}

export function resolveCompanyCurrencies(company?: {
  baseCurrency?: string | null
  ledgerAllowedCurrencies?: string | null
} | null): { baseCurrency: string; allowed: string[] } {
  const baseCurrency = normalizeCurrencyCode(company?.baseCurrency || DEFAULT_BASE_CURRENCY)
  const allowed = parseAllowedCurrencies(company?.ledgerAllowedCurrencies)
  if (!allowed.includes(baseCurrency)) allowed.unshift(baseCurrency)
  return { baseCurrency, allowed }
}

export function computeAmountBase(amount: number, fxRate: number | null | undefined) {
  const rate = fxRate != null && Number.isFinite(fxRate) && fxRate > 0 ? fxRate : 1
  return roundMoney(amount * rate)
}

/**
 * When multi-currency module is off, force HKD @ 1.
 * When on, accept currency from allow-list; fxRate defaults to 1 if omitted.
 */
export function resolveEntryFx(opts: {
  multiCurrencyOn: boolean
  rawCurrency: unknown
  rawFxRate: unknown
  allowed: string[]
  baseCurrency: string
}): { currency: string; fxRate: number; amountBaseFor: (amount: number) => number } {
  if (!opts.multiCurrencyOn) {
    return {
      currency: DEFAULT_BASE_CURRENCY,
      fxRate: 1,
      amountBaseFor: (amount) => roundMoney(amount),
    }
  }
  let currency = normalizeCurrencyCode(opts.rawCurrency)
  if (!opts.allowed.includes(currency)) {
    throw new Error(`幣種 ${currency} 未在允許清單`)
  }
  const fxRaw = String(opts.rawFxRate ?? '').trim()
  let fxRate = 1
  if (currency === opts.baseCurrency) {
    fxRate = 1
  } else if (fxRaw) {
    const n = Number(fxRaw)
    if (!(n > 0)) throw new Error('匯率須大於 0')
    fxRate = n
  } else {
    fxRate = 1
  }
  return {
    currency,
    fxRate,
    amountBaseFor: (amount) => computeAmountBase(amount, fxRate),
  }
}

/** Prefer amountBase for mixed-currency totals; fall back to amount for legacy. */
export function ledgerBaseAmount(row: {
  amount: number
  amountBase?: number | null
}) {
  return row.amountBase != null && Number.isFinite(row.amountBase)
    ? row.amountBase
    : row.amount
}
