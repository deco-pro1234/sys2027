import Link from 'next/link'
import { buildFinanceTabHref, type FinanceTab } from '@/lib/finance-tabs'

/** Chip row: filter ledger list by currency (multi-currency module). */
export default function FinanceCurrencyFilter({
  tab,
  month,
  currencies,
  active,
  ledger,
}: {
  tab: FinanceTab
  month?: string
  currencies: string[]
  active: string | null
  /** Preserve active/voided list sub-tab when switching currency. */
  ledger?: string | null
}) {
  if (currencies.length <= 1) return null
  const chips = [
    { code: null as string | null, label: '全部幣種' },
    ...currencies.map((c) => ({ code: c, label: c })),
  ]
  return (
    <nav
      className="flex flex-wrap gap-1.5"
      aria-label="按幣種篩選"
    >
      {chips.map((c) => {
        const selected = (active || null) === c.code
        return (
          <Link
            key={c.label}
            href={buildFinanceTabHref(tab, {
              month,
              currency: c.code || undefined,
              ledger: ledger || undefined,
            })}
            scroll={false}
            className={`rounded-lg px-2.5 py-1 text-xs font-semibold transition ${
              selected
                ? 'bg-zinc-900 text-white'
                : 'border border-zinc-200 bg-white text-zinc-600 hover:text-zinc-900'
            }`}
          >
            {c.label}
          </Link>
        )
      })}
    </nav>
  )
}
