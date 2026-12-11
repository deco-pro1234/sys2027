import { formatMoney } from '@/lib/money'
import { ledgerBaseAmount } from '@/lib/currency'

export type SettleBucket = {
  currency: string
  income: number
  expense: number
  incomeBase: number
  expenseBase: number
  count: number
}

export default function FinanceSettlePanel({
  baseCurrency,
  buckets,
  entityLabel,
}: {
  baseCurrency: string
  buckets: SettleBucket[]
  entityLabel?: string | null
}) {
  const totalIncomeBase = buckets.reduce((s, b) => s + b.incomeBase, 0)
  const totalExpenseBase = buckets.reduce((s, b) => s + b.expenseBase, 0)

  return (
    <section className="space-y-4 rounded-2xl border border-zinc-200 bg-white p-4">
      <div>
        <h2 className="text-sm font-semibold text-zinc-900">綜合結算</h2>
        <p className="mt-1 text-xs text-zinc-500">
          {entityLabel
            ? `實體「${entityLabel}」各幣種帳目小計；合計以本位幣 ${baseCurrency} 換算。`
            : `公司各幣種帳目小計（未撤銷）；合計以本位幣 ${baseCurrency} 換算。跨幣沖應收仍限同幣（下期）。`}
        </p>
      </div>
      {buckets.length === 0 ? (
        <p className="text-sm text-zinc-500">尚無帳目</p>
      ) : (
        <div className="overflow-x-auto">
          <table className="min-w-full text-left text-sm">
            <thead className="text-xs uppercase tracking-wider text-zinc-500">
              <tr>
                <th className="py-2 pr-4">幣種</th>
                <th className="py-2 pr-4">筆數</th>
                <th className="py-2 pr-4">收入（原幣）</th>
                <th className="py-2 pr-4">支出（原幣）</th>
                <th className="py-2 pr-4">結餘（原幣）</th>
                <th className="py-2 pr-4">收入（{baseCurrency}）</th>
                <th className="py-2 pr-4">支出（{baseCurrency}）</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-zinc-100">
              {buckets.map((b) => (
                <tr key={b.currency}>
                  <td className="py-2 pr-4 font-semibold">{b.currency}</td>
                  <td className="py-2 pr-4">{b.count}</td>
                  <td className="py-2 pr-4">{formatMoney(b.income, b.currency)}</td>
                  <td className="py-2 pr-4">{formatMoney(b.expense, b.currency)}</td>
                  <td className="py-2 pr-4">
                    {formatMoney(b.income - b.expense, b.currency)}
                  </td>
                  <td className="py-2 pr-4">{formatMoney(b.incomeBase, baseCurrency)}</td>
                  <td className="py-2 pr-4">{formatMoney(b.expenseBase, baseCurrency)}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
      <div className="rounded-xl border border-zinc-100 bg-zinc-50 px-3 py-2 text-sm">
        <span className="font-semibold text-zinc-800">本位幣合計</span>
        <span className="ml-2 text-zinc-600">
          收入 {formatMoney(totalIncomeBase, baseCurrency)} · 支出{' '}
          {formatMoney(totalExpenseBase, baseCurrency)} · 結餘{' '}
          {formatMoney(totalIncomeBase - totalExpenseBase, baseCurrency)}
        </span>
      </div>
    </section>
  )
}

export function buildSettleBuckets(
  rows: Array<{
    type: 'INCOME' | 'EXPENSE'
    amount: number
    amountBase?: number | null
    currency?: string | null
  }>
): SettleBucket[] {
  const map = new Map<string, SettleBucket>()
  for (const r of rows) {
    const currency = (r.currency || 'HKD').toUpperCase()
    const cur = map.get(currency) || {
      currency,
      income: 0,
      expense: 0,
      incomeBase: 0,
      expenseBase: 0,
      count: 0,
    }
    const base = ledgerBaseAmount(r)
    if (r.type === 'INCOME') {
      cur.income += r.amount
      cur.incomeBase += base
    } else {
      cur.expense += r.amount
      cur.expenseBase += base
    }
    cur.count += 1
    map.set(currency, cur)
  }
  return [...map.values()].sort((a, b) => a.currency.localeCompare(b.currency))
}
