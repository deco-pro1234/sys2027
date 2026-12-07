import { roundMoney } from './money'

export type InstallmentInput = {
  label: string
  percent: number
  amount?: number
}

export type InstallmentRow = {
  label: string
  percent: number
  amount: number
}

/** Keep head rows as entered; last row always = remaining % and amount. */
export function applyRemainder(
  items: Array<{ label: string; percent?: number; amount?: number }>,
  quoteTotal: number
): InstallmentRow[] {
  const safeTotal = roundMoney(Math.max(0, quoteTotal))
  if (!items.length) {
    return [{ label: '完工／尾數', percent: 100, amount: safeTotal }]
  }

  const lastLabel = String(items[items.length - 1]?.label || '完工／尾數').trim() || '完工／尾數'
  const head = items.slice(0, -1).map((item) => {
    const label = String(item.label || '').trim() || '期數'
    let percent = roundMoney(Number(item.percent) || 0)
    let amount = roundMoney(Number(item.amount) || 0)
    if (safeTotal > 0) {
      // Prefer explicit amount if it was the driver; otherwise derive from percent.
      if (item.amount != null && Number(item.amount) > 0 && !(Number(item.percent) > 0)) {
        amount = roundMoney(Number(item.amount))
        percent = roundMoney((amount / safeTotal) * 100)
      } else if (Number(item.percent) > 0) {
        percent = roundMoney(Number(item.percent))
        amount = roundMoney((safeTotal * percent) / 100)
      } else if (Number(item.amount) > 0) {
        amount = roundMoney(Number(item.amount))
        percent = roundMoney((amount / safeTotal) * 100)
      } else {
        percent = 0
        amount = 0
      }
    } else {
      amount = 0
    }
    return { label, percent, amount }
  })

  const usedPercent = roundMoney(head.reduce((sum, item) => sum + item.percent, 0))
  const usedAmount = roundMoney(head.reduce((sum, item) => sum + item.amount, 0))
  const remAmount = roundMoney(safeTotal - usedAmount)
  const remPercent =
    safeTotal > 0 ? roundMoney((remAmount / safeTotal) * 100) : roundMoney(100 - usedPercent)

  return [
    ...head,
    {
      label: lastLabel,
      percent: remPercent,
      amount: remAmount,
    },
  ]
}

export function setInstallmentPercent(
  items: InstallmentRow[],
  index: number,
  percent: number,
  quoteTotal: number
): InstallmentRow[] {
  if (index < 0 || index >= items.length - 1) return applyRemainder(items, quoteTotal)
  const next = items.map((item, i) => {
    if (i !== index) return item
    const p = roundMoney(Math.max(0, Number(percent) || 0))
    const amount = roundMoney((Math.max(0, quoteTotal) * p) / 100)
    return { ...item, percent: p, amount }
  })
  return applyRemainder(next, quoteTotal)
}

export function setInstallmentAmount(
  items: InstallmentRow[],
  index: number,
  amount: number,
  quoteTotal: number
): InstallmentRow[] {
  if (index < 0 || index >= items.length - 1) return applyRemainder(items, quoteTotal)
  const safeTotal = Math.max(0, quoteTotal)
  const next = items.map((item, i) => {
    if (i !== index) return item
    const a = roundMoney(Math.max(0, Number(amount) || 0))
    const percent = safeTotal > 0 ? roundMoney((a / safeTotal) * 100) : 0
    return { ...item, amount: a, percent }
  })
  return applyRemainder(next, quoteTotal)
}

export function setInstallmentLabel(items: InstallmentRow[], index: number, label: string): InstallmentRow[] {
  return items.map((item, i) => (i === index ? { ...item, label } : item))
}

/** Insert a new editable stage before the final remainder row. */
export function addInstallmentBeforeFinal(items: InstallmentRow[], quoteTotal: number): InstallmentRow[] {
  const base = items.length ? items : applyRemainder([], quoteTotal)
  const last = base[base.length - 1]
  const head = base.slice(0, -1)
  return applyRemainder(
    [...head, { label: '新一期', percent: 0, amount: 0 }, last],
    quoteTotal
  )
}

export function removeInstallment(items: InstallmentRow[], index: number, quoteTotal: number): InstallmentRow[] {
  if (items.length <= 1) return items
  // Never remove the final remainder row directly — remove a head row.
  if (index >= items.length - 1) {
    if (items.length === 1) return items
    return applyRemainder(items.slice(0, -2).concat(items[items.length - 1]), quoteTotal)
  }
  return applyRemainder(
    items.filter((_, i) => i !== index),
    quoteTotal
  )
}

export function normalizeInstallments(
  items: InstallmentInput[],
  quoteTotal: number
): Array<{ label: string; percent: number; amount: number; sortOrder: number }> {
  const synced = applyRemainder(items, quoteTotal).filter(
    (item) => item.label && (item.percent > 0 || item.amount > 0 || items.length === 1)
  )
  // Always keep at least the remainder row even if 0 when total is 0
  const rows = synced.length ? synced : applyRemainder([], quoteTotal)
  return rows.map((item, index) => ({
    ...item,
    sortOrder: index + 1,
  }))
}

export function installmentPercentTotal(items: Array<{ percent: number }>) {
  return roundMoney(items.reduce((sum, item) => sum + (Number(item.percent) || 0), 0))
}

export function assertInstallmentsComplete(items: Array<{ percent: number; amount?: number }>) {
  const total = installmentPercentTotal(items)
  if (Math.abs(total - 100) > 0.05) {
    throw new Error(`付款期數百分比合計須為 100%（目前 ${total}%）`)
  }
  const negative = items.some((item) => (Number(item.percent) || 0) < -0.01 || (Number(item.amount) || 0) < -0.01)
  if (negative) {
    throw new Error('前幾期合計已超過 100%／總額，請調低後再儲存')
  }
}

export const DEFAULT_INSTALLMENTS: InstallmentInput[] = [
  { label: '訂金', percent: 40 },
  { label: '開工前', percent: 30 },
  { label: '完工／尾數', percent: 30 },
]
