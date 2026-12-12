/** Project receivable ≈ order total + confirmed ADD − confirmed OMIT (CHANGE uses amountDelta as-is). */
export function roundMoney(n: number) {
  return Math.round((n + Number.EPSILON) * 100) / 100
}

export function formatHkd(amount: number) {
  return formatMoney(amount, 'HKD')
}

/** Currency-aware display; defaults to HKD for legacy call sites. */
export function formatMoney(amount: number, currency = 'HKD') {
  const code = String(currency || 'HKD')
    .trim()
    .toUpperCase() || 'HKD'
  try {
    return new Intl.NumberFormat('zh-HK', {
      style: 'currency',
      currency: code,
      currencyDisplay: 'narrowSymbol',
      minimumFractionDigits: 2,
      maximumFractionDigits: 2,
    }).format(amount)
  } catch {
    return `${code} ${roundMoney(amount).toFixed(2)}`
  }
}
