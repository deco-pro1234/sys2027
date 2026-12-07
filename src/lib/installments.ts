import { roundMoney } from './money'

export type InstallmentInput = {
  label: string
  percent: number
  amount?: number
}

export function normalizeInstallments(
  items: InstallmentInput[],
  quoteTotal: number
): Array<{ label: string; percent: number; amount: number; sortOrder: number }> {
  return items
    .map((item, index) => {
      const percent = Number(item.percent) || 0
      const amount =
        item.amount != null && Number.isFinite(Number(item.amount)) && Number(item.amount) > 0
          ? roundMoney(Number(item.amount))
          : roundMoney((quoteTotal * percent) / 100)
      return {
        label: String(item.label || '').trim(),
        percent,
        amount,
        sortOrder: index + 1,
      }
    })
    .filter((item) => item.label && item.percent > 0)
}

export function installmentPercentTotal(items: Array<{ percent: number }>) {
  return roundMoney(items.reduce((sum, item) => sum + (Number(item.percent) || 0), 0))
}

export function assertInstallmentsComplete(items: Array<{ percent: number }>) {
  const total = installmentPercentTotal(items)
  if (Math.abs(total - 100) > 0.01) {
    throw new Error(`付款期數百分比合計須為 100%（目前 ${total}%）`)
  }
}

export const DEFAULT_INSTALLMENTS: InstallmentInput[] = [
  { label: '訂金', percent: 40 },
  { label: '開工前', percent: 30 },
  { label: '完工／尾數', percent: 30 },
]
