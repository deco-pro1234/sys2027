import Link from 'next/link'
import {
  LEDGER_LIST_TAB_LABELS,
  type LedgerListTab,
} from '@/lib/ledger-list-tabs'
import { buildFinanceTabHref, type FinanceTab } from '@/lib/finance-tabs'

export default function LedgerListTabNav({
  financeTab,
  active,
  tabs,
  month,
  currency,
  counts,
}: {
  financeTab: FinanceTab
  active: LedgerListTab
  tabs: LedgerListTab[]
  month?: string
  currency?: string | null
  counts?: Partial<Record<LedgerListTab, number>>
}) {
  return (
    <nav
      className="sticky top-0 z-10 -mx-1 overflow-x-auto bg-[color:var(--area-nav-bg)]/95 px-1 py-2 backdrop-blur"
      aria-label="帳目狀態"
    >
      <ul className="flex min-w-max gap-1 border-b border-zinc-200">
        {tabs.map((tab) => {
          const selected = tab === active
          const count = counts?.[tab]
          const label =
            typeof count === 'number'
              ? `${LEDGER_LIST_TAB_LABELS[tab]} (${count})`
              : LEDGER_LIST_TAB_LABELS[tab]
          return (
            <li key={tab}>
              <Link
                href={buildFinanceTabHref(financeTab, {
                  month,
                  currency: currency || undefined,
                  ledger: tab,
                })}
                scroll={false}
                className={`block whitespace-nowrap px-3 py-2 text-sm font-semibold transition ${
                  selected
                    ? 'border-b-2 border-zinc-900 text-zinc-900'
                    : 'border-b-2 border-transparent text-zinc-500 hover:text-zinc-800'
                }`}
              >
                {label}
              </Link>
            </li>
          )
        })}
      </ul>
    </nav>
  )
}
